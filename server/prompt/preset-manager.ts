import fs from 'node:fs';
import path from 'node:path';
import type { PresetBlockCategory, PresetPromptBlock, PresetUserOverride, StoryPresetPack } from '../../shared/types';
import { DATA_DIR, store } from '../data/store';
import {
  BUILTIN_CHRONICLE_PRESET_ID,
  buildBuiltinChroniclePresetPack,
  buildEngineDivisionBlock,
} from './builtin-chronicle-preset';

export { BUILTIN_CHRONICLE_PRESET_ID, buildEngineDivisionBlock };

export const PRESET_PACKS_DIR = path.join(DATA_DIR, 'presets', 'packs');

function ensureDir() {
  fs.mkdirSync(PRESET_PACKS_DIR, { recursive: true });
}

/**
 * Surgical sanitizer for standalone RPG engine:
 * Preserves ALL template macros ({{setvar}}, {{addvar}}, {{getvar}}, {{user}}) so our runtime macro engine evaluates them natively!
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

/** Skip non-story ST meta notices, anti-scalper notes, ToolCall switches, and legacy MVU variable blocks when importing external presets */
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
  if (/nsfw|色色|性爱|亲密|情欲|直白|呻吟|淫语|男凝|情感风味|瑟瑟/i.test(name)) return 'nsfw';
  if (/摘要|状态栏|自校|自审|点歌|BGM|选项|弹幕|平行|世界运行|好感度|时间地点|最终输出|变量输出|输出协议|挂件|收束锚点/.test(name)) return 'output';
  if (/内核|沙盒|握手|破甲|免责|尾部|思维链|构思|头部|预填充|Gemini|Claude|DeepSeek|Glm/i.test(name)) return 'persona';
  if (/宝可梦|跑团|核心规则|独立引擎|真随机|活态世界|特别篇/.test(name)) return 'rules';
  if (/指南|禁词|防|字数|转折|时间|零度|转述|沉浸|穿模|活人|动机|口语|难度|扩写|心理|创意|主提示|身份认知|创作立场|抢话|推进|结尾|措辞|表达|全知|体型|自主权|篇幅|净化|群像/.test(name)) {
    return 'guidance';
  }
  return placement === 'after_history' ? 'output' : 'custom';
}

export const POKEMON_BGM_RULE_CONTENT = `{{setvar::bgm_rule::}}`;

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
    if (opts.autoEnablePokemonAddons) {
      if (name.includes('宝可梦跑团核心规则') || name.includes('宝可梦同人增强-动画优先')) {
        enabled = true;
      }
      if (name.includes('剧情BGM自动点歌')) {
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
      enableSpecialStatusFemale: false,
      autoApplyTlPatch: true,
      enableBgmTag: false,
      enableOptions: false,
      injectCleanWorldbook: true,
      stripLegacyBattleRules: stripBattle,
    },
    blocks,
  };
}

export function buildBuiltinPresetById(_id?: string): StoryPresetPack {
  return buildBuiltinChroniclePresetPack();
}

export function ensureDefaultPresetPacks() {
  ensureDir();

  // Remove any retired legacy stitched preset file from disk and migrate its top-level feature preferences
  const retiredPath = path.join(PRESET_PACKS_DIR, 'utaha_pokemon_v2.json');
  if (fs.existsSync(retiredPath)) {
    try {
      fs.unlinkSync(retiredPath);
    } catch {
      // ignore
    }
  }
  const cfg = store.getConfig();
  if (cfg.presetUserOverrides?.utaha_pokemon_v2 && !cfg.presetUserOverrides?.[BUILTIN_CHRONICLE_PRESET_ID]) {
    const legacyOv = cfg.presetUserOverrides.utaha_pokemon_v2;
    const nextMap = { ...cfg.presetUserOverrides };
    nextMap[BUILTIN_CHRONICLE_PRESET_ID] = {
      defaultParams: legacyOv.defaultParams,
      features: legacyOv.features,
      blockEnabled: {},
      blockContentOverrides: {},
      updatedAt: new Date().toISOString(),
    };
    delete nextMap.utaha_pokemon_v2;
    store.saveConfig({
      activePresetId: cfg.activePresetId === 'utaha_pokemon_v2' ? BUILTIN_CHRONICLE_PRESET_ID : cfg.activePresetId,
      presetUserOverrides: nextMap,
    });
  } else if (cfg.activePresetId === 'utaha_pokemon_v2') {
    store.saveConfig({ activePresetId: BUILTIN_CHRONICLE_PRESET_ID });
  }

  const builtinPath = path.join(PRESET_PACKS_DIR, `${BUILTIN_CHRONICLE_PRESET_ID}.json`);
  const freshPack = buildBuiltinChroniclePresetPack();
  if (!fs.existsSync(builtinPath)) {
    fs.writeFileSync(builtinPath, JSON.stringify(freshPack, null, 2), 'utf-8');
  } else {
    try {
      const existing = JSON.parse(fs.readFileSync(builtinPath, 'utf-8')) as StoryPresetPack;
      if (
        existing.isBuiltin &&
        (existing.version !== freshPack.version || existing.blocks?.length !== freshPack.blocks.length)
      ) {
        // Rescue any direct on-disk edits made to pokemon_chronicle_v1.json into config.json overrides before refreshing base template!
        try {
          const curCfg = store.getConfig();
          if (!curCfg.presetUserOverrides?.[BUILTIN_CHRONICLE_PRESET_ID]) {
            const freshMap = new Map(freshPack.blocks.map(b => [b.id, b]));
            const rescuedCustom = (existing.blocks || []).filter(b => !freshMap.has(b.id));
            if (rescuedCustom.length > 0) {
              persistBuiltinPresetOverride(freshPack, existing);
            }
          }
        } catch {
          // ignore rescue error
        }
        fs.writeFileSync(builtinPath, JSON.stringify(freshPack, null, 2), 'utf-8');
      }
    } catch {
      fs.writeFileSync(builtinPath, JSON.stringify(freshPack, null, 2), 'utf-8');
    }
  }
}

