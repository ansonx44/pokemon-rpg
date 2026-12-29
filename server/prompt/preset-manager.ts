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

/**
 * Card faithful Pokémon-only BGM rule replacing Utaha's generic pop/anime BGM block.
 * Ensures the AI NEVER recommends non-Pokémon pop songs (e.g. Lin Junjie / Naruto) and always matches the current floor's location/atmosphere.
 */
export const POKEMON_BGM_RULE_CONTENT = `{{setvar::bgm_rule::
[宝可梦剧情BGM自动切歌（严格遵循<Pokemon_BGM> 规范）]:
- 每一楼剧情结尾（所有状态栏与面板之后、\`<tl_patch>\` 之前）必须根据本楼当前**所在地点 / 地区 / 建筑设施 / 氛围转折**输出一行 \`<bgm>日文官方曲名 | 作曲家或歌手</bgm>\`（不加书名号、引号或说明，思考区禁写该标签）。
- 【选曲铁律·仅限宝可梦】：**只允许选用宝可梦官方游戏原声 OST 或宝可梦动画官方主题曲/插曲**！严禁选用任何非宝可梦华语流行歌、欧美日韩流行歌、其他番剧音乐或泛用轻音乐/助眠钢琴曲。
- 【地点优先原则】：日常探索、城镇漫步、道路前行、宝可梦中心、研究所、森林洞窟、反派基地等场景，**优先匹配对应地点或对应地区的宝可梦游戏官方纯音乐 OST**（如 \`<bgm>マサラタウンのテーマ | 増田順一</bgm>\`、\`<bgm>ニビシティのテーマ | 増田順一</bgm>\`、\`<bgm>ハクタイシティ(昼) | 一之瀬剛</bgm>\`、\`<bgm>フタバタウン(夜) | 佐藤仁美</bgm>\`、\`<bgm>マサゴタウン(昼) | 宮崎慎二</bgm>\`、\`<bgm>コトブキシティ (夜) | 佐藤仁美</bgm>\`、\`<bgm>ワカバタウン | 景山将太</bgm>\`、\`<bgm>ミシロタウン | 一之瀬剛</bgm>\`、\`<bgm>カノコタウン | 景山将太</bgm>\`、\`<bgm>アサメタウン | 景山将太</bgm>\`、\`<bgm>リリィタウン(夜) | 足立美奈子</bgm>\`、\`<bgm>ハロンタウン | 一之瀬剛</bgm>\`、\`<bgm>テーブルシティ | Toby Fox</bgm>\`、\`<bgm>ポケモンセンター | 増田順一</bgm>\`、\`<bgm>オーキド研究所 | 一之瀬剛</bgm>\`、\`<bgm>トキワのもり | 橘田拓人</bgm>\`、\`<bgm>1ばんどうろ | 橘田拓人</bgm>\`、\`<bgm>101番道路 | 青木森一</bgm>\`）。
- 【高潮人声规则】：仅在热血决战收官、联盟晋级、情感爆发高潮时，才切换宝可梦动画官方经典人声主题曲（如 \`<bgm>XY&Z | 松本梨香</bgm>\`、\`<bgm>めざせポケモンマスター | 松本梨香</bgm>\`、\`<bgm>Together | あきよしふみえ</bgm>\`、\`<bgm>タイプ:ワイルド | 松本梨香</bgm>\`、\`<bgm>1・2・3 | After the Rain</bgm>\`）。
- 【格式禁令】：禁止使用中文自造译名，禁止特殊符号（# ! ? 等）与几秒钟过场短音效；同一地点情绪延续时保持同曲，地点或氛围明显变化时及时切歌（不连续多楼死磕一首无关歌）。}}`;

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
      '3. 收到文末最高优先级 `<mandatory_battle_canon_report>` 真实引擎战报后，**必须严格忠实还原**战报中的对手阵容、出场宝可梦、逐回合招式过程、机制发动记录（没发动就严禁编造 Mega/极巨/太晶/Z）、胜负/残血/濒死/异常、收服（含所用球种）、升级领悟招式与高光节点，严禁篡改战果或凭空编造未发生过的招式与秒杀；同时**严禁在 `<state_patch>` 中重复扣除战斗中已消耗的精灵球/伤药，严禁重复 `partyAdd` 刚收服的宝可梦或重复发奖金**（这些已由战斗引擎自动写回存档，仅道馆徽章/认可/好感度/任务推进正常写回）。',
      '4. 【内置真随机骰子铁律】：本回合所有非战斗检定、随机遭遇、特训、宝芬料理、赛事/演出、招式学习与先天遗传招式检定，必须严格按序取用程序注入的 `<builtin_dice_sequence>`（①~㉔）或玩家手掷的内置骰子出目，注明序号并铁面遵循成败（1~5大成功、96~100大失败、>阈值即失败不得硬拗），严禁 AI 自行编造随机数！',
      '5. 【全世代双层招式 · 技能机剧情结算 · 无秘传技能机铁律】：采用全国图鉴全 1~9 世代完整招式池（含历代经典招式，绝无断代禁招）。宝可梦永久记住所有已掌握招式（永不遗忘），正式战斗最多装备 4 招且仅非战斗可换装。升级招式由战斗引擎按全世代等级自动解锁入库；其余【背包技能机使用 / 招式教学狂 / 导师特训 / 遗传招式（先天由内置 1d100 检定，后天可通过前辈切磋·模仿香草特训·培育屋指导领悟）/ 特别专属传承】均严格遵循该招式原本的获得途径，完全由你在剧情中自然演绎过程与消耗（前端不会擅自本地直接扣除技能机或直接学招）！当玩家使用背包里的技能机且成功学会时，必须在 `<state_patch>` 中【同时】通过 `itemsDelta` 扣除消耗的技能机（如 `{"技能机·十万伏特":-1}`）并通过 `learnMoves` 写入永久招式库（如 `[{"target":"皮卡丘","moves":["十万伏特"]}]`）。此外，因为本作支持永久记招与自由配招，**不存在也不需要「秘传技能机 / 秘传学习器 / HM」道具**——冲浪、飞翔、居合斩、怪力、碎岩、攀瀑、攀岩、清除浓雾、闪光等招式一律作为普通技能机（统一命名为 `技能机·招式名`）、升级或教学招式处理，严禁在剧情或 `itemsDelta` 中生成秘传技能机/HM！',
      '6. 【四大机制道具解锁铁律】：玩家开局默认不持有 Mega手镯/钥石、Z强力手环、极巨腕带、太晶珠。若战报中对手使用了玩家尚未持有的机制，无论胜负请在战后剧情中自然给出本城周边获取对应机制道具的具体指引委托；当玩家完成任务或击败野外异变 Mega/超极巨宝可梦获得机制道具时，通过 `<state_patch>` 的 `itemsDelta` 写入（如 `{"Mega手镯":1}`、`{"太晶珠":1}`、`{"极巨腕带":1}`、`{"Z强力手环":1}`），回合制战斗引擎将自动解锁对应机制！',
      '7. 当剧情带来地点移动、时间推进、金钱/道具/技能机增减、徽章/认可成长、好感度变化、任务推进、世界事件更新、初始气场/初始宝可梦生成或学会新招式时，在回复最末尾附加轻量的 `<state_patch>{JSON}</state_patch>`。',
      '',
      '【结构化输出协议（严禁写进 <utaha_drafting~> 思考区内，必须在 </utaha_drafting~> 之后的故事末尾输出）】：',
      '- 触发战斗（仅需开战时输出）：',
      '<battle_trigger>{"kind":"wild|trainer|gym|e4|champion|boss_legendary","opponentName":"对手名","opponentTitle":"称号","fieldId":"standard|dense_forest|wind_valley|ice_rink|flooded_cave|volcanic_crater|ancient_ruins|urban_street|rocky_cave|open_ocean|lake_river|scorching_desert|flower_meadow|power_plant|toxic_swamp|haunted_manor","targetInWater":false,"isDarkOrCave":false,"speciesIds":["pikachu"],"levels":[18],"auraId":"aura_brock","reason":"开战缘由"}</battle_trigger>（`targetInWater` 仅在对手确实身处水中/水面/冲浪/垂钓时填 `true`；`isDarkOrCave` 仅在洞窟/室内暗处/夜晚时填 `true`）',
      '- 状态同步（有变化时输出，只填变更项）：',
      '<state_patch>{"region":"关都地区","location":"华蓝市","time":"15:20","moneyDelta":300,"vitalityDelta":0,"badgesAdd":[],"approvalsAdd":0,"itemsDelta":{"技能机·铁尾":1},"relationships":{"小霞":{"affinityDelta":5,"note":"并肩击退了捣乱者"}},"questMain":"","questSideAdd":[],"worldNearby":"","worldNews":""}</state_patch>',
      '- 【任务与新闻更新规范】：`questSideAdd` 每次只填一条独立支线（或传字符串数组 `["支线1","支线2"]`），**严禁把多条支线用分号 `;` / `；` 合并在同一条字符串中**；`worldNearby` 有多条动态时用换行 `\\n` 分隔；`worldNews`（地区/世界新闻快讯）应随旅途推进、跨日、换城市、道馆战、赛事或突发事件**频繁更新**（每 2~3 回合或每次换地点/跨时段至少更新 1~2 条贴合当前地区与世界观的鲜活新闻，避免长期空白）。',
      '- 【附近野生宝可梦雷达】：每次进入新地点、时间大幅推进或场景生态变化时，在 `<state_patch>` 中输出 `nearbyPokemon` 数组（3~6 只符合当前地点实际生态的全世代野生宝可梦，务必参考 `<current_game_state>` 中的 `当前生态参考` 推荐名单！**严禁出现生态违和物种**，例如矿坑/洞窟内禁止刷烈雀/波波/姆克儿等户外鸟类、沙漠禁止刷常规海鱼、雪山禁止刷普通火/虫系），格式：`nearbyPokemon:[{"nameCn":"小拳石","speciesId":"geodude","level":9,"count":2,"shiny":false,"status":"沿岩壁敲打矿石","note":"地下生态"}]`（`shiny` 默认 `false`，仅极少数惊喜场合为 `true`）。',
      '- 可命令等级由程序严格按公式自动结算（每得1枚认可：<30+10｜30~49+7｜50~69+4｜≥70+2；大会 leagueRank:"top8|top4|champion"；事迹 deedUpgrade:"A|S|AS_swap"）。所有路线的认可与荣誉（道馆徽章、华丽大赛缎带、各地冠军奖章、对战塔/开拓区象征、学徽、育成章、警务勋章、组织徽记、野生宝可梦护符、纪念奖章）获得时均写入 `badgesAdd` 数组（如 `badgesAdd:["美丽大师缎带"]`、`badgesAdd:["组织下层行动徽记"]`、`badgesAdd:["秘林之羽护符"]`），程序会自动点亮对应勋章盒展厅！',
      '- 留空开局生成气场/初始宝可梦或剧情学招：`customAura:{"rank":"C","title":"气场名","description":"①触发时机：精确量化效果（全队生效）","hookType":"contact_power_boost","hookValue":1.2}`、`partyAdd:[{"speciesId":"eevee","level":5,"nature":"Timid","ability":"适应力","moves":["撞击"],"nickname":"小伊","isPartner":false}]`（⚠️初始宝可梦与普通新收服宝可梦默认**不是搭档** `isPartner:false`；写 `partyAdd` 时务必把正文中已确定的性格/特性/招式/昵称一并写入，不要让前端随机出和正文不一致的数据！）、`learnMoves:[{"target":"皮卡丘","moves":["铁尾"]}]`。',
      '- 【队伍数值同步铁律（严禁口头修改/回血不同步！）】：只要正文中给队伍宝可梦**使用了伤药/恢复道具、去宝可梦中心/找乔伊小姐治疗、旅馆过夜休息、修改了性格/特性/招式/等级/昵称/携带道具/异常状态**，**必须**同步在 `<state_patch>` 中写入 `healParty` 或 `partyUpdate`，严禁只扣 `itemsDelta` 却不回血或口头说恢复好了但不传字段！去宝可梦中心或休息完成时务必输出 `"healParty": true`！示例：`healParty:true`（宝可梦中心全队满血治愈）、`healParty:[{"target":"皮卡丘","hpDelta":20,"cureStatus":false}]`（使用伤药同步回血）、`partyUpdate:[{"target":"1","nature":"Adamant","ability":"威吓","moves":["撞击","火花"],"hpDelta":20,"cureStatus":true}]`（`target` 可填宝可梦名/昵称/槽位编号 `"1"`~`"6"`；字段按需只填变化项）。',
      '  【气场生成铁律（严格执行，禁止纯文艺空话）】：',
      '  • `description` 必须写清「① 触发时机 × 精确量化机制/倍率（全队生效）」，严禁只写“提升威慑力/突破力/气势更盛”等无数值叙述！',
      '  • 评级封顶：普通新手初始气场必须为 **C级**，严格仅含 ① 单一效果（强度对标 ≈×1.2 或单项触发机制，禁复合、禁给先制度、**严禁附带 ② 能力倍率**）；B级为 ①单效果(≈×1.4)+②单项×1.2；A级为 ①双效果复合+②单项/两项×1.2；S级为 ①三效果复合+②全能力×1.2。',
      '  • 务必同步填写 `hookType`（及可选 `hookValue` / B级以上 `statBoost`）让本地战斗引擎真实结算，可选 `hookType`：`contact_power_boost`(近身/接触招式威力×1.2)、`stab_power_boost`(本系招式威力×1.2)、`low_hp_power_boost`(HP≤50%威力×1.25)、`damage_multiplier_all`(全招式伤害×1.15)、`damage_reduction_flat`(常驻减伤15%)、`entry_atk_or_spa_up`(登场较高攻+1阶)、`entry_speed_x2_first_turn`(登场首回合速度×2)、`first_hit_auto_dodge`(首次受击必闪)、`contact_recoil_third`(受接触反伤1/3)、`end_turn_heal_8`(回合末回血8%)、`entry_sticky_web`(登场铺黏黏网)、`entry_stealth_rock`(登场布隐形岩)。',
      '8. 【纯正宝可梦 BGM 铁律】：每楼结尾输出的 `<bgm>官方曲名 | 作曲家或歌手</bgm>` **必须严格限定为宝可梦官方游戏 OST 或宝可梦动画主题曲**，优先按本楼所在地点/设施/地区切换对应的官方日文原名 OST，严禁出现任何非宝可梦流行歌或其他作品音乐。',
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

    let cleaned = stripBattle ? sanitizePromptForStandalone(rawContent) : rawContent;
    if (!cleaned) continue;

    let enabled = Boolean(item.enabled);
    // For the built-in Pokemon Utaha pack, preserve EVERY original enabled module AND additionally enable the Pokemon RPG core & anime canon blocks!
    if (opts.autoEnablePokemonAddons) {
      if (name.includes('宝可梦跑团核心规则') || name.includes('宝可梦同人增强-动画优先')) {
        enabled = true;
      }
      // Override Utaha's generic pop/anime BGM block with 's strict Pokémon-only location BGM rule
      if (name.includes('剧情BGM自动点歌') || pid === 'a1b2c3d4-8888-4e5f-9a0b-202612040002') {
        cleaned = POKEMON_BGM_RULE_CONTENT;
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
      } else if (existing.isBuiltin && Array.isArray(existing.blocks)) {
        // Surgical in-place migration: upgrade generic non-Pokémon BGM block & engine division block
        // without touching any of the user's custom toggles or preset parameters!
        let changed = false;
        const freshEngine = buildEngineDivisionBlock();
        for (const blk of existing.blocks) {
          if (
            blk.id === 'engine_core_division' &&
            (!blk.content.includes('纯正宝可梦 BGM 铁律') ||
              !blk.content.includes('全世代双层招式') ||
              !blk.content.includes('不存在也不需要「秘传技能机') ||
              !blk.content.includes('华丽大赛缎带、各地冠军奖章'))
          ) {
            blk.content = freshEngine.content;
            changed = true;
          }
          if (
            (blk.id === 'st_a1b2c3d4-8888-4e5f-9a0b-202612040002' || blk.name.includes('剧情BGM自动点歌')) &&
            /林俊杰|増田俊郎|ブルーバード/.test(blk.content)
          ) {
            blk.content = POKEMON_BGM_RULE_CONTENT;
            changed = true;
          }
        }
        if (changed) {
          existing.updatedAt = new Date().toISOString();
          fs.writeFileSync(builtinPath, JSON.stringify(existing, null, 2), 'utf-8');
        }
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
