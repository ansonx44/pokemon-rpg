import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Swords,
  Send,
  Music,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Heart,
  Shield,
  Coins,
  MapPin,
  Backpack,
  ScrollText,
  Crown,
  Flame,
  Trees,
  RotateCcw,
  Trash2,
  BarChart3,
  Zap,
  Star,
  HardDrive,
  Map as MapIcon,
  Smartphone,
  BookMarked,
  Edit3,
  Save,
  Image as ImageIcon,
  Wrench,
  X,
} from 'lucide-react';
import {
  AURA_HOOK_CATALOG,
  AURA_RANK_SPECS,
  BAG_ITEM_CATALOG,
  BUILTIN_NAI_STYLE_PRESETS,
  DYNAMIC_FIELDS,
  MOVE_TARGET_CN,
  NATURES_CN,
  TYPE_CN,
  TYPE_COLORS,
  evaluateIvPotential,
  formatAuraBreakdown,
  getPartnerTierByCommandLevel,
  getPartnerTierLabelCn,
  isPokemonEntityName,
  normalizeBagItemKey,
  resolveTrainerAuras,
} from '@shared/constants';
import type {
  AuraHookType,
  AuraRank,
  BattleKind,
  BattleStatKey,
  DiyCharacterEntry,
  DynamicFieldId,
  EvolutionCandidate,
  GameSave,
  ParsedStoryMessage,
  PendingBattleTrigger,
  PokedexMove,
  PokemonInstance,
  StatKey,
  StoryChapterSummary,
  StoryIllustrationItem,
} from '@shared/types';
import {
  DEFAULT_STORY_FONT_SIZE,
  MAX_STORY_FONT_SIZE,
  MIN_STORY_FONT_SIZE,
  normalizeStoryFontSize,
} from '@shared/ui-themes';
import { api } from '../api';
import { useAppStore } from '../store';
import { useStoryStreamStore } from '../storyStreamStore';
import { PokemonSprite } from './PokemonSprite';
import { StoryEventProgressCard, StoryOptionsCard, StoryProofreadCard, StorySpecialStatusCard } from './StoryHudWidgets';
import {
  SpeakerAvatarBadge,
  StoryProseBlockView,
  precomputeFloorDialogueSegments,
  splitProseToLogicalBlocks,
} from './StoryProseBlocks';
import {
  formatEnvDateTimeDisplay,
  formatEnvRegionLocationDisplay,
  polishStoryProse,
} from '@shared/prose-polish';
import {
  buildSpeakerRegistry,
  cropAvatarDataUrl,
  getAutoHeadCropDefaults,
  readAvatarFileForCrop,
  resolveSpeakerAvatar,
} from '../utils/speakerAvatars';
import {
  ALL_HONOR_MEDALS,
  BADGE_GALLERY_TABS,
  BADGE_REGION_GROUPS,
  TOTAL_ALL_COLLECTIBLE_BADGES,
  normalizeRegionShortName,
  resolveBadgeCase,
} from '@shared/badges';
import { resolveIdentityUiProfile, type BadgeGalleryCategoryId } from '@shared/identity-ui';
import { BoxModal } from './BoxModal';
import { PhoneModal } from './PhoneModal';
import { BadgeCaseModal, BadgeIcon, HonorMedalIcon } from './BadgeCaseModal';
import { ItemIcon, ensureItemMeta, getItemCategoryCn } from './ItemIcon';
import { ALL_POKEDEX_ITEMS_META, PHONE_EXPANSION_MODULES } from '@shared/items-extra-meta';
import { RegionMapViewer } from './RegionMapViewer';
import { StoryIllustrationCard } from './StoryIllustrationCard';
import { IllustrationGalleryModal } from './IllustrationGalleryModal';
import { PoffinCookingModal } from './PoffinCookingModal';
import { SpriteFramingModal } from './SpriteFramingModal';
import { NpcAvatarModal } from './NpcAvatarModal';
import { sfx } from '../utils/sfx';

