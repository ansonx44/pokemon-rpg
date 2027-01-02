export type UiThemeMode = 'day' | 'night';

export type PokemonSpriteStyle = 'pixel' | '3d';

export type UiThemeEra = 'gb' | 'gbc' | 'gba' | 'nds' | '3ds' | 'switch';

export type UiFontPreset = 'auto' | 'pixel' | 'sans' | 'serif';

export type UiStyleFamily =
  | 'gb_rby'
  | 'gbc_gsc'
  | 'gba_rse'
  | 'gba_frlg'
  | 'nds_dp'
  | 'nds_pt'
  | 'nds_hgss'
  | 'nds_bw'
  | 'nds_bw2'
  | '3ds_xy'
  | '3ds_oras'
  | '3ds_sm'
  | '3ds_usum'
  | 'switch_lgpe'
  | 'switch_swsh'
  | 'switch_bdsp'
  | 'switch_pla'
  | 'switch_sv';

export interface CustomUiColors {
  accent?: string;
  secondary?: string;
  topbarBg?: string;
  topbarInset?: string;
  bgApp?: string;
  bgPanel?: string;
  bgCard?: string;
  borderStrong?: string;
  frameInner?: string;
  textPrimary?: string;
}

export interface CustomUiConfig {
  enabled: boolean;
  baseTheme: UiTheme;
  topbarFamily: UiStyleFamily;
  cardFamily: UiStyleFamily;
  hudFamily: UiStyleFamily;
  hpBarFamily: UiStyleFamily;
  buttonFamily: UiStyleFamily;
  pattern: string;
  fontPreset: UiFontPreset;
  colors: CustomUiColors;
}

export interface CustomUiSavedSlot {
  id: string;
  name: string;
  config: CustomUiConfig;
  updatedAt: string;
}

export type UiTheme =
  // Gen 1 (Game Boy / Super Game Boy)
  | 'g1_red'
  | 'g1_green'
  | 'g1_blue'
  | 'g1_yellow'
  // Gen 2 (Game Boy Color)
  | 'g2_gold'
  | 'g2_silver'
  | 'g2_crystal'
  // Gen 3 (Game Boy Advance)
  | 'g3_ruby'
  | 'g3_sapphire'
  | 'g3_emerald'
  | 'g3_firered'
  | 'g3_leafgreen'
  // Gen 4 (Nintendo DS)
  | 'g4_diamond'
  | 'g4_pearl'
  | 'g4_platinum'
  | 'g4_heartgold'
  | 'g4_soulsilver'
  // Gen 5 (Nintendo DS - Unova)
  | 'g5_black'
  | 'g5_white'
  | 'g5_black2'
  | 'g5_white2'
  // Gen 6 (Nintendo 3DS)
  | 'g6_x'
  | 'g6_y'
  | 'g6_omegaruby'
  | 'g6_alphasapphire'
  // Gen 7 (Nintendo 3DS + Switch LGPE)
  | 'g7_sun'
  | 'g7_moon'
  | 'g7_ultrasun'
  | 'g7_ultramoon'
  | 'g7_lgp'
  | 'g7_lge'
  // Gen 8 (Nintendo Switch)
  | 'g8_sword'
  | 'g8_shield'
  | 'g8_bd'
  | 'g8_sp'
  | 'g8_pla'
  // Gen 9 (Nintendo Switch)
  | 'g9_scarlet'
  | 'g9_violet';

export type StatKey = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe';
export type BattleStatKey = 'atk' | 'def' | 'spa' | 'spd' | 'spe';

export type AiProviderType = 'openai' | 'google' | 'vertex' | 'claude';

export interface AiProviderConfig {
  provider: AiProviderType;
  apiKey: string;
  baseUrl: string;
  model: string;
  temperature: number;
  topP: number;
  maxTokens: number;
  stream: boolean;
  reasoningEffort: 'none' | 'low' | 'medium' | 'high';
  thinkingBudget: number;
  // Google native
  disableSafetyFilters: boolean;
  // Vertex native
  vertexProjectId: string;
  vertexLocation: string;
  vertexAuthMode: 'apiKey' | 'accessToken' | 'serviceAccountJson';
  vertexServiceAccountJson: string;
  vertexModelFamily: 'gemini' | 'claude';
  // Claude native
  anthropicVersion: string;
  enablePromptCache: boolean;
  enablePrefill: boolean;
  // Optional extra headers JSON string
  customHeadersJson: string;
  // Optional anti-refusal synthetic Tool Call wrapper for main story turns
  enableToolCall?: boolean;
}

export type JudgeAiMode = 'disabled' | 'follow_main' | 'separate';

/** Optional fast/cheap judge model config for in-battle physics / freeform maneuvers & enemy tactics */
export interface JudgeAiConfig {
  mode: JudgeAiMode; // 'disabled' (default, 0 token local) | 'follow_main' | 'separate'
  useSeparateModel?: boolean; // legacy compat mirror of mode === 'separate'
  provider: AiProviderType;
  model: string;
  enableEnemyPhysics: boolean;
}

export type SummaryAiMode = 'disabled' | 'follow_main' | 'follow_judge' | 'separate';

/** Configurable Sub-LLM for automatic script-driven Grand Story Summaries (Adventure Chronicle Rollup) */
export interface SummaryAiConfig {
  /** 'disabled' | 'follow_main' (default) | 'follow_judge' | 'separate' */
  mode: SummaryAiMode;
  provider: AiProviderType;
  model: string;
  /** Optional standalone OpenAI-compatible endpoint & API key (when empty, reuses selected provider profile) */
  customBaseUrl?: string;
  customApiKey?: string;
  /** Automatically summarize every N uncovered older turns outside the raw sliding window (default: 15, range: 5..60) */
  batchTurns: number;
  /** Max output tokens for the sub-LLM summary call (default: 8192, range: 1024..65536) */
  maxTokens?: number;
  /** Disable extended thinking/reasoning during summary rollup to prevent reasoning token exhaustion (default: true) */
  disableThinking?: boolean;
}

export interface StoryChapterSummary {
  id: string;
  chapterIndex: number;
  /** 1-based assistant turn range covered by this grand summary (e.g. 1..15) */
  fromTurn: number;
  toTurn: number;
  /** ID of the last assistant message covered so already-rolled-up single-turn <progress> logs are omitted */
  coveredUntilMsgId: string;
  title: string;
  content: string;
  createdAt: string;
  modelUsed?: string;
}

// ============================================================================
// Optional Story Illustration System (Scene Director Dual Prompt Modes + NovelAI)
// ============================================================================
export type IllustrationPromptMode = 'main_llm' | 'separate_llm';
export type IllustrationSeparateLlmMode = 'follow_main' | 'provider_profile' | 'custom_openai';

export type NaiModelId =
  | 'nai-diffusion-5-full'
  | 'nai-diffusion-5-curated'
  | 'nai-diffusion-4-5-full'
  | 'nai-diffusion-4-5-curated'
  | 'nai-diffusion-4-full'
  | 'nai-diffusion-4-curated-preview'
  | 'nai-diffusion-3';

export type NaiSamplerId =
  | 'k_euler_ancestral'
  | 'k_euler'
  | 'k_dpmpp_2s_ancestral'
  | 'k_dpmpp_2m_sde'
  | 'k_dpmpp_2m'
  | 'k_dpmpp_sde'
  | 'ddim_v3';

export type NaiNoiseScheduleId = 'karras' | 'native' | 'exponential' | 'polyexponential';

export interface NaiStylePreset {
  id: string;
  name: string;
  description: string;
  positivePrefix: string;
  positiveSuffix: string;
  negativePrompt: string;
  isBuiltin?: boolean;
}

/** Single message entry inside a Scene Director LLM prompt preset */
export interface SceneDirectorEntry {
  id: string;
  name: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  enabled: boolean;
  triggerMode?: 'always' | 'keyword';
  triggerWords?: string;
  andTriggerWords?: string;
}

export interface SceneDirectorPreset {
  id: string;
  name: string;
  description?: string;
  isBuiltin?: boolean;
  entries: SceneDirectorEntry[];
}

/** ToolCall synthetic function field for structured visual tag serialization */
export interface SceneToolChannelField {
  name: string;
  description: string;
  required?: boolean;
  wrapTag?: string;
}

/** Structured Function Calling serialization channel config */
export interface SceneToolChannelConfig {
  enabled: boolean;
  nameMode: 'dynamic' | 'fixed';
  fixedName: string;
  prefix: string;
  desc: string;
  fields: SceneToolChannelField[];
}

export interface SceneTailMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** Tail message chain injected after preset entries with %TOOL_NAME% placeholder */
export interface SceneTailMessagesConfig {
  enabled: boolean;
  messages: SceneTailMessage[];
}

