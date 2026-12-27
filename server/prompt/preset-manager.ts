import fs from 'node:fs';
import path from 'node:path';
import type { PresetBlockCategory, PresetPromptBlock, StoryPresetPack } from '../../shared/types';
import { DATA_DIR, ROOT_DIR } from '../data/store';

export const PRESET_PACKS_DIR = path.join(DATA_DIR, 'presets', 'packs');
export const UTAHA_SOURCE_PRESET_PATH = path.join(DATA_DIR, 'presets', 'utaha_1029_source.json');
const UTAHA_BUNDLED_FALLBACK_PATH = path.join(ROOT_DIR, 'data', 'presets', 'utaha_1029_source.json');

function ensureDir() {
  fs.mkdirSync(PRESET_PACKS_DIR, { recursive: true });
}

/**
 * Surgical sanitizer for standalone RPG engine:
 * Preserves ALL SillyTavern macros ({{setvar}}, {{addvar}}, {{getvar}}, {{user}}) so our runtime macro engine evaluates them natively!
 * Only removes lines that explicitly instruct the AI to hand-calculate battle stats/Step A~G or output legacy MVU JSONPatch.
 */
export function sanitizePromptForStandalone(text: string): string {
  if (!text) return '';
  return text
    .replace(/^.*(?:Pokemon_Interactive_Battle_System|UpdateVariable|<JSONPatch>|MVU状态栏|Step\s*A→G|Step\s*A~G|Step\s*E(?:最终)?伤害|战斗选项约束).*$/gim, '')
    .replace(/<Dice_Sequence>/gi, '<builtin_dice_sequence>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Only skip truly non-story ST meta notices, anti-scalper notes, ToolCall switches, and legacy MVU variable blocks */
function isStMetaOrLegacyMvuBlock(name: string, content: string): boolean {
  const n = name.toLowerCase();
  if (
    n.includes('点小铅笔') ||
    n.includes('贩子') ||
    n.includes('千万别点开') ||
    n.includes('toolcall') ||
    n.includes('防标记测试') ||
    n.includes('mvu') ||
    n.includes('jsonpatch')
  ) {
    return true;
  }
  if (/UpdateVariable|<JSONPatch>/i.test(content) && content.length < 2500) {
    return true;
  }
  return false;
}

function classifyBlockCategory(name: string, placement: 'before_history' | 'after_history'): PresetBlockCategory {
  if (/文风|人称|叙事|西幻|轻小说|网文|古风|校园|都市|玄幻|修仙|武侠|科幻|悬疑|恐怖|末世/.test(name)) return 'style';
  if (/nsfw|色色|性爱|亲密|情欲|直白|呻吟|淫语|男凝/i.test(name)) return 'nsfw';
  if (/摘要|状态栏|自校|自审|点歌|BGM|选项|弹幕|平行|世界运行|好感度|时间地点|最终输出|变量输出|输出协议/.test(name)) return 'output';
  if (/诗羽|召唤术|破甲|免责|尾部|思维链|小巧思|头部|预填充|Gemini|Claude|DeepSeek|Glm/i.test(name)) return 'persona';
  if (/宝可梦|跑团|核心规则|独立引擎/.test(name)) return 'rules';
  if (/指南|禁词|防|字数|转折|时间|零度|转述|沉浸|穿模|活人|动机|口语|难度|扩写|心理|创意|主提示|身份认知|创作立场|抢话|推进|结尾|措辞|表达|全知|体型/.test(name)) {
    return 'guidance';
  }
  return placement === 'after_history' ? 'output' : 'custom';
}

export function buildEngineDivisionBlock(): PresetPromptBlock {
  return {
    id: 'engine_core_division',
    name: '【独立引擎核心协议】回合制战斗分工 · 内置真随机骰子 · 双层招式（必开）',
    category: 'engine',
    role: 'system',
    placement: 'before_history',
    enabled: true,
    description: '声明战斗数值由本地魔改 @pkmn/sim 引擎接管、全部检定走内置真随机骰子、招式与状态同步走 <state_patch>。',
    content: [
      '【独立前端核心职责分工（最高优先级，覆盖一切旧版酒馆战斗手算规则）】：',
      '1. 宝可梦对战的六维、伤害、属性克制、命中暴击、气场、神兽护盾、捕获率与经验升级已由程序内置的魔改原版回合制战斗引擎全权接管！',
      '   你【绝对禁止】手算任何战斗伤害/HP，【绝对禁止】输出旧版酒馆的⚔️战斗判定框、Step A~G 计算过程或替玩家自动打完整场战斗。',
      '2. 当剧情自然进入宝可梦对战（野外遭遇、训练家/馆主/天王/冠军/反派/神兽挑战）时，精彩写出战前对峙、放话与双方派出宝可梦的紧张瞬间，停在开战那一拍，并在回复末尾附加 `<battle_trigger>{JSON}</battle_trigger>` 交由回合制引擎接管！',
      '3. 收到 `<recent_battle_report>` 真实引擎战报后，严格顺着战报中的胜负、残血/倒下、收服、升级领悟招式、进化与高光节点续写战后演出与在场角色反应，严禁篡改战果。',
      '4. 【内置真随机骰子铁律】：本回合所有非战斗检定、随机遭遇、特训、宝芬料理、赛事/演出、招式学习与先天遗传招式检定，必须严格按序取用程序注入的 `<builtin_dice_sequence>`（①~㉔）或玩家手掷的内置骰子出目，注明序号并铁面遵循成败（1~5大成功、96~100大失败、>阈值即失败不得硬拗），严禁 AI 自行编造随机数！',
      '5. 【双层招式 & 遗传招式分工】：宝可梦永久记住所有已掌握招式（永不遗忘），正式战斗最多装备 4 招且仅非战斗可换装。升级新招由战斗引擎自动入库；其余【技能机 / 招式教学狂 / 导师特训 / 遗传招式（先天由内置 1d100 检定，后天可通过前辈切磋·模仿香草特训·培育屋指导领悟）】均由你在剧情中自然演绎过程与消耗，学会后通过 `<state_patch>` 的 `learnMoves` 写回永久招式库。',
      '6. 【四大机制道具解锁铁律（原卡14.5）】：玩家开局默认不持有 Mega手镯/钥石、Z强力手环、极巨腕带、太晶珠。若战报中对手使用了玩家尚未持有的机制，无论胜负请在战后剧情中自然给出本城周边获取对应机制道具的具体指引委托；当玩家完成任务或击败野外异变 Mega/超极巨宝可梦获得机制道具时，通过 `<state_patch>` 的 `itemsDelta` 写入（如 `{"Mega手镯":1}`、`{"太晶珠":1}`、`{"极巨腕带":1}`、`{"Z强力手环":1}`），回合制战斗引擎将自动解锁对应机制！',
      '7. 当剧情带来地点移动、时间推进、金钱/道具/技能机增减、徽章/认可成长、好感度变化、任务推进、世界事件更新、初始气场/初始宝可梦生成或学会新招式时，在回复最末尾附加轻量的 `<state_patch>{JSON}</state_patch>`。',
      '',
      '【结构化输出协议（严禁写进 <utaha_drafting~> 思考区内，必须在 </utaha_drafting~> 之后的故事末尾输出）】：',
      '- 触发战斗（仅需开战时输出）：',
      '<battle_trigger>{"kind":"wild|trainer|gym|e4|champion|boss_legendary","opponentName":"对手名","opponentTitle":"称号","fieldId":"standard|dense_forest|wind_valley|ice_rink|flooded_cave|volcanic_crater|ancient_ruins|urban_street","speciesIds":["pikachu"],"levels":[18],"auraId":"aura_brock","reason":"开战缘由"}</battle_trigger>',
      '- 状态同步（有变化时输出，只填变更项）：',
      '<state_patch>{"region":"关都地区","location":"华蓝市","time":"15:20","moneyDelta":300,"vitalityDelta":0,"badgesAdd":[],"approvalsAdd":0,"itemsDelta":{"技能机·铁尾":1},"relationships":{"小霞":{"affinityDelta":5,"note":"并肩击退了捣乱者"}},"questMain":"","questSideAdd":"","worldNearby":""}</state_patch>',
      '- 可命令等级由程序严格按原卡14.5公式自动结算（每得1枚认可：<30+10｜30~49+7｜50~69+4｜≥70+2；大会 leagueRank:"top8|top4|champion"；事迹 deedUpgrade:"A|S|AS_swap"）。',
      '- 留空开局生成气场/初始宝可梦或剧情学招：`customAura:{"rank":"C","title":"气场名","description":"①单效果描述"}`（⚠️普通新手开局由 AI 生成的初始气场必须为 **C级** 且仅限①单一效果，严禁开局给 B/A/S 级；后续随道馆/大会/地区事迹再逐步获得新气场并存入气场槽）、`partyAdd:[{"speciesId":"eevee","level":5,"isPartner":false}]`（⚠️初始宝可梦与普通新收服宝可梦默认**不是搭档** `isPartner:false`，个体值潜力与性格由程序内置真随机骰自动 Roll；后续亲密度≥200 且经历关键羁绊事件后，可通过 `partnerAwaken:["伊布"]` 正式觉醒为搭档）、`learnMoves:[{"target":"皮卡丘","moves":["铁尾"]}]`。',
    ].join('\n'),
  };
}

/** Convert any SillyTavern OpenAI preset JSON into a full-fidelity StoryPresetPack preserving ALL modules, order, roles, placement & macros */
function convertStPresetToPack(
  rawJson: any,
  opts: {
    id: string;
    name: string;
    version: string;
    author: string;
    description: string;
    isBuiltin?: boolean;
    stripBattleMath?: boolean;
    autoEnablePokemonAddons?: boolean;
  },
): StoryPresetPack {
  const stripBattle = opts.stripBattleMath !== false;
  const orders = Array.isArray(rawJson?.prompt_order) ? rawJson.prompt_order : [];
  const active =
    orders.find((o: any) => o.character_id === 100001)?.order ||
    orders[orders.length - 1]?.order ||
    [];
  const pmap = new Map<string, any>();
  for (const p of Array.isArray(rawJson?.prompts) ? rawJson.prompts : []) {
    if (p?.identifier) pmap.set(p.identifier, p);
  }

  const blocks: PresetPromptBlock[] = [buildEngineDivisionBlock()];
  const seenIds = new Set<string>(['engine_core_division']);
  let placement: 'before_history' | 'after_history' = 'before_history';

  for (const item of active) {
    const pid = String(item.identifier || '');
    if (pid === 'chatHistory') {
      placement = 'after_history';
      continue;
    }

    const p = pmap.get(pid);
    if (!p || p.marker) continue;
    const rawContent = String(p.content || '').trim();
    if (!rawContent) continue;

    const name = String(p.name || pid);
    if (stripBattle && isStMetaOrLegacyMvuBlock(name, rawContent)) continue;

    const cleaned = stripBattle ? sanitizePromptForStandalone(rawContent) : rawContent;
    if (!cleaned) continue;

    let enabled = Boolean(item.enabled);
    // For the built-in Pokemon Utaha pack, preserve EVERY original enabled module AND additionally enable the Pokemon RPG core & anime canon blocks!
    if (opts.autoEnablePokemonAddons) {
      if (name.includes('宝可梦跑团核心规则') || name.includes('宝可梦同人增强-动画优先')) {
        enabled = true;
      }
    }

    let safeId = `st_${pid.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    let suffix = 2;
    while (seenIds.has(safeId)) {
      safeId = `st_${pid.replace(/[^a-zA-Z0-9_-]/g, '')}_${suffix++}`;
    }
    seenIds.add(safeId);

    blocks.push({
      id: safeId,
      name,
      category: classifyBlockCategory(name, placement),
      role: p.role === 'user' || p.role === 'assistant' ? p.role : 'system',
      placement,
      enabled,
      content: cleaned,
    });
  }

  return {
    id: opts.id,
    name: opts.name,
    version: opts.version,
    author: opts.author,
    description: opts.description,
    updatedAt: new Date().toISOString(),
    isBuiltin: opts.isBuiltin,
    defaultParams: {
      temperature: Number(rawJson?.temperature ?? 1.0),
      topP: Number(rawJson?.top_p ?? 1.0),
      maxTokens: Math.min(65536, Math.max(4096, Number(rawJson?.openai_max_tokens ?? 16384))),
      reasoningEffort: rawJson?.reasoning_effort || 'low',
    },
    features: {
      perspective: 'third',
      minWords: 1200,
      summaryWindowTurns: 10,
      enableNewSummary: true,
      enableSpecialStatusFemale: true,
      autoApplyTlPatch: true,
      enableBgmTag: true,
      injectCleanWorldbook: true,
      stripLegacyBattleRules: stripBattle,
    },
    blocks,
  };
}

export function buildBuiltinUtahaStandalonePack(): StoryPresetPack {
  const sourcePath = fs.existsSync(UTAHA_SOURCE_PRESET_PATH)
    ? UTAHA_SOURCE_PRESET_PATH
    : fs.existsSync(UTAHA_BUNDLED_FALLBACK_PATH)
      ? UTAHA_BUNDLED_FALLBACK_PATH
      : null;
  if (sourcePath) {
    try {
      const rawJson = JSON.parse(fs.readFileSync(sourcePath, 'utf-8'));
      const fullPack = convertStPresetToPack(rawJson, {
        id: 'utaha_pokemon_v2',
        name: '宝可梦Utaha 1029 完整原版（独立引擎适配版）',
        version: '3.0.0',
        author: 'Utaha 1029 原版完整保留 + 宏求值引擎',
        description:
          '100% 保留原版 宝可梦Utaha_1029.json 全部调教模块、历史前/后精确顺序、多轮破甲召唤术、文风/人称/思维链可选开关与 setvar/getvar 宏联动；仅精准剔除酒馆旧手算战斗与 MVU 冲突项，无缝接管独立回合制引擎。',
        isBuiltin: true,
        stripBattleMath: true,
        autoEnablePokemonAddons: true,
      });
      return fullPack;
    } catch (err) {
      console.error('[PresetManager] Failed loading utaha_1029_source.json, falling back:', err);
    }
  }

  // Fallback minimal pack only if source json is missing
  return {
    id: 'utaha_pokemon_v2',
    name: '宝可梦独立引擎基础预设',
    version: '3.0.0',
    author: 'Builtin',
    description: '未找到完整 Utaha 源预设，请点击「导入酒馆预设 JSON」导入你的原版预设。',
    updatedAt: new Date().toISOString(),
    isBuiltin: true,
    defaultParams: { temperature: 1.0, topP: 1.0, maxTokens: 8192, reasoningEffort: 'low' },
    features: {
      perspective: 'third',
      minWords: 1200,
      summaryWindowTurns: 10,
      enableNewSummary: true,
      enableSpecialStatusFemale: true,
      autoApplyTlPatch: true,
      enableBgmTag: true,
      injectCleanWorldbook: true,
      stripLegacyBattleRules: true,
    },
    blocks: [buildEngineDivisionBlock()],
  };
}

export function buildBuiltinPresetById(_id: string): StoryPresetPack {
  return buildBuiltinUtahaStandalonePack();
}

export function ensureDefaultPresetPacks() {
  ensureDir();

  const builtinPath = path.join(PRESET_PACKS_DIR, 'utaha_pokemon_v2.json');
  if (!fs.existsSync(builtinPath)) {
    const pack = buildBuiltinUtahaStandalonePack();
    fs.writeFileSync(builtinPath, JSON.stringify(pack, null, 2), 'utf-8');
  } else {
    try {
      const existing = JSON.parse(fs.readFileSync(builtinPath, 'utf-8')) as StoryPresetPack;
      const isLegacySimplified =
        existing.isBuiltin &&
        (!existing.version || !existing.version.startsWith('3.')) &&
        (existing.blocks?.length || 0) < 40;
      if (isLegacySimplified) {
        const fresh = buildBuiltinUtahaStandalonePack();
        fs.writeFileSync(builtinPath, JSON.stringify(fresh, null, 2), 'utf-8');
      }
    } catch {
      // ignore parse failure on customized pack
    }
  }
}

export function listPresetPacks(): StoryPresetPack[] {
  ensureDefaultPresetPacks();
  const files = fs.readdirSync(PRESET_PACKS_DIR).filter(f => f.endsWith('.json'));
  const packs: StoryPresetPack[] = [];
  for (const f of files) {
    try {
      const p = JSON.parse(fs.readFileSync(path.join(PRESET_PACKS_DIR, f), 'utf-8')) as StoryPresetPack;
      if (p && p.id && Array.isArray(p.blocks)) packs.push(p);
    } catch {
      // ignore corrupted preset file
    }
  }
  return packs.sort((a, b) => (a.isBuiltin ? -1 : b.isBuiltin ? 1 : b.updatedAt.localeCompare(a.updatedAt)));
}

export function getPresetPack(id?: string): StoryPresetPack {
  ensureDefaultPresetPacks();
  const safeId = (id || 'utaha_pokemon_v2').replace(/[^a-zA-Z0-9_-]/g, '');
  const fp = path.join(PRESET_PACKS_DIR, `${safeId}.json`);
  if (fs.existsSync(fp)) {
    try {
      return JSON.parse(fs.readFileSync(fp, 'utf-8')) as StoryPresetPack;
    } catch {
      // fallback below
    }
  }
  const all = listPresetPacks();
  return all[0] || buildBuiltinUtahaStandalonePack();
}

export function savePresetPack(pack: StoryPresetPack): StoryPresetPack {
  ensureDir();
  const safeId = (pack.id || `preset_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '');
  const updated: StoryPresetPack = {
    ...pack,
    id: safeId,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(PRESET_PACKS_DIR, `${safeId}.json`), JSON.stringify(updated, null, 2), 'utf-8');
  return updated;
}

export function deletePresetPack(id: string): boolean {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
  if (safeId === 'utaha_pokemon_v2') return false; // keep builtin fallback
  const fp = path.join(PRESET_PACKS_DIR, `${safeId}.json`);
  if (fs.existsSync(fp)) {
    fs.unlinkSync(fp);
    return true;
  }
  return false;
}

/** Import any external SillyTavern OpenAI Settings preset JSON with 100% fidelity (order, placement, roles & macros) */
export function importSillyTavernPreset(
  rawJson: any,
  opts?: { name?: string; stripBattleMath?: boolean },
): StoryPresetPack {
  const stripBattle = opts?.stripBattleMath !== false;
  const pack = convertStPresetToPack(rawJson, {
    id: `imported_${Date.now()}`,
    name: opts?.name || `导入酒馆预设 (${new Date().toLocaleDateString()})`,
    version: '1.0.0',
    author: 'SillyTavern 完整导入',
    description: `完整保留原酒馆预设顺序、历史前后定位与 setvar/getvar 宏联动（${stripBattle ? '仅精准剥离旧手算战斗/MVU' : '完全原样保留'}）。`,
    isBuiltin: false,
    stripBattleMath: stripBattle,
    autoEnablePokemonAddons: false,
  });
  return savePresetPack(pack);
}
