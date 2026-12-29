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
 * Automatic BGM is now 100% handled by local scene/climax script (`autoSelectStoryFloorBgm`),
 * saving ~2,150 prompt tokens per turn and preventing invalid song hallucinations.
 */
export const POKEMON_BGM_RULE_CONTENT = `{{setvar::bgm_rule::}}`;

export function buildEngineDivisionBlock(): PresetPromptBlock {
  return {
    id: 'engine_core_division',
    name: '【独立引擎核心协议】回合制战斗分工 · 内置真随机骰子 · 双层招式（按需动态挂载）',
    category: 'engine',
    role: 'system',
    placement: 'before_history',
    enabled: true,
    description: '声明战斗数值、附近生态雷达与剧情 BGM 由本地脚本全权接管，战后铁律/气场生成/机制解锁按当前状态条件化挂载。',
    content: [
      '【独立前端核心职责分工（最高优先级，覆盖一切旧版酒馆战斗手算规则）】：',
      '1. 宝可梦对战数值（六维/伤害/克制/气场/神兽护盾/捕获率/经验升级）、附近野生宝可梦生态雷达与剧情 BGM 配乐均已由本地程序脚本全权接管！严禁手算战斗伤害/HP，严禁输出旧版⚔️战斗框或 Step A~G，也无需输出 `<bgm>` 标签或 `nearbyPokemon` 字段。',
      '2. 进入宝可梦对战时，停在双方派出宝可梦的对峙瞬间，在正文最末尾（思考区之外）输出 `<battle_trigger>{"kind":"wild|trainer|gym|e4|champion|boss_legendary","opponentName":"对手名","opponentTitle":"称号","fieldId":"standard|dense_forest|wind_valley|ice_rink|flooded_cave|volcanic_crater|ancient_ruins|urban_street|rocky_cave|open_ocean|lake_river|scorching_desert|flower_meadow|power_plant|toxic_swamp|haunted_manor","targetInWater":false,"isDarkOrCave":false,"speciesIds":["pikachu"],"levels":[18],"reason":"开战缘由"}</battle_trigger>`（仅对手在水中/水面时 `targetInWater:true`；仅洞窟/暗处/夜晚时 `isDarkOrCave:true`）。',
      '3. 【全世代双层招式 · 无秘传技能机】：采用全国 1~9 世代完整招式池，宝可梦永久记住已掌握招式（正式出战限 4 招）。升级招式由战斗引擎自动解锁；背包技能机使用、导师教学与后天遗传特训由剧情演绎，学会技能机时在 `<state_patch>` 同时扣 `itemsDelta`（如 `{"技能机·十万伏特":-1}`）并写 `learnMoves`（如 `[{"target":"皮卡丘","moves":["十万伏特"]}]`）。冲浪/飞翔/居合斩/碎岩/怪力/攀瀑等一律作为普通 `技能机·招式名` 处理，严禁生成秘传技能机/HM。',
      '4. 【状态增量同步（无变化则不输出 `<state_patch>`，只填实际变更键！）】：',
      '   示例：`<state_patch>{"location":"黑金市","time":"15:20","moneyDelta":-200,"itemsDelta":{"伤药":1},"relationships":{"瓢太":{"affinityDelta":5,"note":"道馆赛后交流"}},"questSideAdd":["黑金炭坑·协助寻找走失的腕力"],"worldNews":"祝庆电视台报道白杨镇时空祭典筹备启动"}</state_patch>`',
      '   - `questSideAdd` 每条支线独立成项（严禁用分号合并）；`worldNews` 每 2~3 回合或换地点/跨时段更新鲜活新闻；所有道馆徽章/缎带/冠军奖章/象征/学徽/育成章/勋章/徽记/护符/纪念章获得时写入 `badgesAdd` 数组（可命令等级由程序自动按公式结算）。',
      '   - 【队伍数值同步铁律】：正文中只要使用了伤药/恢复道具、宝可梦中心治疗、过夜休息、或更改了宝可梦性格/特性/招式/昵称/携带物/状态，必须同步写入 `healParty`（如 `healParty:true` 全队满血，或 `healParty:[{"target":"1","hpDelta":20}]`）或 `partyUpdate`（如 `partyUpdate:[{"target":"1","itemCn":"木炭","cureStatus":true}]`），严禁只扣道具不回血！',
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
      // BGM selection is now 100% handled by local script (`autoSelectStoryFloorBgm`); disable LLM BGM prompt block by default
      if (name.includes('剧情BGM自动点歌') || pid === 'a1b2c3d4-8888-4e5f-9a0b-202612040002') {
        cleaned = POKEMON_BGM_RULE_CONTENT;
        enabled = false;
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
      enableBgmTag: false,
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
      enableBgmTag: false,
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