/** NovelAI V4 / V4.5 / V5 per-character prompt + 5x5 grid coordinate + independent UC */
export interface NaiCharacterPromptSlot {
  prompt: string;
  uc: string;
  centerCode?: string; // e.g. "C3", "B2", "D4"
  x?: number; // 0.1..0.9
  y?: number; // 0.1..0.9
}

export interface StoryIllustrationConfig {
  enabled: boolean; // Optional feature; STRICTLY defaults to false
  autoGenerate: boolean; // Auto-run after each assistant story turn (only when enabled === true)
  promptMode: IllustrationPromptMode; // 'main_llm' (inline <image_prompt>) | 'separate_llm' (post-turn dedicated LLM)
  maxImagesPerTurn: number; // Custom 1..6 illustrations per floor
  placementMode: 'inline' | 'bottom'; // 'inline': embed between story paragraphs via <regex> anchor; 'bottom': group at floor end
  // Main-LLM inline prompt instruction (editable when promptMode === 'main_llm')
  mainLlmInstruction: string;
  // Separate LLM prompt director settings (used when promptMode === 'separate_llm' or manual prompt re-roll)
  separateLlmMode: IllustrationSeparateLlmMode;
  separateProvider: AiProviderType;
  separateModel: string;
  separateBaseUrl: string;
  separateApiKey: string;
  historyDepth: number; // 0..6 previous turns sent to separate LLM for outfit/scene continuity
  mergeAdjacentRoles: boolean; // Coalesce consecutive user/system entries
  useRecommendedSize: boolean; // Apply <size>832x1216</size> recommended by Scene Director preset
  useAiCoords: boolean; // Pass <centers>A1~E5</centers> to NAI v4_prompt.use_coords
  inheritMainPresetJailbreak: boolean; // Optionally prepend active story preset's sandbox/framing blocks
  toolCallConfig: SceneToolChannelConfig; // Structured ToolCall serialization channel
  tailMessagesConfig: SceneTailMessagesConfig; // Tail guidance message chain (%TOOL_NAME%)
  promptSystemInstruction: string; // Legacy single-string fallback
  activeContextPresetId: string;
  contextPresets: SceneDirectorPreset[];
  // NovelAI Image API settings
  naiApiKey: string;
  naiBaseUrl: string; // default: https://image.novelai.net (supports custom proxy)
  model: NaiModelId;
  sampler: NaiSamplerId;
  noiseSchedule: NaiNoiseScheduleId;
  width: number;
  height: number;
  steps: number;
  scale: number; // CFG guidance
  cfgRescale: number;
  varietyPlus: boolean;
  sm: boolean; // V3 SMEA
  smDyn: boolean; // V3 SMEA DYN
  decrisp: boolean;
  ucPreset: 0 | 1 | 2 | 3; // 0=Heavy, 1=Light, 2=Human Focus, 3=None
  qualityToggle: boolean;
  // Independent Style Preset Manager & Character/Tag Prompt Replacements
  activeStyleId: string;
  styles: NaiStylePreset[];
  promptReplacements: string; // line-by-line `source=target`
}

export interface StoryIllustrationItem {
  id: string;
  source: 'main_llm' | 'separate_llm' | 'manual';
  status: 'pending' | 'generating_prompt' | 'generating_image' | 'done' | 'error';
  caption?: string;
  anchorText?: string; // Exact prose snippet from <regex>...</regex> used to embed image right under matching paragraph
  tagThink?: string;
  scenePrompt: string;
  characters?: NaiCharacterPromptSlot[];
  finalPositivePrompt?: string;
  finalNegativePrompt?: string;
  styleId?: string;
  styleName?: string;
  model?: string;
  width?: number;
  height?: number;
  seed?: number;
  orientation?: 'landscape' | 'portrait' | 'square';
  imageUrl?: string;
  error?: string;
  createdAt: string;
}

export type PhysicsPresetId =
  | 'none'
  | 'clash'
  | 'dive_momentum'
  | 'cover_dodge'
  | 'weakpoint_strike'
  | 'terrain_disrupt';

export interface PhysicsVerdict {
  source: 'local_preset' | 'ai_judge';
  title: string;
  feasible: boolean;
  isMoveClash: boolean;
  patternKey?: string; // Tactical pattern category for repeat "seen-through" decay
  repeatCount?: number; // How many times this pattern has been used in the current battle (1-based)
  seenThroughPenalty?: number; // Threshold reduction due to opponent reading repeated tactics
  threshold: number; // 10..90 D100 target (after seen-through decay)
  roll: number; // true local D100 roll
  succeeded: boolean;
  damageMultiplier: number; // clamped 0.6..1.4
  incomingDamageMultiplier: number; // clamped 0.6..1.35
  critBonus: boolean;
  forceDodge: boolean;
  selfBoosts?: Partial<Record<BattleStatKey, number>>; // e.g. { spe: 1 } or { atk: 1 } (clamped -2..+2)
  foeBoosts?: Partial<Record<BattleStatKey, number>>; // e.g. { spe: -1 } or { def: -1 } (clamped -2..+1)
  selfRecoilPercent: number; // clamped 0..0.15
  fieldChange?: DynamicFieldId;
  narration: string;
  reason: string;
}

/** Pre-battle opponent signature tactics generated by LLM (or local fallback) scaled to opponent tier */
export interface EnemyTacticMove {
  id: string;
  name: string;
  triggerHint: string;
  narration: string;
  dmgMult: number; // 1.05..1.25 scaled by opponent tier
  selfBoosts?: Partial<Record<BattleStatKey, number>>;
  foeBoosts?: Partial<Record<BattleStatKey, number>>;
  maxUses: number;
  usedCount: number;
}

/** Per-provider saved profiles so switching providers never wipes previous inputs */
export interface AiProfilesMap {
  openai: AiProviderConfig;
  google: AiProviderConfig;
  vertex: AiProviderConfig;
  claude: AiProviderConfig;
}

export type PresetBlockCategory =
  | 'engine'
  | 'style'
  | 'rules'
  | 'guidance'
  | 'output'
  | 'nsfw'
  | 'persona'
  | 'custom';

export interface PresetPromptBlock {
  id: string;
  name: string;
  category: PresetBlockCategory;
  role: 'system' | 'user' | 'assistant';
  placement?: 'before_history' | 'after_history';
  enabled: boolean;
  content: string;
  description?: string;
}

export interface PresetFeatures {
  perspective: 'second' | 'third' | 'first_user';
  minWords: number;
  summaryWindowTurns: number;
  enableNewSummary: boolean;
  enableSpecialStatusFemale: boolean;
  autoApplyTlPatch: boolean;
  enableBgmTag: boolean;
  enableOptions?: boolean;
  injectCleanWorldbook: boolean;
  stripLegacyBattleRules: boolean;
}

export interface StoryPresetPack {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  updatedAt: string;
  isBuiltin?: boolean;
  defaultParams: {
    temperature: number;
    topP: number;
    maxTokens: number;
    reasoningEffort: 'none' | 'low' | 'medium' | 'high';
  };
  features: PresetFeatures;
  blocks: PresetPromptBlock[];
}

export type TmRuleMode = 'dual_track' | 'infinite' | 'consumable';

export interface SpriteFramingOverride {
  v?: 2;           // v2 = focal-locked image-space pan (`scale(S) translate(panX%, panY%)`)
  zoom: number;    // 0.5..3.5 (1.0 = auto-trimmed default)
  offsetX: number; // -65..65 (% of source image)
  offsetY: number; // -65..65 (% of source image)
}

export interface HudLayoutPrefs {
  activeSideTab?: 'party' | 'bag' | 'quests' | 'relations';
  sidePanelCollapsed?: boolean;
  nearbyRadarCollapsed?: boolean;
  relationsSortBy?: 'affinity_desc' | 'recent' | 'rival_first' | 'name';
}

export interface PresetUserOverride {
  defaultParams?: Partial<StoryPresetPack['defaultParams']>;
  features?: Partial<PresetFeatures>;
  blockEnabled?: Record<string, boolean>;
  blockContentOverrides?: Record<string, string>;
  blockMetaOverrides?: Record<
    string,
    Partial<Pick<PresetPromptBlock, 'name' | 'role' | 'placement' | 'category' | 'description'>>
  >;
  customBlocks?: PresetPromptBlock[];
  blockOrder?: string[];
  deletedBlockIds?: string[];
  updatedAt?: string;
}

