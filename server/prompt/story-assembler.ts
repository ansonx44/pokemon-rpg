import type {
  AuraHookType,
  AuraRank,
  AuraSpec,
  BattleStatKey,
  BattleSummary,
  BossKind,
  FloorSideEvent,
  GameSave,
  NearbyPokemonEntry,
  ParsedStoryMessage,
  PendingBattleTrigger,
  PokemonInstance,
  StatsBlock,
  StoryActionOption,
  StoryPresetPack,
  TrainerStateSnapshot,
  WorldbookInspectEntry,
  WorldbookInspectResponse,
} from '../../shared/types';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {
  BAG_ITEM_CATALOG,
  BUILTIN_AURAS,
  DEFAULT_BOX_NAMES,
  DEFAULT_START_COMMAND_LEVEL,
  NATURES_CN,
  applyCard145Approvals,
  applyCard145DeedBonus,
  applyCard145LeagueBonus,
  consolidateBagRecord,
  getDefaultAiAuraRankByIdentity,
  getPartnerTierByCommandLevel,
  getPartnerTierLabelCn,
  getRainbowRocketPhaseByCmd,
  getUnlockedMechanicsFromBag,
  isPokemonEntityName,
  normalizeAuraSpec,
  normalizeBagItemKey,
  resolveTrainerAuras,
} from '../../shared/constants';
import { resolveBadgeCase } from '../../shared/badges';
import { buildAwardReferencePromptBlock } from '../../shared/medal-evaluator';
import { resolveIdentityUiProfile } from '../../shared/identity-ui';
import { OFFICIAL_TRAINER_ROSTER } from '../../shared/trainers-roster';
import { store } from '../data/store';
import { diyRegistry } from '../data/diy-registry';
import { matchLocationEncounter, scanEcologyNearbyPokemon } from '../data/nearby-encounters';
import { collectAssistantTurnRecords, resolveLastCoveredAssistantTurn } from './story-summarizer';
import { autoEvolvePartyFromStoryIfMatched, evolvePokemonInstance } from '../pokemon/evolution-service';
import type { ChatMessage } from '../ai/providers';
import { estimatePromptTokens } from '../ai/diagnostics';
import { advanceCalendarDate, diffCalendarDays, normalizeEnvironmentFields, toCalendarMonthDay } from '../../shared/prose-polish';
import { sanitizePromptForStandalone } from './preset-manager';
import { StMacroContext } from './macro-eval';
import { buildPhoneStoryContextBlock } from '../phone/phone-service';
import { buildMainLlmIllustrationInstruction, extractMainLlmImagePrompts } from '../illustration/nai-service';
import { calculatePokemonStatsSummary } from '../battle/modded-engine';
import { ensureLearnedMoves, normalizeMoveId, normalizeTmBagKey, parseTmBagKey, rollInnateEggMoves, sanitizeActiveMoves } from '../battle/move-pool';
import { formatDiceSequenceForPrompt, generateTurnDiceSequence, rollPokemonPotentialIvs, rollRandomNature } from '../dice';

function applyUserMacros(text: string, userName: string): string {
  return (text || '')
    .replace(/\{\{user\}\}/gi, userName)
    .replace(/<user>/gi, userName)
    .trim();
}

/**
 * Safely evaluate SillyTavern Card EJS conditional blocks (<%_ ... _%> / <% ... %>)
 * against the active GameSave state so multi-route entries (<身份主线>, <彩虹火箭队>, <联盟大会>,
 * <坂木>, <小智>) inject ONLY the branch matching the player's current identity & progression!
 */
export function evaluateWorldbookEjs(
  template: string,
  save?: GameSave | null,
  comment = '',
): string {
  if (!template || !template.includes('<%')) return template || '';

  const state = save?.state;
  const rawIdentity = String(state?.trainer?.identity || '训练家').trim();
  const idProfile = resolveIdentityUiProfile(rawIdentity, state?.trainer?.origin);

  // Enhance Card <身份主线> org check so custom orgs & 宝可梦巡护员 also activate the [{组织名}] branch
  let prepared = template;
  if (comment.includes('身份主线')) {
    prepared = prepared.replace(
      /\/火箭队\|海洋队\|熔岩队\|银河队\|等离子队\|闪焰队\|骷髅队\|以太\|天星队\|探索者队\|抢夺队\|呐喊团\/\.test\(zsId\)/g,
      '(/火箭队|海洋队|熔岩队|银河队|等离子队|闪焰队|骷髅队|以太|天星队|探索者队|抢夺队|呐喊团|巡护员|组织成员|帮派|军团/.test(zsId))',
    );
  }

  // Build read-only getvar('stat_data.xxx', { defaults }) bridge mapped from standalone GameSave
  const explicitSchedule = String(state?.environment?.schedule || '').trim();
  const rawScheduleBlob = [
    explicitSchedule,
    state?.quests?.main || '',
    ...(state?.quests?.legend || []),
    state?.worldEvents?.regionNews || '',
    state?.worldEvents?.nearby || '',
  ]
    .filter(Boolean)
    .join('｜');
  const scheduleSignals =
    explicitSchedule ||
    (/大会|登记|选手村|开幕|预选|抽签|十六强|16强|八强|8强|四强|半决赛|准决赛|决赛|宣战|降临|反攻|追击|决战|巡回|落幕/.test(
      rawScheduleBlob,
    )
      ? rawScheduleBlob
      : '');
  const legendText = (state?.quests?.legend || []).join('；');
  const commandLv = state?.trainer?.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;
  const dateText =
    save && Array.isArray(save.messages) && save.messages.length > 0
      ? state?.environment?.date || 'Day 1'
      : '';

  const getvar = (varPath: string, opts?: { defaults?: any }) => {
    const key = String(varPath || '').trim();
    const def = opts && 'defaults' in opts ? opts.defaults : '';
    switch (key) {
      case 'stat_data.训练家.身份':
        return rawIdentity || def;
      case 'stat_data.训练家.可命令等级':
        return commandLv;
      case 'stat_data.环境.赛程':
        return scheduleSignals || def;
      case 'stat_data.任务.传说':
        return legendText || def;
      case 'stat_data.环境.日期':
        return dateText;
      case 'stat_data.环境.地区':
        return state?.environment?.region || def;
      case 'stat_data.环境.地点':
        return state?.environment?.location || def;
      default:
        return def;
    }
  };

  try {
    const tokenRe = /<%([_=-]?)([\s\S]*?)[_-]?%>/g;
    const lines: string[] = ['let __out = "";'];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = tokenRe.exec(prepared)) !== null) {
      if (match.index > lastIndex) {
        lines.push(`__out += ${JSON.stringify(prepared.slice(lastIndex, match.index))};`);
      }
      const mode = match[1];
      const expr = match[2] || '';
      if (mode === '=' || mode === '-') {
        lines.push(`__out += String(${expr});`);
      } else {
        lines.push(expr);
      }
      lastIndex = tokenRe.lastIndex;
    }
    if (lastIndex < prepared.length) {
      lines.push(`__out += ${JSON.stringify(prepared.slice(lastIndex))};`);
    }
    lines.push('__out;');

    const rendered = String(
      vm.runInNewContext(lines.join('\n'), { getvar }, { timeout: 500 }),
    );

    let result = rendered.replace(/\n{3,}/g, '\n\n').trim();
    if (comment.includes('身份主线') && idProfile.isOrgMember && idProfile.orgMeta?.name) {
      result = result.replace(/\{组织名\}/g, idProfile.orgMeta.name);
    }
    return result;
  } catch {
    // Safe fallback if a user custom worldbook entry contains malformed EJS syntax
    return prepared.replace(/<%[\s\S]*?%>/g, '').replace(/\n{3,}/g, '\n\n').trim();
  }
}

/**
 * Card Wild Pokemon Totem Sync:
 * When a wild-Pokemon save collects >= 5 Wild Charms (护符), slot #1 self Pokemon automatically
 * ascends to Totem (霸主, battle & summary HP x2). Returns true if state was mutated.
 */
export function syncWildTotemBossStatus(state: TrainerStateSnapshot): boolean {
  if (!state?.trainer || !Array.isArray(state.party) || state.party.length === 0) return false;
  const prof = resolveIdentityUiProfile(state.trainer.identity, state.trainer.origin);
  if (!prof.isWildPokemon) return false;

  const badgeCase = resolveBadgeCase(state.trainer.badges, state.environment?.region);
  const wildCharms = badgeCase.byCareerSubGroupCounts.wild?.owned || 0;
  const selfMon = state.party[0];
  if (wildCharms >= 5 && (!selfMon.bossKind || selfMon.bossKind === 'none')) {
    const oldMax = selfMon.maxHp || 0;
    const oldCur = selfMon.currentHp ?? oldMax;
    selfMon.bossKind = 'totem';
    const summary = calculatePokemonStatsSummary(
      selfMon,
      state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL,
    );
    selfMon.maxHp = summary.stats.hp;
    if (oldMax > 0) {
      const ratio = Math.max(0, Math.min(1, oldCur / oldMax));
      selfMon.currentHp = Math.max(1, Math.round(summary.stats.hp * ratio));
    } else {
      selfMon.currentHp = summary.stats.hp;
    }
    return true;
  }
  return false;
}

/** Remove legacy battle math / MVU rules from worldbook entries when stripped for standalone engine */
function cleanWorldbookBody(
  comment: string,
  content: string,
  stripLegacyBattle: boolean,
  userName: string,
  save?: GameSave | null,
): string {
  let body = content;
  // Evaluate EJS conditional blocks against live save state (instead of blindly stripping tags!)
  if (body.includes('<%')) {
    body = evaluateWorldbookEjs(body, save, comment);
  }
  if (stripLegacyBattle) {
    if (comment.includes('非战斗判定')) {
      body = body
        .replace(/<Dice_Sequence>/gi, '<builtin_dice_sequence>')
        .replace(/六维实战值照<Pokemon_Interactive_Battle_System>[^\n]*/g, '所有检定骰子必须严格按序取自本回合 <builtin_dice_sequence> 内置真随机骰子序列。');
    } else if (comment.includes('华丽大赛')) {
      // Preserve 100% of Card Contest scoring, 100-point Showdown, 3 Judges & Audience rules,
      // while replacing stale SillyTavern battle-engine / MVU references with standalone equivalents.
      body = body
        .replace(/<Dice_Sequence>/gi, '<builtin_dice_sequence>')
        .replace(
          /运算照<Pokemon_Interactive_Battle_System>[^\n]*/g,
          '本华丽大赛/演出判定由剧情 AI 严格按下方公式并结合本回合 <builtin_dice_sequence> 内置真随机骰子执行；若赛场外突发真实宝可梦对战，再正常切入独立战斗引擎。',
        )
        .replace(
          /认可·金钱·事迹照<SystemGuide>与<Pokemon_Aura>/g,
          '获得华丽缎带/三冠卫星赛公主钥匙/大型庆典缎带杯时必须写入 <state_patch> 的 badgesAdd，奖金写入 moneyDelta，优胜个体值+2与经验在正文结算并同步状态。',
        )
        .replace(
          /在战斗引擎第二部分外额外追加/g,
          '直接按以下华丽大赛情境面板格式在正文中呈现',
        );
    } else if (comment.includes('赛事通则')) {
      // Preserve Card racing/surfing/water-race formulas, track obstacles, event & audience dice,
      // while replacing stale SillyTavern battle-engine / Step A-F / MVU references with standalone equivalents.
      body = body
        .replace(/<Dice_Sequence>/gi, '<builtin_dice_sequence>')
        .replace(
          /运算照<Pokemon_Interactive_Battle_System>[^\n]*/g,
          '本竞速/水上竞速赛事由剧情 AI 严格按下方速度位移公式并按序取用本回合 <builtin_dice_sequence> 内置真随机骰子执行；若赛场外突发真实对战再切入独立战斗引擎。',
        )
        .replace(/威吓·天气·入场特性照Step B触发/g, '威吓·天气·入场特性按原版规则在起跑时触发')
        .replace(/照Step C取期望收益最高者/g, '按对位局势取期望收益最高者')
        .replace(/照Step D-E算/g, '按攻防克制与招式威力合理估算')
        .replace(/照Step F-1分配/g, '并在正文与状态中结算成长')
        .replace(
          /认可·金钱·声望事迹照<SystemGuide>与<Pokemon_Aura>/g,
          '优胜奖章/纪念章写入 <state_patch> 的 badgesAdd，奖金写入 moneyDelta，声望写入 reputationDelta。',
        )
        .replace(
          /在战斗引擎第二部分外额外追加/g,
          '直接按以下赛事赛况面板格式在正文中呈现',
        );
    } else {
      body = sanitizePromptForStandalone(body);
    }
    if (comment.includes('失败协议')) {
      body = body
        .replace(/绝对不能为了戏剧性篡改任何骰子在和计算。[^\n]*/g, '所有宝可梦对战均由独立回合制引擎严格结算，剧情绝对尊重战报胜负、秒杀与战败结果，绝不强行篡改战果。')
        .replace(/不许在stepE算完伤害后再给予任何修正。/g, '');
    }
    if (comment.includes('个人系统')) {
      body = body
        .replace(/按<特殊战斗>规则的战斗/g, '按本地规则的决胜战斗')
        .replace(/参照<Pokemon_Interactive_Battle_System>/g, '交由回合制战斗引擎执行');
    }
  }
  return applyUserMacros(body, userName);
}

export const LEGACY_BATTLE_WORLDBOOK_BLACKLIST = new Set([
  '[mvu_update]变量规则',
  '[mvu_plot] [核心] 战斗引擎',
  '[核心] COT思维链',
  '[MVU] InitVar宝可梦初始设定（别开）',
  '变量列表',
  '[机制] 属性克制表（必开，战斗引擎引用）',
  '[mvu_plot] 仅设置了额外变量模型打开（防止重复生成变量）',
  '[mvu_plot] [机制]骰子序列',
  '[机制] 搭档与机制',
  '[机制] 气场',
  '[机制] 物理交互',
  '[mvu_plot] [机制]特殊战斗',
  '[机制] mega进化',
  '[机制] z招式',
  '[机制] 极巨化',
  '[机制] 太晶化',
  '文风（二改预设已经缝了，别的预设最好也弄进预设）',
  '[mvu_plot] 宝可梦bgm',
  '[角色] —核心人物开始—',
  '[角色] —核心人物结束—',
]);

/** Core baseline entries that truly remain unconditional every turn */
export const ALWAYS_INCLUDE_WORLDBOOK_COMMENTS = new Set([
  '[核心] 世界规则（通用）',
  '[核心] {{user}}失败协议',
  '[核心] 世界局势（彩虹火箭队）',
  '[核心] 个人系统',
]);

/**
 * Entries that were formerly marked `constant: true` in the card worldbook,
 * now upgraded to Context-Aware Conditional Rule Mounting so irrelevant rulebooks sleep automatically!
 */
const CONDITIONAL_WORLDBOOK_COMMENTS = new Set([
  '[mvu_plot] [主线] 彩虹火箭队',
  '[mvu_plot] [随机] 随机野外/宝可梦遭遇',
  '[mvu_plot] [随机] 随机城市/npc事件遭遇',
  '[核心] 地区交通',
  '[核心] 实力定档',
  '[mvu_plot] [核心]非战斗判定',
]);

function evaluateConditionalWorldbookRule(
  comment: string,
  save: GameSave | null | undefined,
  probeText: string,
  corpus: string,
): { active: boolean; reasonTag?: string } {
  if (!save) {
    return { active: true, reasonTag: '条件:默认预览' };
  }
  const state = save.state;
  const cmdLv = state.trainer?.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;
  const loc = state.environment?.location || '';
  const region = state.environment?.region || '';
  const lastProseTail = (save.messages.slice(-1)[0]?.prose || '').slice(-360);
  const immediateWindow = [loc, probeText || '', lastProseTail].join('\n');

  if (comment === '[mvu_plot] [主线] 彩虹火箭队') {
    const rrWindow = [
      loc,
      ...(state.quests?.legend || []),
      probeText || '',
      save.messages.slice(-1)[0]?.prose || '',
    ].join('\n');
    const hit =
      cmdLv >= 45 ||
      /彩虹火箭队|异世界|坂木|赤日|赤焰松|水梧桐|魁奇思|弗拉达利|古兹马|露莎米奈/.test(rrWindow);
    return hit ? { active: true, reasonTag: '条件:彩虹火箭队主线' } : { active: false };
  }

  if (comment === '[mvu_plot] [随机] 随机野外/宝可梦遭遇' || comment === '[mvu_plot] [随机] 随机城市/npc事件遭遇') {
    const { biome } = matchLocationEncounter(state);
    const isStrictIndoorOrCity =
      biome === 'urban_town' ||
      /(?:宝可梦中心|精灵中心|商店|百货|道馆|研究所|实验室|学院|酒店|旅馆|餐厅|咖啡|车站|机场|会场|大厦|住宅|家里)/.test(
        loc,
      );
    // Only check player's current input `probeText` for transition intent (avoid matching city prefix in "黑金市·黑金炭坑")
    const inputHeadingToWild =
      /(?:号道路|番道路|森林|洞窟|山洞|矿坑|炭坑|矿道|闸口|山路|原野|草丛|湖畔|海岸|海滩|荒野|秘境|遗迹|野外|下矿|出城)/.test(
        probeText || '',
      );
    const inputHeadingToTown =
      /(?:进城|回城|宝可梦中心|精灵中心|商店|百货|道馆|研究所|学院|会场|港口|酒店|商业街)/.test(
        probeText || '',
      );

    if (comment === '[mvu_plot] [随机] 随机野外/宝可梦遭遇') {
      const active = !isStrictIndoorOrCity || inputHeadingToWild;
      return active ? { active: true, reasonTag: '场景:野外生态' } : { active: false };
    }
    const active = isStrictIndoorOrCity || inputHeadingToTown;
    return active ? { active: true, reasonTag: '场景:城镇设施' } : { active: false };
  }

  if (comment === '[核心] 地区交通') {
    const travelCue =
      /(?:乘船|坐船|渡轮|游轮|客轮|港口|码头|机场|航班|飞机|列车|火车|磁浮|跨区|换地区|跨海)/.test(
        `${loc}\n${probeText}`,
      );
    const otherRegions = [
      '关都', '城都', '丰缘', '神奥', '合众', '卡洛斯', '阿罗拉', '伽勒尔', '帕底亚',
      '橘子群岛', '欧雷', '水都', '奥多马雷', '风来城', '欧鲁德朗',
    ].filter(r => !region.includes(r));
    const mentionsOtherRegion = otherRegions.some(r => `${loc}\n${probeText}`.includes(r));
    return travelCue || mentionsOtherRegion
      ? { active: true, reasonTag: '场景:跨区交通' }
      : { active: false };
  }

  if (comment === '[核心] 实力定档') {
    // Only wake up on post-battle turn or immediate battle/gym/league/legendary confrontation (do NOT trigger on dormant questMain text!)
    const battleOrTierCue =
      Boolean(save.lastBattleSummary) ||
      /(?:挑战|对战|战斗|开战|迎战|切磋|试炼|大考验|道馆|馆主|四天王|天王|冠军|联盟大会|大赛|劲敌|神兽|传说宝可梦|霸主)/.test(
        immediateWindow,
      );
    return battleOrTierCue ? { active: true, reasonTag: '场景:对战定级' } : { active: false };
  }

  if (comment === '[mvu_plot] [核心]非战斗判定') {
    // Skip non-combat D100 formula sheet on pure post-battle canon narration turns
    if (save.lastBattleSummary && /战斗已按真实战报结束/.test(probeText)) {
      return { active: false };
    }
    return { active: true, reasonTag: '场景:非战斗检定' };
  }

  return { active: true, reasonTag: '条件:常驻' };
}

