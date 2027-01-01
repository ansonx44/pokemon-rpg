import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Disc3,
  GripVertical,
  Music,
  Pause,
  Play,
  Repeat,
  Search,
  SkipForward,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  FileMusic,
  Radio,
  Sparkles,
  Loader2,
  X,
  ShieldCheck,
  Unlock,
  MapPin,
  Swords,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { api, type BgmResolvePayload, type BgmTrack } from '../api';
import { useAppStore } from '../store';
import { PokemonSprite } from './PokemonSprite';
import { sfx } from '../utils/sfx';

const LS_VOL = 'pokemon_rpg_bgm_vol';
const LS_MUTED = 'pokemon_rpg_bgm_muted';
const LS_AUTO = 'pokemon_rpg_bgm_auto_v2';
const LS_LOOP = 'pokemon_rpg_bgm_loop';
const LS_MIN = 'pokemon_rpg_bgm_minimized';
const LS_PKM_ONLY = 'pokemon_rpg_bgm_pkm_only';
const LS_POS = 'pokemon_rpg_bgm_pos_v1';

interface BgmDockPos {
  side: 'left' | 'right';
  yRatio: number;
}

const DEFAULT_DOCK_POS: BgmDockPos = { side: 'right', yRatio: 0.78 };

function getSafeYBounds(vw = window.innerWidth, vh = window.innerHeight) {
  const isMobile = vw <= 820;
  const topPad = isMobile ? 62 : 68;
  const bottomReserve = isMobile ? 176 : 128;
  const maxY = Math.max(topPad, vh - bottomReserve);
  return { isMobile, topPad, maxY };
}

function readDockPos(): BgmDockPos {
  try {
    const raw = localStorage.getItem(LS_POS);
    if (raw) {
      const parsed = JSON.parse(raw);
      const side: 'left' | 'right' = parsed?.side === 'left' ? 'left' : 'right';
      const yRatio = typeof parsed?.yRatio === 'number' && Number.isFinite(parsed.yRatio)
        ? Math.max(0, Math.min(1, parsed.yRatio))
        : DEFAULT_DOCK_POS.yRatio;
      return { side, yRatio };
    }
  } catch {
    // ignore
  }
  return DEFAULT_DOCK_POS;
}

function readBool(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    if (v === '1') return true;
    if (v === '0') return false;
  } catch {
    // ignore
  }
  return fallback;
}

function readNum(key: string, fallback: number): number {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null || raw.trim() === '') return fallback;
    const v = Number(raw);
    if (Number.isFinite(v) && v >= 0 && v <= 1) return v;
  } catch {
    // ignore
  }
  return fallback;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

const SOURCE_LABELS: Record<BgmTrack['source'], string> = {
  netease: '网易云',
  tencent: 'QQ音乐',
  enls: '原版无缝OST',
  local: '本地曲库',
};

const CURATED_GROUPS: { key: NonNullable<BgmTrack['category']>; label: string }[] = [
  { key: 'town', label: '🏘️ 九大地区城镇 OST' },
  { key: 'field', label: '🌿 道路 · 森林 · 设施' },
  { key: 'battle', label: '⚔️ 官方宝可梦战斗 OST' },
  { key: 'anime', label: '🔥 动画经典高潮主题曲' },
];