function normalizeAnchorForMatch(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[\s「」『』“”"'`【】\[\]()（）《》<>.,，。！？!?;；:：…—\-~·、]/g, '');
}

/**
 * Inline illustration placement engine:
 * Maps each illustration's `<regex>` anchorText onto the best matching prose paragraph
 * (exact substring -> normalized substring -> clause/window fuzzy score -> balanced fallback distribution).
 */
function mapIllustrationsToParagraphs(
  paragraphs: string[],
  items: StoryIllustrationItem[],
  placementMode: 'inline' | 'bottom',
): { byPara: Map<number, StoryIllustrationItem[]>; trailing: StoryIllustrationItem[] } {
  const byPara = new Map<number, StoryIllustrationItem[]>();
  const trailing: StoryIllustrationItem[] = [];
  if (!items || items.length === 0) return { byPara, trailing };
  if (placementMode === 'bottom' || paragraphs.length <= 1) {
    return { byPara, trailing: items };
  }

  const normParas = paragraphs.map(normalizeAnchorForMatch);

  const findBestPara = (anchor?: string): number => {
    const rawAnchor = String(anchor || '').trim();
    if (!rawAnchor) return -1;

    // 1. Direct exact substring match
    for (let i = 0; i < paragraphs.length; i++) {
      if (paragraphs[i].includes(rawAnchor)) return i;
    }

    // 2. Normalized punctuation-free substring match
    const normAnchor = normalizeAnchorForMatch(rawAnchor);
    if (normAnchor.length >= 4) {
      for (let i = 0; i < normParas.length; i++) {
        if (normParas[i].includes(normAnchor)) return i;
      }
    }

    // 3. Clause & sliding-window fuzzy match (handles minor LLM paraphrase/truncation)
    const clauses = rawAnchor
      .split(/[。！？!?;；，,\n…—]+/)
      .map(normalizeAnchorForMatch)
      .filter(c => c.length >= 4);
    const probes = new Set<string>(clauses);
    if (normAnchor.length >= 6) {
      probes.add(normAnchor.slice(0, 10));
      probes.add(normAnchor.slice(-10));
      if (normAnchor.length >= 16) {
        const mid = Math.floor(normAnchor.length / 2);
        probes.add(normAnchor.slice(mid - 5, mid + 5));
      }
    }

    let bestIdx = -1;
    let bestScore = 0;
    for (let i = 0; i < normParas.length; i++) {
      const pNorm = normParas[i];
      if (!pNorm) continue;
      let score = 0;
      for (const probe of probes) {
        if (probe.length >= 4 && pNorm.includes(probe)) {
          score += probe.length;
        }
      }
      // Sliding 4-gram overlap fallback
      if (score === 0 && normAnchor.length >= 6) {
        let hits = 0;
        const step = Math.max(1, Math.floor(normAnchor.length / 12));
        let total = 0;
        for (let k = 0; k <= normAnchor.length - 4; k += step) {
          total++;
          if (pNorm.includes(normAnchor.slice(k, k + 4))) hits++;
        }
        if (total > 0 && hits / total >= 0.4) {
          score = hits * 3;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestScore >= 4 ? bestIdx : -1;
  };

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    let targetIdx = findBestPara(item.anchorText);
    if (targetIdx < 0) {
      if (items.length > 1) {
        // Distribute evenly across prose paragraphs when anchor is missing
        targetIdx = Math.min(
          paragraphs.length - 1,
          Math.max(0, Math.floor(((idx + 1) * paragraphs.length) / (items.length + 1))),
        );
      } else {
        trailing.push(item);
        continue;
      }
    }
    const bucket = byPara.get(targetIdx) || [];
    bucket.push(item);
    byPara.set(targetIdx, bucket);
  }

  return { byPara, trailing };
}

const STAT_META: { key: StatKey; label: string; short: string; color: string }[] = [
  { key: 'hp', label: 'HP', short: 'HP', color: '#22c55e' },
  { key: 'atk', label: '攻击', short: '攻', color: '#f97316' },
  { key: 'def', label: '防御', short: '防', color: '#eab308' },
  { key: 'spa', label: '特攻', short: '特攻', color: '#38bdf8' },
  { key: 'spd', label: '特防', short: '特防', color: '#a855f7' },
  { key: 'spe', label: '速度', short: '速', color: '#ec4899' },
];

const PARTNER_TIER_LABEL: Record<string, string> = {
  none: '普通',
  iv31: '搭档 · 6V 潜力',
  elite: '搭档 · 精英 510',
  gym: '搭档 · 道馆 540',
  e4: '搭档 · 天王 570',
  champion: '搭档 · 冠军 600',
};

const STATUS_BADGE_CN: Record<string, string> = {
  par: '麻痹',
  brn: '灼伤',
  psn: '中毒',
  tox: '剧毒',
  slp: '睡眠',
  frz: '冰冻',
};

type PokemonDetailData = Awaited<ReturnType<typeof api.getPokemonMoves>> & {
  activeIds: string[];
};

function prepareStreamingProseForLiveRender(
  rawStream: string,
  enableDialogueCards: boolean,
): { tpHeader?: string; cleanProse: string } {
  if (!rawStream) return { cleanProse: '' };
  let working = rawStream.replace(/\r\n/g, '\n');

  // Hide half-typed opening `<tp>...` until `</tp>` arrives; once closed, extract as header chip
  let tpHeader: string | undefined;
  const tpClosed = working.match(/^\s*<tp>([\s\S]*?)<\/tp>\s*/i);
  if (tpClosed) {
    tpHeader = tpClosed[1].trim();
    working = working.slice(tpClosed[0].length);
  } else if (/^\s*<tp\b/i.test(working) && !working.includes('</tp>')) {
    return { cleanProse: '' };
  }

  // Truncate trailing structured engine XML tags (including half-typed opening tags at the end of stream)
  const tailTagMatch = working.match(
    /<(?:current_event|progress|state_patch|battle_trigger|special_status|action_options|tl_patch|aura_choices|image_prompt|images)\b/i,
  );
  if (tailTagMatch && typeof tailTagMatch.index === 'number') {
    working = working.slice(0, tailTagMatch.index);
  }
  working = working.replace(/<\/?[a-z_]{0,24}$/i, '');

  // If the currently streaming last line is a fixed-format dialogue line whose closing quote hasn't arrived yet,
  // temporarily close its quote in display copy so the speaker avatar card renders smoothly from character 1!
  if (enableDialogueCards && working) {
    const lines = working.split('\n');
    const lastIdx = lines.length - 1;
    const lastLine = lines[lastIdx];
    const openMatch = lastLine.match(
      /^(\s*(?:\*{1,2})?(?:【[^】]{1,32}】|\[[^\]]{1,32}\])(?:\*{1,2})?\s*[:：]\s*)([“「『"])([^”」』"]*)$/,
    );
    if (openMatch) {
      const openQ = openMatch[2];
      const closeQ = openQ === '“' ? '”' : openQ === '「' ? '」' : openQ === '『' ? '』' : '"';
      lines[lastIdx] = `${openMatch[1]}${openQ}${openMatch[3] || '…'}${closeQ}`;
      working = lines.join('\n');
    }
  }

  return { tpHeader, cleanProse: working.trim() };
}

const StoryStreamingBubble = memo<{
  saveId: string;
  provider: string;
  model: string;
  speakerRegistry: ReturnType<typeof buildSpeakerRegistry>;
  enableDialogueCards: boolean;
  isPixel: boolean;
  onClickSpeakerAvatar?: (speakerName: string) => void;
  onTickScroll: () => void;
}>(({ saveId, provider, model, speakerRegistry, enableDialogueCards, isPixel, onClickSpeakerAvatar, onTickScroll }) => {
  const streamThought = useStoryStreamStore(s => (s.saveId === saveId ? s.streamThought : ''));
  const streamText = useStoryStreamStore(s => (s.saveId === saveId ? s.streamText : ''));

  useEffect(() => {
    onTickScroll();
  }, [streamThought, streamText, onTickScroll]);

  const live = useMemo(
    () => prepareStreamingProseForLiveRender(streamText, enableDialogueCards),
    [streamText, enableDialogueCards],
  );
  const liveBlocks = useMemo(
    () => (live.cleanProse ? splitProseToLogicalBlocks(live.cleanProse) : []),
    [live.cleanProse],
  );
  const liveDialogueMap = useMemo(
    () => (enableDialogueCards && liveBlocks.length > 0 ? precomputeFloorDialogueSegments(liveBlocks, speakerRegistry) : null),
    [enableDialogueCards, liveBlocks, speakerRegistry],
  );

  return (
    <div className="msg-bubble assistant">
      <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 700, marginBottom: 4, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <PokemonSprite speciesId="zoroark" num={571} pixel={isPixel} size={22} />
        <span>✦ 索罗亚克导演正在执笔中……（{provider.toUpperCase()} / {model}）</span>
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
        🛡️ 后台保活运行中：切换页面或切到其他应用也会继续生成并自动保存
      </div>
      {streamThought && (
        <div
          style={{
            fontSize: 12,
            color: 'var(--text-muted)',
            borderLeft: '2px solid var(--border-strong)',
            paddingLeft: 10,
            marginBottom: 10,
            maxHeight: 160,
            overflowY: 'auto',
            whiteSpace: 'pre-wrap',
          }}
        >
          {streamThought}
        </div>
      )}
      {live.tpHeader && (
        <div className="story-tp-chip" style={{ marginBottom: 8 }}>
          📍 {live.tpHeader}
        </div>
      )}
      {liveBlocks.length > 0 ? (
        <div className="msg-prose">
          {liveBlocks.map((block, bIdx) => (
            <StoryProseBlockView
              key={bIdx}
              block={block}
              speakerRegistry={speakerRegistry}
              dialogueSegments={liveDialogueMap?.get(bIdx)}
              enableDialogueCards={enableDialogueCards}
              isPixelSprite={isPixel}
              onClickSpeakerAvatar={onClickSpeakerAvatar}
            />
          ))}
        </div>
      ) : (
        <div className="msg-prose" style={{ whiteSpace: 'pre-wrap', color: 'var(--text-muted)' }}>
          正在连接叙事模型并编排剧情镜头……
        </div>
      )}
    </div>
  );
});

export const StoryView: React.FC = () => {
  const {
    currentSave,
    config,
    updateConfig,
    personas,
    activePersonaId,
    refreshPersonas,
    customAvatars,
    setCustomAvatar,
    deleteCustomAvatar,
    battle,
    setCurrentSave,
    startQuickBattle,
    showToast,
    setTab,
    setSettingsSubTab,
    setCheatModalOpen,
    setStoryFontSize,
    updateReadingPrefs,
    swipeStoryMessage,
    pendingOpeningPrompt,
    setPendingOpeningPrompt,
    pendingStoryDraft,
    setPendingStoryDraft,
    storyGen,
    illLoadingByMsg,
    sendStoryTurn,
    regenerateStoryMessage,
    runIllustrationForMessage,
    syncCurrentSaveFromServer,
  } = useAppStore();
  const [input, setInput] = useState('');
  const [postBattleBannerInput, setPostBattleBannerInput] = useState('');
  const [postCatchBannerBusy, setPostCatchBannerBusy] = useState(false);

  useEffect(() => {
    setPostBattleBannerInput(currentSave?.lastBattleSummary?.playerPostAction || '');
  }, [currentSave?.id, currentSave?.lastBattleSummary?.playerPostAction]);
  const [chronicleModalOpen, setChronicleModalOpen] = useState(false);
  const [chronicleStatus, setChronicleStatus] = useState<{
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
  } | null>(null);
  const [chronicleBusy, setChronicleBusy] = useState(false);
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [chapterTitleDraft, setChapterTitleDraft] = useState('');
  const [chapterContentDraft, setChapterContentDraft] = useState('');

  const refreshChronicleData = useCallback(async () => {
    if (!currentSave?.id) return;
    try {
      const res = await api.getStoryChapters(currentSave.id);
      setChronicleStatus(res.status);
      const localCount = currentSave.storyChapters?.length || 0;
      if (Array.isArray(res.chapters) && res.chapters.length !== localCount) {
        setCurrentSave({
          ...currentSave,
          storyChapters: res.chapters,
        });
      }
    } catch {
      // ignore transient poll failures
    }
  }, [currentSave, setCurrentSave]);

  useEffect(() => {
    if (!currentSave?.id) return;
    void refreshChronicleData();
    // Re-check 6s after a new turn lands so background Sub-LLM auto-summaries appear automatically
    const timer = window.setTimeout(() => {
      void refreshChronicleData();
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [currentSave?.id, currentSave?.messages?.length]);
  const isStreamingThisSave = storyGen.streaming && storyGen.saveId === currentSave?.id;
  const streaming = storyGen.streaming;
  const pendingUserText = isStreamingThisSave ? storyGen.pendingUserText : null;
  const handleStreamTickScroll = useCallback(() => {
    const el = feedRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 220) {
      el.scrollTop = el.scrollHeight;
    }
  }, []);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgDraft, setEditingMsgDraft] = useState('');
  const [savingEditMsg, setSavingEditMsg] = useState(false);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const mapHudTabFromConfig = (raw?: string): 'party' | 'bag' | 'quests' | 'npc' => {
    if (raw === 'bag' || raw === 'quests') return raw;
    if (raw === 'relations' || raw === 'npc') return 'npc';
    return 'party';
  };
  const [hudSubTab, setHudSubTabState] = useState<'party' | 'bag' | 'quests' | 'npc'>(() =>
    mapHudTabFromConfig(config.hudLayoutPrefs?.activeSideTab),
  );
  const [sidePanelCollapsed, setSidePanelCollapsedState] = useState<boolean>(() =>
    Boolean(config.hudLayoutPrefs?.sidePanelCollapsed),
  );
  const [relationsSortBy, setRelationsSortByState] = useState<'affinity_desc' | 'rival_first' | 'name'>(() => {
    const s = config.hudLayoutPrefs?.relationsSortBy;
    return s === 'rival_first' || s === 'name' ? s : 'affinity_desc';
  });
  const [mobileHudOpen, setMobileHudOpen] = useState(false);
  const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>({});
  const [personaModalOpen, setPersonaModalOpen] = useState(false);
  const [personaEditId, setPersonaEditId] = useState('');
  const [personaDraft, setPersonaDraft] = useState('');
  const [auraModalOpen, setAuraModalOpen] = useState(false);
  const [editingAuraId, setEditingAuraId] = useState<string | null>(null);
  const [auraEditTitle, setAuraEditTitle] = useState('');
  const [auraEditRank, setAuraEditRank] = useState<AuraRank>('C');
  const [auraEditDesc, setAuraEditDesc] = useState('');
  const [auraEditHookType, setAuraEditHookType] = useState<AuraHookType>('contact_power_boost');
  const [auraEditHookValue, setAuraEditHookValue] = useState<number>(1.2);
  const [auraEditStats, setAuraEditStats] = useState<BattleStatKey[]>([]);
  const [boxModalOpen, setBoxModalOpen] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [phoneTargetContact, setPhoneTargetContact] = useState<string | undefined>(undefined);
  const [poffinModalOpen, setPoffinModalOpen] = useState(false);
  const [framingTargetMon, setFramingTargetMon] = useState<PokemonInstance | null>(null);
  const [bottleCapStat, setBottleCapStat] = useState<StatKey>('atk');
  const [addingRivalOpen, setAddingRivalOpen] = useState(false);
  const [newRivalName, setNewRivalName] = useState('');
  const [newRivalTitle, setNewRivalTitle] = useState('宿命劲敌');
  const [newRivalStarter, setNewRivalStarter] = useState('路卡利欧');
  const [dutyBusy, setDutyBusy] = useState(false);
  const [radarScanning, setRadarScanning] = useState(false);
  const [radarOpen, setRadarOpenState] = useState<boolean>(() => !config.hudLayoutPrefs?.nearbyRadarCollapsed);

  const persistHudPrefs = (patch: Partial<NonNullable<typeof config.hudLayoutPrefs>>) => {
    const cur = config.hudLayoutPrefs || {};
    void updateConfig({ hudLayoutPrefs: { ...cur, ...patch } });
  };
  const setHudSubTab = (tab: 'party' | 'bag' | 'quests' | 'npc') => {
    setHudSubTabState(tab);
    if (sidePanelCollapsed) {
      setSidePanelCollapsedState(false);
      persistHudPrefs({ activeSideTab: tab === 'npc' ? 'relations' : tab, sidePanelCollapsed: false });
    } else {
      persistHudPrefs({ activeSideTab: tab === 'npc' ? 'relations' : tab });
    }
  };
  const toggleSidePanelCollapsed = () => {
    setSidePanelCollapsedState(prev => {
      const next = !prev;
      persistHudPrefs({ sidePanelCollapsed: next });
      return next;
    });
  };
  const setRadarOpen = (updater: boolean | ((prev: boolean) => boolean)) => {
    setRadarOpenState(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      persistHudPrefs({ nearbyRadarCollapsed: !next });
      return next;
    });
  };
  const setRelationsSortBy = (next: 'affinity_desc' | 'rival_first' | 'name') => {
    setRelationsSortByState(next);
    persistHudPrefs({ relationsSortBy: next });
  };
  const [battleReportExpanded, setBattleReportExpanded] = useState(false);
  const [sideEventsExpanded, setSideEventsExpanded] = useState(false);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [badgeModalOpen, setBadgeModalOpen] = useState(false);
  const [galleryModalOpen, setGalleryModalOpen] = useState(false);
  const [manualBattleOpen, setManualBattleOpen] = useState(false);
  const [manualBattleDraft, setManualBattleDraft] = useState<{
    kind: BattleKind;
    format: 'singles' | 'doubles';
    opponentName: string;
    opponentTitle: string;
    allyName: string;
    speciesText: string;
    level: number;
    fieldId: DynamicFieldId;
    targetInWater: 'auto' | 'yes' | 'no';
    isDarkOrCave: 'auto' | 'yes' | 'no';
  }>({
    kind: 'wild',
    format: 'singles',
    opponentName: '',
    opponentTitle: '',
    allyName: '',
    speciesText: '',
    level: 10,
    fieldId: 'standard',
    targetInWater: 'auto',
    isDarkOrCave: 'auto',
  });
  const openManualBattleModal = (prefill?: Partial<PendingBattleTrigger>) => {
    const partyLevels = (currentSave?.state.party || []).map(p => p.level || 5);
    const avgLv =
      partyLevels.length > 0
        ? Math.max(3, Math.round(partyLevels.reduce((a, b) => a + b, 0) / partyLevels.length))
        : 10;
    const prefillAlly = prefill?.allyName?.trim() || '';
    setManualBattleDraft({
      kind: prefill?.kind || 'wild',
      format: prefill?.format === 'doubles' || Boolean(prefillAlly) ? 'doubles' : 'singles',
      opponentName: prefill?.opponentName || '',
      opponentTitle: prefill?.opponentTitle || '',
      allyName: prefillAlly,
      speciesText: Array.isArray(prefill?.speciesIds) ? prefill!.speciesIds!.join(', ') : '',
      level: Array.isArray(prefill?.levels) && prefill!.levels![0] ? prefill!.levels![0] : avgLv,
      fieldId: prefill?.fieldId || currentSave?.state.environment?.fieldId || 'standard',
      targetInWater:
        prefill?.targetInWater === true ? 'yes' : prefill?.targetInWater === false ? 'no' : 'auto',
      isDarkOrCave:
        prefill?.isDarkOrCave === true ? 'yes' : prefill?.isDarkOrCave === false ? 'no' : 'auto',
    });
    sfx.play('click');
    setManualBattleOpen(true);
  };
  const [hudBadgeView, setHudBadgeView] = useState<string | null>(null);
  const [bagCategoryFilter, setBagCategoryFilter] = useState('全部');
  const [activeBagTmKey, setActiveBagTmKey] = useState<string | null>(null);
  const [bagTmEligibility, setBagTmEligibility] = useState<{
    itemId: string;
    moveNameCn: string;
    moveTypeCn: string;
    basePower: number;
    categoryCn: string;
    isPermanent: boolean;
    loading: boolean;
    partyMap: Record<
      string,
      { canLearn: boolean; alreadyLearned: boolean; compatible: boolean; statusLabel: string; origMethodsCn: string[] }
    >;
  } | null>(null);
  const [activeBagAction, setActiveBagAction] = useState<{ itemId: string; mode: 'use' | 'equip' } | null>(null);
  const [bagActionBusy, setBagActionBusy] = useState(false);
  const [detailEquipOpen, setDetailEquipOpen] = useState(false);
  const [itemMetaReady, setItemMetaReady] = useState(false);
  const [detailModalMon, setDetailModalMon] = useState<PokemonInstance | null>(null);
  const [detailModalTab, setDetailModalTab] = useState<'stats' | 'moves'>('stats');
  const [detailModalData, setDetailModalData] = useState<PokemonDetailData | null>(null);
  const [detailModalBusy, setDetailModalBusy] = useState(false);
  const [hoveredMove, setHoveredMove] = useState<{ move: PokedexMove; x: number; y: number } | null>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const confirmTimerRef = useRef<number | null>(null);
  const [isCompactMobile, setIsCompactMobile] = useState(() =>
    typeof window !== 'undefined'
      ? window.innerWidth <= 820 || Boolean(window.matchMedia?.('(pointer: coarse)')?.matches)
      : false,
  );

  useEffect(() => {
    const update = () => {
      setIsCompactMobile(
        window.innerWidth <= 820 || Boolean(window.matchMedia?.('(pointer: coarse)')?.matches),
      );
    };
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const isInActiveBattle = Boolean(battle && !battle.ended);
  const [battleStarting, setBattleStarting] = useState(false);

  const launchBattle = useCallback(
    async (payload: Parameters<typeof startQuickBattle>[0]) => {
      if (battleStarting) return;
      setMobileHudOpen(false);
      setReadingMenuOpen(false);
      setManualBattleOpen(false);
      setMapModalOpen(false);
      setPhoneModalOpen(false);
      setBattleStarting(true);
      try {
        await startQuickBattle(payload);
      } finally {
        setBattleStarting(false);
      }
    },
    [battleStarting, startQuickBattle],
  );

  useEffect(() => {
    if (isInActiveBattle) {
      setMobileHudOpen(false);
      setReadingMenuOpen(false);
    }
  }, [isInActiveBattle]);

  const extractTmMoveLabel = (bagKey: string): string => {
    const m = bagKey.trim().match(/^(?:技能机|招式学习器|招式记录|TM\d*|TR\d*)\s*[·・:：\-_\s]+(.+)$/i);
    if (m) return m[1].trim();
    return bagKey.replace(/(?:技能机|招式学习器|招式记录)$/, '').trim() || bagKey;
  };

  const queueTmUseInStory = (
    bagKey: string,
    moveNameCn?: string,
    targetMon?: { nameCn: string; nickname?: string } | null,
  ) => {
    if (isInActiveBattle) {
      showToast('对战进行中无法使用技能机，请战后再交由剧情学习！');
      return;
    }
    const moveLabel = (moveNameCn || extractTmMoveLabel(bagKey)).trim();
    const monLabel = targetMon ? targetMon.nickname || targetMon.nameCn : '';
    const promptLine = monLabel
      ? `我从背包里取出【${bagKey}】，准备让【${monLabel}】学习招式【${moveLabel}】，请演绎学习过程并结算变量。`
      : `我从背包里取出【${bagKey}】，打算让合适的宝可梦学习招式【${moveLabel}】，请演绎学习过程并结算变量。`;
    setInput(prev => (prev.trim() ? `${prev.trim()}\n${promptLine}` : promptLine));
    setActiveBagTmKey(null);
    setDetailModalMon(null);
    setHoveredMove(null);
    showToast(`已填入剧情行动，发送后由剧情 AI 演绎消耗与学招变量结算！`);
    window.setTimeout(() => {
      composerRef.current?.focus();
    }, 30);
  };

  const armConfirm = (key: string) => {
    setConfirmKey(key);
    if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
    confirmTimerRef.current = window.setTimeout(() => {
      setConfirmKey(prev => (prev === key ? null : prev));
    }, 4000);
  };

  useEffect(() => {
    ensureItemMeta().then(() => setItemMetaReady(true));
    return () => {
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
    };
  }, []);

  const openPokemonDetailModal = async (mon: PokemonInstance, initialTab: 'stats' | 'moves' = 'stats') => {
    if (!currentSave) return;
    setHoveredMove(null);
    setDetailEquipOpen(false);
    setDetailModalMon(mon);
    setDetailModalTab(initialTab);
    setDetailModalData(null);
    setDetailModalBusy(true);
    try {
      const res = await api.getPokemonMoves(currentSave.id, mon.uid);
      const dedupIds = Array.from(new Set(res.activeMoves.map(m => m.id))).slice(0, 4);
      const dedupMoves = dedupIds
        .map(id => res.activeMoves.find(m => m.id === id) || res.learnedMoves.find(m => m.id === id))
        .filter((m): m is PokedexMove => Boolean(m));
      setDetailModalData({
        ...res,
        activeMoves: dedupMoves,
        inBattle: res.inBattle || isInActiveBattle,
        activeIds: dedupIds,
      });
      // Sync healed moves into local currentSave if server cleaned up legacy duplicates
      if (mon.moves.length !== dedupIds.length || mon.moves.some((m, i) => m !== dedupIds[i])) {
        const patchMon = (list: PokemonInstance[]) =>
          list.map(p => (p.uid === mon.uid ? { ...p, moves: dedupIds } : p));
        setCurrentSave({
          ...currentSave,
          state: {
            ...currentSave.state,
            party: patchMon(currentSave.state.party),
            box: patchMon(currentSave.state.box),
          },
        });
      }
    } catch (err: any) {
      showToast(`读取宝可梦数值失败：${err?.message || err}`);
      setDetailModalMon(null);
    } finally {
      setDetailModalBusy(false);
    }
  };

  const showMoveHover = (move: PokedexMove | undefined, e: React.MouseEvent) => {
    if (!move) return;
    setHoveredMove({ move, x: e.clientX, y: e.clientY });
  };
  const moveHoverTrack = (e: React.MouseEvent) => {
    setHoveredMove(prev => (prev ? { ...prev, x: e.clientX, y: e.clientY } : null));
  };
  const clearMoveHover = () => setHoveredMove(null);

  const handleSetLeadPokemon = async () => {
    if (!currentSave || !detailModalMon || !detailModalData) return;
    if (detailModalData.inBattle || isInActiveBattle) {
      showToast('对战进行中无法切换首发！');
      return;
    }
    setDetailModalBusy(true);
    try {
      const res = await api.setPartyLead(currentSave.id, detailModalMon.uid);
      setCurrentSave(res.save);
      setDetailModalData({
        ...detailModalData,
        summary: { ...detailModalData.summary, partyIndex: 0 },
      });
      showToast(`已将 ${detailModalMon.nameCn} 设为队伍首发！`);
    } catch (err: any) {
      showToast(`切换首发失败：${err?.message || err}`);
    } finally {
      setDetailModalBusy(false);
    }
  };

  const handleReorderParty = async (fromIdx: number, toIdx: number) => {
    if (!currentSave || isInActiveBattle || bagActionBusy) return;
    const party = currentSave.state.party;
    if (toIdx < 0 || toIdx >= party.length || fromIdx === toIdx) return;
    const curProfile = resolveIdentityUiProfile(
      currentSave.state.trainer.identity,
      currentSave.state.trainer.origin,
    );
    if (curProfile.isPokemonSelf && (fromIdx === 0 || toIdx === 0)) {
      showToast('主角自身固定在 1 号位首发，可调整 2~6 号位伙伴顺序！');
      return;
    }
    setBagActionBusy(true);
    try {
      const uids = party.map(p => p.uid);
      const [moved] = uids.splice(fromIdx, 1);
      uids.splice(toIdx, 0, moved);
      const res = await api.reorderParty(currentSave.id, uids);
      setCurrentSave(res.save);
      sfx.play('click');
    } catch (err: any) {
      showToast(`调整队伍顺序失败：${err?.message || err}`);
    } finally {
      setBagActionBusy(false);
    }
  };

  const handleSortPartyByLevel = async () => {
    if (!currentSave || isInActiveBattle || bagActionBusy) return;
    const party = currentSave.state.party;
    if (party.length < 2) return;
    const curProfile = resolveIdentityUiProfile(
      currentSave.state.trainer.identity,
      currentSave.state.trainer.origin,
    );
    const pinnedFirst = curProfile.isPokemonSelf ? party[0] : null;
    const rest = pinnedFirst ? party.slice(1) : [...party];
    rest.sort((a, b) => b.level - a.level);
    const uids = (pinnedFirst ? [pinnedFirst, ...rest] : rest).map(p => p.uid);
    setBagActionBusy(true);
    try {
      const res = await api.reorderParty(currentSave.id, uids);
      setCurrentSave(res.save);
      sfx.play('confirm');
      showToast('已按等级从高到低排列随行队伍！');
    } catch (err: any) {
      showToast(`排序失败：${err?.message || err}`);
    } finally {
      setBagActionBusy(false);
    }
  };

  const partyTmCheckSig = (currentSave?.state.party || [])
    .map(p => `${p.uid}:${p.speciesId}:${p.level}:${(p.learnedMoves || p.moves || []).length}`)
    .join('|');

  useEffect(() => {
    if (!currentSave?.id || !activeBagTmKey) {
      setBagTmEligibility(null);
      return;
    }
    let alive = true;
    setBagTmEligibility(prev =>
      prev && prev.itemId === activeBagTmKey
        ? { ...prev, loading: true }
        : {
            itemId: activeBagTmKey,
            moveNameCn: extractTmMoveLabel(activeBagTmKey),
            moveTypeCn: '',
            basePower: 0,
            categoryCn: '',
            isPermanent: false,
            loading: true,
            partyMap: {},
          },
    );
    api
      .getBagTmEligibility(currentSave.id, activeBagTmKey)
      .then(res => {
        if (!alive) return;
        const partyMap: Record<
          string,
          { canLearn: boolean; alreadyLearned: boolean; compatible: boolean; statusLabel: string; origMethodsCn: string[] }
        > = {};
        for (const p of res.party || []) {
          partyMap[p.uid] = {
            canLearn: p.canLearn,
            alreadyLearned: p.alreadyLearned,
            compatible: p.compatible,
            statusLabel: p.statusLabel,
            origMethodsCn: p.origMethodsCn || [],
          };
        }
        setBagTmEligibility({
          itemId: activeBagTmKey,
          moveNameCn: res.moveNameCn,
          moveTypeCn: res.moveTypeCn,
          basePower: res.basePower,
          categoryCn: res.categoryCn,
          isPermanent: res.isPermanent,
          loading: false,
          partyMap,
        });
      })
      .catch(() => {
        if (alive) setBagTmEligibility(null);
      });
    return () => {
      alive = false;
    };
  }, [currentSave?.id, activeBagTmKey, partyTmCheckSig]);

  const handleUseBagItemOnMon = async (itemId: string, mon?: PokemonInstance, statKey?: StatKey) => {
    if (!currentSave || bagActionBusy || isInActiveBattle) return;
    setBagActionBusy(true);
    try {
      const res = await api.useBagItem(currentSave.id, {
        itemId,
        ...(mon ? { targetUid: mon.uid } : {}),
        ...(statKey ? { statKey } : {}),
      } as any);
      setCurrentSave(res.save);
      const unlocked = (res as any).newlyUnlockedMedals as Array<{ nameCn: string }> | undefined;
      sfx.play(res.evolution || (unlocked && unlocked.length > 0) ? 'medal' : 'heal');
      showToast(
        unlocked && unlocked.length > 0
          ? `${res.message} 🏆 解锁成就：${unlocked.map(m => m.nameCn).join('、')}`
          : res.message,
      );
      const normKey = normalizeBagItemKey(itemId);
      const remaining = res.save.state.bag[itemId] ?? res.save.state.bag[normKey] ?? 0;
      if (remaining <= 0 || res.evolution || !mon) {
        setActiveBagAction(null);
        setActiveBagTmKey(null);
      }
    } catch (err: any) {
      showToast(err?.message || String(err));
    } finally {
      setBagActionBusy(false);
    }
  };

  const handleEquipItemOnMon = async (uid: string, itemId: string, fromDetail = false) => {
    if (!currentSave || bagActionBusy || detailModalBusy || isInActiveBattle) return;
    if (fromDetail) setDetailModalBusy(true);
    else setBagActionBusy(true);
    try {
      const res = await api.equipPokemonItem(currentSave.id, uid, itemId);
      setCurrentSave(res.save);
      sfx.play('confirm');
      showToast(res.message);
      setActiveBagAction(null);
      setDetailEquipOpen(false);
      if (fromDetail && detailModalMon && detailModalMon.uid === uid) {
        const updatedMon = [...res.save.state.party, ...res.save.state.box].find(p => p.uid === uid);
        if (updatedMon) {
          setDetailModalMon(updatedMon);
          const fresh = await api.getPokemonMoves(currentSave.id, uid);
          const dedupIds = Array.from(new Set(fresh.activeMoves.map(m => m.id))).slice(0, 4);
          setDetailModalData({
            ...fresh,
            inBattle: fresh.inBattle || isInActiveBattle,
            activeIds: dedupIds,
          });
        }
      }
    } catch (err: any) {
      showToast(err?.message || String(err));
    } finally {
      if (fromDetail) setDetailModalBusy(false);
      else setBagActionBusy(false);
    }
  };

  const handleEvolveFromDetail = async (cand: EvolutionCandidate) => {
    if (!currentSave || !detailModalMon || detailModalBusy || isInActiveBattle) return;
    setDetailModalBusy(true);
    try {
      const res = await api.evolvePokemon(currentSave.id, detailModalMon.uid, {
        targetSpeciesId: cand.targetSpeciesId,
        itemId: cand.requiredItemId,
      });
      setCurrentSave(res.save);
      sfx.play('medal');
      const evo = res.evolution;
      const learnMsg =
        evo.newlyLearnedMovesCn.length > 0
          ? `，领悟新招式【${evo.newlyLearnedMovesCn.join('、')}】`
          : '';
      showToast(
        `✨ 恭喜！${evo.oldNameCn} 成功进化为 ${evo.newNameCn}（特性：${evo.newAbilityCn}，HP上限 ${evo.oldMaxHp}→${evo.newMaxHp}${learnMsg}）！`,
      );
      const updatedMon = [...res.save.state.party, ...res.save.state.box].find(
        p => p.uid === detailModalMon.uid,
      );
      if (updatedMon) {
        setDetailModalMon(updatedMon);
        const fresh = await api.getPokemonMoves(currentSave.id, updatedMon.uid);
        const dedupIds = Array.from(new Set(fresh.activeMoves.map(m => m.id))).slice(0, 4);
        setDetailModalData({
          ...fresh,
          inBattle: fresh.inBattle || isInActiveBattle,
          activeIds: dedupIds,
        });
      }
    } catch (err: any) {
      showToast(`进化失败：${err?.message || err}`);
    } finally {
      setDetailModalBusy(false);
    }
  };

  const handleDepositFromDetail = async () => {
    if (!currentSave || !detailModalMon || !detailModalData) return;
    if (detailModalData.inBattle || isInActiveBattle) {
      showToast('对战进行中无法存入盒子！');
      return;
    }
    setDetailModalBusy(true);
    try {
      const res = await api.depositToBox(currentSave.id, detailModalMon.uid);
      setCurrentSave(res.save);
      setDetailModalMon(null);
      setDetailModalData(null);
      showToast(`已将 ${detailModalMon.nickname || detailModalMon.nameCn} 存入盒子（HP 已自动回满）！`);
    } catch (err: any) {
      showToast(`存入盒子失败：${err?.message || err}`);
    } finally {
      setDetailModalBusy(false);
    }
  };

  const handleSaveMoveLoadout = async () => {
    if (!currentSave || !detailModalMon || !detailModalData) return;
    if (detailModalData.inBattle || isInActiveBattle) {
      showToast('对战进行中无法更换出战招式！');
      return;
    }
    if (detailModalData.activeIds.length < 1 || detailModalData.activeIds.length > 4) {
      showToast('出战招式必须选择 1 ~ 4 个！');
      return;
    }
    setDetailModalBusy(true);
    try {
      const res = await api.updatePokemonMoves(currentSave.id, detailModalMon.uid, detailModalData.activeIds);
      setCurrentSave(res.save);
      const updatedActive = detailModalData.activeIds
        .map(id => detailModalData.learnedMoves.find(m => m.id === id))
        .filter((m): m is PokedexMove => Boolean(m));
      setDetailModalData({
        ...detailModalData,
        activeMoves: updatedActive,
      });
      showToast(`${detailModalMon.nameCn} 的出战 4 招已更新！`);
    } catch (err: any) {
      showToast(`保存招式配置失败：${err?.message || err}`);
    } finally {
      setDetailModalBusy(false);
    }
  };

  const [readingMenuOpen, setReadingMenuOpen] = useState(false);
  const [diyCharacters, setDiyCharacters] = useState<DiyCharacterEntry[]>([]);
  const [avatarModalName, setAvatarModalName] = useState<string | null>(null);

  const openAvatarUploadModal = useCallback((initialName: string) => {
    const clean = initialName.trim();
    setAvatarModalName(clean || '__new__');
  }, []);

  useEffect(() => {
    let alive = true;
    api
      .getDiyRegistry()
      .then(res => {
        if (alive && Array.isArray(res?.characters)) setDiyCharacters(res.characters);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const activeBoundPersona = useMemo(() => {
    const pid = currentSave?.personaId || activePersonaId;
    return personas.find(p => p.id === pid) || personas[0] || null;
  }, [currentSave?.personaId, activePersonaId, personas]);

  const speakerRegistry = useMemo(
    () => buildSpeakerRegistry(currentSave, activeBoundPersona, diyCharacters, customAvatars),
    [
      currentSave?.id,
      currentSave?.state?.trainer?.name,
      currentSave?.state?.party,
      currentSave?.state?.box,
      currentSave?.state?.relationships,
      currentSave?.state?.nearbyPokemon,
      activeBoundPersona,
      diyCharacters,
      customAvatars,
    ],
  );

  const readingPrefs = config.readingPrefs || {
    enableDialogueCards: true,
    enableAiPolish: false,
    stripNumericLeaks: false,
    enableSceneBackdrop: true,
    immersiveMode: false,
  };

  const isPixel = config.spriteStyle === 'pixel';

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [currentSave?.messages.length, pendingUserText, isStreamingThisSave]);

  // Auto-dispatch opening config to AI right after creating a custom opening save
  useEffect(() => {
    if (currentSave && pendingOpeningPrompt && !streaming) {
      const promptToSend = pendingOpeningPrompt;
      setPendingOpeningPrompt(null);
      handleSend(promptToSend);
    }
  }, [currentSave?.id, pendingOpeningPrompt]);

  // Auto-fill draft text sent from Pokedex ("去剧情学招")
  useEffect(() => {
    if (pendingStoryDraft) {
      setInput(prev => (prev.trim() ? `${prev.trim()}\n${pendingStoryDraft}` : pendingStoryDraft));
      setPendingStoryDraft(null);
    }
  }, [pendingStoryDraft]);

  if (!currentSave) {
    return (
      <div className="page-scroll">
        <div className="card" style={{ maxWidth: 560, margin: '60px auto', padding: 24, textAlign: 'center' }}>
          <h2 style={{ marginTop: 0 }}>🎒 尚未创建冒险存档</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>
            本独立程式不再强制塞入默认开局。请先在「自定义开局」中自由定制你的主角、全地区全城市与初始宝可梦配置！
          </p>
          <button className="btn btn-primary" onClick={() => setTab('opening')}>
            <Sparkles size={15} /> 前往自定义开局创建器
          </button>
        </div>
      </div>
    );
  }

  const { state } = currentSave;
  const { list: unlockedAuras, active: trainerAura } = resolveTrainerAuras(state.trainer);
  const activeUserPersona =
    (currentSave.personaId ? personas.find(p => p.id === currentSave.personaId) : null) ||
    personas.find(p => p.id === activePersonaId) ||
    personas[0] ||
    null;
  const effectivePersonaDesc = (activeUserPersona?.description || state.trainer.persona || '').trim();
  const cmdLv = state.trainer.commandLevel ?? 15;
  const partnerTierLabel = getPartnerTierLabelCn(getPartnerTierByCommandLevel(cmdLv));
  const latestAssistantMsg = [...currentSave.messages].reverse().find(m => m.role === 'assistant');
  const latestBgm = latestAssistantMsg?.bgm?.trim() || '';
  const latestFloorEnv = latestAssistantMsg?.stateSnapshot?.environment || state.environment;
  const storyFontSize = normalizeStoryFontSize(config.storyFontSize);
  const bgmPlayerEnabled = config.bgmPlayerEnabled !== false;

  useEffect(() => {
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        void syncCurrentSaveFromServer();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, [syncCurrentSaveFromServer]);

  const toggleBlock = (key: string) =>
    setExpandedBlocks(prev => ({ ...prev, [key]: !prev[key] }));

  const handleDeleteIllustration = async (messageId: string, illId: string) => {
    if (!currentSave) return;
    try {
      const res = await api.deleteStoryIllustration(currentSave.id, messageId, illId);
      setCurrentSave(res.save);
      showToast('已删除该张插图');
    } catch (err: any) {
      showToast(`删除插图失败：${err?.message || err}`);
    }
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || streaming) return;
    if (!overrideText) setInput('');
    setConfirmKey(null);
    setEditingMsgId(null);

    const res = await sendStoryTurn(text);
    if (!res.ok && res.error && res.error !== '未配置 API Key') {
      setInput(prev => (prev.trim() ? prev : text));
    }
  };

  const beginEditMessage = (m: ParsedStoryMessage) => {
    if (streaming) return;
    setConfirmKey(null);
    setEditingMsgId(m.id);
    setEditingMsgDraft(m.prose || m.rawText || '');
  };

  const cancelEditMessage = () => {
    setEditingMsgId(null);
    setEditingMsgDraft('');
  };

  const handleSaveEditMessage = async (msgId: string) => {
    if (!currentSave || savingEditMsg) return;
    const clean = editingMsgDraft.trim();
    if (!clean) {
      showToast('修改内容不能为空');
      return;
    }
    setSavingEditMsg(true);
    try {
      const res = await api.editStoryMessage(currentSave.id, msgId, clean);
      setCurrentSave(res.save);
      setEditingMsgId(null);
      setEditingMsgDraft('');
      showToast('✅ 已保存修改（将同步用于后续剧情上下文）');
    } catch (err: any) {
      showToast(`保存修改失败：${err?.message || err}`);
    } finally {
      setSavingEditMsg(false);
    }
  };

  const handleDeleteMessage = async (msgId: string, truncateFrom = false) => {
    if (!currentSave || streaming) return;
    const key = truncateFrom ? `trunc_${msgId}` : `del_${msgId}`;
    if (confirmKey !== key) {
      armConfirm(key);
      return;
    }
    setConfirmKey(null);
    if (editingMsgId === msgId) cancelEditMessage();
    try {
      const res = await api.deleteStoryMessage(currentSave.id, msgId, truncateFrom);
      setCurrentSave(res.save);
      showToast(truncateFrom ? '⏪ 已回滚至该楼层之前，后续楼层与状态变更均已还原！' : '已删除该楼消息并同步校准存档状态');
    } catch (err: any) {
      showToast(`删除该楼失败：${err?.message || err}`);
    }
  };

  const handleRegenerateMessage = async (m: ParsedStoryMessage, idx: number) => {
    if (!currentSave || streaming) return;
    const isLatest = idx === currentSave.messages.length - 1;
    const key = `regen_${m.id}`;
    if (!isLatest && confirmKey !== key) {
      armConfirm(key);
      return;
    }
    setConfirmKey(null);
    setEditingMsgId(null);
    await regenerateStoryMessage(m.id);
  };

  const renderMessage = (m: ParsedStoryMessage, idx: number) => {
    const isLatest = idx === currentSave.messages.length - 1;
    const delConfirming = confirmKey === `del_${m.id}`;
    const truncConfirming = confirmKey === `trunc_${m.id}`;
    const regenConfirming = confirmKey === `regen_${m.id}`;
    const isEditingThis = editingMsgId === m.id;
    const sideEventsKey = `${m.id}_side_events`;

    if (m.role === 'user') {
      return (
        <div key={m.id} className="msg-bubble user">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {state.trainer.name} · 行动输入
            </span>
            <div className="floor-actions">
              <button
                type="button"
                className={`btn floor-action-btn ${isEditingThis ? 'btn-primary' : ''}`}
                disabled={streaming || savingEditMsg}
                title={isEditingThis ? '取消编辑' : '修改这条玩家输入'}
                onClick={() => (isEditingThis ? cancelEditMessage() : beginEditMessage(m))}
              >
                <Edit3 size={11} /> {isEditingThis ? '取消修改' : '修改'}
              </button>
              {isLatest && (
                <button
                  type="button"
                  className="btn floor-action-btn"
                  disabled={streaming}
                  title="以该行动重新生成 AI 回复"
                  onClick={() => handleRegenerateMessage(m, idx)}
                >
                  <RotateCcw size={11} /> 重新生成
                </button>
              )}
              {!isLatest && (
                <button
                  type="button"
                  className={`btn floor-action-btn ${truncConfirming ? 'btn-gold' : ''}`}
                  disabled={streaming}
                  title="移除此层及之后所有楼层，并将好感度、宝可梦与背包状态精确回滚至此层之前"
                  onClick={() => handleDeleteMessage(m.id, true)}
                >
                  <RotateCcw size={11} /> {truncConfirming ? '确认回滚至此？' : '回滚至此层前'}
                </button>
              )}
              <button
                type="button"
                className={`btn floor-action-btn ${delConfirming ? 'btn-danger' : ''}`}
                disabled={streaming}
                title="删除这一楼并回退本楼变量变更"
                onClick={() => handleDeleteMessage(m.id, false)}
              >
                <Trash2 size={11} /> {delConfirming ? '确认删除？' : '删除该楼'}
              </button>
            </div>
          </div>
          {isEditingThis ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
              <textarea
                className="textarea"
                rows={4}
                autoFocus
                style={{
                  fontSize: 'var(--story-font-size, 14.5px)',
                  lineHeight: 'var(--story-line-height, 1.8)',
                }}
                value={editingMsgDraft}
                onChange={e => setEditingMsgDraft(e.target.value)}
                onKeyDown={e => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void handleSaveEditMessage(m.id);
                  }
                }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                <button type="button" className="btn" disabled={savingEditMsg} onClick={cancelEditMessage}>
                  取消
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={savingEditMsg || !editingMsgDraft.trim()}
                  onClick={() => void handleSaveEditMessage(m.id)}
                >
                  <Save size={13} /> {savingEditMsg ? '保存中...' : '保存修改'}
                </button>
              </div>
            </div>
          ) : (
            <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{m.prose || m.rawText}</div>
          )}
          {Array.isArray(m.attachedSideEvents) && m.attachedSideEvents.length > 0 && (
            <div style={{ marginTop: 8, paddingTop: 6, borderTop: '1px dashed var(--border-color)' }}>
              <button
                type="button"
                className="btn"
                style={{ padding: '2px 8px', fontSize: 11 }}
                onClick={() => toggleBlock(sideEventsKey)}
              >
                📎 本层附带场外与通讯记录 ({m.attachedSideEvents.length} 项){' '}
                {expandedBlocks[sideEventsKey] ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
              </button>
              {expandedBlocks[sideEventsKey] && (
                <div
                  style={{
                    marginTop: 6,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    fontSize: 11.5,
                    color: 'var(--text-secondary)',
                    maxHeight: 180,
                    overflowY: 'auto',
                    overscrollBehavior: 'contain',
                  }}
                >
                  {m.attachedSideEvents.map(ev => (
                    <div key={ev.id} style={{ padding: '4px 8px', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)' }}>
                      • {ev.summary}
                      {ev.detail ? <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>{ev.detail}</div> : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

    const draftKey = `${m.id}_draft`;

    return (
      <div key={m.id} className="msg-bubble assistant">
        {/* Top meta chips: BGM / Drafting + Floor Actions (Regenerate / Delete) */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10, alignItems: 'center' }}>
          {bgmPlayerEnabled && (m.bgm ? (
            <button
              type="button"
              className="tag-badge bgm-chip-btn"
              title="点击立即使用美洛耶塔 OST 音乐盒点播本楼宝可梦 BGM"
              onClick={() =>
                useAppStore.getState().requestBgm(m.bgm!, {
                  region: m.stateSnapshot?.environment?.region || state.environment.region,
                  location: m.stateSnapshot?.environment?.location || state.environment.location,
                  time: m.stateSnapshot?.environment?.time || state.environment.time,
                })
              }
            >
              <Music size={12} /> BGM: {m.bgm} ▶
            </button>
          ) : m.stateSnapshot?.environment?.location ? (
            <button
              type="button"
              className="tag-badge bgm-chip-btn"
              title="点击点播本楼所在地点对应的宝可梦官方 OST"
              onClick={() =>
                useAppStore.getState().requestBgm('', {
                  region: m.stateSnapshot?.environment?.region,
                  location: m.stateSnapshot?.environment?.location,
                  time: m.stateSnapshot?.environment?.time,
                })
              }
            >
              <Music size={12} /> 地点配乐: {m.stateSnapshot.environment.location} ▶
            </button>
          ) : null)}
          {m.drafting && (
            <button className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => toggleBlock(draftKey)}>
              思考推演 {expandedBlocks[draftKey] ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>
          )}
          <div className="floor-actions">
            {Array.isArray(m.swipes) && m.swipes.length > 1 && (() => {
              const swipeIdx = typeof m.activeSwipeIndex === 'number' ? m.activeSwipeIndex : m.swipes.length - 1;
              return (
                <div className="swipe-nav-pill" title="同楼层多分支切换（切换后同步恢复该分支对应的剧情与状态快照）">
                  <button
                    type="button"
                    className="swipe-nav-btn"
                    disabled={streaming}
                    title="切换到上一版剧情分支"
                    onClick={() => void swipeStoryMessage(m.id, { delta: -1 })}
                  >
                    <ChevronLeft size={12} />
                  </button>
                  <span className="swipe-nav-count">
                    {swipeIdx + 1} / {m.swipes.length}
                  </span>
                  <button
                    type="button"
                    className="swipe-nav-btn"
                    disabled={streaming}
                    title="切换到下一版剧情分支"
                    onClick={() => void swipeStoryMessage(m.id, { delta: 1 })}
                  >
                    <ChevronRight size={12} />
                  </button>
                </div>
              );
            })()}
            {config.illustration?.enabled && (
              <button
                type="button"
                className="btn floor-action-btn"
                disabled={streaming || Boolean(illLoadingByMsg[m.id])}
                title="使用 NovelAI 为本楼层生成/补画剧情插图"
                onClick={() =>
                  void runIllustrationForMessage(currentSave.id, m.id, {
                    mode: m.illustrations?.some(i => i.scenePrompt && !i.imageUrl) ? 'auto' : 'reroll_prompt_and_image',
                  })
                }
              >
                <ImageIcon size={11} /> {illLoadingByMsg[m.id] ? '绘图中...' : '插图'}
              </button>
            )}
            <button
              type="button"
              className={`btn floor-action-btn ${isEditingThis ? 'btn-primary' : ''}`}
              disabled={streaming || savingEditMsg}
              title={isEditingThis ? '取消编辑' : '修改这一楼的 AI 输出正文'}
              onClick={() => (isEditingThis ? cancelEditMessage() : beginEditMessage(m))}
            >
              <Edit3 size={11} /> {isEditingThis ? '取消修改' : '修改'}
            </button>
            <button
              type="button"
              className={`btn floor-action-btn ${regenConfirming ? 'btn-gold' : ''}`}
              disabled={streaming}
              title={isLatest ? '重新生成这一楼的 AI 剧情' : '从这一楼重新生成（将移除后续楼层）'}
              onClick={() => handleRegenerateMessage(m, idx)}
            >
              <RotateCcw size={11} /> {regenConfirming ? '确认回退重生成？' : '重新生成'}
            </button>
            {!isLatest && (
              <button
                type="button"
                className={`btn floor-action-btn ${truncConfirming ? 'btn-gold' : ''}`}
                disabled={streaming}
                title="移除此层及之后所有楼层，并将好感度、宝可梦与背包状态精确回滚至此层之前"
                onClick={() => handleDeleteMessage(m.id, true)}
              >
                <RotateCcw size={11} /> {truncConfirming ? '确认回滚至此？' : '回滚至此层前'}
              </button>
            )}
            <button
              type="button"
              className={`btn floor-action-btn ${delConfirming ? 'btn-danger' : ''}`}
              disabled={streaming}
              title="删除这一楼并回退本楼变量变更"
              onClick={() => handleDeleteMessage(m.id, false)}
            >
              <Trash2 size={11} /> {delConfirming ? '确认删除？' : '删除该楼'}
            </button>
          </div>
        </div>

        {m.drafting && expandedBlocks[draftKey] && (
          <div
            className="card"
            style={{
              padding: 12,
              marginBottom: 12,
              fontSize: 12,
              color: 'var(--text-secondary)',
              whiteSpace: 'pre-wrap',
              maxHeight: 280,
              overflowY: 'auto',
            }}
          >
            {m.drafting}
          </div>
        )}

        {m.whisper && (
          <div
            style={{
              padding: '8px 12px',
              marginBottom: 12,
              borderLeft: '3px solid var(--purple)',
              background: 'rgba(167, 139, 250, 0.12)',
              fontSize: 12.5,
              color: 'var(--text-secondary)',
            }}
          >
            <strong style={{ color: 'var(--purple)' }}>[场外提示]</strong> {m.whisper}
          </div>
        )}

        {m.timePlace && (
          <div className="story-tp-pill">
            <span>📍</span>
            <span>{m.timePlace}</span>
          </div>
        )}

        {(() => {
          const polishRes =
            readingPrefs.enableAiPolish || readingPrefs.stripNumericLeaks
              ? polishStoryProse(m.prose, {
                  stripAiCliches: readingPrefs.enableAiPolish,
                  stripNumericLeaks: readingPrefs.stripNumericLeaks,
                })
              : null;
          const displayProse = polishRes ? polishRes.text : m.prose;
          const blocks = splitProseToLogicalBlocks(displayProse);
          const floorDialogueMap = readingPrefs.enableDialogueCards
            ? precomputeFloorDialogueSegments(blocks, speakerRegistry)
            : null;
          const placementMode = config.illustration?.placementMode || 'inline';
          const { byPara, trailing } = mapIllustrationsToParagraphs(
            blocks.map(b => b.rawText),
            m.illustrations || [],
            placementMode,
          );
          const illStyles = config.illustration?.styles || BUILTIN_NAI_STYLE_PRESETS;
          const illActiveStyleId = config.illustration?.activeStyleId || 'pokemon_anime_modern';
          const handleRerollImg = (msgId: string, item: StoryIllustrationItem, custom?: { prompt?: string; styleId?: string }) => {
            void runIllustrationForMessage(currentSave.id, msgId, {
              illustrationId: item.id,
              mode: 'reroll_image',
              customPrompt: custom?.prompt,
              styleId: custom?.styleId,
            });
          };
          const handleRerollBoth = (msgId: string, item?: StoryIllustrationItem) => {
            void runIllustrationForMessage(currentSave.id, msgId, {
              illustrationId: item?.id,
              mode: 'reroll_prompt_and_image',
            });
          };
          const handleDelIll = (msgId: string, illId: string) => {
            void handleDeleteIllustration(msgId, illId);
          };

          return isEditingThis ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
              <textarea
                className="textarea"
                rows={10}
                autoFocus
                style={{
                  fontSize: 'var(--story-font-size, 14.5px)',
                  lineHeight: 'var(--story-line-height, 1.8)',
                }}
                value={editingMsgDraft}
                onChange={e => setEditingMsgDraft(e.target.value)}
                onKeyDown={e => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void handleSaveEditMessage(m.id);
                  }
                }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn" disabled={savingEditMsg} onClick={cancelEditMessage}>
                  取消
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={savingEditMsg || !editingMsgDraft.trim()}
                  onClick={() => void handleSaveEditMessage(m.id)}
                >
                  <Save size={13} /> {savingEditMsg ? '保存中...' : '保存修改'}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="msg-prose">
                {polishRes && (polishRes.clicheFixes + polishRes.numericLeaksRemoved) > 0 && (
                  <div className="story-polish-badge" title="纯前端展示层润色，存档原文完整保留，点击修改仍可编辑原稿">
                    ✨ 本地已润色 {polishRes.clicheFixes + polishRes.numericLeaksRemoved} 处 AI 腔 / 账本句（0 Token）
                  </div>
                )}
                {blocks.map((block, bIdx) => {
                  const inlineItems = byPara.get(bIdx);
                  return (
                    <React.Fragment key={bIdx}>
                      <StoryProseBlockView
                        block={block}
                        speakerRegistry={speakerRegistry}
                        dialogueSegments={floorDialogueMap?.get(bIdx)}
                        enableDialogueCards={readingPrefs.enableDialogueCards}
                        isPixelSprite={isPixel}
                        onClickSpeakerAvatar={openAvatarUploadModal}
                      />
                      {inlineItems && inlineItems.length > 0 && (
                        <StoryIllustrationCard
                          messageId={m.id}
                          items={inlineItems}
                          inline
                          styles={illStyles}
                          activeStyleId={illActiveStyleId}
                          onRerollImage={handleRerollImg}
                          onRerollPromptAndImage={handleRerollBoth}
                          onDelete={handleDelIll}
                        />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>

              {/* Trailing / bottom-mode illustrations + floor-level loading status */}
              <StoryIllustrationCard
                messageId={m.id}
                items={trailing}
                loadingStatus={illLoadingByMsg[m.id]}
                styles={illStyles}
                activeStyleId={illActiveStyleId}
                onRerollImage={handleRerollImg}
                onRerollPromptAndImage={handleRerollBoth}
                onDelete={handleDelIll}
              />
            </>
          );
        })()}

        {m.finishReason && (
          <div className="story-truncation-warn">
            <strong>⚠️ 本楼输出提前结束（finishReason: {m.finishReason}）：</strong>
            {/MAX_TOKENS|length/i.test(m.finishReason)
              ? '模型达到单轮输出 Token 上限导致尾段被截断，建议在「AI 与预设」把最大输出 Token 调至 16384~32768 后重新生成该楼。'
              : '可能触发上游内容审查或中途断流；可在「AI 与预设 → 预设包管理」调整模块或导入其他自定义预设后重新生成该楼。'}
          </div>
        )}

        {/* Theme-integrated Story HUD Widgets */}
        {m.specialStatus && (
          <StorySpecialStatusCard
            content={m.specialStatus}
            save={currentSave}
            speakerRegistry={speakerRegistry}
            isPixel={isPixel}
            onClickAvatar={openAvatarUploadModal}
          />
        )}
        {(m.currentEvent || m.progressSummary || m.appliedStatePatch) && (
          <StoryEventProgressCard
            currentEvent={m.currentEvent}
            progressSummary={m.progressSummary}
            recordNumber={currentSave.messages.slice(0, idx + 1).filter(x => x.role === 'assistant').length}
            timePlace={m.timePlace}
            snapshot={m.stateSnapshot}
            appliedStatePatch={m.appliedStatePatch}
            isPixel={isPixel}
          />
        )}
        {(m.proofreadReport || (m.appliedPatches && m.appliedPatches.length > 0)) && (
          <StoryProofreadCard report={m.proofreadReport} appliedPatches={m.appliedPatches} />
        )}
        {m.actionOptions && m.actionOptions.length > 0 && (
          <StoryOptionsCard
            options={m.actionOptions}
            defaultOpen={isLatest}
            disabled={streaming}
            onFill={text => {
              setInput(text);
              window.setTimeout(() => composerRef.current?.focus(), 20);
            }}
            onSend={text => {
              void handleSend(text);
            }}
          />
        )}

        {m.battleTrigger && (() => {
          const isBattleResolved = Boolean(
            m.battleTrigger.resolved || !isLatest || currentSave.lastBattleSummary,
          );
          return (
          <div
            className="card"
            style={{
              marginTop: 14,
              padding: 14,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              borderColor: isBattleResolved ? 'var(--border-color)' : m.battleTrigger.inferred ? 'var(--gold)' : 'var(--danger)',
              background: isBattleResolved
                ? 'rgba(100, 116, 139, 0.08)'
                : m.battleTrigger.inferred
                  ? 'rgba(245, 158, 11, 0.10)'
                  : 'rgba(244, 63, 94, 0.12)',
              opacity: isBattleResolved ? 0.8 : 1,
            }}
          >
            <div style={{ flex: '1 1 220px', minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 900,
                  fontSize: 14,
                  color: isBattleResolved ? 'var(--text-secondary)' : m.battleTrigger.inferred ? 'var(--gold)' : 'var(--danger)',
                }}
              >
                {isBattleResolved
                  ? '✅ 本场对战已结算：'
                  : m.battleTrigger.inferred
                    ? '⚡ 检测到疑似进入战斗（AI 未发标签 · 已自动识别）：'
                    : '⚔️ 触发原版回合制对战：'}
                {m.battleTrigger.opponentTitle ? `${m.battleTrigger.opponentTitle} ` : ''}
                {m.battleTrigger.opponentName}
              </div>
              {m.battleTrigger.allyName && (
                <div style={{ marginTop: 4, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span
                    className="tag-badge"
                    style={{
                      background: 'rgba(16, 185, 129, 0.16)',
                      borderColor: 'var(--success)',
                      color: 'var(--success)',
                      fontWeight: 800,
                      fontSize: 11.5,
                    }}
                  >
                    🤝 搭档组队 2v2 双打：与【{m.battleTrigger.allyName}】并肩作战
                  </span>
                </div>
              )}
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                {isBattleResolved
                  ? '战斗已结束，已屏蔽重复开战入口以防误触。'
                  : m.battleTrigger.reason || '进入独立 Showdown 魔改战斗引擎结算，战后结果将自动回流 AI 剧情！'}
              </div>
            </div>
            {isBattleResolved ? (
              <span className="tag-badge" style={{ fontSize: 11.5, color: 'var(--success)' }}>
                已完成
              </span>
            ) : (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="btn"
                disabled={streaming}
                style={{ padding: '7px 11px', fontSize: 12.5 }}
                onClick={() => openManualBattleModal(m.battleTrigger)}
              >
                🛠️ 调整对手
              </button>
              <button
                className="btn btn-danger"
                disabled={streaming || battleStarting}
                onClick={() => {
                  sfx.play('battle_start');
                  void launchBattle({
                    kind: m.battleTrigger!.kind,
                    format: m.battleTrigger!.format,
                    opponentName: m.battleTrigger!.opponentName,
                    opponentTitle: m.battleTrigger!.opponentTitle,
                    ...(m.battleTrigger!.allyName ? { allyName: m.battleTrigger!.allyName } : {}),
                    ...(m.battleTrigger!.allyTitle ? { allyTitle: m.battleTrigger!.allyTitle } : {}),
                    ...(m.battleTrigger!.allySpeciesIds ? { allySpeciesIds: m.battleTrigger!.allySpeciesIds } : {}),
                    ...(typeof m.battleTrigger!.isMultiOpponent === 'boolean'
                      ? { isMultiOpponent: m.battleTrigger!.isMultiOpponent }
                      : {}),
                    ...(typeof m.battleTrigger!.fullPower === 'boolean'
                      ? { fullPower: m.battleTrigger!.fullPower }
                      : {}),
                    fieldId: m.battleTrigger!.fieldId,
                    ...(typeof m.battleTrigger!.targetInWater === 'boolean'
                      ? { targetInWater: m.battleTrigger!.targetInWater }
                      : {}),
                    ...(typeof m.battleTrigger!.isDarkOrCave === 'boolean'
                      ? { isDarkOrCave: m.battleTrigger!.isDarkOrCave }
                      : {}),
                    speciesIds: m.battleTrigger!.speciesIds,
                    levels: m.battleTrigger!.levels,
                    auraId: m.battleTrigger!.auraId,
                  });
                }}
              >
                <Swords size={15} /> {battleStarting ? '正在进入战斗…' : '进入战斗！'}
              </button>
            </div>
            )}
          </div>
          );
        })()}
      </div>
    );
  };

  // Resolve 3-tier dynamic scene atmosphere & Dusk/Time visual dial
  const sceneMeta = (() => {
    const tStr = String(state.environment.time || '');
    const wStr = String(state.environment.weather || '');
    const locStr = `${state.environment.region || ''} ${state.environment.location || ''}`;

    // Parse time phase
    const hm = tStr.match(/(\d{1,2})\s*[:：]/);
    const hour = hm ? Number(hm[1]) : -1;
    let timePhase: 'dawn' | 'day' | 'dusk' | 'night' = 'day';
    if (/黎明|拂晓|清晨|破晓|凌晨/.test(tStr) || (hour >= 5 && hour < 8)) timePhase = 'dawn';
    else if (/黄昏|傍晚|日落|夕阳|暮色/.test(tStr) || (hour >= 17 && hour < 20)) timePhase = 'dusk';
    else if (/夜|深夜|午夜|星空|月色|晚间|凌晨/.test(tStr) || hour >= 20 || (hour >= 0 && hour < 5)) timePhase = 'night';

    const dialIcon = timePhase === 'dawn' ? '🌅' : timePhase === 'dusk' ? '🌇' : timePhase === 'night' ? '🌙' : '☀️';
    const weatherIcon = /雷|电/.test(wStr)
      ? '⛈️'
      : /雨|暴雨|阵雨/.test(wStr)
        ? '🌧️'
        : /雪|暴雪|冰雹/.test(wStr)
          ? '❄️'
          : /沙暴|风沙/.test(wStr)
            ? '🌪️'
            : /雾|阴|多云/.test(wStr)
              ? '☁️'
              : '✨';

    let biome: 'forest' | 'cave' | 'ocean' | 'volcano' | 'snow' | 'ruins' | 'city' | 'meadow' = 'meadow';
    if (/炭坑|矿|洞|洞窟|山洞|地下|隧道|闸口|溶洞/.test(locStr)) biome = 'cave';
    else if (/海|洋|湾|沙滩|岛|航道|湖|河|灯塔|运河|港口/.test(locStr)) biome = 'ocean';
    else if (/火山|熔岩|烟囱|灼热|炎/.test(locStr)) biome = 'volcano';
    else if (/雪|冰|切锋|冻|寒|雪山/.test(locStr)) biome = 'snow';
    else if (/遗迹|神殿|塔|墓|古|神都|枪之柱/.test(locStr)) biome = 'ruins';
    else if (/森|林|树|草原|湿地|花园|公园|牧场/.test(locStr)) biome = 'forest';
    else if (/市|镇|道馆|中心|学院|大厦|街|商业|广场|百货/.test(locStr)) biome = 'city';

    return { timePhase, dialIcon, weatherIcon, biome };
  })();

  const formattedRegionLocation = formatEnvRegionLocationDisplay(
    state.environment.region,
    state.environment.location,
  );
  const formattedDateTime = formatEnvDateTimeDisplay(state.environment.date, state.environment.time);

  return (
    <div className={`story-layout ${readingPrefs.immersiveMode ? 'is-immersive' : ''}`}>
      {/* LEFT: Main Story Feed & Composer */}
      <div className="story-column">
        {readingPrefs.immersiveMode ? (
          <div className="story-immersive-bar">
            <button
              type="button"
              className="story-immersive-loc"
              title="点击查看交互地图"
              onClick={() => setMapModalOpen(true)}
            >
              <span>{sceneMeta.dialIcon}</span>
              <span className="story-immersive-loc-text">{formattedRegionLocation}</span>
              {formattedDateTime && <span className="story-immersive-time">· {formattedDateTime}</span>}
            </button>
            <div className="story-immersive-actions">
              {isInActiveBattle ? (
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ padding: '3px 8px', fontSize: 11.5, fontWeight: 800 }}
                  title="当前有进行中的回合制战斗，点击立即返回战场"
                  onClick={() => {
                    sfx.play('click');
                    setMobileHudOpen(false);
                    setReadingMenuOpen(false);
                    setTab('battle');
                  }}
                >
                  <Swords size={11} /> 返回战斗
                </button>
              ) : (
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '3px 8px', fontSize: 11.5 }}
                  title="随时手动发起一场回合制宝可梦对战"
                  onClick={() => openManualBattleModal()}
                >
                  <Swords size={11} color="var(--danger)" /> 开战
                </button>
              )}
              <button
                type="button"
                className="btn"
                style={{ padding: '2px 7px', fontSize: 11, fontWeight: 800 }}
                disabled={storyFontSize <= MIN_STORY_FONT_SIZE}
                onClick={() => {
                  sfx.play('click');
                  void setStoryFontSize(storyFontSize - 1);
                }}
              >
                A-
              </button>
              <button
                type="button"
                className="btn"
                style={{ padding: '2px 7px', fontSize: 11, fontWeight: 800 }}
                disabled={storyFontSize >= MAX_STORY_FONT_SIZE}
                onClick={() => {
                  sfx.play('click');
                  void setStoryFontSize(storyFontSize + 1);
                }}
              >
                A+
              </button>
              <button
                type="button"
                className={`btn ${readingMenuOpen ? 'btn-primary' : ''}`}
                style={{ padding: '3px 8px', fontSize: 11.5 }}
                onClick={() => {
                  sfx.play('click');
                  setReadingMenuOpen(v => !v);
                }}
              >
                <BookOpen size={11} /> 阅读
              </button>
              <button
                type="button"
                className="btn mobile-hud-toggle-btn"
                style={{ padding: '3px 8px', fontSize: 11.5 }}
                onClick={() => {
                  sfx.play('click');
                  setMobileHudOpen(true);
                }}
              >
                <Backpack size={11} /> {state.party.length}/6
              </button>
              <button
                type="button"
                className="btn btn-gold"
                style={{ padding: '3px 9px', fontSize: 11.5, fontWeight: 800 }}
                title="退出沉浸阅读并恢复完整工具栏与导航"
                onClick={() => {
                  sfx.play('click');
                  void updateReadingPrefs({ immersiveMode: false });
                }}
              >
                ✕ 退出沉浸
              </button>
            </div>
          </div>
        ) : (
        <div className="story-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 10px', fontSize: 12, fontWeight: 800 }}
              title="点击打开当前地区高清交互地图，查看周边城镇/道路/特殊地点"
              onClick={() => setMapModalOpen(true)}
            >
              <MapPin size={12} color="var(--accent)" /> {formattedRegionLocation}
              <span style={{ opacity: 0.72, fontSize: 11, marginLeft: 3 }}>🗺️ 地图</span>
            </button>
            <button
              type="button"
              className="btn"
              style={{
                padding: '4px 9px',
                fontSize: 12,
                borderColor: (currentSave.storyChapters?.length || 0) > 0 ? 'var(--gold)' : undefined,
              }}
              title="冒险编年史 · 查看与管理后台子 LLM 自动归档的长线大总结章节"
              onClick={() => {
                sfx.play('click');
                setChronicleModalOpen(true);
                void refreshChronicleData();
              }}
            >
              <ScrollText size={12} color="var(--gold)" /> 编年史
              {(currentSave.storyChapters?.length || 0) > 0 ? ` (${currentSave.storyChapters!.length})` : ''}
            </button>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 9px', fontSize: 12 }}
              title="若 AI 剧情已进入战斗但漏发了战斗按钮，可随时手动发起本场回合制对战"
              onClick={() => openManualBattleModal()}
            >
              <Swords size={12} color="var(--danger)" /> 手动开战
            </button>
            {Boolean(config.illustration?.enabled) && (
              <button
                type="button"
                className="btn"
                style={{ padding: '4px 9px', fontSize: 12 }}
                title="查看当前存档所有楼层的旅途插图相册"
                onClick={() => {
                  sfx.play('click');
                  setGalleryModalOpen(true);
                }}
              >
                🖼️ 插图总览 (
                {(currentSave.messages || []).reduce(
                  (acc, msg) => acc + (msg.illustrations?.filter(x => Boolean(x.imageUrl)).length || 0),
                  0,
                )}
                )
              </button>
            )}
            <span
              className={`dusk-dial-pill phase-${sceneMeta.timePhase}`}
              title={`当前历法日期与气象：${formattedDateTime || '4月1日'} · ${state.environment.weather}${state.environment.schedule ? ` · ${state.environment.schedule}` : ''}`}
            >
              <span className="dusk-dial-orb">{sceneMeta.dialIcon}</span>
              <span>📅 {formattedDateTime || '4月1日'}</span>
              <span className="dusk-dial-sep">·</span>
              <span>{sceneMeta.weatherIcon} {state.environment.weather}</span>
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                className={`btn ${readingMenuOpen ? 'btn-primary' : ''}`}
                style={{ padding: '4px 9px', fontSize: 12 }}
                title="阅读体验：对话头像卡片、0-Token 本地去AI味、场景氛围背景、沉浸书卷模式"
                onClick={() => {
                  sfx.play('click');
                  setReadingMenuOpen(v => !v);
                }}
              >
                <BookOpen size={12} /> 阅读
              </button>
              <button
                type="button"
                className={`btn ${readingPrefs.immersiveMode ? 'btn-gold' : ''}`}
                style={{ padding: '4px 9px', fontSize: 12 }}
                title="沉浸阅读模式：手机隐藏上下导航与多行工具栏全屏阅读，电脑隐藏右侧栏居中看书"
                onClick={() => {
                  sfx.play('click');
                  void updateReadingPrefs({ immersiveMode: true });
                }}
              >
                沉浸
              </button>
            </div>
            {bgmPlayerEnabled && (
              <button
                type="button"
                className="btn bgm-toolbar-btn"
                style={{ padding: '3px 9px', fontSize: 12, color: 'var(--accent)' }}
                title={latestBgm ? '点击播放当前楼层宝可梦 BGM' : `点击播放「${latestFloorEnv.location}」对应的宝可梦官方 OST`}
                onClick={() =>
                  useAppStore.getState().requestBgm(latestBgm, {
                    region: latestFloorEnv.region,
                    location: latestFloorEnv.location,
                    time: latestFloorEnv.time,
                  })
                }
              >
                <Music size={12} /> {latestBgm || `${latestFloorEnv.location} OST`} ▶
              </button>
            )}
            <div
              style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
              title="快捷调整剧情正文字体大小"
            >
              <button
                type="button"
                className="btn"
                style={{ padding: '3px 7px', fontSize: 11.5, fontWeight: 800 }}
                disabled={storyFontSize <= MIN_STORY_FONT_SIZE}
                onClick={() => {
                  sfx.play('click');
                  void setStoryFontSize(storyFontSize - 1);
                }}
              >
                A-
              </button>
              <button
                type="button"
                className="btn"
                style={{ padding: '3px 7px', fontSize: 11.5, minWidth: 46 }}
                title={`点击恢复默认正文字号 ${DEFAULT_STORY_FONT_SIZE}px`}
                onClick={() => {
                  sfx.play('click');
                  void setStoryFontSize(DEFAULT_STORY_FONT_SIZE);
                }}
              >
                {storyFontSize}px
              </button>
              <button
                type="button"
                className="btn"
                style={{ padding: '3px 7px', fontSize: 11.5, fontWeight: 800 }}
                disabled={storyFontSize >= MAX_STORY_FONT_SIZE}
                onClick={() => {
                  sfx.play('click');
                  void setStoryFontSize(storyFontSize + 1);
                }}
              >
                A+
              </button>
            </div>
            <button
              type="button"
              className="btn btn-primary mobile-hud-toggle-btn"
              style={{ padding: '4px 10px', fontSize: 12 }}
              onClick={() => {
                sfx.play('click');
                setMobileHudOpen(true);
              }}
            >
              <Backpack size={12} /> 状态/队伍 ({state.party.length}/6)
              {(state.nearbyPokemon || []).some(p => p.shiny) && (
                <span title="附近雷达探测到稀有闪光宝可梦！" style={{ marginLeft: 3 }}>✨</span>
              )}
            </button>
          </div>

          {config.cheatMode && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-gold"
                style={{ padding: '4px 10px', fontSize: 12 }}
                onClick={() => {
                  sfx.play('click');
                  setCheatModalOpen(true);
                }}
              >
                <Wrench size={13} /> 作弊器
              </button>
            </div>
          )}
        </div>
        )}

        {/* Centered Reading Enhancement Dialog (Never clips off screen on mobile or desktop) */}
        {readingMenuOpen && (
          <div className="reading-prefs-backdrop" onClick={() => setReadingMenuOpen(false)}>
            <div className="reading-prefs-dialog card" onClick={e => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <strong style={{ fontSize: 13.5 }}>📖 剧情阅读增强（纯本地 0 Token）</strong>
                <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 12 }} onClick={() => setReadingMenuOpen(false)}>
                  ✕
                </button>
              </div>
              <label className="reading-pref-row">
                <input
                  type="checkbox"
                  checked={readingPrefs.enableDialogueCards}
                  onChange={e => void updateReadingPrefs({ enableDialogueCards: e.target.checked })}
                />
                <span>
                  <strong>💬 角色对话独立卡片 + NPC/宝可梦头像</strong>
                  <small>联动预设输出固定【说话人】：“台词”格式并渲染头像气泡（自动摘出时忽略引号内被喊的名字）</small>
                </span>
              </label>
              <label className="reading-pref-row">
                <input
                  type="checkbox"
                  checked={readingPrefs.enableAiPolish}
                  onChange={e => void updateReadingPrefs({ enableAiPolish: e.target.checked })}
                />
                <span>
                  <strong>✨ 本地去 AI 味 / 去翻译腔润色</strong>
                  <small>仅作用于旁白展示（严守角色台词一字不改，不篡改存档原稿）</small>
                </span>
              </label>
              <label className="reading-pref-row">
                <input
                  type="checkbox"
                  checked={readingPrefs.stripNumericLeaks}
                  onChange={e => void updateReadingPrefs({ stripNumericLeaks: e.target.checked })}
                />
                <span>
                  <strong>🧹 隐藏正文孤立数值账本句</strong>
                  <small>自动折叠正文里偶发的「好感度+5」类独立数值流水句</small>
                </span>
              </label>
              <label className="reading-pref-row">
                <input
                  type="checkbox"
                  checked={readingPrefs.enableSceneBackdrop}
                  onChange={e => void updateReadingPrefs({ enableSceneBackdrop: e.target.checked })}
                />
                <span>
                  <strong>🌄 3 层动态生态与昼夜氛围背景</strong>
                  <small>按洞窟/森林/海滨/城镇与昼夜自动切换纯 CSS 轻量光晕</small>
                </span>
              </label>
              <label className="reading-pref-row">
                <input
                  type="checkbox"
                  checked={readingPrefs.immersiveMode}
                  onChange={e => {
                    void updateReadingPrefs({ immersiveMode: e.target.checked });
                    setReadingMenuOpen(false);
                  }}
                />
                <span>
                  <strong>📚 沉浸阅读模式（全屏专注看小说）</strong>
                  <small>手机端自动收起顶部栏、4 行工具栏与底部导航；电脑端隐藏右侧栏并居中书卷排版</small>
                </span>
              </label>
            </div>
          </div>
        )}

        {/* Pending battle summary ready to feed back to AI */}
        {currentSave.lastBattleSummary && (() => {
          const lbs = currentSave.lastBattleSummary;
          const canPostCatchHere =
            (lbs.canCatch !== undefined
              ? lbs.canCatch
              : lbs.battleKind === 'wild' || lbs.battleKind === 'boss_legendary') &&
            (lbs.winner === 'player' || lbs.winner === 'caught');
          const uncaughtHere = (lbs.opponentRoster || [])
            .map((r, idx) => ({ ...r, idx }))
            .filter(r => !r.caught);
          const availableBallsHere = Object.entries(state.bag || {}).filter(
            ([k, v]) => v > 0 && BAG_ITEM_CATALOG[normalizeBagItemKey(k)]?.category === 'ball',
          );

          return (
            <div
              style={{
                margin: '10px 18px 0',
                padding: '10px 14px',
                borderRadius: 'var(--radius-sm)',
                border: 'var(--border-width) solid var(--gold)',
                background: 'rgba(251, 191, 36, 0.14)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                fontSize: 12.5,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 180 }}>
                  <strong>📋 刚打完的真实战报已强约束挂入上下文：</strong>
                  <span>{lbs.narrativeBrief.split('\n')[0]}</span>
                </div>
                <div style={{ display: 'flex', gap: 6, flexShrink: 0, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '5px 9px', fontSize: 12 }}
                    onClick={() => setBattleReportExpanded(v => !v)}
                  >
                    {battleReportExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    {battleReportExpanded ? '收起战报' : '展开核对战报'}
                  </button>
                  <button
                    className="btn btn-gold"
                    style={{ padding: '5px 10px', fontSize: 12, fontWeight: 800 }}
                    disabled={streaming}
                    onClick={async () => {
                      const cleanAct = postBattleBannerInput.trim();
                      if (cleanAct && cleanAct !== (lbs.playerPostAction || '')) {
                        try {
                          const saved = await api.setPostBattleAction(currentSave.id, cleanAct);
                          setCurrentSave(saved.save);
                        } catch {
                          // continue
                        }
                      }
                      void handleSend(
                        cleanAct ||
                          '（战斗已按真实战报结束，请严格依照逐回合战报实况、出场阵容、招式过程、机制发动、伤亡残血、升级与收服结果续写战后演出与在场角色反应，严禁篡改战果或编造未发生的招式与机制）',
                      );
                    }}
                  >
                    <Sparkles size={13} /> {postBattleBannerInput.trim() ? '发送战报与战后行动' : '让 AI 写战后剧情'}
                  </button>
                </div>
              </div>

              {/* Anime Post-Battle Capture shortcut directly inside StoryView banner */}
              {canPostCatchHere && uncaughtHere.length > 0 && availableBallsHere.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 11.5 }}>
                  <strong style={{ color: 'var(--danger)' }}>
                    🔴 动画战后补投收服（{uncaughtHere[0].shiny ? '✨' : ''}{uncaughtHere[0].nameCn} Lv.{uncaughtHere[0].level}）：
                  </strong>
                  {availableBallsHere.map(([rawKey, count]) => {
                    const bId = normalizeBagItemKey(rawKey);
                    return (
                      <button
                        key={rawKey}
                        type="button"
                        className="btn"
                        disabled={postCatchBannerBusy || streaming}
                        style={{ padding: '3px 8px', fontSize: 11.5 }}
                        onClick={async () => {
                          setPostCatchBannerBusy(true);
                          try {
                            const res = await api.postBattleCatch(currentSave.id, {
                              ballId: bId,
                              opponentIndex: uncaughtHere[0].idx,
                            });
                            setCurrentSave(res.save);
                            showToast(res.message);
                          } catch (err: any) {
                            showToast(`战后收服失败：${err?.message || err}`);
                          } finally {
                            setPostCatchBannerBusy(false);
                          }
                        }}
                      >
                        投{BAG_ITEM_CATALOG[bId]?.nameCn || rawKey} ×{count}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Inline Post-Battle Player Action Input */}
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  className="input"
                  style={{ flex: 1, fontSize: 12, padding: '5px 9px' }}
                  disabled={streaming}
                  value={postBattleBannerInput}
                  onChange={e => setPostBattleBannerInput(e.target.value)}
                  onKeyDown={async e => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing && !streaming) {
                      e.preventDefault();
                      const cleanAct = postBattleBannerInput.trim();
                      if (cleanAct) {
                        try {
                          const saved = await api.setPostBattleAction(currentSave.id, cleanAct);
                          setCurrentSave(saved.save);
                        } catch {
                          // ignore
                        }
                      }
                      void handleSend(
                        cleanAct ||
                          '（战斗已按真实战报结束，请严格依照逐回合战报实况、出场阵容、招式过程、机制发动、伤亡残血、升级与收服结果续写战后演出与在场角色反应，严禁篡改战果或编造未发生的招式与机制）',
                      );
                    }
                  }}
                  placeholder="✍️ 可选：输入战斗结束后的行动或对话（如安抚伙伴、向对手致意等，按 Enter 随战报一起发给 AI）"
                />
              </div>

              {battleReportExpanded && (
                <pre
                  style={{
                    margin: 0,
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-color)',
                    fontFamily: 'var(--font-main)',
                    fontSize: 12,
                    lineHeight: 1.6,
                    whiteSpace: 'pre-wrap',
                    maxHeight: 240,
                    overflowY: 'auto',
                    color: 'var(--text-primary)',
                  }}
                >
                  {lbs.narrativeBrief}
                </pre>
              )}
            </div>
          );
        })()}

        <div
          className={`story-feed ${
            readingPrefs.enableSceneBackdrop
              ? `has-scene-backdrop biome-${sceneMeta.biome} time-${sceneMeta.timePhase}`
              : ''
          }`}
          ref={feedRef}
        >
          {currentSave.messages.length === 0 && !streaming && (
            <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <strong style={{ fontSize: 15 }}>✦ 开局档案已就绪：{currentSave.name}</strong>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                {state.trainer.name}（{state.trainer.identity}）位于 <strong>{formattedRegionLocation}</strong>。
              </div>
              {currentSave.openingConfig?.openingPromptText && (
                <div>
                  <button
                    className="btn btn-primary"
                    onClick={() => handleSend(currentSave.openingConfig!.openingPromptText)}
                  >
                    <Sparkles size={14} /> 发送【开局配置】让 AI 生成开局第一幕！
                  </button>
                </div>
              )}
            </div>
          )}
          {currentSave.messages.map((m, idx) => renderMessage(m, idx))}

          {pendingUserText && (
            <div className="msg-bubble user">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {state.trainer.name} · 行动输入（发送中…）
                </span>
              </div>
              <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{pendingUserText}</div>
            </div>
          )}

          {isStreamingThisSave && currentSave && (
            <StoryStreamingBubble
              saveId={currentSave.id}
              provider={config.ai.provider}
              model={config.ai.model}
              speakerRegistry={speakerRegistry}
              enableDialogueCards={readingPrefs.enableDialogueCards}
              isPixel={isPixel}
              onClickSpeakerAvatar={openAvatarUploadModal}
              onTickScroll={handleStreamTickScroll}
            />
          )}
        </div>

        {/* Pending Deed-Unlocked 1-of-3 Aura Awakening Banner */}
        {Array.isArray(currentSave.pendingAuraChoices) && currentSave.pendingAuraChoices.length > 0 && (
          <div
            style={{
              margin: '6px 14px 0',
              padding: '10px 12px',
              borderRadius: 'var(--radius-sm)',
              border: '1.5px solid var(--gold)',
              background: 'color-mix(in srgb, var(--gold) 10%, var(--bg-panel-solid))',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 12.5, color: 'var(--gold)' }}>
                ✨ 旅途高光事迹共鸣 · 觉醒新气场（三选一收录至个人气场库）
              </strong>
              <button
                type="button"
                className="btn"
                style={{ padding: '2px 8px', fontSize: 11 }}
                onClick={async () => {
                  try {
                    const res = await api.pickPendingAuraChoice(currentSave.id, { dismiss: true });
                    setCurrentSave(res.save);
                    showToast(res.message);
                  } catch (err: any) {
                    showToast(err?.message || String(err));
                  }
                }}
              >
                暂不领悟
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: 7 }}>
              {currentSave.pendingAuraChoices.map(ch => (
                <button
                  key={ch.id}
                  type="button"
                  className="card"
                  style={{ padding: '8px 10px', textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 4 }}
                  onClick={async () => {
                    try {
                      const res = await api.pickPendingAuraChoice(currentSave.id, { choiceId: ch.id });
                      setCurrentSave(res.save);
                      sfx.play('medal');
                      showToast(res.message);
                    } catch (err: any) {
                      showToast(err?.message || String(err));
                    }
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: 12.5 }}>
                    <span className="tag-badge" style={{ marginRight: 5, fontSize: 10, color: 'var(--gold)' }}>{ch.rank}级</span>
                    {ch.title}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.45 }}>{ch.description}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Undoable Out-of-Story Side Events & Phone Sync Queue Bar (Compact 1-line collapsible + capped scroll drawer) */}
        {Array.isArray(currentSave.pendingSideEvents) && currentSave.pendingSideEvents.length > 0 && (() => {
          const rawEvents = currentSave.pendingSideEvents;
          const latestEv = rawEvents[rawEvents.length - 1];
          const shortenSummary = (text: string) =>
            text
              .replace(/^【[^】]+】/, '')
              .replace(/^通过洛托姆手机友好商店【[^】]+】/, '友好商店')
              .replace(/^通过友好商店/, '友好商店')
              .replace(/（(?:资金与背包|背包与资金)已自动结算[^）]*）[。.]?$/, '')
              .trim();

          // Group consecutive identical-item shop operations in the expanded drawer so buying 12 berries takes 1 row instead of 12!
          const groupedRows: {
            key: string;
            latestId: string;
            count: number;
            displaySummary: string;
          }[] = [];
          for (const ev of rawEvents) {
            const buyMatch = ev.kind === 'shop_buy'
              ? ev.summary.match(/购入了【([^】]+?)\s*×(\d+)】([^，,]*)[，,]\s*花费\s*₽(\d+)/)
              : null;
            const groupSig = buyMatch ? `buy:${buyMatch[1]}:${buyMatch[3] || ''}` : '';
            const prev = groupedRows[groupedRows.length - 1];
            if (buyMatch && prev && prev.key.startsWith(`${groupSig}#`)) {
              prev.latestId = ev.id;
              prev.count += 1;
              const prevQtyMatch = prev.displaySummary.match(/×(\d+)】.*合计\s*₽(\d+)/);
              const nextQty = (prevQtyMatch ? Number(prevQtyMatch[1]) : Number(buyMatch[2])) + Number(buyMatch[2]);
              const nextCost = (prevQtyMatch ? Number(prevQtyMatch[2]) : Number(buyMatch[4])) + Number(buyMatch[4]);
              prev.displaySummary = `友好商店购入【${buyMatch[1]} ×${nextQty}】${buyMatch[3] || ''}（连购 ${prev.count} 笔 · 合计 ₽${nextCost}）`;
            } else if (buyMatch) {
              groupedRows.push({
                key: `${groupSig}#${ev.id}`,
                latestId: ev.id,
                count: 1,
                displaySummary: `友好商店购入【${buyMatch[1]} ×${buyMatch[2]}】${buyMatch[3] || ''}（花费 ₽${buyMatch[4]} · 合计 ₽${buyMatch[4]}）`.replace(/（花费 ₽(\d+) · 合计 ₽\1）/, '（花费 ₽$1）'),
              });
            } else {
              groupedRows.push({
                key: ev.id,
                latestId: ev.id,
                count: 1,
                displaySummary: shortenSummary(ev.summary) || ev.summary,
              });
            }
          }

          return (
            <div
              style={{
                margin: isCompactMobile ? '4px 8px 0' : '6px 14px 0',
                padding: isCompactMobile ? '5px 9px' : '6px 12px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-panel-solid)',
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
                fontSize: 11.5,
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <button
                  type="button"
                  onClick={() => setSideEventsExpanded(v => !v)}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                    minWidth: 0,
                    flex: 1,
                    textAlign: 'left',
                    color: 'inherit',
                  }}
                  title={sideEventsExpanded ? '点击收起待同步记录明细' : '点击展开查看全部待同步记录明细'}
                >
                  <strong style={{ color: 'var(--accent)', whiteSpace: 'nowrap', flexShrink: 0, fontSize: 11.5 }}>
                    📎 待同步记录 ({rawEvents.length})
                  </strong>
                  {!sideEventsExpanded && latestEv && (
                    <span
                      style={{
                        color: 'var(--text-muted)',
                        fontSize: 11,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        minWidth: 0,
                      }}
                    >
                      · {shortenSummary(latestEv.summary)}
                    </span>
                  )}
                  <span style={{ color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                    {sideEventsExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </span>
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 7px', fontSize: 10.5 }}
                    onClick={() => setSideEventsExpanded(v => !v)}
                  >
                    {sideEventsExpanded ? '收起' : '明细'}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 8px', fontSize: 10.5 }}
                    disabled={streaming}
                    title="撤回最近一次商店购买、道具使用、宝芬料理、进化或通讯记录，完整恢复操作前状态"
                    onClick={async () => {
                      try {
                        const res = await api.undoPendingSideEvent(currentSave.id);
                        setCurrentSave(res.save);
                        showToast(res.message);
                      } catch (err: any) {
                        showToast(err?.message || String(err));
                      }
                    }}
                  >
                    ↩️ 撤回
                  </button>
                </div>
              </div>
              {sideEventsExpanded && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    maxHeight: isCompactMobile ? '20vh' : 156,
                    overflowY: 'auto',
                    overscrollBehavior: 'contain',
                    paddingTop: 3,
                    borderTop: '1px dashed var(--border-color)',
                  }}
                >
                  {groupedRows.map(row => (
                    <div
                      key={row.key}
                      className="tag-badge"
                      style={{
                        fontSize: 11,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 6,
                        padding: '3px 8px',
                        width: '100%',
                        whiteSpace: 'normal',
                        lineHeight: 1.4,
                      }}
                    >
                      <span style={{ flex: 1, minWidth: 0 }}>{row.displaySummary}</span>
                      <button
                        type="button"
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          color: 'var(--danger)',
                          padding: '0 2px',
                          fontSize: 11,
                          fontWeight: 800,
                          flexShrink: 0,
                        }}
                        title={row.count > 1 ? '撤回其中最近 1 笔操作' : '单独撤回此项操作'}
                        onClick={async () => {
                          try {
                            const res = await api.undoPendingSideEvent(currentSave.id, row.latestId);
                            setCurrentSave(res.save);
                            showToast(res.message);
                          } catch (err: any) {
                            showToast(err?.message || String(err));
                          }
                        }}
                      >
                        ↩{row.count > 1 ? '×1' : ''}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        <div className="story-composer">
          <textarea
            ref={composerRef}
            className="textarea"
            rows={2}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (!isCompactMobile && e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={
              isCompactMobile
                ? '输入你的行动或对话…（点右侧「行动」发送）'
                : '输入你的行动或对话（Enter 发送，Shift+Enter 换行）'
            }
            disabled={streaming}
          />
          <button
            className="btn btn-primary"
            style={{ height: 54, padding: '0 20px', flexShrink: 0 }}
            disabled={streaming || !input.trim()}
            onClick={() => handleSend()}
          >
            <Send size={16} /> {streaming ? '生成中' : '行动'}
          </button>
        </div>
      </div>

      {/* RIGHT: Rotom / Handheld Live HUD Sidebar */}
      {(() => {
        const idProfile = resolveIdentityUiProfile(state.trainer.identity, state.trainer.origin);
        const badgeCase = resolveBadgeCase(state.trainer.badges, state.environment.region);
        const currentRegShort = normalizeRegionShortName(state.environment.region);
        const relevantApprovalCount = idProfile.defaultCareerSubGroup
          ? badgeCase.byCareerSubGroupCounts[idProfile.defaultCareerSubGroup]?.owned || 0
          : idProfile.defaultBadgeCategory === 'gym'
            ? Math.max(badgeCase.byRegionCounts[currentRegShort]?.owned || 0, badgeCase.totalGymOwned)
            : badgeCase.byCategoryCounts[idProfile.defaultBadgeCategory]?.owned || 0;
        const routeRankHint = idProfile.rankHintFn(relevantApprovalCount);

        const defaultHudSlide =
          idProfile.defaultBadgeCategory === 'gym'
            ? `gym:${currentRegShort}`
            : `honor:${idProfile.defaultBadgeCategory}`;
        const allHudSlides = [
          ...BADGE_REGION_GROUPS.map(g => `gym:${g.region}`),
          ...BADGE_GALLERY_TABS.filter(t => t.id !== 'gym').map(t => `honor:${t.id}`),
        ];
        const activeSlide = hudBadgeView && allHudSlides.includes(hudBadgeView) ? hudBadgeView : defaultHudSlide;
        const isHonorSlide = activeSlide.startsWith('honor:');
        const activeHonorCat = (isHonorSlide ? activeSlide.slice(6) : idProfile.defaultBadgeCategory) as BadgeGalleryCategoryId;
        const activeGymRegion = !isHonorSlide ? activeSlide.slice(4) : currentRegShort;
        const cycleHudSlide = (e: React.MouseEvent) => {
          e.stopPropagation();
          const idx = allHudSlides.indexOf(activeSlide);
          const next = allHudSlides[(idx + 1 + allHudSlides.length) % allHudSlides.length];
          setHudBadgeView(next);
        };

        return (
      <>
      {mobileHudOpen && (
        <div
          className="mobile-hud-backdrop"
          onClick={() => setMobileHudOpen(false)}
        />
      )}
      <aside className={`hud-sidebar ${mobileHudOpen ? 'mobile-open' : ''}`}>
        <div className="mobile-hud-drawer-header">
          <strong>🎒 状态 · 队伍 · 小手机</strong>
          <button
            type="button"
            className="btn"
            style={{ padding: '4px 9px', fontSize: 12 }}
            onClick={() => setMobileHudOpen(false)}
          >
            <X size={14} /> 收起
          </button>
        </div>
        {/* Trainer / Identity Card */}
        <div
          className="card"
          style={{
            padding: 13,
            borderTop: idProfile.routeKind !== 'trainer' ? `3px solid ${idProfile.bannerAccent}` : undefined,
          }}
        >
          {/* Identity / Faction / Pokemon-Self Route Banner */}
          <div
            className="identity-route-banner"
            style={{
              borderLeftColor: idProfile.bannerAccent,
              background: idProfile.bannerBg,
              marginBottom: 8,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <span style={{ fontWeight: 800, fontSize: 11.5, color: 'var(--text-primary)' }}>
                {idProfile.badgeEmblem} {idProfile.bannerLabel}
              </span>
            </div>
            <div style={{ fontSize: 10.8, color: 'var(--text-secondary)', marginTop: 2 }}>
              {routeRankHint}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 900, fontSize: 16, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {state.trainer.name}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {state.trainer.identity} · {state.trainer.reputationTitle} ({state.trainer.reputation})
              </div>
            </div>
            <span
              className="tag-badge"
              style={{ flexShrink: 0 }}
              title={`${idProfile.commandLabel}等级（上限100）｜当前搭档定档：${partnerTierLabel}｜每得1枚认可 <30:+10 / 30~49:+7 / 50~69:+4 / ≥70:+2`}
            >
              {idProfile.commandLabel} Lv.{cmdLv} · {partnerTierLabel}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 10, fontSize: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <Heart size={13} color="var(--danger)" /> 活力 {state.trainer.vitality}/{state.trainer.maxVitality}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              {idProfile.hideMoneyInCompact && state.trainer.money <= 0 ? (
                <span style={{ color: 'var(--text-secondary)', fontSize: 11.5 }}>🍃 荒野以物易物</span>
              ) : (
                <>
                  <Coins size={13} color="var(--gold)" />{' '}
                  {idProfile.moneyLabel !== '资金' ? `${idProfile.moneyLabel} ` : ''}₽ {state.trainer.money.toLocaleString()}
                </>
              )}
            </div>
          </div>

          <div style={{ marginTop: 9, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                fontSize: 11.5,
                color: trainerAura ? 'var(--purple)' : 'var(--text-muted)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={trainerAura ? `[${trainerAura.rank}级] ${trainerAura.title}：${trainerAura.description}` : '尚未觉醒气场'}
            >
              <Shield size={12} style={{ flexShrink: 0 }} />
              {trainerAura ? `${trainerAura.rank}级气场·${trainerAura.title}` : '气场：待剧情觉醒（C级起步）'}
            </span>
            <button
              type="button"
              className="btn"
              style={{ padding: '2px 7px', fontSize: 10.5, flexShrink: 0 }}
              title="查看已获得的全部气场并切换当前战斗生效的气场"
              onClick={() => setAuraModalOpen(true)}
            >
              气场({unlockedAuras.length})
            </button>
          </div>

          <div style={{ marginTop: 8, paddingTop: 7, borderTop: '1px dashed var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 11, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              👤 {activeUserPersona ? `${activeUserPersona.name}：` : '人设：'}
              {effectivePersonaDesc ? effectivePersonaDesc.slice(0, 22) + (effectivePersonaDesc.length > 22 ? '…' : '') : '未填写'}
            </span>
            <button
              type="button"
              className="btn"
              style={{ padding: '2px 7px', fontSize: 10.5, flexShrink: 0 }}
              onClick={() => {
                setPersonaEditId(activeUserPersona?.id || '');
                setPersonaDraft(effectivePersonaDesc);
                setPersonaModalOpen(true);
              }}
            >
              切换/编辑人设
            </button>
          </div>

          {/* Card All-Route Badge & Honor Case Strip */}
          {(() => {
            if (!isHonorSlide) {
              const grp = BADGE_REGION_GROUPS.find(g => g.region === activeGymRegion) || BADGE_REGION_GROUPS[0];
              const regStat = badgeCase.byRegionCounts[grp.region] || { owned: 0, total: grp.badges.length };
              return (
                <div className="hud-badge-strip" style={{ marginTop: 8, paddingTop: 7, borderTop: '1px dashed var(--border-color)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '1px 6px', fontSize: 10.5 }}
                        title="点击循环切换 9 大地区道馆徽章与 5 大荣誉勋章馆"
                        onClick={cycleHudSlide}
                      >
                        🏅 {grp.region} {regStat.owned}/{regStat.total} ⇄
                      </button>
                      <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        全馆 {badgeCase.totalOwned}/{TOTAL_ALL_COLLECTIBLE_BADGES}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '2px 7px', fontSize: 10.5, flexShrink: 0 }}
                      title={idProfile.badgeCaseTitle}
                      onClick={() => setBadgeModalOpen(true)}
                    >
                      {idProfile.badgeCaseButtonLabel}
                    </button>
                  </div>
                  <div
                    className="hud-badge-row"
                    title="点击打开全 6 馆 165 枚徽章 & 勋章收藏盒"
                    onClick={() => setBadgeModalOpen(true)}
                  >
                    {grp.badges.map(b => {
                      const owned = badgeCase.ownedBadgeIds.has(b.id);
                      return (
                        <span
                          key={b.id}
                          className={`hud-badge-cell ${owned ? 'is-owned' : ''}`}
                          title={`${b.nameCn} · ${b.cityCn} · ${b.giverCn}${owned ? '（已获得）' : '（未获得）'}`}
                        >
                          <BadgeIcon dir={b.dir} no={b.no} nameCn={b.nameCn} owned={owned} size={22} />
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            }

            const tabMeta = BADGE_GALLERY_TABS.find(t => t.id === activeHonorCat) || BADGE_GALLERY_TABS[1];
            const useCareerSub = activeHonorCat === 'career' && idProfile.defaultCareerSubGroup;
            const rawList = ALL_HONOR_MEDALS.filter(m =>
              useCareerSub ? m.careerSubGroup === idProfile.defaultCareerSubGroup : m.category === activeHonorCat,
            );
            const sortedPreview = [...rawList]
              .sort((a, b) => Number(badgeCase.ownedHonorIds.has(b.id)) - Number(badgeCase.ownedHonorIds.has(a.id)))
              .slice(0, 8);
            const ownedCount = rawList.filter(m => badgeCase.ownedHonorIds.has(m.id)).length;
            const labelPrefix = useCareerSub
              ? `${idProfile.badgeEmblem} ${idProfile.orgMeta ? `${idProfile.orgMeta.name}徽记` : idProfile.approvalNoun}`
              : `${tabMeta.icon} ${tabMeta.shortLabel}`;

            return (
              <div className="hud-badge-strip" style={{ marginTop: 8, paddingTop: 7, borderTop: '1px dashed var(--border-color)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '1px 6px', fontSize: 10.5 }}
                      title="点击循环切换 9 大地区道馆徽章与 5 大荣誉勋章馆"
                      onClick={cycleHudSlide}
                    >
                      {labelPrefix} {ownedCount}/{rawList.length} ⇄
                    </button>
                    <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      全馆 {badgeCase.totalOwned}/{TOTAL_ALL_COLLECTIBLE_BADGES}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 7px', fontSize: 10.5, flexShrink: 0 }}
                    title={idProfile.badgeCaseTitle}
                    onClick={() => setBadgeModalOpen(true)}
                  >
                    {idProfile.badgeCaseButtonLabel}
                  </button>
                </div>
                <div
                  className="hud-badge-row"
                  title={`点击打开${idProfile.badgeCaseTitle}`}
                  onClick={() => setBadgeModalOpen(true)}
                >
                  {sortedPreview.map(m => {
                    const owned = badgeCase.ownedHonorIds.has(m.id);
                    const displayTitle =
                      m.careerSubGroup === 'org' && idProfile.orgMeta
                        ? m.nameCn.replace(/^组织/, `${idProfile.orgMeta.name}`)
                        : m.nameCn;
                    return (
                      <span
                        key={m.id}
                        className={`hud-badge-cell ${owned ? 'is-owned' : ''}`}
                        title={`${displayTitle} · ${m.originCn}${m.giverCn ? ` · ${m.giverCn}` : ''}${owned ? '（已获得）' : '（未获得）'}`}
                      >
                        <HonorMedalIcon
                          medal={m}
                          owned={owned}
                          size={22}
                          accentOverride={m.careerSubGroup === 'org' ? idProfile.orgMeta?.accentColor : undefined}
                        />
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>

        {/* Official Gym Leader / Elite Four / Champion Title-Defense Console */}
        {(() => {
          const duty = state.officialDuty;
          const hasChampOrE4Medal = state.trainer.badges.some(b => /^(champ_|e4_|conf_[a-z]+_winner)/.test(b));
          if ((!duty || duty.role === 'none') && !hasChampOrE4Medal) return null;
          return (
            <div className="card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 7, borderLeft: '3px solid var(--gold)' }}>
              {!duty || duty.role === 'none' ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700 }}>🏛️ 已具备联盟荣誉资格，可就任官方守擂职务！</span>
                  <button
                    type="button"
                    className="btn btn-gold"
                    style={{ padding: '3px 9px', fontSize: 11 }}
                    disabled={dutyBusy}
                    onClick={async () => {
                      setDutyBusy(true);
                      try {
                        const res = await api.manageOfficialDuty(currentSave.id, { action: 'promote' });
                        setCurrentSave(res.save);
                        showToast(res.message);
                      } catch (err: any) {
                        showToast(err?.message || String(err));
                      } finally {
                        setDutyBusy(false);
                      }
                    }}
                  >
                    👑 就任守擂官
                  </button>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 12.5, color: 'var(--gold)' }}>
                      🏛️ {duty.title}（守擂连胜 {duty.defenseStreak} · 累计 {duty.totalDefenses} 场）
                    </strong>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '2px 7px', fontSize: 10.5 }}
                        disabled={dutyBusy || duty.stipendClaimedDate === state.environment.date}
                        onClick={async () => {
                          setDutyBusy(true);
                          try {
                            const res = await api.manageOfficialDuty(currentSave.id, { action: 'claim_stipend' });
                            setCurrentSave(res.save);
                            showToast(res.message);
                          } catch (err: any) {
                            showToast(err?.message || String(err));
                          } finally {
                            setDutyBusy(false);
                          }
                        }}
                      >
                        {duty.stipendClaimedDate === state.environment.date ? '今日津贴已领' : '💰 领联盟津贴'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ padding: '2px 7px', fontSize: 10.5 }}
                        disabled={dutyBusy || isInActiveBattle}
                        onClick={async () => {
                          setDutyBusy(true);
                          try {
                            const res = await api.manageOfficialDuty(currentSave.id, { action: 'generate_challenger' });
                            setCurrentSave(res.save);
                            showToast(res.message);
                          } catch (err: any) {
                            showToast(err?.message || String(err));
                          } finally {
                            setDutyBusy(false);
                          }
                        }}
                      >
                        🔔 接待挑战者
                      </button>
                    </div>
                  </div>
                  {duty.pendingChallenger && (
                    <div style={{ padding: '7px 9px', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ fontSize: 11.5, minWidth: 0 }}>
                        <strong>{duty.pendingChallenger.title}·{duty.pendingChallenger.name}</strong>（均等 Lv.{duty.pendingChallenger.avgLevel}）
                        <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>{duty.pendingChallenger.introNote}</div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-danger"
                        style={{ padding: '4px 9px', fontSize: 11, flexShrink: 0 }}
                        disabled={isInActiveBattle}
                        onClick={() => {
                          const ch = duty.pendingChallenger!;
                          sfx.play('battle_start');
                          void launchBattle({
                            kind: duty.role === 'champion' ? 'champion' : duty.role === 'elite_four' ? 'elite' : 'gym',
                            opponentName: ch.name,
                            opponentTitle: ch.title,
                            speciesIds: ch.speciesIds,
                            levels: ch.speciesIds.map(() => ch.avgLevel),
                            fieldId: duty.homeFieldId || state.environment.fieldId,
                            fullPower: ch.fullPower,
                            isOfficialDutyDefense: true,
                            reason: `作为${duty.title}接受登门挑战者【${ch.title}·${ch.name}】的官方守擂战`,
                          });
                        }}
                      >
                        ⚔️ 迎战守擂
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })()}

        {/* Collapsible 4 HUD Sub-tabs (Party / Bag / Quests / Relations — Persisted across restarts & turns!) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr) auto', gap: 4 }}>
          {[
            ['party', idProfile.partyTabLabel],
            ['bag', idProfile.bagTabLabel],
            ['quests', '任务'],
            ['npc', '人际'],
          ].map(([key, label]) => (
            <button
              key={key}
              className={`btn ${!sidePanelCollapsed && hudSubTab === key ? 'btn-primary' : ''}`}
              style={{ padding: '6px 4px', fontSize: 12 }}
              onClick={() => setHudSubTab(key as any)}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            className="btn"
            style={{ padding: '6px 8px', fontSize: 11.5 }}
            title={sidePanelCollapsed ? '展开下方状态子面板' : '收起下方状态子面板（状态永久记忆）'}
            onClick={toggleSidePanelCollapsed}
          >
            {sidePanelCollapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
          </button>
        </div>

        {!sidePanelCollapsed && hudSubTab === 'party' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {state.party.length >= 2 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, padding: '0 2px', fontSize: 11.5 }}>
                <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>
                  同行阵容 ({state.party.length}/6) · 首位未濒死自动首发
                </span>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '2px 8px', fontSize: 10.5 }}
                  disabled={isInActiveBattle || bagActionBusy}
                  title="按等级从高到低重排同行队伍"
                  onClick={handleSortPartyByLevel}
                >
                  按等级排序
                </button>
              </div>
            )}
            {state.party.map((mon, pIdx) => {
              const curHpVal = mon.currentHp ?? mon.maxHp ?? 1;
              const isFainted = curHpVal <= 0;
              const hpPct = mon.maxHp ? Math.max(0, Math.round(((mon.currentHp ?? mon.maxHp) / mon.maxHp) * 100)) : 100;
              const isSelfLocked = pIdx === 0 && idProfile.isPokemonSelf;
              const heldNorm = mon.itemId ? normalizeBagItemKey(mon.itemId) : '';
              const heldLabel = mon.itemCn || (heldNorm ? BAG_ITEM_CATALOG[heldNorm]?.nameCn || heldNorm : '');
              return (
                <div
                  key={mon.uid}
                  className="card party-card-clickable"
                  role="button"
                  tabIndex={0}
                  title="点击查看完整数值档案、进化路线与招式配置"
                  style={{
                    padding: 9,
                    display: 'flex',
                    gap: 10,
                    alignItems: 'center',
                    opacity: isFainted ? 0.72 : 1,
                    borderColor: isFainted ? 'rgba(239, 68, 68, 0.5)' : undefined,
                  }}
                  onClick={() => openPokemonDetailModal(mon, 'stats')}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openPokemonDetailModal(mon, 'stats');
                    }
                  }}
                >
                  <PokemonSprite
                    speciesId={mon.speciesId}
                    num={mon.speciesNum}
                    shiny={mon.shiny}
                    pixel={isPixel}
                    size={62}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                      <span
                        style={{ fontWeight: 800, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        title={`捕获球种：${BAG_ITEM_CATALOG[mon.ballId || 'pokeball']?.nameCn || mon.ballId || '精灵球'}`}
                      >
                        <ItemIcon
                          itemId={mon.ballId || 'pokeball'}
                          nameCn={BAG_ITEM_CATALOG[mon.ballId || 'pokeball']?.nameCn || '精灵球'}
                          size={15}
                        />
                        {mon.isPartner ? '★' : ''}
                        {mon.nickname || mon.nameCn}
                        {mon.shiny ? '✨' : ''}
                        {mon.bossKind === 'totem' && (
                          <span
                            className="self-mon-pill"
                            style={{ borderColor: '#f59e0b', background: 'rgba(245, 158, 11, 0.16)', color: 'var(--text-primary)' }}
                            title="荒野霸主加成：实战 HP×2"
                          >
                            👑 霸主
                          </span>
                        )}
                        {pIdx === 0 && idProfile.isPokemonSelf ? (
                          <span
                            className="self-mon-pill"
                            style={{ borderColor: idProfile.bannerAccent, background: idProfile.bannerBg, color: 'var(--text-primary)' }}
                          >
                            ★ 本体
                          </span>
                        ) : pIdx === 0 ? (
                          <span style={{ marginLeft: 3, fontSize: 10, fontWeight: 700, color: 'var(--gold)' }}>首发</span>
                        ) : null}
                        {isFainted && (
                          <span className="tag-badge" style={{ background: 'var(--danger)', color: '#fff', fontSize: 9.5, padding: '0 5px' }}>
                            濒死
                          </span>
                        )}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                        {!isInActiveBattle && state.party.length >= 2 && !isSelfLocked && (
                          <>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '0 4px', fontSize: 10, lineHeight: 1.35 }}
                              disabled={bagActionBusy || pIdx === 0 || (idProfile.isPokemonSelf && pIdx === 1)}
                              title="队伍顺序上移"
                              onClick={e => {
                                e.stopPropagation();
                                void handleReorderParty(pIdx, pIdx - 1);
                              }}
                            >
                              ▲
                            </button>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '0 4px', fontSize: 10, lineHeight: 1.35 }}
                              disabled={bagActionBusy || pIdx === state.party.length - 1}
                              title="队伍顺序下移"
                              onClick={e => {
                                e.stopPropagation();
                                void handleReorderParty(pIdx, pIdx + 1);
                              }}
                            >
                              ▼
                            </button>
                          </>
                        )}
                        <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginLeft: 2 }}>Lv.{mon.level}</span>
                      </span>
                    </div>
                    <div className="hp-track" style={{ marginTop: 5, height: 7 }}>
                      <div
                        className={`hp-fill ${hpPct > 50 ? 'hp-high' : hpPct > 20 ? 'hp-mid' : 'hp-low'}`}
                        style={{ width: `${hpPct}%` }}
                      />
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <span>
                          {mon.abilityCn || mon.abilityId} · 亲密 {mon.happiness}
                          {!isFainted && mon.status && STATUS_BADGE_CN[mon.status] ? ` · ${STATUS_BADGE_CN[mon.status]}` : ''}
                        </span>
                        {heldLabel && (
                          <span
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: 'var(--text-secondary)' }}
                            title={`携带道具：${heldLabel}`}
                          >
                            · <ItemIcon itemId={heldNorm || mon.itemId} nameCn={heldLabel} size={13} />
                            <span>{heldLabel}</span>
                          </span>
                        )}
                      </span>
                      <span style={{ fontSize: 10.5, color: 'var(--accent)', fontWeight: 700, flexShrink: 0 }}>
                        {mon.maxHp ? `${mon.currentHp ?? mon.maxHp}/${mon.maxHp}` : ''} 详情 ▸
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button
                type="button"
                className="btn"
                style={{ fontSize: 12, padding: '6px 8px' }}
                disabled={isInActiveBattle}
                title={isInActiveBattle ? `战斗中禁开${idProfile.boxShortLabel}，战后可随时存取` : `打开${idProfile.boxTitleLabel}（非战斗随时存取，存入自动回满 HP）`}
                onClick={() => setBoxModalOpen(true)}
              >
                <HardDrive size={13} /> {isInActiveBattle ? `🔒 ${idProfile.boxShortLabel}(战中)` : `${idProfile.boxShortLabel} (${state.box.length})`}
              </button>
              <button type="button" className="btn" style={{ fontSize: 12, padding: '6px 8px' }} onClick={() => setTab('pokedex')}>
                {config.cheatMode ? '+ 图鉴配队' : '📘 图鉴招式'}
              </button>
            </div>
          </div>
        )}

        {!sidePanelCollapsed && hudSubTab === 'bag' && (() => {
          void itemMetaReady;
          const moduleByItemCn = new Map(Object.values(PHONE_EXPANSION_MODULES).map(m => [m.itemNameCn, m]));
          const moduleByItemId = new Map(Object.values(PHONE_EXPANSION_MODULES).map(m => [m.itemId, m]));
          const allBagEntries = Object.entries(state.bag)
            .filter(([, count]) => count > 0)
            .map(([id, count]) => {
              const norm = normalizeBagItemKey(id);
              const exMeta = ALL_POKEDEX_ITEMS_META[norm];
              const nameCn = BAG_ITEM_CATALOG[norm]?.nameCn || BAG_ITEM_CATALOG[id]?.nameCn || exMeta?.nameCn || id;
              const rawCat = exMeta?.cat || getItemCategoryCn(nameCn, norm);
              const isMod = moduleByItemId.has(norm) || moduleByItemCn.has(nameCn);
              const cat = isMod ? '重要物品' : rawCat;
              const desc = BAG_ITEM_CATALOG[norm]?.desc || BAG_ITEM_CATALOG[id]?.desc || exMeta?.descCn || '';
              return { id, norm, nameCn, count, cat, desc, exMeta, modSpec: moduleByItemId.get(norm) || moduleByItemCn.get(nameCn) };
            });
          const catOrder = ['全部', '精灵球', '回复', '育成与特训', '树果', '战斗道具', '进化与石板', '招式学习器', '道具', '重要物品'];
          const presentCats = ['全部', ...catOrder.slice(1).filter(c => allBagEntries.some(e => e.cat === c))];
          const filteredBag = bagCategoryFilter === '全部' || !presentCats.includes(bagCategoryFilter)
            ? allBagEntries
            : allBagEntries.filter(e => e.cat === bagCategoryFilter);
          return (
            <div className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Backpack size={14} /> 随身道具 ({allBagEntries.length} 种)
                </span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="btn btn-gold"
                    style={{ padding: '2px 7px', fontSize: 10.5 }}
                    disabled={isInActiveBattle}
                    title="选用 2~5 颗树果熬煮宝芬，提升个体值（大成功突破 31 上限）与亲密度"
                    onClick={() => setPoffinModalOpen(true)}
                  >
                    🍲 宝芬料理
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 7px', fontSize: 10.5 }}
                    disabled={bagActionBusy || isInActiveBattle}
                    title="使用本地词典 + 子模型智能标准化背包道具命名、补齐缺失图标并归档已完成遗物任务"
                    onClick={async () => {
                      setBagActionBusy(true);
                      try {
                        const res = await api.organizeSaveBag(currentSave.id, true);
                        setCurrentSave(res.save);
                        showToast(res.message);
                      } catch (err: any) {
                        showToast(err?.message || String(err));
                      } finally {
                        setBagActionBusy(false);
                      }
                    }}
                  >
                    🧹 整理背包
                  </button>
                </div>
              </div>
              {presentCats.length > 2 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {presentCats.map(cat => (
                    <button
                      key={cat}
                      type="button"
                      className={`btn ${bagCategoryFilter === cat ? 'btn-primary' : ''}`}
                      style={{ padding: '2px 7px', fontSize: 10.5 }}
                      onClick={() => setBagCategoryFilter(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
              {filteredBag.length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textAlign: 'center', padding: '8px 0' }}>
                  该分类暂无道具
                </div>
              ) : (
                filteredBag.map(it => {
                  const normId = it.norm;
                  const catMeta = BAG_ITEM_CATALOG[normId];
                  const isTmItem = it.cat === '招式学习器' || /^(?:技能机|招式学习器|招式记录)/.test(it.nameCn);
                  const isPhoneModule = Boolean(it.modSpec);
                  const isModuleUnlocked = Boolean(
                    it.modSpec && (currentSave.phone?.unlockedModules || []).includes(it.modSpec.moduleId),
                  );
                  const isDirectFieldTool =
                    normId === 'honey' ||
                    it.nameCn === '甜甜蜜' ||
                    normId === 'explorerkit' ||
                    it.nameCn === '探险套装' ||
                    it.nameCn === '探险组合';
                  const isBottleCap = normId === 'bottlecap' || it.nameCn === '银色王冠';
                  const isSpecialTrainingConsumable =
                    isBottleCap ||
                    normId === 'goldbottlecap' ||
                    it.nameCn === '金色王冠' ||
                    normId === 'abilitycapsule' ||
                    it.nameCn === '特性胶囊' ||
                    normId === 'abilitypatch' ||
                    it.nameCn === '特性膏药' ||
                    normId.endsWith('mint') ||
                    it.nameCn.endsWith('薄荷');
                  const isUsableOutBattle = Boolean(
                    !isTmItem &&
                    !isPhoneModule &&
                    !isDirectFieldTool &&
                    (isSpecialTrainingConsumable ||
                      (catMeta &&
                        (catMeta.healHp ||
                          catMeta.healPercent ||
                          catMeta.cureStatus ||
                          catMeta.revive ||
                          catMeta.levelUp ||
                          catMeta.evoStone ||
                          catMeta.evStat))),
                  );
                  const isEquippable = Boolean(
                    !isTmItem && !isPhoneModule && (catMeta?.equippable || it.exMeta?.eq === 1),
                  );
                  const isPickingTarget = isTmItem && activeBagTmKey === it.id;
                  const isPickingUse = activeBagAction?.itemId === it.id && activeBagAction.mode === 'use';
                  const isPickingEquip = activeBagAction?.itemId === it.id && activeBagAction.mode === 'equip';
                  return (
                    <div
                      key={it.id}
                      title={it.desc || it.nameCn}
                      style={{
                        borderBottom: '1px dashed var(--border-color)',
                        paddingBottom: 6,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                          <ItemIcon itemId={normId} nameCn={it.nameCn} size={22} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {it.nameCn}
                            </div>
                            {it.desc && (
                              <div style={{ fontSize: 10.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {it.desc}
                              </div>
                            )}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                          {isPhoneModule && (
                            <button
                              type="button"
                              className={`btn ${isModuleUnlocked ? '' : 'btn-primary'}`}
                              style={{ padding: '2px 7px', fontSize: 10.5 }}
                              disabled={isInActiveBattle || bagActionBusy || isModuleUnlocked}
                              onClick={() => void handleUseBagItemOnMon(it.id)}
                            >
                              {isModuleUnlocked ? '✓ 已导入手机' : '📲 导入小手机'}
                            </button>
                          )}
                          {isDirectFieldTool && (
                            <button
                              type="button"
                              className="btn btn-gold"
                              style={{ padding: '2px 7px', fontSize: 10.5 }}
                              disabled={isInActiveBattle || bagActionBusy}
                              onClick={() => void handleUseBagItemOnMon(it.id)}
                            >
                              ✨ 使用
                            </button>
                          )}
                          {isUsableOutBattle && state.party.length > 0 && (
                            <button
                              type="button"
                              className={`btn ${isPickingUse ? 'btn-primary' : ''}`}
                              style={{ padding: '2px 7px', fontSize: 10.5 }}
                              disabled={isInActiveBattle || bagActionBusy}
                              title={isInActiveBattle ? '战斗中请切至战斗背包使用' : `选择队伍成员使用【${it.nameCn}】`}
                              onClick={() =>
                                setActiveBagAction(prev =>
                                  prev?.itemId === it.id && prev.mode === 'use'
                                    ? null
                                    : { itemId: it.id, mode: 'use' },
                                )
                              }
                            >
                              {isPickingUse
                                ? '收起'
                                : catMeta?.evoStone
                                  ? '✨ 进化'
                                  : isSpecialTrainingConsumable
                                    ? '👑 特训'
                                    : catMeta?.evStat
                                      ? catMeta.evDelta && catMeta.evDelta > 0
                                        ? '💪 培育'
                                        : '🍒 喂食'
                                      : '💊 使用'}
                            </button>
                          )}
                          {isEquippable && state.party.length > 0 && (
                            <button
                              type="button"
                              className={`btn ${isPickingEquip ? 'btn-gold' : ''}`}
                              style={{ padding: '2px 7px', fontSize: 10.5 }}
                              disabled={isInActiveBattle || bagActionBusy}
                              title={`选择队伍宝可梦携带【${it.nameCn}】`}
                              onClick={() =>
                                setActiveBagAction(prev =>
                                  prev?.itemId === it.id && prev.mode === 'equip'
                                    ? null
                                    : { itemId: it.id, mode: 'equip' },
                                )
                              }
                            >
                              {isPickingEquip ? '收起' : '🎒 携带'}
                            </button>
                          )}
                          {isTmItem && (
                            <button
                              type="button"
                              className={`btn ${isPickingTarget ? 'btn-primary' : ''}`}
                              style={{ padding: '2px 7px', fontSize: 10.5 }}
                              disabled={isInActiveBattle || streaming}
                              title="按双轨制直接给队伍宝可梦教学（可随时撤回并同步下一幕剧情），或填入剧情框"
                              onClick={() => setActiveBagTmKey(prev => (prev === it.id ? null : it.id))}
                            >
                              {isPickingTarget ? '收起' : '💿 教学'}
                            </button>
                          )}
                          <strong>× {it.count}</strong>
                        </div>
                      </div>

                      {(isPickingUse || isPickingEquip) && (
                        <div
                          style={{
                            background: 'var(--bg-subtle)',
                            border: '1px solid var(--border-color)',
                            borderRadius: 'var(--radius-sm)',
                            padding: 7,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 5,
                          }}
                        >
                          {isPickingUse && isBottleCap && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', marginBottom: 2 }}>
                              <span style={{ fontSize: 10.5, fontWeight: 700 }}>选择要极限特训至 31 的个体项：</span>
                              {STAT_META.map(st => (
                                <button
                                  key={st.key}
                                  type="button"
                                  className={`btn ${bottleCapStat === st.key ? 'btn-gold' : ''}`}
                                  style={{ padding: '1px 6px', fontSize: 10 }}
                                  onClick={() => setBottleCapStat(st.key)}
                                >
                                  {st.short}
                                </button>
                              ))}
                            </div>
                          )}
                          <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', fontWeight: 700 }}>
                            {isPickingUse
                              ? `选择要使用【${it.nameCn}】的同行宝可梦（支持一键撤回）：`
                              : `选择要携带【${it.nameCn}】的同行宝可梦（原携带物将自动退回背包）：`}
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                            {state.party.map(mon => {
                              const curHp = mon.currentHp ?? mon.maxHp ?? 1;
                              const maxHp = mon.maxHp ?? curHp;
                              const stBadge = curHp <= 0 ? '濒死' : mon.status ? STATUS_BADGE_CN[mon.status] || mon.status : '';
                              return (
                                <button
                                  key={mon.uid}
                                  type="button"
                                  className="btn"
                                  disabled={bagActionBusy}
                                  style={{ padding: '3px 7px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                  onClick={() => {
                                    if (isPickingUse) void handleUseBagItemOnMon(it.id, mon, isBottleCap ? bottleCapStat : undefined);
                                    else void handleEquipItemOnMon(mon.uid, it.id, false);
                                  }}
                                >
                                  <PokemonSprite speciesId={mon.speciesId} num={mon.speciesNum} shiny={mon.shiny} pixel={isPixel} size={22} />
                                  <span>{mon.nickname || mon.nameCn}</span>
                                  <span style={{ fontSize: 10, opacity: 0.78 }}>
                                    {isPickingUse
                                      ? isBottleCap
                                        ? `(${STAT_META.find(s => s.key === bottleCapStat)?.short}:${mon.ivs?.[bottleCapStat] ?? 20})`
                                        : `HP ${curHp}/${maxHp}${stBadge ? ` · ${stBadge}` : ''}`
                                      : mon.itemCn
                                        ? `(携:${mon.itemCn})`
                                        : '(未携带)'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {isPickingTarget && (() => {
                        const elig = bagTmEligibility?.itemId === it.id ? bagTmEligibility : null;
                        const loadingElig = !elig || elig.loading;
                        const canLearnCount = elig
                          ? state.party.filter(m => elig.partyMap[m.uid]?.canLearn).length
                          : 0;
                        const sortedParty = [...state.party].sort((a, b) => {
                          const ea = elig?.partyMap[a.uid];
                          const eb = elig?.partyMap[b.uid];
                          const score = (e?: { canLearn: boolean; alreadyLearned: boolean }) =>
                            !e ? 1 : e.canLearn ? 0 : e.alreadyLearned ? 1 : 2;
                          return score(ea) - score(eb);
                        });
                        return (
                          <div
                            style={{
                              background: 'var(--bg-subtle)',
                              border: '1px solid var(--border-color)',
                              borderRadius: 'var(--radius-sm)',
                              padding: 7,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 5,
                            }}
                          >
                            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <span>
                                {loadingElig
                                  ? '正在核对可学习该技能机的同行伙伴…'
                                  : `仅可学习该招式的伙伴可点选（可学 ${canLearnCount}/${state.party.length} 只 · ${elig.isPermanent ? '永久复用' : '单次消耗+解锁重印'}）：`}
                              </span>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                              {sortedParty.map(mon => {
                                const info = elig?.partyMap[mon.uid];
                                const canLearn = Boolean(info?.canLearn);
                                const alreadyLearned = Boolean(info?.alreadyLearned);
                                const disabled = bagActionBusy || loadingElig || !canLearn;
                                const badgeText = loadingElig
                                  ? '核对中'
                                  : alreadyLearned
                                    ? '✓ 已学会'
                                    : canLearn
                                      ? '可学习'
                                      : '✕ 不可学';
                                const hintTitle = !loadingElig && !canLearn && !alreadyLearned && info?.origMethodsCn?.length
                                  ? `${mon.nickname || mon.nameCn} 无法通过技能机学习此招式（原版仅支持：${info.origMethodsCn.join(' / ')}）`
                                  : !loadingElig && !canLearn && !alreadyLearned
                                    ? `${mon.nickname || mon.nameCn} 的种族无法学习此技能机`
                                    : alreadyLearned
                                      ? `${mon.nickname || mon.nameCn} 已经掌握该招式`
                                      : `点击让 ${mon.nickname || mon.nameCn} 立即学会【${elig?.moveNameCn || extractTmMoveLabel(it.nameCn)}】`;
                                return (
                                  <button
                                    key={mon.uid}
                                    type="button"
                                    className={`btn ${canLearn ? 'btn-primary' : ''}`}
                                    disabled={disabled}
                                    title={hintTitle}
                                    style={{
                                      padding: '3px 7px',
                                      fontSize: 11,
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 4,
                                      opacity: loadingElig ? 0.72 : canLearn ? 1 : alreadyLearned ? 0.68 : 0.44,
                                      cursor: disabled ? 'not-allowed' : 'pointer',
                                    }}
                                    onClick={() => canLearn && void handleUseBagItemOnMon(it.id, mon)}
                                  >
                                    <PokemonSprite speciesId={mon.speciesId} num={mon.speciesNum} shiny={mon.shiny} pixel={isPixel} size={22} />
                                    <span>{mon.nickname || mon.nameCn}</span>
                                    <span
                                      style={{
                                        fontSize: 9.5,
                                        padding: '0 4px',
                                        borderRadius: 4,
                                        background: canLearn
                                          ? 'rgba(255,255,255,0.22)'
                                          : alreadyLearned
                                            ? 'rgba(16,185,129,0.16)'
                                            : 'rgba(148,163,184,0.2)',
                                        color: canLearn ? '#fff' : alreadyLearned ? '#059669' : 'var(--text-muted)',
                                        fontWeight: 700,
                                      }}
                                    >
                                      {badgeText}
                                    </span>
                                  </button>
                                );
                              })}
                              {!loadingElig && canLearnCount === 0 && (
                                <div style={{ width: '100%', fontSize: 10.5, color: 'var(--text-muted)', padding: '2px 2px 0' }}>
                                  当前同行队伍中暂无可通过技能机学会【{elig?.moveNameCn || extractTmMoveLabel(it.nameCn)}】的宝可梦。
                                </div>
                              )}
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: '3px 7px', fontSize: 11 }}
                                onClick={() => queueTmUseInStory(it.id, extractTmMoveLabel(it.nameCn), null)}
                              >
                                📖 填入剧情框由 AI 演绎
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  );
                })
              )}
            </div>
          );
        })()}

        {!sidePanelCollapsed && hudSubTab === 'quests' && (() => {
          const splitDisplayItems = (raw: string | string[] | undefined): string[] => {
            if (!raw) return [];
            const arr = Array.isArray(raw) ? raw : [raw];
            const out: string[] = [];
            for (const entry of arr) {
              if (typeof entry !== 'string') continue;
              for (const part of entry.split(/[;；\r\n]+/)) {
                const clean = part.replace(/^[\s•·\-*]+/, '').trim();
                if (clean) out.push(clean);
              }
            }
            return out;
          };
          const sideItems = splitDisplayItems(state.quests.side);
          const legendItems = splitDisplayItems(state.quests.legend);
          const nearbyItems = splitDisplayItems(state.worldEvents.nearby);
          const newsItems = splitDisplayItems(state.worldEvents.regionNews);
          const areaItems = splitDisplayItems(state.worldEvents.areaEvents);
          const handleArchiveQuest = async (kind: 'side' | 'legend', questText: string, mode: 'complete' | 'dismiss') => {
            try {
              const res = await api.completeSaveQuest(currentSave.id, { kind, questText, mode });
              setCurrentSave(res.save);
              showToast(res.message);
            } catch (err: any) {
              showToast(err?.message || String(err));
            }
          };
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9, fontSize: 12.5 }}>
              <div className="card" style={{ padding: 11 }}>
                <div style={{ fontWeight: 800, color: 'var(--gold)', marginBottom: 4 }}>
                  <ScrollText size={13} style={{ verticalAlign: 'middle' }} /> 主线考验
                </div>
                <div style={{ lineHeight: 1.55 }}>{state.quests.main || '暂无'}</div>
              </div>
              <div className="card" style={{ padding: 11 }}>
                <div style={{ fontWeight: 800, color: 'var(--accent)', marginBottom: 6 }}>支线委托（完成后可手动归档）</div>
                {sideItems.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)' }}>暂无进行中支线</div>
                ) : (
                  sideItems.map((q, i) => (
                    <div
                      key={i}
                      style={{
                        marginBottom: i === sideItems.length - 1 ? 0 : 7,
                        paddingBottom: i === sideItems.length - 1 ? 0 : 6,
                        borderBottom: i === sideItems.length - 1 ? 'none' : '1px dashed var(--border-color)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 8,
                        lineHeight: 1.5,
                      }}
                    >
                      <span style={{ flex: 1 }}>• {q}</span>
                      <span style={{ display: 'inline-flex', gap: 4, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '1px 6px', fontSize: 10 }}
                          title="标记此支线已完成并归档移除（发送前可撤回）"
                          onClick={() => void handleArchiveQuest('side', q, 'complete')}
                        >
                          ✓ 完成
                        </button>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '1px 5px', fontSize: 10 }}
                          title="清理过期或失效委托"
                          onClick={() => void handleArchiveQuest('side', q, 'dismiss')}
                        >
                          ✕
                        </button>
                      </span>
                    </div>
                  ))
                )}
              </div>
              <div className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontWeight: 800, color: 'var(--purple)' }}>传说与世界动态</div>
                {legendItems.length > 0 && (
                  <div>
                    {legendItems.map((q, i) => (
                      <div
                        key={i}
                        style={{
                          marginBottom: i === legendItems.length - 1 ? 0 : 6,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 8,
                          lineHeight: 1.55,
                        }}
                      >
                        <span style={{ flex: 1 }}>✦ {q}</span>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '1px 6px', fontSize: 10, flexShrink: 0 }}
                          title="归档已结束的传说线索"
                          onClick={() => void handleArchiveQuest('legend', q, 'complete')}
                        >
                          ✓ 归档
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div>
                    <div style={{ fontWeight: 800, color: 'var(--text-primary)', marginBottom: 2 }}>附近动态</div>
                    {nearbyItems.length === 0 ? (
                      <div style={{ color: 'var(--text-muted)' }}>周边暂平静</div>
                    ) : (
                      nearbyItems.map((item, i) => (
                        <div key={i} style={{ marginBottom: i === nearbyItems.length - 1 ? 0 : 4, lineHeight: 1.5 }}>
                          • {item}
                        </div>
                      ))
                    )}
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, color: 'var(--text-primary)', marginBottom: 2 }}>地区新闻</div>
                    {newsItems.length === 0 ? (
                      <div style={{ color: 'var(--text-muted)' }}>暂无最新播报</div>
                    ) : (
                      newsItems.map((item, i) => (
                        <div key={i} style={{ marginBottom: i === newsItems.length - 1 ? 0 : 4, lineHeight: 1.5 }}>
                          📰 {item}
                        </div>
                      ))
                    )}
                  </div>
                  {areaItems.length > 0 && (
                    <div>
                      <div style={{ fontWeight: 800, color: 'var(--text-primary)', marginBottom: 2 }}>区域事件</div>
                      {areaItems.map((item, i) => (
                        <div key={i} style={{ marginBottom: i === areaItems.length - 1 ? 0 : 4, lineHeight: 1.5 }}>
                          • {item}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {!sidePanelCollapsed && hudSubTab === 'npc' && (() => {
          const rivalsList = state.rivals || [];
          const rivalByName = new Map(rivalsList.map(r => [r.name, r]));
          const allRelNames = new Set<string>([
            ...Object.keys(state.relationships).filter(
              npc => !isPokemonEntityName(npc, { party: state.party, box: state.box }),
            ),
            ...rivalsList.map(r => r.name),
          ]);
          const sortedRelEntries = Array.from(allRelNames)
            .map(npc => ({
              npc,
              info: state.relationships[npc] || { affinity: 50, note: rivalByName.get(npc)?.persona || '宿命劲敌' },
              rival: rivalByName.get(npc),
            }))
            .sort((a, b) => {
              if (relationsSortBy === 'rival_first') {
                const ar = a.rival ? 1 : 0;
                const br = b.rival ? 1 : 0;
                if (ar !== br) return br - ar;
                return (b.info.affinity || 0) - (a.info.affinity || 0);
              }
              if (relationsSortBy === 'name') {
                return a.npc.localeCompare(b.npc, 'zh-CN');
              }
              return (b.info.affinity || 0) - (a.info.affinity || 0);
            });

          return (
            <div className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <div style={{ fontWeight: 800 }}>人际与宿敌 ({sortedRelEntries.length})</div>
                <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                  <select
                    className="select"
                    style={{ width: 102, padding: '2px 5px', fontSize: 10.5 }}
                    value={relationsSortBy}
                    onChange={e => setRelationsSortBy(e.target.value as any)}
                  >
                    <option value="affinity_desc">♥ 好感排序</option>
                    <option value="rival_first">🔥 劲敌优先</option>
                    <option value="name">🔤 姓名排序</option>
                  </select>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 6px', fontSize: 10.5 }}
                    onClick={() => setAddingRivalOpen(v => !v)}
                  >
                    🔥 劲敌
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 7px', fontSize: 10.5 }}
                    title="给任意 NPC 或角色上传自定义对话头像"
                    onClick={() => openAvatarUploadModal('')}
                  >
                    🖼️ 头像
                  </button>
                </div>
              </div>

              {addingRivalOpen && (
                <div style={{ padding: 8, background: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 800 }}>🔥 登记/更新宿命劲敌（动态成长对战阵容）</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                    <input className="input" style={{ fontSize: 11.5, padding: '3px 7px' }} placeholder="劲敌姓名（如 阿驯/小光）" value={newRivalName} onChange={e => setNewRivalName(e.target.value)} />
                    <input className="input" style={{ fontSize: 11.5, padding: '3px 7px' }} placeholder="王牌/搭档物种（如 帝王拿波）" value={newRivalStarter} onChange={e => setNewRivalStarter(e.target.value)} />
                  </div>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <input className="input" style={{ fontSize: 11.5, padding: '3px 7px', flex: 1 }} placeholder="头衔备注（如 宿命劲敌）" value={newRivalTitle} onChange={e => setNewRivalTitle(e.target.value)} />
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '3px 10px', fontSize: 11 }}
                      disabled={!newRivalName.trim()}
                      onClick={async () => {
                        try {
                          const res = await api.manageSaveRival(currentSave.id, {
                            action: 'upsert',
                            rival: {
                              name: newRivalName.trim(),
                              title: newRivalTitle.trim() || '宿命劲敌',
                              starterSpeciesId: newRivalStarter.trim() || 'lucario',
                            },
                          });
                          setCurrentSave(res.save);
                          setNewRivalName('');
                          setAddingRivalOpen(false);
                          showToast(`🔥 已将「${newRivalName.trim()}」登记为宿命劲敌！`);
                        } catch (err: any) {
                          showToast(err?.message || String(err));
                        }
                      }}
                    >
                      保存
                    </button>
                  </div>
                </div>
              )}

              {sortedRelEntries.map(({ npc, info, rival }) => {
                const npcAv = resolveSpeakerAvatar(npc, speakerRegistry);
                return (
                  <div key={npc} className="npc-contact-row">
                    <SpeakerAvatarBadge
                      avatar={npcAv}
                      isPixelSprite={isPixel}
                      size={38}
                      onClick={() => openAvatarUploadModal(npc)}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                          <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{npc}</strong>
                          {rival && (
                            <span className="tag-badge" style={{ fontSize: 9.5, padding: '0 5px', color: 'var(--gold)' }}>
                              🔥 劲敌 {rival.lossesAgainstPlayer}胜/{rival.winsAgainstPlayer}负
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                          <span style={{ color: 'var(--danger)', fontWeight: 700 }}>♥ {info.affinity}</span>
                          {rival && (
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '1px 6px', fontSize: 10 }}
                              disabled={isInActiveBattle}
                              title="发起劲敌切磋（按当前徽章进度动态生成劲敌成长队伍）"
                              onClick={() => {
                                sfx.play('battle_start');
                                void launchBattle({
                                  kind: 'rival',
                                  opponentName: npc,
                                  opponentTitle: rival.title || '宿命劲敌',
                                  fieldId: state.environment.fieldId,
                                  reason: `与宿命劲敌【${npc}】展开旅途切磋对决`,
                                });
                              }}
                            >
                              ⚔️ 切磋
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ padding: '1px 7px', fontSize: 10.5 }}
                            title={`打开洛托姆手机与【${npc}】远程私信通讯（通讯记录将自动挂载到下一幕剧情）`}
                            onClick={() => {
                              setPhoneTargetContact(npc);
                              setPhoneModalOpen(true);
                            }}
                          >
                            💬 通讯
                          </button>
                        </div>
                      </div>
                      {info.note && <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>{info.note}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}

        {/* Permanent Bottom Nearby Wild Pokémon Radar (Outside 4 Collapsible Sub-tabs!) */}
        {(() => {
          const nearbyList = state.nearbyPokemon || [];
          const hasShiny = nearbyList.some(p => p.shiny);
          const handleScanNearby = async () => {
            if (radarScanning || !currentSave) return;
            setRadarScanning(true);
            sfx.play('click');
            try {
              const res = await api.scanNearbyPokemon(currentSave.id);
              setCurrentSave(res.save);
              const foundShiny = (res.nearbyPokemon || []).some((p: any) => p.shiny);
              if (foundShiny) {
                sfx.play('medal');
                showToast('✨ 宝可雷达发出金色蜂鸣！附近探测到稀有闪光宝可梦！');
              } else {
                showToast(`📡 探测完成：在「${state.environment.location}」周边发现 ${res.nearbyPokemon.length} 种野生宝可梦`);
              }
            } catch (err: any) {
              showToast(`雷达扫描失败：${err?.message || err}`);
            } finally {
              setRadarScanning(false);
            }
          };

          return (
            <div className={`card nearby-radar-card ${hasShiny ? 'has-shiny' : ''}`}>
              <div className="nearby-radar-head">
                <button
                  type="button"
                  className="nearby-radar-toggle"
                  onClick={() => setRadarOpen(v => !v)}
                >
                  <span>📡 附近宝可梦</span>
                  <span className="tag-badge" style={{ fontSize: 10, padding: '0 6px' }}>
                    {nearbyList.length} 种{hasShiny ? ' · ✨闪光' : ''}
                  </span>
                  {radarOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '2px 7px', fontSize: 11 }}
                  disabled={radarScanning}
                  title="按当前地点生态与队伍等级本地扫描刷新（0 Token）"
                  onClick={() => void handleScanNearby()}
                >
                  <RotateCcw size={11} /> {radarScanning ? '扫描中' : '扫描'}
                </button>
              </div>

              {radarOpen && (
                <div className="nearby-radar-body">
                  {nearbyList.length === 0 ? (
                    <div className="nearby-radar-empty">
                      <div>推进剧情时自动更新附近野生生态，也可点右上角「扫描」立刻探测当前区域！</div>
                    </div>
                  ) : (
                    nearbyList.map(mon => {
                      const targetLv = mon.level || Math.max(5, Math.round(
                        state.party.length > 0
                          ? state.party.reduce((s, p) => s + (p.level || 5), 0) / state.party.length
                          : 10,
                      ));
                      return (
                        <div
                          key={mon.id}
                          className={`nearby-mon-row ${mon.shiny ? 'is-shiny' : ''}`}
                        >
                          <PokemonSprite
                            speciesId={mon.speciesId}
                            num={mon.speciesNum}
                            shiny={mon.shiny}
                            pixel={isPixel}
                            size={42}
                          />
                          <div className="nearby-mon-info">
                            <div className="nearby-mon-title">
                              <span>
                                {mon.shiny ? '✨ ' : ''}
                                {mon.nameCn}
                              </span>
                              {mon.count > 1 && (
                                <span className="nearby-count-chip">×{mon.count}</span>
                              )}
                              {mon.level && (
                                <span className="nearby-lv-chip">Lv.{mon.level}</span>
                              )}
                            </div>
                            <div className="nearby-mon-sub">
                              <span className={mon.shiny ? 'story-hl-gold' : ''}>{mon.status || '普通'}</span>
                              {mon.note && <span> · {mon.note}</span>}
                            </div>
                          </div>
                          <div className="nearby-mon-actions">
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '2px 6px', fontSize: 10.5 }}
                              title="填入剧情输入框靠近观察或接触"
                              onClick={() => {
                                const desc = `我注意到附近的${mon.shiny ? '闪光' : ''}${mon.nameCn}${mon.count > 1 ? `群（约${mon.count}只）` : ''}，放轻脚步靠过去观察并试着接触。`;
                                setInput(desc);
                                setMobileHudOpen(false);
                                sfx.play('click');
                                window.setTimeout(() => composerRef.current?.focus(), 40);
                              }}
                            >
                              遭遇
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger"
                              style={{ padding: '2px 6px', fontSize: 10.5 }}
                              title="直接进入回合制野生对战与收服"
                              onClick={() => {
                                setMobileHudOpen(false);
                                sfx.play('battle_start');
                                void launchBattle({
                                  presetBattle: 'wild',
                                  kind: 'wild',
                                  shiny: mon.shiny,
                                  opponentName: `野生${mon.shiny ? '闪光' : ''}${mon.nameCn}`,
                                  opponentTitle: state.environment.location,
                                  speciesIds: [mon.speciesId],
                                  levels: [targetLv],
                                  fieldId: state.environment.fieldId,
                                  reason: `在${state.environment.location}通过附近宝可梦雷达遭遇了${mon.shiny ? '稀有闪光' : '野生'}${mon.nameCn}`,
                                });
                              }}
                            >
                              开战
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* Permanent Bottom Rotom Phone Entry (Outside 4 Collapsible Sub-tabs, no suffix!) */}
        {(() => {
          const phone = currentSave.phone;
          const eggCount = phone?.nurseryEggs?.length || 0;
          const readyEggs = (phone?.nurseryEggs || []).filter(e => e.stepsRemaining <= 0).length;
          const linkedCount =
            (phone?.forumThreads || []).filter(t => t.injectedToStory).length +
            (phone?.chatThreads || []).filter(c => c.syncToStory && c.messages.length > 0).length;
          const phoneBtnLabel = idProfile.isWildPokemon
            ? '🐾 荒野见闻终端'
            : idProfile.isOrgMember && idProfile.orgMeta
              ? `${idProfile.orgMeta.emblem} ${idProfile.orgMeta.name}加密终端`
              : '洛托姆手机';
          return (
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', fontSize: 12.5, padding: '8px 10px', justifyContent: 'center', flexWrap: 'wrap', gap: 5 }}
              title="打开洛托姆手机"
              onClick={() => {
                setPhoneTargetContact(undefined);
                setPhoneModalOpen(true);
              }}
            >
              <Smartphone size={14} /> {phoneBtnLabel}
              {readyEggs > 0 ? (
                <span className="tag-badge" style={{ fontSize: 10, padding: '0 5px', background: 'var(--gold)', color: '#111' }}>
                  🥚可孵{readyEggs}
                </span>
              ) : eggCount > 0 || linkedCount > 0 ? (
                <span className="tag-badge" style={{ fontSize: 10, padding: '0 5px', background: 'rgba(255,255,255,0.22)', color: '#fff' }}>
                  {eggCount > 0 ? `🥚${eggCount}` : ''}{eggCount > 0 && linkedCount > 0 ? '·' : ''}{linkedCount > 0 ? `📌${linkedCount}` : ''}
                </span>
              ) : null}
            </button>
          );
        })()}
      </aside>
      </>
        );
      })()}

      {/* Custom NPC / Character Avatar Interactive Drag & Crop Modal */}
      {avatarModalName !== null && (
        <NpcAvatarModal
          initialName={avatarModalName === '__new__' ? '' : avatarModalName}
          speakerRegistry={speakerRegistry}
          knownNpcs={Object.keys(state.relationships || {})}
          isPixelSprite={isPixel}
          onClose={() => setAvatarModalName(null)}
          onOpenPokemonFraming={(speciesId, speciesNum, nameCn, shiny) => {
            const matched = [...state.party, ...state.box].find(
              p => p.speciesId.toLowerCase() === speciesId.toLowerCase(),
            );
            setFramingTargetMon(
              matched || ({ speciesId, speciesNum, nameCn, shiny: Boolean(shiny) } as PokemonInstance),
            );
          }}
        />
      )}

      {/* Quick Interactive Region Map Modal */}
      {mapModalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1020 }} onClick={() => setMapModalOpen(false)}>
          <div
            className="modal-panel"
            style={{ width: 'min(1060px, 95vw)', maxHeight: '92vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 15, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <MapIcon size={16} color="var(--accent)" /> 🗺️ 宝可梦世界高清交互地图
              </strong>
              <button type="button" className="btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setMapModalOpen(false)}>
                <X size={14} /> 关闭
              </button>
            </div>
            <RegionMapViewer compact onCloseModal={() => setMapModalOpen(false)} />
          </div>
        </div>
      )}

      {/* Card PC Box Modal (Non-Battle Mobile/Pokedex Remote Access) */}
      {boxModalOpen && (
        <BoxModal
          save={currentSave}
          isPixel={isPixel}
          inBattle={isInActiveBattle}
          onClose={() => setBoxModalOpen(false)}
          onSaveUpdated={updated => setCurrentSave(updated)}
          onInspectPokemon={mon => openPokemonDetailModal(mon, 'stats')}
          showToast={showToast}
        />
      )}

      {/* Card All-Route Badge & Honor Medal Case Modal (6 Galleries, 165 Items) */}
      {badgeModalOpen && (() => {
        const curProfile = resolveIdentityUiProfile(state.trainer.identity, state.trainer.origin);
        const modalInitCat: BadgeGalleryCategoryId = hudBadgeView?.startsWith('honor:')
          ? (hudBadgeView.slice(6) as BadgeGalleryCategoryId)
          : hudBadgeView?.startsWith('gym:')
            ? 'gym'
            : curProfile.defaultBadgeCategory;
        const modalInitReg = hudBadgeView?.startsWith('gym:')
          ? hudBadgeView.slice(4)
          : state.environment.region;
        return (
          <BadgeCaseModal
            save={currentSave}
            initialCategory={modalInitCat}
            initialRegion={modalInitReg}
            onClose={() => setBadgeModalOpen(false)}
            onSaveUpdated={updated => setCurrentSave(updated)}
            showToast={showToast}
          />
        );
      })()}

      {/* Card Rotom Phone Suite Modal */}
      {phoneModalOpen && (
        <PhoneModal
          save={currentSave}
          isPixel={isPixel}
          inBattle={isInActiveBattle}
          initialContactName={phoneTargetContact}
          onClose={() => {
            setPhoneModalOpen(false);
            setPhoneTargetContact(undefined);
          }}
          onSaveUpdated={updated => setCurrentSave(updated)}
          showToast={showToast}
        />
      )}

      {poffinModalOpen && (
        <PoffinCookingModal
          save={currentSave}
          isPixel={isPixel}
          onClose={() => setPoffinModalOpen(false)}
          onSaveUpdated={updated => setCurrentSave(updated)}
          showToast={showToast}
        />
      )}

      {framingTargetMon && (
        <SpriteFramingModal
          speciesId={framingTargetMon.speciesId}
          speciesNum={framingTargetMon.speciesNum}
          nameCn={framingTargetMon.nickname || framingTargetMon.nameCn}
          shiny={framingTargetMon.shiny}
          onClose={() => setFramingTargetMon(null)}
        />
      )}

      {galleryModalOpen && Boolean(config.illustration?.enabled) && (
        <IllustrationGalleryModal
          save={currentSave}
          onSaveUpdated={updated => setCurrentSave(updated)}
          onClose={() => setGalleryModalOpen(false)}
          showToast={showToast}
        />
      )}

      {/* Pokemon Full Stats Summary & Hidden Moves Loadout Modal (stacks above BoxModal) */}
      {detailModalMon && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 1100 }}
          onClick={() => {
            if (!detailModalBusy) {
              clearMoveHover();
              setDetailModalMon(null);
            }
          }}
        >
          <div
            className="modal-panel"
            style={{ width: 'min(780px, 94vw)', maxHeight: '88vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}
            onClick={e => e.stopPropagation()}
          >
            {/* Header Summary Banner */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <PokemonSprite
                  speciesId={detailModalMon.speciesId}
                  num={detailModalMon.speciesNum}
                  shiny={detailModalMon.shiny}
                  pixel={isPixel}
                  size={88}
                />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 16 }}>
                      {detailModalMon.isPartner ? '★ ' : ''}
                      {detailModalMon.nickname ? `${detailModalMon.nickname}（${detailModalMon.nameCn}）` : detailModalMon.nameCn}
                      {detailModalMon.shiny ? ' ✨' : ''}
                    </strong>
                    {detailModalMon.gender === 'M' && <span style={{ color: '#38bdf8', fontWeight: 900 }}>♂</span>}
                    {detailModalMon.gender === 'F' && <span style={{ color: '#f472b6', fontWeight: 900 }}>♀</span>}
                    <span className="tag-badge" style={{ fontSize: 11.5 }}>Lv.{detailModalMon.level}</span>
                    {detailModalData?.summary.types.map((t, i) => (
                      <span
                        key={t}
                        className="type-pill"
                        style={{ background: TYPE_COLORS[t] || '#64748b', fontSize: 10.5 }}
                      >
                        {detailModalData.summary.typesCn[i] || TYPE_CN[t] || t}
                      </span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 5, fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    {detailModalData?.summary && (
                      <>
                        {(() => {
                          const nat = NATURES_CN[detailModalData.summary.nature];
                          const plusLabel = STAT_META.find(s => s.key === nat?.plus)?.short;
                          const minusLabel = STAT_META.find(s => s.key === nat?.minus)?.short;
                          return (
                            <span>
                              性格：<strong>{nat?.cn || detailModalData.summary.nature}</strong>
                              {plusLabel && minusLabel ? (
                                <>
                                  {' '}(<span style={{ color: 'var(--danger)' }}>+{plusLabel}</span>{' '}
                                  <span style={{ color: 'var(--accent)' }}>-{minusLabel}</span>)
                                </>
                              ) : ' (均衡)'}
                            </span>
                          );
                        })()}
                        <span>· 亲密度 <strong>{detailModalData.summary.happiness}</strong>/255</span>
                        {detailModalData.summary.isPartner ? (
                          <span style={{ color: 'var(--gold)', fontWeight: 800 }}>
                            · ★ {PARTNER_TIER_LABEL[detailModalData.summary.effectivePartnerTier] || '核心搭档'}
                          </span>
                        ) : (
                          (() => {
                            const grade = evaluateIvPotential(detailModalData.summary.ivs);
                            return (
                              <span
                                style={{ color: grade.color, fontWeight: 800 }}
                                title={`个体总和 ${grade.total}/${grade.maxTotal}（非搭档，亲密度≥200 触发羁绊后可觉醒为搭档）`}
                              >
                                · 潜力：{grade.label} ({grade.total}/{grade.maxTotal})
                              </span>
                            );
                          })()
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                {detailModalData?.summary && !detailModalData.summary.inBox && detailModalData.summary.partyIndex > 0 && (
                  <button
                    type="button"
                    className="btn btn-gold"
                    style={{ padding: '4px 9px', fontSize: 11.5 }}
                    disabled={detailModalBusy || detailModalData.inBattle || isInActiveBattle}
                    onClick={handleSetLeadPokemon}
                  >
                    <Star size={12} /> 设为首发
                  </button>
                )}
                {detailModalData?.summary && !detailModalData.summary.inBox && state.party.length > 1 && (
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '4px 9px', fontSize: 11.5 }}
                    disabled={detailModalBusy || detailModalData.inBattle || isInActiveBattle}
                    title="存入正辉电脑盒子（自动回满 HP 并清除异常）"
                    onClick={handleDepositFromDetail}
                  >
                    <HardDrive size={12} /> 存入盒子
                  </button>
                )}
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  title="单独调整这只宝可梦在固定头像框内的放大倍率与居中位置"
                  onClick={() => setFramingTargetMon(detailModalMon)}
                >
                  🔍 头像范围
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  disabled={detailModalBusy}
                  onClick={() => {
                    clearMoveHover();
                    setDetailModalMon(null);
                  }}
                >
                  关闭
                </button>
              </div>
            </div>

            {/* Inner Sub-tabs: Stats Summary vs Hidden Moves Config */}
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`btn ${detailModalTab === 'stats' ? 'btn-primary' : ''}`}
                style={{ padding: '6px 12px', fontSize: 12.5 }}
                onClick={() => {
                  clearMoveHover();
                  setDetailModalTab('stats');
                }}
              >
                <BarChart3 size={14} /> 能力与数值档案
              </button>
              <button
                type="button"
                className={`btn ${detailModalTab === 'moves' ? 'btn-primary' : ''}`}
                style={{ padding: '6px 12px', fontSize: 12.5 }}
                onClick={() => {
                  clearMoveHover();
                  setDetailModalTab('moves');
                }}
              >
                <Zap size={14} /> 招式配置 ({detailModalData ? `${detailModalData.activeIds.length}/4` : `${detailModalMon.moves.length}/4`})
                {detailModalData && detailModalData.learnedMoves.length > detailModalData.activeIds.length
                  ? ` · 招式库 ${detailModalData.learnedMoves.length}`
                  : ''}
              </button>
            </div>

            {!detailModalData ? (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>正在计算宝可梦数值与招式库……</div>
            ) : detailModalTab === 'stats' ? (
              <>
                {/* HP / EXP & Core Traits */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 10 }}>
                  <div className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 7 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 800 }}>
                      <span>
                        ❤️ 体力 HP
                        {detailModalData.summary.status && STATUS_BADGE_CN[detailModalData.summary.status]
                          ? `（${STATUS_BADGE_CN[detailModalData.summary.status]}）`
                          : ''}
                      </span>
                      <span>{detailModalData.summary.currentHp} / {detailModalData.summary.maxHp}</span>
                    </div>
                    <div className="hp-track" style={{ height: 8 }}>
                      {(() => {
                        const pct = Math.round((detailModalData.summary.currentHp / Math.max(1, detailModalData.summary.maxHp)) * 100);
                        return (
                          <div
                            className={`hp-fill ${pct > 50 ? 'hp-high' : pct > 20 ? 'hp-mid' : 'hp-low'}`}
                            style={{ width: `${pct}%` }}
                          />
                        );
                      })()}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                      <span>✨ 经验值 EXP</span>
                      <span>{detailModalData.summary.exp} / {detailModalData.summary.nextLevelExp}</span>
                    </div>
                    <div className="mon-stat-bar-track" style={{ height: 6 }}>
                      <div
                        className="mon-stat-bar-fill"
                        style={{
                          width: `${Math.min(100, Math.round((detailModalData.summary.exp / Math.max(1, detailModalData.summary.nextLevelExp)) * 100))}%`,
                          background: 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>

                  <div className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12 }}>
                    <div>
                      <span style={{ color: 'var(--text-muted)' }}>特性：</span>
                      <strong>{detailModalData.summary.abilityCn}</strong>
                      {detailModalData.summary.isIllegalAbility && (
                        <span className="tag-badge" style={{ marginLeft: 5, fontSize: 10, color: 'var(--purple)' }}>特殊特性</span>
                      )}
                      {detailModalData.summary.abilityDesc && (
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2, lineHeight: 1.45 }}>
                          {detailModalData.summary.abilityDesc}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 4, borderTop: '1px dashed var(--border-color)', flexWrap: 'wrap' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                        <span style={{ color: 'var(--text-muted)' }}>携带道具：</span>
                        {detailModalData.summary.itemCn && (
                          <ItemIcon itemId={detailModalData.summary.itemId} nameCn={detailModalData.summary.itemCn} size={20} />
                        )}
                        <strong>{detailModalData.summary.itemCn || '无'}</strong>
                        {!detailModalData.inBattle && !isInActiveBattle && (
                          <>
                            {detailModalData.summary.itemId && (
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: '1px 6px', fontSize: 10.5 }}
                                disabled={detailModalBusy}
                                onClick={() => void handleEquipItemOnMon(detailModalMon.uid, '', true)}
                              >
                                卸下
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '1px 6px', fontSize: 10.5 }}
                              disabled={detailModalBusy}
                              onClick={() => setDetailEquipOpen(v => !v)}
                            >
                              {detailEquipOpen ? '收起' : detailModalData.summary.itemId ? '更换' : '+ 装备'}
                            </button>
                          </>
                        )}
                      </span>
                      <span>
                        <span style={{ color: 'var(--text-muted)' }}>太晶属性：</span>
                        <span
                          className="type-pill"
                          style={{ background: TYPE_COLORS[detailModalData.summary.teraType] || '#64748b', fontSize: 10 }}
                        >
                          {TYPE_CN[detailModalData.summary.teraType] || detailModalData.summary.teraType}
                        </span>
                      </span>
                    </div>
                    {detailEquipOpen && !detailModalData.inBattle && !isInActiveBattle && (() => {
                      const equippableBag = Object.entries(state.bag)
                        .filter(([k, cnt]) => cnt > 0 && BAG_ITEM_CATALOG[normalizeBagItemKey(k)]?.equippable)
                        .map(([k, cnt]) => {
                          const norm = normalizeBagItemKey(k);
                          return { rawKey: k, norm, count: cnt, nameCn: BAG_ITEM_CATALOG[norm]?.nameCn || k };
                        });
                      return (
                        <div style={{ padding: '6px 8px', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                          {equippableBag.length === 0 ? (
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              当前背包暂无可携带道具（可在洛托姆手机「友好商店」购买进化奇石/安抚之铃/吃剩的东西等）
                            </span>
                          ) : (
                            equippableBag.map(eq => (
                              <button
                                key={eq.rawKey}
                                type="button"
                                className="btn"
                                disabled={detailModalBusy}
                                style={{ padding: '2px 7px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                onClick={() => void handleEquipItemOnMon(detailModalMon.uid, eq.rawKey, true)}
                              >
                                <ItemIcon itemId={eq.norm} nameCn={eq.nameCn} size={16} />
                                <span>{eq.nameCn} ×{eq.count}</span>
                              </button>
                            ))
                          )}
                        </div>
                      );
                    })()}
                    {(() => {
                      const bId = detailModalData.summary.ballId || 'pokeball';
                      const bCn = detailModalData.summary.ballCn || BAG_ITEM_CATALOG[bId]?.nameCn || '精灵球';
                      const bDesc = detailModalData.summary.ballDesc || BAG_ITEM_CATALOG[bId]?.desc || '';
                      return (
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                            paddingTop: 4,
                            borderTop: '1px dashed var(--border-color)',
                          }}
                          title={bDesc || bCn}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <span style={{ color: 'var(--text-muted)' }}>捕获球种：</span>
                            <ItemIcon itemId={bId} nameCn={bCn} size={20} />
                            <strong>{bCn}</strong>
                          </span>
                          {bDesc && (
                            <span style={{ fontSize: 10.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 210 }}>
                              {bDesc}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Mainline Evolution Candidates & One-Click Evolution Card */}
                {detailModalData.evolutionCandidates && detailModalData.evolutionCandidates.length > 0 && (
                  <div
                    className="card"
                    style={{
                      padding: 11,
                      borderColor: detailModalData.evolutionCandidates.some(c => c.ready)
                        ? 'var(--gold)'
                        : undefined,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 13, color: detailModalData.evolutionCandidates.some(c => c.ready) ? 'var(--gold)' : 'var(--text-primary)' }}>
                        ✨ 进化路线与形态突破（{detailModalData.evolutionCandidates.length} 条分支）
                      </strong>
                      {detailModalData.evolutionCandidates.some(c => c.heldEverstone) && (
                        <span style={{ fontSize: 11, color: 'var(--gold)', fontWeight: 700 }}>
                          🪨 当前携带着【不变之石】，等级/亲密度进化已被抑制（卸下即可进化）
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                      {detailModalData.evolutionCandidates.map(cand => (
                        <div
                          key={cand.targetSpeciesId}
                          style={{
                            padding: '7px 9px',
                            borderRadius: 'var(--radius-sm)',
                            border: cand.ready ? '1.5px solid var(--gold)' : '1px solid var(--border-color)',
                            background: cand.ready ? 'rgba(245, 158, 11, 0.1)' : 'var(--bg-subtle)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 9,
                          }}
                        >
                          <PokemonSprite
                            speciesId={cand.targetSpeciesId}
                            num={cand.targetSpeciesNum}
                            shiny={detailModalData.summary.shiny}
                            pixel={isPixel}
                            size={44}
                          />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: 12.5 }}>{cand.targetNameCn}</strong>
                              {cand.targetTypes.map((t, ti) => (
                                <span
                                  key={t}
                                  className="type-pill"
                                  style={{ background: TYPE_COLORS[t] || '#64748b', fontSize: 9.5, padding: '0 5px' }}
                                >
                                  {cand.targetTypesCn[ti] || TYPE_CN[t] || t}
                                </span>
                              ))}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                              条件：{cand.conditionCn}
                            </div>
                          </div>
                          {cand.ready && !detailModalData.inBattle && !isInActiveBattle && (
                            <button
                              type="button"
                              className="btn btn-gold"
                              disabled={detailModalBusy}
                              style={{ padding: '4px 9px', fontSize: 11, flexShrink: 0 }}
                              onClick={() => void handleEvolveFromDetail(cand)}
                            >
                              ✨ 进化
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Partner 6-Stat Growth Focus Picker */}
                {detailModalData.summary.isPartner && (
                  <div className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 6, borderColor: 'var(--gold)' }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--gold)' }}>
                      ★ 搭档六维种族补正偏向（点击勾选 1~3 项重点培育方向，随命令等级自动分配补正点数）
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {STAT_META.map(st => {
                        const curFocus: StatKey[] = detailModalMon.partnerFocus || ['atk', 'spa', 'spe'];
                        const active = curFocus.includes(st.key);
                        return (
                          <button
                            key={st.key}
                            type="button"
                            className={`btn ${active ? 'btn-gold' : ''}`}
                            style={{ padding: '3px 9px', fontSize: 11.5 }}
                            disabled={detailModalBusy}
                            onClick={async () => {
                              const nextFocus = active
                                ? curFocus.length > 1
                                  ? curFocus.filter(k => k !== st.key)
                                  : curFocus
                                : [...curFocus, st.key].slice(-3);
                              setDetailModalBusy(true);
                              try {
                                const res = await api.setPokemonPartnerFocus(currentSave.id, detailModalMon.uid, nextFocus);
                                setCurrentSave(res.save);
                                const updatedMon = [...res.save.state.party, ...res.save.state.box].find(p => p.uid === detailModalMon.uid);
                                if (updatedMon) {
                                  setDetailModalMon(updatedMon);
                                  const fresh = await api.getPokemonMoves(currentSave.id, detailModalMon.uid);
                                  setDetailModalData({
                                    ...fresh,
                                    inBattle: fresh.inBattle || isInActiveBattle,
                                    activeIds: Array.from(new Set(fresh.activeMoves.map(m => m.id))).slice(0, 4),
                                  });
                                }
                                showToast('★ 已更新搭档六维培育偏向！');
                              } catch (err: any) {
                                showToast(err?.message || String(err));
                              } finally {
                                setDetailModalBusy(false);
                              }
                            }}
                          >
                            {active ? '★ ' : ''}{st.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 6-Stat Real Values + Base / IV / EV Breakdown */}
                <div className="card" style={{ padding: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                    <strong style={{ fontSize: 13 }}>📊 六维能力面板（与回合制战斗引擎 100% 同步）</strong>
                    <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      种族值总和：<strong>{detailModalData.summary.effectiveBst}</strong>
                      {detailModalData.summary.effectiveBst !== detailModalData.summary.rawBst
                        ? `（原 ${detailModalData.summary.rawBst} → 搭档补正）`
                        : ''}
                      {' · '}努力值：<strong>{detailModalData.summary.evTotal}</strong>/510
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '64px 52px 1fr 82px 46px 46px',
                        gap: 8,
                        fontSize: 11,
                        color: 'var(--text-muted)',
                        fontWeight: 700,
                        paddingBottom: 3,
                        borderBottom: '1px solid var(--border-color)',
                      }}
                    >
                      <span>能力</span>
                      <span style={{ textAlign: 'right' }}>实值</span>
                      <span>能力条</span>
                      <span style={{ textAlign: 'right' }}>种族值</span>
                      <span style={{ textAlign: 'right' }}>个体</span>
                      <span style={{ textAlign: 'right' }}>努力</span>
                    </div>

                    {STAT_META.map(meta => {
                      const val = detailModalData.summary.stats[meta.key];
                      const rawBase = detailModalData.summary.rawBaseStats[meta.key];
                      const effBase = detailModalData.summary.effectiveBaseStats[meta.key];
                      const iv = detailModalData.summary.ivs[meta.key];
                      const ev = detailModalData.summary.evs[meta.key];
                      const isPlus = detailModalData.summary.naturePlus === meta.key;
                      const isMinus = detailModalData.summary.natureMinus === meta.key;
                      const barScale = Math.max(120, Math.round(detailModalData.summary.level * 3.8 + 45));
                      const barPct = Math.min(100, Math.round((val / barScale) * 100));
                      return (
                        <div
                          key={meta.key}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '64px 52px 1fr 82px 46px 46px',
                            gap: 8,
                            alignItems: 'center',
                            fontSize: 12.5,
                          }}
                        >
                          <span
                            style={{
                              fontWeight: 800,
                              color: isPlus ? 'var(--danger)' : isMinus ? 'var(--accent)' : 'var(--text-primary)',
                            }}
                          >
                            {meta.label}
                            {isPlus ? '↑' : isMinus ? '↓' : ''}
                          </span>
                          <strong style={{ textAlign: 'right', fontSize: 13.5 }}>{val}</strong>
                          <div className="mon-stat-bar-track">
                            <div className="mon-stat-bar-fill" style={{ width: `${barPct}%`, background: meta.color }} />
                          </div>
                          <span style={{ textAlign: 'right', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                            {effBase !== rawBase ? (
                              <>
                                <span style={{ opacity: 0.55 }}>{rawBase}→</span>
                                <strong style={{ color: 'var(--gold)' }}>{effBase}</strong>
                              </>
                            ) : (
                              effBase
                            )}
                          </span>
                          <span
                            style={{
                              textAlign: 'right',
                              fontSize: 11.5,
                              fontWeight: iv === 31 ? 800 : 500,
                              color: iv === 31 ? 'var(--gold)' : 'var(--text-secondary)',
                            }}
                          >
                            {iv}
                          </span>
                          <span style={{ textAlign: 'right', fontSize: 11.5, color: ev > 0 ? 'var(--accent)' : 'var(--text-muted)' }}>
                            {ev}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Compact Equipped Moves Preview with Quick Jump to Moves Tab */}
                <div className="card" style={{ padding: 11 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong style={{ fontSize: 12.5 }}>⚡ 当前出战招式（{detailModalData.activeMoves.length} / 4）</strong>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '3px 9px', fontSize: 11.5 }}
                      onClick={() => setDetailModalTab('moves')}
                    >
                      {detailModalData.inBattle || isInActiveBattle ? '🔒 查看招式库（战中锁定）' : '⚡ 调整出战 4 招 / 招式库 →'}
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 6 }}>
                    {detailModalData.activeMoves.map((mv, idx) => (
                      <div
                        key={`${mv.id}_${idx}`}
                        onMouseEnter={e => showMoveHover(mv, e)}
                        onMouseMove={moveHoverTrack}
                        onMouseLeave={clearMoveHover}
                        style={{
                          padding: '6px 9px',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--border-color)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: 12,
                          cursor: 'help',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 800 }}>{mv.nameCn}</div>
                          <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                            {mv.categoryCn} · 威力 {mv.basePower || '—'} · 命中 {mv.accuracy === true ? '必中' : `${mv.accuracy}%`}
                          </div>
                        </div>
                        <span className="type-pill" style={{ background: TYPE_COLORS[mv.type] || '#64748b', fontSize: 10 }}>
                          {mv.typeCn}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                {(detailModalData.inBattle || isInActiveBattle) && (
                  <div className="card" style={{ padding: '8px 12px', borderColor: 'var(--danger)', color: 'var(--danger)', fontSize: 12.5, fontWeight: 700 }}>
                    ⚔️ 当前正在战斗中：已锁定出战 4 招，请等待战斗结束后再重新备战调整！
                  </div>
                )}

                {/* Active 4 Battle Loadout */}
                <div className="card" style={{ padding: 12 }}>
                  <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8 }}>
                    🎯 当前出战招式槽（{detailModalData.activeIds.length} / 4，战斗中锁定使用）
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 7 }}>
                    {detailModalData.activeIds.map((id, idx) => {
                      const mv = detailModalData.learnedMoves.find(m => m.id === id);
                      const locked = detailModalData.inBattle || isInActiveBattle || detailModalBusy;
                      return (
                        <div
                          key={`${id}_${idx}`}
                          onMouseEnter={e => showMoveHover(mv, e)}
                          onMouseMove={moveHoverTrack}
                          onMouseLeave={clearMoveHover}
                          style={{
                            padding: '7px 10px',
                            border: '1px solid var(--accent)',
                            borderRadius: 'var(--radius-sm)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                            background: 'rgba(56, 189, 248, 0.08)',
                            cursor: 'help',
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <strong style={{ fontSize: 13 }}>{idx + 1}. {mv?.nameCn || id}</strong>
                              {mv && (
                                <span className="type-pill" style={{ background: TYPE_COLORS[mv.type] || '#64748b', fontSize: 10 }}>
                                  {mv.typeCn}
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                              {mv ? `${mv.categoryCn} · 威力 ${mv.basePower || '—'} · 命中 ${mv.accuracy === true ? '必中' : `${mv.accuracy}%`}` : ''}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '2px 6px', fontSize: 11 }}
                              disabled={locked || idx === 0}
                              onClick={() => {
                                const arr = [...detailModalData.activeIds];
                                [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                                setDetailModalData({ ...detailModalData, activeIds: arr });
                              }}
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '2px 7px', fontSize: 11 }}
                              disabled={locked || detailModalData.activeIds.length <= 1}
                              onClick={() => {
                                setDetailModalData({
                                  ...detailModalData,
                                  activeIds: detailModalData.activeIds.filter(x => x !== id),
                                });
                              }}
                            >
                              卸下
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Permanent Learned Moves Pool */}
                <div className="card" style={{ padding: 12 }}>
                  <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8 }}>
                    📚 已掌握招式库（共 {detailModalData.learnedMoves.length} 招 · 升级/技能机/教学永久记忆）
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
                    {detailModalData.learnedMoves.map(mv => {
                      const equipped = detailModalData.activeIds.includes(mv.id);
                      const locked = detailModalData.inBattle || isInActiveBattle || detailModalBusy;
                      return (
                        <button
                          key={mv.id}
                          type="button"
                          className={`btn ${equipped ? 'btn-primary' : ''}`}
                          style={{
                            justifyContent: 'space-between',
                            padding: '6px 9px',
                            textAlign: 'left',
                            fontSize: 12,
                            opacity: equipped ? 0.95 : 1,
                          }}
                          disabled={locked}
                          onMouseEnter={e => showMoveHover(mv, e)}
                          onMouseMove={moveHoverTrack}
                          onMouseLeave={clearMoveHover}
                          onClick={() => {
                            if (equipped) {
                              if (detailModalData.activeIds.length <= 1) {
                                showToast('至少保留 1 个出战招式！');
                                return;
                              }
                              setDetailModalData({
                                ...detailModalData,
                                activeIds: detailModalData.activeIds.filter(x => x !== mv.id),
                              });
                            } else {
                              if (detailModalData.activeIds.length >= 4) {
                                showToast('出战槽已满 4 招，请先点击上方「卸下」腾出空位！');
                                return;
                              }
                              if (detailModalData.activeIds.includes(mv.id)) return;
                              setDetailModalData({
                                ...detailModalData,
                                activeIds: [...detailModalData.activeIds, mv.id],
                              });
                            }
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 800 }}>
                              {equipped ? '✓ ' : '+ '}{mv.nameCn}
                            </div>
                            <div style={{ fontSize: 10.5, opacity: 0.8 }}>
                              {mv.categoryCn} · 威力 {mv.basePower || '—'}
                            </div>
                          </div>
                          <span className="type-pill" style={{ background: TYPE_COLORS[mv.type] || '#64748b', fontSize: 10 }}>
                            {mv.typeCn}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Bag TMs — routed to Story LLM + <state_patch> instead of direct local consumption */}
                {detailModalData.tmsInBag.length > 0 && (
                  <div className="card" style={{ padding: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                      <div style={{ fontWeight: 800, fontSize: 13 }}>
                        💿 背包里的技能机（交由剧情 AI 演绎与变量结算 · 共 {detailModalData.tmsInBag.length} 种）
                      </div>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        不会直接扣除，填入剧情行动由 LLM 跑变量
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 6, maxHeight: 170, overflowY: 'auto' }}>
                      {detailModalData.tmsInBag.map(tm => {
                        const mv = tm.moveDetail;
                        const moveLabel = mv?.nameCn || extractTmMoveLabel(tm.bagKey);
                        const locked = detailModalData.inBattle || isInActiveBattle || streaming;
                        const canUse = !tm.alreadyLearned && tm.compatible;
                        return (
                          <div
                            key={tm.bagKey}
                            onMouseEnter={e => mv && showMoveHover(mv, e)}
                            onMouseMove={moveHoverTrack}
                            onMouseLeave={clearMoveHover}
                            style={{
                              padding: '7px 9px',
                              borderRadius: 'var(--radius-sm)',
                              border: '1px solid var(--border-color)',
                              background: canUse ? 'var(--bg-subtle)' : undefined,
                              opacity: tm.alreadyLearned || !tm.compatible ? 0.72 : 1,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 5,
                              fontSize: 12,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                                <ItemIcon itemId={tm.bagKey} nameCn={tm.bagKey} size={20} />
                                <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {tm.bagKey}
                                </strong>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                                {mv && (
                                  <span className="type-pill" style={{ background: TYPE_COLORS[mv.type] || '#64748b', fontSize: 10 }}>
                                    {mv.typeCn}
                                  </span>
                                )}
                                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>×{tm.count}</span>
                              </div>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                              {tm.alreadyLearned ? (
                                <span style={{ fontSize: 11, color: 'var(--green)', fontWeight: 700 }}>✓ 已掌握</span>
                              ) : tm.compatible ? (
                                <>
                                  <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                    {mv ? `${mv.categoryCn} · 威 ${mv.basePower || '—'}` : '可学习'}
                                  </span>
                                  <button
                                    type="button"
                                    className="btn btn-primary"
                                    style={{ padding: '2px 8px', fontSize: 11 }}
                                    disabled={locked}
                                    onClick={() => queueTmUseInStory(tm.bagKey, moveLabel, detailModalMon)}
                                  >
                                    📖 剧情使用
                                  </button>
                                </>
                              ) : (
                                <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                                  {tm.origMethodLabelsCn && tm.origMethodLabelsCn.length > 0
                                    ? `不可用技能机 · 原途径：${tm.origMethodLabelsCn.join(' / ')}`
                                    : '该物种全世代无法用技能机学习'}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <button
                    type="button"
                    className="btn"
                    style={{ fontSize: 12 }}
                    onClick={() => {
                      setDetailModalMon(null);
                      setTab('pokedex');
                    }}
                  >
                    📘 前往图鉴查看全招式表与学招途径
                  </button>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn"
                      disabled={detailModalBusy}
                      onClick={() => {
                        clearMoveHover();
                        setDetailModalTab('stats');
                      }}
                    >
                      返回数值
                    </button>
                    <button
                      className="btn btn-primary"
                      disabled={detailModalBusy || detailModalData.inBattle || isInActiveBattle}
                      onClick={handleSaveMoveLoadout}
                    >
                      {detailModalBusy ? '保存中...' : '保存出战 4 招配置'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Rich Hover Move Detail Tooltip */}
      {hoveredMove && (() => {
        const mv = hoveredMove.move;
        const tipW = 310;
        const tipH = 200;
        const left = Math.max(
          10,
          Math.min(
            hoveredMove.x + 16,
            (typeof window !== 'undefined' ? window.innerWidth : 1200) - tipW - 14,
          ),
        );
        const top =
          hoveredMove.y + 18 + tipH > (typeof window !== 'undefined' ? window.innerHeight : 800)
            ? Math.max(10, hoveredMove.y - tipH - 12)
            : hoveredMove.y + 16;
        return (
          <div
            className="card"
            style={{
              position: 'fixed',
              left,
              top,
              width: tipW,
              zIndex: 1350,
              pointerEvents: 'none',
              padding: '10px 12px',
              background: 'var(--bg-card)',
              color: 'var(--text-primary)',
              borderColor: TYPE_COLORS[mv.type] || 'var(--accent)',
              boxShadow: '0 10px 28px rgba(0, 0, 0, 0.38)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <div>
                <strong style={{ fontSize: 13.5 }}>{mv.nameCn}</strong>
                {mv.name && mv.name !== mv.nameCn && (
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 5 }}>{mv.name}</span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                <span className="type-pill" style={{ background: TYPE_COLORS[mv.type] || '#64748b', fontSize: 10.5 }}>
                  {mv.typeCn}
                </span>
                <span className="tag-badge" style={{ fontSize: 10.5 }}>{mv.categoryCn}</span>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: 4,
                fontSize: 11,
                padding: '5px 6px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(148, 163, 184, 0.12)',
                textAlign: 'center',
              }}
            >
              <div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>威力</div>
                <strong>{mv.basePower || '—'}</strong>
              </div>
              <div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>命中</div>
                <strong>{mv.accuracy === true ? '必中' : `${mv.accuracy}%`}</strong>
              </div>
              <div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>PP</div>
                <strong>{mv.pp || '—'}</strong>
              </div>
              <div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>先制</div>
                <strong style={{ color: mv.priority > 0 ? '#22c55e' : mv.priority < 0 ? 'var(--danger)' : undefined }}>
                  {mv.priority > 0 ? `+${mv.priority}` : mv.priority}
                </strong>
              </div>
            </div>

            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              作用范围：<strong style={{ color: 'var(--text-secondary)' }}>{MOVE_TARGET_CN[mv.target] || mv.target || '单体目标'}</strong>
            </div>

            {mv.descCn && (
              <div style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--text-primary)' }}>
                {mv.descCn.replace(/\s+/g, '')}
              </div>
            )}
            {mv.shortDesc && (
              <div
                style={{
                  fontSize: 11,
                  lineHeight: 1.4,
                  color: 'var(--text-secondary)',
                  paddingTop: 4,
                  borderTop: '1px dashed var(--border-color)',
                }}
              >
                ⚙ 机制效果：{mv.shortDesc}
              </div>
            )}
          </div>
        );
      })()}

      {/* Card Standardized Unlocked Auras Roster, Spec Guide & Editor Modal */}
      {auraModalOpen && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 1040 }}
          onClick={() => {
            setAuraModalOpen(false);
            setEditingAuraId(null);
          }}
        >
          <div
            className="modal-panel"
            style={{ width: 'min(700px, 94vw)', maxHeight: '88vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <strong style={{ fontSize: 15 }}>🛡️ 已获得气场库 &amp; 规范面板（共 {unlockedAuras.length} 个）</strong>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  每条气场均按冒险规则区分 ① 招牌机制（引擎实装结算）与 ② 能力加成；非战斗状态可自由切换或规范编辑。
                </div>
              </div>
              <button
                type="button"
                className="btn"
                style={{ padding: '4px 9px', fontSize: 12 }}
                onClick={() => {
                  setAuraModalOpen(false);
                  setEditingAuraId(null);
                }}
              >
                关闭
              </button>
            </div>

            <details className="aura-spec-guide">
              <summary>📖 气场分级规范速查（C / B / A / S · 禁止无量化空话）</summary>
              <div className="aura-spec-grid">
                {(['C', 'B', 'A', 'S'] as AuraRank[]).map(rk => {
                  const sp = AURA_RANK_SPECS[rk];
                  return (
                    <div key={rk} className="aura-spec-tier">
                      <div style={{ fontWeight: 900, fontSize: 12, color: 'var(--purple)' }}>{sp.titleCn}</div>
                      <div style={{ fontSize: 11.5, marginTop: 3 }}>• <strong>① 招牌</strong>：{sp.effect1Rule}</div>
                      <div style={{ fontSize: 11.5 }}>• <strong>② 能力</strong>：{sp.effect2Rule}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{sp.deedScope}</div>
                    </div>
                  );
                })}
              </div>
            </details>

            {isInActiveBattle && (
              <div className="card" style={{ padding: '8px 10px', borderColor: 'var(--danger)', color: 'var(--danger)', fontSize: 12, fontWeight: 700 }}>
                ⚔️ 战斗进行中无法切换或编辑气场，请战斗结束后再调整！
              </div>
            )}

            {unlockedAuras.length === 0 ? (
              <div className="card" style={{ padding: 20, textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)' }}>
                当前尚未觉醒任何气场。继续冒险、完成委托或触发关键契机后，AI 将按规范为你觉醒量化 C 级气场及后续 B / A / S 级专属气场并自动收录于此。
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {unlockedAuras.map((a, idx) => {
                  const isActive = trainerAura?.id === a.id;
                  const delAuraKey = `del_aura_${a.id}`;
                  const confirmingDel = confirmKey === delAuraKey;
                  const bd = formatAuraBreakdown(a);
                  const isEditingThis = editingAuraId === a.id;

                  const openEditor = () => {
                    const primaryHook = bd.normalized.hooks[0];
                    setEditingAuraId(a.id);
                    setAuraEditTitle(bd.normalized.title);
                    setAuraEditRank(bd.normalized.rank);
                    setAuraEditDesc(bd.normalized.description);
                    setAuraEditHookType(primaryHook?.type || 'contact_power_boost');
                    setAuraEditHookValue(
                      typeof primaryHook?.value === 'number'
                        ? primaryHook.value
                        : AURA_HOOK_CATALOG.find(h => h.type === (primaryHook?.type || 'contact_power_boost'))?.defaultValue || 1.2,
                    );
                    setAuraEditStats(
                      Object.entries(bd.normalized.statMultipliers || {})
                        .filter(([, v]) => typeof v === 'number' && v > 1)
                        .map(([k]) => k as BattleStatKey),
                    );
                  };

                  return (
                    <div
                      key={a.id}
                      className="card"
                      style={{
                        padding: 13,
                        borderColor: isActive ? 'var(--purple)' : undefined,
                        background: isActive ? 'rgba(167, 139, 250, 0.1)' : undefined,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="tag-badge" style={{ fontSize: 11, color: 'var(--purple)', fontWeight: 800 }}>
                            槽位 {idx + 1} · {bd.rankMeta.titleCn}
                          </span>
                          <strong style={{ fontSize: 14.5 }}>{bd.normalized.title}</strong>
                          {isActive && (
                            <span className="tag-badge" style={{ fontSize: 10.5, color: 'var(--success)', borderColor: 'var(--success)' }}>
                              ● 当前生效中
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {!isActive && !isEditingThis && (
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ padding: '3px 10px', fontSize: 11.5 }}
                              disabled={isInActiveBattle}
                              onClick={async () => {
                                try {
                                  const res = await api.setActiveAura(currentSave.id, a.id);
                                  setCurrentSave(res.save);
                                  showToast(`已切换启用气场：[${a.rank}级] ${a.title}！`);
                                } catch (err: any) {
                                  showToast(`切换气场失败：${err?.message || err}`);
                                }
                              }}
                            >
                              设为启用
                            </button>
                          )}
                          <button
                            type="button"
                            className={`btn ${isEditingThis ? 'btn-gold' : ''}`}
                            style={{ padding: '3px 9px', fontSize: 11.5 }}
                            disabled={isInActiveBattle}
                            onClick={() => (isEditingThis ? setEditingAuraId(null) : openEditor())}
                          >
                            <Edit3 size={11} /> {isEditingThis ? '取消编辑' : '规范编辑'}
                          </button>
                          <button
                            type="button"
                            className={`btn ${confirmingDel ? 'btn-danger' : ''}`}
                            style={{ padding: '3px 8px', fontSize: 11 }}
                            disabled={isInActiveBattle}
                            onClick={async () => {
                              if (!confirmingDel) {
                                armConfirm(delAuraKey);
                                return;
                              }
                              setConfirmKey(null);
                              try {
                                const res = await api.removeUnlockedAura(currentSave.id, a.id);
                                setCurrentSave(res.save);
                                setEditingAuraId(null);
                                showToast(`已移出气场「${a.title}」`);
                              } catch (err: any) {
                                showToast(`移出失败：${err?.message || err}`);
                              }
                            }}
                          >
                            {confirmingDel ? '确认移除？' : '移除'}
                          </button>
                        </div>
                      </div>

                      {!isEditingThis ? (
                        <>
                          {/* Structured ① Effect & ② Stat Multiplier Rows */}
                          <div className="aura-effect-rows">
                            <div className="aura-effect-row">
                              <span className="aura-effect-key">① 招牌机制（实战生效）</span>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                                {bd.effect1Tags.map((tag, ti) => (
                                  <span key={ti} className="aura-engine-pill">
                                    ⚡ {tag}
                                  </span>
                                ))}
                              </div>
                            </div>
                            <div className="aura-effect-row">
                              <span className="aura-effect-key">② 能力倍率</span>
                              <span style={{ fontSize: 12, fontWeight: 700, color: bd.normalized.rank === 'C' ? 'var(--text-muted)' : 'var(--accent)' }}>
                                {bd.effect2Text}
                              </span>
                            </div>
                          </div>

                          <div style={{ fontSize: 12.2, color: 'var(--text-secondary)', lineHeight: 1.58 }}>
                            {bd.normalized.description}
                          </div>
                          {!bd.hasExplicitNumbersInDesc && (
                            <div style={{ fontSize: 11, color: 'var(--gold)' }}>
                              💡 提示：该描述未包含精确数值，系统已按规则自动推演并挂载上方「⚡ 实战生效」机制，点击「规范编辑」可一键改写为标准量化描述。
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="aura-edit-box">
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 145px', gap: 8 }}>
                            <div>
                              <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 2 }}>气场名称</label>
                              <input className="input" value={auraEditTitle} onChange={e => setAuraEditTitle(e.target.value)} />
                            </div>
                            <div>
                              <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 2 }}>评级（按规则护栏）</label>
                              <select
                                className="select"
                                value={auraEditRank}
                                onChange={e => {
                                  const nr = e.target.value as AuraRank;
                                  setAuraEditRank(nr);
                                  const maxS = AURA_RANK_SPECS[nr].maxStatCount;
                                  setAuraEditStats(prev => prev.slice(0, maxS));
                                }}
                              >
                                <option value="C">C 级（单① / 无②）</option>
                                <option value="B">B 级（单① + 单②）</option>
                                <option value="A">A 级（双① + ≤2②）</option>
                                <option value="S">S 级（三① + 全②）</option>
                              </select>
                            </div>
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 8 }}>
                            <div>
                              <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 2 }}>① 核心战斗引擎挂钩</label>
                              <select
                                className="select"
                                value={auraEditHookType}
                                onChange={e => {
                                  const ht = e.target.value as AuraHookType;
                                  setAuraEditHookType(ht);
                                  const cat = AURA_HOOK_CATALOG.find(c => c.type === ht);
                                  if (cat?.defaultValue) setAuraEditHookValue(cat.defaultValue);
                                }}
                              >
                                {AURA_HOOK_CATALOG.map(h => (
                                  <option key={h.type} value={h.type}>
                                    {h.label}（{h.trigger} → {h.effectText}）
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 2 }}>倍率/比例值</label>
                              <input
                                className="input"
                                type="number"
                                step={0.05}
                                min={0.05}
                                max={1.5}
                                value={auraEditHookValue}
                                onChange={e => setAuraEditHookValue(Number(e.target.value) || 1.2)}
                              />
                            </div>
                          </div>

                          {AURA_RANK_SPECS[auraEditRank].maxStatCount > 0 && (
                            <div>
                              <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>
                                ② 能力倍率 ×1.2（当前 {auraEditRank} 级最多选 {AURA_RANK_SPECS[auraEditRank].maxStatCount} 项）
                              </label>
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                {(
                                  [
                                    ['atk', '物攻 ×1.2'],
                                    ['def', '物防 ×1.2'],
                                    ['spa', '特攻 ×1.2'],
                                    ['spd', '特防 ×1.2'],
                                    ['spe', '速度 ×1.2'],
                                  ] as [BattleStatKey, string][]
                                ).map(([sk, sl]) => {
                                  const checked = auraEditStats.includes(sk);
                                  return (
                                    <button
                                      key={sk}
                                      type="button"
                                      className={`btn ${checked ? 'btn-primary' : ''}`}
                                      style={{ padding: '2px 8px', fontSize: 11 }}
                                      onClick={() => {
                                        setAuraEditStats(prev => {
                                          if (prev.includes(sk)) return prev.filter(x => x !== sk);
                                          const maxS = AURA_RANK_SPECS[auraEditRank].maxStatCount;
                                          return [...prev, sk].slice(-maxS);
                                        });
                                      }}
                                    >
                                      {sl}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                              <label style={{ fontSize: 11, fontWeight: 700 }}>规范气场描述（建议包含精确数值）</label>
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: '1px 7px', fontSize: 10.5 }}
                                onClick={() => {
                                  const cat = AURA_HOOK_CATALOG.find(c => c.type === auraEditHookType);
                                  const e1 = cat ? `① ${cat.trigger}，${cat.effectText}（全队生效）` : `① 触发量化效果（全队生效）`;
                                  const statMap: Record<BattleStatKey, string> = { atk: '物攻', def: '物防', spa: '特攻', spd: '特防', spe: '速度' };
                                  const e2 =
                                    auraEditRank === 'C' || auraEditStats.length === 0
                                      ? ''
                                      : auraEditStats.length === 5
                                        ? ' ② 全能力×1.2'
                                        : ` ② ${auraEditStats.map(s => `${statMap[s]}×1.2`).join('、')}`;
                                  setAuraEditDesc(`${e1}${e2}`);
                                }}
                              >
                                ✨ 套用标准量化描述
                              </button>
                            </div>
                            <textarea
                              className="textarea"
                              rows={2}
                              value={auraEditDesc}
                              onChange={e => setAuraEditDesc(e.target.value)}
                            />
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                            <button type="button" className="btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setEditingAuraId(null)}>
                              取消
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ padding: '4px 12px', fontSize: 12 }}
                              onClick={async () => {
                                try {
                                  const cat = AURA_HOOK_CATALOG.find(c => c.type === auraEditHookType);
                                  const statMultipliers: Partial<Record<BattleStatKey, number>> = {};
                                  if (AURA_RANK_SPECS[auraEditRank].maxStatCount > 0) {
                                    for (const sk of auraEditStats) statMultipliers[sk] = 1.2;
                                  }
                                  const res = await api.updateUnlockedAura(currentSave.id, a.id, {
                                    title: auraEditTitle.trim() || a.title,
                                    rank: auraEditRank,
                                    description: auraEditDesc.trim(),
                                    statMultipliers,
                                    hooks: [
                                      {
                                        type: auraEditHookType,
                                        label: cat?.label || auraEditTitle.trim(),
                                        value: auraEditHookValue,
                                      },
                                    ],
                                  });
                                  setCurrentSave(res.save);
                                  setEditingAuraId(null);
                                  showToast(`已按规范保存气场「${res.aura.title}」！`);
                                } catch (err: any) {
                                  showToast(`保存气场失败：${err?.message || err}`);
                                }
                              }}
                            >
                              <Save size={12} /> 保存规范配置
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manual / Fallback Battle Launch Modal */}
      {manualBattleOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1050 }} onClick={() => setManualBattleOpen(false)}>
          <div
            className="modal-panel"
            style={{
              width: 'min(520px, 94vw)',
              maxHeight: '85vh',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Swords size={16} color="var(--danger)" /> 手动发起 / 调整本场对战
              </strong>
              <button
                type="button"
                className="btn"
                style={{ padding: '4px 9px', fontSize: 12 }}
                onClick={() => setManualBattleOpen(false)}
              >
                关闭
              </button>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              若 AI 在剧情里描述了开战却漏发按钮，或自动识别的对手/等级不够准确，可在这里直接补开或微调，战后战报仍会自动回流 AI 剧情。
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span style={{ fontWeight: 700 }}>对战类型</span>
                <select
                  className="input"
                  value={manualBattleDraft.kind}
                  onChange={e => setManualBattleDraft(d => ({ ...d, kind: e.target.value as BattleKind }))}
                >
                  <option value="wild">野外遭遇（可捕捉）</option>
                  <option value="trainer">训练家 / 反派</option>
                  <option value="gym">道馆馆主</option>
                  <option value="e4">四天王</option>
                  <option value="champion">地区冠军</option>
                  <option value="boss_legendary">传说神兽 / 霸主</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span style={{ fontWeight: 700 }}>赛制</span>
                <select
                  className="input"
                  value={manualBattleDraft.format}
                  onChange={e =>
                    setManualBattleDraft(d => ({ ...d, format: e.target.value === 'doubles' ? 'doubles' : 'singles' }))
                  }
                >
                  <option value="singles">1v1 单打</option>
                  <option value="doubles">2v2 双打</option>
                </select>
              </label>
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              <span style={{ fontWeight: 700 }}>对手名称</span>
              <input
                className="input"
                placeholder="如 瓢太 / 小霞 / 竹兰 / 野生大岩蛇；填官方馆主名且留空宝可梦可自动配队"
                value={manualBattleDraft.opponentName}
                onChange={e => setManualBattleDraft(d => ({ ...d, opponentName: e.target.value }))}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              <span style={{ fontWeight: 700 }}>对手宝可梦（可选）</span>
              <input
                className="input"
                placeholder="可选，中文名或英文ID，逗号分隔，如：小拳石, 大岩蛇"
                value={manualBattleDraft.speciesText}
                onChange={e => setManualBattleDraft(d => ({ ...d, speciesText: e.target.value }))}
              />
            </label>

            <div
              style={{
                padding: '9px 10px',
                borderRadius: 8,
                border: '1px solid var(--border-color)',
                background: manualBattleDraft.allyName.trim()
                  ? 'rgba(16, 185, 129, 0.10)'
                  : 'rgba(128, 128, 128, 0.06)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span style={{ fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>🤝 同行训练家组队双打（可选 · 我方3只+搭档3只）</span>
                  {manualBattleDraft.allyName.trim() && (
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '1px 7px', fontSize: 11 }}
                      onClick={() => setManualBattleDraft(d => ({ ...d, allyName: '', format: 'singles' }))}
                    >
                      ✕ 改为独自迎战
                    </button>
                  )}
                </span>
                <input
                  className="input"
                  placeholder="留空=独自迎战；输入同行搭档训练家名（自动读取DLC/世界书/原作角色阵容）"
                  value={manualBattleDraft.allyName}
                  onChange={e => {
                    const val = e.target.value;
                    setManualBattleDraft(d => ({
                      ...d,
                      allyName: val,
                      format: val.trim() ? 'doubles' : d.format,
                    }));
                  }}
                />
              </label>
              {Object.keys(state.relationships || {}).length > 0 && (
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>快捷点选结识伙伴：</span>
                  {Object.keys(state.relationships || {})
                    .filter(nm => nm && nm.trim() !== manualBattleDraft.opponentName.trim())
                    .slice(0, 10)
                    .map(nm => {
                      const active = manualBattleDraft.allyName.trim() === nm;
                      return (
                        <button
                          key={nm}
                          type="button"
                          className={`btn ${active ? 'btn-primary' : ''}`}
                          style={{ padding: '2px 8px', fontSize: 11 }}
                          onClick={() =>
                            setManualBattleDraft(d => ({
                              ...d,
                              allyName: active ? '' : nm,
                              format: active ? 'singles' : 'doubles',
                            }))
                          }
                        >
                          🤝 {nm}
                        </button>
                      );
                    })}
                </div>
              )}
              {manualBattleDraft.allyName.trim() && (
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  ⚖️ 公平组队判定：需敌方 ≥2 只宝可梦（面对单只野生宝可梦或正式 1v1 道馆资格战将自动按公平准则转为单打，禁止二打一）。
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span style={{ fontWeight: 700 }}>参考等级（1–100）</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  className="input"
                  value={manualBattleDraft.level}
                  onChange={e =>
                    setManualBattleDraft(d => ({
                      ...d,
                      level: Math.max(1, Math.min(100, Number(e.target.value) || 10)),
                    }))
                  }
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span style={{ fontWeight: 700 }}>动态场地</span>
                <select
                  className="input"
                  value={manualBattleDraft.fieldId}
                  onChange={e => setManualBattleDraft(d => ({ ...d, fieldId: e.target.value as DynamicFieldId }))}
                >
                  {Object.values(DYNAMIC_FIELDS).map(f => (
                    <option key={f.id} value={f.id}>{f.icon} {f.nameCn}</option>
                  ))}
                </select>
              </label>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span style={{ fontWeight: 700 }}>🌊 对方是否在水中（潜水/诱饵球）</span>
                <select
                  className="input"
                  value={manualBattleDraft.targetInWater}
                  onChange={e =>
                    setManualBattleDraft(d => ({
                      ...d,
                      targetInWater: e.target.value as 'auto' | 'yes' | 'no',
                    }))
                  }
                >
                  <option value="auto">自动（仅海面/湖畔场地）</option>
                  <option value="yes">是（对方身处水中/冲浪）</option>
                  <option value="no">否（陆地对峙）</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span style={{ fontWeight: 700 }}>🌙 是否洞窟/暗处（黑暗球）</span>
                <select
                  className="input"
                  value={manualBattleDraft.isDarkOrCave}
                  onChange={e =>
                    setManualBattleDraft(d => ({
                      ...d,
                      isDarkOrCave: e.target.value as 'auto' | 'yes' | 'no',
                    }))
                  }
                >
                  <option value="auto">自动（洞窟场地/夜间时段）</option>
                  <option value="yes">是（黑暗/洞窟环境）</option>
                  <option value="no">否（明亮户外）</option>
                </select>
              </label>
            </div>

            {(state.nearbyPokemon || []).length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                  从附近雷达快速填入野生遭遇：
                </span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(state.nearbyPokemon || []).map(np => (
                    <button
                      key={np.id}
                      type="button"
                      className="btn"
                      style={{ padding: '3px 8px', fontSize: 11.5 }}
                      onClick={() =>
                        setManualBattleDraft(d => ({
                          ...d,
                          kind: 'wild',
                          format: 'singles',
                          opponentName: `野生${np.nameCn}`,
                          opponentTitle: np.shiny ? '闪光异色个体' : '野外遭遇',
                          speciesText: np.speciesId || np.nameCn,
                          level: np.level || d.level,
                        }))
                      }
                    >
                      {np.shiny ? '✨ ' : ''}
                      {np.nameCn} Lv.{np.level || '?'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button type="button" className="btn" onClick={() => setManualBattleOpen(false)}>
                取消
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  const parsedSpecies = manualBattleDraft.speciesText
                    .split(/[,，、/\s]+/)
                    .map(s => s.trim())
                    .filter(Boolean);
                  const lv = Math.max(1, Math.min(100, Math.round(manualBattleDraft.level || 10)));
                  sfx.play('battle_start');
                  setManualBattleOpen(false);
                  void launchBattle({
                    kind: manualBattleDraft.kind,
                    format: manualBattleDraft.allyName.trim() ? 'doubles' : manualBattleDraft.format,
                    isManualBattle: true,
                    manualRefLevel: lv,
                    opponentName: manualBattleDraft.opponentName.trim() || undefined,
                    opponentTitle: manualBattleDraft.opponentTitle.trim() || undefined,
                    ...(manualBattleDraft.allyName.trim()
                      ? { allyName: manualBattleDraft.allyName.trim(), manualTagOverride: true }
                      : {}),
                    speciesIds: parsedSpecies.length > 0 ? parsedSpecies : undefined,
                    levels: parsedSpecies.length > 0 ? parsedSpecies.map(() => lv) : undefined,
                    fieldId: manualBattleDraft.fieldId,
                    ...(manualBattleDraft.targetInWater === 'auto'
                      ? {}
                      : { targetInWater: manualBattleDraft.targetInWater === 'yes' }),
                    ...(manualBattleDraft.isDarkOrCave === 'auto'
                      ? {}
                      : { isDarkOrCave: manualBattleDraft.isDarkOrCave === 'yes' }),
                  });
                }}
              >
                <Swords size={14} /> 立即开战！
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick In-Game Independent User Persona Switcher & Editor Modal */}
      {personaModalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1040 }} onClick={() => setPersonaModalOpen(false)}>
          <div className="modal-panel" style={{ width: 'min(660px, 92vw)', display: 'flex', flexDirection: 'column', gap: 12 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>👤 独立 User 档案切换与编辑（实时注入 &lt;user_persona&gt;）</strong>
              <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 12 }} onClick={() => setPersonaModalOpen(false)}>
                关闭
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 700 }}>切换 User 档：</span>
              {personas.map(p => {
                const isSelected = (personaEditId || activeUserPersona?.id) === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`btn ${isSelected ? 'btn-primary' : ''}`}
                    style={{ padding: '3px 9px', fontSize: 11.5 }}
                    onClick={async () => {
                      setPersonaEditId(p.id);
                      setPersonaDraft(p.description || '');
                      const res = await api.bindSavePersona(currentSave.id, p.id);
                      setCurrentSave(res.save);
                      showToast(`已切换使用独立 User 档「${p.name}」！`);
                    }}
                  >
                    {p.name} ({p.gender})
                  </button>
                );
              })}
              <button
                type="button"
                className="btn"
                style={{ padding: '3px 8px', fontSize: 11.5 }}
                onClick={() => {
                  setPersonaModalOpen(false);
                  setTab('settings');
                }}
              >
                ⚙️ 去管理全部 User 档
              </button>
            </div>
            <textarea
              className="textarea"
              rows={8}
              value={personaDraft}
              onChange={e => setPersonaDraft(e.target.value)}
              placeholder="自由描述你的主角外貌、性格、身世、口癖与随身特征……"
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn" onClick={() => setPersonaModalOpen(false)}>取消</button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  const targetId = personaEditId || activeUserPersona?.id;
                  if (targetId) {
                    await api.updatePersona(targetId, { description: personaDraft });
                    await refreshPersonas();
                    const res = await api.bindSavePersona(currentSave.id, targetId);
                    setCurrentSave(res.save);
                  } else {
                    const created = await api.createPersona({
                      name: state.trainer.name || '旅人',
                      description: personaDraft,
                    });
                    await refreshPersonas();
                    const res = await api.bindSavePersona(currentSave.id, created.persona.id);
                    setCurrentSave(res.save);
                  }
                  setPersonaModalOpen(false);
                  showToast('独立 User 档已保存，下轮对话立即生效！');
                }}
              >
                保存到当前 User 档
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Grand Story Chronicle (Script Auto-Summary & Sub-LLM Chapter Manager) Modal */}
      {chronicleModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.72)',
            zIndex: 1300,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 14,
          }}
          onClick={() => setChronicleModalOpen(false)}
        >
          <div
            className="card"
            style={{
              width: 'min(820px, 96vw)',
              maxHeight: '88vh',
              overflowY: 'auto',
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <ScrollText size={17} color="var(--gold)" /> 冒险编年史 · 脚本自动大总结
                </h3>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                  三层记忆金字塔：① 编年史大章归档 + ② 未归档过渡场记 + ③ 最近 {chronicleStatus?.summaryWindowTurns || 10} 轮完整原文。已被编年史覆盖的单轮场记会自动从上下文省去。
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={() => {
                    setChronicleModalOpen(false);
                    setSettingsSubTab('ai');
                    setTab('settings');
                  }}
                >
                  ⚙️ 子 LLM 设置
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '4px 9px' }}
                  onClick={() => setChronicleModalOpen(false)}
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Status Dashboard */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 8,
                padding: 10,
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-color)',
                fontSize: 12,
              }}
            >
              <div>
                <div style={{ color: 'var(--text-secondary)', fontSize: 11 }}>已归档大章 / 已覆盖进度</div>
                <strong style={{ fontSize: 13.5, color: 'var(--gold)' }}>
                  {(currentSave.storyChapters || []).length} 章（已覆盖至第 {chronicleStatus?.coveredUntilTurn || 0} / {chronicleStatus?.totalAssistantTurns || 0} 幕）
                </strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-secondary)', fontSize: 11 }}>滑出窗口待归档进度</div>
                <strong style={{ fontSize: 13.5 }}>
                  {chronicleStatus?.uncoveredOlderCount || 0} / {chronicleStatus?.batchTurns || 15} 轮
                  {chronicleStatus?.isSummarizing ? '（⏳ 后台归档中…）' : ''}
                </strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-secondary)', fontSize: 11 }}>当前大总结子模型</div>
                <strong style={{ fontSize: 12.5, color: chronicleStatus?.mode === 'disabled' ? 'var(--text-muted)' : 'var(--accent)' }}>
                  {chronicleStatus?.mode === 'disabled'
                    ? '🚫 未启用自动归档'
                    : chronicleStatus?.effectiveModel || '等待配置接口凭证'}
                </strong>
              </div>
            </div>

            {/* Action Toolbar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                {chronicleStatus && chronicleStatus.uncoveredTotalCount > 0
                  ? `当前共有 ${chronicleStatus.uncoveredTotalCount} 幕新剧情尚未收入编年史（其中 ${chronicleStatus.uncoveredOlderCount} 幕已滑出原文窗口）。`
                  : '当前全部历史幕次均已覆盖或仍在最新窗口中。'}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '5px 10px', fontSize: 12 }}
                  disabled={chronicleBusy}
                  onClick={() => void refreshChronicleData()}
                >
                  🔄 刷新状态
                </button>
                <button
                  type="button"
                  className="btn btn-gold"
                  style={{ padding: '5px 12px', fontSize: 12, fontWeight: 800 }}
                  disabled={chronicleBusy || (chronicleStatus?.uncoveredTotalCount || 0) === 0}
                  onClick={async () => {
                    setChronicleBusy(true);
                    try {
                      const res = await api.generateStoryChapter(currentSave.id, true);
                      setCurrentSave(res.save);
                      setChronicleStatus(res.status);
                      sfx.play('confirm');
                      showToast(`已归档第 ${res.chapter.chapterIndex} 章《${res.chapter.title}》！`);
                    } catch (err: any) {
                      showToast(`归档总结失败：${err?.message || err}`);
                    } finally {
                      setChronicleBusy(false);
                    }
                  }}
                >
                  <Sparkles size={13} /> {chronicleBusy ? '子模型正在提炼编年史…' : '立即调用子 LLM 归档一章'}
                </button>
              </div>
            </div>

            {/* Chapter List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(currentSave.storyChapters || []).length === 0 ? (
                <div
                  style={{
                    padding: '26px 16px',
                    textAlign: 'center',
                    color: 'var(--text-muted)',
                    fontSize: 12.5,
                    border: '1px dashed var(--border-color)',
                    borderRadius: 'var(--radius-sm)',
                  }}
                >
                  暂无已归档的冒险编年史章节。当冒险超过「近期窗口 ({chronicleStatus?.summaryWindowTurns || 10} 轮) + 归档阈值 ({chronicleStatus?.batchTurns || 15} 轮)」时后台将自动调用子模型生成；也可随时点击上方按钮手动立即归档！
                </div>
              ) : (
                (currentSave.storyChapters || []).map((ch: StoryChapterSummary, idx: number) => {
                  const isEditing = editingChapterId === ch.id;
                  return (
                    <div
                      key={ch.id}
                      className="card"
                      style={{
                        padding: 12,
                        borderColor: isEditing ? 'var(--gold)' : 'var(--border-color)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span
                            className="tag-badge"
                            style={{ background: 'rgba(245, 158, 11, 0.16)', color: 'var(--gold)', fontWeight: 800 }}
                          >
                            第 {idx + 1} 章 · 第 {ch.fromTurn}~{ch.toTurn} 幕
                          </span>
                          {!isEditing && <strong style={{ fontSize: 13.5 }}>{ch.title}</strong>}
                          {ch.modelUsed && (
                            <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                              ({ch.modelUsed})
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {!isEditing ? (
                            <>
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: '3px 8px', fontSize: 11.5 }}
                                onClick={() => {
                                  setEditingChapterId(ch.id);
                                  setChapterTitleDraft(ch.title);
                                  setChapterContentDraft(ch.content);
                                }}
                              >
                                <Edit3 size={11} /> 编辑
                              </button>
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: '3px 8px', fontSize: 11.5, color: 'var(--danger)' }}
                                disabled={chronicleBusy}
                                onClick={async () => {
                                  setChronicleBusy(true);
                                  try {
                                    const res = await api.deleteStoryChapter(currentSave.id, ch.id);
                                    setCurrentSave(res.save);
                                    setChronicleStatus(res.status);
                                    showToast(`已移除第 ${idx + 1} 章编年史（对应楼层场记已恢复为待归档状态）`);
                                  } catch (err: any) {
                                    showToast(`删除失败：${err?.message || err}`);
                                  } finally {
                                    setChronicleBusy(false);
                                  }
                                }}
                              >
                                <Trash2 size={11} /> 删除
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: '3px 8px', fontSize: 11.5 }}
                                onClick={() => setEditingChapterId(null)}
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary"
                                style={{ padding: '3px 10px', fontSize: 11.5 }}
                                disabled={chronicleBusy}
                                onClick={async () => {
                                  setChronicleBusy(true);
                                  try {
                                    const res = await api.updateStoryChapter(currentSave.id, ch.id, {
                                      title: chapterTitleDraft,
                                      content: chapterContentDraft,
                                    });
                                    setCurrentSave(res.save);
                                    setChronicleStatus(res.status);
                                    setEditingChapterId(null);
                                    showToast('编年史章节已保存，下轮剧情立即生效！');
                                  } catch (err: any) {
                                    showToast(`保存失败：${err?.message || err}`);
                                  } finally {
                                    setChronicleBusy(false);
                                  }
                                }}
                              >
                                <Save size={11} /> 保存
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {isEditing ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <input
                            className="input"
                            value={chapterTitleDraft}
                            onChange={e => setChapterTitleDraft(e.target.value)}
                            placeholder="章节标题"
                          />
                          <textarea
                            className="textarea"
                            rows={7}
                            value={chapterContentDraft}
                            onChange={e => setChapterContentDraft(e.target.value)}
                          />
                        </div>
                      ) : (
                        <div
                          style={{
                            fontSize: 12.5,
                            lineHeight: 1.65,
                            whiteSpace: 'pre-wrap',
                            color: 'var(--text-primary)',
                            background: 'var(--bg-subtle)',
                            padding: '8px 10px',
                            borderRadius: 'var(--radius-sm)',
                          }}
                        >
                          {ch.content}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
