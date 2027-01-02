import type {
  AiProfilesMap,
  AiProviderConfig,
  AiProviderType,
  AppLanguage,
  BattleAiDifficulty,
  BattleAiEngineInfo,
  BattleAiMode,
  BattlePlayerAction,
  BattleSnapshot,
  CustomRuleEntry,
  CustomUiConfig,
  CustomUiSavedSlot,
  DiyAbilityEntry,
  DiyCharacterEntry,
  DiyItemEntry,
  DiyMoveEntry,
  DiyRegistryData,
  DiySpeciesEntry,
  EvolutionCandidate,
  GameSave,
  HomeStoredPokemon,
  HudLayoutPrefs,
  JudgeAiConfig,
  LanShareStatus,
  MemoryRecallMode,
  ModelTraceRecord,
  NarrativeStyleConfig,
  OfficialTrainerDutyState,
  OpeningConfig,
  ParsedStoryMessage,
  PastureBiomeId,
  PastureFacilityId,
  PhoneForumBoardId,
  PhoneForumType,
  PokedexAbility,
  PokedexItem,
  PokedexMove,
  PokedexSpecies,
  PokemonInstance,
  PokemonSpriteStyle,
  PresetUserOverride,
  RivalEntry,
  SavePhoneData,
  SceneDirectorPreset,
  SceneTailMessagesConfig,
  SceneToolChannelConfig,
  SpriteFramingOverride,
  StatKey,
  StoryIllustrationConfig,
  StoryIllustrationItem,
  StoryChapterSummary,
  StoryPresetPack,
  StoryReadingPrefs,
  SummaryAiConfig,
  SyncBundleV1,
  SyncConflictStrategy,
  SyncExportOptions,
  SyncMergeReport,
  TmRuleMode,
  UiTheme,
  UiThemeMode,
  WorldbookInspectResponse,
  UserPersonaProfile,
} from '@shared/types';

export interface AppConfig {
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
  activeProvider: AiProviderType;
  ai: AiProviderConfig;
  aiProfiles: AiProfilesMap;
  judgeAi: JudgeAiConfig;
  summaryAi?: SummaryAiConfig;
  illustration: StoryIllustrationConfig;
  defaultUserPersona: string;
  activePresetId: string;
  narrativeStyle: NarrativeStyleConfig;
  memoryRecallMode?: MemoryRecallMode;
  contextTokenBudget?: number;
  readingPrefs?: StoryReadingPrefs;
}

export interface BgmTrack {
  id: string;
  source: 'netease' | 'tencent' | 'enls' | 'local';
  title: string;
  artist: string;
  album?: string;
  cover?: string;
  durationText?: string;
  directUrl?: string;
  score?: number;
  category?: 'town' | 'field' | 'battle' | 'anime' | 'local';
  sceneTag?: string;
  verifiedOfficial?: boolean;
}

export interface BgmSearchResponse {
  query: string;
  parsedTitle: string;
  parsedArtist: string;
  pokemonOnly: boolean;
  tracks: BgmTrack[];
}

export interface BgmResolveResponse extends BgmSearchResponse {
  selected: BgmTrack | null;
  streamUrl: string | null;
  directUrl?: string | null;
  matchedBy: 'manual' | 'battle' | 'bgm_tag' | 'location';
  sceneLabel?: string;
  note?: string;
}

export interface BgmResolvePayload {
  query?: string;
  track?: BgmTrack;
  region?: string;
  location?: string;
  time?: string;
  battleKind?: string;
  pokemonOnly?: boolean;
}

export interface SaveSummary {
  id: string;
  name: string;
  updatedAt: string;
  location: string;
  trainerName: string;
  partyCount: number;
}

const PAIR_TOKEN_STORAGE_KEY = 'pokemon_rpg_pair_token';

