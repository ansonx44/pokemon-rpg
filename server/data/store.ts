import fs from 'node:fs';
import path from 'node:path';
import type {
  AiProfilesMap,
  AiProviderConfig,
  AiProviderType,
  AppLanguage,
  BattleAiMode,
  CustomRuleEntry,
  CustomUiConfig,
  CustomUiSavedSlot,
  GameSave,
  HudLayoutPrefs,
  JudgeAiConfig,
  MemoryRecallMode,
  NarrativeStyleConfig,
  PokedexAbility,
  PokedexItem,
  PokedexMove,
  PokedexSpecies,
  PokemonSpriteStyle,
  PresetUserOverride,
  SpriteFramingOverride,
  StoryIllustrationConfig,
  StoryReadingPrefs,
  SummaryAiConfig,
  TmRuleMode,
  UiTheme,
  UiThemeMode,
  UserPersonaProfile,
} from '../../shared/types';
import {
  normalizeSpriteScale,
  normalizeStoryFontSize,
  normalizeUiAppearance,
} from '../../shared/ui-themes';
import { diyRegistry } from './diy-registry';
import {
  BUILTIN_NAI_STYLE_PRESETS,
  BUILTIN_SCENE_DIRECTOR_PRESETS,
  DEFAULT_AI_CONFIG,
  DEFAULT_AI_PROFILES,
  DEFAULT_ILLUSTRATION_CONFIG,
  DEFAULT_JUDGE_AI_CONFIG,
  DEFAULT_NARRATIVE_STYLE,
  DEFAULT_SCENE_TAIL_MESSAGES_CONFIG,
  DEFAULT_SCENE_TOOL_CHANNEL_CONFIG,
  DEFAULT_SUMMARY_AI_CONFIG,
  isAiProviderConfigured,
  normalizeBattleDifficultyMode,
} from '../../shared/constants';

export const ROOT_DIR = process.env.POKEMON_RPG_ROOT
  ? path.resolve(process.env.POKEMON_RPG_ROOT)
  : path.resolve(process.cwd());
export const DATA_DIR = process.env.POKEMON_RPG_DATA_DIR
  ? path.resolve(process.env.POKEMON_RPG_DATA_DIR)
  : path.join(ROOT_DIR, 'data');
export const SAVES_DIR = path.join(DATA_DIR, 'saves');
export const ILLUSTRATIONS_DIR = path.join(DATA_DIR, 'illustrations');
export const CONFIG_PATH = path.join(DATA_DIR, 'config.json');
export const USER_PERSONAS_PATH = path.join(DATA_DIR, 'user_personas.json');
export const WORLDBOOK_OVERRIDES_PATH = path.join(DATA_DIR, 'worldbook_overrides.json');
export const CUSTOM_RULES_LIB_PATH = path.join(DATA_DIR, 'custom_rules.json');
export const CUSTOM_AVATARS_PATH = path.join(DATA_DIR, 'custom_avatars.json');

export interface WorldbookUserOverride {
  enabled?: boolean;
  comment?: string;
  keys?: string[];
  content?: string;
  constant?: boolean;
}

export interface WorldbookOverridesState {
  overrides: Record<string, WorldbookUserOverride>;
  customEntries: WorldbookEntry[];
}

fs.mkdirSync(SAVES_DIR, { recursive: true });
fs.mkdirSync(ILLUSTRATIONS_DIR, { recursive: true });

export interface WorldRegion {
  id: string;
  name: string;
  title: string;
  keys: string[];
  summary: string;
  content: string;
}

export interface WorldLocation {
  id: string;
  name: string;
  title: string;
  region: string;
  keys: string[];
  content: string;
}

export interface WorldCharacter {
  id: string;
  name: string;
  subtitle: string;
  title: string;
  region: string;
  tier: string;
  keys: string[];
  content: string;
}

export interface WorldFaction {
  id: string;
  name: string;
  title: string;
  region: string;
  keys: string[];
  content: string;
}

export interface WorldbookEntry {
  id: string;
  comment: string;
  keys: string[];
  enabled: boolean;
  constant: boolean;
  order: number;
  hasEjs: boolean;
  content: string;
}

export interface AppConfig {
  theme: UiTheme;
  themeMode: UiThemeMode;
  spriteStyle: PokemonSpriteStyle;
  spriteScale: number;
  spriteFramingOverrides?: Record<string, SpriteFramingOverride>;
  npcAvatarFramingOverrides?: Record<string, SpriteFramingOverride>;
  hudLayoutPrefs?: HudLayoutPrefs;
  tmRuleMode?: TmRuleMode;
  presetUserOverrides?: Record<string, PresetUserOverride>;
  storyFontSize: number;
  bgmPlayerEnabled: boolean;
  language: AppLanguage;
  customUi?: CustomUiConfig;
  customUiSlots?: CustomUiSavedSlot[];
  cheatMode: boolean;
  battleAiMode: BattleAiMode;
  battleAiEngineId: string;
  activeProvider: AiProviderType;
  ai: AiProviderConfig;
  aiProfiles: AiProfilesMap;
  judgeAi: JudgeAiConfig;
  summaryAi: SummaryAiConfig;
  memoryRecallMode: MemoryRecallMode;
  contextTokenBudget: number;
  readingPrefs: StoryReadingPrefs;
  illustration: StoryIllustrationConfig;
  defaultUserPersona: string;
  activePresetId: string;
  narrativeStyle: NarrativeStyleConfig;
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch (err) {
    console.error(`[store] Failed to read ${filePath}:`, err);
    return fallback;
  }
}

class DataStore {
  speciesList: PokedexSpecies[] = [];
  speciesById = new Map<string, PokedexSpecies>();
  speciesByCn = new Map<string, PokedexSpecies>();
  speciesByNum = new Map<number, PokedexSpecies>();
  speciesFormsByNum = new Map<number, PokedexSpecies[]>();
  movesById: Record<string, PokedexMove> = {};
  abilitiesById: Record<string, PokedexAbility> = {};
  itemsById: Record<string, PokedexItem> = {};
  regionalDex: Record<string, { id: string; ndex: string; name: string }[]> = {};
  evoChainByNum = new Map<
    number,
    { from: number; to: number; cond: string; fromImg?: string; toImg?: string; fromEn?: string; toEn?: string }[]
  >();
  formCryMap: Record<string, number> = {};
  itemCategories: Record<string, string> = {};
  itemCnToSlug: Record<string, string> = {};
  mapLocations: { maps: any[]; regions: Record<string, string> } = { maps: [], regions: {} };

  regions: WorldRegion[] = [];
  specialLocations: WorldLocation[] = [];
  characters: WorldCharacter[] = [];
  factions: WorldFaction[] = [];
  worldbookEntries: WorldbookEntry[] = [];
  cardDescription = '';

  loaded = false;