export interface RivalEntry {
  id: string;
  name: string;
  title?: string;
  region?: string;
  persona?: string;
  starterSpeciesId?: string;
  badgesCount: number;
  winsAgainstPlayer: number;
  lossesAgainstPlayer: number;
  lastSeenLocation?: string;
  statusNote?: string;
  knownTeam: { speciesId: string; nameCn?: string; level?: number; isAce?: boolean }[];
  isCustom?: boolean;
}

export interface OfficialTrainerDutyState {
  role: 'none' | 'gym_leader' | 'elite_four' | 'champion';
  region: string;
  title: string;
  specialtyType?: string;
  homeFieldId?: DynamicFieldId;
  gymName?: string;
  defenseStreak: number;
  totalDefenses: number;
  stipendClaimedDate?: string;
  pendingChallenger?: {
    id: string;
    name: string;
    title: string;
    badgeTier: number;
    fullPower: boolean;
    introNote: string;
    speciesIds: string[];
    avgLevel: number;
    style?: TrainerBattleStyleId;
  } | null;
}

export interface FloorSideEvent {
  id: string;
  kind:
    | 'item_use'
    | 'item_equip'
    | 'item_evolve'
    | 'poffin_cook'
    | 'phone_module'
    | 'phone_chat'
    | 'shop_buy'
    | 'shop_sell'
    | 'bag_organize'
    | 'trade';
  timestamp: string;
  summary: string;
  detail?: string;
  actorOrTarget?: string;
  replayOp?: {
    op: string;
    payload: Record<string, any>;
  };
}

export interface PendingSideEventRecord extends FloorSideEvent {
  stateBefore?: TrainerStateSnapshot;
  caughtSpeciesBefore?: number[];
  seenSpeciesBefore?: number[];
  evolutionsCountBefore?: number;
  phoneThreadSnapshot?: { threadId: string; messageCountBefore: number };
}

export interface OpeningPokemonDraft {
  uid: string;
  speciesId: string;
  customSpeciesName?: string;
  nickname?: string;
  gender: 'M' | 'F' | 'N';
  level: number;
  nature: string;
  abilityId: string;
  customAbilityName?: string;
  isIllegalAbility?: boolean;
  itemId: string;
  customItemName?: string;
  ballId?: string;
  moves: string[]; // move IDs or custom move names
  ivs: StatsBlock;
  evs: StatsBlock;
  happiness: number;
  shiny: boolean;
  isPartner: boolean;
  partnerTier: PartnerTier;
  teraType: string;
  notes?: string;
}

export type AuraMode = 'ai_auto' | 'preset' | 'custom';

export interface UserPersonaProfile {
  id: string;
  name: string;
  gender: string;
  description: string;
  /** Concise English visual anchor tags locked for consistent NAI story illustrations */
  visualAnchor?: string;
  /** Optional custom portrait/avatar data URL shown on dialogue cards */
  avatarDataUrl?: string;
  updatedAt: string;
}

export type MemoryRecallMode = 'hybrid_local' | 'chronicle_only';

export interface StoryReadingPrefs {
  /** 0-Token local AI cliché & translationese polisher (narration only, never alters dialogue) */
  enableAiPolish: boolean;
  /** Strip leaked raw RPG ledger sentences (e.g. "HP -20") from story narration */
  stripNumericLeaks: boolean;
  /** Extract NPC & Pokémon spoken lines into dedicated avatar dialogue cards */
  enableDialogueCards: boolean;
  /** Render 3-tier dynamic biome/time ambient backdrop behind story feed */
  enableSceneBackdrop: boolean;
  /** Focused book-reading mode hiding sidebars */
  immersiveMode: boolean;
}

export interface ModelTraceRecord {
  id: string;
  startedAt: string;
  provider: AiProviderType;
  model: string;
  label?: string;
  stream: boolean;
  ok: boolean;
  durationMs: number;
  firstThoughtMs?: number;
  firstContentMs?: number;
  thoughtChars: number;
  textChars: number;
  estPromptTokens: number;
  budgetTruncated?: boolean;
  finishReason?: string;
  errorCategory?: string;
  errorMessage?: string;
}

export interface OpeningConfig {
  playerName: string;
  playerGender: string;
  personaId?: string; // Linked standalone User Persona ID
  playerPersona?: string; // Freeform User Persona (like SillyTavern User Persona)
  identityKey: string;
  identityExtra?: string;
  customIdentity?: string;
  isPokemonSelf: boolean;
  region: string;
  city: string;
  startLocation?: string;
  startDate?: string;
  fieldId: DynamicFieldId;
  auraMode: AuraMode;
  auraId: string;
  customAura?: AuraSpec | null;
  startingMoney: number;
  commandLevel?: number; // Always fixed to 15 on new save (not user-editable; covers first gym Lv.12~15)
  selfPokemon?: OpeningPokemonDraft;
  partyMode: 'none' | 'auto' | 'manual';
  partyDrafts: OpeningPokemonDraft[];
  rivalMode?: 'auto' | 'canon' | 'custom' | 'none';
  selectedCanonRivals?: string[];
  customRival?: {
    name: string;
    gender?: string;
    title?: string;
    persona: string;
    starterSpeciesId: string;
  };
  extraNotes?: string;
  openingPromptText: string;
}

export interface NarrativeStyleConfig {
  writingStyle: 'pokemon_anime' | 'adaptive_live' | 'custom';
  perspective: 'second' | 'third' | 'first_user';
  pokemonTrpgCore: boolean;
  pokemonAnimeCanon: boolean;
  writingGuidance: boolean;
  banWords: boolean;
  antiOmniscience: boolean;
  antiGodmode: boolean;
  antiStereotype: boolean;
  characterMotivation: boolean;
  antiStealAgency: boolean;
  naturalDialogue: boolean;
  newSummary: boolean;
  summaryWindowTurns: number;
  specialStatusFemale: boolean;
  tlPatchProofread: boolean;
  selfReviewPatch: boolean;
  nsfwMode: 'off' | 'gentle' | 'full';
  directorPersona: boolean;
  bgmTagEnabled: boolean;
  minWords: number;
  cotLanguage: 'zh' | 'fr' | 'es' | 'ja';
  customSystemAppend: string;
}

export interface StatsBlock {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
}

export type PartnerTier = 'none' | 'iv31' | 'elite' | 'gym' | 'e4' | 'champion';
export type BossKind = 'none' | 'alpha' | 'totem' | 'legendary';

export interface PokemonInstance {
  uid: string;
  speciesId: string;
  speciesNum?: number;
  nameCn: string;
  nickname?: string;
  level: number;
  exp: number;
  nextLevelExp: number;
  gender: 'M' | 'F' | 'N';
  shiny: boolean;
  abilityId: string;
  abilityCn?: string;
  isIllegalAbility?: boolean;
  nature: string;
  ivs: StatsBlock;
  evs: StatsBlock;
  moves: string[]; // Active battle loadout (1..4 moves; locked during battle)
  learnedMoves?: string[]; // Permanent mastered move pool (level-up + TM + Move Tutor + Egg moves; never forgotten)
  innateEggMoveNote?: string; // Built-in 1d100 innate egg move check summary
  itemId: string;
  itemCn?: string;
  ballId: string;
  happiness: number;
  teraType: string;
  // Card custom mechanics
  isPartner: boolean;
  partnerTier: PartnerTier;
  partnerFocus: StatKey[];
  bossKind: BossKind;
  unofficialMegaSpec?: UnofficialMegaSpec;
  // Persistent HP/Status outside battle
  currentHp?: number;
  maxHp?: number;
  status?: '' | 'par' | 'brn' | 'psn' | 'tox' | 'slp' | 'frz';
  // Card PC Box placement & boarding note
  boxIndex?: number; // 0-based box page index
  boxSlot?: number; // 0..29 slot inside box page
  boxNote?: string; // e.g. "山梨研究所后院" / "生态保护区" / "野外旅行中"
}

export interface UnofficialMegaSpec {
  nameCn: string;
  types: string[];
  abilityId: string;
  abilityCn: string;
  statBonuses: StatsBlock; // sums to +100
}

export type AuraRank = 'C' | 'B' | 'A' | 'S';