export const BgmPlayerWidget: React.FC = () => {
  const { tab, battle, currentSave, spriteStyle, bgmRequest, clearBgmRequest, showToast, setBgmPlayerEnabled } = useAppStore(
    useShallow(s => ({
      tab: s.tab,
      battle: s.battle,
      currentSave: s.currentSave,
      spriteStyle: s.config.spriteStyle,
      bgmRequest: s.bgmRequest,
      clearBgmRequest: s.clearBgmRequest,
      showToast: s.showToast,
      setBgmPlayerEnabled: s.setBgmPlayerEnabled,
    })),
  );

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastWholeSecRef = useRef<number>(-1);
  const fadeRafRef = useRef<number>(0);
  const lastAutoKeyRef = useRef<string>('');
  const errorHopCountRef = useRef<number>(0);
  const reqSeqRef = useRef<number>(0);
  const currentTrackRef = useRef<BgmTrack | null>(null);
  const playingRef = useRef<boolean>(false);
  const blobUrlRef = useRef<string | null>(null);
  const currentDirectUrlRef = useRef<string | null>(null);
  const triedBlobFallbackRef = useRef<boolean>(false);

  const revokeActiveBlobUrl = useCallback(() => {
    if (blobUrlRef.current) {
      try {
        URL.revokeObjectURL(blobUrlRef.current);
      } catch {
        // ignore
      }
      blobUrlRef.current = null;
    }
  }, []);

  useEffect(() => () => revokeActiveBlobUrl(), [revokeActiveBlobUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.setAttribute('referrerpolicy', 'no-referrer');
    }
  }, []);

  const [expanded, setExpanded] = useState(false);
  const [minimized, setMinimized] = useState(() => {
    try {
      const v = localStorage.getItem(LS_MIN);
      if (v === '1') return true;
      if (v === '0') return false;
    } catch {
      // ignore
    }
    return typeof window !== 'undefined' && window.innerWidth <= 820;
  });
  const [dockPos, setDockPos] = useState<BgmDockPos>(() => readDockPos());
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  const [dragCoord, setDragCoord] = useState<{ x: number; y: number } | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    width: number;
    height: number;
  } | null>(null);
  const draggingRef = useRef(false);
  const suppressClickRef = useRef(false);
  const [panelTab, setPanelTab] = useState<'candidates' | 'curated' | 'local'>('curated');

  const [volume, setVolume] = useState(() => readNum(LS_VOL, 0.35));
  const lastNonZeroVolRef = useRef<number>(volume > 0 ? volume : 0.35);
  const [muted, setMuted] = useState(() => readBool(LS_MUTED, false));

  useEffect(() => {
    if (volume > 0) {
      lastNonZeroVolRef.current = volume;
    }
  }, [volume]);

  const toggleMute = useCallback(() => {
    if (muted || volume === 0) {
      setMuted(false);
      if (volume <= 0) {
        setVolume(lastNonZeroVolRef.current > 0 ? lastNonZeroVolRef.current : 0.35);
      }
    } else {
      setMuted(true);
    }
  }, [muted, volume]);
  const [sfxEnabled, setSfxEnabled] = useState(() => sfx.isEnabled());
  const [sfxVolume, setSfxVolume] = useState(() => sfx.getVolume());
  const [autoFollow, setAutoFollow] = useState(() => readBool(LS_AUTO, false));
  const [pokemonOnly, setPokemonOnly] = useState(() => readBool(LS_PKM_ONLY, true));
  const [loop, setLoop] = useState(() => readBool(LS_LOOP, true));

  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [sceneLabel, setSceneLabel] = useState('');
  const [matchedBy, setMatchedBy] = useState<'manual' | 'battle' | 'bgm_tag' | 'location' | ''>('');

  const [currentTrack, setCurrentTrack] = useState<BgmTrack | null>(null);
  const [currentQuery, setCurrentQuery] = useState('');
  const [candidates, setCandidates] = useState<BgmTrack[]>([]);
  const [curatedList, setCuratedList] = useState<BgmTrack[]>([]);
  const [localList, setLocalList] = useState<BgmTrack[]>([]);
  const [localDirHint, setLocalDirHint] = useState('data/bgm');

  const [searchInput, setSearchInput] = useState('');
  const [curTime, setCurTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  // Persist user preferences
  useEffect(() => {
    try {
      localStorage.setItem(LS_VOL, String(volume));
      localStorage.setItem(LS_MUTED, muted ? '1' : '0');
      localStorage.setItem(LS_AUTO, autoFollow ? '1' : '0');
      localStorage.setItem(LS_PKM_ONLY, pokemonOnly ? '1' : '0');
      localStorage.setItem(LS_LOOP, loop ? '1' : '0');
      localStorage.setItem(LS_MIN, minimized ? '1' : '0');
      localStorage.setItem(LS_POS, JSON.stringify(dockPos));
    } catch {
      // ignore
    }
  }, [volume, muted, autoFollow, pokemonOnly, loop, minimized, dockPos]);

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleDockPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      width: rect.width,
      height: rect.height,
    };
    draggingRef.current = false;
  }, []);

  const handleDockPointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const st = dragStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!draggingRef.current) {
      if (Math.hypot(dx, dy) <= 6) return;
      draggingRef.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    e.preventDefault();
    const minX = 6;
    const maxX = Math.max(minX, window.innerWidth - st.width - 6);
    const minY = 48;
    const maxY = Math.max(minY, window.innerHeight - st.height - 8);
    const x = Math.max(minX, Math.min(maxX, e.clientX - st.offsetX));
    const y = Math.max(minY, Math.min(maxY, e.clientY - st.offsetY));
    setDragCoord({ x, y });
  }, []);

  const finishDockDrag = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const st = dragStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const wasDragging = draggingRef.current;
    dragStateRef.current = null;
    draggingRef.current = false;
    if (!wasDragging) return;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    const minX = 6;
    const maxX = Math.max(minX, window.innerWidth - st.width - 6);
    const curX = Math.max(minX, Math.min(maxX, e.clientX - st.offsetX));
    const curY = e.clientY - st.offsetY;
    const centerX = curX + st.width / 2;
    const side: 'left' | 'right' = centerX < window.innerWidth / 2 ? 'left' : 'right';

    const bounds = getSafeYBounds(window.innerWidth, window.innerHeight);
    const span = Math.max(1, bounds.maxY - bounds.topPad);
    const clampedY = Math.max(bounds.topPad, Math.min(bounds.maxY, curY));
    const yRatio = Math.max(0, Math.min(1, (clampedY - bounds.topPad) / span));

    setDragCoord(null);
    setDockPos({ side, yRatio });

    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 80);
  }, []);

  const handleDockClickCapture = useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  }, []);

  // Load curated & local tracks once
  const loadPresets = useCallback(async () => {
    try {
      const res = await api.getBgmPresets();
      setCuratedList(res.curated || []);
      setLocalList(res.local || []);
      if (res.localDir) setLocalDirHint(res.localDir);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadPresets();
  }, [loadPresets]);

  const groupedCurated = useMemo(() => {
    return CURATED_GROUPS.map(g => ({
      ...g,
      tracks: curatedList.filter(t => (t.category || 'town') === g.key),
    })).filter(g => g.tracks.length > 0);
  }, [curatedList]);

  // Sync audio element volume/loop/mute
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.loop = loop;
    a.muted = muted;
    if (!fadeRafRef.current) {
      a.volume = muted ? 0 : volume;
    }
  }, [volume, muted, loop]);

  const fadeInAudio = useCallback(
    (a: HTMLAudioElement, targetVol: number) => {
      if (fadeRafRef.current) cancelAnimationFrame(fadeRafRef.current);
      if (muted || targetVol <= 0) {
        a.volume = 0;
        fadeRafRef.current = 0;
        return;
      }
      a.volume = 0.02;
      const start = performance.now();
      const dur = 550;
      const tick = () => {
        const p = Math.min(1, (performance.now() - start) / dur);
        a.volume = Math.min(1, targetVol * p);
        if (p < 1) {
          fadeRafRef.current = requestAnimationFrame(tick);
        } else {
          fadeRafRef.current = 0;
        }
      };
      fadeRafRef.current = requestAnimationFrame(tick);
    },
    [muted],
  );

  const playStream = useCallback(
    async (
      track: BgmTrack,
      streamUrl: string,
      queryLabel?: string,
      noteText?: string,
      directUrl?: string | null,
    ) => {
      const a = audioRef.current;
      if (!a) return;
      const isMobileStandalone = Boolean((globalThis as any).__POKEMON_RPG_IS_MOBILE_STANDALONE__);
      revokeActiveBlobUrl();
      currentDirectUrlRef.current = directUrl || null;
      triedBlobFallbackRef.current = false;

      const effectiveSrc =
        isMobileStandalone && directUrl && !directUrl.startsWith('/api/bgm/')
          ? directUrl
          : streamUrl;

      setCurrentTrack(track);
      currentTrackRef.current = track;
      if (queryLabel !== undefined) setCurrentQuery(queryLabel);
      setStatusNote(noteText || '');
      setAutoplayBlocked(false);
      setCurTime(0);
      setDuration(0);

      a.pause();
      a.src = effectiveSrc;
      a.loop = loop;
      a.muted = muted;
      a.load();

      try {
        await a.play();
        setPlaying(true);
        playingRef.current = true;
        fadeInAudio(a, volume);
      } catch {
        setPlaying(false);
        playingRef.current = false;
        setAutoplayBlocked(true);
        setStatusNote('浏览器拦截了自动播放，点一下播放按钮即可开播');
      }
    },
    [fadeInAudio, loop, muted, revokeActiveBlobUrl, volume],
  );

  const resolveAndPlay = useCallback(
    async (
      payload: BgmResolvePayload,
      opts?: { silentToast?: boolean; keepIfSameTrack?: boolean; openCandidatesTab?: boolean },
    ) => {
      const seq = ++reqSeqRef.current;
      errorHopCountRef.current = 0;
      const effectivePokemonOnly = payload.pokemonOnly ?? pokemonOnly;
      const labelHint =
        payload.query?.trim() ||
        (payload.battleKind ? `战斗配乐` : payload.location || payload.region || '宝可梦原声');

      setLoading(true);
      setStatusNote(`正在匹配「${labelHint}」…`);
      setCurrentQuery(labelHint);

      try {
        const res = await api.resolveBgm({
          ...payload,
          pokemonOnly: effectivePokemonOnly,
        });
        if (seq !== reqSeqRef.current) return;

        setCandidates(res.tracks || []);
        setSceneLabel(res.sceneLabel || '');
        setMatchedBy(res.matchedBy || '');
        if (opts?.openCandidatesTab) {
          setPanelTab('candidates');
        }

        if (res.selected && res.streamUrl) {
          const prev = currentTrackRef.current;
          const isSameTrack =
            Boolean(opts?.keepIfSameTrack) &&
            playingRef.current &&
            prev &&
            prev.source === res.selected.source &&
            prev.id === res.selected.id;

          if (isSameTrack) {
            setStatusNote(res.note || '');
            return;
          }

          await playStream(res.selected, res.streamUrl, labelHint, res.note, res.directUrl);
          if (!opts?.silentToast) {
            showToast(`🎵 ${res.sceneLabel ? `[${res.sceneLabel}] ` : ''}${res.selected.title} - ${res.selected.artist}`);
          }
        } else {
          setStatusNote(res.note || '未找到匹配的宝可梦官方曲目，请换词搜索或点选「宝可梦精选」');
          if (!opts?.silentToast) {
            showToast(`🎵 暂未找到「${labelHint}」的可用音源`);
          }
        }
      } catch (err: any) {
        if (seq !== reqSeqRef.current) return;
        setStatusNote(`点歌失败：${err?.message || err}`);
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    },
    [playStream, pokemonOnly, showToast],
  );

  const playSpecificTrack = useCallback(
    async (track: BgmTrack, silent?: boolean) => {
      const seq = ++reqSeqRef.current;
      setLoading(true);
      setStatusNote(`正在加载「${track.title}」…`);
      try {
        const res = await api.resolveBgm({ track, pokemonOnly });
        if (seq !== reqSeqRef.current) return;
        setSceneLabel(res.sceneLabel || track.sceneTag || '手动点播');
        setMatchedBy('manual');
        if (res.selected && res.streamUrl) {
          await playStream(res.selected, res.streamUrl, track.title, res.note, res.directUrl);
        } else {
          setStatusNote(res.note || '该版本暂无法播放，请换一个候选版本');
          if (!silent) {
            showToast(`🎵「${track.title}」暂无法获取直链，请尝试其他版本`);
          }
        }
      } catch (err: any) {
        if (seq !== reqSeqRef.current) return;
        setStatusNote(`加载失败：${err?.message || err}`);
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    },
    [playStream, pokemonOnly, showToast],
  );

  // Per-floor location / <bgm> + Battle automatic Pokémon OST switcher
  useEffect(() => {
    if (!autoFollow) return;

    // 1. Active battle screen -> automatically switch to the exact official Pokémon battle OST tier
    if (tab === 'battle' && battle && !battle.ended) {
      const key = `battle|${battle.battleId}|${battle.kind}`;
      if (key === lastAutoKeyRef.current) return;
      lastAutoKeyRef.current = key;
      resolveAndPlay(
        { battleKind: battle.kind, pokemonOnly: true },
        { silentToast: true, keepIfSameTrack: true },
      );
      return;
    }

    // 2. Story / Adventure mode -> resolve strictly from the LATEST floor's <bgm> + location/region
    if (!currentSave) return;
    const latestAssistant = [...currentSave.messages].reverse().find(m => m.role === 'assistant');
    const floorBgm = latestAssistant?.bgm?.trim() || '';
    const env = latestAssistant?.stateSnapshot?.environment || currentSave.state.environment;
    const region = env?.region || '';
    const location = env?.location || '';
    const time = env?.time || '';

    const key = `story|${currentSave.id}|${latestAssistant?.id || 'init'}|${floorBgm}|${region}|${location}|${pokemonOnly ? '1' : '0'}`;
    if (key === lastAutoKeyRef.current) return;
    lastAutoKeyRef.current = key;

    resolveAndPlay(
      {
        query: floorBgm || undefined,
        region,
        location,
        time,
        pokemonOnly,
      },
      { silentToast: true, keepIfSameTrack: true },
    );
  }, [autoFollow, tab, battle?.battleId, battle?.kind, battle?.ended, currentSave, pokemonOnly, resolveAndPlay]);

  // Listen to explicit store bgmRequest (e.g. clicking any floor's BGM/location chip or opening theme button)
  useEffect(() => {
    if (!bgmRequest) return;
    if (bgmRequest.track) {
      setMinimized(false);
      playSpecificTrack(bgmRequest.track);
    } else if (bgmRequest.query || bgmRequest.location || bgmRequest.region || bgmRequest.battleKind) {
      setMinimized(false);
      resolveAndPlay(
        {
          query: bgmRequest.query,
          region: bgmRequest.region,
          location: bgmRequest.location,
          time: bgmRequest.time,
          battleKind: bgmRequest.battleKind,
          pokemonOnly: bgmRequest.pokemonOnly ?? pokemonOnly,
        },
        { silentToast: Boolean(bgmRequest.auto), openCandidatesTab: true },
      );
    }
    clearBgmRequest();
  }, [bgmRequest, clearBgmRequest, playSpecificTrack, pokemonOnly, resolveAndPlay]);

  // Try native Blob fetch fallback on mobile APK first, then hop to next candidate silently
  const handleAudioError = async () => {
    setPlaying(false);
    playingRef.current = false;

    const isMobileStandalone = Boolean((globalThis as any).__POKEMON_RPG_IS_MOBILE_STANDALONE__);
    const fetchAudioBlob = (globalThis as any).__POKEMON_RPG_FETCH_AUDIO_BLOB__ as
      | ((url: string) => Promise<string | null>)
      | undefined;
    const activeDirectUrl = currentDirectUrlRef.current;
    const seqAtError = reqSeqRef.current;

    if (
      isMobileStandalone &&
      typeof fetchAudioBlob === 'function' &&
      activeDirectUrl &&
      !activeDirectUrl.startsWith('/api/bgm/') &&
      !triedBlobFallbackRef.current
    ) {
      triedBlobFallbackRef.current = true;
      setStatusNote('正在通过内置通道加载音频流…');
      const blobUrl = await fetchAudioBlob(activeDirectUrl);
      if (seqAtError !== reqSeqRef.current) {
        if (blobUrl) {
          try {
            URL.revokeObjectURL(blobUrl);
          } catch {
            // ignore
          }
        }
        return;
      }
      if (blobUrl && audioRef.current) {
        revokeActiveBlobUrl();
        blobUrlRef.current = blobUrl;
        const a = audioRef.current;
        a.pause();
        a.src = blobUrl;
        a.loop = loop;
        a.muted = muted;
        a.load();
        try {
          await a.play();
          setPlaying(true);
          playingRef.current = true;
          setAutoplayBlocked(false);
          setStatusNote('');
          fadeInAudio(a, volume);
          return;
        } catch {
          // continue to next candidate
        }
      }
    }

    if (seqAtError !== reqSeqRef.current) return;
    if (!currentTrack || candidates.length <= 1 || errorHopCountRef.current >= 2) {
      setStatusNote('当前音源播放中断，可展开选择其他官方版本');
      return;
    }
    const idx = candidates.findIndex(c => c.source === currentTrack.source && c.id === currentTrack.id);
    const nextIdx = idx >= 0 ? (idx + 1) % candidates.length : 0;
    const nextTrack = candidates[nextIdx];
    if (nextTrack && (nextTrack.id !== currentTrack.id || nextTrack.source !== currentTrack.source)) {
      errorHopCountRef.current += 1;
      setStatusNote('当前线路不可用，自动切换下一候选版本…');
      void playSpecificTrack(nextTrack, true);
    }
  };

  const togglePlayPause = async () => {
    const a = audioRef.current;
    if (!a) return;
    if (!currentTrack) {
      if (tab === 'battle' && battle && !battle.ended) {
        resolveAndPlay({ battleKind: battle.kind, pokemonOnly: true });
      } else if (currentSave) {
        const latestAssistant = [...currentSave.messages].reverse().find(m => m.role === 'assistant');
        const env = latestAssistant?.stateSnapshot?.environment || currentSave.state.environment;
        resolveAndPlay({
          query: latestAssistant?.bgm?.trim() || undefined,
          region: env?.region,
          location: env?.location,
          time: env?.time,
          pokemonOnly,
        });
      } else if (curatedList[0]) {
        playSpecificTrack(curatedList[0]);
      }
      return;
    }
    if (playing) {
      a.pause();
      setPlaying(false);
    } else {
      try {
        await a.play();
        setPlaying(true);
        setAutoplayBlocked(false);
        setStatusNote('');
      } catch {
        setStatusNote('播放失败，请尝试切换其他候选版本');
      }
    }
  };

  const playNextCandidate = () => {
    const list = candidates.length > 0 ? candidates : curatedList;
    if (list.length === 0) return;
    if (!currentTrack) {
      playSpecificTrack(list[0]);
      return;
    }
    const idx = list.findIndex(t => t.source === currentTrack.source && t.id === currentTrack.id);
    const next = list[(idx + 1) % list.length];
    if (next) playSpecificTrack(next);
  };

  const handleManualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) return;
    await resolveAndPlay({ query: q, pokemonOnly }, { openCandidatesTab: true });
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const a = audioRef.current;
    if (!a || !Number.isFinite(duration) || duration <= 0) return;
    const nextSec = Number(e.target.value);
    a.currentTime = nextSec;
    setCurTime(nextSec);
  };

  const safeBounds = getSafeYBounds(viewport.w, viewport.h);
  const computedTop = Math.round(
    safeBounds.topPad + (safeBounds.maxY - safeBounds.topPad) * Math.max(0, Math.min(1, dockPos.yRatio)),
  );
  const dockStyle: React.CSSProperties = dragCoord
    ? { left: dragCoord.x, top: dragCoord.y, right: 'auto', bottom: 'auto' }
    : {
        top: computedTop,
        left: dockPos.side === 'left' ? (safeBounds.isMobile ? 8 : 14) : 'auto',
        right: dockPos.side === 'right' ? (safeBounds.isMobile ? 8 : 14) : 'auto',
        bottom: 'auto',
      };

  useEffect(() => {
    if (expanded) {
      const sec = audioRef.current?.currentTime || 0;
      lastWholeSecRef.current = Math.floor(sec);
      setCurTime(sec);
    }
  }, [expanded]);

  return (
    <>
      <audio
        ref={audioRef}
        preload="none"
        onTimeUpdate={e => {
          if (!expanded) return;
          const sec = e.currentTarget.currentTime || 0;
          const whole = Math.floor(sec);
          if (whole !== lastWholeSecRef.current) {
            lastWholeSecRef.current = whole;
            setCurTime(sec);
          }
        }}
        onLoadedMetadata={e => setDuration(e.currentTarget.duration || 0)}
        onPlay={() => {
          setPlaying(true);
          playingRef.current = true;
          setAutoplayBlocked(false);
        }}
        onPause={() => {
          setPlaying(false);
          playingRef.current = false;
        }}
        onEnded={() => {
          if (!loop) {
            setPlaying(false);
            playingRef.current = false;
          }
        }}
        onError={handleAudioError}
      />

      {/* Expanded Rotom BGM Player Panel in Safe Viewport Layer */}
      {expanded && (
        <>
          <div className="bgm-panel-backdrop" onClick={() => setExpanded(false)} />
          <div className={`bgm-panel-layer ${dockPos.side === 'left' ? 'side-left' : 'side-right'}`}>
            <div className="bgm-panel card">
            <div className="bgm-panel-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <PokemonSprite speciesId="meloetta" num={648} pixel={spriteStyle === 'pixel'} size={24} />
                <strong>美洛耶塔 OST 音乐盒</strong>
                {loading && <Loader2 size={13} className="spin" />}
              </div>
              <div className="bgm-panel-toggles">
                <button
                  type="button"
                  className={`btn ${pokemonOnly ? 'btn-primary' : ''}`}
                  style={{ padding: '2px 7px', fontSize: 11 }}
                  title={
                    pokemonOnly
                      ? '已锁定仅播宝可梦官方游戏/动画原声，自动过滤无关流行歌与轻音乐（点击可解锁手动搜任意曲目）'
                      : '当前已解锁任意曲目搜索（建议开启以保持纯正宝可梦原声氛围）'
                  }
                  onClick={() => setPokemonOnly(v => !v)}
                >
                  {pokemonOnly ? <ShieldCheck size={11} /> : <Unlock size={11} />}
                  {pokemonOnly ? '仅宝可梦OST' : '不限曲库'}
                </button>
                <button
                  type="button"
                  className={`btn ${autoFollow ? 'btn-primary' : ''}`}
                  style={{ padding: '2px 7px', fontSize: 11 }}
                  title="开启后：每楼按所在地点/剧情标签自动切宝可梦原声，进入战斗自动切对应战曲，战后切回地点曲"
                  onClick={() => setAutoFollow(v => !v)}
                >
                  <Sparkles size={11} /> {autoFollow ? '逐楼切歌: 开' : '逐楼切歌: 关'}
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '2px 7px', fontSize: 11, color: 'var(--danger)' }}
                  title="停用并隐藏悬浮音乐盒（可在「UI外观」随时重新开启）"
                  onClick={async () => {
                    const a = audioRef.current;
                    if (a) a.pause();
                    setPlaying(false);
                    setExpanded(false);
                    await setBgmPlayerEnabled(false);
                    showToast('已停用音乐盒，可在「UI外观」随时重新开启');
                  }}
                >
                  停用播放器
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '2px 6px' }}
                  title="收起面板"
                  onClick={() => setExpanded(false)}
                >
                  <ChevronDown size={14} />
                </button>
              </div>
            </div>

            {/* Now Playing Card */}
            <div className="bgm-now-box">
              <div className={`bgm-cover ${playing ? 'is-spinning' : ''}`}>
                {currentTrack?.cover ? (
                  <img src={currentTrack.cover} alt="" />
                ) : (
                  <Disc3 size={26} color="var(--accent)" />
                )}
              </div>
              <div className="bgm-now-meta">
                <div className="bgm-now-title" title={currentTrack?.title || currentQuery || '未在播放'}>
                  {currentTrack?.title || (currentQuery ? `待播：${currentQuery}` : '暂未播放曲目')}
                </div>
                <div className="bgm-now-sub">
                  <span>{currentTrack?.artist || '点击下方宝可梦官方歌单或随剧情地点自动播放'}</span>
                  {currentTrack && (
                    <span className="bgm-src-pill">{SOURCE_LABELS[currentTrack.source]}</span>
                  )}
                </div>
                {sceneLabel && (
                  <div className="bgm-scene-badge">
                    {matchedBy === 'battle' ? <Swords size={11} /> : <MapPin size={11} />}
                    <span>{sceneLabel}</span>
                  </div>
                )}
                {statusNote && <div className="bgm-status-note">{statusNote}</div>}
              </div>
            </div>

            {/* Seek bar + Transport Controls */}
            <div className="bgm-controls-wrap">
              <div className="bgm-seek-row">
                <span>{formatTime(curTime)}</span>
                <input
                  type="range"
                  min={0}
                  max={duration > 0 ? duration : 100}
                  step={0.5}
                  value={duration > 0 ? Math.min(curTime, duration) : 0}
                  onChange={handleSeek}
                  disabled={!duration}
                  aria-label="播放进度"
                />
                <span>{formatTime(duration)}</span>
              </div>

              <div className="bgm-transport-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className={`btn ${playing ? 'btn-primary' : 'btn-gold'}`}
                    style={{ padding: '5px 11px', fontSize: 12 }}
                    onClick={togglePlayPause}
                  >
                    {playing ? <Pause size={13} /> : <Play size={13} />}
                    {playing ? '暂停' : '播放'}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '5px 8px', fontSize: 12 }}
                    title="切换到下一首同场景/候选宝可梦原声"
                    onClick={playNextCandidate}
                  >
                    <SkipForward size={13} /> 换一首
                  </button>
                  <button
                    type="button"
                    className={`btn ${loop ? 'btn-primary' : ''}`}
                    style={{ padding: '5px 8px', fontSize: 12 }}
                    title={loop ? '单曲循环：开' : '单曲循环：关'}
                    onClick={() => setLoop(v => !v)}
                  >
                    <Repeat size={13} />
                  </button>
                </div>

                <div className="bgm-vol-box">
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '4px 6px' }}
                    title={muted || volume === 0 ? '取消静音' : '静音'}
                    onClick={toggleMute}
                  >
                    {muted || volume === 0 ? <VolumeX size={13} /> : <Volume2 size={13} />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={muted ? 0 : volume}
                    onChange={e => {
                      const v = Number(e.target.value);
                      setVolume(v);
                      if (v > 0 && muted) setMuted(false);
                    }}
                    aria-label="BGM 音量"
                  />
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6, paddingTop: 6, borderTop: '1px dashed var(--border-color)', fontSize: 11.5 }}>
                <button
                  type="button"
                  className={`btn ${sfxEnabled ? 'btn-primary' : ''}`}
                  style={{ padding: '2px 8px', fontSize: 11 }}
                  onClick={() => {
                    const next = !sfxEnabled;
                    setSfxEnabled(next);
                    sfx.setEnabled(next);
                    if (next) sfx.play('confirm');
                  }}
                >
                  {sfxEnabled ? '🔔 战斗/UI音效：开' : '🔕 战斗/UI音效：关'}
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, maxWidth: 165 }}>
                  <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>音效</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={sfxEnabled ? sfxVolume : 0}
                    onChange={e => {
                      const v = Number(e.target.value);
                      setSfxVolume(v);
                      sfx.setVolume(v);
                      if (v > 0 && !sfxEnabled) {
                        setSfxEnabled(true);
                        sfx.setEnabled(true);
                      }
                    }}
                    onMouseUp={() => sfx.play('click')}
                    style={{ flex: 1 }}
                    aria-label="音效音量"
                  />
                </div>
              </div>
            </div>

            {/* Manual Search Bar */}
            <form className="bgm-search-form" onSubmit={handleManualSearch}>
              <input
                className="input"
                style={{ fontSize: 12, padding: '6px 9px' }}
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                placeholder={
                  pokemonOnly
                    ? '搜宝可梦 OST（如 神和镇 / 戦闘!ジムリーダー / 真新镇 / XY&Z）...'
                    : '自由搜歌（已解除宝可梦曲库锁定）...'
                }
              />
              <button type="submit" className="btn btn-primary" style={{ padding: '6px 10px', fontSize: 12 }} disabled={loading}>
                <Search size={13} /> 搜歌
              </button>
            </form>

            {/* Track List Tabs */}
            <div className="bgm-list-tabs">
              <button
                type="button"
                className={`btn ${panelTab === 'curated' ? 'btn-primary' : ''}`}
                style={{ padding: '3px 8px', fontSize: 11.5 }}
                onClick={() => setPanelTab('curated')}
              >
                官方原声库 ({curatedList.length})
              </button>
              <button
                type="button"
                className={`btn ${panelTab === 'candidates' ? 'btn-primary' : ''}`}
                style={{ padding: '3px 8px', fontSize: 11.5 }}
                onClick={() => setPanelTab('candidates')}
              >
                当前候选 ({candidates.length})
              </button>
              <button
                type="button"
                className={`btn ${panelTab === 'local' ? 'btn-primary' : ''}`}
                style={{ padding: '3px 8px', fontSize: 11.5 }}
                onClick={() => {
                  setPanelTab('local');
                  loadPresets();
                }}
              >
                <FileMusic size={12} /> 本地 ({localList.length})
              </button>
            </div>

            <div className="bgm-track-list">
              {panelTab === 'curated' &&
                groupedCurated.map(group => (
                  <div key={group.key}>
                    <div className="bgm-cat-header">{group.label}</div>
                    {group.tracks.map(t => {
                      const active = currentTrack?.source === t.source && currentTrack?.id === t.id;
                      return (
                        <button
                          key={`${t.source}:${t.id}`}
                          type="button"
                          className={`bgm-track-row ${active ? 'active' : ''}`}
                          onClick={() => playSpecificTrack(t)}
                        >
                          <div className="bgm-track-main">
                            <div className="bgm-track-title">{t.title}</div>
                            <div className="bgm-track-sub">
                              {t.sceneTag ? `${t.sceneTag} · ` : ''}
                              {t.artist}
                            </div>
                          </div>
                          <span className="bgm-src-pill">{SOURCE_LABELS[t.source]}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}

              {panelTab === 'candidates' &&
                (candidates.length === 0 ? (
                  <div className="bgm-empty-hint">
                    每一楼剧情将根据当前所在地点、战斗阶段或 <code>&lt;bgm&gt;</code> 标签自动匹配官方宝可梦 OST 并在此列出同场景候选。
                  </div>
                ) : (
                  candidates.map(t => {
                    const active = currentTrack?.source === t.source && currentTrack?.id === t.id;
                    return (
                      <button
                        key={`${t.source}:${t.id}`}
                        type="button"
                        className={`bgm-track-row ${active ? 'active' : ''}`}
                        onClick={() => playSpecificTrack(t)}
                      >
                        <div className="bgm-track-main">
                          <div className="bgm-track-title">{t.title}</div>
                          <div className="bgm-track-sub">
                            {t.sceneTag ? `${t.sceneTag} · ` : ''}
                            {t.artist}
                            {!t.sceneTag && t.album ? ` · ${t.album}` : ''}
                          </div>
                        </div>
                        <span className="bgm-src-pill">{SOURCE_LABELS[t.source]}</span>
                      </button>
                    );
                  })
                ))}

              {panelTab === 'local' &&
                (localList.length === 0 ? (
                  <div className="bgm-empty-hint">
                    将 <code>.mp3 / .ogg / .flac / .wav</code> 放入 <code>{localDirHint}</code> 文件夹即可免联网本地点播，文件名支持 <code>曲名 | 作曲家.mp3</code>。
                  </div>
                ) : (
                  localList.map(t => {
                    const active = currentTrack?.source === t.source && currentTrack?.id === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className={`bgm-track-row ${active ? 'active' : ''}`}
                        onClick={() => playSpecificTrack(t)}
                      >
                        <div className="bgm-track-main">
                          <div className="bgm-track-title">{t.title}</div>
                          <div className="bgm-track-sub">{t.artist}</div>
                        </div>
                        <span className="bgm-src-pill">本地</span>
                      </button>
                    );
                  })
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      <div
        className={`bgm-dock side-${dockPos.side} ${dragCoord ? 'is-dragging' : ''} ${expanded ? 'is-expanded' : ''} ${minimized && !expanded ? 'is-minimized' : ''}`}
        style={dockStyle}
      >
        {/* Floating Mini Pill / Compact Disc Toggle (Draggable on PC & Mobile) */}
        {minimized && !expanded ? (
          <button
            type="button"
            className={`bgm-fab ${playing ? 'is-playing' : ''}`}
            title={
              currentTrack
                ? `美洛耶塔 OST：${currentTrack.title}（可拖动挪位 · 点击展开）`
                : '美洛耶塔 OST 音乐盒（可拖动挪位 · 点击展开）'
            }
            onPointerDown={handleDockPointerDown}
            onPointerMove={handleDockPointerMove}
            onPointerUp={finishDockDrag}
            onPointerCancel={finishDockDrag}
            onClickCapture={handleDockClickCapture}
            onClick={() => {
              setMinimized(false);
              setExpanded(true);
            }}
          >
            <Disc3 size={18} className={playing ? 'spin-slow' : ''} />
          </button>
        ) : (
          <div
            className={`bgm-mini-pill ${playing ? 'is-playing' : ''}`}
            onPointerDown={handleDockPointerDown}
            onPointerMove={handleDockPointerMove}
            onPointerUp={finishDockDrag}
            onPointerCancel={finishDockDrag}
            onClickCapture={handleDockClickCapture}
          >
            <span className="bgm-drag-handle" title="按住可拖动到屏幕任意位置">
              <GripVertical size={13} />
            </span>

            <button
              type="button"
              className="bgm-mini-play"
              title={playing ? '暂停 BGM' : '播放 BGM'}
              onClick={togglePlayPause}
            >
              {loading ? (
                <Loader2 size={14} className="spin" />
              ) : playing ? (
                <Pause size={14} />
              ) : (
                <Play size={14} />
              )}
            </button>

            <button
              type="button"
              className="bgm-mini-info"
              title="点击展开/收起美洛耶塔 OST 音乐盒（切换地区原声 / 锁定纯宝可梦 / 调音量）"
              onClick={() => setExpanded(v => !v)}
            >
              <Music size={12} style={{ flexShrink: 0, color: 'var(--accent)' }} />
              <span className="bgm-mini-text">
                {loading
                  ? `匹配中: ${currentQuery}`
                  : autoplayBlocked
                    ? `点此播放: ${currentTrack?.title || currentQuery}`
                    : currentTrack
                      ? `${sceneLabel ? `[${sceneLabel.replace(/^[^·]+·\s*/, '')}] ` : ''}${currentTrack.title}`
                      : '美洛耶塔 OST 音乐盒'}
              </span>
              {expanded ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
            </button>

            <button
              type="button"
              className="bgm-mini-icon"
              title={muted || volume === 0 ? '取消静音' : '静音'}
              onClick={toggleMute}
            >
              {muted || volume === 0 ? <VolumeX size={13} /> : <Volume2 size={13} />}
            </button>

            {!expanded && (
              <button
                type="button"
                className="bgm-mini-icon"
                title="缩成小图标"
                onClick={() => setMinimized(true)}
              >
                <X size={12} />
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
};
