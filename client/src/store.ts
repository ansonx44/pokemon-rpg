import { create } from 'zustand';
import type { BattleSnapshot, CustomUiConfig, CustomUiSavedSlot, GameSave, PokemonSpriteStyle, StoryPresetPack, UiTheme, UiThemeMode, UserPersonaProfile } from '@shared/types';
import { DEFAULT_AI_CONFIG, DEFAULT_AI_PROFILES, DEFAULT_ILLUSTRATION_CONFIG, DEFAULT_JUDGE_AI_CONFIG, DEFAULT_UTAHA_PRESET } from '@shared/constants';
import {
  DEFAULT_SPRITE_SCALE,
  DEFAULT_SPRITE_STYLE,
  DEFAULT_STORY_FONT_SIZE,
  DEFAULT_UI_THEME,
  DEFAULT_UI_THEME_MODE,
  normalizeSpriteScale,
  normalizeStoryFontSize,
} from '@shared/ui-themes';
import { api, type AppConfig, type BgmTrack, type SaveSummary } from './api';

export type ActiveTab = 'opening' | 'story' | 'battle' | 'pokedex' | 'world' | 'worldbook' | 'ui' | 'settings';
export type SettingsSubTab = 'ai' | 'illustration' | 'presets' | 'saves' | 'personas' | 'mobile';

export interface BgmPlayRequest {
  query?: string;
  track?: BgmTrack;
  region?: string;
  location?: string;
  time?: string;
  battleKind?: string;
  pokemonOnly?: boolean;
  auto?: boolean;
  seq: number;
}

interface AppStore {
  tab: ActiveTab;
  settingsSubTab: SettingsSubTab;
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
  setSettingsSubTab: (sub: SettingsSubTab) => void;
  showToast: (msg: string) => void;
  requestBgm: (
    query: string,
    opts?: { auto?: boolean; region?: string; location?: string; time?: string; battleKind?: string; pokemonOnly?: boolean },
  ) => void;
  requestBgmTrack: (track: BgmTrack) => void;
  clearBgmRequest: () => void;
  init: () => Promise<void>;
  setTheme: (theme: UiTheme) => Promise<void>;
  setThemeMode: (themeMode: UiThemeMode) => Promise<void>;
  setSpriteStyle: (spriteStyle: PokemonSpriteStyle) => Promise<void>;
  setSpriteScale: (scale: number, opts?: { persist?: boolean }) => Promise<void>;
  setStoryFontSize: (size: number, opts?: { persist?: boolean }) => Promise<void>;
  setBgmPlayerEnabled: (enabled: boolean) => Promise<void>;
  setCustomUi: (customUi: CustomUiConfig) => Promise<void>;
  saveCustomUiSlots: (slots: CustomUiSavedSlot[]) => Promise<void>;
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
  settingsSubTab: 'ai',
  config: {
    theme: DEFAULT_UI_THEME,
    themeMode: DEFAULT_UI_THEME_MODE,
    spriteStyle: DEFAULT_SPRITE_STYLE,
    spriteScale: DEFAULT_SPRITE_SCALE,
    storyFontSize: DEFAULT_STORY_FONT_SIZE,
    bgmPlayerEnabled: true,
    cheatMode: false,
    battleAiMode: 'auto',
    battleAiEngineId: 'builtin_tactical_v2',
    activeProvider: 'openai',
    ai: DEFAULT_AI_CONFIG,
    aiProfiles: DEFAULT_AI_PROFILES,
    judgeAi: DEFAULT_JUDGE_AI_CONFIG,
    illustration: DEFAULT_ILLUSTRATION_CONFIG,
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
  setSettingsSubTab: settingsSubTab => set({ settingsSubTab }),
  requestBgm: (query, opts) => {
    if (get().config.bgmPlayerEnabled === false) return;
    set({
      bgmRequest: {
        query: query || undefined,
        region: opts?.region,
        location: opts?.location,
        time: opts?.time,
        battleKind: opts?.battleKind,
        pokemonOnly: opts?.pokemonOnly,
        auto: opts?.auto,
        seq: Date.now() + Math.random(),
      },
    });
  },
  requestBgmTrack: track => {
    if (get().config.bgmPlayerEnabled === false) return;
    set({ bgmRequest: { track, seq: Date.now() + Math.random() } });
  },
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
    const curCustom = get().config.customUi;
    const nextCustom = curCustom ? { ...curCustom, enabled: false } : undefined;
    const next = await api.saveConfig({ theme, ...(nextCustom ? { customUi: nextCustom } : {}) });
    set({ config: next });
  },

  setThemeMode: async themeMode => {
    const next = await api.saveConfig({ themeMode });
    set({ config: next });
  },

  setSpriteStyle: async spriteStyle => {
    const next = await api.saveConfig({ spriteStyle });
    set({ config: next });
  },

  setSpriteScale: async (scale, opts) => {
    const clamped = normalizeSpriteScale(scale);
    set(s => ({ config: { ...s.config, spriteScale: clamped } }));
    if (opts?.persist !== false) {
      const next = await api.saveConfig({ spriteScale: clamped });
      set({ config: next });
    }
  },

  setStoryFontSize: async (size, opts) => {
    const clamped = normalizeStoryFontSize(size);
    set(s => ({ config: { ...s.config, storyFontSize: clamped } }));
    if (opts?.persist !== false) {
      const next = await api.saveConfig({ storyFontSize: clamped });
      set({ config: next });
    }
  },

  setBgmPlayerEnabled: async enabled => {
    set(s => ({
      config: { ...s.config, bgmPlayerEnabled: enabled },
      ...(enabled ? {} : { bgmRequest: null }),
    }));
    const next = await api.saveConfig({ bgmPlayerEnabled: enabled });
    set({ config: next });
  },

  setCustomUi: async customUi => {
    const next = await api.saveConfig({ customUi });
    set({ config: next });
  },

  saveCustomUiSlots: async customUiSlots => {
    const next = await api.saveConfig({ customUiSlots });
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