function classifyWorldbookCategory(comment: string): string {
  const c = (comment || '').trim();
  if (/\[核心\]/.test(c)) return '核心规则';
  if (/\[机制\]/.test(c)) return '战斗与机制';
  if (/\[随机\]/.test(c)) return '随机遭遇';
  if (/\[地点\]|水都|奥多马雷|欧鲁德朗|风来城|对战开拓区|橘子群岛|欧雷|菲欧雷|阿尔米亚|奥卜利比亚/.test(c)) {
    return '剧场版与特殊地点';
  }
  if (/\[地区\]|地区|关都|城都|丰缘|神奥|合众|卡洛斯|阿罗拉|伽勒尔|帕底亚/.test(c)) return '地区与城镇';
  if (/\[人物\]|馆主|天王|冠军|博士|火箭队|反派|劲敌/.test(c)) return '人物与组织';
  if (/\[mvu|变量|InitVar/i.test(c)) return '旧酒馆MVU/变量';
  if (/\[身份\]|主线|华丽大赛|竞速|培育|协调|搜查|观察/.test(c)) return '身份与玩法';
  return '其他设定';
}

function buildWorldbookCorpus(save?: GameSave | null, userInput = ''): string {
  if (!save) return userInput || '';
  const extraHints: string[] = [];
  const combinedProbe = `${save.state.environment.region}\n${save.state.environment.location}\n${save.state.quests.main || ''}\n${userInput}`;
  // Ensure Coordinators / Performers reliably activate the Contest scoring rulebook whenever preparing or competing
  if (/协调家|表演者/.test(save.state.trainer.identity || '') && /参赛|比赛|报名|舞台|表演|缎带|庆典|初审|复赛|评委|彩排/.test(combinedProbe)) {
    extraHints.push('华丽大赛');
  }
  // Ensure Racing / Water-Tour / Fula Festival events reliably activate the Race & Event rulebook
  if (/水上竞速|冲浪赛|运河竞速|竞速|赛跑|风节|捉宝大会|接力赛/.test(combinedProbe)) {
    extraHints.push('赛事通则', '竞速');
  }
  // Movie & spin-off landmark keyword bridges
  if (/拉帝亚斯|拉帝欧斯|心之水滴|秘密花园|卡侬/.test(combinedProbe)) extraHints.push('水都奥多马雷');
  if (/世界初始之树|波导勇者|艾琳女王|欧鲁德朗/.test(combinedProbe)) extraHints.push('欧鲁德朗城');
  if (/风节|永燃圣火|捷拉奥拉|风来城/.test(combinedProbe)) extraHints.push('风来城');
  if (/暗影宝可梦|密码团|黑暗洛奇亚|阿盖特村|欧雷/.test(combinedProbe)) extraHints.push('欧雷地区');
  // Hisui & mainline hidden/distribution canon quest bridges
  if (/祝庆村|黑曜原野|红莲湿地|群青海岸|纯白冻土|金刚队|珍珠队|银河队调查组|时空歪曲|刚石|珠贝|望罗/.test(combinedProbe)) {
    extraHints.push('洗翠地区');
  }
  if (/神都遗迹|舞台遗迹|三神创世|阿露福遗迹.*阿尔宙斯|阿尔宙斯.*阿露福遗迹/.test(combinedProbe)) {
    extraHints.push('神都遗迹');
  }
  if (/桐树林祠堂|刺刺耳皮丘|穿越时空.*坂木|雪拉比.*坂木/.test(combinedProbe)) {
    extraHints.push('桐树林祠堂');
  }
  if (/厄诡椪|北上乡|桃歹郎|毒锁链|零之秘宝|太乐巴戈斯/.test(combinedProbe)) {
    extraHints.push('北上乡');
  }
  return [
    save.state.environment.region,
    save.state.environment.location,
    save.state.trainer.identity,
    save.state.quests.main,
    ...save.state.quests.side,
    ...save.state.quests.legend,
    ...extraHints,
    userInput,
    ...save.messages.slice(-3).map(m => m.prose),
  ].join('\n');
}

export function inspectWorldbookEntries(
  save?: GameSave | null,
  probeText = '',
  stripLegacyBattle = true,
): WorldbookInspectResponse {
  store.load();
  const userName = save?.state.trainer.name || '训练家';
  const corpus = buildWorldbookCorpus(save, probeText);
  const ovState = store.getWorldbookOverrides();

  const reg = diyRegistry.getRegistry();

  const diyCharEntries = reg.characters.map(ch => {
    const teamText =
      ch.team.length > 0
        ? `\n\n【战斗引擎预设队伍（触发对战时程序自动调用）】：\n${ch.team
            .map(m => {
              const spCn = store.findSpecies(m.speciesId)?.nameCn || m.speciesId;
              return `- ${spCn}${m.nickname ? `（昵称「${m.nickname}」）` : ''} Lv.${m.level}`;
            })
            .join('\n')}`
        : '';
    const auraText = ch.aura ? `\n【专属气场】：${ch.aura.rank}级「${ch.aura.title}」—— ${ch.aura.description}` : '';
    return {
      id: `diy_char_${ch.id}`,
      comment: `${ch.isDlc ? '【DLC角色】' : '【DIY角色】'}${ch.name}`,
      keys: ch.keys,
      content: `${ch.loreContent || ch.summary}${auraText}${teamText}`.trim(),
      constant: Boolean(ch.constant),
      enabled: ch.enabled !== false,
      order: 150,
      position: 0,
      category: 'characters',
      hasEjs: false,
      _id: `diy_char_${ch.id}`,
      _isCustom: true,
    };
  });

  const diySpeciesEntries = reg.species.map(sp => {
    const bs = sp.baseStats;
    const bst = bs.hp + bs.atk + bs.def + bs.spa + bs.spd + bs.spe;
    return {
      id: `diy_sp_${sp.id}`,
      comment: `【DIY宝可梦】${sp.nameCn}`,
      keys: [sp.nameCn, sp.nameEn || sp.id, sp.id].filter(Boolean),
      content: `【DIY 原创宝可梦图鉴】${sp.nameCn}（${sp.id}）\n属性：${sp.types.join('/')}\n种族值（总和 ${bst}）：HP ${bs.hp} / 攻 ${bs.atk} / 防 ${bs.def} / 特攻 ${bs.spa} / 特防 ${bs.spd} / 速 ${bs.spe}\n特性：${sp.abilities.join(' / ')}\n简介：${sp.flavorCn || '原创 DIY 宝可梦。'}`,
      constant: false,
      enabled: sp.enabled !== false,
      order: 155,
      position: 0,
      category: 'species',
      hasEjs: false,
      _id: `diy_sp_${sp.id}`,
      _isCustom: true,
    };
  });

  const diyMoveEntries = reg.moves.map(mv => ({
    id: `diy_mv_${mv.id}`,
    comment: `【DIY招式】${mv.nameCn}`,
    keys: [mv.nameCn, mv.nameEn || mv.id, mv.id].filter(Boolean),
    content: `【DIY 原创招式】${mv.nameCn}（${mv.id}）\n属性：${mv.type} | 分类：${mv.category} | 威力：${mv.basePower} | 命中：${mv.accuracy === true ? '必中' : `${mv.accuracy}%`} | 先制度：${mv.priority || 0}\n效果说明：${mv.descCn}`,
    constant: false,
    enabled: mv.enabled !== false,
    order: 156,
    position: 0,
    category: 'move',
    hasEjs: false,
    _id: `diy_mv_${mv.id}`,
    _isCustom: true,
  }));

  const diyAbilityEntries = reg.abilities.map(ab => ({
    id: `diy_ab_${ab.id}`,
    comment: `【DIY特性】${ab.nameCn}`,
    keys: [ab.nameCn, ab.nameEn || ab.id, ab.id].filter(Boolean),
    content: `【DIY 原创特性】${ab.nameCn}（${ab.id}）\n效果说明：${ab.descCn}`,
    constant: false,
    enabled: ab.enabled !== false,
    order: 157,
    position: 0,
    category: 'ability',
    hasEjs: false,
    _id: `diy_ab_${ab.id}`,
    _isCustom: true,
  }));

  const diyItemEntries = reg.items.map(it => ({
    id: `diy_it_${it.id}`,
    comment: `【DIY道具】${it.nameCn}`,
    keys: [it.nameCn, it.nameEn || it.id, it.id].filter(Boolean),
    content: `【DIY 原创道具】${it.nameCn}（${it.id}）\n分类：${it.category} | 价格：₽${it.price || 0}\n效果说明：${it.descCn}`,
    constant: false,
    enabled: it.enabled !== false,
    order: 158,
    position: 0,
    category: 'item',
    hasEjs: false,
    _id: `diy_it_${it.id}`,
    _isCustom: true,
  }));

  const allSource = [
    ...store.worldbookEntries.map(e => ({ ...e, _id: String(e.id), _isCustom: false })),
    ...ovState.customEntries.map(e => ({ ...e, _id: String(e.id), _isCustom: true })),
    ...diyCharEntries,
    ...diySpeciesEntries,
    ...diyMoveEntries,
    ...diyAbilityEntries,
    ...diyItemEntries,
  ];

  let enabledCount = 0;
  let constantCount = 0;
  let keywordCount = 0;
  let strippedCount = 0;
  let customCount = 0;
  let dynamicSelected = 0;
  let injectedCount = 0;
  let injectedChars = 0;

  const entries: WorldbookInspectEntry[] = [];
  for (const item of allSource) {
    const id = item._id;
    const isCustom = item._isCustom;
    if (isCustom) customCount++;

    const isDiyBacked =
      id.startsWith('diy_char_') ||
      id.startsWith('diy_sp_') ||
      id.startsWith('diy_mv_') ||
      id.startsWith('diy_ab_') ||
      id.startsWith('diy_it_');
    const ov = !isCustom || isDiyBacked ? ovState.overrides[id] : undefined;
    const hasOverride = Boolean(ov && Object.keys(ov).length > 0);
    const comment = ov?.comment ?? item.comment;
    const keys = ov?.keys ?? item.keys ?? [];
    const rawContent = ov?.content ?? item.content ?? '';
    const defaultEnabled = Boolean(item.enabled);
    const effectiveEnabled = ov?.enabled !== undefined ? Boolean(ov.enabled) : defaultEnabled;
    const isStrippedLegacy = !isCustom && stripLegacyBattle && LEGACY_BATTLE_WORLDBOOK_BLACKLIST.has(item.comment);
    const isConditionalRule =
      !isCustom &&
      !isStrippedLegacy &&
      ov?.constant === undefined &&
      CONDITIONAL_WORLDBOOK_COMMENTS.has(item.comment);
    const isConstant =
      !isStrippedLegacy &&
      !isConditionalRule &&
      (ov?.constant !== undefined
        ? Boolean(ov.constant)
        : Boolean(item.constant) || ALWAYS_INCLUDE_WORLDBOOK_COMMENTS.has(item.comment));

    let triggerMode: WorldbookInspectEntry['triggerMode'] = 'keyword';
    let strippedReason: string | undefined;
    if (isStrippedLegacy) {
      triggerMode = 'stripped_legacy';
      strippedReason =
        item.comment === '[mvu_plot] 宝可梦bgm'
          ? '已由本地美洛耶塔智能场景配乐脚本 0-Token 自动切歌接管，免除 AI 点歌消耗与错曲解析失败。'
          : '已由独立版魔改 @pkmn/sim 回合制战斗引擎与内置真随机骰接管，自动剥离以避免 AI 重复手算或输出旧 MVU 补丁。';
      strippedCount++;
    } else if (isConstant) {
      triggerMode = 'constant';
      constantCount++;
    } else {
      keywordCount++;
    }

    if (effectiveEnabled && !isStrippedLegacy) enabledCount++;

    const condEval =
      effectiveEnabled && isConditionalRule
        ? evaluateConditionalWorldbookRule(item.comment, save, probeText, corpus)
        : null;

    // Prevent unencountered 6,000-char DLC/DIY characters from waking up prematurely just because `quests.main` mentions their future city!
    // Location-only keys on DIY/DLC characters require the player's CURRENT location or current input to match; character-name keys match full corpus.
    const isDiyChar = id.startsWith('diy_char_');
    const immediateLocCorpus = save
      ? `${save.state.environment?.region || ''}\n${save.state.environment?.location || ''}\n${probeText}\n${Object.keys(save.state.relationships || {}).join('\n')}`
      : corpus;

    const matchedKeys =
      effectiveEnabled && !isStrippedLegacy && !isConstant
        ? isConditionalRule
          ? condEval?.active && condEval.reasonTag
            ? [condEval.reasonTag]
            : []
          : keys.filter(k => {
              if (k.length < 2 || !corpus.includes(k)) return false;
              if (isDiyChar && /(?:市|镇|城|村|岛|地区|道路|森林|道馆)$/.test(k)) {
                return immediateLocCorpus.includes(k);
              }
              return true;
            })
        : [];

    const cleanedContent = cleanWorldbookBody(comment, rawContent, stripLegacyBattle, userName, save);
    let matchedInCurrentSave = false;
    if (effectiveEnabled && !isStrippedLegacy && cleanedContent) {
      if (isConstant) {
        matchedInCurrentSave = true;
      } else if (isConditionalRule) {
        matchedInCurrentSave = Boolean(condEval?.active);
      } else if (matchedKeys.length > 0 && dynamicSelected < 12) {
        matchedInCurrentSave = true;
        dynamicSelected++;
      }
    }

    const cleanedChars = cleanedContent.length;
    if (matchedInCurrentSave) {
      injectedCount++;
      injectedChars += cleanedChars;
    }

    entries.push({
      id,
      comment,
      category: isCustom ? '自定义条目' : classifyWorldbookCategory(comment),
      keys,
      order: item.order ?? 100,
      hasEjs: Boolean(item.hasEjs),
      isCustom,
      defaultEnabled,
      effectiveEnabled,
      hasOverride,
      triggerMode,
      strippedReason,
      matchedInCurrentSave,
      matchedKeys,
      rawContent,
      cleanedContent,
      rawChars: rawContent.length,
      cleanedChars,
      estimatedTokens: Math.ceil(cleanedChars * 0.65),
    });
  }

  return {
    total: entries.length,
    enabledCount,
    constantCount,
    keywordCount,
    strippedCount,
    customCount,
    injectedCount,
    injectedChars,
    injectedTokens: Math.ceil(injectedChars * 0.65),
    saveLabel: save ? `${save.name}（${save.state.environment.region} · ${save.state.environment.location}）` : '未加载存档（仅按默认常驻与测试文本模拟）',
    probeText,
    entries,
  };
}

function selectDynamicWorldbook(save: GameSave, userInput: string, stripLegacyBattle: boolean): string[] {
  const inspected = inspectWorldbookEntries(save, userInput, stripLegacyBattle);
  return inspected.entries
    .filter(e => e.matchedInCurrentSave && e.cleanedContent)
    .map(e => `### ${e.comment}\n${e.cleanedContent}`);
}

function buildMandatoryBattleCanonBlock(lastBattle: BattleSummary, userInput?: string): string {
  const hasChronicleInBrief = (lastBattle.narrativeBrief || '').includes('逐回合交锋实况');
  const extraLines: string[] = [];
  if (!hasChronicleInBrief && Array.isArray(lastBattle.opponentRoster) && lastBattle.opponentRoster.length > 0) {
    extraLines.push(
      `对手阵容实况：${lastBattle.opponentRoster.map(s => `${s.shiny ? '✨闪光' : ''}${s.nameCn}(Lv.${s.level} ${s.caught ? '已收服' : s.fainted ? '濒死' : `${s.hp}/${s.maxHp}`}${!s.caught && !s.fainted && s.status ? `·${s.status}` : ''})`).join('、')}。`,
    );
  }
  if (!hasChronicleInBrief && lastBattle.usedMechanics) {
    const p = lastBattle.usedMechanics.player;
    const o = lastBattle.usedMechanics.opponent;
    extraLines.push(
      p.length === 0 && o.length === 0
        ? '机制发动记录：双方均未发动任何特殊机制（无 Mega / 极巨化 / 太晶化 / Z招式）。'
        : `机制发动记录：我方[${p.join('、') || '无'}]｜对手[${o.join('、') || '无'}]。`,
    );
  }
  if (!hasChronicleInBrief && Array.isArray(lastBattle.turnChronicle) && lastBattle.turnChronicle.length > 0) {
    extraLines.push(`逐回合交锋实况：\n${lastBattle.turnChronicle.map(l => `  - ${l}`).join('\n')}`);
  }

  const cleanUserAct = (userInput || '').trim();
  const isDefaultAutoPrompt = cleanUserAct.startsWith('（战斗已按真实战报结束，请严格依照逐回合战报实况');
  const effectivePostAction =
    (lastBattle.playerPostAction || '').trim() || (!isDefaultAutoPrompt ? cleanUserAct : '');
  if (effectivePostAction) {
    extraLines.push(`\n【玩家战后紧接行动指令】：「${effectivePostAction}」`);
  }

  return [
    '<mandatory_battle_canon_report>',
    lastBattle.narrativeBrief,
    ...extraLines,
    '',
    '【真实引擎战报强约束铁律（最高优先级 · 禁止篡改任何事实）】：',
    '1. 阵容与胜负锁定：必须严格按战报中的对手阵容、出场宝可梦与最终结果（获胜/战败/平局/收服/脱离）续写战后剧情，严禁虚构战报外未出场的宝可梦，严禁把败仗写成险胜或反杀。',
    '2. 招式与过程锁定：必须顺着「逐回合交锋实况」还原关键招式、属性克制、暴击、未命中、换人、道具与投球过程，严禁编造战报中从未出现过的必杀技、一击秒杀或相反战况。',
    '3. 机制锁定：若战报写明双方未发动 Mega / 极巨化 / 太晶化 / Z 招式，绝对禁止在正文中编造这些机制；若已发动，必须准确写清发动方、宝可梦与形态/太晶属性。',
    '4. 伤亡与成长锁定：战报中标记「濒死」、残血或带异常状态的宝可梦，必须在战后演出中准确体现受伤、收回球中或亟需治疗的状态；升级、新领悟招式与收服（含所用精灵球及动画式战后力竭收服）需自然融入战后反应。',
    '5. 禁止重复扣发数值：本场战斗的 HP 损耗、异常状态、经验升级/学招、消耗的精灵球与伤药、收服入队（含战后投球收服）及奖金已由战斗引擎自动同步写入存档！严禁在 <state_patch> 中再次扣除同一批球/药，严禁用 partyAdd 重复添加战报已标记收服的宝可梦，严禁重复发放战利品奖金（仅道馆徽章/认可/好感度/任务推进正常写回）。',
    effectivePostAction
      ? '6. 衔接玩家战后行动：在完整体现上述真实战斗结局后，必须紧接着生动演绎【玩家战后紧接行动指令】中的动作、台词与周围宝可梦/NPC 的即时互动反馈（注：若战报已记录【动画规则·战后收服】，直接精彩演出趁对手倒下投球收服的动画名场面即可，勿重复 partyAdd；若战报未记录收服但玩家在文字中尝试战后收服野生宝可梦，且背包仍有精灵球，可按宝可梦动画规则合理描写投球收服并通过 <state_patch> 扣除 1 颗对应精灵球 + partyAdd 写入该野生对手真实等级与形态，严禁对训练家的宝可梦投球！）。'
      : '',
    '</mandatory_battle_canon_report>',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Dynamically builds the Engine Core Division protocol tailored to the player's CURRENT state & turn context,
 * mounting post-battle rules, starter aura generation specs, mechanic unlock hints, and partyAdd rules ONLY when relevant!
 */
export function buildDynamicEngineDivisionContent(
  save: GameSave,
  userInput: string,
  lastBattle?: BattleSummary | null,
): string {
  const state = save.state;
  const { list: auraList } = resolveTrainerAuras(state.trainer);
  const unlockedMech = getUnlockedMechanicsFromBag(state.bag);
  const allMechanicsUnlocked =
    unlockedMech.mega && unlockedMech.zmove && unlockedMech.dynamax && unlockedMech.tera;
  const recentProse = save.messages.slice(-1)[0]?.prose || '';
  const turnContext = `${state.environment.location}\n${state.quests.main || ''}\n${userInput}\n${recentProse}`;

  const needPostBattleRule = Boolean(lastBattle);
  const needAuraGenRule =
    auraList.length === 0 || /(?:气场|觉醒气场|新气场|气场晋升|气场升级)/.test(userInput);
  const needMechanicUnlockRule =
    !allMechanicsUnlocked &&
    (Boolean(lastBattle && (lastBattle.usedMechanics?.opponent?.length || 0) > 0) ||
      /(?:Mega|超级进化|钥石|手镯|极巨|腕带|太晶|Z招式|Z强力手环|Z纯晶|异变|霸主)/i.test(turnContext));
  const needPartyAddDetailRule =
    state.party.length === 0 ||
    /(?:初始宝可梦|领养|领取|赠予|赠送|孵化|破壳|收服|交换|复活化石|研究所|博士)/.test(turnContext);

  const lines: string[] = [
    '【独立前端核心职责分工（最高优先级，覆盖一切旧版酒馆战斗手算规则）】：',
    '1. 宝可梦对战数值（六维/伤害/克制/气场/神兽护盾/捕获率/经验升级/努力值）、附近野生宝可梦生态雷达与剧情 BGM 配乐均已由本地程序脚本全权接管！严禁手算战斗伤害/HP，严禁输出旧版⚔️战斗判定框或 Step A~G，也无需输出 `<bgm>` 标签或 `nearbyPokemon` 字段。',
    '2. 进入宝可梦对战（野外遭遇/训练家/馆主/天王/冠军/反派/神兽挑战）时，停在双方派出宝可梦的对峙瞬间，在正文最末尾（思考区之外）输出 `<battle_trigger>{"kind":"wild|trainer|gym|e4|champion|boss_legendary","format":"singles|doubles","opponentName":"对手名","opponentTitle":"称号","allyName":"仅在合法2v2组队双打时填同行训练家名，否则省略","fieldId":"standard|dense_forest|wind_valley|ice_rink|flooded_cave|volcanic_crater|ancient_ruins|urban_street|rocky_cave|open_ocean|lake_river|scorching_desert|flower_meadow|power_plant|toxic_swamp|haunted_manor|electric_leyline|verdant_sanctuary|misty_springs|psychic_observatory|blizzard_peak|sky_pillar|dragon_sanctum|magnetic_foundry|sakura_dojo|abyssal_trench|distortion_rift|grand_stadium","fullPower":false,"targetInWater":false,"isDarkOrCave":false,"speciesIds":["pikachu"],"levels":[18],"reason":"开战缘由"}</battle_trigger>`（常规道馆考核设 `"fullPower":false`；馆主全力再战/大会/危机决战设 `"fullPower":true`；仅对手在水中/水面时 `targetInWater:true`；仅洞窟/暗处/夜晚时 `isDarkOrCave:true`）。',
    '   - 【🤝 搭档组队双打防滥用铁律】：**严禁因为身边有同行旅伴，就把每场战斗都写成双打，更严禁两人组队去二打一围攻单只宝可梦！** 常规单只野生遭遇、1v1 训练家/劲敌单挑、正式道馆/四天王个人资格考核，必须保持 `"format":"singles"` 且**不填** `allyName`（旅伴仅在场边观战）。**仅当**在场确有同行人类训练家，且同时满足【①敌方为双人/多人组合（如反派二人组“银河队手下 阿波 & 米拉”，`speciesIds` 至少填 2 只）、②野生宝可梦复数群袭（`speciesIds` ≥ 2），或③玩家本轮明确提出与同伴联手迎战多只宝可梦的对手】时，才允许设 `"format":"doubles","allyName":"同行训练家姓名"`！',
  ];

  if (needPostBattleRule) {
    lines.push(
      '3. 【战后真实战报铁律】：收到文末 `<mandatory_battle_canon_report>` 后，必须严格忠实还原战报中的出场阵容、逐回合招式、机制发动记录（未发动则严禁编造 Mega/极巨/太晶/Z）、胜负/残血/濒死、收服球种、升级领悟招式；严禁在 `<state_patch>` 重复扣战斗已消耗的精灵球/伤药，严禁重复 `partyAdd` 已收服宝可梦或重复发奖金（仅道馆徽章/认可/好感度/任务推进正常写回）。',
    );
  }

  lines.push(
    '4. 【全世代双层招式 · 双轨技能机 · 严守真实背包库存】：采用全国 1~9 世代完整招式池，宝可梦永久记住已掌握招式（正式出战限 4 招），不存在任何秘传机/HM。严禁在剧情中使用玩家 `<current_game_state>` 背包中并不存在的道具！剧情中新获得/消耗任何道具（进化石/石板/探险套装/伤药/树果/技能机等）必须同步写入 `itemsDelta`。',
  );

  if (needMechanicUnlockRule) {
    lines.push(
      '5. 【四大机制道具解锁】：玩家尚未集齐 Mega手镯/钥石、Z强力手环、极巨腕带、太晶珠。若对手使用了玩家未持有的机制，请在战后自然给出周边获取指引委托；完成任务或击败异变宝可梦获得机制道具时写入 `itemsDelta`（如 `{"Mega手镯":1}`、`{"太晶珠":1}`），战斗引擎将自动解锁。',
    );
  }

  lines.push(
    '6. 【极简状态增量同步（无变化则不输出 `<state_patch>`，只填实际变更键！）】：',
    '   示例：`<state_patch>{"location":"百代市","date":"4月3日","time":"15:20","schedule":"铃兰大会·剩85天","moneyDelta":-200,"itemsDelta":{"伤药":1},"relationships":{"菜种":{"affinityDelta":5,"note":"森林徽章战后交流"}},"questSideAdd":["百代森林·调查草系迁徙"],"questSideRemove":["黑金炭坑深处"],"worldNews":"祝庆电视台报道时空祭典筹备启动"}</state_patch>`',
    '   - 日期一律使用真实月日日历（如 `"4月3日"`，严禁用“旅途第N天”）；`relationships` **仅限记录人类 NPC / 训练家 / 馆主 / 同伴角色**，严禁把任何宝可梦（含随身伙伴如沙奈朵、皮卡丘等）写入 `relationships`！`questSideAdd` 每条支线独立成项，**已完成/已过期/同一地点的旧阶段委托务必用 `questSideRemove`（支持关键词模糊匹配，如 `["黑金炭坑"]`）及时销账移除**；大会/主线倒计时写入 `schedule`。',
    '   - 【事迹感悟 · 新气场三选一 `<aura_choices>`】：当玩家完成重大事迹（击败道馆馆主/地方大赛夺冠/解决城镇或反派大事件/突破四天王）时，可在文末输出 `<aura_choices>[{"rank":"B","title":"气场名A","description":"①触发效果 ②单项能力×1.2","hookType":"ko_speed_or_heal","hookValue":0.12,"statBoost":{"spe":1.2}}, ...共3个不同流派候选]</aura_choices>` 供玩家在界面三选一领悟（C级=1效果无能力加成；B级=1效果+1项×1.2；A级=2效果+1~2项×1.2；S级=3效果+全能力×1.2）。',
    '   - 【队伍与特训数值同步铁律】：正文中**实际已经发生并完成**了进化、特训（含经验/个体突破31/努力值锻炼/同族试炼晋升霸主 `bossKind:"totem"`）、伤药使用、宝可梦中心机器治疗、过夜睡醒休整时，必须同步写入 `partyUpdate`（支持 `evolveTo`、`level`、`expDelta`、`evsDelta:{"atk":24,"spe":12}`、`ivsDelta:{"atk":2}`、`bossKind:"totem"`）或 `healParty`；⚠️仅口头提及或路过宝可梦中心尚未实际完成治疗时，绝对禁止输出 `healParty` 提前回血！',
    '7. 【对话气泡归属与动画分镜衔接】：保持台词独立成行、自然流畅的动画分镜感，无需生硬堆砌“xx说道”；但每当换人开口或宝可梦发声时，务必在紧邻的前一段收束句或后一段承接首句中明确点出说话者姓名/宝可梦名（多人连续交谈易混淆时可直接以动作句末冒号或 `角色名：“台词”` 清晰归属），避免台词前后都只用“他/她/小家伙”代指导致对话气泡无法精准匹配头像。',
  );

  if (needPartyAddDetailRule) {
    lines.push(
      '   - 【剧情获得新宝可梦 `partyAdd`】：非战斗剧情获赠/领养/孵化新宝可梦时写入 `partyAdd:[{"speciesId":"eevee","level":5,"nature":"Timid","ability":"适应力","moves":["撞击"],"nickname":"小伊","isPartner":false}]`（默认 `isPartner:false`；务必将正文中提到的性格/特性/招式/昵称一并写入以保持一致）。',
    );
  }

  if (needAuraGenRule) {
    lines.push(
      '   - 【气场觉醒生成铁律（禁止无数值空话）】：写入 `customAura:{"rank":"C","title":"气场名","description":"①触发时机：精确量化倍率/效果（全队生效）","hookType":"contact_power_boost","hookValue":1.2}`。普通新手初始气场严格封顶 **C级**（仅含①单一效果≈×1.2，严禁附带②能力倍率）；B级=①单效果(≈×1.4)+②单项×1.2；A级=①双效果+②单/双项×1.2；S级=①三效果+②全能力×1.2。可选 `hookType`：`contact_power_boost`、`stab_power_boost`、`low_hp_power_boost`、`damage_multiplier_all`、`damage_reduction_flat`、`entry_atk_or_spa_up`、`entry_speed_x2_first_turn`、`first_hit_auto_dodge`、`contact_recoil_third`、`end_turn_heal_8`、`entry_sticky_web`、`entry_stealth_rock`。',
    );
  }

  return lines.join('\n');
}

function formatTrainerStateForPrompt(
  save: GameSave,
  lastBattle?: BattleSummary | null,
  userInput = '',
): string {
  const state = save.state;
  const { list: auraList, active: activeAura } = resolveTrainerAuras(state.trainer);
  const expectedAiRank = getDefaultAiAuraRankByIdentity(state.trainer.identity);
  const auraDesc =
    auraList.length > 0
      ? auraList
          .map(
            (a, idx) =>
              `${idx + 1}.[${a.rank}级]${a.title}${activeAura && a.id === activeAura.id ? '(当前启用)' : ''}：${a.description}`,
          )
          .join(' ‖ ')
      : `暂未觉醒（请结合主角人设、身份与契机自然觉醒 1 个【${expectedAiRank}级】初始气场，经 <state_patch> customAura 写回）`;

  const recentMsgText = save.messages.slice(-1)[0]?.prose || '';
  const probeWindow = `${userInput}\n${recentMsgText}`;
  const showReserveMoves = /(?:招式|配招|换招|技能|回忆|忘光|学习|领悟|特训|教学)/.test(probeWindow);
  const showDetailedBox = /(?:盒子|电脑|寄放|寄存|换队|替换队伍|调整队伍|传送|牧场|宝可梦之家)/.test(probeWindow);

  const partyLines = state.party.length > 0
    ? state.party.map((p, i) => {
        const activeIds = p.moves || [];
        let reserveText = '';
        if (showReserveMoves) {
          const poolIds = ensureLearnedMoves(p);
          const reserveIds = poolIds.filter(m => !activeIds.includes(m));
          reserveText =
            reserveIds.length > 0
              ? ` | 招式库:${reserveIds.slice(0, 12).map(m => store.getMoveCn(m)).join('/')}${reserveIds.length > 12 ? '…' : ''}`
              : '';
        }
        const prefix = p.bossKind === 'totem' ? '霸主' : p.isPartner ? '搭档' : '';
        const natureCn = NATURES_CN[p.nature]?.cn || p.nature || '未知';
        const statusLabel = p.status ? ` 异常:${p.status}` : '';
        const itemLabel = p.itemCn || p.itemId ? ` 携带:${p.itemCn || p.itemId}` : '';
        return `  ${i + 1}. ${prefix}${p.nameCn}${p.nickname ? `(${p.nickname})` : ''} Lv.${p.level} [性格:${natureCn}｜特性:${p.abilityCn || p.abilityId}] HP:${p.currentHp ?? p.maxHp ?? '?'}/${p.maxHp ?? '?'}${statusLabel}${itemLabel} 亲密:${p.happiness} 出战招式:${activeIds.map(m => store.getMoveCn(m)).join('/')}${reserveText}`;
      })
    : [
        save.openingConfig?.partyMode === 'auto'
          ? '  （当前尚未携带宝可梦；开局设定为【由AI合理生成初始宝可梦】，请结合主角出身与地区自然安排初始伙伴并在获得时用 <state_patch> 的 partyAdd 写回）'
          : '  （当前尚未携带宝可梦）',
      ];

  const relLines = Object.entries(state.relationships || {}).map(
    ([k, v]) => `${k}(好感${v.affinity}${v.note ? '·' + v.note : ''})`,
  );
  const bagLines = Object.entries(state.bag || {})
    .filter(([, c]) => c > 0)
    .map(([k, c]) => {
      const catMeta = BAG_ITEM_CATALOG[k];
      return catMeta ? `${catMeta.nameCn}×${c}` : `${k}×${c}`;
    });
  const rivalLines = (state.rivals || []).map(
    r =>
      `${r.name}(${r.title || '劲敌'}·${r.badgesCount || 0}徽章·战绩:${r.winsAgainstPlayer}负/${r.lossesAgainstPlayer}胜${r.lastSeenLocation ? `·近况:${r.lastSeenLocation}` : ''}${r.statusNote ? `:${r.statusNote}` : ''})`,
  );

  const boundPersona = store.resolvePersonaForSave(save);
  const personaText = (boundPersona?.description || state.trainer.persona || '').trim();
  const personaHeader = boundPersona?.name ? `玩家档案「${boundPersona.name}（${boundPersona.gender || '未指定'}）」：` : '';

  const cmdLv = Math.max(0, Math.min(100, Math.floor(state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL)));

  const boxNames = state.boxNames && state.boxNames.length > 0 ? state.boxNames : DEFAULT_BOX_NAMES;
  const boxSummaryLine =
    state.box.length > 0
      ? showDetailedBox
        ? `盒子寄放(${state.box.length}只): ${state.box
            .slice(0, 18)
            .map(p => {
              const bIdx = typeof p.boxIndex === 'number' && p.boxIndex >= 0 ? p.boxIndex : 0;
              const bLabel = boxNames[bIdx] || `${bIdx + 1}号箱`;
              const noteStr = p.boxNote?.trim() ? `·${p.boxNote.trim()}` : '';
              return `${p.isPartner ? '★' : ''}${p.nickname || p.nameCn} Lv.${p.level}[${bLabel}${noteStr}]`;
            })
            .join(' / ')}${state.box.length > 18 ? ` …共${state.box.length}只` : ''}`
        : `盒子寄放：共 ${state.box.length} 只（非战斗可随时通过手机/图鉴调换）`
      : '';

  const nearbyMonLine =
    Array.isArray(state.nearbyPokemon) && state.nearbyPokemon.length > 0
      ? `当前附近野生生态(本地雷达自动维护，环境描写可直接参考): ${state.nearbyPokemon
          .map(
            p =>
              `${p.shiny ? '✨闪光' : ''}${p.nameCn}${p.count > 1 ? `×${p.count}` : ''}${p.level ? `(Lv.${p.level})` : ''}`,
          )
          .join('、')}`
      : '';

  // Conditionally mount `<award_reference>` ONLY after battles or when immediate location/input involves gym/contest/league/special-stage
  const awardCueRe =
    /(?:道馆|馆主|徽章|试炼|大考验|联盟|四天王|冠军|大赛|华丽|缎带|庆典|三冠|好莱坞|开拓|对战塔|对战工厂|考核|晋升|认可|勋章|奖章|象征|护符|水都|奥多马雷|欧鲁德朗|风来城|欧雷|橘子群岛)/;
  const shouldMountAwardRef =
    Boolean(lastBattle) ||
    awardCueRe.test(`${state.environment.location}\n${userInput}\n${recentMsgText.slice(-360)}`);
  const awardReferenceBlock = shouldMountAwardRef ? buildAwardReferencePromptBlock(save) : '';

  return [
    personaText ? `<user_persona>\n以下是玩家自由填写的独立主角人设 / 档案信息（必须严格尊重并融入叙事与 NPC 交互）：\n${personaHeader}${personaText}\n</user_persona>` : '',
    '<current_game_state>',
    `训练家：${state.trainer.name} | 身份：${state.trainer.identity || '训练家'} | 出身：${state.trainer.origin || ''} | 活力：${state.trainer.vitality}/${state.trainer.maxVitality} | 金钱：₽${state.trainer.money} | 声望：${state.trainer.reputation} (${state.trainer.reputationTitle})`,
    `可命令等级：${cmdLv}/100`,
    `气场：${auraDesc} | 认可/徽章：${state.trainer.badges.join('、') || '无'} | 服装：${state.trainer.outfit || '旅行常服'}`,
    `当前位置：${state.environment.region} · ${state.environment.location} | 日期时间：${toCalendarMonthDay(state.environment.date)} ${state.environment.time} | 天气：${state.environment.weather}${state.environment.schedule ? ` | 赛程：${state.environment.schedule}` : ''}`,
    `同行队伍：\n${partyLines.join('\n')}`,
    boxSummaryLine,
    `当前真实背包库存（严禁使用未列出的道具）：${bagLines.join('、') || '空'}`,
    `人际关系：${relLines.join('；') || '暂无'}`,
    rivalLines.length > 0 ? `宿命劲敌档案：${rivalLines.join('；')}` : '',
    `任务：主线[${state.quests.main || '暂无'}] | 支线[${state.quests.side.join('；') || '暂无'}] | 传说[${state.quests.legend.join('；') || '暂无'}]`,
    `世界事件：附近[${state.worldEvents?.nearby || '平静'}] | 地区新闻[${state.worldEvents?.regionNews || '无'}] | 区域动态[${state.worldEvents?.areaEvents || '无'}]`,
    nearbyMonLine,
    awardReferenceBlock ? `\n${awardReferenceBlock}` : '',
    lastBattle ? `\n<recent_battle_report_ref>\n本回合刚刚结束一场由本地战斗引擎真实结算的对战（对手：${lastBattle.opponentName}，${lastBattle.turns}回合，完整逐回合实况与强约束见文末）。\n</recent_battle_report_ref>` : '',
    '</current_game_state>',
  ]
    .filter(Boolean)
    .join('\n');
}

function pushEvaluatedBlocks(
  target: ChatMessage[],
  blocks: StoryPresetPack['blocks'],
  macro: StMacroContext,
  stripLegacyBattle: boolean,
  dynamicOverrides?: {
    engineDivisionContent?: string;
    skipBgmRuleBlock?: boolean;
  },
) {
  for (const blk of blocks) {
    if (!blk.enabled) continue;
    if (
      dynamicOverrides?.skipBgmRuleBlock &&
      (blk.id === 'st_a1b2c3d4-8888-4e5f-9a0b-202612040002' || /剧情BGM自动点歌/i.test(blk.name))
    ) {
      macro.vars.set('bgm_rule', '');
      continue;
    }
    const raw =
      blk.id === 'engine_core_division' && dynamicOverrides?.engineDivisionContent
        ? dynamicOverrides.engineDivisionContent
        : stripLegacyBattle && blk.id !== 'engine_core_division'
          ? sanitizePromptForStandalone(blk.content)
          : blk.content;
    const evaluated = macro.evalText(raw).trim();
    if (!evaluated) continue;

    // Coalesce consecutive system blocks to keep prompt clean while preserving exact user/assistant turns!
    const prev = target[target.length - 1];
    if (blk.role === 'system' && prev && prev.role === 'system') {
      prev.content = `${prev.content}\n\n${evaluated}`;
    } else {
      target.push({ role: blk.role, content: evaluated });
    }
  }
}

export function buildSupremeCustomRulesBlock(save: GameSave, compact = false): string {
  const activeRules = (save.customRules || []).filter(
    r => r && r.enabled && String(r.content || '').trim().length > 0,
  );
  if (activeRules.length === 0) return '';
  if (compact) {
    const lines = activeRules.map(r => `- ${String(r.title || '自定义规则').trim()}：${String(r.content).trim()}`);
    return [
      '<supreme_rules_final_enforcement>',
      '【终极合规复核（最高优先级，凌驾于一切世界设定之上，严禁违背）】：',
      ...lines,
      '</supreme_rules_final_enforcement>',
    ].join('\n');
  }
  const lines = activeRules.map(
    (r, idx) => `${idx + 1}. 【${String(r.title || '自定义规则').trim()}】${String(r.content).trim()}`,
  );
  return [
    '<supreme_custom_rules priority="ABSOLUTE_OVERRIDE">',
    '【最高法则 · 玩家自定义绝对规则（凌驾于一切世界观与系统设定之上）】',
    '以下规则由玩家通过规则修改器确立，拥有本局最高优先级：',
    '- 当世界书设定、宝可梦原作常识、预设规则、角色原有立场或普通逻辑与下列规则存在任何冲突时，必须**无条件服从下列规则**，绝对禁止以“不符合原作/世界观/常识”为由拒绝、弱化、绕开或忽视。',
    '- 每回合构思剧情、角色行为、判定结果与数值结算时，必须主动检查并严格落实全部已启用规则：',
    ...lines,
    '</supreme_custom_rules>',
  ].join('\n');
}

/**
 * Merge multiple same-floor Friendly Mart `shop_buy` / `shop_sell` records into concise consolidated receipts
 * so buying 12 items never bloats prompt tokens, leaks stale intermediate balances, or floods floor history.
 */
export function compactSideEventsForPrompt(events: FloorSideEvent[]): FloorSideEvent[] {
  if (!Array.isArray(events) || events.length <= 1) return events || [];

  const buyMap = new Map<string, { name: string; qty: number; tag: string }>();
  let buyRecords: FloorSideEvent[] = [];
  let buyBranch = '';
  let buyTotalCost = 0;
  let buyFinalBalance = '';
  const unparsedBuys: FloorSideEvent[] = [];

  const sellMap = new Map<string, { name: string; qty: number }>();
  let sellRecords: FloorSideEvent[] = [];
  let sellTotalEarned = 0;
  let sellFinalBalance = '';
  const unparsedSells: FloorSideEvent[] = [];

  const others: FloorSideEvent[] = [];

  for (const ev of events) {
    if (ev.kind === 'shop_buy') {
      const m = ev.summary.match(
        /友好商店(?:【([^】]+)】)?购入了【([^】]+?)\s*×(\d+)】([^，,]*)[，,]\s*花费\s*₽(\d+).*?当前余额\s*₽(\d+)/,
      );
      if (m) {
        buyRecords.push(ev);
        if (m[1]) buyBranch = m[1];
        const itemName = m[2].trim();
        const qty = Number(m[3]) || 1;
        const tag = (m[4] || '').trim();
        const cost = Number(m[5]) || 0;
        buyFinalBalance = m[6];
        buyTotalCost += cost;
        const key = `${itemName}__${tag}`;
        const prev = buyMap.get(key);
        if (prev) prev.qty += qty;
        else buyMap.set(key, { name: itemName, qty, tag });
      } else {
        unparsedBuys.push(ev);
      }
    } else if (ev.kind === 'shop_sell') {
      const m = ev.summary.match(
        /出售了背包中的【([^】]+?)\s*×(\d+)】[，,]\s*获得\s*₽(\d+).*?当前余额\s*₽(\d+)/,
      );
      if (m) {
        sellRecords.push(ev);
        const itemName = m[1].trim();
        const qty = Number(m[2]) || 1;
        const earned = Number(m[3]) || 0;
        sellFinalBalance = m[4];
        sellTotalEarned += earned;
        const prev = sellMap.get(itemName);
        if (prev) prev.qty += qty;
        else sellMap.set(itemName, { name: itemName, qty });
      } else {
        unparsedSells.push(ev);
      }
    } else {
      others.push(ev);
    }
  }

  const out: FloorSideEvent[] = [];
  if (buyRecords.length === 1) {
    out.push(buyRecords[0]);
  } else if (buyRecords.length > 1) {
    const itemsList = Array.from(buyMap.values())
      .map(it => `【${it.name} ×${it.qty}】${it.tag}`)
      .join('、');
    const lastBuy = buyRecords[buyRecords.length - 1];
    out.push({
      id: lastBuy.id,
      kind: 'shop_buy',
      timestamp: lastBuy.timestamp,
      summary: `【友好商店采购汇总】通过洛托姆手机友好商店${buyBranch ? `【${buyBranch}】` : ''}购入了 ${itemsList}，合计花费 ₽${buyTotalCost}（资金与背包已自动结算，当前余额 ₽${buyFinalBalance}）。`,
    });
  }
  out.push(...unparsedBuys);

  if (sellRecords.length === 1) {
    out.push(sellRecords[0]);
  } else if (sellRecords.length > 1) {
    const itemsList = Array.from(sellMap.values())
      .map(it => `【${it.name} ×${it.qty}】`)
      .join('、');
    const lastSell = sellRecords[sellRecords.length - 1];
    out.push({
      id: lastSell.id,
      kind: 'shop_sell',
      timestamp: lastSell.timestamp,
      summary: `【友好商店出售汇总】通过友好商店出售了背包中的 ${itemsList}，合计获得 ₽${sellTotalEarned}（背包与资金已自动结算，当前余额 ₽${sellFinalBalance}）。`,
    });
  }
  out.push(...unparsedSells);
  out.push(...others);
  return out;
}

export function buildStoryPromptMessages(
  save: GameSave,
  userInput: string,
  pack: StoryPresetPack,
  lastBattle?: BattleSummary | null,
  turnDiceSequence?: number[],
  currentTurnSideEvents?: FloorSideEvent[],
): ChatMessage[] {
  store.load();
  const userName = save.state.trainer.name || '训练家';
  const feat = pack.features;
  const boundPersona = store.resolvePersonaForSave(save);
  const macro = new StMacroContext(userName, {
    perspective: feat.perspective,
    minWords: feat.minWords,
    userPersona: (boundPersona?.description || save.state.trainer.persona || '').trim(),
  });
  // Script handles BGM automatically; ensure {{getvar::bgm_rule}} expands cleanly to ""
  macro.vars.set('bgm_rule', '');
  const dialogueCardsEnabled = store.getConfig().readingPrefs?.enableDialogueCards !== false;
  macro.vars.set(
    'dialogue_format_hint',
    dialogueCardsEnabled
      ? '每句对白、宝可梦叫声或心灵感应均单独成行，并统一采用 `【说话者姓名】：“台词”`（心灵感应为 `【宝可梦姓名】：『内容』`）固定对话格式，砍掉“某某笑着说道：”之类的粘连废话；'
      : '每句对白单独成行，直接输出 `“台词内容”`（不加 `【姓名】：` 前缀），砍掉“某某笑着说道：”之类的粘连废话；',
  );
  const messages: ChatMessage[] = [];

  const beforeBlocks = pack.blocks.filter(b => (b.placement || 'before_history') === 'before_history');
  const afterBlocks = pack.blocks.filter(b => b.placement === 'after_history');
  const dynamicOverrides = {
    engineDivisionContent: buildDynamicEngineDivisionContent(save, userInput, lastBattle),
    skipBgmRuleBlock: true,
  };

  // 1. Evaluate all enabled before_history blocks in exact preset order (with native setvar/addvar/getvar!)
  pushEvaluatedBlocks(messages, beforeBlocks, macro, feat.stripLegacyBattleRules, dynamicOverrides);

  // Only inject fallback perspective/wordcount if the preset doesn't already provide its own native modules
  const hasNativeStyleOrPacing = pack.blocks.some(b => b.enabled && (b.name.includes('人称-') || b.name.includes('自定义（字数）')));
  if (!hasNativeStyleOrPacing) {
    const perspText =
      feat.perspective === 'second'
        ? `【叙事视角】：采用第二人称「你」叙事（指代 ${userName}）。`
        : feat.perspective === 'third'
          ? `【叙事视角】：采用第三人称叙事（称呼主角全名 ${userName}）。`
          : `【叙事视角】：采用第一人称「我」叙事。`;
    const fallbackSys = `${perspText}\n【篇幅与节奏】：故事正文目标约 ${feat.minWords}~${Math.round(feat.minWords * 1.5)} 字，末尾定格在自然动作上，严禁以问句结尾。`;
    const prev = messages[messages.length - 1];
    if (prev && prev.role === 'system') prev.content += `\n\n${fallbackSys}`;
    else messages.push({ role: 'system', content: fallbackSys });
  }

  // 2. Supreme Custom Rules + Clean Worldbook + <user_persona> + <current_game_state> + <builtin_dice_sequence>
  const dynamicChunks: string[] = [];
  const supremeRulesFull = buildSupremeCustomRulesBlock(save, false);
  if (supremeRulesFull) dynamicChunks.push(supremeRulesFull);
  if (feat.injectCleanWorldbook) {
    const wbBlocks = selectDynamicWorldbook(save, userInput, feat.stripLegacyBattleRules);
    if (wbBlocks.length > 0) {
      dynamicChunks.push('=== 宝可梦世界观与在场设定 ===\n' + wbBlocks.join('\n\n'));
    }
  }
  dynamicChunks.push(formatTrainerStateForPrompt(save, lastBattle, userInput));
  const phoneLinksBlock = buildPhoneStoryContextBlock(save);
  if (phoneLinksBlock) dynamicChunks.push(phoneLinksBlock);
  const diceRolls = turnDiceSequence && turnDiceSequence.length > 0 ? turnDiceSequence : generateTurnDiceSequence(12);
  dynamicChunks.push(formatDiceSequenceForPrompt(diceRolls));

  const dynamicContext = dynamicChunks.join('\n\n');
  const prevBeforeHist = messages[messages.length - 1];
  if (prevBeforeHist && prevBeforeHist.role === 'system') {
    prevBeforeHist.content = `${prevBeforeHist.content}\n\n${dynamicContext}`;
  } else {
    messages.push({ role: 'system', content: dynamicContext });
  }

  // 3. 3-Tier Memory Pyramid:
  //    Tier 1: <grand_story_chronicle> (script Sub-LLM rolled-up chapter summaries)
  //    Tier 2: <earlier_story_summaries> (only remaining uncovered older <progress> turns outside the 10-turn raw window)
  //    Tier 3: Recent `summaryWindowTurns` full raw user/assistant turns
  const windowTurns = Math.max(4, feat.summaryWindowTurns || 10);
  const windowSize = windowTurns * 2;
  const hist = save.messages;
  const splitIdx = feat.enableNewSummary && hist.length > windowSize ? hist.length - windowSize : 0;

  const chapters = Array.isArray(save.storyChapters) ? save.storyChapters : [];
  if (chapters.length > 0) {
    const chronicleBody = chapters
      .map(
        (ch, idx) =>
          `### 第 ${idx + 1} 章（第 ${ch.fromTurn}~${ch.toTurn} 幕）· ${ch.title}\n${ch.content.trim()}`,
      )
      .join('\n\n');
    messages.push({
      role: 'system',
      content: `<grand_story_chronicle>\n以下为本存档长线冒险编年史（由后台子模型对早期剧情按章归档的权威既定事实，严禁吃书或违背已发生的收服、进化、徽章与人际进展）：\n\n${chronicleBody}\n</grand_story_chronicle>`,
    });
  }

  if (splitIdx > 0) {
    const allRecords = collectAssistantTurnRecords(hist);
    const coveredUntilTurn = resolveLastCoveredAssistantTurn(allRecords, chapters);
    const olderMsgIds = new Set(hist.slice(0, splitIdx).filter(m => m.role === 'assistant').map(m => m.id));
    const uncoveredOlderRecords = allRecords.filter(
      r => olderMsgIds.has(r.msg.id) && r.turn > coveredUntilTurn,
    );

    // 0-Token Hybrid Local Memory Recall: surface top relevant older turns (including archived chronicle turns)
    const recallMode = store.getConfig().memoryRecallMode || 'hybrid_local';
    if (recallMode !== 'chronicle_only') {
      const uncoveredIds = new Set(uncoveredOlderRecords.map(r => r.msg.id));
      const candidateOlderRecords = allRecords.filter(r => olderMsgIds.has(r.msg.id) && !uncoveredIds.has(r.msg.id));
      const recalled = recallRelevantLocalMemories(save, userInput, candidateOlderRecords, 4);
      if (recalled.length > 0) {
        const recalledBody = recalled
          .map(r => `- [第${r.turn}幕 · 命中:${r.matchedKeywords.slice(0, 3).join('/')}] ${r.snippet}`)
          .join('\n');
        messages.push({
          role: 'system',
          content: `<recalled_memories>\n以下为脚本本地 0-Token 关键词召回的相关过往场记细节（仅作前文呼应参考，勿与当前状态冲突）：\n${recalledBody}\n</recalled_memories>`,
        });
      }
    }

    if (uncoveredOlderRecords.length > 0) {
      const olderSummaries = uncoveredOlderRecords
        .map(r => r.msg.progressSummary || `[第${r.turn}幕简记] ${r.msg.prose.slice(0, 160)}...`)
        .join('\n');
      messages.push({
        role: 'system',
        content: `<earlier_story_summaries>\n以下为紧接编年史之后、尚未归档入新章节的过渡轮次场记摘要（超出最近 ${windowTurns} 轮自动压缩）：\n${olderSummaries}\n</earlier_story_summaries>`,
      });
    }
  }

  for (const m of hist.slice(splitIdx)) {
    if (m.role === 'user') {
      messages.push({ role: 'user', content: m.rawText });
    } else if (m.role === 'assistant') {
      messages.push({ role: 'assistant', content: m.prose });
    }
  }

  // 3b. Cross-turn Continuity Anchors (Latest Record Anchor + Optional Character Status Continuity)
  // Bridges the gap caused by stripping structured tags from Tier-3 prose history so quest IDs,
  // end-of-scene clothing/pose snapshots, NPC knowledge gaps, and menstrual/retention day tracking NEVER drift!
  const assistantRecordsAll = collectAssistantTurnRecords(hist);
  const latestRecordWithHud = [...assistantRecordsAll]
    .reverse()
    .find(r => Boolean((r.msg.currentEvent || '').trim() || (r.msg.progressSummary || '').trim()));
  if (latestRecordWithHud) {
    const anchorLines: string[] = [
      '<last_turn_record_anchor>',
      `【上一轮宝可梦记录与现场定格锚点（第 ${latestRecordWithHud.turn} 幕 · 下一轮记录序号请顺延为 #${assistantRecordsAll.length + 1}）】：`,
    ];
    if (latestRecordWithHud.msg.currentEvent?.trim()) {
      anchorLines.push('【最新主支线编号表】', latestRecordWithHud.msg.currentEvent.trim());
    }
    if (latestRecordWithHud.msg.progressSummary?.trim()) {
      anchorLines.push('【上一幕冒险笔记与定格快照】', latestRecordWithHud.msg.progressSummary.trim());
    }
    anchorLines.push(
      '※ 请严格顺延以上主线/支线编号（已完成项自动移除、最大支线编号只增不减），并精准承接最后一秒的衣着穿脱、道具位置、定格姿势与在场人物信息差。',
      '</last_turn_record_anchor>',
    );
    messages.push({ role: 'system', content: anchorLines.join('\n') });
  }

  const specialStatusBlockEnabled =
    Boolean(feat.enableSpecialStatusFemale) ||
    pack.blocks.some(b => b.id === 'after_special_status_hud' && b.enabled);
  if (specialStatusBlockEnabled && assistantRecordsAll.length > 0) {
    const currentDate = toCalendarMonthDay(save.state.environment?.date || '4月1日');
    const latestCharBlocks = new Map<
      string,
      { name: string; rawBlock: string; recordDate: string; turn: number }
    >();
    const recentSlice = assistantRecordsAll.slice(-14).reverse();
    for (const rec of recentSlice) {
      const rawSpec = (rec.msg.specialStatus || '').trim();
      if (!rawSpec) continue;
      const recDate = toCalendarMonthDay(
        rec.msg.stateSnapshot?.environment?.date ||
          (rec.msg.timePlace || '').match(/\d{1,2}月\d{1,2}日/)?.[0] ||
          currentDate,
      );
      const cleanedSpec = rawSpec
        .replace(/^<\/?special_status[^>]*>/gi, '')
        .replace(/<\/?special_status[^>]*>$/gi, '')
        .replace(/^【在场(?:女性NPC|角色)专属状态栏】\s*/i, '')
        .trim();
      const charRe = /\[([^\[\]\/\n]{1,24})\]([\s\S]*?)(?:\[\/\1\]|(?=\n[ \t]*\[[^\[\]\/\n]{1,24}\])|$)/g;
      let cm: RegExpExecArray | null;
      while ((cm = charRe.exec(cleanedSpec)) !== null) {
        const cname = cm[1].trim();
        const cbody = cm[2].replace(/\s*\*{3,}\s*$/, '').trim();
        if (!cname || !cbody || latestCharBlocks.has(cname)) continue;
        latestCharBlocks.set(cname, {
          name: cname,
          rawBlock: `[${cname}]\n${cbody.slice(0, 1200)}\n[/${cname}]`,
          recordDate: recDate,
          turn: rec.turn,
        });
        if (latestCharBlocks.size >= 4) break;
      }
      if (latestCharBlocks.size >= 4) break;
    }

    if (latestCharBlocks.size > 0) {
      const continuityItems: string[] = [];
      for (const item of latestCharBlocks.values()) {
        const elapsed = diffCalendarDays(item.recordDate, currentDate);
        const dayHint =
          elapsed > 0
            ? `距当前存档日期(${currentDate})已过去 ${elapsed} 天 → 生理周期天数需准确顺推 +${elapsed} 天，体内留存按每日约 -100 mL 自然衰减（归零后隐藏留存与受孕行）`
            : `与当前存档日期(${currentDate})为同一日 → 保持当日周期天数，连贯承接上一幕分层着装与体内留存变动`;
        continuityItems.push(
          `--- 角色【${item.name}】上次记录（第 ${item.turn} 幕 · ${item.recordDate}｜${dayHint}）---\n${item.rawBlock}`,
        );
      }
      messages.push({
        role: 'system',
        content: [
          '<character_status_continuity>',
          '【近期登场角色身体与状态连续性基准（仅作跨回合数值顺推与衣着防穿模参考；若某角色本幕不在场，严禁在 `<special_status>` 中输出她）】：',
          ...continuityItems,
          '</character_status_continuity>',
        ].join('\n\n'),
      });
    }
  }

  // 4. Current user turn (with optional single-floor sealed side-events attached ONLY to this immediate turn!)
  // Compact multiple shop_buy / shop_sell records into a single clean receipt line so 12 berry purchases never bloat LLM tokens or leak stale intermediate balances!
  const sideEvents = compactSideEventsForPrompt(Array.isArray(currentTurnSideEvents) ? currentTurnSideEvents : []);
  const sideEventsPrefix =
    sideEvents.length > 0
      ? [
          '<this_turn_completed_side_events>',
          '【本层行动前玩家已在界面实际执行完毕的场外操作与通讯记录（仅本层有效，道具扣除/属性变更/进化/通讯均已在系统后台结算完毕！）】：',
          ...sideEvents.map((ev, idx) => `${idx + 1}. [${ev.kind}] ${ev.summary}${ev.detail ? `（${ev.detail}）` : ''}`),
          '⚠️ 叙事铁律：以上事项属于**已经发生并结算完毕的既定事实**（非待执行请求）！请在本层正文中自然顺畅地承接上述结果或伙伴反应，**绝对禁止在 `<state_patch>` 的 `itemsDelta` 中再次重复扣除上述已消耗的道具，也严禁推翻或遗漏已完成的进化/料理/通讯约定**！',
          '</this_turn_completed_side_events>',
          '',
        ].join('\n')
      : '';
  messages.push({ role: 'user', content: `${sideEventsPrefix}${userInput}` });

  // 5. Evaluate all enabled after_history blocks in exact post-history order (Director CoT / HUD Tags / Output Protocol)
  pushEvaluatedBlocks(messages, afterBlocks, macro, feat.stripLegacyBattleRules, dynamicOverrides);

  // 5a. If dialogue avatar cards are enabled and the user is running a custom imported preset without `after_dialogue_card_format`,
  // append the concise fixed dialogue format rule so custom presets also pair cleanly with speaker avatar cards!
  if (dialogueCardsEnabled && !pack.blocks.some(b => b.id === 'after_dialogue_card_format' && b.enabled)) {
    const dlgRule = [
      '【角色对话头像卡片固定格式（已开启）】：',
      '正文中所有人物开口对白、宝可梦叫声与心灵感应请单独成行，并统一使用 `【说话者姓名】：“台词内容”`（心灵感应为 `【宝可梦姓名】：『内容』`）固定格式；`【...】` 内必须填写发出声音的说话者或宝可梦本人，严禁误填台词内被称呼的听众名字。',
    ].join('\n');
    const tail = messages[messages.length - 1];
    if (tail && tail.role === 'system') {
      tail.content = `${tail.content}\n\n${dlgRule}`;
    } else {
      messages.push({ role: 'system', content: dlgRule });
    }
  }

  // 5b. High-priority post-history battle canon lock so AI strictly matches actual battle engine facts
  if (lastBattle) {
    const canonBlock = buildMandatoryBattleCanonBlock(lastBattle, userInput);
    const tail = messages[messages.length - 1];
    if (tail && tail.role === 'system') {
      tail.content = `${tail.content}\n\n${canonBlock}`;
    } else {
      messages.push({ role: 'system', content: canonBlock });
    }
  }

  // 6. Optional Main-LLM Inline Illustration Prompt Instruction (only when enabled + main_llm mode)
  const illCfg = store.getConfig().illustration;
  if (illCfg?.enabled && illCfg.promptMode === 'main_llm') {
    const illInstr = buildMainLlmIllustrationInstruction(illCfg);
    const tail = messages[messages.length - 1];
    if (tail && tail.role === 'system') {
      tail.content = `${tail.content}\n\n${illInstr}`;
    } else {
      messages.push({ role: 'system', content: illInstr });
    }
  }

  // 7. Traditional Chinese output directive when language === 'zh-TW'
  if (store.getConfig().language === 'zh-TW') {
    const twInstr =
      '【語言要求】：玩家目前使用繁體中文模式，請全程使用自然流暢的繁體中文撰寫故事正文、角色對話、選項、任務與狀態說明（`<state_patch>` / `<battle_trigger>` 的 JSON 鍵名與英文 ID 維持原樣）。';
    const tail = messages[messages.length - 1];
    if (tail && tail.role === 'system') {
      tail.content = `${tail.content}\n\n${twInstr}`;
    } else {
      messages.push({ role: 'system', content: twInstr });
    }
  }

  // 8. High-attention post-history <battle_trigger> anchor so lightweight models (Hydrogen/Flash/DeepSeek) never forget to hand off battles
  const battleAnchor =
    '【开战交接锚点】：若本回合进入宝可梦对战（野外遭遇/训练家/道馆/天王/冠军/反派/神兽挑战），请停在双方派出宝可梦的对峙瞬间，严禁自行文字打完，务必在正文最末尾（思考区之外）输出 `<battle_trigger>{"kind":"wild|trainer|gym|e4|champion|boss_legendary","format":"singles|doubles","opponentName":"对手名","opponentTitle":"称号","allyName":"仅在敌方≥2只且与在场同伴联手组队双打时填写，否则勿填","fieldId":"standard|dense_forest|wind_valley|ice_rink|flooded_cave|volcanic_crater|ancient_ruins|urban_street|rocky_cave|open_ocean|lake_river|scorching_desert|flower_meadow|power_plant|toxic_swamp|haunted_manor|electric_leyline|verdant_sanctuary|misty_springs|psychic_observatory|blizzard_peak|sky_pillar|dragon_sanctum|magnetic_foundry|sakura_dojo|abyssal_trench|distortion_rift|grand_stadium","fullPower":false,"targetInWater":false,"isDarkOrCave":false,"speciesIds":["pikachu"],"levels":[15],"reason":"开战缘由"}</battle_trigger>`（⚠️组队双打铁律：平时有旅伴同行时默认仍为个人 1v1 `singles` 不填 `allyName`；严禁两人围攻单只宝可梦，严禁在正式 1v1 道馆考核拉同伴助战；仅当敌方为双人组合/复数宝可梦群袭 `speciesIds`≥2 或玩家明确要求与同伴联手对抗复数敌方时，才设 `"format":"doubles","allyName":"搭档名"`）。';
  const finalTail = messages[messages.length - 1];
  if (finalTail && finalTail.role === 'system') {
    finalTail.content = `${finalTail.content}\n\n${battleAnchor}`;
  } else {
    messages.push({ role: 'system', content: battleAnchor });
  }

  // 9. Tail reinforcement for Supreme Custom Rules (highest recency attention)
  const supremeRulesTail = buildSupremeCustomRulesBlock(save, true);
  if (supremeRulesTail) {
    const tailEnd = messages[messages.length - 1];
    if (tailEnd && tailEnd.role === 'system') {
      tailEnd.content = `${tailEnd.content}\n\n${supremeRulesTail}`;
    } else {
      messages.push({ role: 'system', content: supremeRulesTail });
    }
  }

  // 10. Context Token Budget Guard: gracefully trim low-priority context before hitting model limits
  const cfgBudget = Number(store.getConfig().contextTokenBudget) || 0;
  return applyContextTokenBudget(messages, cfgBudget);
}

const MEMORY_STOPWORDS = new Set([
  '我们', '你们', '他们', '她们', '自己', '这里', '那里', '什么', '怎么', '为什么',
  '一个', '一些', '一下', '一起', '开始', '继续', '准备', '决定', '看着', '说道',
  '询问', '回答', '转身', '前往', '来到', '回到', '使用', '打开', '查看', '进行',
  '宝可梦', '训练家', '精灵球', '对战', '战斗', '剧情', '时候', '今天', '刚才', '现在',
  '然后', '但是', '不过', '因为', '所以', '如果', '已经', '可以', '应该', '没有', '不是',
]);

export interface RecalledMemoryHit {
  turn: number;
  msgId: string;
  score: number;
  matchedKeywords: string[];
  snippet: string;
}

/**
 * Zero-token local hybrid recall over older assistant turns.
 * Extracts proper nouns & CJK phrases from player input + active scene/NPCs/party,
 * scores older turns locally, and returns top relevant memories.
 */
export function recallRelevantLocalMemories(
  save: GameSave,
  userInput: string,
  candidateRecords: Array<{ turn: number; msg: ParsedStoryMessage }>,
  maxItems = 4,
): RecalledMemoryHit[] {
  if (!candidateRecords || candidateRecords.length === 0) return [];

  const weightedKeywords = new Map<string, number>();
  const addKw = (raw: string, weight: number) => {
    const kw = String(raw || '').trim();
    if (kw.length < 2 || kw.length > 12) return;
    if (MEMORY_STOPWORDS.has(kw)) return;
    const prev = weightedKeywords.get(kw) || 0;
    if (weight > prev) weightedKeywords.set(kw, weight);
  };

  // High-weight proper nouns from current input, relationships, party, and location
  const cleanInput = String(userInput || '').replace(/[，。！？、；：“”‘’「」『』（）()【】\[\]\s]+/g, ' ');
  for (const seg of cleanInput.split(' ')) {
    if (!seg) continue;
    if (/^[a-zA-Z0-9_-]{3,16}$/.test(seg)) {
      addKw(seg.toLowerCase(), 2.5);
    } else if (/^[\u4e00-\u9fff]{2,8}$/.test(seg)) {
      addKw(seg, 3);
      if (seg.length >= 4) {
        // Also extract 2-3 char sub-tokens for natural Chinese phrasing
        for (let i = 0; i <= seg.length - 2 && i < 6; i++) {
          addKw(seg.slice(i, i + 2), 1.2);
          if (i <= seg.length - 3) addKw(seg.slice(i, i + 3), 1.8);
        }
      }
    }
  }

  // Known NPCs & active quests mentioned in userInput get strong boost
  const relNames = Object.keys(save.state.relationships || {});
  for (const npc of relNames) {
    if (npc && userInput.includes(npc)) addKw(npc, 5);
  }
  const locationParts = String(save.state.environment?.location || '')
    .split(/[·•\s\-—\/]+/)
    .map(s => s.trim())
    .filter(s => s.length >= 2);
  for (const loc of locationParts) {
    addKw(loc, 2.2);
  }
  for (const mon of save.state.party || []) {
    if (mon.nickname && userInput.includes(mon.nickname)) addKw(mon.nickname, 4);
    if (mon.nameCn && userInput.includes(mon.nameCn)) addKw(mon.nameCn, 3.5);
  }

  if (weightedKeywords.size === 0) return [];

  const hits: RecalledMemoryHit[] = [];
  for (const rec of candidateRecords) {
    const summaryText = String(rec.msg.progressSummary || '').trim();
    const prosePreview = String(rec.msg.prose || '').slice(0, 480);
    const haystack = `${summaryText}\n${prosePreview}`;
    const haystackLower = haystack.toLowerCase();
    if (!haystack.trim()) continue;

    let score = 0;
    const matched: string[] = [];
    for (const [kw, weight] of weightedKeywords.entries()) {
      if (haystackLower.includes(kw.toLowerCase())) {
        score += weight;
        matched.push(kw);
      }
    }
    if (score >= 3 && matched.length >= 1) {
      const snippet = summaryText
        ? summaryText.replace(/\s+/g, ' ').slice(0, 220)
        : prosePreview.replace(/\s+/g, ' ').slice(0, 180) + '…';
      hits.push({
        turn: rec.turn,
        msgId: rec.msg.id,
        score,
        matchedKeywords: matched,
        snippet,
      });
    }
  }

  hits.sort((a, b) => b.score - a.score || b.turn - a.turn);
  return hits.slice(0, Math.max(1, maxItems)).sort((a, b) => a.turn - b.turn);
}

function estimateMessagesTokens(messages: ChatMessage[]): number {
  let total = 0;
  for (const m of messages) {
    total += estimatePromptTokens(m.content) + 6;
  }
  return total;
}

/**
 * Progressive context token budget guard.
 * Never truncates core rules, grand chronicle, current state, supreme custom rules, battle canon, or the last 4 messages.
 */
export function applyContextTokenBudget(messages: ChatMessage[], budgetTokens: number): ChatMessage[] {
  const effectiveBudget = budgetTokens > 0 ? Math.max(8000, budgetTokens) : 115000;
  const total = estimateMessagesTokens(messages);
  if (total <= effectiveBudget) return messages;

  const cloned: ChatMessage[] = messages.map(m => ({ ...m }));
  const protectedTailStart = Math.max(0, cloned.length - 4);
  const isCritical = (idx: number, content: string): boolean => {
    if (idx === 0 || idx >= protectedTailStart) return true;
    return (
      content.includes('<current_game_state>') ||
      content.includes('<grand_story_chronicle>') ||
      content.includes('<supreme_custom_rules>') ||
      content.includes('<mandatory_battle_canon_report>') ||
      content.includes('【开战交接锚点】')
    );
  };

  // Pass 1: Trim <recalled_memories> if still over budget
  for (let i = 0; i < cloned.length && estimateMessagesTokens(cloned) > effectiveBudget; i++) {
    if (cloned[i].role === 'system' && cloned[i].content.includes('<recalled_memories>')) {
      cloned.splice(i, 1);
      i--;
    }
  }

  // Pass 2: Trim oldest lines in <earlier_story_summaries>
  for (let i = 0; i < cloned.length && estimateMessagesTokens(cloned) > effectiveBudget; i++) {
    if (cloned[i].role === 'system' && cloned[i].content.includes('<earlier_story_summaries>')) {
      const lines = cloned[i].content.split('\n');
      if (lines.length > 6) {
        const kept = [lines[0], lines[1], '...（更早过渡轮次因上下文预算已自动省略）...', ...lines.slice(-4)];
        cloned[i].content = kept.join('\n');
      }
    }
  }

  // Pass 3: Trim older non-critical assistant history prose (keep newest turns intact)
  const safeTail = Math.max(0, cloned.length - 4);
  for (let i = 1; i < safeTail && estimateMessagesTokens(cloned) > effectiveBudget; i++) {
    if (isCritical(i, cloned[i].content)) continue;
    if (cloned[i].role === 'assistant' && cloned[i].content.length > 360) {
      cloned[i].content = `${cloned[i].content.slice(0, 300)}\n...（前文长段因上下文预算自动折叠）`;
    }
  }

  // Pass 4: If still over budget, shrink non-critical large system lore blocks (>1800 chars)
  for (let i = 1; i < safeTail && estimateMessagesTokens(cloned) > effectiveBudget; i++) {
    if (isCritical(i, cloned[i].content)) continue;
    if (cloned[i].role === 'system' && cloned[i].content.length > 1800) {
      cloned[i].content = `${cloned[i].content.slice(0, 1400)}\n...（参考设定因上下文预算自动截断）`;
    }
  }

  return cloned;
}

export function previewSystemPrompt(save: GameSave | null, pack: StoryPresetPack): string {
  const dummySave: GameSave = save || {
    id: 'preview',
    name: '预览',
    updatedAt: '',
    messages: [],
    state: {
      trainer: {
        name: '训练家',
        origin: '真新镇',
        identity: '训练家',
        persona: store.getConfig().defaultUserPersona || '',
        vitality: 3,
        maxVitality: 3,
        money: 3000,
        badges: [],
        commandLevel: DEFAULT_START_COMMAND_LEVEL,
        reputation: 0,
        reputationTitle: '旅人',
        auraMode: 'ai_auto',
        auraId: '',
        customAura: null,
        outfit: '旅行常服',
      },
      environment: {
        region: '关都地区',
        location: '真新镇',
        date: '旅途第 1 天',
        time: '09:00',
        weather: '晴朗',
        fieldId: 'standard',
      },
      party: [],
      box: [],
      bag: {},
      relationships: {},
      quests: { main: '', side: [], legend: [] },
      worldEvents: { nearby: '', regionNews: '', areaEvents: '' },
    },
  };
  const msgs = buildStoryPromptMessages(dummySave, '（预览用户输入）', pack, null);
  return msgs
    .map((m, idx) => `========== [${idx + 1}] ROLE: ${m.role.toUpperCase()} (${m.content.length} 字) ==========\n${m.content}`)
    .join('\n\n');
}

const KNOWN_STRUCT_BOUNDARY =
  '(?:<\\/?(?:recorder_output|recorder_thinking|recorder_body|recorder_after_format|recorder_done|gametxt|tp|summary|special_status|current_event|progress|tl_patch|state_patch|battle_trigger|battleTrigger|battle_start|trigger_battle|combat_trigger|bgm|chronicle_whisper|lore_search|director_notes|UpdateVariable|think|thinking|action_options|options|choices)\\b|【(?:在场女性NPC专属状态栏|文字自校|正文自审|勘误补丁)】|$)';

/**
 * Parse <action_options> / <options> / <choices> blocks into clean clickable options.
 * Handles formats such as:
 *   >选项一：[整活行动]
 *   >选项二：主动推进主线……
 *   1. xxx / ① xxx / - 【推进】xxx / A. xxx
 */
export function parseStoryOptionsBlock(raw?: string): StoryActionOption[] {
  if (!raw) return [];
  const lines = raw
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);
  const out: StoryActionOption[] = [];

  for (const line of lines) {
    if (/^[-=*_]{3,}$/.test(line) || /^(?:Format|选项栏|行动选项)[:：]?$/i.test(line)) continue;

    let body = line.replace(/^(?:[>•\-*]+\s*)+/, '').trim();
    if (!body) continue;

    let label = '';
    const cnOptMatch = body.match(/^(?:\*\*|【|\[)?(选项[一二三四五六七八九十\d]+|Option\s*\d+|分支[一二三四\d]+)(?:\*\*|】|\])?\s*[:：\-—·.]?\s*(.+)$/i);
    if (cnOptMatch) {
      label = cnOptMatch[1].trim();
      body = cnOptMatch[2].trim();
    } else {
      const numMatch = body.match(/^(?:([①②③④⑤⑥⑦⑧⑨⑩])|(?:(\d{1,2}|[A-D])[\.、\)）:：])|(?:【([^】]{1,10})】)|(?:\[([^\]]{1,10})\]))\s*(.+)$/);
      if (numMatch) {
        label = (numMatch[1] || numMatch[2] || numMatch[3] || numMatch[4] || '').trim();
        body = numMatch[5].trim();
      }
    }

    body = body.replace(/^\*\*([\s\S]+)\*\*$/, '$1').trim();
    if (/^\[[^\[\]]+\]$/.test(body)) {
      body = body.slice(1, -1).trim();
    }
    if (!body) continue;

    const idx = out.length + 1;
    out.push({
      index: idx,
      label: label || `选项${idx}`,
      text: body,
    });
  }
  return out;
}