  load() {
    if (this.loaded) return;
    const pokeDir = path.join(DATA_DIR, 'pokedex');
    const worldDir = path.join(DATA_DIR, 'world');

    this.speciesList = readJson<PokedexSpecies[]>(path.join(pokeDir, 'species.json'), []);
    for (const sp of this.speciesList) {
      this.speciesById.set(sp.id, sp);
      if (!this.speciesByCn.has(sp.nameCn)) this.speciesByCn.set(sp.nameCn, sp);
      if (!sp.forme && !this.speciesByNum.has(sp.num)) this.speciesByNum.set(sp.num, sp);
      const arr = this.speciesFormsByNum.get(sp.num);
      if (arr) arr.push(sp);
      else this.speciesFormsByNum.set(sp.num, [sp]);
    }

    this.movesById = readJson<Record<string, PokedexMove>>(path.join(pokeDir, 'moves.json'), {});
    this.abilitiesById = readJson<Record<string, PokedexAbility>>(path.join(pokeDir, 'abilities.json'), {});
    this.itemsById = readJson<Record<string, PokedexItem>>(path.join(pokeDir, 'items.json'), {});
    this.regionalDex = readJson<Record<string, { id: string; ndex: string; name: string }[]>>(
      path.join(pokeDir, 'regional-dex.json'),
      {},
    );
    const evoFile = readJson<{
      data?: {
        id: number;
        chain: { from: number; to: number; cond: string; fromImg?: string; toImg?: string; fromEn?: string; toEn?: string }[];
      }[];
    }>(path.join(pokeDir, 'evolution.json'), {});
    for (const item of evoFile.data || []) {
      const nums = new Set<number>();
      for (const step of item.chain || []) {
        if (step.from) nums.add(Number(step.from));
        if (step.to) nums.add(Number(step.to));
      }
      for (const n of nums) {
        if (!this.evoChainByNum.has(n)) this.evoChainByNum.set(n, item.chain);
      }
    }
    this.formCryMap = readJson<Record<string, number>>(path.join(pokeDir, 'form-cry-map.json'), {});
    const itemCatRaw = readJson<any>(path.join(pokeDir, 'item-categories.json'), {});
    this.itemCategories = (itemCatRaw && typeof itemCatRaw.data === 'object' ? itemCatRaw.data : itemCatRaw) || {};
    this.itemCnToSlug = {};
    for (const it of Object.values(this.itemsById)) {
      if (it.nameCn) this.itemCnToSlug[it.nameCn] = it.id;
    }
    this.mapLocations = readJson<{ maps: any[]; regions: Record<string, string> }>(
      path.join(worldDir, 'map-locations.json'),
      { maps: [], regions: {} },
    );

    const regData = readJson<{ regions: WorldRegion[]; specialLocations: WorldLocation[] }>(
      path.join(worldDir, 'regions.json'),
      { regions: [], specialLocations: [] },
    );
    this.regions = regData.regions;
    this.specialLocations = regData.specialLocations;
    this.characters = readJson<WorldCharacter[]>(path.join(worldDir, 'characters.json'), []);
    this.factions = readJson<WorldFaction[]>(path.join(worldDir, 'factions.json'), []);

    const wb = readJson<{ description: string; entries: WorldbookEntry[] }>(
      path.join(worldDir, 'clean_worldbook.json'),
      { description: '', entries: [] },
    );
    this.cardDescription = wb.description;
    this.worldbookEntries = wb.entries;

    this.loaded = true;
    console.log(
      `[DataStore] Loaded ${this.speciesList.length} species, ${Object.keys(this.movesById).length} moves, ${this.regions.length} regions, ${this.characters.length} characters, ${this.worldbookEntries.length} worldbook entries.`,
    );
  }

  findSpecies(query: string): PokedexSpecies | undefined {
    const q = query.trim();
    if (!q) return undefined;
    const id = q.toLowerCase().replace(/[^a-z0-9]/g, '');

    // Direct & exact matches first
    const direct =
      this.speciesById.get(id) ||
      this.speciesByCn.get(q) ||
      diyRegistry.findSpeciesAsPokedex(q);
    if (direct) return direct;

    // Normalize half-width parentheses & common Chinese regional/form aliases
    const qNorm = q
      .replace(/\(/g, '（')
      .replace(/\)/g, '）')
      .replace(/(?:地区|地區)?的?(?:样子|樣子|形态|形態)/g, '')
      .trim();
    if (qNorm !== q) {
      const byNorm = this.speciesByCn.get(qNorm);
      if (byNorm) return byNorm;
    }

    // Special canonical Hisui / special form shorthands
    const SPECIAL_CN_FORM_ALIASES: Record<string, string> = {
      洗翠野蛮鲈鱼: 'basculinwhitestriped',
      白条纹野蛮鲈鱼: 'basculinwhitestriped',
      '野蛮鲈鱼（洗翠）': 'basculinwhitestriped',
      雌性幽尾玄鱼: 'basculegionf',
      幽尾玄鱼雌性: 'basculegionf',
      '幽尾玄鱼♀': 'basculegionf',
      雄性幽尾玄鱼: 'basculegion',
      幽尾玄鱼雄性: 'basculegion',
      '幽尾玄鱼♂': 'basculegion',
      赫月月月熊: 'ursalunabloodmoon',
      '月月熊（赫月形态）': 'ursalunabloodmoon',
      起源帝牙卢卡: 'dialgaorigin',
      '帝牙卢卡（起源形态）': 'dialgaorigin',
      起源帕路奇亚: 'palkiaorigin',
      '帕路奇亚（起源形态）': 'palkiaorigin',
      起源骑拉帝纳: 'giratinaorigin',
      灵兽眷恋云: 'enamorustherian',
      '眷恋云（灵兽形态）': 'enamorustherian',
      化身眷恋云: 'enamorus',
      '眷恋云（化身）': 'enamorus',
      '眷恋云（化身形态）': 'enamorus',
    };
    const aliasHitId = SPECIAL_CN_FORM_ALIASES[q] || SPECIAL_CN_FORM_ALIASES[qNorm];
    if (aliasHitId && this.speciesById.get(aliasHitId)) {
      return this.speciesById.get(aliasHitId);
    }

    // Prefix regional/form pattern: e.g. "洗翠卡蒂狗" / "洗翠的索罗亚" / "阿罗拉六尾" / "伽勒尔小火马" / "帕底亚乌波" / "赫月月月熊"
    const FORM_PREFIX_MAP: { prefixRe: RegExp; cnForm: string; idSuffix: string }[] = [
      { prefixRe: /^洗翠(?:的|地区|形態|形态)?(.+)$/, cnForm: '洗翠', idSuffix: 'hisui' },
      { prefixRe: /^阿罗拉(?:的|地区|形態|形态)?(.+)$/, cnForm: '阿罗拉', idSuffix: 'alola' },
      { prefixRe: /^伽勒尔(?:的|地区|形態|形态)?(.+)$/, cnForm: '伽勒尔', idSuffix: 'galar' },
      { prefixRe: /^帕底亚(?:的|地区|形態|形态)?(.+)$/, cnForm: '帕底亚', idSuffix: 'paldea' },
      { prefixRe: /^赫月(?:的|形態|形态)?(.+)$/, cnForm: '赫月', idSuffix: 'bloodmoon' },
      { prefixRe: /^白条纹(?:的)?(.+)$/, cnForm: '白条纹', idSuffix: 'whitestriped' },
      { prefixRe: /^起源(?:的|形態|形态)?(.+)$/, cnForm: '起源', idSuffix: 'origin' },
      { prefixRe: /^灵兽(?:的|形態|形态)?(.+)$/, cnForm: '灵兽', idSuffix: 'therian' },
    ];
    for (const rule of FORM_PREFIX_MAP) {
      const m = qNorm.match(rule.prefixRe);
      if (m && m[1]) {
        const baseName = m[1].replace(/^[・·\s-]+/, '').trim();
        const exactFormCn = this.speciesByCn.get(`${baseName}（${rule.cnForm}）`);
        if (exactFormCn) return exactFormCn;
        const baseSp = this.speciesByCn.get(baseName);
        if (baseSp) {
          const forms = this.speciesFormsByNum.get(baseSp.num) || [];
          const formMatch = forms.find(
            f => f.id.endsWith(rule.idSuffix) || f.id.includes(rule.idSuffix) || f.nameCn.includes(rule.cnForm),
          );
          if (formMatch) return formMatch;
        }
      }
    }

    // Parenthesized form query normalization: e.g. "卡蒂狗（洗翠形态）" -> "卡蒂狗（洗翠）"
    const parenMatch = qNorm.match(/^(.+?)（(.+?)）$/);
    if (parenMatch) {
      const baseName = parenMatch[1].trim();
      const formTag = parenMatch[2].trim();
      const exactShort = this.speciesByCn.get(`${baseName}（${formTag}）`);
      if (exactShort) return exactShort;
      const baseSp = this.speciesByCn.get(baseName);
      if (baseSp) {
        const forms = this.speciesFormsByNum.get(baseSp.num) || [];
        const hit = forms.find(f => f.nameCn.includes(formTag));
        if (hit) return hit;
      }
    }

    return (
      this.speciesList.find(s => s.name.toLowerCase() === q.toLowerCase() || s.nameCn === q || s.nameCn === qNorm) ||
      this.speciesList.find(s => s.nameCn.includes(qNorm) || (id.length >= 3 && s.id.includes(id)))
    );
  }