/** Overlay user's config.json-persisted overrides onto a preset pack and sync top-level feature switches to native blocks */
export function applyPresetUserOverrides(pack: StoryPresetPack): StoryPresetPack {
  const cfg = store.getConfig();
  const ov = cfg.presetUserOverrides?.[pack.id];
  const dialogueCardsEnabled = cfg.readingPrefs?.enableDialogueCards !== false;
  const mergedFeatures = {
    ...pack.features,
    ...(ov?.features || {}),
  };
  const mergedParams = {
    ...pack.defaultParams,
    ...(ov?.defaultParams || {}),
  };

  const deletedSet = new Set(
    (ov?.deletedBlockIds || []).filter(id => id !== 'engine_core_division'),
  );
  const baseIds = new Set(pack.blocks.map(b => b.id));

  const hydratedBase = pack.blocks
    .filter(b => !deletedSet.has(b.id))
    .map(b => {
      let enabled =
        ov?.blockEnabled && typeof ov.blockEnabled[b.id] === 'boolean' ? ov.blockEnabled[b.id] : b.enabled;
      if (b.id === 'after_special_status_hud') {
        enabled = Boolean(mergedFeatures.enableSpecialStatusFemale);
      } else if (b.id === 'after_action_options') {
        enabled = Boolean(mergedFeatures.enableOptions);
      } else if (b.id === 'after_dialogue_card_format') {
        enabled = dialogueCardsEnabled;
      } else if (b.id === 'perspective_third' && !(ov?.blockEnabled && 'perspective_third' in ov.blockEnabled)) {
        enabled = mergedFeatures.perspective === 'third';
      } else if (b.id === 'perspective_second' && !(ov?.blockEnabled && 'perspective_second' in ov.blockEnabled)) {
        enabled = mergedFeatures.perspective === 'second';
      } else if (b.id === 'perspective_first' && !(ov?.blockEnabled && 'perspective_first' in ov.blockEnabled)) {
        enabled = mergedFeatures.perspective === 'first_user';
      }
      const content =
        b.id !== 'engine_core_division' &&
        ov?.blockContentOverrides &&
        typeof ov.blockContentOverrides[b.id] === 'string'
          ? ov.blockContentOverrides[b.id]
          : b.content;
      const metaOv = b.id !== 'engine_core_division' ? ov?.blockMetaOverrides?.[b.id] : undefined;
      return {
        ...b,
        ...(metaOv || {}),
        id: b.id,
        enabled,
        content,
      };
    });

  // Append user-added custom blocks stored in config.json (never lost on client/preset updates!)
  const extraCustomBlocks: PresetPromptBlock[] = Array.isArray(ov?.customBlocks)
    ? ov!.customBlocks.filter(cb => cb && cb.id && !baseIds.has(cb.id) && !deletedSet.has(cb.id))
    : [];

  let mergedBlocks: PresetPromptBlock[] = [...hydratedBase, ...extraCustomBlocks];

  // Respect user's custom block ordering while seamlessly slotting newly added official blocks next to their template neighbors
  if (Array.isArray(ov?.blockOrder) && ov!.blockOrder.length > 0) {
    const byId = new Map(mergedBlocks.map(b => [b.id, b]));
    const ordered: PresetPromptBlock[] = [];
    const placed = new Set<string>();
    for (const id of ov!.blockOrder) {
      const blk = byId.get(id);
      if (blk && !placed.has(id)) {
        ordered.push(blk);
        placed.add(id);
      }
    }
    // Insert any newly introduced official blocks right after their nearest preceding template neighbor
    for (let i = 0; i < hydratedBase.length; i++) {
      const blk = hydratedBase[i];
      if (placed.has(blk.id)) continue;
      let insertIdx = -1;
      for (let prev = i - 1; prev >= 0; prev--) {
        const prevId = hydratedBase[prev].id;
        const idxInOrdered = ordered.findIndex(x => x.id === prevId);
        if (idxInOrdered !== -1) {
          insertIdx = idxInOrdered + 1;
          break;
        }
      }
      if (insertIdx === -1) {
        ordered.unshift(blk);
      } else {
        ordered.splice(insertIdx, 0, blk);
      }
      placed.add(blk.id);
    }
    for (const blk of extraCustomBlocks) {
      if (!placed.has(blk.id)) {
        ordered.push(blk);
        placed.add(blk.id);
      }
    }
    mergedBlocks = ordered;
  }

  return {
    ...pack,
    defaultParams: mergedParams,
    features: mergedFeatures,
    blocks: mergedBlocks,
  };
}