export function getStoredPairToken(): string {
  try {
    return localStorage.getItem(PAIR_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredPairToken(token: string) {
  try {
    if (token) localStorage.setItem(PAIR_TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(PAIR_TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function capturePairTokenFromUrl(): Promise<void> {
  try {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('pairToken')?.trim();
    if (!token) return;
    setStoredPairToken(token);
    params.delete('pairToken');
    const qs = params.toString();
    const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
    await fetch('/api/sync/pair-verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairToken: token }),
    }).catch(() => {});
  } catch {
    // ignore
  }
}

function authHeaders(extra?: HeadersInit): Record<string, string> {
  const token = getStoredPairToken();
  const base: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) base['X-Sync-Token'] = token;
  if (extra) {
    if (Array.isArray(extra)) {
      for (const [k, v] of extra) base[k] = v;
    } else if (extra instanceof Headers) {
      extra.forEach((v, k) => {
        base[k] = v;
      });
    } else {
      Object.assign(base, extra);
    }
  }
  return base;
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: authHeaders(init?.headers),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    if (res.status === 401 && txt.includes('PAIR_REQUIRED')) {
      window.dispatchEvent(new CustomEvent('pokemon-rpg-pair-required'));
    }
    let cleanMessage = '';
    if (txt) {
      try {
        const parsed = JSON.parse(txt);
        if (parsed && typeof parsed === 'object') {
          const candidate = (parsed as { error?: unknown; message?: unknown }).error ?? (parsed as { message?: unknown }).message;
          if (typeof candidate === 'string' && candidate.trim()) {
            cleanMessage = candidate.trim();
          }
        }
      } catch {
        // non-JSON response body, fall back to raw text
      }
    }
    throw new Error(cleanMessage || txt || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getConfig: () => req<AppConfig>('/api/config'),
  rollDice: (payload?: { sides?: number; count?: number; threshold?: number; label?: string }) =>
    req<{
      ok: boolean;
      label: string;
      sides: number;
      rolls: number[];
      total: number;
      grade?: string;
      check?: {
        roll: number;
        threshold: number;
        succeeded: boolean;
        grade: 'crit_success' | 'success' | 'fail' | 'crit_fail';
        labelCn: string;
      };
    }>('/api/dice/roll', { method: 'POST', body: JSON.stringify(payload || { sides: 100, count: 1 }) }),
  saveConfig: (patch: Partial<AppConfig>) =>
    req<AppConfig>('/api/config', { method: 'PUT', body: JSON.stringify(patch) }),
  testAi: (ai: AiProviderConfig) =>
    req<{ ok: boolean; reply?: string; thought?: string; error?: string }>('/api/ai/test', {
      method: 'POST',
      body: JSON.stringify({ ai }),
    }),
  testSummaryAi: (summaryAi?: SummaryAiConfig) =>
    req<{ ok: boolean; model?: string; reply?: string; error?: string }>('/api/ai/test-summary', {
      method: 'POST',
      body: JSON.stringify({ summaryAi }),
    }),
  fetchAiModels: (ai: AiProviderConfig) =>
    req<{ ok: boolean; models: string[]; source: string; note?: string; error?: string }>('/api/ai/models', {
      method: 'POST',
      body: JSON.stringify({ ai }),
    }),

  // Extensible Preset Packs API
  listPresets: () => req<{ activePresetId: string; packs: StoryPresetPack[] }>('/api/presets'),
  createPreset: (payload?: Partial<StoryPresetPack>) =>
    req<StoryPresetPack>('/api/presets', { method: 'POST', body: JSON.stringify(payload || {}) }),
  savePreset: (pack: StoryPresetPack) =>
    req<StoryPresetPack>(`/api/presets/${encodeURIComponent(pack.id)}`, {
      method: 'PUT',
      body: JSON.stringify(pack),
    }),
  deletePreset: (id: string) =>
    req<{ ok: boolean }>(`/api/presets/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  resetBuiltinPreset: (id = 'pokemon_chronicle_v1') =>
    req<StoryPresetPack>(`/api/presets/${encodeURIComponent(id)}/reset-builtin`, { method: 'POST' }),
  importStPreset: (rawJson: unknown, name?: string, stripBattleMath = true) =>
    req<StoryPresetPack>('/api/presets/import-st', {
      method: 'POST',
      body: JSON.stringify({ rawJson, name, stripBattleMath }),
    }),
  previewPresetPrompt: (pack: StoryPresetPack, saveId?: string) =>
    req<{ length: number; preview: string }>('/api/presets/preview', {
      method: 'POST',
      body: JSON.stringify({ pack, saveId }),
    }),

  // Saves & Opening Creator
  listSaves: () => req<SaveSummary[]>('/api/saves'),
  getSave: (id: string) => req<GameSave>(`/api/saves/${encodeURIComponent(id)}`),
  createSaveFromOpening: (opening: OpeningConfig) =>
    req<GameSave>('/api/saves/create-from-opening', {
      method: 'POST',
      body: JSON.stringify(opening),
    }),
  saveGame: (save: Partial<GameSave>) =>
    req<GameSave>('/api/saves', { method: 'POST', body: JSON.stringify(save) }),
  deleteSave: (id: string) =>
    req<{ ok: boolean }>(`/api/saves/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  renameSave: (id: string, name: string) =>
    req<GameSave>(`/api/saves/${encodeURIComponent(id)}/rename`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),
  duplicateSave: (id: string, name?: string) =>
    req<GameSave>(`/api/saves/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  exportSave: (id: string) =>
    req<{ format: string; exportedAt: string; save: GameSave }>(`/api/saves/${encodeURIComponent(id)}/export`),
  importSave: (payload: { save?: GameSave; name?: string; overwrite?: boolean } | GameSave) =>
    req<GameSave>('/api/saves/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Independent User Persona Profiles
  listPersonas: () =>
    req<{ activePersonaId: string; personas: UserPersonaProfile[] }>('/api/personas'),
  createPersona: (payload: {
    name?: string;
    gender?: string;
    description?: string;
    visualAnchor?: string;
    avatarDataUrl?: string;
  }) =>
    req<{ persona: UserPersonaProfile; state: { activePersonaId: string; personas: UserPersonaProfile[] } }>('/api/personas', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePersona: (
    id: string,
    patch: {
      name?: string;
      gender?: string;
      description?: string;
      visualAnchor?: string;
      avatarDataUrl?: string;
    },
  ) =>
    req<{ persona: UserPersonaProfile | null; state: { activePersonaId: string; personas: UserPersonaProfile[] } }>(
      `/api/personas/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(patch) },
    ),
  setActivePersona: (id: string) =>
    req<{ activePersonaId: string; personas: UserPersonaProfile[] }>('/api/personas/active', {
      method: 'PUT',
      body: JSON.stringify({ id }),
    }),
  deletePersona: (id: string) =>
    req<{ ok: boolean; state: { activePersonaId: string; personas: UserPersonaProfile[] } }>(
      `/api/personas/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),
  bindSavePersona: (saveId: string, personaId: string) =>
    req<{ save: GameSave; persona: UserPersonaProfile }>(`/api/saves/${encodeURIComponent(saveId)}/persona`, {
      method: 'PUT',
      body: JSON.stringify({ personaId }),
    }),

  // Global Custom Character / NPC Avatars
  getCustomAvatars: () => req<{ avatars: Record<string, string> }>('/api/custom-avatars'),
  saveCustomAvatar: (name: string, dataUrl: string) =>
    req<{ ok: boolean; avatars: Record<string, string> }>('/api/custom-avatars', {
      method: 'PUT',
      body: JSON.stringify({ name, dataUrl }),
    }),
  deleteCustomAvatar: (name: string) =>
    req<{ ok: boolean; avatars: Record<string, string> }>(
      `/api/custom-avatars/${encodeURIComponent(name)}`,
      { method: 'DELETE' },
    ),

  // Card Unlocked Aura Roster Switching
  setActiveAura: (saveId: string, auraId: string) =>
    req<{ save: GameSave }>(`/api/saves/${encodeURIComponent(saveId)}/aura/active`, {
      method: 'PUT',
      body: JSON.stringify({ auraId }),
    }),
  removeUnlockedAura: (saveId: string, auraId: string) =>
    req<{ save: GameSave }>(`/api/saves/${encodeURIComponent(saveId)}/aura/${encodeURIComponent(auraId)}`, {
      method: 'DELETE',
    }),
  updateUnlockedAura: (
    saveId: string,
    auraId: string,
    payload: Partial<Pick<import('@shared/types').AuraSpec, 'title' | 'rank' | 'description' | 'hooks' | 'statMultipliers'>>,
  ) =>
    req<{ save: GameSave; aura: import('@shared/types').AuraSpec }>(
      `/api/saves/${encodeURIComponent(saveId)}/aura/${encodeURIComponent(auraId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),

  // Standalone Worldbook Inspector & Overrides API
  getWorldbook: (saveId?: string, probe?: string) => {
    const qs = new URLSearchParams();
    if (saveId) qs.set('saveId', saveId);
    if (probe) qs.set('probe', probe);
    return req<WorldbookInspectResponse>(`/api/worldbook${qs.toString() ? `?${qs}` : ''}`);
  },
  updateWorldbookEntry: (
    entryId: string,
    payload: {
      enabled?: boolean;
      constant?: boolean;
      comment?: string;
      keys?: string[];
      content?: string;
      order?: number;
      saveId?: string;
      probe?: string;
    },
  ) =>
    req<WorldbookInspectResponse>(`/api/worldbook/${encodeURIComponent(entryId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  createWorldbookEntry: (payload: {
    comment: string;
    keys: string[];
    content: string;
    constant?: boolean;
    enabled?: boolean;
    order?: number;
    saveId?: string;
    probe?: string;
  }) =>
    req<WorldbookInspectResponse>('/api/worldbook', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleAllCustomWorldbookEntries: (enabled: boolean, saveId?: string, probe?: string) =>
    req<WorldbookInspectResponse>('/api/worldbook/toggle-all-custom', {
      method: 'POST',
      body: JSON.stringify({ enabled, saveId, probe }),
    }),
  deleteOrRevertWorldbookEntry: (entryId: string, saveId?: string) =>
    req<WorldbookInspectResponse>(
      `/api/worldbook/${encodeURIComponent(entryId)}${saveId ? `?saveId=${encodeURIComponent(saveId)}` : ''}`,
      { method: 'DELETE' },
    ),
  resetWorldbookOverrides: (saveId?: string, probe?: string) =>
    req<WorldbookInspectResponse>('/api/worldbook/reset', {
      method: 'POST',
      body: JSON.stringify({ saveId, probe }),
    }),
  addPokemonToSave: (
    saveId: string,
    payload: { speciesId: string; level?: number; isPartner?: boolean; shiny?: boolean; abilityId?: string },
  ) =>
    req<GameSave>(`/api/saves/${encodeURIComponent(saveId)}/add-pokemon`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getPokemonMoves: (saveId: string, uid: string) =>
    req<{
      uid: string;
      speciesId: string;
      nameCn: string;
      level: number;
      inBattle: boolean;
      innateEggMoveNote: string;
      summary: {
        uid: string;
        speciesId: string;
        speciesNum?: number;
        nameCn: string;
        nickname: string;
        level: number;
        exp: number;
        nextLevelExp: number;
        gender: 'M' | 'F' | 'N';
        shiny: boolean;
        isPartner: boolean;
        partyIndex: number;
        inBox: boolean;
        happiness: number;
        nature: string;
        teraType: string;
        ballId: string;
        ballCn?: string;
        ballDesc?: string;
        status: string;
        currentHp: number;
        maxHp: number;
        abilityId: string;
        abilityCn: string;
        abilityDesc: string;
        isIllegalAbility: boolean;
        itemId: string;
        itemCn: string;
        itemDesc: string;
        types: string[];
        typesCn: string[];
        rawBaseStats: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
        rawBst: number;
        effectiveBaseStats: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
        effectiveBst: number;
        effectivePartnerTier: string;
        ivs: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
        evs: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
        evTotal: number;
        stats: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
        statTotal: number;
        naturePlus: string | null;
        natureMinus: string | null;
      };
      activeMoves: PokedexMove[];
      learnedMoves: PokedexMove[];
      eggMoves: PokedexMove[];
      tmsInBag: {
        bagKey: string;
        count: number;
        moveId: string;
        moveDetail: PokedexMove | null;
        alreadyLearned: boolean;
        compatible: boolean;
        origMethodLabelsCn?: string[];
      }[];
      evolutionCandidates?: EvolutionCandidate[];
    }>(`/api/saves/${encodeURIComponent(saveId)}/pokemon/${encodeURIComponent(uid)}/moves`),
  setPartyLead: (saveId: string, uid: string) =>
    req<{ save: GameSave }>(`/api/saves/${encodeURIComponent(saveId)}/party/lead`, {
      method: 'PUT',
      body: JSON.stringify({ uid }),
    }),
  reorderParty: (saveId: string, uids: string[]) =>
    req<{ save: GameSave }>(`/api/saves/${encodeURIComponent(saveId)}/party/reorder`, {
      method: 'PUT',
      body: JSON.stringify({ uids }),
    }),
  evolvePokemon: (saveId: string, uid: string, payload?: { targetSpeciesId?: string; itemId?: string }) =>
    req<{
      save: GameSave;
      evolution: {
        ok: boolean;
        oldSpeciesId: string;
        oldNameCn: string;
        newSpeciesId: string;
        newNameCn: string;
        oldAbilityCn: string;
        newAbilityCn: string;
        oldMaxHp: number;
        newMaxHp: number;
        newlyLearnedMoves: string[];
        newlyLearnedMovesCn: string[];
        consumedItemCn?: string;
      };
      newlyUnlockedMedals?: { id: string; nameCn: string }[];
    }>(`/api/saves/${encodeURIComponent(saveId)}/pokemon/${encodeURIComponent(uid)}/evolve`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),
  getBagTmEligibility: (saveId: string, itemId: string) =>
    req<{
      itemId: string;
      moveId: string;
      moveNameCn: string;
      moveType: string;
      moveTypeCn: string;
      basePower: number;
      categoryCn: string;
      isPermanent: boolean;
      party: Array<{
        uid: string;
        canLearn: boolean;
        alreadyLearned: boolean;
        compatible: boolean;
        statusLabel: string;
        origMethodsCn: string[];
      }>;
    }>(`/api/saves/${encodeURIComponent(saveId)}/bag/tm-eligibility?itemId=${encodeURIComponent(itemId)}`),
  useBagItem: (
    saveId: string,
    payload: { itemId: string; targetUid?: string; targetSpeciesId?: string; statKey?: StatKey },
  ) =>
    req<{
      save: GameSave;
      message: string;
      canEvolve?: boolean;
      evolution?: {
        ok: boolean;
        oldNameCn: string;
        newNameCn: string;
        newAbilityCn: string;
        oldMaxHp: number;
        newMaxHp: number;
        newlyLearnedMovesCn: string[];
      };
      newlyUnlockedMedals?: { id: string; nameCn: string }[];
    }>(`/api/saves/${encodeURIComponent(saveId)}/bag/use`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  undoPendingSideEvent: (saveId: string, eventId?: string) =>
    req<{ save: GameSave; message: string }>(`/api/saves/${encodeURIComponent(saveId)}/side-events/undo`, {
      method: 'POST',
      body: JSON.stringify({ eventId }),
    }),
  cookBerryPoffin: (saveId: string, payload: { berryKeys: string[]; targetUid: string }) =>
    req<{
      save: GameSave;
      message: string;
      poffinName: string;
      roll: number;
      gradeLabel: string;
      ivBoosts: Partial<Record<StatKey, number>>;
      happinessGain: number;
    }>(`/api/saves/${encodeURIComponent(saveId)}/poffin/cook`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  organizeSaveBag: (saveId: string, useAi = true) =>
    req<{
      save: GameSave;
      message: string;
      mergedItemsCount: number;
      archivedQuestsCount: number;
      aiMapped?: Record<string, string>;
    }>(`/api/saves/${encodeURIComponent(saveId)}/organize-bag`, {
      method: 'POST',
      body: JSON.stringify({ useAi }),
    }),
  pickPendingAuraChoice: (saveId: string, payload: { choiceId?: string; dismiss?: boolean }) =>
    req<{ save: GameSave; message: string }>(`/api/saves/${encodeURIComponent(saveId)}/aura-choices/pick`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  setPokemonPartnerFocus: (saveId: string, uid: string, partnerFocus: StatKey[]) =>
    req<{ save: GameSave }>(
      `/api/saves/${encodeURIComponent(saveId)}/pokemon/${encodeURIComponent(uid)}/partner-focus`,
      {
        method: 'PUT',
        body: JSON.stringify({ partnerFocus }),
      },
    ),
  completeSaveQuest: (saveId: string, payload: { kind: 'side' | 'legend'; questText: string; mode?: 'complete' | 'dismiss' }) =>
    req<{ save: GameSave; message: string }>(`/api/saves/${encodeURIComponent(saveId)}/quests/complete`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  manageSaveRival: (
    saveId: string,
    payload: { action: 'upsert' | 'remove'; rival?: Partial<RivalEntry>; rivalId?: string },
  ) =>
    req<{ save: GameSave; rivals: RivalEntry[] }>(`/api/saves/${encodeURIComponent(saveId)}/rivals`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  manageOfficialDuty: (
    saveId: string,
    payload: {
      action: 'configure' | 'promote' | 'generate_challenger' | 'claim_stipend';
      duty?: Partial<OfficialTrainerDutyState>;
    },
  ) =>
    req<{
      save: GameSave;
      message: string;
      challengerBattlePayload?: Record<string, unknown>;
    }>(`/api/saves/${encodeURIComponent(saveId)}/official-duty`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  equipPokemonItem: (saveId: string, uid: string, itemId: string) =>
    req<{ save: GameSave; message: string }>(
      `/api/saves/${encodeURIComponent(saveId)}/pokemon/${encodeURIComponent(uid)}/item`,
      {
        method: 'PUT',
        body: JSON.stringify({ itemId }),
      },
    ),
  depositToBox: (saveId: string, uid: string, boxIndex?: number, boxSlot?: number) =>
    req<{ save: GameSave }>(`/api/saves/${encodeURIComponent(saveId)}/box/deposit`, {
      method: 'POST',
      body: JSON.stringify({ uid, boxIndex, boxSlot }),
    }),
  withdrawFromBox: (saveId: string, uid: string) =>
    req<{ save: GameSave }>(`/api/saves/${encodeURIComponent(saveId)}/box/withdraw`, {
      method: 'POST',
      body: JSON.stringify({ uid }),
    }),
  swapPartyAndBox: (saveId: string, partyUid: string, boxUid: string) =>
    req<{ save: GameSave }>(`/api/saves/${encodeURIComponent(saveId)}/box/swap`, {
      method: 'POST',
      body: JSON.stringify({ partyUid, boxUid }),
    }),
  moveBoxPokemon: (saveId: string, uid: string, targetBoxIndex: number, targetSlot: number) =>
    req<{ save: GameSave }>(`/api/saves/${encodeURIComponent(saveId)}/box/move`, {
      method: 'POST',
      body: JSON.stringify({ uid, targetBoxIndex, targetSlot }),
    }),
  updateBoxMeta: (saveId: string, payload: { boxNames?: string[]; uid?: string; boxNote?: string }) =>
    req<{ save: GameSave }>(`/api/saves/${encodeURIComponent(saveId)}/box/meta`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  releaseBoxPokemon: (saveId: string, uid: string) =>
    req<{ save: GameSave; returnedItemCn?: string }>(`/api/saves/${encodeURIComponent(saveId)}/box/${encodeURIComponent(uid)}`, {
      method: 'DELETE',
    }),
  deleteStoryMessage: (saveId: string, msgId: string, truncateFrom = false) =>
    req<{ save: GameSave }>(
      `/api/saves/${encodeURIComponent(saveId)}/messages/${encodeURIComponent(msgId)}${truncateFrom ? '?truncateFrom=true' : ''}`,
      {
        method: 'DELETE',
      },
    ),
  editStoryMessage: (saveId: string, msgId: string, content: string) =>
    req<{ save: GameSave; message: ParsedStoryMessage }>(
      `/api/saves/${encodeURIComponent(saveId)}/messages/${encodeURIComponent(msgId)}`,
      { method: 'PATCH', body: JSON.stringify({ content }) },
    ),
  getStoryChapters: (saveId: string) =>
    req<{
      chapters: StoryChapterSummary[];
      status: {
        totalAssistantTurns: number;
        summaryWindowTurns: number;
        batchTurns: number;
        coveredUntilTurn: number;
        olderTurnsCount: number;
        uncoveredOlderCount: number;
        uncoveredTotalCount: number;
        shouldAutoTrigger: boolean;
        isSummarizing: boolean;
        mode: string;
        effectiveModel: string | null;
      };
    }>(`/api/saves/${encodeURIComponent(saveId)}/story-chapters`),
  generateStoryChapter: (saveId: string, includeRecentWindow = true) =>
    req<{
      save: GameSave;
      chapter: StoryChapterSummary;
      status: any;
    }>(`/api/saves/${encodeURIComponent(saveId)}/story-chapters/generate`, {
      method: 'POST',
      body: JSON.stringify({ includeRecentWindow }),
    }),
  updateStoryChapter: (saveId: string, chapterId: string, payload: { title: string; content: string }) =>
    req<{ save: GameSave; chapter: StoryChapterSummary; status: any }>(
      `/api/saves/${encodeURIComponent(saveId)}/story-chapters/${encodeURIComponent(chapterId)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
    ),
  deleteStoryChapter: (saveId: string, chapterId: string) =>
    req<{ save: GameSave; status: any }>(
      `/api/saves/${encodeURIComponent(saveId)}/story-chapters/${encodeURIComponent(chapterId)}`,
      { method: 'DELETE' },
    ),
  updatePokemonMoves: (saveId: string, uid: string, moves: string[]) =>
    req<{ save: GameSave; activeMoves: string[]; learnedMoves: string[] }>(
      `/api/saves/${encodeURIComponent(saveId)}/pokemon/${encodeURIComponent(uid)}/moves`,
      { method: 'PUT', body: JSON.stringify({ moves }) },
    ),
  scanNearbyPokemon: (saveId: string) =>
    req<{ save: GameSave; nearbyPokemon: any[] }>(
      `/api/saves/${encodeURIComponent(saveId)}/nearby-pokemon/scan`,
      { method: 'POST' },
    ),
  getCheatItemPresets: () =>
    req<{
      items: {
        key: string;
        nameCn: string;
        category: 'ball' | 'medicine' | 'status' | 'key' | 'shop_item' | 'stone' | 'berry' | 'tm';
        descCn: string;
        iconItemId?: string;
      }[];
    }>('/api/cheat/item-presets'),
  cheatUpdatePokemon: (
    saveId: string,
    body: {
      uid: string;
      location: 'party' | 'box';
      action?: 'update' | 'move' | 'delete' | 'full_heal';
      patch?: Partial<PokemonInstance>;
    },
  ) =>
    req<{ save: GameSave; pokemon?: PokemonInstance; calculatedStats?: any }>(
      `/api/saves/${encodeURIComponent(saveId)}/cheat/pokemon`,
      { method: 'PUT', body: JSON.stringify(body) },
    ),
  cheatUpdateTrainer: (saveId: string, body: Record<string, unknown>) =>
    req<{ save: GameSave }>(`/api/saves/${encodeURIComponent(saveId)}/cheat/trainer`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  cheatSaveRules: (saveId: string, rules: CustomRuleEntry[], syncToLibrary = true) =>
    req<{ save: GameSave; rules: CustomRuleEntry[]; library?: CustomRuleEntry[] }>(
      `/api/saves/${encodeURIComponent(saveId)}/cheat/rules`,
      { method: 'PUT', body: JSON.stringify({ rules, syncToLibrary }) },
    ),
  getCustomRulesLibrary: () =>
    req<{ rules: CustomRuleEntry[] }>('/api/cheat/rules-library'),
  saveCustomRulesLibrary: (rules: CustomRuleEntry[]) =>
    req<{ rules: CustomRuleEntry[] }>('/api/cheat/rules-library', {
      method: 'PUT',
      body: JSON.stringify({ rules }),
    }),

  // Pokedex Search & Encyclopedia APIs
  getPokedexMeta: () =>
    req<{
      regions: { name: string; count: number }[];
      totalSpeciesWithForms: number;
      movesCount: number;
      abilitiesCount: number;
      itemsCount: number;
    }>('/api/pokedex/meta'),
  searchPokedex: (params: {
    q?: string;
    type?: string;
    gen?: number;
    region?: string;
    collection?: 'all' | 'caught' | 'seen' | 'unknown';
    saveId?: string;
    baseOnly?: boolean;
    offset?: number;
    limit?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.type) sp.set('type', params.type);
    if (params.gen) sp.set('gen', String(params.gen));
    if (params.region) sp.set('region', params.region);
    if (params.collection && params.collection !== 'all') sp.set('collection', params.collection);
    if (params.saveId) sp.set('saveId', params.saveId);
    if (params.baseOnly) sp.set('baseOnly', 'true');
    if (params.offset) sp.set('offset', String(params.offset));
    if (params.limit) sp.set('limit', String(params.limit));
    return req<{
      total: number;
      region: string;
      regionTotal: number;
      caughtCount: number;
      seenCount: number;
      items: PokedexSpecies[];
    }>(`/api/pokedex/species?${sp.toString()}`);
  },
  getSpeciesDetail: (id: string) => req<any>(`/api/pokedex/species/${encodeURIComponent(id)}`),
  searchMoves: (q: string, limit = 60, opts?: { type?: string; category?: string; offset?: number }) => {
    const sp = new URLSearchParams({ q, limit: String(limit) });
    if (opts?.type) sp.set('type', opts.type);
    if (opts?.category) sp.set('category', opts.category);
    if (opts?.offset) sp.set('offset', String(opts.offset));
    return req<{ total: number; items: PokedexMove[] }>(`/api/pokedex/moves?${sp.toString()}`);
  },
  searchAbilities: (q: string, limit = 60, offset = 0) =>
    req<{ total: number; items: PokedexAbility[] }>(
      `/api/pokedex/abilities?q=${encodeURIComponent(q)}&limit=${limit}&offset=${offset}`,
    ),
  searchItems: (q: string, limit = 60, opts?: { kind?: string; offset?: number }) => {
    const sp = new URLSearchParams({ q, limit: String(limit) });
    if (opts?.kind) sp.set('kind', opts.kind);
    if (opts?.offset) sp.set('offset', String(opts.offset));
    return req<{
      total: number;
      items: (PokedexItem & {
        locationHintCn?: string;
        isTm?: boolean;
        isPermanentTm?: boolean;
        moveId?: string;
        moveType?: string;
        moveTypeCn?: string;
        moveCategory?: string;
        moveCategoryCn?: string;
        basePower?: number;
        accuracy?: number | true;
        pp?: number;
      })[];
    }>(`/api/pokedex/items?${sp.toString()}`);
  },
  getMoveLearners: (moveId: string, saveId?: string) =>
    req<{
      move: PokedexMove;
      totalLearners: number;
      isPermanentTm: boolean;
      learners: {
        id: string;
        num: number;
        name: string;
        nameCn: string;
        types: string[];
        forme?: string;
        methods: string[];
        level?: number;
        methodLabelsCn: string[];
      }[];
      ownedLearners: {
        uid: string;
        speciesId: string;
        speciesNum?: number;
        nameCn: string;
        nickname?: string;
        level: number;
        inBox: boolean;
        alreadyLearned: boolean;
        methodLabelsCn: string[];
      }[];
    }>(`/api/pokedex/moves/${encodeURIComponent(moveId)}/learners${saveId ? `?saveId=${encodeURIComponent(saveId)}` : ''}`),
  getItemMeta: () =>
    req<{
      categories: Record<string, string>;
      cnToSlug: Record<string, string>;
      moveTypeByCn: Record<string, string>;
    }>('/api/pokedex/item-meta'),
  getWorldMaps: () =>
    req<{
      maps: {
        name: string;
        img: string;
        towns?: { name: string; alias?: string; x: number; y: number }[];
        roads?: { name: string; alias?: string; x: number; y: number }[];
        specials?: { name: string; alias?: string; x: number; y: number }[];
        islands?: {
          name: string;
          img?: string;
          x: number;
          y: number;
          towns?: { name: string; alias?: string; x: number; y: number }[];
          roads?: { name: string; alias?: string; x: number; y: number }[];
          specials?: { name: string; alias?: string; x: number; y: number }[];
        }[];
      }[];
      regions: Record<string, string>;
    }>('/api/world/maps'),
  getWorldOverview: () => req<any>('/api/world/overview'),

  // Battle
  startBattle: (payload: Record<string, unknown>) =>
    req<BattleSnapshot>('/api/battle/start', { method: 'POST', body: JSON.stringify(payload) }),
  battleAction: (battleId: string, action: BattlePlayerAction & { saveId?: string }) =>
    req<BattleSnapshot>(`/api/battle/${encodeURIComponent(battleId)}/action`, {
      method: 'POST',
      body: JSON.stringify(action),
    }),
  setBattleDifficulty: (battleId: string, difficulty: BattleAiDifficulty) =>
    req<BattleSnapshot>(`/api/battle/${encodeURIComponent(battleId)}/difficulty`, {
      method: 'PUT',
      body: JSON.stringify({ difficulty }),
    }),
  setBattleDifficultyMode: (battleId: string, difficultyMode: 'easy' | 'normal' | 'hard') =>
    req<BattleSnapshot>(`/api/battle/${encodeURIComponent(battleId)}/difficulty`, {
      method: 'PUT',
      body: JSON.stringify({ difficultyMode }),
    }),
  postBattleCatch: (
    saveId: string,
    payload: { ballId: string; opponentIndex?: number; battleId?: string },
  ) =>
    req<{
      ok: boolean;
      caught: boolean;
      destination?: 'party' | 'box';
      ballId: string;
      ballCn: string;
      targetNameCn: string;
      pokemon?: PokemonInstance;
      message: string;
      save: GameSave;
      summary: GameSave['lastBattleSummary'];
      bagItems: Record<string, number>;
    }>(`/api/saves/${encodeURIComponent(saveId)}/post-battle-catch`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  setPostBattleAction: (saveId: string, playerPostAction: string) =>
    req<{ save: GameSave; summary: GameSave['lastBattleSummary'] }>(
      `/api/saves/${encodeURIComponent(saveId)}/post-battle-action`,
      {
        method: 'PATCH',
        body: JSON.stringify({ playerPostAction }),
      },
    ),
  getBattleAiEngines: () =>
    req<{ engines: BattleAiEngineInfo[]; activeEngineId: string }>('/api/battle/ai-engines'),
  setBattleAiEngine: (battleId: string, engineId: string) =>
    req<BattleSnapshot>(`/api/battle/${encodeURIComponent(battleId)}/ai-engine`, {
      method: 'PUT',
      body: JSON.stringify({ engineId }),
    }),
  closeBattle: (battleId: string) =>
    req<{ ok: boolean }>(`/api/battle/${encodeURIComponent(battleId)}/close`, { method: 'POST' }),

  // DIY / DLC Workshop Registry
  getDiyRegistry: () => req<DiyRegistryData>('/api/diy/registry'),
  saveDiyCharacter: (entry: Partial<DiyCharacterEntry>) =>
    req<{ registry: DiyRegistryData; entry: DiyCharacterEntry }>('/api/diy/characters', {
      method: 'POST',
      body: JSON.stringify(entry),
    }),
  toggleDiyCharacter: (id: string, enabled: boolean) =>
    req<{ registry: DiyRegistryData }>(`/api/diy/characters/${encodeURIComponent(id)}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),
  deleteDiyCharacter: (id: string) =>
    req<{ registry: DiyRegistryData }>(`/api/diy/characters/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  saveDiySpecies: (entry: Partial<DiySpeciesEntry>) =>
    req<{ registry: DiyRegistryData; entry: DiySpeciesEntry }>('/api/diy/species', {
      method: 'POST',
      body: JSON.stringify(entry),
    }),
  deleteDiySpecies: (id: string) =>
    req<{ registry: DiyRegistryData }>(`/api/diy/species/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  saveDiyMove: (entry: Partial<DiyMoveEntry>) =>
    req<{ registry: DiyRegistryData; entry: DiyMoveEntry }>('/api/diy/moves', {
      method: 'POST',
      body: JSON.stringify(entry),
    }),
  deleteDiyMove: (id: string) =>
    req<{ registry: DiyRegistryData }>(`/api/diy/moves/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  saveDiyAbility: (entry: Partial<DiyAbilityEntry>) =>
    req<{ registry: DiyRegistryData; entry: DiyAbilityEntry }>('/api/diy/abilities', {
      method: 'POST',
      body: JSON.stringify(entry),
    }),
  deleteDiyAbility: (id: string) =>
    req<{ registry: DiyRegistryData }>(`/api/diy/abilities/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  saveDiyItem: (entry: Partial<DiyItemEntry>) =>
    req<{ registry: DiyRegistryData; entry: DiyItemEntry }>('/api/diy/items', {
      method: 'POST',
      body: JSON.stringify(entry),
    }),
  deleteDiyItem: (id: string) =>
    req<{ registry: DiyRegistryData }>(`/api/diy/items/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  parseSillyTavernWorldbook: (rawJson: unknown) =>
    req<{
      entries: { uid: string; comment: string; keys: string[]; content: string; constant: boolean; enabled: boolean }[];
    }>('/api/diy/parse-st-worldbook', {
      method: 'POST',
      body: JSON.stringify(rawJson),
    }),
  importDiyBundle: (bundle: Partial<DiyRegistryData>) =>
    req<{
      registry: DiyRegistryData;
      added: { characters: number; species: number; moves: number; abilities: number; items: number };
    }>('/api/diy/import', { method: 'POST', body: JSON.stringify(bundle) }),

  // Card Phone Suite (小手机)
  getPhoneMeta: () => req<any>('/api/phone/meta'),
  getSavePhone: (saveId: string) =>
    req<{ save: GameSave; phone: SavePhoneData; home: HomeStoredPokemon[] }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone`,
    ),
  phoneShopBuy: (saveId: string, itemId: string, qty: number) =>
    req<{ save: GameSave; totalCost: number }>(`/api/saves/${encodeURIComponent(saveId)}/phone/shop/buy`, {
      method: 'POST',
      body: JSON.stringify({ itemId, qty }),
    }),
  phoneShopRefresh: (saveId: string) =>
    req<{ save: GameSave; shopInventory: any; cost: number; freeUsed: boolean }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone/shop/refresh`,
      { method: 'POST' },
    ),
  phoneShopReprintTm: (saveId: string, moveNameCn: string) =>
    req<{ save: GameSave; message: string }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone/shop/reprint-tm`,
      {
        method: 'POST',
        body: JSON.stringify({ moveNameCn }),
      },
    ),
  phoneTrade: (
    saveId: string,
    payload: { offerUid: string; mode: 'wonder' | 'npc'; npcName?: string },
  ) =>
    req<{ save: GameSave; received: PokemonInstance; message: string }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone/trade`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  phoneExpansionAction: (saveId: string, moduleId: string) =>
    req<{ save: GameSave; message: string; payload?: Record<string, any> }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone/expansion/action`,
      {
        method: 'POST',
        body: JSON.stringify({ moduleId }),
      },
    ),
  phoneShopSell: (saveId: string, bagKey: string, qty: number) =>
    req<{ save: GameSave; earned: number }>(`/api/saves/${encodeURIComponent(saveId)}/phone/shop/sell`, {
      method: 'POST',
      body: JSON.stringify({ bagKey, qty }),
    }),
  phoneHomeUpload: (saveId: string, payload: { source: 'party' | 'box'; uid: string; note?: string }) =>
    req<{ save: GameSave; home: HomeStoredPokemon[] }>(`/api/saves/${encodeURIComponent(saveId)}/phone/home/upload`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  phoneHomeWithdraw: (saveId: string, homeId: string, target: 'party' | 'box') =>
    req<{ save: GameSave; home: HomeStoredPokemon[]; destination: 'party' | 'box'; pokemon: any }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone/home/withdraw`,
      { method: 'POST', body: JSON.stringify({ homeId, target }) },
    ),
  phoneNurseryCheck: (saveId: string, parentAUid: string, parentBUid: string) =>
    req<{ compatible: boolean; reason: string; childNameCn?: string; eggMovesCnPreview?: string[] }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone/nursery/check`,
      { method: 'POST', body: JSON.stringify({ parentAUid, parentBUid }) },
    ),
  phoneNurseryBreed: (
    saveId: string,
    payload: { parentAUid: string; parentBUid: string; useDestinyKnot?: boolean; lockNatureFrom?: 'none' | 'A' | 'B' },
  ) =>
    req<{ save: GameSave; egg: any }>(`/api/saves/${encodeURIComponent(saveId)}/phone/nursery/breed`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  phoneNurseryHatch: (saveId: string, eggId: string, instantBoost = false) =>
    req<{ save: GameSave; child: any; destination: 'party' | 'box' }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone/nursery/hatch`,
      { method: 'POST', body: JSON.stringify({ eggId, instantBoost }) },
    ),
  phonePastureSend: (
    saveId: string,
    payload: { source: 'party' | 'box'; uid: string; biomeId: PastureBiomeId; facilityId: PastureFacilityId },
  ) =>
    req<{ save: GameSave }>(`/api/saves/${encodeURIComponent(saveId)}/phone/pasture/send`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  phonePastureRecall: (saveId: string, uid: string, target: 'party' | 'box') =>
    req<{ save: GameSave; destination: 'party' | 'box' }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone/pasture/recall`,
      { method: 'POST', body: JSON.stringify({ uid, target }) },
    ),
  phonePastureSimulate: (saveId: string) =>
    req<{ save: GameSave; newLogs: number; rewards: string[] }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone/pasture/simulate`,
      { method: 'POST' },
    ),
  phoneForumRefresh: (
    saveId: string,
    forumType: PhoneForumType,
    boardId: PhoneForumBoardId,
    scope: 'all_boards' | 'single' = 'all_boards',
  ) =>
    req<{ save: GameSave; added: any[]; source?: 'ai' | 'fallback'; modelUsed?: string }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone/forum/refresh`,
      {
        method: 'POST',
        body: JSON.stringify({ forumType, boardId, scope }),
      },
    ),
  phoneForumPost: (
    saveId: string,
    payload: { forumType: PhoneForumType; boardId: PhoneForumBoardId; title: string; content: string },
  ) =>
    req<{ save: GameSave; thread: any }>(`/api/saves/${encodeURIComponent(saveId)}/phone/forum/post`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  phoneForumReply: (saveId: string, threadId: string, content: string) =>
    req<{ save: GameSave; thread: any }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone/forum/${encodeURIComponent(threadId)}/reply`,
      { method: 'POST', body: JSON.stringify({ content }) },
    ),
  phoneForumAiReplies: (saveId: string, threadId: string) =>
    req<{ save: GameSave; thread: any; addedCount?: number; source?: 'ai' | 'fallback' }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone/forum/${encodeURIComponent(threadId)}/ai-replies`,
      { method: 'POST' },
    ),
  phoneForumToggleInject: (saveId: string, threadId: string, injectedToStory: boolean) =>
    req<{ save: GameSave; thread: any }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone/forum/${encodeURIComponent(threadId)}/inject`,
      { method: 'PUT', body: JSON.stringify({ injectedToStory }) },
    ),
  phoneAddContact: (saveId: string, payload: { name: string; roleTitle?: string; memories?: string }) =>
    req<{ save: GameSave; contact: any }>(`/api/saves/${encodeURIComponent(saveId)}/phone/contacts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  phoneCreateChat: (saveId: string, payload: { memberIds: string[]; isGroup?: boolean; title?: string }) =>
    req<{ save: GameSave; thread: any }>(`/api/saves/${encodeURIComponent(saveId)}/phone/chats`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  phoneSendChat: (saveId: string, threadId: string, content: string) =>
    req<{ save: GameSave; thread: any }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone/chats/${encodeURIComponent(threadId)}/send`,
      { method: 'POST', body: JSON.stringify({ content }) },
    ),
  phoneChatToggleSync: (saveId: string, threadId: string, syncToStory: boolean) =>
    req<{ save: GameSave; thread: any }>(
      `/api/saves/${encodeURIComponent(saveId)}/phone/chats/${encodeURIComponent(threadId)}/sync`,
      { method: 'PUT', body: JSON.stringify({ syncToStory }) },
    ),

  async streamStoryTurn(
    saveId: string,
    userInput: string,
    handlers: {
      onDice?: (sequence: number[]) => void;
      onThought: (delta: string) => void;
      onText: (delta: string) => void;
      onDone: (data: { save: GameSave; aiMessage: any; newlyUnlockedMedals?: { id: string; nameCn: string; reason: string }[] }) => void;
      onError: (msg: string) => void;
    },
  ) {
    const res = await fetch('/api/story/turn', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ saveId, userInput }),
    });
    if (!res.ok || !res.body) {
      handlers.onError(`请求失败 (${res.status})`);
      return;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let eventName = 'message';
    let receivedTerminal = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) {
          eventName = 'message';
          continue;
        }
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          try {
            const data = JSON.parse(line.slice(5).trim());
            if (eventName === 'dice') handlers.onDice?.(data.sequence || []);
            else if (eventName === 'thought') handlers.onThought(data.delta || '');
            else if (eventName === 'text') handlers.onText(data.delta || '');
            else if (eventName === 'done') {
              receivedTerminal = true;
              handlers.onDone(data);
            } else if (eventName === 'error') {
              receivedTerminal = true;
              handlers.onError(data.message || '未知错误');
            }
          } catch {
            // ignore partial frame
          }
        }
      }
    }
    if (!receivedTerminal) {
      handlers.onError('连接意外中断，请重试（若刚切到后台可先点刷新查看存档是否已保存）');
    }
  },

  async streamRegenerateStoryMessage(
    saveId: string,
    messageId: string,
    handlers: {
      onThought: (delta: string) => void;
      onText: (delta: string) => void;
      onDone: (data: { save: GameSave; aiMessage: any; newlyUnlockedMedals?: { id: string; nameCn: string; reason: string }[] }) => void;
      onError: (msg: string) => void;
    },
  ) {
    const res = await fetch('/api/story/regenerate', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ saveId, messageId }),
    });
    if (!res.ok || !res.body) {
      handlers.onError(`重新生成失败 (${res.status})`);
      return;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let eventName = 'message';
    let receivedTerminal = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) {
          eventName = 'message';
          continue;
        }
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          try {
            const data = JSON.parse(line.slice(5).trim());
            if (eventName === 'thought') handlers.onThought(data.delta || '');
            else if (eventName === 'text') handlers.onText(data.delta || '');
            else if (eventName === 'done') {
              receivedTerminal = true;
              handlers.onDone(data);
            } else if (eventName === 'error') {
              receivedTerminal = true;
              handlers.onError(data.message || '未知错误');
            }
          } catch {
            // ignore partial frame
          }
        }
      }
    }
    if (!receivedTerminal) {
      handlers.onError('连接意外中断，请重试（若刚切到后台可先点刷新查看存档是否已保存）');
    }
  },

  // Rotom BGM Player API
  getBgmPresets: () => req<{ curated: BgmTrack[]; local: BgmTrack[]; localDir: string }>('/api/bgm/presets'),
  searchBgm: (q: string, pokemonOnly = true) =>
    req<BgmSearchResponse>(`/api/bgm/search?q=${encodeURIComponent(q)}&pokemonOnly=${pokemonOnly ? '1' : '0'}`),
  resolveBgm: (payload: BgmResolvePayload) =>
    req<BgmResolveResponse>('/api/bgm/resolve', { method: 'POST', body: JSON.stringify(payload) }),

  // Scene Illustration Studio (NovelAI)
  testNaiConnection: (naiApiKey: string, naiBaseUrl?: string) =>
    req<{ ok: boolean; tierLabel?: string; anlas?: number; message: string }>('/api/illustration/test-nai', {
      method: 'POST',
      body: JSON.stringify({ naiApiKey, naiBaseUrl }),
    }),
  testNaiSample: (payload: {
    illustration?: Partial<StoryIllustrationConfig>;
    prompt?: string;
    styleId?: string;
    width?: number;
    height?: number;
  }) =>
    req<{
      ok: boolean;
      dataUrl: string;
      seed: number;
      width: number;
      height: number;
      model: string;
      styleName: string;
      finalPositivePrompt: string;
      finalNegativePrompt: string;
    }>('/api/illustration/test-sample', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  importScenePreset: (json: unknown, name?: string) =>
    req<{ ok: boolean; presets: SceneDirectorPreset[] }>('/api/illustration/import-scene-preset', {
      method: 'POST',
      body: JSON.stringify({ json, name }),
    }),
  importSceneToolConfig: (json: unknown) =>
    req<{
      ok: boolean;
      toolCallConfig?: SceneToolChannelConfig;
      tailMessagesConfig?: SceneTailMessagesConfig;
    }>('/api/illustration/import-tool-config', {
      method: 'POST',
      body: JSON.stringify({ json }),
    }),
  generateStoryIllustration: (payload: {
    saveId: string;
    messageId: string;
    illustrationId?: string;
    mode?: 'auto' | 'reroll_image' | 'reroll_prompt_and_image';
    customPrompt?: string;
    customNegative?: string;
    captionOverride?: string;
    userExtraRequest?: string;
    styleId?: string;
    width?: number;
    height?: number;
    seed?: number;
  }) =>
    req<{ ok: boolean; save: GameSave; illustration: StoryIllustrationItem; illustrations?: StoryIllustrationItem[] }>(
      '/api/illustration/generate-for-message',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  deleteStoryIllustration: (saveId: string, messageId: string, illId: string) =>
    req<{ ok: boolean; save: GameSave }>(
      `/api/illustration/${encodeURIComponent(saveId)}/${encodeURIComponent(messageId)}/${encodeURIComponent(illId)}`,
      { method: 'DELETE' },
    ),

  // Mobile LAN Share & Dual-End Sync
  getSyncRevision: () =>
    req<{
      revision: number;
      lastNotice: { revision: number; at: string; sourceDevice: string; summaryText: string } | null;
      lanEnabled: boolean;
    }>('/api/sync/revision'),
  getLanStatus: () => req<LanShareStatus>('/api/sync/lan/status'),
  toggleLanShare: (payload: { enabled?: boolean; selectedIp?: string; rotatePin?: boolean }) =>
    req<LanShareStatus>('/api/sync/lan/toggle', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  verifyPairPin: async (pin: string) => {
    const res = await fetch('/api/sync/pair-verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; pairToken?: string; error?: string };
    if (!res.ok || !data.ok || !data.pairToken) {
      throw new Error(data.error || '配对码错误');
    }
    setStoredPairToken(data.pairToken);
    return data;
  },
  exportSyncBundle: (options: Partial<SyncExportOptions>) =>
    req<SyncBundleV1>('/api/sync/export', {
      method: 'POST',
      body: JSON.stringify({ options }),
    }),
  importSyncBundle: (payload: {
    bundle: SyncBundleV1;
    strategy: SyncConflictStrategy;
    applyOptions?: Partial<SyncExportOptions>;
  }) =>
    req<SyncMergeReport>('/api/sync/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  remoteExchangeSync: (payload: {
    remoteUrl: string;
    pin: string;
    strategy: SyncConflictStrategy;
    options: Partial<SyncExportOptions>;
    direction?: 'bidirectional' | 'push_to_remote' | 'pull_from_remote';
  }) =>
    req<{
      ok: boolean;
      direction?: string;
      localReport: SyncMergeReport;
      remoteReport: SyncMergeReport | null;
    }>('/api/sync/remote-exchange', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Same-floor multi-branch swipe switcher
  swipeStoryMessage: (saveId: string, msgId: string, payload: { index?: number; delta?: number }) =>
    req<{ save: GameSave; message: ParsedStoryMessage; activeSwipeIndex: number }>(
      `/api/saves/${encodeURIComponent(saveId)}/messages/${encodeURIComponent(msgId)}/swipe`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  // Diagnostics, trace report & corrupted save recovery
  getDiagnosticsSummary: () =>
    req<{
      traces: ModelTraceRecord[];
      storageHealth: {
        healthyCount: number;
        corruptedFiles: Array<{ fileName: string; error: string; sizeBytes: number }>;
        backupCount: number;
      };
      backups: Array<{ fileName: string; sizeBytes: number; mtime: string }>;
    }>('/api/diagnostics/summary'),
  getDiagnosticsReport: () => req<{ markdown: string }>('/api/diagnostics/report'),
  clearDiagnosticsTraces: () =>
    req<{ ok: boolean }>('/api/diagnostics/clear', { method: 'POST' }),
  getCorruptedSaveRawUrl: (fileName: string) =>
    `/api/saves/corrupted/${encodeURIComponent(fileName)}/raw`,
  restoreSaveBackup: (fileName: string) =>
    req<{ ok: boolean; save: GameSave; saves: SaveSummary[] }>('/api/saves/backups/restore', {
      method: 'POST',
      body: JSON.stringify({ fileName }),
    }),

  // Character visual anchor compression for consistent illustrations
  compressAppearance: (payload: {
    name: string;
    gender?: string;
    description: string;
    outfit?: string;
  }) =>
    req<{ ok: boolean; visualAnchor: string }>('/api/illustration/compress-appearance', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