export type AuraHookType =
  | 'entry_stealth_rock'
  | 'entry_sticky_web'
  | 'entry_dragon_dance'
  | 'entry_toxic_random'
  | 'entry_speed_x2_first_turn'
  | 'contact_recoil_third'
  | 'faster_bonus_hit_30'
  | 'poison_toxic_and_trap'
  | 'double_strike_60_ignore_def'
  | 'switch_freeze_30_and_ice_boost'
  | 'end_turn_team_heal_8_acc_drop'
  | 'immune_ice_fairy_atk_up'
  | 'end_turn_dragon_breath_eighth'
  | 'copy_foe_boosts_and_se_reduce_30'
  | 'damage_cap_30_percent_shield'
  | 'revive_once_50_percent'
  | 'first_hit_auto_dodge'
  | 'odd_turn_priority_even_stun'
  | 'end_turn_metronome_40'
  | 'damage_multiplier_all'
  | 'contact_power_boost'
  | 'low_hp_power_boost'
  | 'stab_power_boost'
  | 'entry_atk_or_spa_up'
  | 'damage_reduction_flat'
  | 'end_turn_heal_8'
  | 'ko_speed_or_heal'
  | 'entry_barrier_15'
  | 'status_punish_boost'
  | 'terrain_weather_resonance'
  | 'first_hit_item_snatch';

export interface AuraHook {
  type: AuraHookType;
  label: string;
  value?: number;
}

export interface AuraSpec {
  id: string;
  ownerName: string;
  rank: AuraRank;
  title: string;
  description: string;
  statMultipliers: Partial<Record<BattleStatKey, number>>;
  hooks: AuraHook[];
}

export type DynamicFieldId =
  | 'standard'
  | 'dense_forest'
  | 'wind_valley'
  | 'ice_rink'
  | 'flooded_cave'
  | 'volcanic_crater'
  | 'ancient_ruins'
  | 'urban_street'
  | 'rocky_cave'
  | 'open_ocean'
  | 'lake_river'
  | 'scorching_desert'
  | 'flower_meadow'
  | 'power_plant'
  | 'toxic_swamp'
  | 'haunted_manor'
  | 'electric_leyline'
  | 'verdant_sanctuary'
  | 'misty_springs'
  | 'psychic_observatory'
  | 'blizzard_peak'
  | 'sky_pillar'
  | 'dragon_sanctum'
  | 'magnetic_foundry'
  | 'sakura_dojo'
  | 'abyssal_trench'
  | 'distortion_rift'
  | 'grand_stadium';

export interface DynamicFieldSpec {
  id: DynamicFieldId;
  nameCn: string;
  icon: string;
  description: string;
  rules: string[];
  accentColor?: string;
  waterSurface?: boolean; // True open water / aquatic surface (auto-triggers Dive/Lure Ball)
  isCave?: boolean;       // Dark cave / indoor haunted environment (auto-triggers Dusk Ball)
  naturalTerrain?: 'electricterrain' | 'grassyterrain' | 'mistyterrain' | 'psychicterrain';
  naturalWeather?: 'RainDance' | 'SunnyDay' | 'Sandstorm' | 'Snow';
  typeMultipliers?: Partial<Record<string, number>>; // Authoritative move-type damage multipliers
}

export type BondCommandType = 'dodge' | 'standup' | 'endure' | 'now' | 'bond_mega' | 'bond_evolve';

export type BattleKind = 'wild' | 'trainer' | 'gym' | 'e4' | 'champion' | 'boss_legendary';

export type TrainerBattleStyleId =
  | 'hyper_offense'
  | 'weather_terrain'
  | 'setup_sweep'
  | 'status_stall'
  | 'pivot_balance'
  | 'trick_bulky';

export type BattleAiDifficulty =
  | 'wild'
  | 'wild_elite'
  | 'casual'
  | 'regular'
  | 'villain_grunt'
  | 'villain_elite_grunt'
  | 'tactical'
  | 'gym'
  | 'villain_admin'
  | 'rival'
  | 'e4'
  | 'champion';

export type BattleDifficultyMode = 'easy' | 'normal' | 'hard';

/** Global battle difficulty setting ('easy' | 'normal' | 'hard'; legacy values auto-migrate) */
export type BattleAiMode = BattleDifficultyMode;

/** Persistent tracker of the player's real battle habits so Rival AI can study and counter them */
export interface PlayerBattleHabits {
  totalTurns: number;
  battlesRecorded: number;
  rivalEncounters: number;
  setupCount: number;
  switchCount: number;
  hazardStatusCount: number;
  earlyMechanicCount: number;
  priorityMoveCount: number;
  moveTypeCounts: Record<string, number>;
}

export interface BattleConfig {
  kind: BattleKind;
  format: 'singles' | 'doubles';
  allowNoPP: boolean;
  allowMultiMechanics: boolean;
  playerName: string;
  playerCommandLevel: number;
  playerVitality: number;
  playerMaxVitality: number;
  playerTeam: PokemonInstance[];
  playerAura?: AuraSpec | null;
  playerMechanicsLimit: number;
  /** Optional Tag Battle / Multi-Battle NPC partner (3 player mons + 3 ally mons in 2v2 Doubles) */
  allyName?: string;
  allyTitle?: string;
  allyTeam?: PokemonInstance[];
  allyAura?: AuraSpec | null;
  allyAutoControl?: boolean;
  tagRejectionNote?: string;
  opponentName: string;
  opponentTitle: string;
  opponentTactic: string;
  opponentStyle?: TrainerBattleStyleId;
  opponentStyleLabel?: string;
  opponentPreferredMechanic?: 'mega' | 'zmove' | 'dynamax' | 'tera' | 'none';
  opponentSignatureMoves?: string[];
  opponentTrainerId?: string;
  rewardBadgeId?: string;
  fullPower?: boolean;
  isOfficialDutyDefense?: boolean;
  opponentTeam: PokemonInstance[];
  opponentAura?: AuraSpec | null;
  opponentBossAura?: AuraSpec | null; // 神兽/霸主独立气场，与训练家叠加
  opponentMechanicsLimit: number;
  fieldId: DynamicFieldId;
  locationName?: string;
  timeOfDay?: string;
  targetInWater?: boolean;
  isDarkOrCave?: boolean;
  ownedSpeciesNums?: number[];
  canCatch: boolean;
  canRun: boolean;
  aiDifficulty: BattleAiDifficulty;
  difficultyMode?: BattleDifficultyMode;
  playerHabits?: PlayerBattleHabits | null;
  aiEngineId?: string; // Pluggable BattleAiEngine ID (defaults to 'builtin_tactical_v2')
  enableEnemyPhysics?: boolean;
  enemyTactics?: EnemyTacticMove[];
  bagItems: Record<string, number>;
}

export interface ActiveMonView {
  slot: number;
  uid: string;
  owner?: 'player' | 'ally';
  ownerName?: string;
  speciesId: string;
  speciesNum: number;
  catchRate?: number;
  nameCn: string;
  nickname?: string;
  level: number;
  gender: string;
  shiny: boolean;
  types: string[];
  typesCn: string[];
  hp: number;
  maxHp: number;
  hpPercent: number;
  fainted: boolean;
  status: string;
  abilityId: string;
  abilityCn: string;
  itemId: string;
  itemCn: string;
  stats: StatsBlock;
  evs?: StatsBlock;
  boosts: Record<BattleStatKey | 'accuracy' | 'evasion', number>;
  isPartner: boolean;
  partnerTier: PartnerTier;
  bossKind: BossKind;
  ballId: string;
  isMega: boolean;
  isDynamax: boolean;
  dynamaxTurnsLeft: number;
  terastallized: string;
  usedZMove: boolean;
  happiness: number;
  exp?: number;
  nextLevelExp?: number;
  statusCode?: PokemonInstance['status'];
  /** 当前离场半无敌状态（挖洞/飞翔/弹跳/自由落体/潜水/潜灵奇袭/暗影潜袭） */
  semiInvulnerable?: 'underground' | 'sky' | 'water' | 'shadow';
  /** 跨回合招式锁定 / 连续技锁定 / 反作用力僵直状态 */
  lockedMoveState?: {
    moveId: string;
    moveCn: string;
    kind: 'semi_invulnerable' | 'charging' | 'rampage' | 'recharge';
  };
  /** 当前是否被困住无法主动换下（跨回合招式锁定、踩影、绑紧、剧毒忍法等） */
  trapped?: boolean;
  bondUsed: boolean;
  canBondEvolve?: {
    targetSpeciesId: string;
    targetNameCn: string;
  };
  shieldStacks: number; // 神兽破盾层数 (0=无盾, 1-2=护盾中)
  shieldPhasesTriggered: number;
  moves: MoveSlotView[];
}

export interface EvolutionCandidate {
  targetSpeciesId: string;
  targetSpeciesNum: number;
  targetNameCn: string;
  targetTypes: string[];
  targetTypesCn: string[];
  ready: boolean;
  heldEverstone?: boolean;
  methodKind: 'level' | 'friendship' | 'item' | 'trade' | 'move' | 'special';
  requiredItemId?: string;
  requiredItemCn?: string;
  bagItemCount?: number;
  conditionCn: string;
}