  getMoveCn(moveId: string): string {
    const id = moveId.toLowerCase().replace(/[^a-z0-9]/g, '');
    return this.movesById[id]?.nameCn || diyRegistry.getMoveEntry(moveId)?.nameCn || moveId;
  }

  getAbilityCn(abilityId: string): string {
    const id = abilityId.toLowerCase().replace(/[^a-z0-9]/g, '');
    return this.abilitiesById[id]?.nameCn || diyRegistry.getAbilityEntry(abilityId)?.nameCn || abilityId;
  }

  findAbility(query: string): { id: string; nameCn: string } | null {
    const raw = String(query || '').trim();
    if (!raw) return null;
    const norm = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (norm && this.abilitiesById[norm]) {
      return { id: norm, nameCn: this.abilitiesById[norm].nameCn };
    }
    const diyExact = diyRegistry.getAbilityEntry(raw);
    if (diyExact) {
      return { id: diyExact.id || norm || raw, nameCn: diyExact.nameCn };
    }
    const rawLower = raw.toLowerCase();
    for (const [id, ab] of Object.entries(this.abilitiesById)) {
      if (ab.nameCn === raw || ab.name?.toLowerCase() === rawLower) {
        return { id, nameCn: ab.nameCn };
      }
    }
    const fuzzyCn = Object.entries(this.abilitiesById).find(([, ab]) => ab.nameCn.includes(raw) || (raw.length >= 2 && raw.includes(ab.nameCn)));
    if (fuzzyCn) {
      return { id: fuzzyCn[0], nameCn: fuzzyCn[1].nameCn };
    }
    return null;
  }

  getItemCn(itemId: string): string {
    const id = itemId.toLowerCase().replace(/[^a-z0-9]/g, '');
    return this.itemsById[id]?.nameCn || diyRegistry.getItemEntry(itemId)?.nameCn || itemId;
  }

