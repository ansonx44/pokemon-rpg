import React, { useEffect, useRef, useState } from 'react';
import {
  Swords,
  Shield,
  Sparkles,
  Zap,
  RefreshCw,
  Backpack,
  LogOut,
  ArrowLeft,
  Heart,
  Gauge,
  FastForward,
  Calculator,
  ScrollText,
  Send,
} from 'lucide-react';
import {
  BAG_ITEM_CATALOG,
  BATTLE_AI_DIFFICULTY_META,
  BATTLE_DIFFICULTY_MODE_META,
  BATTLE_DIFFICULTY_MODE_ORDER,
  TYPE_CN,
  TYPE_COLORS,
  getUnlockedMechanicsFromBag,
  normalizeBattleDifficultyMode,
} from '@shared/constants';
import type {
  ActiveMonView,
  BattleDifficultyMode,
  BattlePlayerSlotAction,
  BattleTurnStep,
  BondCommandType,
  DamageBreakdownReport,
  PhysicsPresetId,
} from '@shared/types';
import { api } from '../api';
import { useAppStore } from '../store';
import { PokemonSprite } from './PokemonSprite';
import { ItemIcon } from './ItemIcon';
import { BattleMoveVfxCanvas } from './BattleMoveVfxCanvas';
import { resolveMaxMovePreview, resolveZMovePreview } from '../../../shared/mechanics-catalog';
import { sfx } from '../utils/sfx';

const ALL_TYPES = Object.keys(TYPE_CN).filter(t => t !== 'Stellar');

const BOND_OPTIONS: { id: BondCommandType; label: string; desc: string }[] = [
  { id: 'dodge', label: '快躲开', desc: '本回合敌方必MISS，速/闪+1' },
  { id: 'standup', label: '站起来', desc: '本回合锁血1HP防秒杀，双攻+1' },
  { id: 'endure', label: '坚持住', desc: '清异常+双防+1+回30%HP' },
  { id: 'now', label: '趁现在', desc: '本回合必先手+必暴击爆发' },
  { id: 'bond_mega', label: '羁绊Mega', desc: '亲密≥200免机制池直接Mega' },
];

const PHYSICS_PRESET_OPTIONS: { id: PhysicsPresetId; label: string; desc: string }[] = [
  { id: 'clash', label: '⚔️ 正面对波', desc: '招式对抗：与对手攻击正面碰撞，势均力敌吃余波，强方直接贯通无伤' },
  { id: 'dive_momentum', label: '🦅 借势俯冲', desc: '借场地高低差俯冲强攻（D100 成功伤×1.25，失衡×0.75并自伤6%）' },
  { id: 'cover_dodge', label: '🧱 地形掩体', desc: '利用场地掩体缓冲（D100 成功受击×0.65/大成功完全闪避，失败×1.15）' },
  { id: 'weakpoint_strike', label: '🎯 瞄准弱点', desc: '精准打击要害部位（D100 55% 成功伤×1.35+破防，失手×0.72）' },
  { id: 'terrain_disrupt', label: '🌍 改造场地', desc: '用招式轰击改写战场地貌并增幅 ×1.15（失败威力分散 ×0.80）' },
];

type SpeedPreset = 'slow' | 'normal' | 'fast' | 'instant';
const SPEED_MS: Record<SpeedPreset, number> = {
  slow: 1350,
  normal: 850,
  fast: 400,
  instant: 0,
};