export interface MoveSlotView {
  id: string;
  name: string;
  nameCn: string;
  type: string;
  typeCn: string;
  category: 'Physical' | 'Special' | 'Status';
  categoryCn: string;
  basePower: number;
  accuracy: number | true;
  pp: number;
  maxpp: number;
  disabled: boolean;
  effectiveness?: number; // against current target
  stab?: boolean;
  descCn: string;
}

export interface BattleLogEntry {
  id: number;
  turn: number;
  kind: 'system' | 'move' | 'damage' | 'status' | 'aura' | 'bond' | 'mechanic' | 'catch' | 'exp' | 'field' | 'result';
  text: string;
}

export interface DamageMultiplierItem {
  label: string;
  factor: string;
  detail?: string;
}

export interface DamageBreakdownReport {
  id: number;
  turn: number;
  attackerSide: 'player' | 'opponent';
  attackerName: string;
  defenderName: string;
  moveNameCn: string;
  moveType: string;
  moveTypeCn: string;
  categoryCn: string;
  basePower: number;
  accuracyText: string;
  hit: boolean;
  isCrit: boolean;
  effectiveness: number;
  attackerLevel: number;
  atkStatLabel: string;
  atkBaseStat: number;
  atkStage: number;
  atkEffectiveStat: number;
  defStatLabel: string;
  defBaseStat: number;
  defStage: number;
  defEffectiveStat: number;
  multipliers: DamageMultiplierItem[];
  rawFormulaEstimate: number;
  finalDamage: number;
  hpBefore: number;
  hpAfter: number;
  maxHp: number;
  notes: string[];
}

export interface BattleTurnStep {
  id: number;
  turn: number;
  kind:
    | 'speed_order'
    | 'physics'
    | 'bond'
    | 'mechanic'
    | 'move_announce'
    | 'move_hit'
    | 'status'
    | 'aura'
    | 'field'
    | 'ball_throw'
    | 'ball_shake'
    | 'catch'
    | 'item_use'
    | 'item'
    | 'faint'
    | 'switch'
    | 'exp'
    | 'result';
  actorSide?: 'player' | 'opponent';
  targetSide?: 'player' | 'opponent';
  actorSlot?: 0 | 1;
  targetSlot?: 0 | 1;
  actorUid?: string;
  targetUid?: string;
  isWildEntry?: boolean;
  bannerText: string;
  subText?: string;
  playerHp?: number;
  playerMaxHp?: number;
  opponentHp?: number;
  opponentMaxHp?: number;
  hpByUid?: Record<string, { hp: number; maxHp: number; fainted?: boolean }>;
  damageAmount?: number;
  healAmount?: number;
  ballId?: string;
  ballCaught?: boolean;
  ballShakeIndex?: number;
  ballPhase?: 'throw' | 'absorb' | 'shake' | 'caught' | 'breakout';
  mechanicType?: 'mega' | 'dynamax' | 'tera' | 'zmove' | 'dynamax_end';
  mechanicTeraType?: string;
  /** Rich move animation metadata for Gen 4 style VFX stage */
  moveId?: string;
  moveNameCn?: string;
  moveType?: string;
  moveCategory?: 'Physical' | 'Special' | 'Status';
  movePower?: number;
  isSpreadMove?: boolean;
  isZMove?: boolean;
  isMaxMove?: boolean;
  statDirection?: 'up' | 'down';
  effectiveness?: number;
  isCrit?: boolean;
  missed?: boolean;
  /** 离场/蓄力/现身状态切换（用于第一回合钻地/升空消失，第二回合攻击现身） */
  semiInvulnerable?: 'underground' | 'sky' | 'water' | 'shadow' | 'charging' | 'clear';
  /** 吼叫/吹飞/龙尾/巴投等强制拖出换人标记 */
  isForcedDrag?: boolean;
  /** Snapshot of the Pokémon newly switched in or form-changed at this exact step */
  switchedMon?: ActiveMonView;
  breakdown?: DamageBreakdownReport;
}

export interface BattleSummary {
  winner: 'player' | 'opponent' | 'draw' | 'escaped' | 'caught';
  turns: number;
  opponentName: string;
  opponentTitle?: string;
  battleKind: BattleKind;
  format?: 'singles' | 'doubles';
  fieldNameCn?: string;
  canCatch?: boolean;
  /** Optional post-battle action / follow-up behavior entered by the player to send alongside the battle report to Story LLM */
  playerPostAction?: string;
  caughtPokemon?: {
    speciesId: string;
    nameCn: string;
    level: number;
    shiny: boolean;
    ballId: string;
    ballCn?: string;
    gender?: 'M' | 'F' | 'N';
    nature?: string;
    abilityId?: string;
    isIllegalAbility?: boolean;
    moves?: string[];
    ivs?: StatsBlock;
    hp?: number;
    maxHp?: number;
    status?: string;
    postCatchHealFull?: boolean;
    postCatchHappiness?: number;
  };
  caughtPokemonList?: NonNullable<BattleSummary['caughtPokemon']>[];
  allyName?: string;
  allyTitle?: string;
  allySurvivors?: { nameCn: string; hp: number; maxHp: number; level: number; fainted: boolean; status?: string }[];
  playerSurvivors: { nameCn: string; hp: number; maxHp: number; level: number; fainted: boolean; status?: string }[];
  opponentRoster?: {
    speciesId?: string;
    speciesNum?: number;
    nameCn: string;
    level: number;
    hp: number;
    maxHp: number;
    fainted: boolean;
    status?: string;
    shiny?: boolean;
    caught?: boolean;
    gender?: 'M' | 'F' | 'N';
    nature?: string;
    abilityId?: string;
    isIllegalAbility?: boolean;
    moves?: string[];
    ivs?: StatsBlock;
  }[];
  usedMechanics?: { player: string[]; opponent: string[] };
  turnChronicle?: string[];
  expGains: {
    uid: string;
    nameCn: string;
    expAdded: number;
    oldLevel: number;
    newLevel: number;
    evolvedTo?: string;
    learnedMoves?: string[];
    evGains?: Partial<StatsBlock>;
  }[];
  prizeMoney: number;
  highlights: string[];
  narrativeBrief: string;
  playerHabitDelta?: Partial<PlayerBattleHabits>;
}

export interface BattleSnapshot {
  battleId: string;
  kind: BattleKind;
  format: 'singles' | 'doubles';
  turn: number;
  ended: boolean;
  winner?: BattleSummary['winner'];
  awaitingForceSwitch: boolean;
  awaitingForceSwitchSlots?: number[];
  awaitingShiftSwitch?: {
    nextOpponentNameCn: string;
  };
  field: DynamicFieldSpec;
  weather: string;
  terrain: string;
  playerName: string;
  playerVitality: number;
  playerMaxVitality: number;
  playerMechanicsUsed: number;
  playerMechanicsLimit: number;
  playerAura?: AuraSpec | null;
  allyName?: string;
  allyTitle?: string;
  allyAura?: AuraSpec | null;
  allyAutoControl?: boolean;
  lastAllyIntent?: string;
  tagRejectionNote?: string;
  playerActive: ActiveMonView;
  playerActiveSlots?: ActiveMonView[];
  playerBench: ActiveMonView[];
  opponentName: string;
  opponentTitle: string;
  opponentTactic: string;
  opponentStyle?: TrainerBattleStyleId;
  opponentStyleLabel?: string;
  aiDifficulty: BattleAiDifficulty;
  aiDifficultyLabel: string;
  difficultyMode?: BattleDifficultyMode;
  aiEngineId?: string;
  aiEngineName?: string;
  lastOpponentIntent?: string;
  enemyTactics?: EnemyTacticMove[];
  physicsRepeatCounts?: Record<string, number>;
  opponentMechanicsUsed: number;
  opponentMechanicsLimit: number;
  opponentAura?: AuraSpec | null;
  opponentBossAura?: AuraSpec | null;
  opponentActive: ActiveMonView;
  opponentActiveSlots?: ActiveMonView[];
  opponentBench: ActiveMonView[];
  canCatch: boolean;
  canRun: boolean;
  targetInWater?: boolean;
  isDarkOrCave?: boolean;
  bagItems: Record<string, number>;
  logs: BattleLogEntry[];
  turnEvents: BattleTurnStep[];
  damageReports: DamageBreakdownReport[];
  lastSpeedComparison?: {
    first: string;
    second: string;
    detail: string;
  };
  summary?: BattleSummary;
  newlyUnlockedMedals?: { id: string; nameCn: string; reason: string }[];
}