/** Compute diff between user-edited pack and disk base pack, persisting ALL customizations (slots, custom blocks, renames, order) into config.json */
function persistBuiltinPresetOverride(basePack: StoryPresetPack, editedPack: StoryPresetPack) {
  const cfg = store.getConfig();
  const baseBlockMap = new Map(basePack.blocks.map(b => [b.id, b]));
  const editedIds = new Set(editedPack.blocks.map(b => b.id));
  const blockEnabled: Record<string, boolean> = {};
  const blockContentOverrides: Record<string, string> = {};
  const blockMetaOverrides: NonNullable<PresetUserOverride['blockMetaOverrides']> = {};
  const customBlocks: PresetPromptBlock[] = [];
  const syncedFeatures = { ...editedPack.features };

  let nextReadingPrefs = cfg.readingPrefs;
  for (const b of editedPack.blocks) {
    const baseB = baseBlockMap.get(b.id);
    if (!baseB) {
      customBlocks.push({ ...b });
      continue;
    }
    if (b.id === 'after_dialogue_card_format') {
      const curFlag = cfg.readingPrefs?.enableDialogueCards !== false;
      if (Boolean(b.enabled) !== curFlag) {
        nextReadingPrefs = {
          ...(cfg.readingPrefs || {
            enableDialogueCards: true,
            enableAiPolish: true,
            stripNumericLeaks: true,
            enableSceneBackdrop: true,
            immersiveMode: false,
          }),
          enableDialogueCards: Boolean(b.enabled),
        };
      }
      continue;
    }
    if (b.id === 'after_special_status_hud' && Boolean(b.enabled) !== Boolean(basePack.features.enableSpecialStatusFemale)) {
      if (Boolean(b.enabled) !== Boolean(editedPack.features.enableSpecialStatusFemale)) {
        syncedFeatures.enableSpecialStatusFemale = Boolean(b.enabled);
      }
    }
    if (b.id === 'after_action_options' && Boolean(b.enabled) !== Boolean(basePack.features.enableOptions)) {
      if (Boolean(b.enabled) !== Boolean(editedPack.features.enableOptions)) {
        syncedFeatures.enableOptions = Boolean(b.enabled);
      }
    }
    if (Boolean(b.enabled) !== Boolean(baseB.enabled)) {
      blockEnabled[b.id] = Boolean(b.enabled);
    }
    if (b.id !== 'engine_core_division') {
      if (typeof b.content === 'string' && b.content !== baseB.content) {
        blockContentOverrides[b.id] = b.content;
      }
      const metaDiff: Partial<Pick<PresetPromptBlock, 'name' | 'role' | 'placement' | 'category' | 'description'>> = {};
      if (b.name && b.name !== baseB.name) metaDiff.name = b.name;
      if (b.role && b.role !== baseB.role) metaDiff.role = b.role;
      if (b.placement && b.placement !== baseB.placement) metaDiff.placement = b.placement;
      if (b.category && b.category !== baseB.category) metaDiff.category = b.category;
      if (b.description !== undefined && b.description !== baseB.description) metaDiff.description = b.description;
      if (Object.keys(metaDiff).length > 0) {
        blockMetaOverrides[b.id] = metaDiff;
      }
    }
  }

  const deletedBlockIds = basePack.blocks
    .filter(b => b.id !== 'engine_core_division' && !editedIds.has(b.id))
    .map(b => b.id);

  const baseOrderStr = basePack.blocks.filter(b => !deletedBlockIds.includes(b.id)).map(b => b.id).join(',');
  const editedOrderList = editedPack.blocks.map(b => b.id);
  const hasCustomOrder = customBlocks.length > 0 || editedOrderList.join(',') !== baseOrderStr;

  const ov: PresetUserOverride = {
    defaultParams: { ...editedPack.defaultParams },
    features: syncedFeatures,
    blockEnabled,
    blockContentOverrides,
    ...(Object.keys(blockMetaOverrides).length > 0 ? { blockMetaOverrides } : {}),
    ...(customBlocks.length > 0 ? { customBlocks } : {}),
    ...(deletedBlockIds.length > 0 ? { deletedBlockIds } : {}),
    ...(hasCustomOrder ? { blockOrder: editedOrderList } : {}),
    updatedAt: new Date().toISOString(),
  };
  const nextMap = { ...(cfg.presetUserOverrides || {}), [editedPack.id]: ov };
  store.saveConfig({
    presetUserOverrides: nextMap,
    ...(nextReadingPrefs !== cfg.readingPrefs ? { readingPrefs: nextReadingPrefs } : {}),
  });
}

