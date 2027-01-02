import { create } from 'zustand';
import type { AppLanguage, BattleSnapshot, CustomUiConfig, CustomUiSavedSlot, GameSave, PokemonSpriteStyle, StoryPresetPack, StoryReadingPrefs, UiTheme, UiThemeMode, UserPersonaProfile } from '@shared/types';
import { DEFAULT_AI_CONFIG, DEFAULT_AI_PROFILES, DEFAULT_ILLUSTRATION_CONFIG, DEFAULT_JUDGE_AI_CONFIG, DEFAULT_NARRATIVE_STYLE, DEFAULT_SUMMARY_AI_CONFIG } from '@shared/constants';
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
import { useStoryStreamStore } from './storyStreamStore';
import { acquireBackgroundKeepAlive, releaseBackgroundKeepAlive } from './utils/keepAlive';
import { sfx } from './utils/sfx';

export type ActiveTab = 'opening' | 'story' | 'battle' | 'pokedex' | 'world' | 'worldbook' | 'ui' | 'settings';
export type SettingsSubTab = 'ai' | 'illustration' | 'presets' | 'diy' | 'saves' | 'personas' | 'mobile';

export interface StoryGenState {
  streaming: boolean;
  saveId: string | null;
  mode: 'turn' | 'regenerate' | null;
  pendingUserText: string | null;
}

export interface RunIllustrationOpts {
  illustrationId?: string;
  mode?: 'auto' | 'reroll_image' | 'reroll_prompt_and_image';
  customPrompt?: string;
  styleId?: string;
  statusText?: string;
  silentError?: boolean;
}