  getConfig(): AppConfig {
    const raw = readJson<Partial<AppConfig>>(CONFIG_PATH, {});
    const legacyAi: Partial<AiProviderConfig> = raw.ai || {};
    const activeProvider: AiProviderType =
      raw.activeProvider || legacyAi.provider || 'openai';

    // Deep-merge per-provider profiles & seamlessly migrate any previously saved Vertex/OpenAI keys
    const profiles: AiProfilesMap = {
      openai: { ...DEFAULT_AI_PROFILES.openai, ...(raw.aiProfiles?.openai || {}) },
      google: { ...DEFAULT_AI_PROFILES.google, ...(raw.aiProfiles?.google || {}) },
      vertex: { ...DEFAULT_AI_PROFILES.vertex, ...(raw.aiProfiles?.vertex || {}) },
      claude: { ...DEFAULT_AI_PROFILES.claude, ...(raw.aiProfiles?.claude || {}) },
    };

    if (!raw.aiProfiles && legacyAi.provider) {
      profiles[legacyAi.provider] = {
        ...profiles[legacyAi.provider],
        ...legacyAi,
        provider: legacyAi.provider,
      };
      // Also preserve Vertex Service Account JSON if it was stored on legacyAi while provider was switched
      if (legacyAi.vertexServiceAccountJson && !profiles.vertex.vertexServiceAccountJson) {
        profiles.vertex.vertexServiceAccountJson = legacyAi.vertexServiceAccountJson;
        profiles.vertex.vertexAuthMode = legacyAi.vertexAuthMode || 'serviceAccountJson';
        profiles.vertex.vertexProjectId = legacyAi.vertexProjectId || '';
        profiles.vertex.vertexLocation = legacyAi.vertexLocation || 'global';
      }
    }

    const activeAi = { ...profiles[activeProvider], provider: activeProvider };
    const rawJudge: Partial<JudgeAiConfig> = raw.judgeAi || {};
    const resolvedJudgeMode: JudgeAiConfig['mode'] =
      rawJudge.mode === 'disabled' || rawJudge.mode === 'follow_main' || rawJudge.mode === 'separate'
        ? rawJudge.mode
        : rawJudge.useSeparateModel
          ? 'separate'
          : 'disabled';
    const rawSummary: Partial<SummaryAiConfig> = raw.summaryAi || {};
    const resolvedSummaryMode: SummaryAiConfig['mode'] =
      rawSummary.mode === 'disabled' ||
      rawSummary.mode === 'follow_main' ||
      rawSummary.mode === 'follow_judge' ||
      rawSummary.mode === 'separate'
        ? rawSummary.mode
        : DEFAULT_SUMMARY_AI_CONFIG.mode;
    const resolvedSummaryBatchTurns = Math.max(
      5,
      Math.min(60, Math.round(Number(rawSummary.batchTurns) || DEFAULT_SUMMARY_AI_CONFIG.batchTurns)),
    );
    const appearance = normalizeUiAppearance({
      theme: raw.theme,
      themeMode: raw.themeMode,
      spriteStyle: raw.spriteStyle,
    });
    const rawIll: Partial<StoryIllustrationConfig> = raw.illustration || {};
    const cleanIllustrationBrandingText = (s: string | undefined) =>
      String(s || '')
        .replace(/st-chatu8|chatu8/gi, '图图犬分镜工坊')
        .replace(/kunlun_toocall_nai/gi, '图图犬·全量词库版')
        .replace(/toocall_nai/gi, '图图犬·变量分镜版')
        .replace(/kunlun|昆仑/gi, 'smeargle')
        .replace(/阿撒托斯|azathoth/gi, '图图犬视觉内核')
        .replace(/🔒\s*\[本机自用\]\s*酒馆\s*/g, '🎨 ')
        .replace(/从本机酒馆[^，。]*导入/g, '本地自定义导入');

    const mergedStyles = (
      Array.isArray(rawIll.styles) && rawIll.styles.length > 0
        ? rawIll.styles
        : BUILTIN_NAI_STYLE_PRESETS.map(s => ({ ...s }))
    ).map(s => ({
      ...s,
      name: cleanIllustrationBrandingText(s.name),
      description: cleanIllustrationBrandingText(s.description),
    }));
    const builtinPresetMap = new Map(
      BUILTIN_SCENE_DIRECTOR_PRESETS.map(p => [
        p.id,
        { ...p, entries: p.entries.map(e => ({ ...e })) },
      ]),
    );
    const sanitizeScenePresetBranding = (
      p: (typeof BUILTIN_SCENE_DIRECTOR_PRESETS)[number],
    ): (typeof BUILTIN_SCENE_DIRECTOR_PRESETS)[number] => {
      const nextId =
        p.id === 'local_private_kunlun_toocall_nai'
          ? 'smeargle_full_library_custom'
          : p.id === 'local_private_toocall_nai'
            ? 'smeargle_var_custom'
            : cleanIllustrationBrandingText(p.id);
      return {
        ...p,
        id: nextId,
        name: cleanIllustrationBrandingText(p.name),
        description: cleanIllustrationBrandingText(p.description),
        entries: Array.isArray(p.entries)
          ? p.entries.map(e => ({
              ...e,
              id: cleanIllustrationBrandingText(e.id),
              name: cleanIllustrationBrandingText(e.name),
              content: cleanIllustrationBrandingText(e.content),
            }))
          : [],
      };
    };
    const mergedContextPresets = (() => {
      if (!Array.isArray(rawIll.contextPresets) || rawIll.contextPresets.length === 0) {
        return Array.from(builtinPresetMap.values());
      }
      const existing = rawIll.contextPresets.map(p => {
        if (p.id === 'chatu8_light_json') {
          return builtinPresetMap.get('scene_light_json') || p;
        }
        if (p.id === 'starlight_director_pro') {
          return builtinPresetMap.get('smeargle_v1') || p;
        }
        if (p.isBuiltin && builtinPresetMap.has(p.id)) {
          return builtinPresetMap.get(p.id)!;
        }
        return sanitizeScenePresetBranding(p);
      });
      const existingIds = new Set(existing.map(p => p.id));
      const missingBuiltins = Array.from(builtinPresetMap.values()).filter(p => !existingIds.has(p.id));
      return [...missingBuiltins, ...existing];
    })();
    const mergedToolCallConfig = {
      ...DEFAULT_SCENE_TOOL_CHANNEL_CONFIG,
      ...(rawIll.toolCallConfig || {}),
      fields:
        Array.isArray(rawIll.toolCallConfig?.fields) && rawIll.toolCallConfig.fields.length > 0
          ? rawIll.toolCallConfig.fields
          : DEFAULT_SCENE_TOOL_CHANNEL_CONFIG.fields.map(f => ({ ...f })),
    };
    const mergedTailMessagesConfig = {
      ...DEFAULT_SCENE_TAIL_MESSAGES_CONFIG,
      ...(rawIll.tailMessagesConfig || {}),
      messages: (
        Array.isArray(rawIll.tailMessagesConfig?.messages) && rawIll.tailMessagesConfig.messages.length > 0
          ? rawIll.tailMessagesConfig.messages
          : DEFAULT_SCENE_TAIL_MESSAGES_CONFIG.messages.map(m => ({ ...m }))
      ).map(m => ({
        ...m,
        content: cleanIllustrationBrandingText(m.content),
      })),
    };
    const normalizedContextId =
      rawIll.activeContextPresetId === 'chatu8_light_json'
        ? 'scene_light_json'
        : rawIll.activeContextPresetId === 'starlight_director_pro'
          ? 'smeargle_v1'
          : rawIll.activeContextPresetId === 'local_private_kunlun_toocall_nai'
            ? 'smeargle_full_library_custom'
            : rawIll.activeContextPresetId === 'local_private_toocall_nai'
              ? 'smeargle_var_custom'
              : rawIll.activeContextPresetId;
    const illustration: StoryIllustrationConfig = {
      ...DEFAULT_ILLUSTRATION_CONFIG,
      ...rawIll,
      mainLlmInstruction: rawIll.mainLlmInstruction
        ? cleanIllustrationBrandingText(rawIll.mainLlmInstruction)
        : DEFAULT_ILLUSTRATION_CONFIG.mainLlmInstruction,
      promptSystemInstruction: rawIll.promptSystemInstruction
        ? cleanIllustrationBrandingText(rawIll.promptSystemInstruction)
        : DEFAULT_ILLUSTRATION_CONFIG.promptSystemInstruction,
      toolCallConfig: mergedToolCallConfig,
      tailMessagesConfig: mergedTailMessagesConfig,
      styles: mergedStyles,
      activeStyleId:
        rawIll.activeStyleId && mergedStyles.some(s => s.id === rawIll.activeStyleId)
          ? rawIll.activeStyleId
          : mergedStyles[0]?.id || DEFAULT_ILLUSTRATION_CONFIG.activeStyleId,
      contextPresets: mergedContextPresets,
      activeContextPresetId:
        normalizedContextId && mergedContextPresets.some(p => p.id === normalizedContextId)
          ? normalizedContextId
          : mergedContextPresets[0]?.id || DEFAULT_ILLUSTRATION_CONFIG.activeContextPresetId,
    };
    return {
      theme: appearance.theme,
      themeMode: appearance.themeMode,
      spriteStyle: appearance.spriteStyle,
      spriteScale: normalizeSpriteScale(raw.spriteScale),
      spriteFramingOverrides:
        raw.spriteFramingOverrides && typeof raw.spriteFramingOverrides === 'object'
          ? raw.spriteFramingOverrides
          : {},
      npcAvatarFramingOverrides:
        raw.npcAvatarFramingOverrides && typeof raw.npcAvatarFramingOverrides === 'object'
          ? raw.npcAvatarFramingOverrides
          : {},
      hudLayoutPrefs:
        raw.hudLayoutPrefs && typeof raw.hudLayoutPrefs === 'object'
          ? raw.hudLayoutPrefs
          : {
              activeSideTab: 'party',
              sidePanelCollapsed: false,
              nearbyRadarCollapsed: false,
              relationsSortBy: 'affinity_desc',
            },
      tmRuleMode:
        raw.tmRuleMode === 'infinite' || raw.tmRuleMode === 'consumable' || raw.tmRuleMode === 'dual_track'
          ? raw.tmRuleMode
          : 'dual_track',
      presetUserOverrides:
        raw.presetUserOverrides && typeof raw.presetUserOverrides === 'object'
          ? raw.presetUserOverrides
          : {},
      storyFontSize: normalizeStoryFontSize(raw.storyFontSize),
      bgmPlayerEnabled: raw.bgmPlayerEnabled !== false,
      language: raw.language === 'zh-TW' ? 'zh-TW' : 'zh-CN',
      customUi: raw.customUi || undefined,
      customUiSlots: Array.isArray(raw.customUiSlots) ? raw.customUiSlots : [],
      cheatMode: Boolean(raw.cheatMode),
      battleAiMode: normalizeBattleDifficultyMode(raw.battleAiMode),
      battleAiEngineId: String(raw.battleAiEngineId || 'builtin_tactical_v2'),
      activeProvider,
      ai: activeAi,
      aiProfiles: profiles,
      judgeAi: {
        ...DEFAULT_JUDGE_AI_CONFIG,
        ...rawJudge,
        mode: resolvedJudgeMode,
        useSeparateModel: resolvedJudgeMode === 'separate',
      },
      summaryAi: {
        ...DEFAULT_SUMMARY_AI_CONFIG,
        ...rawSummary,
        mode: resolvedSummaryMode,
        batchTurns: resolvedSummaryBatchTurns,
      },
      memoryRecallMode: raw.memoryRecallMode === 'chronicle_only' ? 'chronicle_only' : 'hybrid_local',
      contextTokenBudget: Math.max(0, Math.min(200000, Math.round(Number(raw.contextTokenBudget) || 0))),
      readingPrefs: {
        enableAiPolish: raw.readingPrefs?.enableAiPolish !== false,
        stripNumericLeaks: Boolean(raw.readingPrefs?.stripNumericLeaks),
        enableDialogueCards: raw.readingPrefs?.enableDialogueCards !== false,
        enableSceneBackdrop: raw.readingPrefs?.enableSceneBackdrop !== false,
        immersiveMode: Boolean(raw.readingPrefs?.immersiveMode),
      },
      illustration,
      defaultUserPersona: raw.defaultUserPersona || '',
      activePresetId:
        !raw.activePresetId || raw.activePresetId === 'utaha_pokemon_v2'
          ? 'pokemon_chronicle_v1'
          : raw.activePresetId,
      narrativeStyle: { ...DEFAULT_NARRATIVE_STYLE, ...(raw.narrativeStyle || (raw as Record<string, any>).utaha || {}) },
    };
  }