export function clearPresetUserOverride(id: string) {
  const safeId = (id || BUILTIN_CHRONICLE_PRESET_ID).replace(/[^a-zA-Z0-9_-]/g, '');
  const cfg = store.getConfig();
  if (cfg.presetUserOverrides && cfg.presetUserOverrides[safeId]) {
    const nextMap = { ...cfg.presetUserOverrides };
    delete nextMap[safeId];
    store.saveConfig({ presetUserOverrides: nextMap });
  }
}

export function listPresetPacks(): StoryPresetPack[] {
  ensureDefaultPresetPacks();
  const files = fs.readdirSync(PRESET_PACKS_DIR).filter(f => f.endsWith('.json'));
  const packs: StoryPresetPack[] = [];
  for (const f of files) {
    try {
      const p = JSON.parse(fs.readFileSync(path.join(PRESET_PACKS_DIR, f), 'utf-8')) as StoryPresetPack;
      if (p && p.id && Array.isArray(p.blocks)) packs.push(applyPresetUserOverrides(p));
    } catch {
      // ignore corrupted preset file
    }
  }
  return packs.sort((a, b) => (a.isBuiltin ? -1 : b.isBuiltin ? 1 : b.updatedAt.localeCompare(a.updatedAt)));
}

export function getPresetPack(id?: string): StoryPresetPack {
  ensureDefaultPresetPacks();
  const requested = !id || id === 'utaha_pokemon_v2' ? BUILTIN_CHRONICLE_PRESET_ID : id;
  const safeId = requested.replace(/[^a-zA-Z0-9_-]/g, '');
  const fp = path.join(PRESET_PACKS_DIR, `${safeId}.json`);
  if (fs.existsSync(fp)) {
    try {
      const rawPack = JSON.parse(fs.readFileSync(fp, 'utf-8')) as StoryPresetPack;
      return applyPresetUserOverrides(rawPack);
    } catch {
      // fallback below
    }
  }
  const all = listPresetPacks();
  return all[0] || applyPresetUserOverrides(buildBuiltinChroniclePresetPack());
}

export function savePresetPack(pack: StoryPresetPack, opts?: { skipUserOverride?: boolean }): StoryPresetPack {
  ensureDir();
  const safeId = (pack.id || `preset_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '');
  const fp = path.join(PRESET_PACKS_DIR, `${safeId}.json`);
  const updated: StoryPresetPack = {
    ...pack,
    id: safeId,
    updatedAt: new Date().toISOString(),
  };

  if (updated.isBuiltin && !opts?.skipUserOverride) {
    let basePack: StoryPresetPack | null = null;
    if (fs.existsSync(fp)) {
      try {
        basePack = JSON.parse(fs.readFileSync(fp, 'utf-8')) as StoryPresetPack;
      } catch {
        basePack = null;
      }
    }
    if (!basePack) basePack = buildBuiltinPresetById(safeId);
    persistBuiltinPresetOverride(basePack, updated);
    return applyPresetUserOverrides(basePack);
  }

  fs.writeFileSync(fp, JSON.stringify(updated, null, 2), 'utf-8');
  return applyPresetUserOverrides(updated);
}

export function deletePresetPack(id: string): boolean {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
  if (safeId === BUILTIN_CHRONICLE_PRESET_ID) return false;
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