const EMPTY_STORY_GEN: StoryGenState = {
  streaming: false,
  saveId: null,
  mode: null,
  pendingUserText: null,
};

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
  customAvatars: Record<string, string>;
  saves: SaveSummary[];
  currentSave: GameSave | null;
  pendingOpeningPrompt: string | null;
  pendingStoryDraft: string | null;
  battle: BattleSnapshot | null;
  worldData: any | null;
  loading: boolean;
  toast: string | null;
  bgmRequest: BgmPlayRequest | null;
  storyGen: StoryGenState;
  illLoadingByMsg: Record<string, string>;
  cheatModalOpen: boolean;

  setTab: (tab: ActiveTab) => void;
  setSettingsSubTab: (sub: SettingsSubTab) => void;
  setCheatModalOpen: (open: boolean) => void;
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
  setLanguage: (language: AppLanguage) => Promise<void>;
  setCustomUi: (customUi: CustomUiConfig) => Promise<void>;
  saveCustomUiSlots: (slots: CustomUiSavedSlot[]) => Promise<void>;
  updateReadingPrefs: (patch: Partial<StoryReadingPrefs>) => Promise<void>;
  swipeStoryMessage: (messageId: string, payload: { index?: number; delta?: number }) => Promise<void>;
  updateConfig: (patch: Partial<AppConfig>) => Promise<AppConfig>;
  refreshPresets: () => Promise<void>;
  refreshPersonas: () => Promise<void>;
  refreshCustomAvatars: () => Promise<void>;
  setCustomAvatar: (name: string, dataUrl: string) => Promise<void>;
  deleteCustomAvatar: (name: string) => Promise<void>;
  loadSave: (id: string) => Promise<void>;
  refreshSaves: () => Promise<void>;
  setCurrentSave: (save: GameSave | null) => void;
  setPendingOpeningPrompt: (text: string | null) => void;
  setPendingStoryDraft: (text: string | null) => void;
  setBattle: (snap: BattleSnapshot | null) => void;
  startQuickBattle: (payload: Record<string, unknown>) => Promise<void>;
  sendStoryTurn: (text: string) => Promise<{ ok: boolean; error?: string }>;
  regenerateStoryMessage: (messageId: string) => Promise<{ ok: boolean; error?: string }>;
  runIllustrationForMessage: (saveId: string, messageId: string, opts?: RunIllustrationOpts) => Promise<void>;
  syncCurrentSaveFromServer: () => Promise<void>;
  refreshAfterExternalSync: (notice?: string) => Promise<void>;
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
    language:
      typeof window !== 'undefined' && window.localStorage.getItem('pokemon_rpg_lang') === 'zh-TW'
        ? 'zh-TW'
        : 'zh-CN',
    cheatMode: false,
    battleAiMode: 'normal',
    battleAiEngineId: 'builtin_tactical_v2',
    activeProvider: 'openai',
    ai: DEFAULT_AI_CONFIG,
    aiProfiles: DEFAULT_AI_PROFILES,
    judgeAi: DEFAULT_JUDGE_AI_CONFIG,
    summaryAi: DEFAULT_SUMMARY_AI_CONFIG,
    illustration: DEFAULT_ILLUSTRATION_CONFIG,
    defaultUserPersona: '',
    activePresetId: 'pokemon_chronicle_v1',
    narrativeStyle: DEFAULT_NARRATIVE_STYLE,
    memoryRecallMode: 'hybrid_local',
    contextTokenBudget: 0,
    readingPrefs: {
      enableDialogueCards: true,
      enableAiPolish: false,
      stripNumericLeaks: false,
      enableSceneBackdrop: true,
      immersiveMode: false,
    },
  },
  presetPacks: [],
  personas: [],
  activePersonaId: '',
  customAvatars: {},
  saves: [],
  currentSave: null,
  pendingOpeningPrompt: null,
  pendingStoryDraft: null,
  battle: null,
  worldData: null,
  loading: true,
  toast: null,
  bgmRequest: null,
  storyGen: EMPTY_STORY_GEN,
  illLoadingByMsg: {},
  cheatModalOpen: false,

  setTab: tab => set({ tab }),
  setSettingsSubTab: settingsSubTab => set({ settingsSubTab }),
  setCheatModalOpen: cheatModalOpen => set({ cheatModalOpen }),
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
      const [config, saves, worldData, presetRes, personaRes, customAvatarRes] = await Promise.all([
        api.getConfig(),
        api.listSaves(),
        api.getWorldOverview(),
        api.listPresets(),
        api.listPersonas(),
        api.getCustomAvatars().catch(() => ({ avatars: {} })),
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
        customAvatars: customAvatarRes?.avatars || {},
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

  setLanguage: async language => {
    const lang: AppLanguage = language === 'zh-TW' ? 'zh-TW' : 'zh-CN';
    try {
      window.localStorage.setItem('pokemon_rpg_lang', lang);
    } catch {
      // ignore
    }
    set(s => ({ config: { ...s.config, language: lang } }));
    const next = await api.saveConfig({ language: lang });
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

  updateReadingPrefs: async patch => {
    const cur = get().config.readingPrefs || {
      enableDialogueCards: true,
      enableAiPolish: false,
      stripNumericLeaks: false,
      enableSceneBackdrop: true,
      immersiveMode: false,
    };
    const merged: StoryReadingPrefs = { ...cur, ...patch };
    set(s => ({ config: { ...s.config, readingPrefs: merged } }));
    try {
      const next = await api.saveConfig({ readingPrefs: merged });
      set({ config: next });
    } catch {
      // keep local optimistic prefs
    }
  },

  swipeStoryMessage: async (messageId, payload) => {
    const save = get().currentSave;
    if (!save || get().storyGen.streaming) return;
    try {
      const res = await api.swipeStoryMessage(save.id, messageId, payload);
      set({ currentSave: res.save });
      sfx.play('click');
    } catch (err: any) {
      get().showToast(`切换分支失败：${err?.message || err}`);
    }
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

  refreshCustomAvatars: async () => {
    const res = await api.getCustomAvatars();
    set({ customAvatars: res.avatars || {} });
  },

  setCustomAvatar: async (name, dataUrl) => {
    const res = await api.saveCustomAvatar(name, dataUrl);
    set({ customAvatars: res.avatars || {} });
  },

  deleteCustomAvatar: async name => {
    const res = await api.deleteCustomAvatar(name);
    set({ customAvatars: res.avatars || {} });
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
    try {
      const snap = await api.startBattle({ saveId, ...payload });
      set({ battle: snap, tab: 'battle' });
    } catch (err: any) {
      get().showToast(`无法进入战斗：${err?.message || String(err)}`);
    }
  },

  runIllustrationForMessage: async (saveId, messageId, opts) => {
    const illCfg = get().config.illustration;
    if (!illCfg?.naiApiKey?.trim()) {
      if (!opts?.silentError) {
        get().showToast('请先在【AI与预设 → 剧情插图 (NAI)】填入 NovelAI API Token！');
      }
      return;
    }
    const mode = opts?.mode || 'auto';
    const plannedCount = Math.max(1, Math.min(6, Math.round(illCfg.maxImagesPerTurn || 1)));
    const statusLabel =
      opts?.statusText ||
      (mode === 'reroll_prompt_and_image'
        ? opts?.illustrationId
          ? '正在由独立 LLM 重新构思该张画面并送 NovelAI 重绘……'
          : `正在由独立 LLM 为本楼规划 ${plannedCount} 张剧情插图与挂载点，并依次送 NovelAI 绘制……`
        : '正在通过 NovelAI 绘制剧情插画，请稍候……');

    set(s => ({ illLoadingByMsg: { ...s.illLoadingByMsg, [messageId]: statusLabel } }));
    await acquireBackgroundKeepAlive('宝可梦RPG · 正在绘制剧情插图', 'NovelAI 绘图中，切到后台也会自动保存');
    try {
      const res = await api.generateStoryIllustration({
        saveId,
        messageId,
        illustrationId: opts?.illustrationId,
        mode,
        customPrompt: opts?.customPrompt,
        styleId: opts?.styleId,
      });
      if (get().currentSave?.id === res.save.id) {
        set({ currentSave: res.save });
      }
      if (!opts?.silentError) {
        const cnt = res.illustrations?.length || 1;
        get().showToast(
          cnt > 1
            ? `已生成 ${cnt} 张剧情插图！（${res.illustration.styleName || 'NovelAI'}）`
            : `剧情插图已生成！（${res.illustration.styleName || 'NovelAI'}）`,
        );
      }
    } catch (err: any) {
      get().showToast(`剧情插图失败：${err?.message || err}`);
    } finally {
      set(s => {
        const next = { ...s.illLoadingByMsg };
        delete next[messageId];
        return { illLoadingByMsg: next };
      });
      void releaseBackgroundKeepAlive();
    }
  },

  sendStoryTurn: async rawText => {
    const text = rawText.trim();
    const { currentSave, config, storyGen } = get();
    if (!text || !currentSave || storyGen.streaming) return { ok: false };
    if (!config.ai.apiKey && config.ai.provider !== 'vertex') {
      get().showToast('请先在【AI与预设】页签填写你的 API Key 与模型名！');
      set({ tab: 'settings' });
      return { ok: false, error: '未配置 API Key' };
    }

    const activeSaveId = currentSave.id;
    useStoryStreamStore.getState().resetStream(activeSaveId);
    set({
      storyGen: {
        streaming: true,
        saveId: activeSaveId,
        mode: 'turn',
        pendingUserText: text,
      },
    });
    await acquireBackgroundKeepAlive(
      '宝可梦RPG · AI 正在生成剧情',
      '切到后台或查看其他页面时也会继续生成并自动保存',
    );

    let outcome: { ok: boolean; error?: string } = { ok: true };
    const maybeAutoIll = (updatedSave: GameSave, aiMsg?: any) => {
      const illCfg = get().config.illustration;
      if (!illCfg?.enabled || !illCfg.autoGenerate || !illCfg.naiApiKey?.trim() || !aiMsg?.id) return;
      if (illCfg.promptMode === 'main_llm') {
        const pendingItems = (aiMsg.illustrations || []).filter((i: any) => i.status === 'pending' && i.scenePrompt);
        if (pendingItems.length === 0) return;
        void (async () => {
          for (let i = 0; i < pendingItems.length; i++) {
            const item = pendingItems[i];
            await get().runIllustrationForMessage(updatedSave.id, aiMsg.id, {
              illustrationId: item.id,
              mode: 'auto',
              statusText: `⚡ 正在用主 LLM 场景提示词绘制插图 (${i + 1}/${pendingItems.length})……`,
              silentError: true,
            });
          }
        })();
      } else {
        void get().runIllustrationForMessage(updatedSave.id, aiMsg.id, {
          mode: 'reroll_prompt_and_image',
          statusText: '🧠 独立 LLM 正在挑选本层画面并生成 NovelAI 插画……',
          silentError: true,
        });
      }
    };

    try {
      await api.streamStoryTurn(activeSaveId, text, {
        onThought: delta => useStoryStreamStore.getState().appendThought(delta),
        onText: delta => useStoryStreamStore.getState().appendText(delta),
        onDone: ({ save, aiMessage, newlyUnlockedMedals }) => {
          useStoryStreamStore.getState().clearStream();
          set(s => ({
            currentSave: !s.currentSave || s.currentSave.id === save.id ? save : s.currentSave,
            storyGen: EMPTY_STORY_GEN,
          }));
          if (newlyUnlockedMedals && newlyUnlockedMedals.length > 0) {
            sfx.play('medal');
            get().showToast(`🏆 达成里程碑解锁奖章：${newlyUnlockedMedals.map(m => m.nameCn).join('、')}！`);
          } else if (get().tab !== 'story') {
            get().showToast('✨ 新一幕剧情已在后台生成完成并自动保存！');
          }
          maybeAutoIll(save, aiMessage);
        },
        onError: msg => {
          outcome = { ok: false, error: msg };
          useStoryStreamStore.getState().clearStream();
          set({ storyGen: EMPTY_STORY_GEN });
          get().showToast(`AI 生成失败：${msg}（已为你保留刚才的输入）`);
        },
      });
    } catch (err: any) {
      const msg = err?.message || String(err);
      outcome = { ok: false, error: msg };
      useStoryStreamStore.getState().clearStream();
      set({ storyGen: EMPTY_STORY_GEN });
      get().showToast(`AI 生成失败：${msg}（已为你保留刚才的输入）`);
    } finally {
      useStoryStreamStore.getState().clearStream();
      if (get().storyGen.streaming) {
        set({ storyGen: EMPTY_STORY_GEN });
      }
      void releaseBackgroundKeepAlive();
    }
    return outcome;
  },

  regenerateStoryMessage: async messageId => {
    const { currentSave, config, storyGen } = get();
    if (!currentSave || storyGen.streaming) return { ok: false };
    if (!config.ai.apiKey && config.ai.provider !== 'vertex') {
      get().showToast('请先在【AI与预设】页签填写你的 API Key 与模型名！');
      set({ tab: 'settings' });
      return { ok: false, error: '未配置 API Key' };
    }

    const activeSaveId = currentSave.id;
    useStoryStreamStore.getState().resetStream(activeSaveId);
    set({
      storyGen: {
        streaming: true,
        saveId: activeSaveId,
        mode: 'regenerate',
        pendingUserText: null,
      },
    });
    await acquireBackgroundKeepAlive(
      '宝可梦RPG · AI 正在重新生成剧情',
      '切到后台或查看其他页面时也会继续生成并自动保存',
    );

    let outcome: { ok: boolean; error?: string } = { ok: true };
    const maybeAutoIll = (updatedSave: GameSave, aiMsg?: any) => {
      const illCfg = get().config.illustration;
      if (!illCfg?.enabled || !illCfg.autoGenerate || !illCfg.naiApiKey?.trim() || !aiMsg?.id) return;
      if (illCfg.promptMode === 'main_llm') {
        const pendingItems = (aiMsg.illustrations || []).filter((i: any) => i.status === 'pending' && i.scenePrompt);
        if (pendingItems.length === 0) return;
        void (async () => {
          for (let i = 0; i < pendingItems.length; i++) {
            const item = pendingItems[i];
            await get().runIllustrationForMessage(updatedSave.id, aiMsg.id, {
              illustrationId: item.id,
              mode: 'auto',
              statusText: `⚡ 正在用主 LLM 场景提示词绘制插图 (${i + 1}/${pendingItems.length})……`,
              silentError: true,
            });
          }
        })();
      } else {
        void get().runIllustrationForMessage(updatedSave.id, aiMsg.id, {
          mode: 'reroll_prompt_and_image',
          statusText: '🧠 独立 LLM 正在挑选本层画面并生成 NovelAI 插画……',
          silentError: true,
        });
      }
    };

    try {
      await api.streamRegenerateStoryMessage(activeSaveId, messageId, {
        onThought: delta => useStoryStreamStore.getState().appendThought(delta),
        onText: delta => useStoryStreamStore.getState().appendText(delta),
        onDone: ({ save, aiMessage, newlyUnlockedMedals }) => {
          useStoryStreamStore.getState().clearStream();
          set(s => ({
            currentSave: !s.currentSave || s.currentSave.id === save.id ? save : s.currentSave,
            storyGen: EMPTY_STORY_GEN,
          }));
          if (newlyUnlockedMedals && newlyUnlockedMedals.length > 0) {
            sfx.play('medal');
            get().showToast(`🏆 已重新生成，并解锁奖章：${newlyUnlockedMedals.map(m => m.nameCn).join('、')}！`);
          } else {
            get().showToast('已重新生成该楼剧情！');
          }
          maybeAutoIll(save, aiMessage);
        },
        onError: msg => {
          outcome = { ok: false, error: msg };
          useStoryStreamStore.getState().clearStream();
          set({ storyGen: EMPTY_STORY_GEN });
          get().showToast(`重新生成失败：${msg}`);
        },
      });
    } catch (err: any) {
      const msg = err?.message || String(err);
      outcome = { ok: false, error: msg };
      useStoryStreamStore.getState().clearStream();
      set({ storyGen: EMPTY_STORY_GEN });
      get().showToast(`重新生成失败：${msg}`);
    } finally {
      useStoryStreamStore.getState().clearStream();
      if (get().storyGen.streaming) {
        set({ storyGen: EMPTY_STORY_GEN });
      }
      void releaseBackgroundKeepAlive();
    }
    return outcome;
  },

  syncCurrentSaveFromServer: async () => {
    const { currentSave, storyGen } = get();
    if (!currentSave || storyGen.streaming) return;
    try {
      const latest = await api.getSave(currentSave.id);
      if (latest && latest.id === get().currentSave?.id && !get().storyGen.streaming) {
        set({ currentSave: latest });
      }
    } catch {
      // ignore transient network glitches on wake
    }
  },

  refreshAfterExternalSync: async notice => {
    if (get().storyGen.streaming) return;
    try {
      const [config, saves, presetRes, personaRes, customAvatarRes] = await Promise.all([
        api.getConfig(),
        api.listSaves(),
        api.listPresets(),
        api.listPersonas(),
        api.getCustomAvatars().catch(() => ({ avatars: {} })),
      ]);
      const curId = get().currentSave?.id;
      const targetSaveId =
        curId && saves.some(s => s.id === curId) ? curId : saves[0]?.id || null;
      const nextCurrentSave = targetSaveId
        ? await api.getSave(targetSaveId).catch(() => get().currentSave)
        : null;
      set({
        config,
        saves,
        currentSave: nextCurrentSave,
        presetPacks: presetRes.packs,
        personas: personaRes.personas,
        activePersonaId: personaRes.activePersonaId,
        customAvatars: customAvatarRes?.avatars || {},
      });
      if (notice) {
        get().showToast(notice);
      }
    } catch {
      // ignore transient errors
    }
  },
}));