export interface BattlePlayerSlotAction {
  slot: number; // 0 = left active, 1 = right active
  type: 'move' | 'switch' | 'pass';
  moveIndex?: number; // 0..3
  switchIndex?: number; // 0..5 in playerTeam
  target?: number; // Showdown target: 1=foe left, 2=foe right, -1=ally left, -2=ally right
  mechanic?: 'none' | 'mega' | 'zmove' | 'dynamax' | 'tera';
  teraType?: string;
  physicsPreset?: PhysicsPresetId;
  physicsText?: string;
}

export interface BattlePlayerAction {
  type:
    | 'move'
    | 'switch'
    | 'ball'
    | 'item'
    | 'run'
    | 'doubles_turn'
    | 'shift_switch'
    | 'shift_keep'
    | 'toggle_ally_control';
  moveIndex?: number; // 0..3
  switchIndex?: number; // 0..5 in playerTeam
  target?: number;
  mechanic?: 'none' | 'mega' | 'zmove' | 'dynamax' | 'tera';
  teraType?: string;
  bond?: BondCommandType;
  physicsPreset?: PhysicsPresetId;
  physicsText?: string;
  enableEnemyPhysics?: boolean;
  itemId?: string;
  targetSlot?: number;
  slotActions?: BattlePlayerSlotAction[];
  allyAutoControl?: boolean;
}

export interface StoryActionOption {
  index: number;
  label: string;
  text: string;
}

export interface StoryMessageSwipe {
  id: string;
  timestamp: string;
  rawText: string;
  prose: string;
  drafting?: string;
  timePlace?: string;
  whisper?: string;
  loreSearch?: string;
  specialStatus?: string;
  currentEvent?: string;
  progressSummary?: string;
  proofreadReport?: string;
  bgm?: string;
  finishReason?: string;
  appliedPatches?: { old: string; next: string }[];
  actionOptions?: StoryActionOption[];
  illustrations?: StoryIllustrationItem[];
  battleTrigger?: PendingBattleTrigger;
  diceSequence?: number[];
  stateSnapshot?: TrainerStateSnapshot;
  appliedStatePatch?: Record<string, any> | null;
}

export interface ParsedStoryMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  timestamp: string;
  rawText: string;
  prose: string;
  drafting?: string;
  timePlace?: string;
  whisper?: string;
  loreSearch?: string;
  specialStatus?: string;
  currentEvent?: string;
  progressSummary?: string;
  proofreadReport?: string;
  bgm?: string;
  finishReason?: string;
  appliedPatches?: { old: string; next: string }[];
  actionOptions?: StoryActionOption[];
  illustrations?: StoryIllustrationItem[];
  battleTrigger?: PendingBattleTrigger;
  diceSequence?: number[]; // Built-in CSPRNG 1d100 sequence generated for this story turn
  stateSnapshot?: TrainerStateSnapshot;
  stateSnapshotBefore?: TrainerStateSnapshot;
  lastBattleSummaryBefore?: BattleSummary | null;
  attachedSideEvents?: FloorSideEvent[];
  appliedStatePatch?: Record<string, any> | null;
  /** Multiple alternate regeneration branches on the same floor (Swipe support) */
  swipes?: StoryMessageSwipe[];
  activeSwipeIndex?: number;
}

export interface PendingBattleTrigger {
  kind: BattleKind;
  format?: 'singles' | 'doubles';
  opponentName: string;
  opponentTitle?: string;
  allyName?: string;
  allyTitle?: string;
  allySpeciesIds?: string[];
  isMultiOpponent?: boolean;
  fieldId?: DynamicFieldId;
  targetInWater?: boolean;
  isDarkOrCave?: boolean;
  fullPower?: boolean;
  isOfficialDutyDefense?: boolean;
  resolved?: boolean;
  speciesIds?: string[];
  levels?: number[];
  auraId?: string;
  reason?: string;
  inferred?: boolean;
}

export interface NearbyPokemonEntry {
  id: string;
  speciesId: string;
  speciesNum?: number;
  nameCn: string;
  nameEn?: string;
  count: number;
  shiny: boolean;
  status: string;
  level?: number;
  note?: string;
}

export interface TrainerStateSnapshot {
  trainer: {
    name: string;
    origin: string;
    identity: string;
    persona?: string; // Freeform SillyTavern-style User Persona
    vitality: number;
    maxVitality: number;
    money: number;
    badges: string[];
    commandLevel: number;
    reputation: number;
    reputationTitle: string;
    auraMode?: AuraMode;
    auraId: string;
    customAura?: AuraSpec | null;
    auras?: AuraSpec[]; // Card unlocked aura roster (e.g. 3 slots recorded as journey progresses)
    activeAuraId?: string; // Currently equipped aura ID from trainer.auras
    outfit: string;
  };
  environment: {
    region: string;
    location: string;
    date: string;
    time: string;
    weather: string;
    fieldId: DynamicFieldId;
    schedule?: string;
  };
  party: PokemonInstance[];
  box: PokemonInstance[];
  boxNames?: string[]; // Custom box tab labels (default: 宝可梦中心 / 研究所后院 / 生态保护区...)
  bag: Record<string, number>;
  relationships: Record<string, { affinity: number; note?: string; updatedAtFloor?: number }>;
  rivals?: RivalEntry[];
  playerBattleHabits?: PlayerBattleHabits;
  officialDuty?: OfficialTrainerDutyState;
  quests: {
    main: string;
    side: string[];
    legend: string[];
  };
  worldEvents: {
    nearby: string;
    regionNews: string;
    areaEvents: string;
  };
  nearbyPokemon?: NearbyPokemonEntry[];
}

export interface CustomRuleEntry {
  id: string;
  title: string;
  content: string;
  enabled: boolean;
  updatedAt: string;
}

export interface GameSave {
  id: string;
  name: string;
  updatedAt: string;
  personaId?: string; // Independent User Persona ID bound to this save (optional; falls back to global active persona)
  openingConfig?: OpeningConfig;
  state: TrainerStateSnapshot;
  messages: ParsedStoryMessage[];
  lastBattleSummary?: BattleSummary | null;
  seenSpecies?: number[]; // National dex numbers encountered in battle/story
  caughtSpecies?: number[]; // National dex numbers ever caught/hatched/evolved (never decreases on release)
  battleWins?: number; // Cumulative victorious battles (for auto-unlockable milestones)
  eggsHatched?: number; // Cumulative nursery eggs hatched
  evolutionsCount?: number; // Cumulative Pokémon evolutions performed
  visitedRegions?: string[]; // Distinct regions visited across the journey
  phone?: SavePhoneData; // Card Phone Suite persistent save data
  customRules?: CustomRuleEntry[]; // Cheat-engine absolute override rules injected with top priority
  storyChapters?: StoryChapterSummary[]; // Script-driven Sub-LLM Grand Chronicle chapter summaries
  pendingSideEvents?: PendingSideEventRecord[]; // Out-of-battle item/Poffin/phone actions queued for next story turn (with 1-click undo)
  pendingAuraChoices?: AuraSpec[]; // Roguelike 1-of-3 new aura choices unlocked by notable deeds
}

// ============================================================================
// Pluggable Battle AI Engine Registry Metadata
// ============================================================================
export interface BattleAiEngineInfo {
  id: string;
  name: string;
  version: string;
  kind: 'builtin' | 'neural_onnx' | 'external_http' | 'custom';
  description: string;
  supportsDifficulties: BattleAiDifficulty[];
  isAvailable: boolean;
  isDefault?: boolean;
}

// ============================================================================
// DIY / DLC Workshop Registry Protocol (Character / Pokemon / Move / Ability / Item)
// ============================================================================
export interface DiyCharacterPokemonSpec {
  speciesId: string;
  nickname?: string;
  level: number;
  abilityId?: string;
  itemId?: string;
  moves?: string[];
  shiny?: boolean;
  isPartner?: boolean;
}

export interface DiyCharacterEntry {
  id: string;
  name: string;
  aliases: string[];
  title: string;
  gender?: string;
  age?: string;
  region: string;
  locations: string[];
  summary: string;
  loreContent: string;
  keys: string[];
  constant?: boolean;
  enabled: boolean;
  isDlc?: boolean;
  dlcPackName?: string;
  /** Concise English visual tags locked for consistent NAI story illustrations */
  visualAnchor?: string;
  avatarDataUrl?: string;
  defaultAffinity?: number;
  sampleLines?: string[];
  aiDifficulty?: BattleAiDifficulty;
  fieldId?: string;
  aura?: AuraSpec;
  team: DiyCharacterPokemonSpec[];
  createdAt: string;
}

export interface DiySpeciesEntry {
  id: string;
  nameCn: string;
  nameEn?: string;
  types: string[];
  baseStats: StatsBlock;
  abilities: string[];
  hiddenAbility?: string;
  learnset?: string[];
  spriteDataUrl?: string;
  flavorCn?: string;
  weightkg?: number;
  heightm?: number;
  enabled?: boolean;
  createdAt: string;
}