function extractTag(text: string, tag: string): { content?: string; rest: string } {
  const esc = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<${esc}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${esc}\\s*>`, 'gi');
  const matches: string[] = [];
  const rest = text.replace(re, (_, inner: string) => {
    const cleaned = inner.trim();
    if (cleaned) matches.push(cleaned);
    return '';
  });
  return {
    content: matches.length > 0 ? matches.join('\n\n') : undefined,
    rest,
  };
}

/**
 * Fault-tolerant tag extractor:
 * 1. Extracts all properly closed <tag>...</tag> blocks first.
 * 2. If a dangling unclosed <tag> remains (e.g. model forgot </special_status> or stream got truncated),
 *    captures up to the next top-level structural tag or end-of-text so raw tags NEVER leak into story prose!
 */
function extractTagTolerant(text: string, tag: string): { content?: string; rest: string } {
  const closed = extractTag(text, tag);
  let rest = closed.rest;
  const parts: string[] = closed.content ? [closed.content] : [];

  const esc = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const openRe = new RegExp(`<${esc}(?:\\s[^>]*)?>([\\s\\S]*?)(?=${KNOWN_STRUCT_BOUNDARY})`, 'gi');
  rest = rest.replace(openRe, (_, inner: string) => {
    const cleaned = inner.replace(/\s*\*{3,}\s*$/, '').trim();
    if (cleaned) parts.push(cleaned);
    return '';
  });

  // Also strip any stray closing or truncated closing fragment like </special_status> or </special_stat
  const strayCloseRe = new RegExp(`<\\/${esc}\\s*>?`, 'gi');
  rest = rest.replace(strayCloseRe, '');

  return {
    content: parts.length > 0 ? parts.join('\n\n') : undefined,
    rest,
  };
}

function tryParseEmbeddedJson<T>(source?: string): T | undefined {
  if (!source) return undefined;
  const cleaned = source.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  if (!cleaned) return undefined;

  const tryParseWithRepair = (candidate: string): T | undefined => {
    try {
      return JSON.parse(candidate) as T;
    } catch {
      // Repair common LLM JSON mistakes: comments, smart quotes, single quotes, trailing commas, unquoted simple keys
      const repaired = candidate
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:\\])\/\/[^\n\r]*/g, '$1')
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'")
        .replace(/,\s*([}\]])/g, '$1')
        .replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":')
        .replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, (_m, inner: string) => `"${inner.replace(/"/g, '\\"')}"`);
      try {
        return JSON.parse(repaired) as T;
      } catch {
        return undefined;
      }
    }
  };

  const direct = tryParseWithRepair(cleaned);
  if (direct !== undefined) return direct;

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return tryParseWithRepair(cleaned.slice(firstBrace, lastBrace + 1));
  }
  return undefined;
}

