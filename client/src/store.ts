import { create } from 'zustand';
import type { BattleSnapshot, GameSave, StoryPresetPack, UiTheme, UserPersonaProfile } from '@shared/types';
import { DEFAULT_AI_CONFIG, DEFAULT_AI_PROFILES, DEFAULT_JUDGE_AI_CONFIG, DEFAULT_UTAHA_PRESET } from '@shared/constants';
import { api, type AppConfig, type BgmTrack, type SaveSummary } from './api';

export type ActiveTab = 'opening' | 'story' | 'battle' | 'pokedex' | 'world' | 'settings';

export interface BgmPlayRequest {
  query?: string;
  track?: BgmTrack;
  auto?: boolean;
  seq: number;
}

interface AppStore {
  tab: ActiveTab;
  config: AppConfig;
  presetPacks: StoryPresetPack[];
  personas: UserPersonaProfile[];
  activePersonaId: string;
  saves: SaveSummary[];
  currentSave: GameSave | null;
  pendingOpeningPrompt: string | null;
  pendingStoryDraft: string | null;
  battle: BattleSnapshot | null;
  worldData: any | null;
  loading: boolean;
  toast: string | null;
  bgmRequest: BgmPlayRequest | null;

  setTab: (tab: ActiveTab) => void;
  showToast: (msg: string) => void;
  requestBgm: (query: string, opts?: { auto?: boolean }) => void;
  requestBgmTrack: (track: BgmTrack) => void;
  clearBgmRequest: () => void;
  init: () => Promise<void>;
  setTheme: (theme: UiTheme) => Promise<void>;
  updateConfig: (patch: Partial<AppConfig>) => Promise<AppConfig>;
  refreshPresets: () => Promise<void>;
  refreshPersonas: () => Promise<void>;
  loadSave: (id: string) => Promise<void>;
  refreshSaves: () => Promise<void>;
  setCurrentSave: (save: GameSave | null) => void;
  setPendingOpeningPrompt: (text: string | null) => void;
  setPendingStoryDraft: (text: string | null) => void;
  setBattle: (snap: BattleSnapshot | null) => void;
  startQuickBattle: (payload: Record<string, unknown>) => Promise<void>;
}

export const useAppStore = create<AppStore>((set, get) => ({
  tab: 'opening',
  config: {
    theme: 'modern',
    cheatMode: false,
    battleAiMode: 'auto',
    battleAiEngineId: 'builtin_tactical_v2',
    activeProvider: 'openai',
    ai: DEFAULT_AI_CONFIG,
    aiProfiles: DEFAULT_AI_PROFILES,
    judgeAi: DEFAULT_JUDGE_AI_CONFIG,
    defaultUserPersona: '',
    activePresetId: 'utaha_pokemon_v2',
    utaha: DEFAULT_UTAHA_PRESET,
  },
  presetPacks: [],
  personas: [],
  activePersonaId: '',
  saves: [],
  currentSave: null,
  pendingOpeningPrompt: null,
  pendingStoryDraft: null,
  battle: null,
  worldData: null,
  loading: true,
  toast: null,
  bgmRequest: null,

  setTab: tab => set({ tab }),
  requestBgm: (query, opts) =>
    set({ bgmRequest: { query, auto: opts?.auto, seq: Date.now() + Math.random() } }),
  requestBgmTrack: track =>
    set({ bgmRequest: { track, seq: Date.now() + Math.random() } }),
  clearBgmRequest: () => set({ bgmRequest: null }),

  showToast: msg => {
    set({ toast: msg });
    setTimeout(() => {
      if (get().toast === msg) set({ toast: null });
    }, 3200);
  },

  init: async () => {
    try {
      const [config, saves, worldData, presetRes, personaRes] = await Promise.all([
        api.getConfig(),
        api.listSaves(),
        api.getWorldOverview(),
        api.listPresets(),
        api.listPersonas(),
      ]);
      let currentSave: GameSave | null = null;
      let initialTab: ActiveTab = 'opening';
      if (saves.length > 0) {
        currentSave = await api.getSave(saves[0].id);
        initialTab = 'story';
      }
      set({
        config,
        saves,
        currentSave,
        worldData,
        presetPacks: presetRes.packs,
        personas: personaRes.personas,
        activePersonaId: personaRes.activePersonaId,
        tab: initialTab,
        loading: false,
      });
    } catch (err: any) {
      console.error('Init failed:', err);
      set({ loading: false, toast: `初始化失败：${err?.message || err}` });
    }
  },

  setTheme: async theme => {
    const next = await api.saveConfig({ theme });
    set({ config: next });
  },

  updateConfig: async patch => {
    const next = await api.saveConfig(patch);
    set({ config: next });
    return next;
  },

  refreshPresets: async () => {
    const res = await api.listPresets();
    set(s => ({
      presetPacks: res.packs,
      config: { ...s.config, activePresetId: res.activePresetId },
    }));
  },

  refreshPersonas: async () => {
    const res = await api.listPersonas();
    set({ personas: res.personas, activePersonaId: res.activePersonaId });
  },

  loadSave: async id => {
    const save = await api.getSave(id);
    set({ currentSave: save, battle: null, tab: 'story' });
  },

  refreshSaves: async () => {
    const saves = await api.listSaves();
    set({ saves });
  },

  setCurrentSave: save => set({ currentSave: save }),
  setPendingOpeningPrompt: text => set({ pendingOpeningPrompt: text }),
  setPendingStoryDraft: text => set({ pendingStoryDraft: text }),
  setBattle: snap => set({ battle: snap }),

  startQuickBattle: async payload => {
    const saveId = get().currentSave?.id;
    const snap = await api.startBattle({ saveId, ...payload });
    set({ battle: snap, tab: 'battle' });
  },
}));