export type DiyMoveEffectType =
  | 'none'
  | 'burn'
  | 'paralyze'
  | 'poison'
  | 'sleep'
  | 'freeze'
  | 'drain_half'
  | 'recoil_quarter'
  | 'boost_atk_1'
  | 'boost_spa_1'
  | 'boost_spe_1'
  | 'boost_all_1'
  | 'heal_half';

export interface DiyMoveEntry {
  id: string;
  nameCn: string;
  nameEn?: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  basePower: number;
  accuracy: number | true;
  pp: number;
  priority?: number;
  effectType?: DiyMoveEffectType;
  effectChance?: number; // 1..100
  descCn: string;
  enabled?: boolean;
  createdAt: string;
}

export type DiyAbilityEffectType =
  | 'none'
  | 'power_boost'
  | 'stab_boost'
  | 'damage_reduction'
  | 'speed_boost'
  | 'end_turn_heal'
  | 'entry_atk_up'
  | 'entry_spa_up'
  | 'entry_def_up'
  | 'contact_recoil';

export interface DiyAbilityEntry {
  id: string;
  nameCn: string;
  nameEn?: string;
  effectType?: DiyAbilityEffectType;
  effectValue?: number;
  descCn: string;
  enabled?: boolean;
  createdAt: string;
}

export type DiyItemEffectType =
  | 'none'
  | 'power_boost'
  | 'damage_reduction'
  | 'speed_boost'
  | 'end_turn_heal'
  | 'focus_survive';

export interface DiyItemEntry {
  id: string;
  nameCn: string;
  nameEn?: string;
  category: string;
  price?: number;
  effectType?: DiyItemEffectType;
  effectValue?: number;
  descCn: string;
  iconDataUrl?: string;
  enabled?: boolean;
  createdAt: string;
}

export interface DiyRegistryData {
  schemaVersion: number;
  updatedAt: string;
  characters: DiyCharacterEntry[];
  species: DiySpeciesEntry[];
  moves: DiyMoveEntry[];
  abilities: DiyAbilityEntry[];
  items: DiyItemEntry[];
}

// ============================================================================
// Card Phone Suite (小手机) & Extensible App Plugin Protocol
// ============================================================================
export type PhoneAppSlotId =
  | 'forum'
  | 'contacts'
  | 'shop'
  | 'nursery'
  | 'pasture'
  | 'home'
  | 'diy'
  | 'arcade'
  | 'trade'
  | 'expansion'
  | 'family';

export interface PhoneAppPluginDescriptor {
  id: PhoneAppSlotId | string;
  title: string;
  subtitle: string;
  icon: string;
  section: 'home_banner' | 'local' | 'pasture_banner' | 'reserved';
  status: 'active' | 'reserved';
  description: string;
}

export type PhoneForumType = 'safe' | 'mature91';
export type PhoneForumBoardId =
  | 'all'
  | 'battle'
  | 'breed'
  | 'world'
  | 'weird'
  | 'news'
  | 'm_all'
  | 'm_fanart'
  | 'm_xp'
  | 'm_bounty'
  | 'm_secret';

export interface PhoneForumReply {
  id: string;
  author: string;
  isPlayer?: boolean;
  content: string;
  timestamp: string;
  likes: number;
}

export interface PhoneForumThread {
  id: string;
  forumType: PhoneForumType;
  boardId: PhoneForumBoardId;
  title: string;
  author: string;
  isPlayer?: boolean;
  content: string;
  timestamp: string;
  likes: number;
  tags?: string[];
  replies: PhoneForumReply[];
  injectedToStory?: boolean; // When true, injected into next story turn prompt!
}

export interface PhoneContact {
  id: string;
  name: string;
  roleTitle?: string;
  region?: string;
  pinned?: boolean;
  memories?: string; // Shared memories / promises
  lastSyncedAffinity?: number;
  diyCharacterId?: string;
  isDlc?: boolean;
  avatarDataUrl?: string;
  sampleLines?: string[];
}

export interface PhoneChatMessage {
  id: string;
  sender: string;
  isPlayer?: boolean;
  content: string;
  timestamp: string;
}

export interface PhoneChatThread {
  id: string;
  isGroup: boolean;
  title: string;
  memberIds: string[]; // Contact IDs
  messages: PhoneChatMessage[];
  updatedAt: string;
  syncToStory?: boolean; // When true, recent chat summary injected into next story prompt!
}

export type PokeMartTownBiome =
  | 'urban'
  | 'port'
  | 'cave'
  | 'forest'
  | 'snow'
  | 'volcano'
  | 'desert'
  | 'ancient'
  | 'standard';

export type PokeMartStockTag = '常备' | '本区随机' | '地区特产' | '地区技能机' | '跨区稀有';

export interface PokeMartBranchInfo {
  regionCode: string;
  regionName: string;
  townCode: string;
  townNumber: number;
  townName: string;
  rawLocation: string;
  biome: PokeMartTownBiome;
  biomeLabel: string;
  isMetropolis: boolean;
  isDynamicWildCode: boolean;
}

export interface DevonShopItem {
  id: string;
  nameCn: string;
  category: 'ball' | 'medicine' | 'status' | 'specialty' | 'stone' | 'held' | 'berry' | 'tm';
  price: number;
  sellPrice: number;
  descCn: string;
  bagKey: string;
  iconItemId?: string;
  moveType?: string;
  /** Minimum trainer commandLevel required to unlock this item in Poké Mart (default 15 = starter) */
  minCommandLevel?: number;
  /** Regional specialty restriction (e.g. ['城都'], ['神奥'], ['洗翠']); omit for all regions */
  regions?: string[];
  /** Shelf rotation mode: staple = always stocked, rotate = rotates per townCode, regional = regional pool rotated per townCode */
  stockMode?: 'staple' | 'rotate' | 'regional';
  /** Preferred town biomes where this item gets priority stocking */
  biomes?: PokeMartTownBiome[];
  /** Town names that guarantee stocking this item (e.g. 桧皮镇 for Apricorn Balls, 祝庆市 for Pokétch apps) */
  featuredTowns?: string[];
  /** Higher weight / guaranteed shelf presence in metropolis department stores */
  metropolisBoost?: boolean;
}

export interface ResolvedPokeMartItem {
  item: DevonShopItem;
  unlocked: boolean;
  inRegion: boolean;
  inTownStock: boolean;
  levelMet: boolean;
  stockTag: PokeMartStockTag;
  isCrossRegionRare?: boolean;
  originRegionLabel?: string;
  lockReason?: string;
}

export interface PokeMartInventorySnapshot {
  branch: PokeMartBranchInfo;
  commandLevel: number;
  cheatMode: boolean;
  rollSeed: number;
  dateKey: string;
  rareCrossRegionCount: number;
  items: ResolvedPokeMartItem[];
  inStockCount: number;
  unlockedCount: number;
  totalCatalogCount: number;
}

export interface NurseryEgg {
  id: string;
  speciesId: string;
  speciesNum: number;
  nameCn: string;
  parentAName: string;
  parentBName: string;
  stepsTotal: number;
  stepsRemaining: number;
  inheritedNature: string;
  inheritedBallId: string;
  inheritedAbilityId: string;
  inheritedAbilityCn: string;
  inheritedIvs: StatsBlock;
  inheritedMoves: string[];
  eggMovesInherited: string[];
  shiny: boolean;
  createdAt: string;
}

export interface NurseryPedigreeEntry {
  id: string;
  childNameCn: string;
  childUid: string;
  parentAName: string;
  parentBName: string;
  inheritedEggMoves: string[];
  hatchedAt: string;
}

export type PastureBiomeId = 'meadow' | 'grove' | 'pond' | 'warm' | 'rocky' | 'twilight' | 'lab';
export type PastureFacilityId = 'none' | 'rest' | 'training' | 'berry' | 'water' | 'observe';

export interface PastureEntry {
  pokemon: PokemonInstance;
  biomeId: PastureBiomeId;
  facilityId: PastureFacilityId;
  depositedAt: string;
  daysStayed: number;
  mood: '开心' | '悠闲' | '元气' | '思念训练家';
}

export interface PastureLogEntry {
  id: string;
  timestamp: string;
  biomeId: PastureBiomeId;
  text: string;
  rewardItem?: string;
}

export interface HomeStoredPokemon {
  homeId: string;
  pokemon: PokemonInstance;
  sourceSaveId: string;
  sourceSaveName: string;
  sourceTrainerName: string;
  uploadedAt: string;
  note?: string;
}