const BATTLE_TRIGGER_TAG_PATTERN = 'battle_trigger|battleTrigger|battle_start|trigger_battle|combat_trigger';

function extractTagCandidatesTolerant(text: string, tagPattern: string): { candidates: string[]; rest: string } {
  const candidates: string[] = [];
  let rest = text;

  const closedRe = new RegExp(`<(${tagPattern})(?:\\s[^>]*)?>([\\s\\S]*?)<\\/\\1\\s*>`, 'gi');
  rest = rest.replace(closedRe, (_, _tag: string, inner: string) => {
    const cleaned = String(inner || '').trim();
    if (cleaned) candidates.push(cleaned);
    return '';
  });

  const openRe = new RegExp(`<(?:${tagPattern})(?:\\s[^>]*)?>([\\s\\S]*?)(?=${KNOWN_STRUCT_BOUNDARY})`, 'gi');
  rest = rest.replace(openRe, (_, inner: string) => {
    const cleaned = String(inner || '').replace(/\s*\*{3,}\s*$/, '').trim();
    if (cleaned) candidates.push(cleaned);
    return '';
  });

  const strayCloseRe = new RegExp(`<\\/(?:${tagPattern})\\s*>?`, 'gi');
  rest = rest.replace(strayCloseRe, '');

  return { candidates, rest };
}

