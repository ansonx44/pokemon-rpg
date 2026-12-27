import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Disc3,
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
} from 'lucide-react';
import { api, type BgmTrack } from '../api';
import { useAppStore } from '../store';

const LS_VOL = 'pokemon_rpg_bgm_vol';
const LS_MUTED = 'pokemon_rpg_bgm_muted';
const LS_AUTO = 'pokemon_rpg_bgm_auto';
const LS_LOOP = 'pokemon_rpg_bgm_loop';
const LS_MIN = 'pokemon_rpg_bgm_minimized';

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
    const v = Number(localStorage.getItem(key));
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

export const BgmPlayerWidget: React.FC = () => {
  const { currentSave, bgmRequest, clearBgmRequest, showToast } = useAppStore();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeRafRef = useRef<number>(0);
  const lastAutoKeyRef = useRef<string>('');
  const errorHopCountRef = useRef<number>(0);
  const reqSeqRef = useRef<number>(0);

  const [expanded, setExpanded] = useState(false);
  const [minimized, setMinimized] = useState(() => readBool(LS_MIN, false));
  const [panelTab, setPanelTab] = useState<'candidates' | 'curated' | 'local'>('candidates');

  const [volume, setVolume] = useState(() => readNum(LS_VOL, 0.35));
  const [muted, setMuted] = useState(() => readBool(LS_MUTED, false));
  const [autoFollow, setAutoFollow] = useState(() => readBool(LS_AUTO, true));
  const [loop, setLoop] = useState(() => readBool(LS_LOOP, true));

  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [statusNote, setStatusNote] = useState('');

  const [currentTrack, setCurrentTrack] = useState<BgmTrack | null>(null);
  const [currentQuery, setCurrentQuery] = useState('');
  const [candidates, setCandidates] = useState<BgmTrack[]>([]);
  const [curatedList, setCuratedList] = useState<BgmTrack[]>([]);
  const [localList, setLocalList] = useState<BgmTrack[]>([]);
  const [localDirHint, setLocalDirHint] = useState('data/bgm');

  const [searchInput, setSearchInput] = useState('');
  const [curTime, setCurTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Persist user preferences
  useEffect(() => {
    try {
      localStorage.setItem(LS_VOL, String(volume));
      localStorage.setItem(LS_MUTED, muted ? '1' : '0');
      localStorage.setItem(LS_AUTO, autoFollow ? '1' : '0');
      localStorage.setItem(LS_LOOP, loop ? '1' : '0');
      localStorage.setItem(LS_MIN, minimized ? '1' : '0');
    } catch {
      // ignore
    }
  }, [volume, muted, autoFollow, loop, minimized]);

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
    async (track: BgmTrack, streamUrl: string, queryLabel?: string) => {
      const a = audioRef.current;
      if (!a) return;
      setCurrentTrack(track);
      if (queryLabel !== undefined) setCurrentQuery(queryLabel);
      setStatusNote('');
      setAutoplayBlocked(false);
      setCurTime(0);
      setDuration(0);

      a.pause();
      a.src = streamUrl;
      a.loop = loop;
      a.muted = muted;
      a.load();

      try {
        await a.play();
        setPlaying(true);
        fadeInAudio(a, volume);
      } catch {
        setPlaying(false);
        setAutoplayBlocked(true);
        setStatusNote('浏览器拦截了自动播放，点一下播放按钮即可开播');
      }
    },
    [fadeInAudio, loop, muted, volume],
  );

  const playByQuery = useCallback(
    async (query: string, opts?: { silentToast?: boolean }) => {
      const q = (query || '').trim();
      if (!q) return;
      const seq = ++reqSeqRef.current;
      errorHopCountRef.current = 0;
      setLoading(true);
      setStatusNote(`正在检索「${q}」…`);
      setCurrentQuery(q);
      try {
        const res = await api.resolveBgm({ query: q });
        if (seq !== reqSeqRef.current) return;
        setCandidates(res.tracks || []);
        if (res.selected && res.streamUrl) {
          await playStream(res.selected, res.streamUrl, q);
          if (!opts?.silentToast) {
            showToast(`🎵 正在播放：${res.selected.title} - ${res.selected.artist}`);
          }
        } else {
          setStatusNote(res.note || '未找到可播放直链，请换词搜索或选择其他版本');
          if (!opts?.silentToast) {
            showToast(`🎵 暂未找到「${q}」的可播音源，可在播放器展开换词搜索`);
          }
        }
      } catch (err: any) {
        if (seq !== reqSeqRef.current) return;
        setStatusNote(`点歌失败：${err?.message || err}`);
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    },
    [playStream, showToast],
  );

  const playSpecificTrack = useCallback(
    async (track: BgmTrack) => {
      const seq = ++reqSeqRef.current;
      setLoading(true);
      setStatusNote(`正在加载「${track.title}」…`);
      try {
        const res = await api.resolveBgm({ track });
        if (seq !== reqSeqRef.current) return;
        if (res.selected && res.streamUrl) {
          await playStream(res.selected, res.streamUrl);
        } else {
          setStatusNote(res.note || '该版本暂无法播放，请换一个候选版本');
          showToast(`🎵「${track.title}」暂无法获取直链，请尝试其他版本`);
        }
      } catch (err: any) {
        if (seq !== reqSeqRef.current) return;
        setStatusNote(`加载失败：${err?.message || err}`);
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    },
    [playStream, showToast],
  );

  // Auto-follow story <bgm> tags whenever a save loads or AI emits a new <bgm> tag
  useEffect(() => {
    if (!autoFollow || !currentSave) return;
    const latestMsgWithBgm = [...currentSave.messages].reverse().find(m => m.bgm && m.bgm.trim());
    if (!latestMsgWithBgm?.bgm) return;
    const key = `${currentSave.id}|${latestMsgWithBgm.id}|${latestMsgWithBgm.bgm.trim()}`;
    if (key === lastAutoKeyRef.current) return;
    lastAutoKeyRef.current = key;
    playByQuery(latestMsgWithBgm.bgm.trim(), { silentToast: true });
  }, [autoFollow, currentSave, playByQuery]);

  // Listen to explicit store bgmRequest (e.g. clicking any floor's BGM tag or opening theme button)
  useEffect(() => {
    if (!bgmRequest) return;
    if (bgmRequest.track) {
      setMinimized(false);
      playSpecificTrack(bgmRequest.track);
    } else if (bgmRequest.query) {
      setMinimized(false);
      playByQuery(bgmRequest.query, { silentToast: Boolean(bgmRequest.auto) });
    }
    clearBgmRequest();
  }, [bgmRequest, clearBgmRequest, playByQuery, playSpecificTrack]);

  // Try next candidate automatically if an audio stream errors out
  const handleAudioError = () => {
    setPlaying(false);
    if (!currentTrack || candidates.length <= 1 || errorHopCountRef.current >= 2) {
      setStatusNote('当前音源播放中断，可展开选择其他候选版本');
      return;
    }
    const idx = candidates.findIndex(c => c.source === currentTrack.source && c.id === currentTrack.id);
    const nextIdx = idx >= 0 ? (idx + 1) % candidates.length : 0;
    const nextTrack = candidates[nextIdx];
    if (nextTrack && (nextTrack.id !== currentTrack.id || nextTrack.source !== currentTrack.source)) {
      errorHopCountRef.current += 1;
      setStatusNote('当前线路不可用，自动切换下一候选版本…');
      playSpecificTrack(nextTrack);
    }
  };

  const togglePlayPause = async () => {
    const a = audioRef.current;
    if (!a) return;
    if (!currentTrack) {
      // Quick-start either latest story BGM or curated Opening theme
      const latestStoryBgm = currentSave
        ? [...currentSave.messages].reverse().find(m => m.bgm?.trim())?.bgm?.trim()
        : '';
      if (latestStoryBgm) {
        playByQuery(latestStoryBgm);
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
    setPanelTab('candidates');
    await playByQuery(q);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const a = audioRef.current;
    if (!a || !Number.isFinite(duration) || duration <= 0) return;
    const nextSec = Number(e.target.value);
    a.currentTime = nextSec;
    setCurTime(nextSec);
  };

  return (
    <>
      <audio
        ref={audioRef}
        preload="auto"
        onTimeUpdate={e => setCurTime(e.currentTarget.currentTime || 0)}
        onLoadedMetadata={e => setDuration(e.currentTarget.duration || 0)}
        onPlay={() => {
          setPlaying(true);
          setAutoplayBlocked(false);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          if (!loop) setPlaying(false);
        }}
        onError={handleAudioError}
      />

      <div className={`bgm-dock ${expanded ? 'is-expanded' : ''} ${minimized && !expanded ? 'is-minimized' : ''}`}>
        {/* Expanded Rotom BGM Player Panel */}
        {expanded && (
          <div className="bgm-panel card">
            <div className="bgm-panel-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Radio size={15} color="var(--accent)" />
                <strong>洛托姆 BGM 音乐盒</strong>
                {loading && <Loader2 size={13} className="spin" />}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className={`btn ${autoFollow ? 'btn-primary' : ''}`}
                  style={{ padding: '2px 7px', fontSize: 11 }}
                  title="开启后，AI 每次在剧情里输出 <bgm>歌名 | 歌手</bgm> 会自动搜索并切歌播放"
                  onClick={() => setAutoFollow(v => !v)}
                >
                  <Sparkles size={11} /> {autoFollow ? '自动点歌: 开' : '自动点歌: 关'}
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
                  <span>{currentTrack?.artist || '点击下方经典歌单或等 AI 自动点歌'}</span>
                  {currentTrack && (
                    <span className="bgm-src-pill">{SOURCE_LABELS[currentTrack.source]}</span>
                  )}
                </div>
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
                    title="切换到下一候选版本 / 下一首"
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
                    title={muted ? '取消静音' : '静音'}
                    onClick={() => setMuted(v => !v)}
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
                    aria-label="音量"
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
                placeholder="手动搜歌（如 カンナギタウン / 戦闘!チャンピオン / 真新镇）..."
              />
              <button type="submit" className="btn btn-primary" style={{ padding: '6px 10px', fontSize: 12 }} disabled={loading}>
                <Search size={13} /> 搜歌
              </button>
            </form>

            {/* Track List Tabs */}
            <div className="bgm-list-tabs">
              <button
                type="button"
                className={`btn ${panelTab === 'candidates' ? 'btn-primary' : ''}`}
                style={{ padding: '3px 8px', fontSize: 11.5 }}
                onClick={() => setPanelTab('candidates')}
              >
                搜索候选 ({candidates.length})
              </button>
              <button
                type="button"
                className={`btn ${panelTab === 'curated' ? 'btn-primary' : ''}`}
                style={{ padding: '3px 8px', fontSize: 11.5 }}
                onClick={() => setPanelTab('curated')}
              >
                宝可梦精选 ({curatedList.length})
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
              {panelTab === 'candidates' &&
                (candidates.length === 0 ? (
                  <div className="bgm-empty-hint">
                    剧情里出现 <code>&lt;bgm&gt;曲名 | 歌手&lt;/bgm&gt;</code> 会自动在这里列出候选版本，也可以直接在上方搜歌或点「宝可梦精选」。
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
                            {t.artist}
                            {t.album ? ` · ${t.album}` : ''}
                          </div>
                        </div>
                        <span className="bgm-src-pill">{SOURCE_LABELS[t.source]}</span>
                      </button>
                    );
                  })
                ))}

              {panelTab === 'curated' &&
                curatedList.map(t => {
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
                        <div className="bgm-track-sub">{t.artist}</div>
                      </div>
                      <span className="bgm-src-pill">{SOURCE_LABELS[t.source]}</span>
                    </button>
                  );
                })}

              {panelTab === 'local' &&
                (localList.length === 0 ? (
                  <div className="bgm-empty-hint">
                    将 <code>.mp3 / .ogg / .flac / .wav</code> 放入 <code>{localDirHint}</code> 文件夹即可免联网本地点播，文件名支持 <code>曲名 | 歌手.mp3</code>。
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
        )}

        {/* Floating Mini Pill / Compact Disc Toggle */}
        {minimized && !expanded ? (
          <button
            type="button"
            className={`bgm-fab ${playing ? 'is-playing' : ''}`}
            title={currentTrack ? `洛托姆 BGM：${currentTrack.title}（点击展开）` : '展开洛托姆 BGM 播放器'}
            onClick={() => {
              setMinimized(false);
              setExpanded(true);
            }}
          >
            <Disc3 size={18} className={playing ? 'spin-slow' : ''} />
          </button>
        ) : (
          <div className={`bgm-mini-pill ${playing ? 'is-playing' : ''}`}>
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
              title="点击展开/收起洛托姆 BGM 音乐盒（换版本 / 搜歌 / 调音量）"
              onClick={() => setExpanded(v => !v)}
            >
              <Music size={12} style={{ flexShrink: 0, color: 'var(--accent)' }} />
              <span className="bgm-mini-text">
                {loading
                  ? `搜歌中: ${currentQuery}`
                  : autoplayBlocked
                    ? `点此播放: ${currentTrack?.title || currentQuery}`
                    : currentTrack
                      ? `${currentTrack.title} · ${currentTrack.artist}`
                      : '洛托姆 BGM 播放器'}
              </span>
              {expanded ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
            </button>

            <button
              type="button"
              className="bgm-mini-icon"
              title={muted ? '取消静音' : '静音'}
              onClick={() => setMuted(v => !v)}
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