export interface SavePhoneData {
  forumThreads: PhoneForumThread[];
  contacts: PhoneContact[];
  chatThreads: PhoneChatThread[];
  nurseryEggs: NurseryEgg[];
  nurseryPedigree: NurseryPedigreeEntry[];
  pastureEntries: PastureEntry[];
  pastureLogs: PastureLogEntry[];
  recentShopNotes?: string[]; // Recent Devon deliveries synced optionally to story
  shopRollSeed?: number; // Random seed used with (regionCode + townCode + date) to roll Poké Mart catalog
  shopLastFreeRefreshKey?: string; // `${townCode}|${dateKey}` tracking daily free catalog reroll
  unlockedModules?: string[]; // Generational portable device expansion modules imported into Rotom Phone
  unlockedTmRecipes?: string[]; // Single-use TR move names unlocked for permanent Devon Shop reprint
  dowsingVisitedLocations?: string[]; // Locations already scanned by Poketch Dowsing App
  friendshipTouchedDate?: string; // In-world date of last Poketch Friendship daily pet bonus
}

export interface PokedexSpecies {
  id: string;
  num: number;
  name: string;
  nameCn: string;
  genusCn?: string;
  baseSpecies: string;
  forme: string;
  types: string[];
  typesCn: string[];
  baseStats: StatsBlock;
  bst: number;
  abilities: string[];
  normalAbilities?: string[];
  hiddenAbility?: string;
  eggGroups?: string[];
  eggGroupsCn?: string[];
  catchRate?: number;
  genderRate?: number;
  baseHappiness?: number;
  hatchSteps?: number;
  isBaby?: boolean;
  isLegendary?: boolean;
  isMythical?: boolean;
  weightkg: number;
  heightm: number;
  color: string;
  gen: number;
  prevo: string;
  evos: string[];
  evoLevel: number | null;
  evoType: string;
  evoCondition: string;
  evoItem: string;
  tags: string[];
  tier: string;
  isMega: boolean;
  isPrimal: boolean;
  canGigantamax: string;
  flavorCn: string;
  isDiy?: boolean;
  customSpriteDataUrl?: string;
  levelUpMoves: [number, string][];
  tmCount: number;
  // Optional computed metadata returned by regional/collection list queries
  regionalNo?: string;
  collectionStatus?: 'caught' | 'seen' | 'unknown';
}

export interface PokedexMove {
  id: string;
  num: number;
  name: string;
  nameCn: string;
  type: string;
  typeCn: string;
  category: 'Physical' | 'Special' | 'Status';
  categoryCn: string;
  basePower: number;
  accuracy: number | true;
  pp: number;
  priority: number;
  target: string;
  isZ: boolean | string;
  isMax: boolean | string;
  shortDesc: string;
  descCn: string;
}

export interface PokedexAbility {
  id: string;
  num: number;
  name: string;
  nameCn: string;
  shortDesc: string;
  descCn: string;
}

export interface PokedexItem {
  id: string;
  num: number;
  name: string;
  nameCn: string;
  megaStone: string;
  zMove: boolean | string;
  isBerry: boolean;
  isPokeball: boolean;
  shortDesc: string;
  descCn: string;
}

export type WorldbookTriggerMode = 'constant' | 'keyword' | 'stripped_legacy';

export interface WorldbookInspectEntry {
  id: string;
  comment: string;
  category: string;
  keys: string[];
  order: number;
  hasEjs: boolean;
  isCustom: boolean;
  defaultEnabled: boolean;
  effectiveEnabled: boolean;
  hasOverride: boolean;
  triggerMode: WorldbookTriggerMode;
  strippedReason?: string;
  matchedInCurrentSave: boolean;
  matchedKeys: string[];
  rawContent: string;
  cleanedContent: string;
  rawChars: number;
  cleanedChars: number;
  estimatedTokens: number;
}

export interface WorldbookInspectResponse {
  total: number;
  enabledCount: number;
  constantCount: number;
  keywordCount: number;
  strippedCount: number;
  customCount: number;
  injectedCount: number;
  injectedChars: number;
  injectedTokens: number;
  saveLabel: string;
  probeText: string;
  entries: WorldbookInspectEntry[];
}

// ==================== MOBILE LAN SHARE & DUAL-END SYNC ====================

export interface SyncExportOptions {
  includeSaves: boolean;
  includePersonas: boolean;
  includeHome: boolean;
  includeDiy: boolean;
  includeWorldbook: boolean;
  includeArenaTeams: boolean;
  includeUiPrefs: boolean;
  /** Default false — sensitive credentials (AI keys, Vertex SA, NAI token) */
  includeApiKeys: boolean;
  /** Default false — personal/private story presets & illustration style/context presets */
  includePrivatePresets: boolean;
  /** Default false — local generated illustration PNG/JPG files (base64, can be large) */
  includeIllustrations: boolean;
}

export type SyncConflictStrategy = 'latest' | 'keep_both' | 'overwrite_local';

export type AppLanguage = 'zh-CN' | 'zh-TW';

export interface SyncUiPrefs {
  theme: UiTheme;
  themeMode: UiThemeMode;
  spriteStyle: PokemonSpriteStyle;
  spriteScale?: number;
  spriteFramingOverrides?: Record<string, SpriteFramingOverride>;
  npcAvatarFramingOverrides?: Record<string, SpriteFramingOverride>;
  hudLayoutPrefs?: HudLayoutPrefs;
  tmRuleMode?: TmRuleMode;
  presetUserOverrides?: Record<string, PresetUserOverride>;
  storyFontSize: number;
  bgmPlayerEnabled: boolean;
  language?: AppLanguage;
  customUi?: CustomUiConfig;
  customUiSlots?: CustomUiSavedSlot[];
  cheatMode: boolean;
  battleAiMode: BattleAiMode;
  battleAiEngineId: string;
}

export interface SyncApiKeysPayload {
  activeProvider: AiProviderType;
  ai: AiProviderConfig;
  aiProfiles: AiProfilesMap;
  judgeAi: JudgeAiConfig;
  summaryAi?: SummaryAiConfig;
  naiApiKey: string;
}

export interface SyncPrivatePresetsPayload {
  activePresetId: string;
  narrativeStyle: NarrativeStyleConfig;
  /** Illustration config with naiApiKey stripped */
  illustrationWithoutKey: Omit<StoryIllustrationConfig, 'naiApiKey'>;
  presetPacks: StoryPresetPack[];
}

export interface WorldbookCustomEntryData {
  id: string;
  comment: string;
  keys: string[];
  enabled: boolean;
  constant: boolean;
  order: number;
  hasEjs: boolean;
  content: string;
}

export interface SyncBundleV1 {
  schemaVersion: 1;
  appVersion: string;
  exportedAt: string;
  deviceName: string;
  options: SyncExportOptions;
  saves?: GameSave[];
  customRulesLibrary?: CustomRuleEntry[];
  personas?: { activePersonaId: string; personas: UserPersonaProfile[] };
  customAvatars?: Record<string, string>;
  home?: HomeStoredPokemon[];
  diy?: DiyRegistryData;
  worldbookOverrides?: {
    overrides: Record<string, { enabled?: boolean; comment?: string; keys?: string[]; content?: string; constant?: boolean }>;
    customEntries: WorldbookCustomEntryData[];
  };
  arenaTeams?: unknown[];
  uiPrefs?: SyncUiPrefs;
  apiKeys?: SyncApiKeysPayload;
  privatePresets?: SyncPrivatePresetsPayload;
  illustrations?: Record<string, string>;
}

export interface SyncModuleCount {
  added: number;
  updated: number;
  keptLocal: number;
  conflictCopies: number;
}

export interface SyncMergeReport {
  ok: boolean;
  mergedAt: string;
  strategy: SyncConflictStrategy;
  sourceDevice: string;
  modules: {
    saves: SyncModuleCount;
    personas: SyncModuleCount;
    home: SyncModuleCount;
    diy: SyncModuleCount;
    worldbook: SyncModuleCount;
    arenaTeams: SyncModuleCount;
    uiPrefs: boolean;
    apiKeys: boolean;
    privatePresets: SyncModuleCount;
    illustrations: SyncModuleCount;
  };
  summaryText: string;
}

export interface SyncDataStats {
  saves: number;
  personas: number;
  home: number;
  diyTotal: number;
  illustrations: number;
  presetPacks: number;
}

export interface LanIpEntry {
  name: string;
  address: string;
  isVirtual: boolean;
}

export interface LanShareStatus {
  enabled: boolean;
  port: number;
  ips: LanIpEntry[];
  selectedIp: string;
  url: string;
  pin: string;
  pairToken: string;
  qrSvgDataUrl: string;
  stats: SyncDataStats;
}