function salvageTruncatedBattleJson(raw: string): Record<string, any> | undefined {
  const s = String(raw || '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  if (!s) return undefined;
  const pickStr = (keys: string[]): string | undefined => {
    const pat = keys.join('|');
    const m = s.match(new RegExp(`["']?(?:${pat})["']?\\s*[:：]\\s*["']([^"'\\n\\r}]+)`, 'i'));
    return m ? m[1].trim() : undefined;
  };
  const out: Record<string, any> = {};
  const kind = pickStr(['kind', 'type', 'battleType']);
  if (kind) out.kind = kind;
  const format = pickStr(['format']);
  if (format) out.format = format;
  const opponentName = pickStr(['opponentName', 'opponent', 'enemy', 'trainer', 'name']);
  if (opponentName) out.opponentName = opponentName;
  const opponentTitle = pickStr(['opponentTitle', 'title']);
  if (opponentTitle) out.opponentTitle = opponentTitle;
  const allyName = pickStr(['allyName', 'ally', 'partnerTrainer', 'tagPartner']);
  if (allyName) out.allyName = allyName;
  const allyTitle = pickStr(['allyTitle']);
  if (allyTitle) out.allyTitle = allyTitle;
  const fieldId = pickStr(['fieldId', 'field', 'terrain']);
  if (fieldId) out.fieldId = fieldId;
  const auraId = pickStr(['auraId']);
  if (auraId) out.auraId = auraId;
  const reason = pickStr(['reason', 'desc', 'message']);
  if (reason) out.reason = reason;

  const spArrMatch = s.match(/["']?(?:speciesIds|species|pokemon|team|monsters)["']?\s*[:：]\s*\[([^\]]*)/i);
  if (spArrMatch) {
    const items: string[] = [];
    const tokenRe = /["']([^"']+)["']/g;
    let tm: RegExpExecArray | null;
    while ((tm = tokenRe.exec(spArrMatch[1])) !== null) {
      if (tm[1].trim()) items.push(tm[1].trim());
    }
    if (items.length > 0) out.speciesIds = items;
  }

  const lvArrMatch = s.match(/["']?(?:levels|level)["']?\s*[:：]\s*\[([^\]]*)/i);
  if (lvArrMatch) {
    const lvs = lvArrMatch[1].match(/\d+/g)?.map(n => Number(n)).filter(n => n > 0 && n <= 100);
    if (lvs && lvs.length > 0) out.levels = lvs;
  } else {
    const lvSingle = s.match(/["']?levels?["']?\s*[:：]\s*(?:["']?(?:Lv\.?\s*)?)?(\d{1,3})/i);
    if (lvSingle) {
      const n = Number(lvSingle[1]);
      if (n > 0 && n <= 100) out.levels = [n];
    }
  }

  if (!out.opponentName && (!Array.isArray(out.speciesIds) || out.speciesIds.length === 0)) {
    return undefined;
  }
  return out;
}

function normalizeBattleTrigger(rawObj: any): PendingBattleTrigger | undefined {
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) return undefined;
  store.load();

  const rawOpponent = String(rawObj.opponentName ?? rawObj.opponent ?? rawObj.enemy ?? rawObj.trainer ?? rawObj.name ?? '').trim();
  const rawTitle = String(rawObj.opponentTitle ?? rawObj.title ?? '').trim() || undefined;
  const rawAllyStr = String(rawObj.allyName ?? rawObj.ally ?? rawObj.partnerTrainer ?? rawObj.tagPartner ?? '').trim();
  const rawAllyName =
    rawAllyStr &&
    !/^(?:无|none|null|仅在|搭档名|同行训练家)/i.test(rawAllyStr)
      ? rawAllyStr
      : undefined;
  const rawAllyTitle = String(rawObj.allyTitle ?? '').trim() || undefined;
  const rawReason = String(rawObj.reason ?? rawObj.desc ?? rawObj.message ?? '').trim() || undefined;
  const rawField = String(rawObj.fieldId ?? rawObj.field ?? rawObj.terrain ?? '').trim() || undefined;
  const rawAura = String(rawObj.auraId ?? '').trim() || undefined;

  // Reject schema placeholder templates leaked verbatim from prompt examples
  const rawKindStr = String(rawObj.kind ?? rawObj.type ?? rawObj.battleType ?? '').trim();
  if (/wild\|trainer/i.test(rawKindStr) || rawOpponent === '对手名') return undefined;

  const derivedLevels: number[] = [];
  let speciesIds: string[] = [];
  const rawSpecies = rawObj.speciesIds ?? rawObj.species ?? rawObj.pokemon ?? rawObj.team ?? rawObj.monsters;
  if (Array.isArray(rawSpecies)) {
    for (const entry of rawSpecies) {
      if (typeof entry === 'string') {
        const clean = entry.trim();
        if (!clean) continue;
        speciesIds.push(store.findSpecies(clean)?.id || clean);
      } else if (entry && typeof entry === 'object') {
        const name = String(entry.speciesId ?? entry.species ?? entry.nameCn ?? entry.name ?? '').trim();
        if (name) speciesIds.push(store.findSpecies(name)?.id || name);
        const lv = Number(String(entry.level ?? '').replace(/[^\d]/g, ''));
        if (lv >= 1 && lv <= 100) derivedLevels.push(Math.round(lv));
      }
    }
  } else if (typeof rawSpecies === 'string' && rawSpecies.trim()) {
    speciesIds = rawSpecies
      .split(/[,，、;\s]+/)
      .map(x => x.trim())
      .filter(Boolean)
      .map(x => store.findSpecies(x)?.id || x);
  }
  speciesIds = speciesIds.slice(0, 6);

  let levels: number[] = [];
  const rawLevels = rawObj.levels ?? rawObj.level;
  if (Array.isArray(rawLevels)) {
    levels = rawLevels
      .map(v => Number(String(v ?? '').replace(/[^\d]/g, '')))
      .filter(n => Number.isFinite(n) && n >= 1 && n <= 100)
      .map(n => Math.round(n));
  } else if (typeof rawLevels === 'number' || typeof rawLevels === 'string') {
    const n = Number(String(rawLevels).replace(/[^\d]/g, ''));
    if (Number.isFinite(n) && n >= 1 && n <= 100) levels = [Math.round(n)];
  }
  if (levels.length === 0 && derivedLevels.length > 0) levels = derivedLevels;

  const kl = rawKindStr.toLowerCase();
  let kind: PendingBattleTrigger['kind'] = 'trainer';
  if (/^(?:wild|pve)$|野生/.test(kl)) kind = 'wild';
  else if (/^(?:gym|gym_leader)$|道馆|馆主/.test(kl)) kind = 'gym';
  else if (/^(?:e4|elite|elite4)$|天王/.test(kl)) kind = 'e4';
  else if (/^champion$|冠军/.test(kl)) kind = 'champion';
  else if (/^(?:boss_legendary|legendary|boss|totem)$|神兽|传说|霸主/.test(kl)) kind = 'boss_legendary';
  else if (/^trainer$|训练家|反派|劲敌/.test(kl)) kind = 'trainer';
  else if (/^野生/.test(rawOpponent)) kind = 'wild';

  const fmtRaw = String(rawObj.format ?? '').toLowerCase();
  const format: 'singles' | 'doubles' | undefined =
    /double|2v2|双打/.test(fmtRaw) ? 'doubles' : /single|1v1|单打/.test(fmtRaw) ? 'singles' : undefined;

  let opponentName = rawOpponent;
  if (!opponentName && speciesIds.length > 0) {
    const spCn = store.findSpecies(speciesIds[0])?.nameCn || speciesIds[0];
    opponentName = kind === 'wild' ? `野生${spCn}` : spCn;
  }
  if (!opponentName && speciesIds.length === 0) return undefined;

  const parseOptBool = (val: any): boolean | undefined => {
    if (typeof val === 'boolean') return val;
    if (typeof val === 'string') {
      const s = val.trim().toLowerCase();
      if (s === 'true' || s === '1' || s === 'yes') return true;
      if (s === 'false' || s === '0' || s === 'no') return false;
    }
    return undefined;
  };
  const targetInWater = parseOptBool(rawObj.targetInWater ?? rawObj.inWater);
  const isDarkOrCave = parseOptBool(rawObj.isDarkOrCave ?? rawObj.inCave ?? rawObj.isDark);
  const fullPower = parseOptBool(rawObj.fullPower);
  const isMultiOpponent = parseOptBool(rawObj.isMultiOpponent);

  let allySpeciesIds: string[] | undefined;
  if (Array.isArray(rawObj.allySpeciesIds)) {
    const mapped = rawObj.allySpeciesIds
      .map((x: any) => String(x || '').trim())
      .filter(Boolean)
      .map((x: string) => store.findSpecies(x)?.id || x);
    if (mapped.length > 0) allySpeciesIds = mapped.slice(0, 3);
  }

  return {
    kind,
    format: format || (rawAllyName ? 'doubles' : undefined),
    opponentName,
    opponentTitle: rawTitle,
    ...(rawAllyName ? { allyName: rawAllyName } : {}),
    ...(rawAllyTitle ? { allyTitle: rawAllyTitle } : {}),
    ...(allySpeciesIds ? { allySpeciesIds } : {}),
    ...(isMultiOpponent !== undefined ? { isMultiOpponent } : {}),
    ...(fullPower !== undefined ? { fullPower } : {}),
    fieldId: rawField as PendingBattleTrigger['fieldId'],
    ...(targetInWater !== undefined ? { targetInWater } : {}),
    ...(isDarkOrCave !== undefined ? { isDarkOrCave } : {}),
    speciesIds: speciesIds.length > 0 ? speciesIds : undefined,
    levels: levels.length > 0 ? levels : undefined,
    auraId: rawAura,
    reason: rawReason,
  };
}

function tryParseBattleCandidate(cand: string): PendingBattleTrigger | undefined {
  if (!cand || /wild\|trainer/i.test(cand)) return undefined;
  const parsed = tryParseEmbeddedJson<any>(cand) || salvageTruncatedBattleJson(cand);
  return normalizeBattleTrigger(parsed);
}

function extractAndParseBattleTrigger(
  working: string,
  rawText: string,
): { battleTrigger?: PendingBattleTrigger; rest: string } {
  const fromWorking = extractTagCandidatesTolerant(working, BATTLE_TRIGGER_TAG_PATTERN);
  let rest = fromWorking.rest;

  for (let i = fromWorking.candidates.length - 1; i >= 0; i--) {
    const normalized = tryParseBattleCandidate(fromWorking.candidates[i]);
    if (normalized) return { battleTrigger: normalized, rest };
  }

  // Fallback 1: bare JSON code block mentioning opponentName/speciesIds near the end of prose
  const bareCodeRe = /```(?:json)?\s*(\{[\s\S]*?(?:"opponentName"|"opponent"|"speciesIds")[\s\S]*?\})\s*```/gi;
  const codeMatches = Array.from(rest.matchAll(bareCodeRe));
  for (let i = codeMatches.length - 1; i >= 0; i--) {
    const m = codeMatches[i];
    const normalized = tryParseBattleCandidate(m[1]);
    if (normalized) {
      rest = rest.replace(m[0], '').trim();
      return { battleTrigger: normalized, rest };
    }
  }

  // Fallback 2: check original rawText (e.g. if tag leaked inside a stripped thinking/drafting block)
  const fromRaw = extractTagCandidatesTolerant(rawText || '', BATTLE_TRIGGER_TAG_PATTERN);
  for (let i = fromRaw.candidates.length - 1; i >= 0; i--) {
    const normalized = tryParseBattleCandidate(fromRaw.candidates[i]);
    if (normalized) return { battleTrigger: normalized, rest };
  }

  return { rest };
}

let cachedSpeciesByCnLength: { id: string; nameCn: string }[] | null = null;
function getSpeciesSortedByCnLength(): { id: string; nameCn: string }[] {
  store.load();
  if (!cachedSpeciesByCnLength || cachedSpeciesByCnLength.length === 0) {
    cachedSpeciesByCnLength = store.speciesList
      .filter(s => s.nameCn && s.nameCn.length >= 2)
      .map(s => ({ id: s.id, nameCn: s.nameCn }))
      .sort((a, b) => b.nameCn.length - a.nameCn.length);
  }
  return cachedSpeciesByCnLength;
}

/**
 * Zero-token fallback detector when lightweight models (Hydrogen/Flash/DeepSeek) describe entering
 * a Pokémon battle vividly in prose yet forget to emit `<battle_trigger>`.
 */
export function inferFallbackBattleTriggerFromProse(
  prose: string,
  save: GameSave,
): PendingBattleTrigger | undefined {
  const cleanProse = String(prose || '').trim();
  if (cleanProse.length < 25) return undefined;

  const tail = cleanProse.slice(-1100);
  const startCueRe =
    /(?:出来吧|上吧|拜托了|交给你了|去吧|就决定是你了|抛出.{0,12}精灵球|红白球.{0,10}(?:弹开|炸开|闪光)|白光.{0,12}(?:现身|凝聚)|正式(?:开战|开始对战|打响)|道馆战.{0,8}开始|发起.{0,8}(?:挑战|对战|袭击)|扑了过来|摆出.{0,6}(?:战斗|进攻|迎战)架势|准备迎战|切磋一下|进入(?:宝可梦)?对战|⚔️\s*战斗)/g;
  let lastStartIdx = -1;
  let sm: RegExpExecArray | null;
  while ((sm = startCueRe.exec(tail)) !== null) {
    lastStartIdx = sm.index;
  }
  if (lastStartIdx < 0) return undefined;

  // Reject if a clear post-battle resolution occurred AFTER the last start cue
  const endCueRe =
    /(?:战斗结束了|赢得了.{0,8}(?:徽章|胜利)|收服了|收回了精灵球|回到宝可梦中心|分出了胜负|战败了|晕倒了|逃跑了)/g;
  let lastEndIdx = -1;
  let em: RegExpExecArray | null;
  while ((em = endCueRe.exec(tail)) !== null) {
    lastEndIdx = em.index;
  }
  if (lastEndIdx > lastStartIdx) return undefined;

  const fallbackReason =
    '未检测到 AI 的 <battle_trigger> 标签，已从本楼剧情自动识别对手（可直接开战或点击调整对手）';
  const region = save.state.environment?.region || '';

  // Strict Dual-Condition Helper for Prose-Inferred Tag Partner:
  // NEVER auto-attaches a companion in 1v1 or single-wild battles! Requires BOTH explicit joint-combat cues AND multi-enemy cues.
  const inferStrictTagPartner = (enemyName: string, enemyMonCount: number, isOfficialSolo: boolean): string | undefined => {
    if (isOfficialSolo) return undefined;
    const hasJointCue =
      /(?:并肩(?:作战|迎战|对敌)|联手(?:迎战|对敌|出战)|一同(?:派出|抛出|迎战)|一齐抛出|背靠背|组队双打|也(?:取出|摸出|抛出|扔出)了.{0,8}精灵球)/.test(
        tail,
      );
    const hasMultiFoeCue =
      enemyMonCount >= 2 ||
      /[&＆与和、]/.test(enemyName) ||
      /(?:两人|二人|双人|双打|手下们|一左一右|两只|三只|群袭|一齐扑)/.test(tail);
    if (!hasJointCue || !hasMultiFoeCue) return undefined;

    const playerName = (save.state.trainer?.name || '').trim();
    const candidateNames = new Set<string>();
    for (const k of Object.keys(save.state.relationships || {})) {
      if (k && k.length >= 2) candidateNames.add(k.trim());
    }
    for (const ch of diyRegistry.listEnabledCharacters()) {
      if (ch.name && ch.name.length >= 2) candidateNames.add(ch.name.trim());
    }
    for (const wb of store.getWorldbookOverrides().customEntries || []) {
      if (wb.enabled === false) continue;
      const m = wb.comment?.match(/】\s*([^\s（(]+)/);
      if (m && m[1] && m[1].length >= 2) candidateNames.add(m[1].trim());
    }
    let bestAlly: string | undefined;
    let bestIdx = -1;
    for (const nm of candidateNames) {
      if (!nm || nm === playerName || nm === enemyName || enemyName.includes(nm)) continue;
      if (store.speciesByCn.has(nm)) continue;
      const idx = tail.lastIndexOf(nm);
      if (idx > bestIdx) {
        bestIdx = idx;
        bestAlly = nm;
      }
    }
    return bestAlly;
  };

  const villainOrMobCueMatch = tail.match(
    /(火箭队手下|火箭队干部|火箭队|银河队手下|银河队干部|银河队|水舰队|熔岩队|等离子队|闪焰队|骷髅队|呐喊队|天星队|短裤小子|捕虫少年|精英训练家|盗猎者|黑衣人)/,
  );
  const isCharacterActingAsFriendlyCompanion = (charName: string): boolean => {
    const hasFriendlyRelation = Boolean(save.state.relationships?.[charName]);
    if (!hasFriendlyRelation && !villainOrMobCueMatch) return false;
    if (villainOrMobCueMatch) return true;
    const esc = charName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const sidelineOrAllyRe = new RegExp(
      `(?:${esc}.{0,14}(?:观战|加油|掠阵|站在.{0,6}旁|并肩|联手)|(?:与|和|同)${esc}.{0,10}(?:并肩|联手|一同))`,
    );
    return sidelineOrAllyRe.test(tail);
  };

  // Priority A: Canonical official trainer (Gym Leader / E4 / Champion / Frontier Brain)
  const regionShort = region.replace(/地区$/g, '');
  const matchedOfficial: { profile: (typeof OFFICIAL_TRAINER_ROSTER)[number]; pos: number; sameRegion: boolean }[] = [];
  for (const prof of OFFICIAL_TRAINER_ROSTER) {
    if (isCharacterActingAsFriendlyCompanion(prof.name)) continue;
    const names = [prof.name, ...(prof.aliases || [])].filter(n => n && n.length >= 2);
    let bestPos = -1;
    for (const nm of names) {
      const idx = tail.lastIndexOf(nm);
      if (idx > bestPos) bestPos = idx;
    }
    if (bestPos >= 0) {
      const sameRegion = Boolean(regionShort && prof.region.includes(regionShort));
      matchedOfficial.push({ profile: prof, pos: bestPos, sameRegion });
    }
  }
  if (matchedOfficial.length > 0) {
    matchedOfficial.sort((a, b) => {
      if (a.sameRegion !== b.sameRegion) return a.sameRegion ? -1 : 1;
      return b.pos - a.pos;
    });
    const best = matchedOfficial[0].profile;
    return {
      kind: best.kind,
      opponentName: best.name,
      opponentTitle: best.title,
      fieldId: best.fieldId,
      reason: fallbackReason,
      inferred: true,
    };
  }

  // Priority B: Enabled DLC / DIY characters (skip if acting as player's companion against another trainer/villain!)
  const enabledDiy = diyRegistry.listEnabledCharacters();
  for (const ch of enabledDiy) {
    if (ch.name && ch.name.length >= 2 && tail.includes(ch.name)) {
      if (isCharacterActingAsFriendlyCompanion(ch.name)) continue;
      return {
        kind: 'trainer',
        opponentName: ch.name,
        opponentTitle: ch.title,
        fieldId: ch.fieldId as PendingBattleTrigger['fieldId'],
        reason: fallbackReason,
        inferred: true,
      };
    }
  }

  // Priority C: Wild or generic trainer/villain + enemy Pokémon species (excluding player's own party!)
  const ownNames = new Set<string>();
  for (const p of save.state.party || []) {
    if (p.nameCn) ownNames.add(p.nameCn);
    if (p.nickname) ownNames.add(p.nickname);
  }
  const foundSpecies: { id: string; nameCn: string; pos: number }[] = [];
  const usedIds = new Set<string>();
  for (const sp of getSpeciesSortedByCnLength()) {
    if (ownNames.has(sp.nameCn) || usedIds.has(sp.id)) continue;
    const pos = tail.lastIndexOf(sp.nameCn);
    if (pos >= 0) {
      // Avoid substring collision with an already-matched longer species name at the same span
      const overlaps = foundSpecies.some(f => pos >= f.pos && pos < f.pos + f.nameCn.length);
      if (overlaps) continue;
      usedIds.add(sp.id);
      foundSpecies.push({ id: sp.id, nameCn: sp.nameCn, pos });
    }
  }
  foundSpecies.sort((a, b) => b.pos - a.pos);
  const topSpecies = foundSpecies.slice(0, 2);

  const trainerCueMatch = tail.match(
    /(火箭队手下|火箭队干部|火箭队|银河队手下|银河队干部|银河队|水舰队|熔岩队|等离子队|闪焰队|骷髅队|呐喊队|天星队|短裤小子|捕虫少年|精英训练家|盗猎者|黑衣人|馆主|挑战者|训练家)/,
  );
  const partyLevels = (save.state.party || []).map(p => p.level || 5);
  const avgLv =
    partyLevels.length > 0
      ? Math.max(3, Math.round(partyLevels.reduce((a, b) => a + b, 0) / partyLevels.length))
      : 10;

  if (trainerCueMatch) {
    const oppLabel = trainerCueMatch[1];
    const inferredAlly = inferStrictTagPartner(oppLabel, topSpecies.length, oppLabel === '馆主');
    return {
      kind: 'trainer',
      ...(inferredAlly ? { format: 'doubles' as const, allyName: inferredAlly, isMultiOpponent: true } : {}),
      opponentName: oppLabel,
      opponentTitle: '剧情遭遇训练家',
      speciesIds: topSpecies.length > 0 ? topSpecies.map(s => s.id) : undefined,
      levels: topSpecies.length > 0 ? topSpecies.map(() => avgLv) : undefined,
      reason: fallbackReason,
      inferred: true,
    };
  }

  if (topSpecies.length > 0) {
    const first = topSpecies[0];
    const nearbyHit = (save.state.nearbyPokemon || []).find(
      n => n.speciesId === first.id || n.nameCn === first.nameCn,
    );
    const lv = nearbyHit?.level || Math.max(2, avgLv - 1);
    const inferredWildAlly = topSpecies.length >= 2 ? inferStrictTagPartner(`野生${first.nameCn}`, topSpecies.length, false) : undefined;
    if (inferredWildAlly && topSpecies.length >= 2) {
      return {
        kind: 'wild',
        format: 'doubles',
        allyName: inferredWildAlly,
        opponentName: `野生${topSpecies.map(s => s.nameCn).join(' & ')}`,
        opponentTitle: '野生群战遭遇',
        speciesIds: topSpecies.map(s => s.id),
        levels: topSpecies.map(() => lv),
        reason: fallbackReason,
        inferred: true,
      };
    }
    return {
      kind: 'wild',
      opponentName: `野生${first.nameCn}`,
      opponentTitle: nearbyHit?.shiny ? '闪光异色个体' : '野外遭遇',
      speciesIds: [first.id],
      levels: [lv],
      reason: fallbackReason,
      inferred: true,
    };
  }

  return undefined;
}

export interface StatePatchPayload {
  region?: string;
  location?: string;
  date?: string;
  time?: string;
  weather?: string;
  moneyDelta?: number;
  vitalityDelta?: number;
  reputationDelta?: number;
  badgesAdd?: string[];
  approvalsAdd?: number; // 非道馆职业获得认可（缎带/学徽/育成章/奖章/勋章/徽记/护符）
  leagueRank?: 'top8' | 'top4' | 'champion';
  deedUpgrade?: 'A' | 'S' | 'AS_swap';
  commandLevelDelta?: number;
  itemsDelta?: Record<string, number>;
  relationships?: Record<string, { affinityDelta?: number; affinity?: number; note?: string }>;
  schedule?: string;
  questMain?: string;
  questSide?: string | string[];
  questSideAdd?: string | string[];
  questSideRemove?: string | string[];
  questLegend?: string | string[];
  questLegendAdd?: string | string[];
  questLegendRemove?: string | string[];
  rivalsUpdate?: {
    name: string;
    title?: string;
    badgesCount?: number;
    lastSeenLocation?: string;
    statusNote?: string;
    teamSpecies?: string[];
  }[];
  worldNearby?: string;
  worldNews?: string;
  worldArea?: string;
  nearbyPokemon?: {
    speciesId?: string;
    nameCn?: string;
    nameEn?: string;
    count?: number;
    shiny?: boolean;
    status?: string;
    level?: number;
    note?: string;
  }[];
  customAura?: {
    rank?: AuraRank;
    title: string;
    description: string;
    statBoost?: Partial<Record<BattleStatKey, number>>;
    hookType?: AuraHookType;
    hookValue?: number;
  };
  partyAdd?: {
    speciesId: string;
    nameCn?: string;
    nickname?: string;
    level?: number;
    gender?: 'M' | 'F' | 'N';
    shiny?: boolean;
    isPartner?: boolean;
    awakenedPartner?: boolean;
    fromEgg?: boolean;
    nature?: string;
    ability?: string;
    abilityId?: string;
    abilityCn?: string;
    moves?: string[];
    itemId?: string;
    itemCn?: string;
    ballId?: string;
    happiness?: number;
    status?: string;
    currentHp?: number;
  }[];
  partyUpdate?: {
    target: string;
    evolveTo?: string;
    speciesId?: string;
    nickname?: string;
    level?: number;
    nature?: string;
    ability?: string;
    abilityId?: string;
    abilityCn?: string;
    moves?: string[];
    addMoves?: string[];
    removeMoves?: string[];
    itemId?: string;
    itemCn?: string;
    currentHp?: number;
    hpDelta?: number;
    hpPercent?: number;
    fullHeal?: boolean;
    status?: string;
    cureStatus?: boolean;
    happinessDelta?: number;
    happiness?: number;
    shiny?: boolean;
    gender?: 'M' | 'F' | 'N';
    ballId?: string;
    teraType?: string;
    isPartner?: boolean;
    bossKind?: BossKind;
    expDelta?: number;
    evsDelta?: Partial<StatsBlock>;
    ivsDelta?: Partial<StatsBlock>;
    boxMove?: 'to_box' | 'to_party';
    remove?: boolean;
  }[];
  healParty?:
    | boolean
    | 'all'
    | {
        target?: string;
        hpDelta?: number;
        hpPercent?: number;
        fullHeal?: boolean;
        cureStatus?: boolean;
      }[];
  partnerAwaken?: string[]; // 旅途中亲密度≥200触发羁绊事件后正式觉醒为搭档的宝可梦（uid/物种/中文名/昵称）
  learnMoves?: {
    target: string; // uid / speciesId / 中文名 / 昵称
    moves: string[]; // 通过教学狂 / 导师教学 / 技能机 / 特训领悟的新招式
  }[];
}

function normalizeNatureKey(raw?: string): string | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const lower = s.toLowerCase();
  for (const [key, info] of Object.entries(NATURES_CN)) {
    if (key.toLowerCase() === lower || info.cn === s) return key;
  }
  return null;
}

function normalizeStatusCode(raw?: string): '' | 'brn' | 'par' | 'tox' | 'psn' | 'slp' | 'frz' {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'none' || s === 'ok' || s === 'normal' || s === '正常' || s === '无' || s === '治愈') return '';
  if (s === 'brn' || s === 'burn' || s.includes('灼伤') || s.includes('烧伤')) return 'brn';
  if (s === 'par' || s === 'paralysis' || s.includes('麻痹')) return 'par';
  if (s === 'tox' || s.includes('剧毒')) return 'tox';
  if (s === 'psn' || s === 'poison' || s.includes('中毒')) return 'psn';
  if (s === 'slp' || s === 'sleep' || s.includes('睡眠') || s.includes('睡着')) return 'slp';
  if (s === 'frz' || s === 'freeze' || s.includes('冰冻')) return 'frz';
  return '';
}

function findPartyOrBoxTarget(
  next: TrainerStateSnapshot,
  rawTarget: string,
): { mon: PokemonInstance; loc: 'party' | 'box'; idx: number } | null {
  const raw = String(rawTarget || '').trim();
  if (!raw) return null;
  const needle = raw.toLowerCase();
  if (needle === '首发' || needle === 'lead' || needle === 'first') {
    return next.party[0] ? { mon: next.party[0], loc: 'party', idx: 0 } : null;
  }
  const slotMatch = needle.match(/^#?([1-6])(?:号位|号|槽)?$/);
  if (slotMatch) {
    const idx = Number(slotMatch[1]) - 1;
    if (next.party[idx]) return { mon: next.party[idx], loc: 'party', idx };
  }
  const matchMon = (p: PokemonInstance) =>
    p.uid.toLowerCase() === needle ||
    p.speciesId.toLowerCase() === needle ||
    p.nameCn.toLowerCase() === needle ||
    (p.nickname && p.nickname.toLowerCase() === needle);
  const pIdx = next.party.findIndex(matchMon);
  if (pIdx >= 0) return { mon: next.party[pIdx], loc: 'party', idx: pIdx };
  const bIdx = next.box.findIndex(matchMon);
  if (bIdx >= 0) return { mon: next.box[bIdx], loc: 'box', idx: bIdx };
  return null;
}

function recalcMonHp(mon: PokemonInstance, commandLevel = 15, preserveRatio = true) {
  const prevMax = typeof mon.maxHp === 'number' && mon.maxHp > 0 ? mon.maxHp : undefined;
  const prevCur = typeof mon.currentHp === 'number' ? mon.currentHp : undefined;
  const calc = calculatePokemonStatsSummary(mon, commandLevel);
  const baseHp = Math.max(1, calc.stats.hp);
  const nextMax = mon.bossKind === 'totem' ? baseHp * 2 : baseHp;
  mon.maxHp = nextMax;
  if (prevCur === undefined) {
    mon.currentHp = nextMax;
  } else if (preserveRatio && prevMax && prevMax > 0 && prevMax !== nextMax) {
    if (prevCur <= 0) mon.currentHp = 0;
    else mon.currentHp = Math.max(1, Math.min(nextMax, Math.round((prevCur / prevMax) * nextMax)));
  } else {
    mon.currentHp = Math.max(0, Math.min(nextMax, Math.round(prevCur)));
  }
}

interface MedicineHealSpec {
  hpFlat?: number;
  fullHp?: boolean;
  cureStatus?: boolean;
  revivePct?: number;
}

const MEDICINE_HEAL_MAP: Record<string, MedicineHealSpec> = {
  伤药: { hpFlat: 20 },
  好伤药: { hpFlat: 60 },
  厉害伤药: { hpFlat: 120 },
  全满药: { fullHp: true },
  全复药: { fullHp: true, cureStatus: true },
  美味之水: { hpFlat: 30 },
  劲爽汽水: { hpFlat: 50 },
  果汁牛奶: { hpFlat: 70 },
  哞哞鲜奶: { hpFlat: 100 },
  活力碎片: { revivePct: 50 },
  活力块: { revivePct: 100 },
  万能药: { cureStatus: true },
  解毒药: { cureStatus: true },
  解麻药: { cureStatus: true },
  灼伤药: { cureStatus: true },
  解冻药: { cureStatus: true },
  解眠药: { cureStatus: true },
};

export function parseAiStoryOutput(
  rawText: string,
  externalThought = '',
  autoApplyTlPatch = true,
): {
  parsed: Omit<ParsedStoryMessage, 'id' | 'role' | 'timestamp'>;
  statePatch?: StatePatchPayload;
  auraChoices?: AuraSpec[];
} {
  let working = rawText || '';

  // 1. Safely extract inline drafting/thinking tags (<director_notes>, <think>, <thinking>)
  //    ONLY if they don't accidentally swallow the whole story prose!
  const inlineThinkingParts: string[] = [];
  const tryExtractThinking = (tagName: string) => {
    const res = extractTag(working, tagName);
    if (res.content) {
      const strippedRest = res.rest
        .replace(/<\/?(?:recorder_output|recorder_body|recorder_after_format|gametxt|recorder_done\s*\/?)>/gi, '')
        .replace(/<(?:state_patch|current_event|progress|summary|tp|special_status|tl_patch|battle_trigger|bgm|chronicle_whisper|lore_search|UpdateVariable)>[\s\S]*?(?:<\/(?:state_patch|current_event|progress|summary|tp|special_status|tl_patch|battle_trigger|bgm|chronicle_whisper|lore_search|UpdateVariable)>|$)/gi, '')
        .trim();
      if (strippedRest.length >= 20) {
        inlineThinkingParts.push(res.content);
        working = res.rest;
      } else {
        const esc = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        working = working.replace(new RegExp(`<\\/?${esc}\\s*>`, 'gi'), '');
      }
    } else {
      const esc = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const unclosedBeforeBody = new RegExp(`<${esc}(?:\\s[^>]*)?>([\\s\\S]*?)(?=<(?:recorder_body|gametxt|tp)\\b)`, 'gi');
      working = working.replace(unclosedBeforeBody, (_, inner: string) => {
        if (inner.trim()) inlineThinkingParts.push(inner.trim());
        return '';
      });
      working = working.replace(new RegExp(`<\\/?${esc}\\s*>`, 'gi'), '');
    }
  };

  tryExtractThinking('director_notes');
  tryExtractThinking('recorder_thinking');
  tryExtractThinking('think');
  tryExtractThinking('thinking');

  // 2. Extract structured tags with full fault-tolerance for unclosed/truncated tags!
  const whisperRes = extractTagTolerant(working, 'chronicle_whisper');
  working = whisperRes.rest;
  const loreRes = extractTagTolerant(working, 'lore_search');
  working = loreRes.rest;
  const tpRes = extractTagTolerant(working, 'tp');
  working = tpRes.rest;
  const specialRes = extractTagTolerant(working, 'special_status');
  working = specialRes.rest;
  const curEventRes = extractTagTolerant(working, 'current_event');
  working = curEventRes.rest;
  const progressRes = extractTagTolerant(working, 'progress');
  working = progressRes.rest;
  const summaryRes = extractTagTolerant(working, 'summary');
  working = summaryRes.rest;
  const bgmRes = extractTagTolerant(working, 'bgm');
  working = bgmRes.rest;
  // Also tolerate Card bare trailing `🎵 曲名 | 作曲家` line when no <bgm> tag was emitted
  let extractedBgm = bgmRes.content;
  if (!extractedBgm) {
    const bareMusicLine = working.match(/(?:^|\n)[ \t]*🎵[ \t]*([^\n<]{2,80})[ \t]*(?=\n|$)/);
    if (bareMusicLine) {
      extractedBgm = bareMusicLine[1].trim();
      working = working.replace(bareMusicLine[0], '\n');
    }
  }
  const tlPatchRes = extractTagTolerant(working, 'tl_patch');
  working = tlPatchRes.rest;
  const battleTrigExtract = extractAndParseBattleTrigger(working, rawText || '');
  working = battleTrigExtract.rest;
  const statePatchRes = extractTagTolerant(working, 'state_patch');
  working = statePatchRes.rest;
  const auraChoicesRes = extractTagTolerant(working, 'aura_choices');
  working = auraChoicesRes.rest;
  // Strip legacy MVU <UpdateVariable> and extract <action_options> / <options> / <choices> for clickable UI buttons!
  const updateVarRes = extractTagTolerant(working, 'UpdateVariable');
  working = updateVarRes.rest;
  const optionsRes = extractTagTolerant(working, 'options');
  working = optionsRes.rest;
  const actionOptRes = extractTagTolerant(working, 'action_options');
  working = actionOptRes.rest;
  const choicesRes = extractTagTolerant(working, 'choices');
  working = choicesRes.rest;
  const rawOptionsBlock = [optionsRes.content, actionOptRes.content, choicesRes.content].filter(Boolean).join('\n');
  const actionOptions = parseStoryOptionsBlock(rawOptionsBlock);

  // Extract optional inline <image_prompt caption="...">...</image_prompt> blocks from Main LLM
  const imgPromptRes = extractMainLlmImagePrompts(working);
  working = imgPromptRes.rest;

  // 2b. Fallback extraction for bare 【在场角色专属状态栏】 / 【在场女性NPC专属状态栏】 or bare `[角色名] ... 👤 当前行动:` blocks without <special_status> wrapper
  let specialStatus = specialRes.content;
  const bareSpecialRe = /(?:^|\n)[ \t]*【在场(?:女性NPC|角色)专属状态栏】[\s\S]*?(?=\n[ \t]*(?:【文字自校】|【正文自审】|<\/?(?:director_notes|recorder_)|<(?:state_patch|current_event|progress|summary|tl_patch|battle_trigger|action_options|options))|$)/i;
  const bareSpecialMatch = working.match(bareSpecialRe);
  if (bareSpecialMatch) {
    const cleanedSpecial = bareSpecialMatch[0].trim();
    specialStatus = [specialStatus, cleanedSpecial].filter(Boolean).join('\n\n');
    working = working.replace(bareSpecialMatch[0], '');
  } else if (!specialStatus) {
    // Also catch unclosed/bare `[角色名] ... (当前着装|当前服装|当前行动):` block leaked at end of prose
    const bareBracketRe = /(?:^|\n)[ \t]*\[[^\[\]\/\n]{1,24}\][^\n]*(?:👗\s*当前(?:着装|服装)|👤\s*当前行动)[:：][\s\S]*?(?=\n[ \t]*(?:【文字自校】|【正文自审】|<\/?(?:recorder_|gametxt))|$)/i;
    const bareBracketMatch = working.match(bareBracketRe);
    if (bareBracketMatch) {
      const cleanedSpecial = bareBracketMatch[0].replace(/\s*\*{3,}\s*$/, '').trim();
      specialStatus = cleanedSpecial;
      working = working.replace(bareBracketMatch[0], '');
    }
  }

  // 2c. Fallback extraction for bare 【文字自校】 / 【正文自审】 / 【勘误补丁】 blocks without <tl_patch> wrapper
  let proofreadReport = tlPatchRes.content;
  const bareProofRe = /(?:^|\n)[ \t]*【(?:文字自校|正文自审)】[\s\S]*$/i;
  const bareProofMatch = working.match(bareProofRe);
  if (bareProofMatch) {
    const cleanedProof = bareProofMatch[0].trim();
    proofreadReport = [proofreadReport, cleanedProof].filter(Boolean).join('\n\n');
    working = working.replace(bareProofMatch[0], '');
  }

  // 2d. Unwrap container tags and remove leftover XML boilerplate or truncated trailing half-tags from prose
  working = working
    .replace(/<\/?(?:recorder_output|recorder_body|recorder_after_format|gametxt|recorder_done|content|director_notes)(?:\s[^>]*)?\/?>/gi, '')
    .replace(/<(?:disclaimer|guifan|danmu|htmlcontent|done|appendix)>[\s\S]*?(?:<\/(?:disclaimer|guifan|danmu|htmlcontent|done|appendix)>|$)/gi, '')
    .replace(/<done>|```start|```end/gi, '')
    // Strip dangling truncated XML tag fragment at the very end if stream got cut mid-tag (e.g. "</special_stat" or "<state_pat")
    .replace(/<\/?[a-zA-Z_][a-zA-Z0-9_~-]{0,30}\s*$/g, '')
    .replace(/\n[ \t]*\*{3,}[ \t]*$/g, '')
    .replace(/\n{3,}/g, '\n\n');

  let prose = working.trim();

  const appliedPatches: { old: string; next: string }[] = [];
  if (autoApplyTlPatch && proofreadReport) {
    const lines = proofreadReport.split(/\r?\n/);
    let pendingOld: string | null = null;
    for (const ln of lines) {
      const t = ln.trim();
      if (t.startsWith('OLD:')) {
        pendingOld = t.slice(4).trim();
      } else if (t.startsWith('NEW:') && pendingOld) {
        const nextStr = t.slice(4).trim();
        if (pendingOld && nextStr && prose.includes(pendingOld)) {
          prose = prose.replace(pendingOld, nextStr);
          appliedPatches.push({ old: pendingOld, next: nextStr });
        }
        pendingOld = null;
      }
    }
  }

  const battleTrigger = battleTrigExtract.battleTrigger;
  const statePatch = tryParseEmbeddedJson<StatePatchPayload>(
    statePatchRes.content || extractTagTolerant(rawText || '', 'state_patch').content,
  );
  const rawAuraChoices = tryParseEmbeddedJson<any[]>(
    auraChoicesRes.content || extractTagTolerant(rawText || '', 'aura_choices').content,
  );
  const auraChoices: AuraSpec[] | undefined =
    Array.isArray(rawAuraChoices) && rawAuraChoices.length > 0
      ? rawAuraChoices
          .filter(c => c && typeof c.title === 'string' && c.title.trim())
          .slice(0, 3)
          .map((c, idx) =>
            normalizeAuraSpec({
              id: `aura_choice_${Date.now()}_${idx}`,
              ownerName: '旅途感悟',
              rank: c.rank === 'S' || c.rank === 'A' || c.rank === 'B' || c.rank === 'C' ? c.rank : 'B',
              title: String(c.title).trim(),
              description: String(c.description || '').trim(),
              statMultipliers: c.statBoost || c.statMultipliers || {},
              hooks: c.hookType
                ? [{ type: c.hookType, label: String(c.title).trim(), value: typeof c.hookValue === 'number' ? c.hookValue : undefined }]
                : Array.isArray(c.hooks)
                  ? c.hooks
                  : [],
            }),
          )
      : undefined;

  const combinedDrafting =
    [externalThought.trim(), ...inlineThinkingParts].filter(Boolean).join('\n\n---\n\n') || undefined;
  const combinedSummary = [progressRes.content, summaryRes.content].filter(Boolean).join('\n\n') || undefined;

  return {
    parsed: {
      rawText,
      prose: prose || '（正文内容为空，请查看上方折叠区块）',
      drafting: combinedDrafting,
      timePlace: tpRes.content,
      whisper: whisperRes.content,
      loreSearch: loreRes.content,
      specialStatus,
      currentEvent: curEventRes.content,
      progressSummary: combinedSummary,
      proofreadReport,
      bgm: extractedBgm,
      appliedPatches: appliedPatches.length > 0 ? appliedPatches : undefined,
      actionOptions: actionOptions.length > 0 ? actionOptions : undefined,
      illustrations: imgPromptRes.items.length > 0 ? imgPromptRes.items : undefined,
      battleTrigger,
    },
    statePatch,
    auraChoices: auraChoices && auraChoices.length > 0 ? auraChoices : undefined,
  };
}

/** Auto-repair any saved historical AI message that leaked raw structured/state tags (including unclosed tags) into prose */
export function repairSaveMessagesIfNeeded(save: GameSave): { save: GameSave; changed: boolean } {
  let changed = false;
  const nextMessages = save.messages.map(m => {
    if (m.role !== 'assistant' || !m.rawText) return m;
    const hasLeak =
      /<\/?(?:state_patch|current_event|progress|summary|tp|special_status|tl_patch|battle_trigger|battleTrigger|battle_start|trigger_battle|combat_trigger|options|action_options|choices|image_prompt|images|recorder_output|recorder_thinking|recorder_body|recorder_after_format|gametxt|recorder_done|director_notes)\b/i.test(
        m.prose,
      ) ||
      /【在场女性NPC专属状态栏】|【文字自校】|\[[^\[\]\/\n]{1,24}\][^\n]*👤\s*当前行动[:：]/i.test(m.prose);
    const missingOptions =
      (!m.actionOptions || m.actionOptions.length === 0) &&
      /<(?:options|action_options|choices)(?:\s[^>]*)?>/i.test(m.rawText);
    if (!hasLeak && !missingOptions) return m;
    const { parsed } = parseAiStoryOutput(m.rawText, '', true);
    changed = true;
    return {
      ...m,
      ...parsed,
      drafting: parsed.drafting || m.drafting,
      illustrations: m.illustrations && m.illustrations.length > 0 ? m.illustrations : parsed.illustrations,
    };
  });
  // Also prune any Pokémon species / party members mistakenly stored in human `state.relationships`
  let nextState = save.state;
  if (nextState?.relationships) {
    const cleanRels: typeof nextState.relationships = {};
    let removedRel = false;
    for (const [k, v] of Object.entries(nextState.relationships)) {
      if (isPokemonEntityName(k, { party: nextState.party, box: nextState.box })) {
        removedRel = true;
        continue;
      }
      cleanRels[k] = v;
    }
    if (removedRel) {
      changed = true;
      nextState = { ...nextState, relationships: cleanRels };
    }
  }
  return {
    save: changed ? { ...save, state: nextState, messages: nextMessages } : save,
    changed,
  };
}

export function applyStatePatch(state: TrainerStateSnapshot, patch?: StatePatchPayload): TrainerStateSnapshot {
  if (!patch) return state;
  const next: TrainerStateSnapshot = JSON.parse(JSON.stringify(state));

  const prevTimeMatch = String(state.environment.time || '').match(/^(\d{1,2}):/);
  if (patch.region) next.environment.region = patch.region;
  if (patch.location) next.environment.location = patch.location;
  if (patch.date) next.environment.date = patch.date;
  if (patch.time) next.environment.time = patch.time;
  if (patch.weather) next.environment.weather = patch.weather;
  if (typeof patch.schedule === 'string') {
    next.environment.schedule = patch.schedule.trim() || undefined;
  }
  next.environment = normalizeEnvironmentFields(next.environment);
  // Auto-advance calendar date by +1 day when time crosses midnight (e.g. 22:30 -> 08:00) without explicit patch.date!
  const nextTimeMatch = String(next.environment.time || '').match(/^(\d{1,2}):/);
  if (!patch.date && prevTimeMatch && nextTimeMatch) {
    const prevHr = parseInt(prevTimeMatch[1], 10);
    const nextHr = parseInt(nextTimeMatch[1], 10);
    if (prevHr >= 19 && nextHr <= 10) {
      next.environment.date = advanceCalendarDate(next.environment.date, 1);
    }
  }
  if (typeof patch.moneyDelta === 'number') {
    next.trainer.money = Math.max(0, next.trainer.money + Math.round(patch.moneyDelta));
  }
  if (typeof patch.vitalityDelta === 'number') {
    next.trainer.vitality = Math.max(0, Math.min(next.trainer.maxVitality, next.trainer.vitality + Math.round(patch.vitalityDelta)));
  }
  if (typeof patch.reputationDelta === 'number') {
    next.trainer.reputation = Math.max(0, next.trainer.reputation + Math.round(patch.reputationDelta));
    const rep = next.trainer.reputation;
    next.trainer.reputationTitle =
      rep >= 4500 ? '世界焦点' : rep >= 3000 ? '冠军之材' : rep >= 1500 ? '地区名人' : rep >= 500 ? '小有名气' : '旅人';
  }
  let earnedApprovals = 0;
  if (Array.isArray(patch.badgesAdd)) {
    for (const b of patch.badgesAdd) {
      if (b && !next.trainer.badges.includes(b)) {
        next.trainer.badges.push(b);
        earnedApprovals++;
      }
    }
  }
  if (typeof patch.approvalsAdd === 'number' && patch.approvalsAdd > 0) {
    earnedApprovals += Math.floor(patch.approvalsAdd);
  }
  if (earnedApprovals > 0) {
    next.trainer.commandLevel = applyCard145Approvals(next.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL, earnedApprovals);
  }
  if (patch.leagueRank === 'top8' || patch.leagueRank === 'top4' || patch.leagueRank === 'champion') {
    next.trainer.commandLevel = applyCard145LeagueBonus(next.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL, patch.leagueRank);
  }
  if (patch.deedUpgrade === 'A' || patch.deedUpgrade === 'S' || patch.deedUpgrade === 'AS_swap') {
    next.trainer.commandLevel = applyCard145DeedBonus(next.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL, patch.deedUpgrade);
  }
  if (typeof patch.commandLevelDelta === 'number' && patch.commandLevelDelta !== 0) {
    next.trainer.commandLevel = Math.max(0, Math.min(100, Math.round((next.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL) + patch.commandLevelDelta)));
  }
  if (patch.itemsDelta) {
    store.load();
    for (const [rawKey, delta] of Object.entries(patch.itemsDelta)) {
      const roundDelta = Math.round(delta);
      if (!roundDelta) continue;
      const parsedTm = parseTmBagKey(rawKey);
      let targetKey = rawKey.trim();

      if (parsedTm.isLegacyHm && !parsedTm.moveId) {
        // Retire unresolvable HM shells completely (no HM items exist in this RPG)
        continue;
      }

      if (parsedTm.isTm && parsedTm.moveId) {
        // Match an existing bag key for the same TM move first (handles e.g. "招式学习器·十万伏特" vs "技能机·十万伏特")
        const existingTmKey = Object.keys(next.bag).find(existingKey => {
          const ep = parseTmBagKey(existingKey);
          return ep.isTm && ep.moveId === parsedTm.moveId;
        });
        if (existingTmKey) {
          targetKey = existingTmKey;
        } else {
          const canonical = normalizeTmBagKey(rawKey);
          if (!canonical) continue;
          targetKey = canonical;
        }
      } else {
        targetKey = normalizeBagItemKey(rawKey);
      }

      const cur = next.bag[targetKey] || 0;
      const updated = cur + roundDelta;
      if (updated <= 0) delete next.bag[targetKey];
      else next.bag[targetKey] = updated;
    }
    next.bag = consolidateBagRecord(next.bag);
  }
  if (patch.relationships) {
    for (const [npc, info] of Object.entries(patch.relationships)) {
      if (isPokemonEntityName(npc, { party: next.party, box: next.box })) {
        // Pokémon belong in Party/Box happiness, NEVER in Human NPC Relationships!
        const matchedMon = next.party.find(
          m =>
            m.nameCn === npc ||
            m.nickname === npc ||
            (m.nameCn && npc.includes(m.nameCn)) ||
            (m.nickname && npc.includes(m.nickname)),
        );
        if (matchedMon && typeof info?.affinityDelta === 'number' && info.affinityDelta > 0) {
          matchedMon.happiness = Math.min(255, (matchedMon.happiness ?? 70) + Math.min(20, Math.round(info.affinityDelta * 2)));
        }
        continue;
      }
      const cur = next.relationships[npc] || { affinity: 30 };
      const aff = typeof info.affinity === 'number' ? info.affinity : cur.affinity + (info.affinityDelta || 0);
      next.relationships[npc] = {
        affinity: Math.max(0, Math.min(101, Math.round(aff))),
        note: info.note || cur.note,
      };
    }
  }
  const splitCleanItems = (val: string | string[] | undefined): string[] => {
    if (!val) return [];
    const arr = Array.isArray(val) ? val : [val];
    const out: string[] = [];
    for (const entry of arr) {
      if (typeof entry !== 'string') continue;
      for (const part of entry.split(/[;；\r\n]+/)) {
        const clean = part.replace(/^[\s•·\-*]+/, '').trim();
        if (clean) out.push(clean);
      }
    }
    return out;
  };
  const normalizeMultilineEvent = (val: string): string =>
    val
      .split(/[;；\r\n]+/)
      .map(s => s.replace(/^[\s•·\-*]+/, '').trim())
      .filter(Boolean)
      .join('\n');

  const extractQuestLandmarkKey = (q: string): string => {
    const m = q.match(/^([^·•:：\-—]{2,14})\s*[·•:：\-—]/);
    return m ? m[1].trim() : '';
  };
  const matchesQuestRemoveQuery = (questItem: string, rmQuery: string): boolean => {
    const qClean = questItem.replace(/[\s·•『』「」"']/g, '').toLowerCase();
    const rClean = rmQuery.replace(/[\s·•『』「」"']/g, '').toLowerCase();
    if (!rClean) return false;
    return qClean.includes(rClean) || rClean.includes(qClean);
  };

  if (patch.questMain) next.quests.main = patch.questMain;
  if (patch.questSide !== undefined) {
    next.quests.side = splitCleanItems(patch.questSide).slice(-8);
  }
  if (patch.questSideRemove) {
    const rms = splitCleanItems(patch.questSideRemove);
    next.quests.side = splitCleanItems(next.quests.side).filter(
      q => !rms.some(rm => matchesQuestRemoveQuery(q, rm)),
    );
  }
  if (patch.questSideAdd) {
    const existing = splitCleanItems(next.quests.side);
    const additions = splitCleanItems(patch.questSideAdd);
    for (const item of additions) {
      if (existing.includes(item)) continue;
      // Auto-replace stale progress step at the exact same landmark prefix (e.g. "黑金炭坑深处 · ...")
      const lm = extractQuestLandmarkKey(item);
      if (lm) {
        const sameLandmarkIdx = existing.findIndex(e => extractQuestLandmarkKey(e) === lm);
        if (sameLandmarkIdx >= 0) {
          existing[sameLandmarkIdx] = item;
          continue;
        }
      }
      existing.push(item);
    }
    next.quests.side = existing.slice(-8);
  }
  if (patch.questLegend !== undefined) {
    next.quests.legend = splitCleanItems(patch.questLegend).slice(-8);
  }
  if (patch.questLegendRemove) {
    const rms = splitCleanItems(patch.questLegendRemove);
    next.quests.legend = splitCleanItems(next.quests.legend).filter(
      q => !rms.some(rm => matchesQuestRemoveQuery(q, rm)),
    );
  }
  if (patch.questLegendAdd) {
    const existing = splitCleanItems(next.quests.legend);
    const additions = splitCleanItems(patch.questLegendAdd);
    for (const item of additions) {
      if (existing.includes(item)) continue;
      const lm = extractQuestLandmarkKey(item);
      if (lm) {
        const sameLandmarkIdx = existing.findIndex(e => extractQuestLandmarkKey(e) === lm);
        if (sameLandmarkIdx >= 0) {
          existing[sameLandmarkIdx] = item;
          continue;
        }
      }
      existing.push(item);
    }
    next.quests.legend = existing.slice(-8);
  }

  // Auto-retire fetch quests whose target relic/item is ALREADY inside `next.bag` (e.g. "取得传说遗物『大地石板』")
  const ownedItemNames = new Set(
    Object.entries(next.bag || {})
      .filter(([, cnt]) => cnt > 0)
      .map(([k]) => BAG_ITEM_CATALOG[k]?.nameCn || k),
  );
  if (ownedItemNames.size > 0) {
    const isCompletedRelicQuest = (q: string): boolean => {
      if (!/(?:取得|获取|夺取|寻回|收集|拿到)/.test(q)) return false;
      const quoted = q.match(/[『「《]([^』」》]{2,12})[』」》]/);
      if (quoted && ownedItemNames.has(quoted[1].trim())) return true;
      return false;
    };
    next.quests.side = next.quests.side.filter(q => !isCompletedRelicQuest(q));
    next.quests.legend = next.quests.legend.filter(q => !isCompletedRelicQuest(q));
  }

  // Sync Rival status updates if emitted
  if (Array.isArray(patch.rivalsUpdate) && patch.rivalsUpdate.length > 0) {
    const rivals = Array.isArray(next.rivals) ? [...next.rivals] : [];
    for (const ru of patch.rivalsUpdate) {
      if (!ru?.name?.trim()) continue;
      const rName = ru.name.trim();
      let entry = rivals.find(r => r.name === rName);
      if (!entry) {
        entry = {
          id: `rival_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: rName,
          title: ru.title || '宿命劲敌',
          badgesCount: 0,
          winsAgainstPlayer: 0,
          lossesAgainstPlayer: 0,
          knownTeam: [],
        };
        rivals.push(entry);
      }
      if (ru.title) entry.title = ru.title;
      if (typeof ru.badgesCount === 'number') entry.badgesCount = Math.max(0, Math.min(16, Math.round(ru.badgesCount)));
      if (ru.lastSeenLocation) entry.lastSeenLocation = ru.lastSeenLocation;
      if (ru.statusNote) entry.statusNote = ru.statusNote;
      if (Array.isArray(ru.teamSpecies) && ru.teamSpecies.length > 0) {
        store.load();
        entry.knownTeam = ru.teamSpecies
          .map((s, idx, arr) => {
            const sp = store.findSpecies(s);
            return sp ? { speciesId: sp.id, nameCn: sp.nameCn, isAce: idx === arr.length - 1 } : null;
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x));
      }
    }
    next.rivals = rivals;
  }
  if (patch.worldNearby) next.worldEvents.nearby = normalizeMultilineEvent(patch.worldNearby);
  if (patch.worldNews) next.worldEvents.regionNews = normalizeMultilineEvent(patch.worldNews);
  if (patch.worldArea) next.worldEvents.areaEvents = normalizeMultilineEvent(patch.worldArea);

  if (patch.customAura && patch.customAura.title?.trim()) {
    const ca = patch.customAura;
    const { list: existingAuras } = resolveTrainerAuras(next.trainer);
    let rank: AuraRank = ca.rank === 'C' || ca.rank === 'B' || ca.rank === 'A' || ca.rank === 'S' ? ca.rank : 'C';

    // Guardrail per : if a regular rookie starter (0 badges, cmd<=20, not Gym/E4/Champion)
    // awakens their very first opening aura via AI, cap it cleanly at C-rank!
    const isStarterOpeningAura =
      existingAuras.length === 0 &&
      next.trainer.badges.length === 0 &&
      (next.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL) <= 20 &&
      !/馆主|天王|冠军/.test(next.trainer.identity || '');
    if (isStarterOpeningAura) {
      rank = 'C';
    }

    const prevTopHasRank = existingAuras.some(a => a.rank === rank);
    if (!patch.deedUpgrade && !isStarterOpeningAura && (rank === 'A' || rank === 'S')) {
      if (prevTopHasRank) {
        next.trainer.commandLevel = applyCard145DeedBonus(next.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL, 'AS_swap');
      } else {
        next.trainer.commandLevel = applyCard145DeedBonus(next.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL, rank);
      }
    }

    const newAura: AuraSpec = normalizeAuraSpec({
      id: `aura_custom_${Date.now()}`,
      ownerName: next.trainer.name,
      rank,
      title: ca.title.trim(),
      description: ca.description?.trim() || '① 由旅途与羁绊自然觉醒的专属气场',
      statMultipliers: isStarterOpeningAura || rank === 'C' ? {} : ca.statBoost || {},
      hooks: ca.hookType
        ? [{ type: ca.hookType, label: ca.title.trim(), value: typeof ca.hookValue === 'number' ? ca.hookValue : undefined }]
        : [],
    });

    const nextAuras = [...existingAuras];
    const dupIdx = nextAuras.findIndex(a => a.title.trim() === newAura.title);
    if (dupIdx >= 0) {
      newAura.id = nextAuras[dupIdx].id;
      nextAuras[dupIdx] = newAura;
    } else {
      nextAuras.push(newAura);
    }

    next.trainer.auras = nextAuras;
    next.trainer.activeAuraId = newAura.id;
    next.trainer.auraMode = 'custom';
    next.trainer.auraId = '';
    next.trainer.customAura = newAura;
  }

  if (Array.isArray(patch.partyAdd) && patch.partyAdd.length > 0) {
    store.load();
    const isHighRankIdentity = /馆主|天王|冠军/.test(next.trainer.identity || '') || (next.trainer.commandLevel ?? 15) >= 40;
    const cmdLv = next.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;
    for (const entry of patch.partyAdd) {
      if (!entry?.speciesId && !entry?.nameCn) continue;
      const sp = store.findSpecies(entry.speciesId || entry.nameCn || '');
      if (!sp) continue;
      const lv = Math.max(1, Math.min(100, Number(entry.level) || 5));
      const alreadyHas = next.party.some(p => p.speciesId === sp.id && p.level === lv && (!entry.nickname || p.nickname === entry.nickname));
      if (alreadyHas) continue;
      const learned = Array.from(new Set((sp.levelUpMoves || []).filter(([l]) => l <= lv).map(([, m]) => m))).slice(-4);
      const fallbackPool = learned.length > 0 ? learned : ['tackle', 'quickattack'];
      const moves = sanitizeActiveMoves(entry.moves, fallbackPool);
      const requestedAb = entry.ability || entry.abilityId || entry.abilityCn || '';
      const resolvedAb = requestedAb ? store.findAbility(requestedAb) : null;
      const fallbackAbId = (sp.abilities[0] || 'pressure').toLowerCase().replace(/[^a-z0-9]/g, '');
      const abId = resolvedAb?.id || fallbackAbId;
      const abCn = resolvedAb?.nameCn || entry.abilityCn?.trim() || store.getAbilityCn(abId);
      const baseLearned = Array.from(new Set([...moves, ...(sp.levelUpMoves || []).filter(([l]) => l <= lv).map(([, m]) => m)]));

      // Starter / newly acquired Pokémon are NOT automatically Partners for rookie trainers;
      // Partner status must be earned through bonding (happiness >= 200) or high-rank starter backstory.
      const allowPartner = Boolean(entry.awakenedPartner) || (Boolean(entry.isPartner) && isHighRankIdentity);

      // Built-in true 1d100 potential roll for IVs (Partners auto-6V; non-partners roll real potential!)
      const rolledPotential = rollPokemonPotentialIvs({
        isPartner: allowPartner,
        shiny: Boolean(entry.shiny),
      });

      // Run built-in true 1d100 check for innate Egg Move(s) when acquiring a new Pokémon!
      const eggCheck = rollInnateEggMoves(sp.id, {
        shiny: Boolean(entry.shiny),
        isPartner: allowPartner,
        fromEgg: Boolean(entry.fromEgg),
        existingMoves: baseLearned,
      });
      const finalLearned = Array.from(new Set([...baseLearned, ...eggCheck.grantedMoves]));
      const activeMoves = sanitizeActiveMoves([...moves, ...eggCheck.grantedMoves], fallbackPool);
      const resolvedNature = normalizeNatureKey(entry.nature) || rollRandomNature();

      const mon: PokemonInstance = {
        uid: `mon_${crypto.randomBytes(4).toString('hex')}`,
        speciesId: sp.id,
        speciesNum: sp.num,
        nameCn: entry.nameCn?.trim() || sp.nameCn,
        nickname: entry.nickname?.trim() || undefined,
        level: lv,
        exp: 0,
        nextLevelExp: Math.round(16 * lv + 0.6 * lv * lv),
        gender: entry.gender || (Math.random() < 0.5 ? 'M' : 'F'),
        shiny: Boolean(entry.shiny),
        abilityId: abId,
        abilityCn: abCn,
        nature: resolvedNature,
        ivs: rolledPotential.ivs,
        evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
        moves: activeMoves,
        learnedMoves: finalLearned,
        innateEggMoveNote: eggCheck.note,
        itemId: entry.itemId?.trim() || '',
        itemCn: entry.itemCn?.trim() || (entry.itemId ? store.getItemCn(entry.itemId) : ''),
        ballId: entry.ballId?.trim() || 'pokeball',
        happiness: typeof entry.happiness === 'number' ? Math.max(0, Math.min(255, Math.round(entry.happiness))) : allowPartner ? 160 : 70,
        status: normalizeStatusCode(entry.status),
        teraType: sp.types[0] || 'Normal',
        isPartner: allowPartner,
        partnerTier: allowPartner ? 'elite' : 'none',
        partnerFocus: [],
        bossKind: 'none',
      };
      recalcMonHp(mon, cmdLv, false);
      if (typeof entry.currentHp === 'number') {
        mon.currentHp = Math.max(0, Math.min(mon.maxHp || 1, Math.round(entry.currentHp)));
      }
      if (next.party.length < 6) {
        next.party.push(mon);
      } else {
        mon.status = '';
        mon.currentHp = mon.maxHp;
        next.box.push(mon);
      }
    }
  }

  let hpOrStatusTouchedByPatch = false;
  const cmdLvNow = next.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;

  // Existing Pokémon edits: nature / ability / moves / level / nickname / held item / HP / status / box move / remove
  if (Array.isArray(patch.partyUpdate) && patch.partyUpdate.length > 0) {
    store.load();
    for (const upd of patch.partyUpdate) {
      if (!upd?.target) continue;
      const found = findPartyOrBoxTarget(next, upd.target);
      if (!found) continue;
      const { mon, loc, idx } = found;

      if (upd.remove) {
        if (loc === 'party' && next.party.length > 1) {
          next.party.splice(idx, 1);
        } else if (loc === 'box') {
          next.box.splice(idx, 1);
        }
        continue;
      }

      let needRecalcHp = typeof mon.maxHp !== 'number' || mon.maxHp <= 0;
      const evoQuery = (upd.evolveTo || upd.speciesId || '').trim();
      if (evoQuery) {
        const evoTargetSp = store.findSpecies(evoQuery);
        if (evoTargetSp && evoTargetSp.id !== mon.speciesId) {
          evolvePokemonInstance(mon, evoTargetSp.id, {
            commandLevel: cmdLvNow,
            ignoreRequirements: true,
          });
          needRecalcHp = false;
        }
      }
      if (typeof upd.nickname === 'string') mon.nickname = upd.nickname.trim() || undefined;
      if (typeof upd.level === 'number' && Number.isFinite(upd.level)) {
        const nextLv = Math.max(1, Math.min(100, Math.round(upd.level)));
        if (nextLv !== mon.level) {
          mon.level = nextLv;
          mon.nextLevelExp = Math.round(16 * nextLv + 0.6 * nextLv * nextLv);
          needRecalcHp = true;
          const sp = store.findSpecies(mon.speciesId);
          if (sp) {
            const pool = new Set(ensureLearnedMoves(mon));
            for (const [lvReq, mv] of sp.levelUpMoves || []) {
              if (lvReq <= nextLv) pool.add(mv);
            }
            mon.learnedMoves = Array.from(pool);
          }
        }
      }
      if (upd.nature) {
        const normNature = normalizeNatureKey(upd.nature);
        if (normNature && normNature !== mon.nature) {
          mon.nature = normNature;
          needRecalcHp = true;
        }
      }
      const reqAb = upd.ability || upd.abilityId || upd.abilityCn;
      if (reqAb) {
        const resolved = store.findAbility(reqAb);
        if (resolved) {
          mon.abilityId = resolved.id;
          mon.abilityCn = resolved.nameCn;
        } else if (upd.abilityCn?.trim()) {
          mon.abilityCn = upd.abilityCn.trim();
        }
      }
      if (Array.isArray(upd.moves) && upd.moves.length > 0) {
        const sanitized = sanitizeActiveMoves(upd.moves, mon.moves);
        if (sanitized.length > 0) {
          mon.moves = sanitized;
          mon.learnedMoves = Array.from(new Set([...ensureLearnedMoves(mon), ...sanitized]));
        }
      }
      if (Array.isArray(upd.addMoves) && upd.addMoves.length > 0) {
        const pool = new Set(ensureLearnedMoves(mon));
        for (const rawMv of upd.addMoves) {
          const mvId = normalizeMoveId(rawMv);
          if (!mvId) continue;
          pool.add(mvId);
          if (mon.moves.length < 4 && !mon.moves.includes(mvId)) mon.moves.push(mvId);
        }
        mon.learnedMoves = Array.from(pool);
      }
      if (Array.isArray(upd.removeMoves) && upd.removeMoves.length > 0) {
        const dropSet = new Set(upd.removeMoves.map(m => normalizeMoveId(m)).filter((x): x is string => Boolean(x)));
        const kept = mon.moves.filter(m => !dropSet.has(m));
        if (kept.length > 0) mon.moves = kept;
      }
      if (typeof upd.itemId === 'string') {
        const normIt = normalizeBagItemKey(upd.itemId);
        mon.itemId = normIt;
        mon.itemCn = upd.itemCn?.trim() || (normIt ? BAG_ITEM_CATALOG[normIt]?.nameCn || store.getItemCn(normIt) : '');
      } else if (typeof upd.itemCn === 'string') {
        const trimmedCn = upd.itemCn.trim();
        const normIt = normalizeBagItemKey(trimmedCn);
        mon.itemId = BAG_ITEM_CATALOG[normIt] ? normIt : '';
        mon.itemCn = trimmedCn ? BAG_ITEM_CATALOG[normIt]?.nameCn || trimmedCn : '';
      }
      if (typeof upd.happiness === 'number') {
        mon.happiness = Math.max(0, Math.min(255, Math.round(upd.happiness)));
      } else if (typeof upd.happinessDelta === 'number') {
        mon.happiness = Math.max(0, Math.min(255, Math.round((mon.happiness ?? 70) + upd.happinessDelta)));
      }
      if (typeof upd.shiny === 'boolean') mon.shiny = upd.shiny;
      if (upd.gender === 'M' || upd.gender === 'F' || upd.gender === 'N') mon.gender = upd.gender;
      if (typeof upd.ballId === 'string' && upd.ballId.trim()) mon.ballId = upd.ballId.trim();
      if (typeof upd.teraType === 'string' && upd.teraType.trim()) mon.teraType = upd.teraType.trim();
      if (typeof upd.isPartner === 'boolean') {
        mon.isPartner = upd.isPartner;
        if (upd.isPartner) mon.partnerTier = getPartnerTierByCommandLevel(cmdLvNow);
      }
      if (upd.bossKind === 'none' || upd.bossKind === 'alpha' || upd.bossKind === 'totem' || upd.bossKind === 'legendary') {
        if (mon.bossKind !== upd.bossKind) {
          mon.bossKind = upd.bossKind;
          needRecalcHp = true;
        }
      }
      if (typeof upd.expDelta === 'number' && Number.isFinite(upd.expDelta) && upd.expDelta > 0) {
        mon.exp = (mon.exp || 0) + Math.round(upd.expDelta);
        let threshold = Math.round(16 * mon.level + 0.6 * mon.level * mon.level);
        while (mon.exp >= threshold && mon.level < 100) {
          mon.exp -= threshold;
          mon.level++;
          needRecalcHp = true;
          threshold = Math.round(16 * mon.level + 0.6 * mon.level * mon.level);
        }
        mon.nextLevelExp = threshold;
      }
      if (upd.ivsDelta && typeof upd.ivsDelta === 'object') {
        mon.ivs = mon.ivs || { hp: 20, atk: 20, def: 20, spa: 20, spd: 20, spe: 20 };
        for (const k of ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const) {
          const d = Number(upd.ivsDelta[k]);
          if (Number.isFinite(d) && d !== 0) {
            // Card training rule allows IVs to break past 31!
            mon.ivs[k] = Math.max(0, Math.min(63, Math.round((mon.ivs[k] || 0) + d)));
            needRecalcHp = true;
          }
        }
      }
      if (upd.evsDelta && typeof upd.evsDelta === 'object') {
        mon.evs = mon.evs || { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
        const statKeys = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const;
        let totalEv = statKeys.reduce((s, k) => s + Math.max(0, mon.evs[k] || 0), 0);
        for (const k of statKeys) {
          const d = Math.round(Number(upd.evsDelta[k]) || 0);
          if (!d) continue;
          if (d > 0) {
            const room = Math.max(0, Math.min(252 - (mon.evs[k] || 0), 510 - totalEv));
            const add = Math.min(d, room);
            mon.evs[k] = (mon.evs[k] || 0) + add;
            totalEv += add;
          } else {
            const sub = Math.min(Math.abs(d), mon.evs[k] || 0);
            mon.evs[k] = (mon.evs[k] || 0) - sub;
            totalEv -= sub;
          }
          needRecalcHp = true;
        }
      }

      if (needRecalcHp) {
        recalcMonHp(mon, cmdLvNow, true);
      }

      const maxHp = mon.maxHp || 1;
      if (upd.fullHeal) {
        mon.currentHp = maxHp;
        mon.status = '';
        hpOrStatusTouchedByPatch = true;
      } else {
        if (typeof upd.hpPercent === 'number' && Number.isFinite(upd.hpPercent)) {
          const pct = Math.max(0, Math.min(100, upd.hpPercent));
          mon.currentHp = Math.max(0, Math.min(maxHp, Math.round((maxHp * pct) / 100)));
          hpOrStatusTouchedByPatch = true;
        }
        if (typeof upd.hpDelta === 'number' && Number.isFinite(upd.hpDelta)) {
          const baseCur = typeof mon.currentHp === 'number' ? mon.currentHp : maxHp;
          mon.currentHp = Math.max(0, Math.min(maxHp, Math.round(baseCur + upd.hpDelta)));
          hpOrStatusTouchedByPatch = true;
        }
        if (typeof upd.currentHp === 'number' && Number.isFinite(upd.currentHp)) {
          mon.currentHp = Math.max(0, Math.min(maxHp, Math.round(upd.currentHp)));
          hpOrStatusTouchedByPatch = true;
        }
      }
      if (upd.cureStatus) {
        mon.status = '';
        hpOrStatusTouchedByPatch = true;
      } else if (typeof upd.status === 'string') {
        mon.status = normalizeStatusCode(upd.status);
        hpOrStatusTouchedByPatch = true;
      }

      if (upd.boxMove === 'to_box' && loc === 'party' && next.party.length > 1) {
        const [moved] = next.party.splice(idx, 1);
        recalcMonHp(moved, cmdLvNow, false);
        moved.currentHp = moved.maxHp;
        moved.status = '';
        next.box.push(moved);
      } else if (upd.boxMove === 'to_party' && loc === 'box' && next.party.length < 6) {
        const [moved] = next.box.splice(idx, 1);
        next.party.push(moved);
      }
    }
  }

  // Dedicated party healing (Pokémon Center rest, potions, berries, etc.)
  if (patch.healParty === true || patch.healParty === 'all') {
    for (const mon of next.party) {
      recalcMonHp(mon, cmdLvNow, false);
      mon.currentHp = mon.maxHp;
      mon.status = '';
    }
    hpOrStatusTouchedByPatch = true;
  } else if (Array.isArray(patch.healParty) && patch.healParty.length > 0) {
    for (const h of patch.healParty) {
      const targets = h?.target
        ? [findPartyOrBoxTarget(next, h.target)?.mon].filter((m): m is PokemonInstance => Boolean(m))
        : next.party;
      for (const mon of targets) {
        recalcMonHp(mon, cmdLvNow, false);
        const maxHp = mon.maxHp || 1;
        if (h.fullHeal) {
          mon.currentHp = maxHp;
        } else {
          if (typeof h.hpPercent === 'number' && Number.isFinite(h.hpPercent)) {
            mon.currentHp = Math.max(0, Math.min(maxHp, Math.round((mon.currentHp ?? maxHp) + (maxHp * h.hpPercent) / 100)));
          }
          if (typeof h.hpDelta === 'number' && Number.isFinite(h.hpDelta)) {
            mon.currentHp = Math.max(0, Math.min(maxHp, Math.round((mon.currentHp ?? maxHp) + h.hpDelta)));
          }
        }
        if (h.cureStatus) mon.status = '';
      }
    }
    hpOrStatusTouchedByPatch = true;
  }

  // Smart auto-potion fallback: if the AI consumed healing medicine via itemsDelta
  // WITHOUT emitting healParty or partyUpdate HP/status changes, heal the neediest party member automatically!
  if (!hpOrStatusTouchedByPatch && patch.itemsDelta && next.party.length > 0) {
    for (const [rawKey, rawDelta] of Object.entries(patch.itemsDelta)) {
      const delta = Math.round(rawDelta);
      if (delta >= 0) continue;
      const itemName = rawKey.trim();
      const spec = MEDICINE_HEAL_MAP[itemName];
      if (!spec) continue;
      const uses = Math.min(10, Math.abs(delta));
      for (let i = 0; i < uses; i++) {
        for (const mon of next.party) {
          if (typeof mon.maxHp !== 'number' || mon.maxHp <= 0) recalcMonHp(mon, cmdLvNow, false);
        }
        if (spec.revivePct) {
          const fainted = next.party.find(m => (m.currentHp ?? m.maxHp ?? 1) <= 0);
          if (!fainted) break;
          const maxHp = fainted.maxHp || 1;
          fainted.currentHp = Math.max(1, Math.round((maxHp * spec.revivePct) / 100));
          fainted.status = '';
          continue;
        }
        let targetMon: PokemonInstance | undefined;
        if (spec.hpFlat || spec.fullHp) {
          const injured = next.party
            .filter(m => (m.currentHp ?? m.maxHp ?? 1) > 0 && (m.currentHp ?? m.maxHp ?? 1) < (m.maxHp || 1))
            .sort((a, b) => (a.currentHp ?? 0) / (a.maxHp || 1) - (b.currentHp ?? 0) / (b.maxHp || 1));
          targetMon = injured[0];
        }
        if (!targetMon && spec.cureStatus) {
          targetMon = next.party.find(m => Boolean(m.status));
        }
        if (!targetMon) break;
        const maxHp = targetMon.maxHp || 1;
        if (spec.fullHp) targetMon.currentHp = maxHp;
        else if (spec.hpFlat) {
          targetMon.currentHp = Math.max(0, Math.min(maxHp, Math.round((targetMon.currentHp ?? maxHp) + spec.hpFlat)));
        }
        if (spec.cureStatus) targetMon.status = '';
      }
    }
  }

  // Partner awakening via story bonding milestone (happiness >= 200 or explicit narrative bond)
  if (Array.isArray(patch.partnerAwaken) && patch.partnerAwaken.length > 0) {
    for (const rawTarget of patch.partnerAwaken) {
      const needle = String(rawTarget || '').trim().toLowerCase();
      if (!needle) continue;
      const targetMon = [...next.party, ...next.box].find(
        p =>
          p.uid.toLowerCase() === needle ||
          p.speciesId.toLowerCase() === needle ||
          p.nameCn.toLowerCase() === needle ||
          (p.nickname && p.nickname.toLowerCase() === needle),
      );
      if (!targetMon) continue;
      targetMon.isPartner = true;
      targetMon.partnerTier = getPartnerTierByCommandLevel(next.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL);
      targetMon.happiness = Math.max(targetMon.happiness ?? 0, 200);
      targetMon.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
    }
  }

  // Record moves learned via Move Tutor / Training / Story events into permanent learnedMoves pool
  if (Array.isArray(patch.learnMoves) && patch.learnMoves.length > 0) {
    store.load();
    for (const item of patch.learnMoves) {
      if (!item?.target || !Array.isArray(item.moves) || item.moves.length === 0) continue;
      const needle = item.target.trim().toLowerCase();
      const targetMon = [...next.party, ...next.box].find(
        p =>
          p.uid.toLowerCase() === needle ||
          p.speciesId.toLowerCase() === needle ||
          p.nameCn.toLowerCase() === needle ||
          (p.nickname && p.nickname.toLowerCase() === needle),
      );
      if (!targetMon) continue;
      const pool = new Set(ensureLearnedMoves(targetMon));
      for (const rawMv of item.moves) {
        const mvId = normalizeMoveId(rawMv);
        if (!mvId) continue;
        pool.add(mvId);
        if (targetMon.moves.length < 4 && !targetMon.moves.includes(mvId)) {
          targetMon.moves.push(mvId);
        }
      }
      targetMon.learnedMoves = Array.from(pool);
    }
  }

  // Nearby wild Pokémon radar list (: refreshed by AI according to current scene)
  if (Array.isArray(patch.nearbyPokemon)) {
    store.load();
    const cleaned: NearbyPokemonEntry[] = [];
    for (let i = 0; i < patch.nearbyPokemon.length && cleaned.length < 8; i++) {
      const entry = patch.nearbyPokemon[i];
      if (!entry) continue;
      const query = (entry.speciesId || entry.nameEn || entry.nameCn || '').trim();
      if (!query) continue;
      const sp = store.findSpecies(query);
      if (!sp && !entry.nameCn?.trim()) continue;
      const speciesId = sp?.id || String(entry.speciesId || entry.nameEn || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!speciesId) continue;
      cleaned.push({
        id: `near_${i + 1}_${speciesId}`,
        speciesId,
        speciesNum: sp?.num,
        nameCn: entry.nameCn?.trim() || sp?.nameCn || speciesId,
        nameEn: entry.nameEn?.trim() || sp?.name.toLowerCase() || speciesId,
        count: Math.max(1, Math.min(99, Math.round(Number(entry.count) || 1))),
        shiny: Boolean(entry.shiny),
        status: String(entry.status || '普通').trim().slice(0, 12) || '普通',
        level:
          typeof entry.level === 'number' && Number.isFinite(entry.level)
            ? Math.max(1, Math.min(100, Math.round(entry.level)))
            : undefined,
        note: typeof entry.note === 'string' && entry.note.trim() ? entry.note.trim().slice(0, 40) : undefined,
      });
    }
    next.nearbyPokemon = cleaned;
  }

  // Sync Card Wild Pokemon Totem Ascension (5 Wild Charms -> Slot #1 self Pokemon becomes Totem HP x2)
  syncWildTotemBossStatus(next);

  return {
    ...next,
    bag: consolidateBagRecord(next.bag),
  };
}

export { autoEvolvePartyFromStoryIfMatched };

/**
 * Strict local-window safety net when the AI forgets to emit `"healParty": true` AFTER a genuinely
 * completed Pokémon Center medical machine session or a completed overnight sleep in prose.
 * Never triggers on casual mentions ("let's go to the Pokémon Center later", "walked past the Pokémon Center")
 * combined with unrelated phrases ("Poké Ball flashed", "breathing returned to normal") elsewhere in the text!
 */
export function autoHealPartyFromStoryIfMatched(
  state: TrainerStateSnapshot,
  ctx: { userInput?: string; prose?: string; patch?: StatePatchPayload },
): boolean {
  if (!state?.party || state.party.length === 0) return false;
  const p = ctx.patch;
  // Respect explicit AI healing / HP / status instructions (including explicit false)
  if (p?.healParty !== undefined) return false;
  if (
    Array.isArray(p?.partyUpdate) &&
    p.partyUpdate.some(
      u =>
        u.fullHeal ||
        u.cureStatus ||
        typeof u.currentHp === 'number' ||
        typeof u.hpDelta === 'number' ||
        typeof u.hpPercent === 'number' ||
        typeof u.status === 'string',
    )
  ) {
    return false;
  }

  const prose = String(ctx.prose || '').trim();
  if (prose.length < 12) return false;

  // Global hard negation / interruption guard inside the healing scene
  const negatedRe =
    /还没(?:有)?(?:来得及|去|进行|完成)?(?:治疗|恢复|治好)|尚未(?:治疗|恢复|痊愈)|无法(?:治疗|恢复)|停电|暂未恢复|设备故障|暂停开放|排队等待/;

  // Path A: Completed Pokémon Center / Nurse Joy medical machine healing within the SAME local window (<= 160 chars)
  const medicalAnchorRe =
    /(?:乔伊(?:小姐)?|吉利蛋|幸福蛋|差不多娃娃|恢复机器|回复机器|治疗机器|治疗仪|医疗舱|宝可梦中心(?:前台|柜台|大厅))/g;
  const medicalCompletionRe =
    /(?:(?:叮咚|叮叮|轻快.{0,6}提示音|恢复.{0,4}提示音|熟悉的.{0,6}旋律).{0,22}(?:响起|亮起|闪烁|完成|结束)|(?:治疗|恢复|回复|医疗)(?:流程|程序|工作)?(?:已经|全部|顺利)?(?:完成|结束|完毕)|乔伊(?:小姐)?.{0,26}(?:递回|交还|奉还|还给|双手递).{0,24}(?:精灵球|宝可梦|久等了|精神|健康|活力)|久等了.{0,18}(?:已经|全都|完全|全部)+(?:恢复|回复|痊愈|精神|健康)|(?:全队|所有|随身的|几只)(?:宝可梦|伙伴).{0,16}(?:伤势|体力|状态|疲惫).{0,12}(?:完全|全部|彻底|已经)+(?:恢复|回复|痊愈|治好))/;
  const futureOrPassByOnlyRe =
    /(?:等会儿|稍后|打完|结束.{0,6}后|再去|先去|准备去|打算去|计划去|路过|经过|远眺|远处.{0,8}看到|望见)(?:了)?(?:宝可梦中心|精灵中心)/;

  let matchedCompletedHeal = false;
  let m: RegExpExecArray | null;
  while ((m = medicalAnchorRe.exec(prose)) !== null) {
    const start = Math.max(0, m.index - 50);
    const end = Math.min(prose.length, m.index + 150);
    const win = prose.slice(start, end);
    if (negatedRe.test(win)) continue;
    if (futureOrPassByOnlyRe.test(win) && !/递回|交还|提示音|叮咚|治疗完成|恢复完毕/.test(win)) continue;
    if (medicalCompletionRe.test(win)) {
      matchedCompletedHeal = true;
      break;
    }
  }

  // Path B: Completed overnight sleep (must have bed/sleep venue + waking up next morning / full night's sleep in the SAME 170-char window)
  if (!matchedCompletedHeal) {
    const sleepVenueRe = /(?:旅馆|酒店|宾馆|客房|宿舍|卧室|床铺|帐篷|睡袋|休息室|客房床)/g;
    const sleepCompletionRe =
      /(?:好好睡了一觉|一觉睡到(?:天亮|自然醒|大天亮|清晨)|一夜(?:安眠|好眠|无梦|酣睡)|(?:第二天|次日)(?:清晨|早上|一早|清晨醒来|睁开眼)|睡饱(?:之后)?醒来)/;
    const sleepInterruptedRe = /(?:失眠|没睡好|没能入睡|被惊醒|半夜惊醒|夜袭|警报惊醒)/;
    let sm: RegExpExecArray | null;
    while ((sm = sleepVenueRe.exec(prose)) !== null) {
      const start = Math.max(0, sm.index - 60);
      const end = Math.min(prose.length, sm.index + 160);
      const win = prose.slice(start, end);
      if (negatedRe.test(win) || sleepInterruptedRe.test(win)) continue;
      if (sleepCompletionRe.test(win)) {
        matchedCompletedHeal = true;
        break;
      }
    }
  }

  if (!matchedCompletedHeal) return false;

  const cmdLv = state.trainer?.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;
  let changed = false;
  for (const mon of state.party) {
    if (typeof mon.maxHp !== 'number' || mon.maxHp <= 0) {
      recalcMonHp(mon, cmdLv, false);
    }
    const maxHp = mon.maxHp || 1;
    if ((mon.currentHp ?? maxHp) < maxHp || Boolean(mon.status)) {
      mon.currentHp = maxHp;
      mon.status = '';
      changed = true;
    }
  }
  return changed;
}

/** Local 0-Token ecology-accurate Poké-Radar scan matching canon spawns, biome exclusions & party level band */
export function scanLocalNearbyPokemon(state: TrainerStateSnapshot): NearbyPokemonEntry[] {
  return scanEcologyNearbyPokemon(state);
}

/**
 * Per-floor Zero-Token Poké-Radar Refresher:
 * 1. Runs `scanEcologyNearbyPokemon` to generate fresh, canon-faithful wild Pokémon for the current location & party level.
 * 2. Scans the newly generated `prose` for any explicitly mentioned non-party wild Pokémon (including shiny mentions)
 *    and pins them to the top of the nearby radar so UI & story prose stay 100% synchronized without asking the LLM for JSON!
 */
export function refreshNearbyPokemonForFloor(
  state: TrainerStateSnapshot,
  prose?: string,
): NearbyPokemonEntry[] {
  const baseList = scanEcologyNearbyPokemon(state);
  const cleanProse = (prose || '').trim();
  if (cleanProse.length < 15) return baseList;

  const partySpecies = new Set((state.party || []).map(p => p.speciesId));
  const partyNames = new Set(
    (state.party || []).flatMap(p => [p.nameCn, p.nickname].filter((x): x is string => Boolean(x))),
  );
  const avgLv =
    state.party && state.party.length > 0
      ? Math.max(
          5,
          Math.min(
            75,
            Math.round(state.party.reduce((sum, m) => sum + (m.level || 5), 0) / state.party.length),
          ),
        )
      : Math.max(5, Math.min(35, state.trainer?.commandLevel || 10));

  const wildContextRe =
    /(?:野生|草丛|岩壁|洞顶|矿道|树梢|枝头|水面|河边|海面|路边|灌木|花丛|角落|远处|钻出|探出|趴着|盘踞|掠过|游过)/;
  if (!wildContextRe.test(cleanProse)) return baseList;

  const proseHits: NearbyPokemonEntry[] = [];
  const seenIds = new Set<string>();
  const sortedSpecies = getSpeciesSortedByCnLength();

  for (const spItem of sortedSpecies) {
    if (proseHits.length >= 2) break;
    if (partySpecies.has(spItem.id) || partyNames.has(spItem.nameCn)) continue;
    const idx = cleanProse.indexOf(spItem.nameCn);
    if (idx < 0) continue;

    const spFull = store.findSpecies(spItem.id);
    if (!spFull || spFull.isMega || spFull.isPrimal) continue;

    const windowText = cleanProse.slice(Math.max(0, idx - 26), Math.min(cleanProse.length, idx + spItem.nameCn.length + 26));
    // Skip if clearly belonging to an NPC trainer ("的xxx") without wild cues nearby
    if (!wildContextRe.test(windowText)) continue;

    const isShiny = /(?:闪光|异色|色违)/.test(windowText);
    seenIds.add(spFull.id);
    proseHits.push({
      id: `nearby_prose_${spFull.id}_${Date.now()}_${proseHits.length}`,
      speciesId: spFull.id,
      speciesNum: spFull.num,
      nameCn: spFull.nameCn,
      nameEn: spFull.name,
      count: /(?:一群|几只|两只|三只|成群)/.test(windowText) ? 2 : 1,
      shiny: isShiny,
      level: Math.max(3, avgLv + (proseHits.length === 0 ? 0 : -1)),
      status: isShiny ? '散发异色微光 · 剧情目击' : '附近出没 · 剧情目击',
      note: '剧情现场目击',
    });
  }

  if (proseHits.length === 0) return baseList;
  const filteredBase = baseList.filter(item => !seenIds.has(item.speciesId));
  return [...proseHits, ...filteredBase].slice(0, 6);
}

/**
 * 0-Token Prose Key/Relic Item Reconciliation:
 * When the Story LLM explicitly writes that the player received/picked up a canonical bracketed item
 * (e.g. "将『探险套装』递给阿航" / "收下了『满金广播卡』") but forgot `itemsDelta` in `<state_patch>`,
 * safely credit 1 copy into `state.bag` so narrative acquisitions never vanish!
 */
export function reconcileProseGrantedItemsIfMissed(
  state: TrainerStateSnapshot,
  prose: string,
  patch?: StatePatchPayload,
): string[] {
  if (!prose || prose.length < 10) return [];
  const patchedKeys = new Set(
    Object.keys(patch?.itemsDelta || {}).map(k => normalizeBagItemKey(k)),
  );
  const acquireVerbRe =
    /(?:递给|交给|塞进|收进|收入|放进|放入|拾起|捡起|获得|拿到|接过|收下|赠予|送给|打造出|锻造出)/;
  const bracketRe = /[『「【]([^』」】\n]{2,14})[』」】]/g;
  const addedNames: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = bracketRe.exec(prose)) !== null) {
    const rawItemName = m[1].trim();
    const normKey = normalizeBagItemKey(rawItemName);
    const cat = BAG_ITEM_CATALOG[normKey];
    if (!cat) continue;
    // Only auto-reconcile distinct non-generic items (key devices, stones, plates, modules, high-tier items) that player doesn't already own
    if (cat.category === 'ball' || cat.category === 'medicine' || cat.category === 'status') continue;
    if (patchedKeys.has(normKey) || (state.bag[normKey] || 0) > 0) continue;
    const win = prose.slice(Math.max(0, m.index - 24), Math.min(prose.length, m.index + m[0].length + 24));
    if (!acquireVerbRe.test(win) || /(?:尚未|还没|未能|没有|失去|交出)/.test(win)) continue;
    state.bag[normKey] = (state.bag[normKey] || 0) + 1;
    patchedKeys.add(normKey);
    addedNames.push(cat.nameCn);
  }
  return addedNames;
}