  saveConfig(next: Partial<AppConfig>): AppConfig {
    const cur = this.getConfig();
    const profiles: AiProfilesMap = {
      openai: { ...cur.aiProfiles.openai, ...(next.aiProfiles?.openai || {}) },
      google: { ...cur.aiProfiles.google, ...(next.aiProfiles?.google || {}) },
      vertex: { ...cur.aiProfiles.vertex, ...(next.aiProfiles?.vertex || {}) },
      claude: { ...cur.aiProfiles.claude, ...(next.aiProfiles?.claude || {}) },
    };

    let activeProvider = next.activeProvider || next.ai?.provider || cur.activeProvider;
    if (next.ai) {
      const targetProv = next.ai.provider || activeProvider;
      profiles[targetProv] = { ...profiles[targetProv], ...next.ai, provider: targetProv };
      activeProvider = targetProv;
    }

    const nextJudgeRaw = { ...cur.judgeAi, ...(next.judgeAi || {}) };
    const nextJudgeMode: JudgeAiConfig['mode'] =
      next.judgeAi?.mode === 'disabled' || next.judgeAi?.mode === 'follow_main' || next.judgeAi?.mode === 'separate'
        ? next.judgeAi.mode
        : next.judgeAi?.useSeparateModel !== undefined
          ? next.judgeAi.useSeparateModel
            ? 'separate'
            : 'disabled'
          : cur.judgeAi.mode || 'disabled';
    const nextSummaryRaw = { ...cur.summaryAi, ...(next.summaryAi || {}) };
    const nextSummaryMode: SummaryAiConfig['mode'] =
      next.summaryAi?.mode === 'disabled' ||
      next.summaryAi?.mode === 'follow_main' ||
      next.summaryAi?.mode === 'follow_judge' ||
      next.summaryAi?.mode === 'separate'
        ? next.summaryAi.mode
        : cur.summaryAi?.mode || DEFAULT_SUMMARY_AI_CONFIG.mode;
    const nextSummaryBatchTurns = Math.max(
      5,
      Math.min(60, Math.round(Number(nextSummaryRaw.batchTurns) || DEFAULT_SUMMARY_AI_CONFIG.batchTurns)),
    );
    const nextSummaryMaxTokens = Math.max(
      1024,
      Math.min(65536, Math.round(Number(nextSummaryRaw.maxTokens) || DEFAULT_SUMMARY_AI_CONFIG.maxTokens || 8192)),
    );
    const nextSummaryDisableThinking =
      nextSummaryRaw.disableThinking !== undefined
        ? Boolean(nextSummaryRaw.disableThinking)
        : Boolean(DEFAULT_SUMMARY_AI_CONFIG.disableThinking ?? true);
    const appearance = normalizeUiAppearance({
      theme: next.theme ?? cur.theme,
      themeMode: next.themeMode ?? cur.themeMode,
      spriteStyle: next.spriteStyle ?? cur.spriteStyle,
    });
    const nextIllRaw: StoryIllustrationConfig = {
      ...cur.illustration,
      ...(next.illustration || {}),
      toolCallConfig: next.illustration?.toolCallConfig
        ? {
            ...cur.illustration.toolCallConfig,
            ...next.illustration.toolCallConfig,
            fields:
              Array.isArray(next.illustration.toolCallConfig.fields) && next.illustration.toolCallConfig.fields.length > 0
                ? next.illustration.toolCallConfig.fields
                : cur.illustration.toolCallConfig.fields,
          }
        : cur.illustration.toolCallConfig,
      tailMessagesConfig: next.illustration?.tailMessagesConfig
        ? {
            ...cur.illustration.tailMessagesConfig,
            ...next.illustration.tailMessagesConfig,
            messages: Array.isArray(next.illustration.tailMessagesConfig.messages)
              ? next.illustration.tailMessagesConfig.messages
              : cur.illustration.tailMessagesConfig.messages,
          }
        : cur.illustration.tailMessagesConfig,
      styles:
        Array.isArray(next.illustration?.styles) && next.illustration.styles.length > 0
          ? next.illustration.styles
          : cur.illustration.styles,
      contextPresets:
        Array.isArray(next.illustration?.contextPresets) && next.illustration.contextPresets.length > 0
          ? next.illustration.contextPresets
          : cur.illustration.contextPresets,
    };
    const merged: AppConfig = {
      theme: appearance.theme,
      themeMode: appearance.themeMode,
      spriteStyle: appearance.spriteStyle,
      spriteScale: normalizeSpriteScale(next.spriteScale ?? cur.spriteScale),
      spriteFramingOverrides:
        next.spriteFramingOverrides !== undefined
          ? next.spriteFramingOverrides
          : cur.spriteFramingOverrides || {},
      npcAvatarFramingOverrides:
        next.npcAvatarFramingOverrides !== undefined
          ? next.npcAvatarFramingOverrides
          : cur.npcAvatarFramingOverrides || {},
      hudLayoutPrefs: next.hudLayoutPrefs
        ? { ...(cur.hudLayoutPrefs || {}), ...next.hudLayoutPrefs }
        : cur.hudLayoutPrefs || {},
      tmRuleMode:
        next.tmRuleMode === 'infinite' || next.tmRuleMode === 'consumable' || next.tmRuleMode === 'dual_track'
          ? next.tmRuleMode
          : cur.tmRuleMode || 'dual_track',
      presetUserOverrides:
        next.presetUserOverrides !== undefined
          ? next.presetUserOverrides
          : cur.presetUserOverrides || {},
      storyFontSize: normalizeStoryFontSize(next.storyFontSize ?? cur.storyFontSize),
      bgmPlayerEnabled: next.bgmPlayerEnabled !== undefined ? Boolean(next.bgmPlayerEnabled) : cur.bgmPlayerEnabled,
      language:
        next.language === 'zh-TW' || next.language === 'zh-CN'
          ? next.language
          : cur.language,
      customUi: next.customUi !== undefined ? next.customUi : cur.customUi,
      customUiSlots: next.customUiSlots !== undefined ? next.customUiSlots : cur.customUiSlots || [],
      cheatMode: next.cheatMode ?? cur.cheatMode,
      battleAiMode: normalizeBattleDifficultyMode(next.battleAiMode ?? cur.battleAiMode ?? 'normal'),
      battleAiEngineId: next.battleAiEngineId || cur.battleAiEngineId || 'builtin_tactical_v2',
      activeProvider,
      ai: { ...profiles[activeProvider], provider: activeProvider },
      aiProfiles: profiles,
      judgeAi: {
        ...nextJudgeRaw,
        mode: nextJudgeMode,
        useSeparateModel: nextJudgeMode === 'separate',
      },
      summaryAi: {
        ...nextSummaryRaw,
        mode: nextSummaryMode,
        batchTurns: nextSummaryBatchTurns,
        maxTokens: nextSummaryMaxTokens,
        disableThinking: nextSummaryDisableThinking,
      },
      memoryRecallMode:
        next.memoryRecallMode === 'chronicle_only' || next.memoryRecallMode === 'hybrid_local'
          ? next.memoryRecallMode
          : cur.memoryRecallMode,
      contextTokenBudget:
        next.contextTokenBudget !== undefined
          ? Math.max(0, Math.min(200000, Math.round(Number(next.contextTokenBudget) || 0)))
          : cur.contextTokenBudget,
      readingPrefs: {
        ...cur.readingPrefs,
        ...(next.readingPrefs || {}),
      },
      illustration: nextIllRaw,
      defaultUserPersona: next.defaultUserPersona ?? cur.defaultUserPersona,
      activePresetId:
        next.activePresetId === 'utaha_pokemon_v2'
          ? 'pokemon_chronicle_v1'
          : next.activePresetId || cur.activePresetId || 'pokemon_chronicle_v1',
      narrativeStyle: { ...cur.narrativeStyle, ...(next.narrativeStyle || {}) },
    };
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(merged, null, 2), 'utf-8');
    return merged;
  }

  /**
   * Resolve effective AiProviderConfig for the Battle Judge & Pre-Battle Enemy Tactics AI.
   * Returns null when judgeAi.mode === 'disabled' (default: 0 Token local mode).
   */
  getEffectiveJudgeAiConfig(): AiProviderConfig | null {
    const cfg = this.getConfig();
    const mode = cfg.judgeAi?.mode || 'disabled';
    if (mode === 'disabled') return null;
    if (mode === 'follow_main') {
      return isAiProviderConfigured(cfg.ai) ? cfg.ai : null;
    }
    const baseProfile = cfg.aiProfiles[cfg.judgeAi.provider] || cfg.ai;
    const resolved: AiProviderConfig = {
      ...baseProfile,
      provider: cfg.judgeAi.provider,
      model: cfg.judgeAi.model?.trim() || baseProfile.model,
    };
    return isAiProviderConfigured(resolved) ? resolved : null;
  }

  /**
   * Resolve effective AiProviderConfig for the Script-Driven Grand Story Summary Sub-LLM.
   * Returns null when summaryAi.mode === 'disabled' or credentials are not yet configured.
   */
  getEffectiveSummaryAiConfig(): AiProviderConfig | null {
    const cfg = this.getConfig();
    const sumCfg = cfg.summaryAi || DEFAULT_SUMMARY_AI_CONFIG;
    if (sumCfg.mode === 'disabled') return null;
    const sumMaxTokens = Math.max(
      1024,
      Math.min(65536, Math.round(Number(sumCfg.maxTokens) || DEFAULT_SUMMARY_AI_CONFIG.maxTokens || 8192)),
    );
    const disableThinking = sumCfg.disableThinking !== undefined ? Boolean(sumCfg.disableThinking) : true;
    const applySummaryOverrides = (base: AiProviderConfig): AiProviderConfig => ({
      ...base,
      maxTokens: sumMaxTokens,
      ...(disableThinking ? { reasoningEffort: 'none' as const, thinkingBudget: 0 } : {}),
    });

    if (sumCfg.mode === 'follow_main') {
      return isAiProviderConfigured(cfg.ai) ? applySummaryOverrides(cfg.ai) : null;
    }
    if (sumCfg.mode === 'follow_judge') {
      const judge = this.getEffectiveJudgeAiConfig();
      if (judge) return applySummaryOverrides(judge);
      return isAiProviderConfigured(cfg.ai) ? applySummaryOverrides(cfg.ai) : null;
    }
    // 'separate' sub-LLM mode: supports standalone OpenAI-compatible override (including passwordless local PG proxies) OR reusing saved provider profile
    if (sumCfg.customBaseUrl?.trim()) {
      const customResolved: AiProviderConfig = applySummaryOverrides({
        ...cfg.aiProfiles.openai,
        provider: 'openai',
        baseUrl: sumCfg.customBaseUrl.trim(),
        apiKey: (sumCfg.customApiKey ?? '').trim(),
        model: sumCfg.model?.trim() || 'gemini-2.5-flash',
        temperature: 0.35,
      });
      return isAiProviderConfigured(customResolved) ? customResolved : null;
    }
    const baseProfile = cfg.aiProfiles[sumCfg.provider] || cfg.ai;
    const resolved: AiProviderConfig = applySummaryOverrides({
      ...baseProfile,
      provider: sumCfg.provider,
      model: sumCfg.model?.trim() || baseProfile.model,
      temperature: 0.35,
    });
    return isAiProviderConfigured(resolved) ? resolved : null;
  }

  listSaves(): { id: string; name: string; updatedAt: string; location: string; trainerName: string; partyCount: number }[] {
    if (!fs.existsSync(SAVES_DIR)) return [];
    const files = fs.readdirSync(SAVES_DIR).filter(f => f.endsWith('.json'));
    const list = [];
    for (const file of files) {
      const save = readJson<GameSave | null>(path.join(SAVES_DIR, file), null);
      if (save && save.id) {
        list.push({
          id: save.id,
          name: save.name,
          updatedAt: save.updatedAt,
          location: `${save.state.environment.region} · ${save.state.environment.location}`,
          trainerName: save.state.trainer.name,
          partyCount: save.state.party.length,
        });
      }
    }
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getSave(id: string): GameSave | null {
    const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
    return readJson<GameSave | null>(path.join(SAVES_DIR, `${safeId}.json`), null);
  }

  writeSave(save: GameSave, opts?: { preserveUpdatedAt?: boolean }): GameSave {
    const safeId = save.id.replace(/[^a-zA-Z0-9_-]/g, '') || `save_${Date.now()}`;
    const updatedAt =
      opts?.preserveUpdatedAt && save.updatedAt ? save.updatedAt : new Date().toISOString();
    const updated: GameSave = { ...save, id: safeId, updatedAt };
    fs.writeFileSync(path.join(SAVES_DIR, `${safeId}.json`), JSON.stringify(updated, null, 2), 'utf-8');
    return updated;
  }

  deleteSave(id: string): boolean {
    const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
    const fp = path.join(SAVES_DIR, `${safeId}.json`);
    if (fs.existsSync(fp)) {
      fs.unlinkSync(fp);
      return true;
    }
    return false;
  }

  /**
   * Storage health inspector: detects corrupted save JSON files and lists sync/pre-upgrade backups
   * so one bad JSON never breaks the whole save manager.
   */
  inspectSavesStorageHealth(): {
    healthyCount: number;
    corruptedFiles: { fileName: string; error: string; sizeBytes: number }[];
    backupCount: number;
  } {
    const corruptedFiles: { fileName: string; error: string; sizeBytes: number }[] = [];
    let healthyCount = 0;
    if (fs.existsSync(SAVES_DIR)) {
      const files = fs.readdirSync(SAVES_DIR).filter(f => f.endsWith('.json'));
      for (const file of files) {
        const full = path.join(SAVES_DIR, file);
        try {
          const raw = fs.readFileSync(full, 'utf-8');
          const parsed = JSON.parse(raw) as GameSave;
          if (!parsed || !parsed.id || !parsed.state) {
            corruptedFiles.push({
              fileName: file,
              error: '缺少必要存档结构字段 (id / state)',
              sizeBytes: Buffer.byteLength(raw, 'utf-8'),
            });
          } else {
            healthyCount++;
          }
        } catch (err: any) {
          let sizeBytes = 0;
          try {
            sizeBytes = fs.statSync(full).size;
          } catch {
            sizeBytes = 0;
          }
          corruptedFiles.push({
            fileName: file,
            error: err?.message || 'JSON 解析失败',
            sizeBytes,
          });
        }
      }
    }

    let backupCount = 0;
    const backupDir = path.join(SAVES_DIR, '.sync-backups');
    if (fs.existsSync(backupDir)) {
      try {
        backupCount = fs.readdirSync(backupDir).filter(f => f.endsWith('.json')).length;
      } catch {
        backupCount = 0;
      }
    }

    return { healthyCount, corruptedFiles, backupCount };
  }

  readCorruptedSaveRaw(fileName: string): string | null {
    const safe = path.basename(String(fileName || ''));
    if (!safe.endsWith('.json')) return null;
    const full = path.join(SAVES_DIR, safe);
    if (!fs.existsSync(full)) return null;
    return fs.readFileSync(full, 'utf-8');
  }

  listSaveBackups(saveId?: string): { fileName: string; saveId: string; name: string; updatedAt: string; messageCount: number; sizeBytes: number }[] {
    const backupDir = path.join(SAVES_DIR, '.sync-backups');
    if (!fs.existsSync(backupDir)) return [];
    const safeFilter = saveId ? saveId.replace(/[^a-zA-Z0-9_-]/g, '') : '';
    const out: { fileName: string; saveId: string; name: string; updatedAt: string; messageCount: number; sizeBytes: number }[] = [];
    for (const file of fs.readdirSync(backupDir).filter(f => f.endsWith('.json'))) {
      if (safeFilter && !file.startsWith(`${safeFilter}__`)) continue;
      const full = path.join(backupDir, file);
      try {
        const raw = fs.readFileSync(full, 'utf-8');
        const parsed = JSON.parse(raw) as GameSave;
        if (!parsed?.id) continue;
        out.push({
          fileName: file,
          saveId: parsed.id,
          name: parsed.name || parsed.id,
          updatedAt: parsed.updatedAt || '',
          messageCount: Array.isArray(parsed.messages) ? parsed.messages.length : 0,
          sizeBytes: Buffer.byteLength(raw, 'utf-8'),
        });
      } catch {
        // skip unreadable backup
      }
    }
    return out.sort((a, b) => b.fileName.localeCompare(a.fileName));
  }

  restoreSaveFromBackup(fileName: string): GameSave | null {
    const safe = path.basename(String(fileName || ''));
    if (!safe.endsWith('.json')) return null;
    const full = path.join(SAVES_DIR, '.sync-backups', safe);
    const parsed = readJson<GameSave | null>(full, null);
    if (!parsed || !parsed.id || !parsed.state) return null;
    return this.writeSave(parsed, { preserveUpdatedAt: true });
  }

  // ---------- Independent User Persona Profiles (Decoupled from Game Saves) ----------
  getPersonasState(): { activePersonaId: string; personas: UserPersonaProfile[] } {
    const raw = readJson<{ activePersonaId?: string; personas?: UserPersonaProfile[] } | null>(USER_PERSONAS_PATH, null);
    if (raw && Array.isArray(raw.personas) && raw.personas.length > 0) {
      const activeId = raw.personas.some(p => p.id === raw.activePersonaId)
        ? String(raw.activePersonaId)
        : raw.personas[0].id;
      return { activePersonaId: activeId, personas: raw.personas };
    }

    // One-time seamless seed from existing save/config so existing users never lose their persona
    const cfg = this.getConfig();
    const existingSaves = this.listSaves();
    const latestSave = existingSaves.length > 0 ? this.getSave(existingSaves[0].id) : null;
    const seedName = latestSave?.state.trainer.name?.trim() || '旅人';
    const seedGender = latestSave?.openingConfig?.playerGender || '男';
    const seedDesc =
      latestSave?.state.trainer.persona?.trim() ||
      cfg.defaultUserPersona?.trim() ||
      '';
    const seeded: UserPersonaProfile = {
      id: 'persona_default',
      name: seedName,
      gender: seedGender,
      description: seedDesc,
      updatedAt: new Date().toISOString(),
    };
    const state = { activePersonaId: seeded.id, personas: [seeded] };
    fs.writeFileSync(USER_PERSONAS_PATH, JSON.stringify(state, null, 2), 'utf-8');
    return state;
  }

  private writePersonasState(state: { activePersonaId: string; personas: UserPersonaProfile[] }) {
    fs.writeFileSync(USER_PERSONAS_PATH, JSON.stringify(state, null, 2), 'utf-8');
    return state;
  }

  replacePersonasState(state: { activePersonaId: string; personas: UserPersonaProfile[] }) {
    return this.writePersonasState(state);
  }

  createPersona(input: { name?: string; gender?: string; description?: string; visualAnchor?: string; avatarDataUrl?: string }): {
    persona: UserPersonaProfile;
    state: { activePersonaId: string; personas: UserPersonaProfile[] };
  } {
    const cur = this.getPersonasState();
    const persona: UserPersonaProfile = {
      id: `persona_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: (input.name || '').trim() || `玩家档案 ${cur.personas.length + 1}`,
      gender: (input.gender || '男').trim(),
      description: (input.description || '').trim(),
      visualAnchor: input.visualAnchor ? String(input.visualAnchor).trim() : undefined,
      avatarDataUrl: input.avatarDataUrl ? String(input.avatarDataUrl).trim() : undefined,
      updatedAt: new Date().toISOString(),
    };
    const next = this.writePersonasState({
      activePersonaId: persona.id,
      personas: [...cur.personas, persona],
    });
    return { persona, state: next };
  }

  updatePersona(
    id: string,
    patch: { name?: string; gender?: string; description?: string; visualAnchor?: string; avatarDataUrl?: string },
  ): { persona: UserPersonaProfile | null; state: { activePersonaId: string; personas: UserPersonaProfile[] } } {
    const cur = this.getPersonasState();
    let updated: UserPersonaProfile | null = null;
    const personas = cur.personas.map(p => {
      if (p.id !== id) return p;
      updated = {
        ...p,
        name: patch.name !== undefined ? patch.name.trim() || p.name : p.name,
        gender: patch.gender !== undefined ? patch.gender.trim() || p.gender : p.gender,
        description: patch.description !== undefined ? patch.description : p.description,
        visualAnchor: patch.visualAnchor !== undefined ? String(patch.visualAnchor || '').trim() || undefined : p.visualAnchor,
        avatarDataUrl: patch.avatarDataUrl !== undefined ? String(patch.avatarDataUrl || '').trim() || undefined : p.avatarDataUrl,
        updatedAt: new Date().toISOString(),
      };
      return updated;
    });
    const next = this.writePersonasState({ activePersonaId: cur.activePersonaId, personas });
    return { persona: updated, state: next };
  }

  setActivePersona(id: string): { activePersonaId: string; personas: UserPersonaProfile[] } {
    const cur = this.getPersonasState();
    if (!cur.personas.some(p => p.id === id)) return cur;
    return this.writePersonasState({ activePersonaId: id, personas: cur.personas });
  }

  deletePersona(id: string): { ok: boolean; state: { activePersonaId: string; personas: UserPersonaProfile[] } } {
    const cur = this.getPersonasState();
    if (cur.personas.length <= 1) return { ok: false, state: cur };
    const remaining = cur.personas.filter(p => p.id !== id);
    if (remaining.length === cur.personas.length) return { ok: false, state: cur };
    const nextActive = cur.activePersonaId === id ? remaining[0].id : cur.activePersonaId;
    const next = this.writePersonasState({ activePersonaId: nextActive, personas: remaining });
    return { ok: true, state: next };
  }

  resolvePersonaForSave(save: GameSave | null): UserPersonaProfile | null {
    const { activePersonaId, personas } = this.getPersonasState();
    if (save?.personaId) {
      const bound = personas.find(p => p.id === save.personaId);
      if (bound) return bound;
    }
    return personas.find(p => p.id === activePersonaId) || personas[0] || null;
  }

  getWorldbookOverrides(): WorldbookOverridesState {
    const raw = readJson<Partial<WorldbookOverridesState>>(WORLDBOOK_OVERRIDES_PATH, {});
    return {
      overrides: raw.overrides && typeof raw.overrides === 'object' ? raw.overrides : {},
      customEntries: Array.isArray(raw.customEntries) ? raw.customEntries : [],
    };
  }

  saveWorldbookOverrides(next: WorldbookOverridesState): WorldbookOverridesState {
    fs.mkdirSync(path.dirname(WORLDBOOK_OVERRIDES_PATH), { recursive: true });
    fs.writeFileSync(WORLDBOOK_OVERRIDES_PATH, JSON.stringify(next, null, 2), 'utf-8');
    return next;
  }

  resetWorldbookOverrides(): WorldbookOverridesState {
    const empty: WorldbookOverridesState = { overrides: {}, customEntries: [] };
    if (fs.existsSync(WORLDBOOK_OVERRIDES_PATH)) {
      fs.unlinkSync(WORLDBOOK_OVERRIDES_PATH);
    }
    return empty;
  }

  getCustomRulesLibrary(): CustomRuleEntry[] {
    const raw = readJson<CustomRuleEntry[]>(CUSTOM_RULES_LIB_PATH, []);
    if (!Array.isArray(raw)) return [];
    return raw.filter(r => r && typeof r === 'object' && (r.title || r.content));
  }

  getCustomAvatars(): Record<string, string> {
    const raw = readJson<Record<string, string>>(CUSTOM_AVATARS_PATH, {});
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      const name = String(k || '').trim();
      const val = String(v || '').trim();
      if (name && val) clean[name] = val;
    }
    return clean;
  }

  setCustomAvatar(name: string, dataUrl: string): Record<string, string> {
    const cleanName = String(name || '').trim().slice(0, 32);
    const cleanUrl = String(dataUrl || '').trim();
    const cur = this.getCustomAvatars();
    if (!cleanName) return cur;
    if (!cleanUrl) {
      delete cur[cleanName];
    } else {
      cur[cleanName] = cleanUrl;
    }
    fs.mkdirSync(path.dirname(CUSTOM_AVATARS_PATH), { recursive: true });
    fs.writeFileSync(CUSTOM_AVATARS_PATH, JSON.stringify(cur, null, 2), 'utf-8');
    return cur;
  }

  deleteCustomAvatar(name: string): Record<string, string> {
    return this.setCustomAvatar(name, '');
  }

  mergeCustomAvatars(incoming: Record<string, string>, overwriteExisting = false): Record<string, string> {
    const cur = this.getCustomAvatars();
    let changed = false;
    for (const [k, v] of Object.entries(incoming || {})) {
      const name = String(k || '').trim().slice(0, 32);
      const val = String(v || '').trim();
      if (!name || !val) continue;
      if (overwriteExisting || !cur[name]) {
        cur[name] = val;
        changed = true;
      }
    }
    if (changed) {
      fs.mkdirSync(path.dirname(CUSTOM_AVATARS_PATH), { recursive: true });
      fs.writeFileSync(CUSTOM_AVATARS_PATH, JSON.stringify(cur, null, 2), 'utf-8');
    }
    return cur;
  }

  saveCustomRulesLibrary(rules: CustomRuleEntry[]): CustomRuleEntry[] {
    const clean = (Array.isArray(rules) ? rules : []).filter(
      r => r && typeof r === 'object' && (String(r.title || '').trim() || String(r.content || '').trim()),
    );
    fs.mkdirSync(path.dirname(CUSTOM_RULES_LIB_PATH), { recursive: true });
    fs.writeFileSync(CUSTOM_RULES_LIB_PATH, JSON.stringify(clean, null, 2), 'utf-8');
    return clean;
  }

  upsertCustomRulesLibrary(incoming: CustomRuleEntry[]): CustomRuleEntry[] {
    const existing = this.getCustomRulesLibrary();
    const map = new Map<string, CustomRuleEntry>();
    for (const r of existing) {
      map.set(r.id, r);
    }
    for (const r of incoming) {
      if (!r || !r.id || (!r.title?.trim() && !r.content?.trim())) continue;
      const prev = map.get(r.id);
      if (!prev) {
        // Also avoid duplicating identical title+content under a different id
        const sameText = Array.from(map.values()).find(
          x => x.title.trim() === r.title.trim() && x.content.trim() === r.content.trim(),
        );
        if (sameText) {
          map.set(sameText.id, { ...sameText, ...r, id: sameText.id });
        } else {
          map.set(r.id, r);
        }
      } else {
        const prevTs = Date.parse(prev.updatedAt || '') || 0;
        const nextTs = Date.parse(r.updatedAt || '') || 0;
        map.set(r.id, nextTs >= prevTs ? r : prev);
      }
    }
    return this.saveCustomRulesLibrary(Array.from(map.values()));
  }
}

export const store = new DataStore();