export const BattleView: React.FC = () => {
  const {
    battle,
    setBattle,
    config,
    currentSave,
    setCurrentSave,
    setTab,
    showToast,
    sendStoryTurn,
    setPendingStoryDraft,
  } = useAppStore();
  const [subMenu, setSubMenu] = useState<'moves' | 'switch' | 'bag'>('moves');
  const [rightTab, setRightTab] = useState<'report' | 'log'>('report');
  const [mobileLogOpen, setMobileLogOpen] = useState(false);
  const [speed, setSpeed] = useState<SpeedPreset>('normal');
  const [selectedMechanic, setSelectedMechanic] = useState<'none' | 'mega' | 'zmove' | 'dynamax' | 'tera'>('none');
  const [teraType, setTeraType] = useState<string>('Fire');
  const [selectedBond, setSelectedBond] = useState<BondCommandType | undefined>(undefined);
  const [physicsPreset, setPhysicsPreset] = useState<PhysicsPresetId>('none');
  const [physicsText, setPhysicsText] = useState('');
  const [physicsMoveIdx, setPhysicsMoveIdx] = useState<number>(0);
  const [postBattleActionText, setPostBattleActionText] = useState('');
  const [postCatchTargetIdx, setPostCatchTargetIdx] = useState<number>(0);
  const [postCatchBusy, setPostCatchBusy] = useState(false);
  const [enableEnemyPhysics, setEnableEnemyPhysics] = useState<boolean>(Boolean(config.judgeAi?.enableEnemyPhysics));
  const [doublesCursor, setDoublesCursor] = useState<0 | 1>(0);
  const [doublesTarget, setDoublesTarget] = useState<number>(1);
  const [doublesPending, setDoublesPending] = useState<BattlePlayerSlotAction[]>([]);
  const [itemTargetSlot, setItemTargetSlot] = useState<number>(0);
  const [judgingPhysics, setJudgingPhysics] = useState(false);
  const [busy, setBusy] = useState(false);

  // Step-by-step cinematic playback state
  const [playbackQueue, setPlaybackQueue] = useState<BattleTurnStep[]>([]);
  const [playbackIdx, setPlaybackIdx] = useState(-1);
  const [isOpeningIntro, setIsOpeningIntro] = useState(false);
  const [displayHp, setDisplayHp] = useState<{ p1?: number; p1Max?: number; p2?: number; p2Max?: number }>({});
  const [displayHpByUid, setDisplayHpByUid] = useState<Record<string, { hp: number; maxHp: number; fainted?: boolean }>>({});
  const [displaySemiByUid, setDisplaySemiByUid] = useState<Record<string, BattleTurnStep['semiInvulnerable'] | null>>({});
  const [displayMon, setDisplayMon] = useState<{ p1?: ActiveMonView; p2?: ActiveMonView }>({});
  const [displaySlots, setDisplaySlots] = useState<{ player?: ActiveMonView[]; opponent?: ActiveMonView[] }>({});
  const [fieldRulesExpanded, setFieldRulesExpanded] = useState(false);
  const playedIntroBattleIdRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const logListRef = useRef<HTMLDivElement>(null);
  const arenaRef = useRef<HTMLDivElement>(null);
  const summaryCardRef = useRef<HTMLDivElement>(null);

  const isPixel = config.spriteStyle === 'pixel';
  const isPlaying = playbackIdx >= 0 && playbackIdx < playbackQueue.length;
  const activeStep: BattleTurnStep | null = isPlaying ? playbackQueue[playbackIdx] : null;

  useEffect(() => {
    if (isPlaying && typeof window !== 'undefined' && window.innerWidth <= 1024) {
      arenaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [isPlaying]);

  useEffect(() => {
    if (battle?.ended && !isPlaying && battle.summary && typeof window !== 'undefined' && window.innerWidth <= 1024) {
      window.setTimeout(() => {
        summaryCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  }, [battle?.ended, isPlaying, battle?.summary]);

  useEffect(() => {
    if (logListRef.current) {
      logListRef.current.scrollTop = logListRef.current.scrollHeight;
    }
  }, [battle?.logs.length, battle?.damageReports?.length, rightTab]);

  useEffect(() => {
    if ((battle?.awaitingForceSwitch || battle?.awaitingShiftSwitch) && !isPlaying) {
      setSubMenu('switch');
    }
  }, [battle?.awaitingForceSwitch, battle?.awaitingShiftSwitch, isPlaying]);

  // Auto-play opening entry animations (Wild leap / Trainer Poké Ball release) when a new battle starts
  useEffect(() => {
    if (!battle) return;
    if (playedIntroBattleIdRef.current === battle.battleId) return;
    playedIntroBattleIdRef.current = battle.battleId;
    if (speed !== 'instant' && battle.turn <= 1 && battle.turnEvents && battle.turnEvents.length > 0 && !battle.ended) {
      setIsOpeningIntro(true);
      setPlaybackQueue(battle.turnEvents);
      setPlaybackIdx(0);
    }
  }, [battle?.battleId]);

  // Reset doubles slot cursor whenever a new battle or turn arrives
  useEffect(() => {
    if (!battle || battle.format !== 'doubles') {
      setDoublesCursor(0);
      setDoublesPending([]);
      return;
    }
    const pSlots = battle.playerActiveSlots || [];
    const firstPlayerOwnedAlive = pSlots.findIndex(m => m && !m.fainted && m.owner !== 'ally');
    const firstAliveIdx =
      firstPlayerOwnedAlive >= 0 ? firstPlayerOwnedAlive : pSlots.findIndex(m => m && !m.fainted);
    setDoublesCursor(firstAliveIdx === 1 ? 1 : 0);
    setDoublesPending([]);
    const oSlots = battle.opponentActiveSlots || [];
    const firstAliveFoe = oSlots.findIndex(m => m && !m.fainted);
    setDoublesTarget(firstAliveFoe >= 0 ? firstAliveFoe + 1 : 1);
  }, [battle?.battleId, battle?.turn, battle?.awaitingForceSwitch, battle?.allyAutoControl]);

  // Advance cinematic turn playback step by step + synchronized handheld SFX
  useEffect(() => {
    if (!isPlaying) return;
    const step = playbackQueue[playbackIdx];
    if (step) {
      if (step.kind === 'move_announce') {
        sfx.playMoveAnnounce({
          moveType: step.moveType,
          category: step.moveCategory,
          isZMove: step.isZMove,
          isMaxMove: step.isMaxMove,
          statDirection: step.statDirection,
        });
      } else if (step.kind === 'move_hit') {
        if (step.missed || step.effectiveness === 0) sfx.play('miss');
        else if (step.isCrit) sfx.play('hit_crit');
        else if ((step.effectiveness ?? 1) >= 2) sfx.play('hit_super');
        else if ((step.effectiveness ?? 1) < 1) sfx.play('hit_weak');
        else sfx.play('hit_normal');
      } else if (step.kind === 'mechanic') {
        sfx.play('mechanic');
      } else if (step.kind === 'aura' || step.kind === 'bond' || step.kind === 'physics') {
        sfx.play('aura');
      } else if (step.kind === 'ball_throw') {
        sfx.play('ball_throw');
      } else if (step.kind === 'ball_shake') {
        sfx.play('ball_shake');
      } else if (step.kind === 'catch') {
        sfx.play(step.ballCaught ? 'catch_success' : 'catch_fail');
      } else if (step.kind === 'switch') {
        sfx.play(step.isWildEntry ? 'move_physical' : 'ball_throw');
      } else if (step.kind === 'item_use' || step.kind === 'item') {
        sfx.play('heal');
      } else if (step.kind === 'faint') {
        sfx.play('faint');
      } else if (step.kind === 'status') {
        sfx.play((step.bannerText || '').includes('下降') ? 'stat_down' : 'stat_up');
      } else if (step.kind === 'result') {
        sfx.play(battle?.winner === 'player' || battle?.winner === 'caught' ? 'victory' : 'defeat');
      }

      if ((step.kind === 'switch' || step.kind === 'mechanic') && step.switchedMon) {
        const nextMon = step.switchedMon;
        const slotIdx = step.actorSlot ?? step.targetSlot ?? 0;
        if (step.actorSide === 'player') {
          if (slotIdx === 0) setDisplayMon(prev => ({ ...prev, p1: nextMon }));
          setDisplaySlots(prev => {
            if (!prev.player) return prev;
            const arr = [...prev.player];
            if (slotIdx < arr.length) arr[slotIdx] = nextMon;
            return { ...prev, player: arr };
          });
        } else if (step.actorSide === 'opponent') {
          if (slotIdx === 0) setDisplayMon(prev => ({ ...prev, p2: nextMon }));
          setDisplaySlots(prev => {
            if (!prev.opponent) return prev;
            const arr = [...prev.opponent];
            if (slotIdx < arr.length) arr[slotIdx] = nextMon;
            return { ...prev, opponent: arr };
          });
        }
      }
      setDisplayHp(prev => ({
        p1: step.playerHp ?? prev.p1,
        p1Max: step.playerMaxHp ?? prev.p1Max,
        p2: step.opponentHp ?? prev.p2,
        p2Max: step.opponentMaxHp ?? prev.p2Max,
      }));
      if (step.hpByUid) {
        setDisplayHpByUid(prev => ({ ...prev, ...step.hpByUid }));
      }
      if (step.semiInvulnerable && step.actorUid) {
        const uid = step.actorUid;
        const val = step.semiInvulnerable === 'clear' ? null : step.semiInvulnerable;
        setDisplaySemiByUid(prev => ({ ...prev, [uid]: val }));
      } else if (step.kind === 'faint' && step.targetUid) {
        const uid = step.targetUid;
        setDisplaySemiByUid(prev => ({ ...prev, [uid]: null }));
      }
    }
    const baseDelay = SPEED_MS[speed];
    const stepDelay =
      step?.kind === 'ball_throw'
        ? Math.max(680, Math.round(baseDelay * 0.95))
        : step?.kind === 'switch'
          ? Math.max(740, Math.round(baseDelay * 0.95))
        : step?.kind === 'ball_shake'
          ? Math.max(760, Math.round(baseDelay * 1.05))
          : step?.kind === 'catch'
            ? step.ballCaught
              ? Math.max(1350, Math.round(baseDelay * 1.65))
              : Math.max(950, Math.round(baseDelay * 1.15))
            : step?.kind === 'mechanic'
              ? Math.max(1250, Math.round(baseDelay * 1.55))
              : step?.kind === 'result'
                ? Math.max(950, Math.round(baseDelay * 1.15))
                : step?.kind === 'move_hit'
                  ? Math.round(baseDelay * 1.15)
                  : baseDelay;
    timerRef.current = window.setTimeout(() => {
      if (playbackIdx + 1 < playbackQueue.length) {
        setPlaybackIdx(i => i + 1);
      } else {
        setPlaybackIdx(-1);
        setPlaybackQueue([]);
        setIsOpeningIntro(false);
        setDisplayHp({});
        setDisplayHpByUid({});
        setDisplaySemiByUid({});
        setDisplayMon({});
        setDisplaySlots({});
      }
    }, Math.max(120, stepDelay));

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [isPlaying, playbackIdx, playbackQueue, speed]);

  const skipPlayback = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setPlaybackIdx(-1);
    setPlaybackQueue([]);
    setIsOpeningIntro(false);
    setDisplayHp({});
    setDisplayHpByUid({});
    setDisplaySemiByUid({});
    setDisplayMon({});
    setDisplaySlots({});
  };

  if (!battle) {
    return (
      <div className="page-scroll">
        <div style={{ maxWidth: 960, margin: '0 auto' }}>
          <h2 className="page-canvas-header" style={{ margin: '0 0 8px', color: 'var(--text-on-app)' }}>
            ⚔️ 宝可梦原版向 + 特色魔改战斗舞台
          </h2>
          <div className="card" style={{ padding: 24, marginTop: 14, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
            <div style={{ fontSize: 15, fontWeight: 800 }}>当前没有进行中的宝可梦对战</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', maxWidth: 540, lineHeight: 1.7 }}>
              在「故事冒险」中推进剧情、触发野外宝可梦遭遇或训练家/道馆/传说对战时，程序会自动把战斗移交至本魔改回合制引擎，战后真实战报自动回流续写剧情！
            </div>
            <button className="btn btn-primary" onClick={() => setTab('story')}>
              <ArrowLeft size={15} /> 返回故事冒险
            </button>
          </div>
        </div>
      </div>
    );
  }

  const doAction = async (payload: any) => {
    if (busy || isPlaying) return;
    setBusy(true);
    const hasFreePhysics =
      (payload.type === 'move' && Boolean(payload.physicsText?.trim())) ||
      (payload.type === 'doubles_turn' &&
        Array.isArray(payload.slotActions) &&
        payload.slotActions.some((sa: BattlePlayerSlotAction) => Boolean(sa.physicsText?.trim())));
    if (hasFreePhysics) setJudgingPhysics(true);
    const prevP1Mon = battle.playerActive;
    const prevP2Mon = battle.opponentActive;
    const prevPSlots = battle.playerActiveSlots ? [...battle.playerActiveSlots] : [prevP1Mon];
    const prevOSlots = battle.opponentActiveSlots ? [...battle.opponentActiveSlots] : [prevP2Mon];
    const prevP1Hp = battle.playerActive.hp;
    const prevP1Max = battle.playerActive.maxHp;
    const prevP2Hp = battle.opponentActive.hp;
    const prevP2Max = battle.opponentActive.maxHp;
    const preTurnHpByUid: Record<string, { hp: number; maxHp: number; fainted?: boolean }> = {};
    const preTurnSemiByUid: Record<string, BattleTurnStep['semiInvulnerable'] | null> = {};
    for (const m of [
      battle.playerActive,
      battle.opponentActive,
      ...(battle.playerActiveSlots || []),
      ...(battle.opponentActiveSlots || []),
    ]) {
      if (m?.uid) {
        preTurnHpByUid[m.uid] = { hp: m.hp, maxHp: m.maxHp, fainted: m.fainted };
        preTurnSemiByUid[m.uid] = m.semiInvulnerable || null;
      }
    }

    try {
      const next = await api.battleAction(battle.battleId, {
        ...payload,
        saveId: currentSave?.id,
      });
      setBattle(next);
      if (next.newlyUnlockedMedals && next.newlyUnlockedMedals.length > 0) {
        sfx.play('medal');
        showToast(`🏆 达成里程碑解锁奖章：${next.newlyUnlockedMedals.map(m => m.nameCn).join('、')}！`);
      }
      setSelectedMechanic('none');
      setSelectedBond(undefined);
      setPhysicsPreset('none');
      setPhysicsText('');

      // Start step-by-step cinematic playback unless instant mode
      if (speed !== 'instant' && next.turnEvents && next.turnEvents.length > 0) {
        setIsOpeningIntro(false);
        setDisplayMon({ p1: prevP1Mon, p2: prevP2Mon });
        setDisplaySlots({ player: prevPSlots, opponent: prevOSlots });
        setDisplayHp({ p1: prevP1Hp, p1Max: prevP1Max, p2: prevP2Hp, p2Max: prevP2Max });
        setDisplayHpByUid(preTurnHpByUid);
        setDisplaySemiByUid(preTurnSemiByUid);
        setPlaybackQueue(next.turnEvents);
        setPlaybackIdx(0);
      } else {
        setIsOpeningIntro(false);
        setDisplayHp({});
        setDisplayHpByUid({});
        setDisplaySemiByUid({});
        setDisplayMon({});
        setDisplaySlots({});
      }

      if (next.ended && currentSave) {
        if (next.summary) {
          // Immediately sync lastBattleSummary so fast tab switches to Story NEVER miss the battle report
          setCurrentSave({ ...currentSave, lastBattleSummary: next.summary });
        }
        const refreshed = await api.getSave(currentSave.id);
        setCurrentSave(refreshed);
      }
    } catch (err: any) {
      showToast(`指令执行失败：${err?.message || err}`);
    } finally {
      setBusy(false);
      setJudgingPhysics(false);
    }
  };

  const getEffectiveSemiState = (mon: ActiveMonView): 'underground' | 'sky' | 'water' | 'shadow' | 'charging' | null => {
    if (mon.fainted) return null;
    if (isPlaying && mon.uid in displaySemiByUid) {
      const s = displaySemiByUid[mon.uid];
      return s && s !== 'clear' ? s : null;
    }
    if (mon.semiInvulnerable) return mon.semiInvulnerable;
    if (mon.lockedMoveState?.kind === 'charging') return 'charging';
    return null;
  };

  const renderSemiOverlay = (mon: ActiveMonView) => {
    const semi = getEffectiveSemiState(mon);
    if (!semi || semi === 'charging') return null;
    const labels: Record<'underground' | 'sky' | 'water' | 'shadow', string> = {
      underground: '🕳️ 潜伏地下',
      sky: '☁️ 飞翔高空',
      water: '🌊 潜入水底',
      shadow: '👻 隐入暗影',
    };
    return <div className={`semi-invuln-badge ${semi}`}>{labels[semi]}</div>;
  };

  const renderMonHud = (mon: ActiveMonView, sideLabel: string, side: 'player' | 'opponent', useLiveDisplayHp = true) => {
    const uidEntry = useLiveDisplayHp && isPlaying ? displayHpByUid[mon.uid] : undefined;
    const rawShownHp = uidEntry
      ? uidEntry.hp
      : useLiveDisplayHp
        ? (side === 'player' ? (displayHp.p1 ?? mon.hp) : (displayHp.p2 ?? mon.hp))
        : mon.hp;
    const shownHp = Math.max(0, rawShownHp);
    const shownMax = uidEntry
      ? uidEntry.maxHp
      : useLiveDisplayHp
        ? (side === 'player' ? (displayHp.p1Max ?? mon.maxHp) : (displayHp.p2Max ?? mon.maxHp))
        : mon.maxHp;
    const pct = Math.max(0, Math.min(100, Math.round((shownHp / Math.max(1, shownMax)) * 100)));
    const hpClass = pct > 50 ? 'hp-high' : pct > 20 ? 'hp-mid' : 'hp-low';
    const boostTags = Object.entries(mon.boosts)
      .filter(([, v]) => v !== 0)
      .map(([k, v]) => `${k.toUpperCase()}${v > 0 ? `+${v}` : v}`);

    return (
      <div className="mon-hud-box">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
          <div className="mon-hud-title" style={{ fontWeight: 900, fontSize: 15, display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', minWidth: 0 }}>
            <span>{mon.nameCn}</span>
            {mon.shiny && <span>✨</span>}
            {mon.isMega && <span className="tag-badge" style={{ background: '#f59e0b', color: '#111' }}>MEGA</span>}
            {mon.isDynamax && <span className="tag-badge" style={{ background: '#e11d48', color: '#fff' }}>极巨({mon.dynamaxTurnsLeft})</span>}
            {mon.terastallized && (
              <span className="tag-badge" style={{ background: TYPE_COLORS[mon.terastallized] || '#38bdf8', color: '#fff' }}>
                太晶·{TYPE_CN[mon.terastallized] || mon.terastallized}
              </span>
            )}
            {(() => {
              const semi = getEffectiveSemiState(mon);
              if (semi === 'underground') return <span className="tag-badge" style={{ background: '#b45309', color: '#fff' }}>🕳️地下</span>;
              if (semi === 'sky') return <span className="tag-badge" style={{ background: '#0284c7', color: '#fff' }}>☁️高空</span>;
              if (semi === 'water') return <span className="tag-badge" style={{ background: '#0369a1', color: '#fff' }}>🌊水底</span>;
              if (semi === 'shadow') return <span className="tag-badge" style={{ background: '#7e22ce', color: '#fff' }}>👻暗影</span>;
              if (semi === 'charging') return <span className="tag-badge" style={{ background: '#d97706', color: '#fff' }}>⚡蓄力</span>;
              if (!isPlaying && mon.lockedMoveState?.kind === 'recharge') {
                return <span className="tag-badge" style={{ background: '#64748b', color: '#fff' }}>💤僵直</span>;
              }
              return null;
            })()}
          </div>
          <span style={{ fontWeight: 800, fontSize: 12, flexShrink: 0 }}>Lv.{mon.level}</span>
        </div>

        <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginTop: 4, flexWrap: 'wrap' }}>
          {mon.types.map((t, i) => (
            <span key={t + i} className="type-pill" style={{ background: TYPE_COLORS[t] || '#64748b' }}>
              {mon.typesCn[i] || t}
            </span>
          ))}
          <span className="mon-hud-ability" style={{ fontSize: 11.5, opacity: 0.85, marginLeft: 4 }}>特性：{mon.abilityCn}</span>
          {mon.status && (
            <span className="tag-badge" style={{ background: '#dc2626', color: '#fff' }}>
              {mon.status}
            </span>
          )}
        </div>

        <div style={{ marginTop: 6 }}>
          <div className="hp-track">
            <div className={`hp-fill ${hpClass}`} style={{ width: `${pct}%` }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4, fontSize: 11, marginTop: 3 }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{sideLabel} HP</span>
            <strong style={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
              {shownHp}/{shownMax} ({pct}%)
            </strong>
          </div>
        </div>

        {/* Compact live 6-stat readout so player sees partner/aura stat differences */}
        <div className="mon-hud-stats-line" style={{ marginTop: 5, fontSize: 10.5, opacity: 0.8, display: 'flex', gap: 7, flexWrap: 'wrap' }}>
          <span>攻{mon.stats.atk}</span>
          <span>防{mon.stats.def}</span>
          <span>特攻{mon.stats.spa}</span>
          <span>特防{mon.stats.spd}</span>
          <span>速{mon.stats.spe}</span>
        </div>

        {mon.shieldStacks > 0 && (
          <div style={{ marginTop: 5, fontSize: 11.5, color: '#fbbf24', fontWeight: 800 }}>
            🛡️ 神格减伤护盾生效中：剩余 {mon.shieldStacks} 层（受伤害 ×0.25）
          </div>
        )}

        {boostTags.length > 0 && (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 5 }}>
            {boostTags.map(b => (
              <span key={b} className="tag-badge" style={{ fontSize: 10.5 }}>
                {b}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderDamageReportCard = (rep: DamageBreakdownReport) => {
    const isPlayerAtk = rep.attackerSide === 'player';
    return (
      <div key={rep.id} className="dmg-report-card" style={{ borderLeft: `4px solid ${isPlayerAtk ? 'var(--accent)' : 'var(--danger)'}` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
          <strong style={{ fontSize: 12.5 }}>
            [T{rep.turn}] {rep.attackerName} → {rep.defenderName}
          </strong>
          <span className="type-pill" style={{ background: TYPE_COLORS[rep.moveType] || '#64748b' }}>
            {rep.moveNameCn} ({rep.moveTypeCn}·{rep.categoryCn} {rep.basePower})
          </span>
        </div>

        {/* Attack vs Defense effective stat bar */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, padding: '5px 7px', background: 'rgba(128,128,128,0.1)', borderRadius: 'var(--radius-sm)' }}>
          <div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>攻方实战 {rep.atkStatLabel} (Lv.{rep.attackerLevel})</div>
            <strong>
              {rep.atkBaseStat}
              {rep.atkStage !== 0 ? ` (${rep.atkStage > 0 ? '+' : ''}${rep.atkStage}阶 → ${rep.atkEffectiveStat})` : ''}
            </strong>
          </div>
          <div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>守方实战 {rep.defStatLabel}</div>
            <strong>
              {rep.defBaseStat}
              {rep.defStage !== 0 ? ` (${rep.defStage > 0 ? '+' : ''}${rep.defStage}阶 → ${rep.defEffectiveStat})` : ''}
            </strong>
          </div>
        </div>

        {/* Multiplier Chain */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          <span className="mult-chip">基伤估算 {rep.rawFormulaEstimate}</span>
          {rep.multipliers.map((m, idx) => (
            <span key={idx} className="mult-chip" title={m.detail}>
              {m.label} <strong>{m.factor}</strong>
              {m.detail ? <small style={{ opacity: 0.75 }}>({m.detail})</small> : null}
            </span>
          ))}
        </div>

        {/* Final Damage & HP Bar Result */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4, borderTop: '1px dashed var(--border-color)' }}>
          <span style={{ fontWeight: 900, color: rep.finalDamage > 0 ? 'var(--danger)' : 'var(--text-muted)', fontSize: 13 }}>
            最终伤害：{rep.hit ? `-${rep.finalDamage} HP` : '0 HP (闪避/无效)'}
            {rep.isCrit ? ' 💥要害' : ''}
          </span>
          <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
            HP {rep.hpBefore} → <strong>{rep.hpAfter}</strong> / {rep.maxHp}
          </span>
        </div>

        {rep.notes.length > 0 && (
          <div style={{ fontSize: 11, color: 'var(--purple)' }}>
            {rep.notes.map((n, i) => (
              <div key={i}>✦ {n}</div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const pMon = isPlaying && displayMon.p1 ? displayMon.p1 : battle.playerActive;
  const oMon = isPlaying && displayMon.p2 ? displayMon.p2 : battle.opponentActive;
  const canUseMechanic = battle.playerMechanicsUsed < battle.playerMechanicsLimit;
  const canUseBond = !pMon.bondUsed && (pMon.happiness >= 100 || pMon.isPartner);

  // Determine live sprite animation classes from active playback step
  const p1Anim =
    activeStep?.kind === 'move_announce' && activeStep.actorSide === 'player'
      ? 'anim-lunge-right'
      : activeStep?.kind === 'move_hit' && activeStep.targetSide === 'player' && !activeStep.missed
        ? 'anim-hit-shake'
        : activeStep?.kind === 'faint' && activeStep.targetSide === 'player'
          ? 'anim-faint-drop'
          : activeStep?.kind === 'switch' && activeStep.actorSide === 'player'
            ? (activeStep.isForcedDrag ? 'anim-forced-drag' : activeStep.isWildEntry ? 'anim-wild-entry' : 'anim-ball-sendout-mon')
            : activeStep?.kind === 'item_use'
              ? 'anim-heal-glow'
              : (activeStep?.kind === 'mechanic' || activeStep?.kind === 'bond') && activeStep.actorSide === 'player'
                ? 'anim-mega-glow'
                : '';

  const p2Anim =
    activeStep?.kind === 'move_announce' && activeStep.actorSide === 'opponent'
      ? 'anim-lunge-left'
      : activeStep?.kind === 'move_hit' && activeStep.targetSide === 'opponent' && !activeStep.missed
        ? 'anim-hit-shake'
        : activeStep?.kind === 'faint' && activeStep.targetSide === 'opponent'
          ? 'anim-faint-drop'
          : activeStep?.kind === 'switch' && activeStep.actorSide === 'opponent'
            ? (activeStep.isForcedDrag ? 'anim-forced-drag' : activeStep.isWildEntry ? 'anim-wild-entry' : 'anim-ball-sendout-mon')
            : activeStep?.kind === 'mechanic' && activeStep.actorSide === 'opponent'
              ? 'anim-mega-glow'
              : '';

  const isBallStep =
    activeStep?.kind === 'ball_throw' || activeStep?.kind === 'ball_shake' || activeStep?.kind === 'catch';
  const ballTargetSlot = activeStep?.targetSlot ?? 0;
  const ballPhase =
    activeStep?.ballPhase ||
    (activeStep?.kind === 'ball_throw'
      ? 'throw'
      : activeStep?.kind === 'ball_shake'
        ? 'shake'
        : activeStep?.kind === 'catch'
          ? activeStep.ballCaught
            ? 'caught'
            : 'breakout'
          : undefined);

  const getOppSlotAnim = (slotIdx: number): string => {
    if (isBallStep && ballTargetSlot === slotIdx) {
      if (ballPhase === 'absorb') return 'anim-ball-absorb';
      if (ballPhase === 'breakout') return 'anim-ball-breakout';
    }
    return slotIdx === 0 || (activeStep?.targetSlot ?? 0) === slotIdx ? p2Anim : '';
  };

  const shouldHideOppSlot = (slotIdx: number): boolean =>
    isBallStep &&
    ballTargetSlot === slotIdx &&
    (ballPhase === 'shake' || (activeStep?.kind === 'catch' && Boolean(activeStep.ballCaught)));

  const activeMechType =
    activeStep?.kind === 'mechanic' && activeStep.mechanicType && activeStep.mechanicType !== 'dynamax_end'
      ? activeStep.mechanicType
      : undefined;
  const activeTeraColor =
    activeStep?.mechanicTeraType ? (TYPE_COLORS[activeStep.mechanicTeraType] || '#38bdf8') : '#38bdf8';

  const getPersistentMechClass = (mon: ActiveMonView): string => {
    const cls: string[] = [];
    if (mon.isMega) cls.push('sprite-is-mega');
    if (mon.isDynamax) cls.push('sprite-is-dynamax');
    if (mon.terastallized) cls.push('sprite-is-tera');
    const semi = getEffectiveSemiState(mon);
    if (semi) cls.push(`sprite-semi-${semi}`);
    return cls.join(' ');
  };

  const getPersistentMechStyle = (mon: ActiveMonView): React.CSSProperties | undefined =>
    mon.terastallized ? ({ '--tera-color': TYPE_COLORS[mon.terastallized] || '#38bdf8' } as React.CSSProperties) : undefined;

  const getSlotMechAnim = (side: 'player' | 'opponent', slotIdx: number): string => {
    if (!activeMechType || activeStep?.actorSide !== side) return '';
    if ((activeStep?.targetSlot ?? 0) !== slotIdx) return '';
    return `anim-mech-${activeMechType}`;
  };

  const renderMechanicOverlay = (side: 'player' | 'opponent', slotIdx: number) => {
    if (!activeMechType || activeStep?.actorSide !== side) return null;
    if ((activeStep?.targetSlot ?? 0) !== slotIdx) return null;
    const emblem =
      activeMechType === 'mega'
        ? '🧬'
        : activeMechType === 'dynamax'
          ? '⚡'
          : activeMechType === 'tera'
            ? '💎'
            : 'Z';
    return (
      <div
        key={`mech_${activeStep!.id}`}
        className={`mech-fx mech-fx-${activeMechType}`}
        style={activeMechType === 'tera' ? ({ '--tera-color': activeTeraColor } as React.CSSProperties) : undefined}
      >
        <div className="mech-fx-ring" />
        <div className="mech-fx-emblem">{emblem}</div>
      </div>
    );
  };

  const renderPokeballOverlay = (slotIdx: number) => {
    if (!isBallStep || ballTargetSlot !== slotIdx || !ballPhase) return null;
    const bId = activeStep!.ballId || 'pokeball';
    return (
      <>
        <div
          key={`${activeStep!.id}_${ballPhase}`}
          className={`pokeball-fx ${bId} ${ballPhase}`}
        >
          <ItemIcon
            itemId={bId}
            nameCn={BAG_ITEM_CATALOG[bId]?.nameCn || '精灵球'}
            size={30}
          />
        </div>
        {ballPhase === 'caught' && (
          <div key={`stars_${activeStep!.id}`} className="pokeball-stars">
            <span className="pokeball-star s1">✦</span>
            <span className="pokeball-star s2">✦</span>
            <span className="pokeball-star s3">✦</span>
          </div>
        )}
      </>
    );
  };

  const isPendingOpeningEntry = (side: 'player' | 'opponent', slotIdx: number): boolean => {
    if (!isOpeningIntro || !isPlaying) return false;
    return playbackQueue
      .slice(playbackIdx + 1)
      .some(s => s.kind === 'switch' && s.actorSide === side && (s.actorSlot ?? 0) === slotIdx);
  };

  const renderSendoutOverlay = (side: 'player' | 'opponent', slotIdx: number, fallbackBallId?: string) => {
    if (
      activeStep?.kind !== 'switch' ||
      activeStep.actorSide !== side ||
      (activeStep.actorSlot ?? 0) !== slotIdx ||
      activeStep.isWildEntry ||
      activeStep.isForcedDrag
    ) {
      return null;
    }
    const bId = activeStep.ballId || fallbackBallId || 'pokeball';
    return (
      <div key={`sendout_${activeStep.id}`} className="pokeball-sendout-fx">
        <div className="pokeball-sendout-ball">
          <ItemIcon itemId={bId} nameCn={BAG_ITEM_CATALOG[bId]?.nameCn || '精灵球'} size={28} />
        </div>
        <div className="pokeball-sendout-burst" />
      </div>
    );
  };

  const isDoubles = battle.format === 'doubles' && (battle.playerActiveSlots?.length || 0) >= 2;
  const pSlots = isDoubles
    ? (isPlaying && displaySlots.player ? displaySlots.player : (battle.playerActiveSlots || [pMon]))
    : [pMon];
  const oSlots = isDoubles
    ? (isPlaying && displaySlots.opponent ? displaySlots.opponent : (battle.opponentActiveSlots || [oMon]))
    : [oMon];
  const isTagBattle = Boolean(battle.allyName);
  const isAllyAuto = Boolean(isTagBattle && battle.allyAutoControl !== false);
  const cmdMon = isDoubles ? (pSlots[doublesCursor] || pMon) : pMon;
  const isOnlyAllyRemainingInAuto = Boolean(
    isDoubles &&
    isAllyAuto &&
    !pSlots.some(m => m && !m.fainted && m.owner !== 'ally') &&
    pSlots.some(m => m && !m.fainted && m.owner === 'ally'),
  );
  const activeUids = new Set(pSlots.filter(m => m && !m.fainted).map(m => m.uid));

  const submitDoublesSlotAction = (slotAct: BattlePlayerSlotAction) => {
    sfx.play('click');
    const enrichedAct: BattlePlayerSlotAction = {
      ...slotAct,
      physicsPreset:
        slotAct.physicsPreset ?? (physicsPreset !== 'none' ? physicsPreset : undefined),
      physicsText: slotAct.physicsText ?? (physicsText.trim() || undefined),
    };
    setPhysicsPreset('none');
    setPhysicsText('');
    const nextList = [...doublesPending.filter(x => x.slot !== enrichedAct.slot), enrichedAct];
    // Find if the other slot still needs a manual player order (skip AI-controlled Tag Partner slots!)
    const otherSlot: 0 | 1 = enrichedAct.slot === 0 ? 1 : 0;
    const otherMon = pSlots[otherSlot];
    const otherControlledByPartnerAi = Boolean(isAllyAuto && otherMon?.owner === 'ally');
    const otherNeedsOrder =
      Boolean(otherMon && !otherMon.fainted) &&
      !otherControlledByPartnerAi &&
      !nextList.some(x => x.slot === otherSlot);
    if (otherNeedsOrder) {
      setDoublesPending(nextList);
      setDoublesCursor(otherSlot);
      setSelectedMechanic('none');
      setSubMenu('moves');
    } else {
      setDoublesPending([]);
      setDoublesCursor(0);
      void doAction({
        type: 'doubles_turn',
        slotActions: nextList,
      });
    }
  };

  const resolvedPhysicsMoveIdx = (() => {
    if (cmdMon.moves[physicsMoveIdx] && !cmdMon.moves[physicsMoveIdx].disabled) {
      return physicsMoveIdx;
    }
    const firstValid = cmdMon.moves.findIndex(m => !m.disabled);
    return firstValid >= 0 ? firstValid : 0;
  })();

  const handleSendFreeformAction = () => {
    if (busy || isPlaying) return;
    if (!physicsText.trim() && physicsPreset === 'none') {
      showToast('请先输入自由口糊战术，或点选上方一个动画战术预设！');
      return;
    }
    const targetMove = cmdMon.moves[resolvedPhysicsMoveIdx];
    if (!targetMove || targetMove.disabled) {
      showToast('当前宝可梦没有可配合施展的招式！');
      return;
    }
    if (isDoubles) {
      submitDoublesSlotAction({
        slot: doublesCursor,
        type: 'move',
        moveIndex: resolvedPhysicsMoveIdx,
        target: doublesTarget,
        mechanic: selectedMechanic,
        teraType: selectedMechanic === 'tera' ? teraType : undefined,
        physicsPreset: physicsPreset !== 'none' ? physicsPreset : undefined,
        physicsText: physicsText.trim() || undefined,
      });
    } else {
      void doAction({
        type: 'move',
        moveIndex: resolvedPhysicsMoveIdx,
        mechanic: selectedMechanic,
        teraType: selectedMechanic === 'tera' ? teraType : undefined,
        bond: selectedBond,
        physicsPreset: physicsPreset !== 'none' ? physicsPreset : undefined,
        physicsText: physicsText.trim() || undefined,
        enableEnemyPhysics,
      });
    }
  };

  const ballsInBag = Object.entries(battle.bagItems).filter(([k, v]) => v > 0 && BAG_ITEM_CATALOG[k]?.category === 'ball');
  const medsInBag = Object.entries(battle.bagItems).filter(([k, v]) => v > 0 && (BAG_ITEM_CATALOG[k]?.category === 'medicine' || BAG_ITEM_CATALOG[k]?.category === 'status'));

  return (
    <div className="battle-layout">
      {/* LEFT: Arena + Controls */}
      <div className="battle-main">
        {/* Top Banner: Turn / Field / Speed Preset */}
        <div className="card battle-top-banner" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <span className="tag-badge">第 {battle.turn} 回合</span>
            {isDoubles && (
              <span
                className="tag-badge"
                style={{
                  background: isTagBattle ? '#10b981' : 'var(--gold)',
                  color: isTagBattle ? '#fff' : '#111',
                  fontWeight: 900,
                }}
              >
                {isTagBattle
                  ? `🤝 组队双打：${battle.playerName} & ${battle.allyName}`
                  : '⚔️⚔️ 2v2 双打'}
              </span>
            )}
            {isTagBattle && !battle.ended && (
              <button
                type="button"
                className="btn"
                disabled={busy || isPlaying}
                style={{
                  padding: '2px 8px',
                  fontSize: 11,
                  fontWeight: 800,
                  borderColor: isAllyAuto ? '#10b981' : 'var(--gold)',
                  color: isAllyAuto ? '#10b981' : 'var(--gold)',
                }}
                title="切换搭档训练家的指挥方式：AI 自主防误伤协同出招，或由你亲自统筹两个位置"
                onClick={() =>
                  void doAction({
                    type: 'toggle_ally_control',
                    allyAutoControl: !isAllyAuto,
                  })
                }
              >
                {isAllyAuto ? `🤖 ${battle.allyName}自主协同（点此接管）` : `🎮 亲自统筹指挥（点此交还AI）`}
              </button>
            )}
            <span className="tag-badge">场地：{battle.field.nameCn}</span>
            {battle.opponentStyleLabel && (
              <span className="tag-badge" title={battle.opponentTactic || battle.opponentStyleLabel}>
                风格：{battle.opponentStyleLabel}
              </span>
            )}
            <span className="tag-badge">我方机制：{battle.playerMechanicsLimit - battle.playerMechanicsUsed}/{battle.playerMechanicsLimit}</span>
            <span className="tag-badge">敌方机制：{battle.opponentMechanicsLimit - battle.opponentMechanicsUsed}/{battle.opponentMechanicsLimit}</span>
            <span
              className="tag-badge"
              style={{
                borderColor: BATTLE_AI_DIFFICULTY_META[battle.aiDifficulty]?.color || 'var(--accent)',
                color: BATTLE_AI_DIFFICULTY_META[battle.aiDifficulty]?.color || 'var(--accent)',
                fontWeight: 800,
              }}
              title={BATTLE_AI_DIFFICULTY_META[battle.aiDifficulty]?.summary || battle.aiDifficultyLabel}
            >
              🧠 {BATTLE_AI_DIFFICULTY_META[battle.aiDifficulty]?.shortLabel || battle.aiDifficultyLabel}
            </span>
            <label
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5 }}
              title="切换全局对战难度模式（简单 / 一般 / 困难）"
            >
              <select
                className="select"
                style={{
                  width: 92,
                  padding: '2px 6px',
                  fontSize: 11.5,
                  fontWeight: 800,
                }}
                value={normalizeBattleDifficultyMode(battle.difficultyMode)}
                disabled={busy || battle.ended}
                onChange={async e => {
                  const nextMode = e.target.value as BattleDifficultyMode;
                  try {
                    const updated = await api.setBattleDifficultyMode(battle.battleId, nextMode);
                    setBattle(updated);
                    const mSpec = BATTLE_DIFFICULTY_MODE_META[nextMode];
                    showToast(`对战难度已切换为：${mSpec.icon} ${mSpec.label}`);
                  } catch (err: any) {
                    showToast(`切换难度失败：${err?.message || err}`);
                  }
                }}
              >
                {BATTLE_DIFFICULTY_MODE_ORDER.map(mId => (
                  <option key={mId} value={mId}>
                    {BATTLE_DIFFICULTY_MODE_META[mId].icon} {BATTLE_DIFFICULTY_MODE_META[mId].label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, flexWrap: 'wrap' }}>
            <Gauge size={13} color="var(--accent)" />
            <select
              className="select"
              style={{ width: 128, padding: '3px 6px', fontSize: 11.5 }}
              value={speed}
              onChange={e => setSpeed(e.target.value as SpeedPreset)}
              title="调节每拍战斗演出的节奏速度"
            >
              <option value="slow">慢速细品 (1.35s)</option>
              <option value="normal">标准掌机 (0.85s)</option>
              <option value="fast">较快演出 (0.4s)</option>
              <option value="instant">瞬间跳过动画</option>
            </select>
            <Heart size={13} color="var(--danger)" /> {battle.playerVitality}/{battle.playerMaxVitality}
          </div>
        </div>

        {battle.tagRejectionNote && (
          <div
            className="card"
            style={{
              padding: '7px 11px',
              fontSize: 11.5,
              borderColor: 'var(--gold)',
              background: 'rgba(245, 158, 11, 0.12)',
              fontWeight: 700,
            }}
          >
            {battle.tagRejectionNote}
          </div>
        )}

        {/* Aura Strip */}
        <div className="battle-aura-strip" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11.5 }}>
          <div className="card" style={{ padding: '7px 10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ color: 'var(--accent)' }}>
                我方气场 {battle.playerAura ? `[${battle.playerAura.rank}级] ${battle.playerAura.title}` : '（暂未觉醒）'}
                {isTagBattle && battle.allyAura ? ` ｜ 🤝 ${battle.allyName}「${battle.allyAura.title}」` : ''}
              </strong>
              {isTagBattle && battle.lastAllyIntent && (
                <span style={{ fontSize: 10.5, color: '#10b981', fontWeight: 700 }}>
                  🤝 搭档协同：{battle.lastAllyIntent}
                </span>
              )}
            </div>
            <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
              {battle.playerAura?.description || '可在剧情中交由 AI 觉醒生成，或在「存档与档案」中随时装备'}
            </div>
          </div>
          <div className="card" style={{ padding: '7px 10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ color: 'var(--danger)' }}>
                敌方气场 {battle.opponentAura ? `[${battle.opponentAura.rank}级] ${battle.opponentAura.title}` : '（无）'}
              </strong>
              {battle.lastOpponentIntent && (
                <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                  🎯 上轮战术：{battle.lastOpponentIntent}
                </span>
              )}
            </div>
            <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>{battle.opponentAura?.description || '无特殊气场'}</div>
          </div>
        </div>

        {/* Battle Visual Stage */}
        <div
          className="battle-arena"
          ref={arenaRef}
          data-field={battle.field.id}
          data-weather={
            /晴|终结/.test(battle.weather || '') && battle.weather !== '晴朗'
              ? 'sunny'
              : /雨|始源/.test(battle.weather || '')
                ? 'rain'
                : /沙暴/.test(battle.weather || '')
                  ? 'sand'
                  : /雪|冰雹/.test(battle.weather || '')
                    ? 'snow'
                    : undefined
          }
          data-terrain={
            /电气/.test(battle.terrain || '')
              ? 'electric'
              : /青草/.test(battle.terrain || '')
                ? 'grassy'
                : /薄雾/.test(battle.terrain || '')
                  ? 'misty'
                  : /精神/.test(battle.terrain || '')
                    ? 'psychic'
                    : undefined
          }
          style={battle.field.accentColor ? ({ '--field-accent': battle.field.accentColor } as React.CSSProperties) : undefined}
        >
          <div className="arena-field-fx" aria-hidden="true" />
          <div className="arena-terrain-fx" aria-hidden="true" />
          <div className="arena-weather-fx" aria-hidden="true" />
          <BattleMoveVfxCanvas
            activeStep={activeStep || null}
            arenaRef={arenaRef}
            isDoubles={isDoubles}
            durationMs={SPEED_MS[speed]}
          />
          <div
            className="arena-field-banner"
            onClick={() => setFieldRulesExpanded(v => !v)}
            title={battle.field.description}
          >
            <span>{battle.field.icon || '🏟️'} {battle.field.nameCn}</span>
            {battle.weather && battle.weather !== '晴朗' && (
              <span style={{ color: '#fde047' }}>🌦️ {battle.weather}</span>
            )}
            {battle.terrain && battle.terrain !== '常规' && (
              <span style={{ color: '#f9a8d4' }}>✨ {battle.terrain}</span>
            )}
            {battle.targetInWater && <span style={{ color: '#7dd3fc' }}>🌊 水域</span>}
            {battle.isDarkOrCave && <span style={{ color: '#d8b4fe' }}>🌙 洞窟/暗处</span>}
            {fieldRulesExpanded && (
              <span className="arena-field-banner-rules">
                · {battle.field.rules.join('；')}
              </span>
            )}
          </div>
          {activeMechType && (
            <div
              key={`flash_${activeStep!.id}`}
              className={`arena-mech-flash ${activeMechType}`}
              style={activeMechType === 'tera' ? ({ '--tera-color': activeTeraColor } as React.CSSProperties) : undefined}
            />
          )}
          {isDoubles ? (
            <>
              {/* 2v2 Doubles Opponent Row */}
              <div className="doubles-arena-row">
                {oSlots.map((slotMon, sIdx) => {
                  const targetNum = sIdx + 1;
                  const liveEntry = isPlaying ? displayHpByUid[slotMon.uid] : undefined;
                  const isSlotFainted = liveEntry ? Boolean(liveEntry.fainted || liveEntry.hp <= 0) : slotMon.fainted;
                  const isTargeted = doublesTarget === targetNum && !isSlotFainted;
                      const slotAnim =
                    activeStep?.kind === 'move_announce' && activeStep.actorUid === slotMon.uid
                      ? 'anim-lunge-left'
                      : activeStep?.kind === 'move_hit' && activeStep.targetUid === slotMon.uid && !activeStep.missed
                        ? 'anim-hit-shake'
                        : activeStep?.kind === 'faint' && activeStep.targetUid === slotMon.uid
                          ? 'anim-faint-drop'
                          : activeStep?.kind === 'switch' && activeStep.actorSide === 'opponent' && (activeStep.actorSlot ?? 0) === sIdx
                            ? (activeStep.isWildEntry ? 'anim-wild-entry' : 'anim-ball-sendout-mon')
                            : '';
                  return (
                    <div
                      key={`opp_slot_${slotMon.uid}_${sIdx}`}
                      className="doubles-slot-card is-opponent"
                      onClick={() => {
                        if (!isSlotFainted) {
                          sfx.play('click');
                          setDoublesTarget(targetNum);
                        }
                      }}
                      style={{
                        cursor: isSlotFainted ? 'default' : 'pointer',
                        border: isTargeted ? '2px solid var(--danger)' : '1px dashed var(--border-color)',
                        background: isTargeted ? 'rgba(239,68,68,0.12)' : 'rgba(0,0,0,0.08)',
                        opacity: isSlotFainted ? 0.45 : 1,
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 10, fontWeight: 800, color: isTargeted ? 'var(--danger)' : 'var(--text-muted)', marginBottom: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          敌方{targetNum}号 {isTargeted ? '🎯' : isSlotFainted ? '(倒)' : ''}
                        </div>
                        {renderMonHud(slotMon, '敌方', 'opponent', true)}
                      </div>
                      <div className="sprite-stage-slot doubles-sprite-slot">
                        {activeStep?.kind === 'move_hit' && activeStep.targetUid === slotMon.uid && (
                          <div
                            key={activeStep.id}
                            className={`floating-dmg ${activeStep.missed ? 'miss' : activeStep.isCrit ? 'crit' : ''}`}
                          >
                            {activeStep.missed ? 'MISS!' : activeStep.effectiveness === 0 ? '无效' : `-${activeStep.damageAmount ?? 0}`}
                          </div>
                        )}
                        {renderMechanicOverlay('opponent', sIdx)}
                        {renderSendoutOverlay('opponent', sIdx, slotMon.ballId)}
                        {renderPokeballOverlay(sIdx)}
                        {renderSemiOverlay(slotMon)}
                        {!shouldHideOppSlot(sIdx) && !isPendingOpeningEntry('opponent', sIdx) && (
                          <PokemonSprite
                            speciesId={slotMon.speciesId}
                            num={slotMon.speciesNum}
                            shiny={slotMon.shiny}
                            pixel={isPixel}
                            size={82}
                            className={`battle-sprite ${slotAnim || getOppSlotAnim(sIdx)} ${getSlotMechAnim('opponent', sIdx)} ${getPersistentMechClass(slotMon)}`}
                            style={getPersistentMechStyle(slotMon)}
                            alt={slotMon.nameCn}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 2v2 Doubles Player Row */}
              <div className="doubles-arena-row" style={{ marginTop: 6 }}>
                {pSlots.map((slotMon, sIdx) => {
                  const liveEntry = isPlaying ? displayHpByUid[slotMon.uid] : undefined;
                  const isSlotFainted = liveEntry ? Boolean(liveEntry.fainted || liveEntry.hp <= 0) : slotMon.fainted;
                  const isAllySlot = slotMon.owner === 'ally';
                  const isPartnerAiSlot = Boolean(isAllySlot && isAllyAuto && !isOnlyAllyRemainingInAuto);
                  const isCommanding = doublesCursor === sIdx && !isSlotFainted && !isPartnerAiSlot;
                  const pendingAct = doublesPending.find(x => x.slot === sIdx);
                  const slotAnim =
                    activeStep?.kind === 'move_announce' && activeStep.actorUid === slotMon.uid
                      ? 'anim-lunge-right'
                      : activeStep?.kind === 'move_hit' && activeStep.targetUid === slotMon.uid && !activeStep.missed
                        ? 'anim-hit-shake'
                        : activeStep?.kind === 'faint' && activeStep.targetUid === slotMon.uid
                          ? 'anim-faint-drop'
                          : activeStep?.kind === 'switch' && activeStep.actorSide === 'player' && (activeStep.actorSlot ?? 0) === sIdx
                            ? 'anim-ball-sendout-mon'
                            : '';
                  return (
                    <div
                      key={`ply_slot_${slotMon.uid}_${sIdx}`}
                      className="doubles-slot-card is-player"
                      onClick={() => {
                        if (!isSlotFainted && !battle.awaitingForceSwitch && !isPartnerAiSlot) {
                          sfx.play('click');
                          setDoublesCursor(sIdx as 0 | 1);
                        }
                      }}
                      style={{
                        cursor: isSlotFainted || isPartnerAiSlot ? 'default' : 'pointer',
                        border: isCommanding
                          ? '2px solid var(--accent)'
                          : isAllySlot
                            ? '1.5px solid #10b981'
                            : '1px solid var(--border-color)',
                        background: isCommanding
                          ? 'rgba(59,130,246,0.12)'
                          : isAllySlot
                            ? 'rgba(16,185,129,0.08)'
                            : 'rgba(0,0,0,0.06)',
                        opacity: isSlotFainted ? 0.45 : 1,
                      }}
                    >
                      <div className="sprite-stage-slot doubles-sprite-slot">
                        {activeStep?.kind === 'move_hit' && activeStep.targetUid === slotMon.uid && (
                          <div
                            key={activeStep.id}
                            className={`floating-dmg ${activeStep.missed ? 'miss' : activeStep.isCrit ? 'crit' : ''}`}
                          >
                            {activeStep.missed ? 'MISS!' : activeStep.effectiveness === 0 ? '无效' : `-${activeStep.damageAmount ?? 0}`}
                          </div>
                        )}
                        {renderMechanicOverlay('player', sIdx)}
                        {renderSendoutOverlay('player', sIdx, slotMon.ballId)}
                        {renderSemiOverlay(slotMon)}
                        {!isPendingOpeningEntry('player', sIdx) && (
                        <PokemonSprite
                          speciesId={slotMon.speciesId}
                          num={slotMon.speciesNum}
                          shiny={slotMon.shiny}
                          back
                          pixel={isPixel}
                          size={82}
                          className={`battle-sprite ${slotAnim} ${getSlotMechAnim('player', sIdx)} ${getPersistentMechClass(slotMon)}`}
                          style={getPersistentMechStyle(slotMon)}
                          alt={slotMon.nameCn}
                        />
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 10,
                            fontWeight: 800,
                            color: isAllySlot ? '#10b981' : isCommanding ? 'var(--accent)' : 'var(--text-muted)',
                            marginBottom: 3,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {isAllySlot
                            ? `🤝 搭档·${slotMon.ownerName || battle.allyName} ${isPartnerAiSlot ? '🤖协同' : isCommanding ? '⚡' : isSlotFainted ? '(倒)' : ''}`
                            : `我方${sIdx + 1}号 ${isCommanding ? '⚡' : pendingAct ? '✓' : isSlotFainted ? '(倒)' : ''}`}
                        </div>
                        {renderMonHud(slotMon, isAllySlot ? (slotMon.ownerName || '搭档') : '我方', 'player', true)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              {/* Opponent Row */}
              <div className="arena-row">
                {renderMonHud(oMon, `${battle.opponentName}`, 'opponent')}
                <div className="sprite-stage-slot">
                  {activeStep?.kind === 'move_hit' && activeStep.targetSide === 'opponent' && (
                    <div
                      key={activeStep.id}
                      className={`floating-dmg ${activeStep.missed ? 'miss' : activeStep.isCrit ? 'crit' : ''}`}
                    >
                      {activeStep.missed ? 'MISS!' : activeStep.effectiveness === 0 ? '无效' : `-${activeStep.damageAmount ?? 0}`}
                    </div>
                  )}
                  {renderMechanicOverlay('opponent', 0)}
                  {renderSendoutOverlay('opponent', 0, oMon.ballId)}
                  {renderPokeballOverlay(0)}
                  {renderSemiOverlay(oMon)}
                  {!shouldHideOppSlot(0) && !isPendingOpeningEntry('opponent', 0) && (
                    <PokemonSprite
                      speciesId={oMon.speciesId}
                      num={oMon.speciesNum}
                      shiny={oMon.shiny}
                      pixel={isPixel}
                      className={`battle-sprite ${getOppSlotAnim(0)} ${getSlotMechAnim('opponent', 0)} ${getPersistentMechClass(oMon)}`}
                      style={getPersistentMechStyle(oMon)}
                      alt={oMon.nameCn}
                    />
                  )}
                </div>
              </div>

              {/* Player Row */}
              <div className="arena-row bottom">
                <div className="sprite-stage-slot">
                  {activeStep?.kind === 'move_hit' && activeStep.targetSide === 'player' && (
                    <div
                      key={activeStep.id}
                      className={`floating-dmg ${activeStep.missed ? 'miss' : activeStep.isCrit ? 'crit' : ''}`}
                    >
                      {activeStep.missed ? 'MISS!' : activeStep.effectiveness === 0 ? '无效' : `-${activeStep.damageAmount ?? 0}`}
                    </div>
                  )}
                  {activeStep?.kind === 'item_use' && (
                    <div key={activeStep.id} className="floating-dmg heal">
                      {activeStep.healAmount && activeStep.healAmount > 0 ? `+${activeStep.healAmount} HP` : '状态治愈!'}
                    </div>
                  )}
                  {renderMechanicOverlay('player', 0)}
                  {renderSendoutOverlay('player', 0, pMon.ballId)}
                  {renderSemiOverlay(pMon)}
                  {!isPendingOpeningEntry('player', 0) && (
                  <PokemonSprite
                    speciesId={pMon.speciesId}
                    num={pMon.speciesNum}
                    shiny={pMon.shiny}
                    back
                    pixel={isPixel}
                    className={`battle-sprite ${p1Anim} ${getSlotMechAnim('player', 0)} ${getPersistentMechClass(pMon)}`}
                    style={getPersistentMechStyle(pMon)}
                    alt={pMon.nameCn}
                  />
                  )}
                </div>
                {renderMonHud(pMon, `${battle.playerName}`, 'player')}
              </div>
            </>
          )}

          {/* Live Step-by-Step Cinematic Dialog Banner */}
          <div
            className="stage-banner"
            style={
              activeStep?.kind === 'physics'
                ? { borderColor: 'var(--gold)', boxShadow: '0 0 0 1px var(--gold) inset' }
                : undefined
            }
          >
            <div>
              <div style={{ fontWeight: 900, fontSize: 14 }}>
                {activeStep
                  ? activeStep.bannerText
                  : battle.lastSpeedComparison
                    ? `上回合先手：${battle.lastSpeedComparison.first}（${battle.lastSpeedComparison.detail}）`
                    : `${battle.opponentName} 的 ${oMon.nameCn} 虎视眈眈！请选择 ${pMon.nameCn} 的行动。`}
              </div>
              {activeStep?.subText && (
                <div style={{ fontSize: 12, opacity: 0.82, marginTop: 2 }}>{activeStep.subText}</div>
              )}
            </div>
            {isPlaying && (
              <button className="btn" style={{ padding: '4px 10px', fontSize: 11.5, flexShrink: 0 }} onClick={skipPlayback}>
                <FastForward size={13} /> 跳过 ({playbackIdx + 1}/{playbackQueue.length})
              </button>
            )}
          </div>
        </div>

        {/* Ended Summary Card */}
        {battle.ended && !isPlaying && battle.summary ? (() => {
          const summary = battle.summary;
          const canPostCatch = Boolean(
            currentSave &&
              battle.canCatch &&
              (summary.winner === 'player' || summary.winner === 'caught'),
          );
          const uncaughtFoes = (summary.opponentRoster || [])
            .map((r, idx) => ({ ...r, idx }))
            .filter(r => !r.caught);
          const activeCatchFoe =
            uncaughtFoes.find(r => r.idx === postCatchTargetIdx) || uncaughtFoes[0] || null;
          const mentionsCatchWithoutBallClick =
            canPostCatch &&
            uncaughtFoes.length > 0 &&
            /球|收服|捕捉|抓住|抓起来/.test(postBattleActionText);

          return (
            <div
              ref={summaryCardRef}
              className="card"
              style={{ padding: 16, borderColor: 'var(--gold)', display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <div style={{ fontWeight: 900, fontSize: 16, color: 'var(--gold)' }}>
                🏆 对战结算完成！
              </div>
              <pre
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-main)',
                  fontSize: 13,
                  whiteSpace: 'pre-wrap',
                  lineHeight: 1.7,
                  maxHeight: 260,
                  overflowY: 'auto',
                  padding: '8px 10px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border-color)',
                }}
              >
                {summary.narrativeBrief}
              </pre>

              {/* Anime-Style Post-Defeat Poké Ball Capture Panel */}
              {canPostCatch && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid rgba(239, 68, 68, 0.45)',
                    background: 'rgba(239, 68, 68, 0.08)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <strong style={{ fontSize: 13, color: 'var(--danger)' }}>
                      🔴 动画规则 · 战后投球收服（趁野生宝可梦力竭倒下直接收服入队）
                    </strong>
                    {uncaughtFoes.length === 0 && (
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--success)' }}>
                        ✅ 本场野生宝可梦已成功收服！
                      </span>
                    )}
                  </div>

                  {uncaughtFoes.length > 0 && (
                    <>
                      {uncaughtFoes.length > 1 && (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', fontSize: 12 }}>
                          <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>🎯 选择收服目标：</span>
                          {uncaughtFoes.map(f => (
                            <button
                              key={f.idx}
                              type="button"
                              className={`btn ${(activeCatchFoe?.idx ?? 0) === f.idx ? 'btn-danger' : ''}`}
                              style={{ padding: '3px 9px', fontSize: 11.5 }}
                              onClick={() => setPostCatchTargetIdx(f.idx)}
                            >
                              {f.shiny ? '✨' : ''}{f.nameCn} (Lv.{f.level})
                            </button>
                          ))}
                        </div>
                      )}

                      {ballsInBag.length === 0 ? (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          背包中没有剩余精灵球可供投掷。
                        </div>
                      ) : (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {ballsInBag.map(([ballKey, count]) => (
                            <button
                              key={ballKey}
                              type="button"
                              className="btn"
                              disabled={postCatchBusy}
                              style={{ padding: '5px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                              onClick={async () => {
                                if (!currentSave || !activeCatchFoe) return;
                                setPostCatchBusy(true);
                                sfx.play('ball_throw');
                                try {
                                  const res = await api.postBattleCatch(currentSave.id, {
                                    ballId: ballKey,
                                    opponentIndex: activeCatchFoe.idx,
                                    battleId: battle.battleId,
                                  });
                                  setCurrentSave(res.save);
                                  setBattle({
                                    ...battle,
                                    bagItems: res.bagItems,
                                    summary: res.summary || battle.summary,
                                  });
                                  if (res.caught) {
                                    sfx.play('catch_success');
                                    showToast(res.message);
                                  } else {
                                    sfx.play('miss');
                                    showToast(res.message);
                                  }
                                } catch (err: any) {
                                  showToast(`战后收服失败：${err?.message || err}`);
                                } finally {
                                  setPostCatchBusy(false);
                                }
                              }}
                            >
                              <ItemIcon itemId={ballKey} nameCn={BAG_ITEM_CATALOG[ballKey]?.nameCn || ballKey} size={18} />
                              <span>投掷{BAG_ITEM_CATALOG[ballKey]?.nameCn || ballKey}</span>
                              <strong style={{ opacity: 0.8 }}>×{count}</strong>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Post-Battle Player Custom Action Input */}
              {currentSave && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 7,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <strong style={{ fontSize: 13 }}>
                      ✍️ 战后附加行动 / 台词输入（可选，随真实战报一并输出给 AI 演绎）
                    </strong>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {(battle.canCatch
                        ? [
                            '收回出战宝可梦并摸摸头夸奖它的表现',
                            '上前查看刚收服/倒下宝可梦的状况并温柔安抚',
                            '拿出伤药帮受伤的伙伴简单处理伤口',
                          ]
                        : [
                            '收回出战宝可梦，走上前与对手握手致意',
                            '摸摸头夸奖立功的伙伴，询问对手接下来的打算',
                            '拿出伤药照顾疲惫的伙伴，总结刚才的战术得失',
                          ]
                      ).map(chip => (
                        <button
                          key={chip}
                          type="button"
                          className="btn"
                          style={{ padding: '2px 7px', fontSize: 11 }}
                          onClick={() =>
                            setPostBattleActionText(prev => (prev.trim() ? `${prev.trim()}；${chip}` : chip))
                          }
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    className="textarea"
                    rows={2}
                    style={{ fontSize: 12.5, padding: '7px 10px' }}
                    value={postBattleActionText}
                    onChange={e => setPostBattleActionText(e.target.value)}
                    placeholder="自由输入你在战斗结束瞬间的行动或对话（留空则直接让 AI 按战报续写战后演出）……"
                  />
                  {mentionsCatchWithoutBallClick && (
                    <div style={{ fontSize: 11.5, color: 'var(--gold)', fontWeight: 700 }}>
                      💡 提示：点击上方【动画规则 · 战后投球收服】中的精灵球按钮，即可在引擎内真实扣球并将这只野生宝可梦直接编入队伍/盒子！
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  className="btn btn-gold"
                  style={{ fontWeight: 800 }}
                  onClick={async () => {
                    const cleanAct = postBattleActionText.trim();
                    if (currentSave && cleanAct) {
                      try {
                        const saved = await api.setPostBattleAction(currentSave.id, cleanAct);
                        setCurrentSave(saved.save);
                      } catch {
                        // continue cleanly
                      }
                    }
                    setBattle(null);
                    setTab('story');
                    if (currentSave) {
                      const promptToSend =
                        cleanAct ||
                        '（战斗已按真实战报结束，请严格依照逐回合战报实况、出场阵容、招式过程、机制发动、伤亡残血、升级与收服结果续写战后演出与在场角色反应，严禁篡改战果或编造未发生的招式与机制）';
                      void sendStoryTurn(promptToSend);
                    }
                  }}
                >
                  <Sparkles size={15} /> {postBattleActionText.trim() ? '带着战报与战后行动立即生成剧情' : '带着战报立即生成战后剧情'}
                </button>
                <button
                  className="btn"
                  onClick={async () => {
                    const cleanAct = postBattleActionText.trim();
                    if (currentSave && cleanAct) {
                      try {
                        const saved = await api.setPostBattleAction(currentSave.id, cleanAct);
                        setCurrentSave(saved.save);
                      } catch {
                        // ignore
                      }
                      setPendingStoryDraft(cleanAct);
                    }
                    setBattle(null);
                    setTab('story');
                  }}
                >
                  <ArrowLeft size={15} /> 仅返回剧情页（稍后手动发送）
                </button>
              </div>
            </div>
          );
        })() : (
          /* Action Command Deck */
          <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12, opacity: isPlaying ? 0.65 : 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div className="battle-menu-tabs" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  className={`btn ${subMenu === 'moves' ? 'btn-primary' : ''}`}
                  disabled={battle.awaitingForceSwitch || Boolean(battle.awaitingShiftSwitch) || isPlaying}
                  onClick={() => setSubMenu('moves')}
                >
                  <Swords size={14} /> 战斗招式
                </button>
                <button
                  className={`btn ${subMenu === 'switch' ? 'btn-primary' : ''}`}
                  disabled={
                    isPlaying ||
                    (!isDoubles &&
                      !battle.awaitingForceSwitch &&
                      !battle.awaitingShiftSwitch &&
                      Boolean(pMon.lockedMoveState || pMon.trapped))
                  }
                  title={
                    !isDoubles && (pMon.lockedMoveState || pMon.trapped)
                      ? '当前宝可梦处于跨回合招式锁定或被束缚状态，无法换人！'
                      : undefined
                  }
                  onClick={() => setSubMenu('switch')}
                >
                  <RefreshCw size={14} /> 宝可梦 ({battle.playerBench.filter(m => !m.fainted).length}/{battle.playerBench.length})
                </button>
                <button
                  className={`btn ${subMenu === 'bag' ? 'btn-primary' : ''}`}
                  disabled={
                    battle.awaitingForceSwitch ||
                    Boolean(battle.awaitingShiftSwitch) ||
                    isPlaying ||
                    (!isDoubles && Boolean(pMon.lockedMoveState))
                  }
                  title={!isDoubles && pMon.lockedMoveState ? '跨回合招式动作进行中，本回合必须先完成当前锁定动作！' : undefined}
                  onClick={() => {
                    setItemTargetSlot(pMon.slot);
                    setSubMenu('bag');
                  }}
                >
                  <Backpack size={14} /> 背包 / 精灵球
                </button>
                {battle.canRun && !battle.awaitingForceSwitch && !battle.awaitingShiftSwitch && (
                  <button className="btn" disabled={busy || isPlaying} onClick={() => doAction({ type: 'run' })}>
                    <LogOut size={14} /> 逃跑
                  </button>
                )}
              </div>

              {battle.awaitingForceSwitch && !isPlaying && (
                <span style={{ color: 'var(--danger)', fontWeight: 800, fontSize: 13 }}>
                  ⚠️ 当前宝可梦已倒下，请选择下一只上场的宝可梦！
                </span>
              )}
              {battle.awaitingShiftSwitch && !isPlaying && (
                <div
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--gold)',
                    background: 'rgba(245, 158, 11, 0.14)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                    fontSize: 12.5,
                  }}
                >
                  <span style={{ fontWeight: 800 }}>
                    🔄 {battle.opponentName} 即将派出【{battle.awaitingShiftSwitch.nextOpponentNameCn}】！是否先更换我方宝可梦？
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || isPlaying}
                    style={{ padding: '5px 12px', fontSize: 12 }}
                    onClick={() => {
                      doAction({ type: 'shift_keep' });
                      setSubMenu('moves');
                    }}
                  >
                    <Swords size={13} /> 不换人，继续迎战
                  </button>
                </div>
              )}
              {isPlaying && (
                <span style={{ color: 'var(--accent)', fontWeight: 800, fontSize: 12.5 }}>
                  ▶ 回合演出进行中 ({playbackIdx + 1}/{playbackQueue.length})...
                </span>
              )}
            </div>

            {subMenu === 'moves' && !battle.awaitingForceSwitch && !battle.awaitingShiftSwitch && (
              <>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '8px 10px', background: 'rgba(128,128,128,0.08)', borderRadius: 'var(--radius-sm)' }}>
                  <span style={{ fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Zap size={13} color="var(--gold)" /> 机制：
                  </span>
                  {(['none', 'mega', 'dynamax', 'zmove', 'tera'] as const).map(mech => {
                    const labels = { none: '常规', mega: 'Mega/全民Mega', dynamax: '极巨化', zmove: 'Z招式', tera: '太晶化' };
                    const reqItems = { none: '', mega: 'Mega手镯/钥石', dynamax: '极巨腕带', zmove: 'Z强力手环', tera: '太晶珠' };
                    const unlocked = getUnlockedMechanicsFromBag(battle.bagItems);
                    const hasDevice = mech === 'none' ? true : unlocked[mech];
                    const hasActiveForm = cmdMon.isMega || cmdMon.isDynamax || Boolean(cmdMon.terastallized);
                    const disabled =
                      isPlaying ||
                      (mech !== 'none' &&
                        (!hasDevice ||
                          !canUseMechanic ||
                          ((mech === 'mega' || mech === 'dynamax' || mech === 'tera') && hasActiveForm) ||
                          (mech === 'zmove' && (cmdMon.usedZMove || cmdMon.isDynamax))));
                    return (
                      <button
                        key={mech}
                        className={`btn ${selectedMechanic === mech ? 'btn-gold' : ''}`}
                        style={{ padding: '4px 9px', fontSize: 11.5, opacity: hasDevice ? 1 : 0.52 }}
                        disabled={disabled}
                        title={
                          hasDevice
                            ? hasActiveForm && (mech === 'mega' || mech === 'dynamax' || mech === 'tera')
                              ? `${cmdMon.nameCn} 已激活形态变身，同一宝可梦不可叠加多种形态机制`
                              : labels[mech]
                            : `未持有【${reqItems[mech]}】：按冒险规则，需在旅途中完成机制指引委托或击败野外异变宝可梦获得！`
                        }
                        onClick={() => setSelectedMechanic(mech)}
                      >
                        {!hasDevice ? '🔒 ' : ''}
                        {labels[mech]}
                      </button>
                    );
                  })}
                  {selectedMechanic === 'tera' && (
                    <select
                      className="select"
                      style={{ width: 96, padding: '4px 6px', fontSize: 11.5 }}
                      value={teraType}
                      onChange={e => setTeraType(e.target.value)}
                    >
                      {ALL_TYPES.map(t => (
                        <option key={t} value={t}>
                          太晶·{TYPE_CN[t]}
                        </option>
                      ))}
                    </select>
                  )}

                  <span style={{ fontSize: 12, fontWeight: 800, marginLeft: 8, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Sparkles size={13} color="#ec4899" /> 羁绊：
                  </span>
                  {BOND_OPTIONS.map(b => (
                    <button
                      key={b.id}
                      className={`btn ${selectedBond === b.id ? 'btn-danger' : ''}`}
                      style={{ padding: '4px 8px', fontSize: 11.5 }}
                      disabled={!canUseBond || isPlaying}
                      title={b.desc}
                      onClick={() => setSelectedBond(prev => (prev === b.id ? undefined : b.id))}
                    >
                      {b.label}
                    </button>
                  ))}
                  {pMon?.canBondEvolve && (
                    <button
                      type="button"
                      className={`btn ${selectedBond === 'bond_evolve' ? 'btn-gold' : ''}`}
                      style={{
                        padding: '4px 10px',
                        fontSize: 11.5,
                        fontWeight: 800,
                        borderColor: 'var(--gold)',
                      }}
                      disabled={isPlaying}
                      title="逆境羁绊共鸣！当前宝可梦已满足进化条件且处于危机（HP ≤ 50%），出招前当场触发临场羁绊进化！"
                      onClick={() => setSelectedBond(prev => (prev === 'bond_evolve' ? undefined : 'bond_evolve'))}
                    >
                      🌟 羁绊临场进化
                    </button>
                  )}
                </div>

                {/* Dual-Track Anime Physics / Player Freeform Maneuver ("口糊") Bar */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 7,
                    padding: '9px 10px',
                    background: 'rgba(139, 92, 246, 0.08)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--radius-sm)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                      <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--purple)' }}>🎬 动画战术 / 口糊：</span>
                      {PHYSICS_PRESET_OPTIONS.map(p => {
                        const usedCnt = battle.physicsRepeatCounts?.[p.id] || 0;
                        const decayHint = p.id !== 'clash' && usedCnt > 0 ? ` · 已用${usedCnt}次(看穿-${Math.min(60, usedCnt * 20)}%)` : '';
                        return (
                          <button
                            key={p.id}
                            type="button"
                            className={`btn ${physicsPreset === p.id ? 'btn-primary' : ''}`}
                            style={{ padding: '3px 8px', fontSize: 11 }}
                            disabled={busy || isPlaying}
                            title={`${p.desc}${decayHint}`}
                            onClick={() => setPhysicsPreset(prev => (prev === p.id ? 'none' : p.id))}
                          >
                            {p.label}
                            {p.id !== 'clash' && usedCnt > 0 ? ` (-${Math.min(60, usedCnt * 20)}%)` : ''}
                          </button>
                        );
                      })}
                    </div>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {battle.enemyTactics && battle.enemyTactics.length > 0 && (
                        <span className="tag-badge" style={{ fontSize: 10.5, color: 'var(--danger)' }} title={battle.enemyTactics.map(t => `${t.name}(${t.usedCount}/${t.maxUses})`).join(' / ')}>
                          ⚡ 对手招牌套路：{battle.enemyTactics.reduce((s, t) => s + Math.max(0, t.maxUses - t.usedCount), 0)}次待发
                        </span>
                      )}
                      <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-secondary)' }} title="开启后，对手将按战前生成的招牌套路顺势借地形发动压制">
                        <input
                          type="checkbox"
                          checked={enableEnemyPhysics}
                          onChange={e => setEnableEnemyPhysics(e.target.checked)}
                        />
                        敌方招牌套路
                      </label>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      className="input"
                      style={{ flex: '1 1 220px', fontSize: 12, padding: '6px 9px', minWidth: 160 }}
                      disabled={busy || isPlaying}
                      value={physicsText}
                      onChange={e => setPhysicsText(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          handleSendFreeformAction();
                        }
                      }}
                      placeholder={
                        (config.judgeAi?.mode || 'disabled') === 'disabled'
                          ? '输入自由口糊战术（按 Enter 或点右侧「发送口糊」立即配合招式出击）'
                          : '输入自由口糊战术（走小AI裁决：按 Enter 或点右侧「发送口糊」立即配合招式出击）'
                      }
                    />
                    <select
                      className="select"
                      style={{ width: 'auto', minWidth: 124, maxWidth: 175, padding: '5px 8px', fontSize: 11.5, fontWeight: 700, flexShrink: 0 }}
                      disabled={busy || isPlaying}
                      value={resolvedPhysicsMoveIdx}
                      onChange={e => setPhysicsMoveIdx(Number(e.target.value))}
                      title="选择本条动画口糊要配合施展的招式（也可填好口糊后直接点下方任意招式卡片出击）"
                    >
                      {cmdMon.moves.map((mv, idx) => (
                        <option key={mv.id + idx} value={idx} disabled={mv.disabled}>
                          配合：{mv.nameCn}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '5px 11px', fontSize: 12, fontWeight: 800, flexShrink: 0 }}
                      disabled={busy || isPlaying || (!physicsText.trim() && physicsPreset === 'none')}
                      title="立即将当前口糊/动画战术配合所选招式发送执行！"
                      onClick={handleSendFreeformAction}
                    >
                      <Send size={12} /> 发送口糊
                    </button>
                    {(physicsText.trim() || physicsPreset !== 'none') && (
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '5px 8px', fontSize: 11.5, flexShrink: 0 }}
                        disabled={busy || isPlaying}
                        onClick={() => {
                          setPhysicsText('');
                          setPhysicsPreset('none');
                        }}
                      >
                        清空
                      </button>
                    )}
                  </div>
                  {judgingPhysics && (
                    <div style={{ fontSize: 11.5, color: 'var(--gold)', fontWeight: 700 }}>
                      ⚖️ 轻量物理裁判正在按动画常识裁决你的口糊并掷 D100 骰子……
                    </div>
                  )}
                </div>

                {isDoubles && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '6px 10px', borderRadius: 'var(--radius-sm)', background: 'rgba(59,130,246,0.1)', border: '1px solid var(--accent)', fontSize: 12 }}>
                    <div>
                      <strong>
                        {cmdMon.owner === 'ally'
                          ? `🤝 正在指挥搭档【${cmdMon.ownerName || battle.allyName}】的：${cmdMon.nameCn}`
                          : `⚡ 正在指挥我方 ${doublesCursor + 1}号位：${cmdMon.nameCn}`}
                      </strong>
                      <span style={{ marginLeft: 8, color: 'var(--text-secondary)' }}>
                        → 攻击目标：<strong>对手 {doublesTarget}号位（{oSlots[doublesTarget - 1]?.nameCn || '对手'}）</strong>（点击上方敌方卡片切换目标）
                      </span>
                      {isAllyAuto && !isOnlyAllyRemainingInAuto && (
                        <span style={{ marginLeft: 8, color: '#10b981', fontWeight: 700 }}>
                          · 🤖 搭档【{battle.allyName}】将自动协同出招
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      {isOnlyAllyRemainingInAuto && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busy || isPlaying}
                          style={{ padding: '3px 10px', fontSize: 11.5 }}
                          onClick={() =>
                            void doAction({
                              type: 'doubles_turn',
                              slotActions: [],
                            })
                          }
                        >
                          🤝 让 {battle.allyName} 自动执行本回合
                        </button>
                      )}
                      {doublesPending.length > 0 && (
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '2px 8px', fontSize: 11 }}
                          onClick={() => {
                            setDoublesPending([]);
                            setDoublesCursor(0);
                          }}
                        >
                          重选 1号位
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {cmdMon.lockedMoveState && (
                  <div
                    style={{
                      padding: '9px 12px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1.5px solid var(--gold)',
                      background: 'rgba(245, 158, 11, 0.14)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                      fontSize: 12.5,
                    }}
                  >
                    <span style={{ fontWeight: 800 }}>
                      {cmdMon.lockedMoveState.kind === 'recharge'
                        ? `💤 【反作用力僵直】${cmdMon.nameCn} 上回合消耗过大，本回合无法行动，必须休息恢复！`
                        : `🔒 【跨回合招式锁定】${cmdMon.nameCn} 正在持续施展【${cmdMon.lockedMoveState.moveCn}】，本回合锁定继续出招且不可换下！`}
                    </span>
                    {cmdMon.lockedMoveState.kind === 'recharge' && (
                      <button
                        type="button"
                        className="btn btn-gold"
                        disabled={busy || isPlaying}
                        style={{ padding: '5px 12px', fontSize: 12 }}
                        onClick={() => {
                          if (isDoubles) {
                            submitDoublesSlotAction({ slot: doublesCursor, type: 'move', moveIndex: 0 });
                          } else {
                            doAction({ type: 'move', moveIndex: 0, enableEnemyPhysics });
                          }
                        }}
                      >
                        💤 执行僵直恢复回合
                      </button>
                    )}
                  </div>
                )}

                <div className="moves-grid">
                  {cmdMon.moves.map((mv, idx) => {
                    const isLockedChoice = Boolean(
                      cmdMon.lockedMoveState &&
                      cmdMon.lockedMoveState.kind !== 'recharge' &&
                      !mv.disabled,
                    );
                    const zPreview =
                      selectedMechanic === 'zmove' && !cmdMon.isDynamax && !isLockedChoice
                        ? resolveZMovePreview({
                            speciesId: cmdMon.speciesId,
                            moveId: mv.id,
                            moveNameCn: mv.nameCn,
                            moveType: mv.type,
                            category: mv.category,
                            basePower: mv.basePower,
                          })
                        : null;
                    const maxPreview =
                      (cmdMon.isDynamax || selectedMechanic === 'dynamax') && !zPreview && !isLockedChoice
                        ? resolveMaxMovePreview({
                            speciesId: cmdMon.speciesId,
                            moveType: mv.type,
                            category: mv.category,
                            basePower: mv.basePower,
                          })
                        : null;
                    const displayMoveName = zPreview
                      ? `✨ ${zPreview.nameCn}`
                      : maxPreview
                        ? `⚡ ${maxPreview.nameCn}`
                        : mv.nameCn;
                    const displayType = maxPreview?.isMaxGuard ? 'Normal' : mv.type;
                    const displayTypeCn = maxPreview?.isMaxGuard ? '一般' : mv.typeCn;
                    const displayPower = zPreview
                      ? zPreview.zPower || '—'
                      : maxPreview
                        ? maxPreview.maxPower || '—'
                        : mv.basePower || '—';
                    const displayAccText = zPreview || maxPreview ? '必中' : mv.accuracy === true ? '必中' : `${mv.accuracy}%`;
                    const effBadge =
                      maxPreview?.isMaxGuard || mv.effectiveness === undefined
                        ? null
                        : mv.effectiveness === 0
                          ? { text: '无效 ×0', bg: '#475569' }
                          : mv.effectiveness >= 4
                            ? { text: '四倍绝佳 ×4!', bg: '#dc2626' }
                            : mv.effectiveness >= 2
                              ? { text: '效果绝佳 ×2', bg: '#ea580c' }
                              : mv.effectiveness < 1
                                ? { text: `效果不佳 ×${mv.effectiveness}`, bg: '#64748b' }
                                : null;

                    return (
                      <button
                        key={mv.id + idx}
                        className={`move-btn ${isLockedChoice ? 'is-locked-move' : ''}`}
                        style={
                          zPreview
                            ? { borderColor: '#facc15', background: 'rgba(250, 204, 21, 0.12)' }
                            : maxPreview
                              ? { borderColor: '#f43f5e', background: 'rgba(244, 63, 94, 0.12)' }
                              : undefined
                        }
                        disabled={busy || isPlaying || mv.disabled}
                        onClick={() => {
                          if (isDoubles) {
                            submitDoublesSlotAction({
                              slot: doublesCursor,
                              type: 'move',
                              moveIndex: idx,
                              target: doublesTarget,
                              mechanic: selectedMechanic,
                              teraType: selectedMechanic === 'tera' ? teraType : undefined,
                            });
                          } else {
                            doAction({
                              type: 'move',
                              moveIndex: idx,
                              mechanic: selectedMechanic,
                              teraType: selectedMechanic === 'tera' ? teraType : undefined,
                              bond: selectedBond,
                              physicsPreset: physicsPreset !== 'none' ? physicsPreset : undefined,
                              physicsText: physicsText.trim() || undefined,
                              enableEnemyPhysics,
                            });
                          }
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontWeight: 900, fontSize: 14 }}>
                            {isLockedChoice ? '🔒 续发：' : ''}
                            {displayMoveName}
                          </span>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <span className="type-pill" style={{ background: TYPE_COLORS[displayType] || '#64748b' }}>
                              {displayTypeCn}
                            </span>
                            <span className="tag-badge" style={{ fontSize: 10.5 }}>
                              {mv.categoryCn}
                            </span>
                            {!mv.disabled && (physicsText.trim() || physicsPreset !== 'none') && (
                              <span
                                className="tag-badge"
                                style={{ fontSize: 10, background: 'rgba(139, 92, 246, 0.22)', color: 'var(--purple)', fontWeight: 800 }}
                              >
                                🎬 附带口糊
                              </span>
                            )}
                          </div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: 'var(--text-secondary)', gap: 4 }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {zPreview
                              ? zPreview.effectSummaryCn
                              : maxPreview
                                ? maxPreview.effectSummaryCn
                                : `威力 ${displayPower} · 命中 ${displayAccText}${mv.stab ? ' · 本系' : ''}`}
                          </span>
                          {effBadge && (
                            <span className="type-pill" style={{ background: effBadge.bg, fontSize: 10.5, flexShrink: 0 }}>
                              {effBadge.text}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {subMenu === 'switch' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 8 }}>
                {battle.playerBench.map((mon, idx) => {
                  const isCurrent = isDoubles ? activeUids.has(mon.uid) : mon.uid === pMon.uid;
                  const targetSlotForSwitch =
                    battle.awaitingForceSwitch && battle.awaitingForceSwitchSlots?.length
                      ? battle.awaitingForceSwitchSlots[0]
                      : doublesCursor;
                  const expectedOwner: 'player' | 'ally' =
                    isTagBattle && (targetSlotForSwitch === 1 || pSlots[targetSlotForSwitch]?.owner === 'ally')
                      ? 'ally'
                      : 'player';
                  const monOwner: 'player' | 'ally' = mon.owner === 'ally' ? 'ally' : 'player';
                  const isCrossTrainerLocked = Boolean(isTagBattle && monOwner !== expectedOwner);
                  return (
                    <button
                      key={mon.uid}
                      className="btn"
                      style={{
                        justifyContent: 'flex-start',
                        padding: 10,
                        textAlign: 'left',
                        borderColor: monOwner === 'ally' ? 'rgba(16,185,129,0.5)' : undefined,
                      }}
                      disabled={
                        busy ||
                        isPlaying ||
                        mon.fainted ||
                        isCurrent ||
                        isCrossTrainerLocked ||
                        (isDoubles &&
                          !battle.awaitingForceSwitch &&
                          Boolean(cmdMon.lockedMoveState || cmdMon.trapped))
                      }
                      onClick={() => {
                        if (battle.awaitingShiftSwitch) {
                          doAction({ type: 'shift_switch', switchIndex: idx });
                          setSubMenu('moves');
                        } else if (isDoubles && !battle.awaitingForceSwitch) {
                          submitDoublesSlotAction({
                            slot: doublesCursor,
                            type: 'switch',
                            switchIndex: idx,
                          });
                        } else {
                          doAction({ type: 'switch', switchIndex: idx });
                          setSubMenu('moves');
                        }
                      }}
                    >
                      <PokemonSprite speciesId={mon.speciesId} num={mon.speciesNum} shiny={mon.shiny} pixel={isPixel} size={42} />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                          <ItemIcon itemId={mon.ballId || 'pokeball'} size={14} />
                          <span>{mon.nameCn} {isCurrent ? '(场上)' : mon.fainted ? '(濒死)' : ''}</span>
                          {isTagBattle && (
                            <span
                              className="tag-badge"
                              style={{
                                fontSize: 10,
                                padding: '0 5px',
                                color: monOwner === 'ally' ? '#10b981' : 'var(--accent)',
                              }}
                            >
                              {monOwner === 'ally' ? `🤝 ${mon.ownerName || battle.allyName}` : '我方'}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                          Lv.{mon.level} · HP {mon.hp}/{mon.maxHp}
                          {isCrossTrainerLocked && !isCurrent && !mon.fainted ? ' · 归属另一训练家' : ''}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {subMenu === 'bag' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 12.5, marginBottom: 4 }}>
                    🔴 精灵球 {battle.canCatch ? '（可捕获当前目标 · 按各球最新时代规则结算）' : '（正式对战禁止投球）'}
                  </div>
                  {!battle.canCatch ? (
                    <div
                      className="card"
                      style={{
                        padding: '12px 10px',
                        fontSize: 12,
                        color: 'var(--text-secondary)',
                        textAlign: 'center',
                        borderStyle: 'dashed',
                      }}
                    >
                      🚫 当前为训练家正式对战，无法捕捉对手的宝可梦。
                    </div>
                  ) : (
                    <>
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 6, fontSize: 10.5 }}>
                        {(() => {
                          const targetMon = oSlots[(isDoubles ? doublesTarget : 1) - 1] || oMon;
                          const cr = targetMon?.catchRate ?? 45;
                          const basePct = Math.min(100, Math.pow(cr / 765, 0.75) * 100).toFixed(1);
                          const diffColor = cr <= 15 ? 'var(--danger)' : cr <= 60 ? 'var(--gold)' : 'var(--success)';
                          return (
                            <span className="tag-badge" style={{ borderColor: diffColor, color: diffColor, fontWeight: 800 }}>
                              🎯 捕获度 {cr}（满血红白球 {basePct}%）
                            </span>
                          );
                        })()}
                        <span className="tag-badge">
                          第 {battle.turn} 回合
                          {battle.turn === 1
                            ? ' · 先机球×5 / 洗翠重球奇袭加成'
                            : ` · 计时球×${Math.min(4, 1 + (battle.turn - 1) * 0.3).toFixed(1)}`}
                        </span>
                        {(oSlots[(isDoubles ? doublesTarget : 1) - 1]?.types || []).includes('Flying') && (
                          <span className="tag-badge" style={{ background: 'rgba(14,165,233,0.18)', color: '#38bdf8' }}>
                            🪶 飞行目标（飞羽×2.25 / 飞梭×3.25 / 飞翼球×4.75）
                          </span>
                        )}
                        {battle.targetInWater && (
                          <span className="tag-badge" style={{ background: 'rgba(56,189,248,0.2)', color: '#38bdf8' }}>
                            🌊 对方在水中（潜水球×3.5 / 诱饵球×4）
                          </span>
                        )}
                        {battle.isDarkOrCave && (
                          <span className="tag-badge" style={{ background: 'rgba(168,85,247,0.2)', color: '#c084fc' }}>
                            🌙 夜晚/洞窟（黑暗球×3）
                          </span>
                        )}
                      </div>
                      {isDoubles && (
                        <div
                          style={{
                            marginBottom: 6,
                            padding: '4px 8px',
                            borderRadius: 6,
                            fontSize: 11.5,
                            background: 'rgba(239, 68, 68, 0.12)',
                            border: '1px solid var(--danger)',
                          }}
                        >
                          🎯 投球目标：<strong>对手 {doublesTarget}号位（{oSlots[doublesTarget - 1]?.nameCn || '对手'}）</strong>（点击上方敌方卡片切换目标）
                        </div>
                      )}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
                        {ballsInBag.length === 0 && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>没有可用精灵球</div>}
                        {ballsInBag.map(([id, count]) => (
                          <button
                            key={id}
                            className="btn"
                            style={{ justifyContent: 'space-between' }}
                            disabled={busy || isPlaying}
                            onClick={() => {
                              doAction({ type: 'ball', itemId: id, target: isDoubles ? doublesTarget : undefined });
                              setSubMenu('moves');
                            }}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                              <ItemIcon itemId={id} nameCn={BAG_ITEM_CATALOG[id]?.nameCn || id} size={22} />
                              <span>
                                {BAG_ITEM_CATALOG[id]?.nameCn || id}
                                <small style={{ color: 'var(--text-muted)', marginLeft: 6 }}>
                                  {BAG_ITEM_CATALOG[id]?.desc}
                                </small>
                              </span>
                            </span>
                            <strong>×{count}</strong>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 12.5, marginBottom: 6 }}>💊 回复 / 解异常 / 复活道具</div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 6 }}>
                    {battle.playerBench.map(mon => {
                      const selected = itemTargetSlot === mon.slot;
                      return (
                        <button
                          key={mon.uid}
                          type="button"
                          className={`btn ${selected ? 'btn-primary' : ''}`}
                          style={{ padding: '3px 7px', fontSize: 11 }}
                          onClick={() => setItemTargetSlot(mon.slot)}
                        >
                          {mon.nameCn} {mon.fainted ? '(濒死)' : `${mon.hp}/${mon.maxHp}`}
                          {!mon.fainted && mon.status ? `·${mon.status.toUpperCase()}` : ''}
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
                    {medsInBag.length === 0 && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>没有可用回复药剂</div>}
                    {medsInBag.map(([id, count]) => (
                      <button
                        key={id}
                        className="btn"
                        style={{ justifyContent: 'space-between' }}
                        disabled={busy || isPlaying}
                        onClick={() => {
                          doAction({ type: 'item', itemId: id, targetSlot: itemTargetSlot });
                          setSubMenu('moves');
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                          <ItemIcon itemId={id} nameCn={BAG_ITEM_CATALOG[id]?.nameCn || id} size={22} />
                          <span>
                            {BAG_ITEM_CATALOG[id]?.nameCn || id}
                            <small style={{ color: 'var(--text-muted)', marginLeft: 6 }}>
                              {BAG_ITEM_CATALOG[id]?.desc}
                            </small>
                          </span>
                        </span>
                        <strong>×{count}</strong>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* RIGHT: Dual Panel — Detailed Damage Breakdown Report + Full Battle Log */}
      <aside className={`battle-log-panel${mobileLogOpen ? '' : ' mobile-collapsed'}`}>
        <div style={{ padding: '8px 10px', borderBottom: 'var(--border-width) solid var(--border-color)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <button
              className={`btn ${rightTab === 'report' ? 'btn-primary' : ''}`}
              style={{ padding: '6px 8px', fontSize: 12 }}
              onClick={() => {
                setRightTab('report');
                setMobileLogOpen(true);
              }}
            >
              <Calculator size={13} /> 伤害计算报表 ({battle.damageReports?.length || 0})
            </button>
            <button
              className={`btn ${rightTab === 'log' ? 'btn-primary' : ''}`}
              style={{ padding: '6px 8px', fontSize: 12 }}
              onClick={() => {
                setRightTab('log');
                setMobileLogOpen(true);
              }}
            >
              <ScrollText size={13} /> 完整战报 ({battle.logs.length})
            </button>
          </div>
          <button
            type="button"
            className="btn battle-log-mobile-toggle"
            style={{ padding: '6px 8px', fontSize: 11.5, flexShrink: 0, whiteSpace: 'nowrap' }}
            onClick={() => setMobileLogOpen(prev => !prev)}
          >
            {mobileLogOpen ? '收起战报 ▲' : '展开战报 ▼'}
          </button>
        </div>

        <div className="battle-log-list" ref={logListRef}>
          {rightTab === 'report' ? (
            <>
              {battle.lastSpeedComparison && (
                <div className="card" style={{ padding: '7px 10px', fontSize: 11.5, borderColor: 'var(--gold)' }}>
                  <strong style={{ color: 'var(--gold)' }}>⚡ 最新先手速度判定：</strong>
                  <div style={{ marginTop: 2 }}>{battle.lastSpeedComparison.detail}</div>
                </div>
              )}
              {(!battle.damageReports || battle.damageReports.length === 0) ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 12.5, padding: 14, textAlign: 'center' }}>
                  <Shield size={24} style={{ opacity: 0.4, marginBottom: 6 }} />
                  <div>出招后将在此生成每招的完整伤害计算报表：</div>
                  <div style={{ marginTop: 4 }}>攻防实战值 · 能力阶级 · STAB · 属性克制 · 气场/机制乘区 · 精确 HP 扣减</div>
                </div>
              ) : (
                battle.damageReports.map(renderDamageReportCard)
              )}
            </>
          ) : (
            battle.logs.map(l => (
              <div key={l.id} className={`log-line ${l.kind}`}>
                <span style={{ opacity: 0.6, marginRight: 6 }}>[T{l.turn}]</span>
                {l.text}
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};
