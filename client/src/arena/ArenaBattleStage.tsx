import React, { useEffect, useRef, useState } from 'react';
import {
  Swords,
  Shield,
  Sparkles,
  Zap,
  RefreshCw,
  Backpack,
  LogOut,
  Crown,
  Flame,
  Trees,
  Heart,
  Gauge,
  FastForward,
  Calculator,
  ScrollText,
  Shuffle,
  Sliders,
  RotateCcw,
} from 'lucide-react';
import {
  BAG_ITEM_CATALOG,
  BATTLE_AI_DIFFICULTY_META,
  BATTLE_DIFFICULTY_MODE_META,
  BATTLE_DIFFICULTY_MODE_ORDER,
  TYPE_CN,
  TYPE_COLORS,
  normalizeBattleDifficultyMode,
} from '@shared/constants';
import type {
  ActiveMonView,
  BattleDifficultyMode,
  BattlePlayerSlotAction,
  BattleSnapshot,
  BattleTurnStep,
  BondCommandType,
  DamageBreakdownReport,
  DynamicFieldId,
  PhysicsPresetId,
  PokemonInstance,
} from '@shared/types';
import { PokemonSprite } from '../components/PokemonSprite';
import { ItemIcon } from '../components/ItemIcon';
import { BattleMoveVfxCanvas } from '../components/BattleMoveVfxCanvas';
import { resolveMaxMovePreview, resolveZMovePreview } from '../../../shared/mechanics-catalog';
import { arenaApi, type ArenaMetaResponse } from './arena-api';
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
  { id: 'clash', label: '⚔️ 正面对波', desc: '招式对抗：与对手攻击正面碰撞，强方直接贯通无伤' },
  { id: 'dive_momentum', label: '🦅 借势俯冲', desc: '借场地高低差俯冲强攻（D100 成功伤×1.25）' },
  { id: 'cover_dodge', label: '🧱 地形掩体', desc: '利用场地掩体缓冲（D100 成功受击×0.65 / 大成功闪避）' },
  { id: 'weakpoint_strike', label: '🎯 瞄准弱点', desc: '精准打击要害部位（D100 成功伤×1.35 + 破防）' },
  { id: 'terrain_disrupt', label: '🌍 改造场地', desc: '用招式轰击改写战场地貌并增幅 ×1.15' },
];

type SpeedPreset = 'slow' | 'normal' | 'fast' | 'instant';
const SPEED_MS: Record<SpeedPreset, number> = {
  slow: 1300,
  normal: 800,
  fast: 380,
  instant: 0,
};

interface ArenaBattleStageProps {
  meta: ArenaMetaResponse;
  isPixel: boolean;
  playerTeam: PokemonInstance[];
  enemyTeam: PokemonInstance[];
  defaultCustomEnemy?: boolean;
  onBackToBuilder: () => void;
  showToast: (msg: string) => void;
}

export const ArenaBattleStage: React.FC<ArenaBattleStageProps> = ({
  meta,
  isPixel,
  playerTeam,
  enemyTeam,
  defaultCustomEnemy,
  onBackToBuilder,
  showToast,
}) => {
  // Battle setup options
  const [battleMode, setBattleMode] = useState<'preset' | 'official_trainer' | 'custom_enemy' | 'random_3' | 'random_6'>(
    defaultCustomEnemy ? 'custom_enemy' : 'official_trainer',
  );
  const [presetBoss, setPresetBoss] = useState<'cynthia' | 'misty' | 'dialga' | 'wild'>('cynthia');
  const [officialTrainerId, setOfficialTrainerId] = useState<string>(
    () => meta.officialTrainers?.find(t => t.id === 'champ_sinnoh_cynthia')?.id || meta.officialTrainers?.[0]?.id || '',
  );
  const [trainerRegionFilter, setTrainerRegionFilter] = useState<string>('全部');
  const [trainerKindFilter, setTrainerKindFilter] = useState<string>('all');
  const [trainerSearch, setTrainerSearch] = useState<string>('');
  const [battleFormat, setBattleFormat] = useState<'singles' | 'doubles'>('singles');
  const [sfxOn, setSfxOn] = useState<boolean>(() => sfx.isEnabled());
  const [doublesCursor, setDoublesCursor] = useState<0 | 1>(0);
  const [doublesTarget, setDoublesTarget] = useState<number>(1);
  const [doublesPending, setDoublesPending] = useState<BattlePlayerSlotAction[]>([]);
  const [selectedDifficultyMode, setSelectedDifficultyMode] = useState<BattleDifficultyMode>('normal');
  const [pureVanilla, setPureVanilla] = useState(false);
  const [fieldId, setFieldId] = useState<DynamicFieldId>('standard');
  const [playerAuraId, setPlayerAuraId] = useState<string>('');
  const [opponentAuraId, setOpponentAuraId] = useState<string>('');
  const [mechLimit, setMechLimit] = useState<number>(3);
  const [enableEnemyPhysics, setEnableEnemyPhysics] = useState<boolean>(false);
  const [lastStartPayload, setLastStartPayload] = useState<Record<string, unknown> | null>(null);

  // Live battle state
  const [battle, setBattle] = useState<BattleSnapshot | null>(null);
  const [subMenu, setSubMenu] = useState<'moves' | 'switch' | 'bag'>('moves');
  const [rightTab, setRightTab] = useState<'report' | 'log'>('report');
  const [mobileLogOpen, setMobileLogOpen] = useState(false);
  const [speed, setSpeed] = useState<SpeedPreset>('normal');
  const [selectedMechanic, setSelectedMechanic] = useState<'none' | 'mega' | 'zmove' | 'dynamax' | 'tera'>('none');
  const [teraType, setTeraType] = useState<string>('Steel');
  const [selectedBond, setSelectedBond] = useState<BondCommandType | undefined>(undefined);
  const [physicsPreset, setPhysicsPreset] = useState<PhysicsPresetId>('none');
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
  const timerRef = useRef<number | null>(null);
  const logListRef = useRef<HTMLDivElement>(null);
  const arenaRef = useRef<HTMLDivElement>(null);

  const isPlaying = playbackIdx >= 0 && playbackIdx < playbackQueue.length;
  const activeStep: BattleTurnStep | null = isPlaying ? playbackQueue[playbackIdx] : null;

  useEffect(() => {
    if (isPlaying && typeof window !== 'undefined' && window.innerWidth <= 1024) {
      arenaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [isPlaying]);

  useEffect(() => {
    if (defaultCustomEnemy) setBattleMode('custom_enemy');
  }, [defaultCustomEnemy]);

  useEffect(() => {
    if (logListRef.current) {
      logListRef.current.scrollTop = logListRef.current.scrollHeight;
    }
  }, [battle?.logs.length, battle?.damageReports?.length, rightTab]);

  useEffect(() => {
    if ((battle?.awaitingForceSwitch || battle?.awaitingShiftSwitch) && !isPlaying) setSubMenu('switch');
  }, [battle?.awaitingForceSwitch, battle?.awaitingShiftSwitch, isPlaying]);

  useEffect(() => {
    if (battle?.playerActive?.types?.[0]) {
      setTeraType(battle.playerActive.types[0]);
    }
  }, [battle?.playerActive?.uid]);

  useEffect(() => {
    if (!battle || battle.format !== 'doubles') {
      setDoublesCursor(0);
      setDoublesPending([]);
      return;
    }
    const pSlots = battle.playerActiveSlots || [];
    const firstAliveIdx = pSlots.findIndex(m => m && !m.fainted);
    setDoublesCursor(firstAliveIdx === 1 ? 1 : 0);
    setDoublesPending([]);
    const oSlots = battle.opponentActiveSlots || [];
    const firstAliveFoe = oSlots.findIndex(m => m && !m.fainted);
    setDoublesTarget(firstAliveFoe >= 0 ? firstAliveFoe + 1 : 1);
  }, [battle?.battleId, battle?.turn, battle?.awaitingForceSwitch]);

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
      } else if (step.kind === 'mechanic') sfx.play('mechanic');
      else if (step.kind === 'aura' || step.kind === 'bond' || step.kind === 'physics') sfx.play('aura');
      else if (step.kind === 'ball_throw') sfx.play('ball_throw');
      else if (step.kind === 'ball_shake') sfx.play('ball_shake');
      else if (step.kind === 'catch') sfx.play(step.ballCaught ? 'catch_success' : 'catch_fail');
      else if (step.kind === 'switch') sfx.play(step.isWildEntry ? 'move_physical' : 'ball_throw');
      else if (step.kind === 'item_use' || step.kind === 'item') sfx.play('heal');
      else if (step.kind === 'faint') sfx.play('faint');
      else if (step.kind === 'status') sfx.play((step.bannerText || '').includes('下降') ? 'stat_down' : 'stat_up');
      else if (step.kind === 'result') sfx.play(battle?.winner === 'player' || battle?.winner === 'caught' ? 'victory' : 'defeat');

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
        p1: step.playerHp !== undefined ? step.playerHp : prev.p1,
        p1Max: step.playerMaxHp !== undefined ? step.playerMaxHp : prev.p1Max,
        p2: step.opponentHp !== undefined ? step.opponentHp : prev.p2,
        p2Max: step.opponentMaxHp !== undefined ? step.opponentMaxHp : prev.p2Max,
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
      step?.kind === 'mechanic'
        ? Math.max(1250, Math.round(baseDelay * 1.55))
        : step?.kind === 'move_hit'
          ? Math.round(baseDelay * 1.15)
          : baseDelay;
    timerRef.current = window.setTimeout(() => {
      if (playbackIdx + 1 < playbackQueue.length) {
        setPlaybackIdx(idx => idx + 1);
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
  }, [playbackIdx, playbackQueue, speed, isPlaying]);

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

  const launchBattle = async (overridePayload?: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      sfx.play('battle_start');
      const payload: Record<string, unknown> = overridePayload || {
        mode: battleMode,
        format: battleFormat,
        presetBoss,
        officialTrainerId: battleMode === 'official_trainer' ? officialTrainerId : undefined,
        playerTeam,
        enemyTeam,
        difficultyMode: selectedDifficultyMode,
        fieldId,
        playerAuraId,
        opponentAuraId,
        playerMechanicsLimit: mechLimit,
        opponentMechanicsLimit: mechLimit,
        enableEnemyPhysics,
        pureVanilla,
      };
      setLastStartPayload(payload);
      const snap = await arenaApi.startBattle(payload);
      setBattle(snap);
      setSubMenu('moves');
      setSelectedMechanic('none');
      setSelectedBond(undefined);
      setPhysicsPreset('none');
      setDisplayHp({});
      setDisplayHpByUid({});
      setDisplayMon({});
      setDisplaySlots({});
      if (speed !== 'instant' && snap.turnEvents && snap.turnEvents.length > 0) {
        setIsOpeningIntro(true);
        setPlaybackQueue(snap.turnEvents);
        setPlaybackIdx(0);
      } else {
        setIsOpeningIntro(false);
        setPlaybackIdx(-1);
        setPlaybackQueue([]);
      }
    } catch (err: any) {
      showToast(`开战失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  const doAction = async (payload: any) => {
    if (!battle || busy || isPlaying) return;
    setBusy(true);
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
      const next = await arenaApi.battleAction(battle.battleId, payload);
      setBattle(next);
      setSelectedMechanic('none');
      setSelectedBond(undefined);
      setPhysicsPreset('none');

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
    } catch (err: any) {
      showToast(`指令执行失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  // ==================== PRE-BATTLE LOBBY ====================
  if (!battle) {
    return (
      <div className="page-scroll">
        <div style={{ maxWidth: 1180, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Player Team Ready Strip */}
          <div className="card" style={{ padding: 14, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div style={{ fontWeight: 900, fontSize: 15, color: 'var(--accent)' }}>
                🟦 当前我方出战阵容 ({playerTeam.length} 只)
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                {playerTeam.map((m, i) => (
                  <div
                    key={m.uid + i}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 8px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-color)',
                      background: 'rgba(128,128,128,0.08)',
                      fontSize: 12,
                    }}
                  >
                    <PokemonSprite speciesId={m.speciesId} num={m.speciesNum} alt={m.nameCn} shiny={m.shiny} size={28} pixel={isPixel} />
                    <strong>{m.nameCn}</strong>
                    <span style={{ opacity: 0.75 }}>Lv.{m.level}</span>
                  </div>
                ))}
              </div>
            </div>
            <button type="button" className="btn" onClick={onBackToBuilder}>
              <Sliders size={14} /> 去配队器修改阵容
            </button>
          </div>

          {/* Step 1: Select Battle Difficulty Mode (Easy / Normal / Hard) */}
          <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <strong style={{ fontSize: 14.5 }}>🎮 第 1 步：选择对战难度模式（简单 / 一般 / 困难）</strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                对手会自动按自身角色与生态匹配 12 类专属战术原型（霸主精英野怪 / 一般训练家 / 强攻杂兵 / 异常高级杂兵 / 馆主 / 干部 / 记习惯劲敌 / 天王 / 冠军），严格零读指令；战中也可随时切换简单 / 一般 / 困难！
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
              {BATTLE_DIFFICULTY_MODE_ORDER.map(modeId => {
                const spec = BATTLE_DIFFICULTY_MODE_META[modeId];
                const active = selectedDifficultyMode === modeId;
                return (
                  <button
                    key={modeId}
                    type="button"
                    className="card"
                    onClick={() => setSelectedDifficultyMode(modeId)}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      cursor: 'pointer',
                      color: 'var(--text-primary)',
                      borderWidth: active ? 2 : 1,
                      borderColor: active ? spec.color : undefined,
                      background: active ? `${spec.color}1c` : undefined,
                    }}
                  >
                    <div style={{ fontWeight: 900, fontSize: 13.5, color: spec.color }}>
                      {spec.icon} {spec.label}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.45 }}>
                      {spec.summary}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Select Opponent Source */}
          <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <strong style={{ fontSize: 14.5 }}>⚔️ 第 2 步：选择对战目标</strong>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn ${battleMode === 'official_trainer' ? 'btn-gold' : ''}`}
                  style={{ fontSize: 12, padding: '4px 10px' }}
                  onClick={() => { sfx.play('click'); setBattleMode('official_trainer'); }}
                >
                  🏛️ 全九世代官方角色 ({meta.officialTrainers?.length || 0}位)
                </button>
                <button
                  type="button"
                  className={`btn ${battleMode === 'preset' ? 'btn-primary' : ''}`}
                  style={{ fontSize: 12, padding: '4px 10px' }}
                  onClick={() => { sfx.play('click'); setBattleMode('preset'); }}
                >
                  ⭐ 经典 Boss / 神兽 / 野外
                </button>
                <button
                  type="button"
                  className={`btn ${battleMode === 'random_3' ? 'btn-primary' : ''}`}
                  style={{ fontSize: 12, padding: '4px 10px' }}
                  onClick={() => { sfx.play('click'); setBattleMode('random_3'); }}
                >
                  🎲 随机 3v3
                </button>
                <button
                  type="button"
                  className={`btn ${battleMode === 'random_6' ? 'btn-primary' : ''}`}
                  style={{ fontSize: 12, padding: '4px 10px' }}
                  onClick={() => { sfx.play('click'); setBattleMode('random_6'); }}
                >
                  🎲 随机 6v6
                </button>
                <button
                  type="button"
                  className={`btn ${battleMode === 'custom_enemy' ? 'btn-primary' : ''}`}
                  style={{ fontSize: 12, padding: '4px 10px' }}
                  onClick={() => { sfx.play('click'); setBattleMode('custom_enemy'); }}
                >
                  🎯 自定义敌方 ({enemyTeam.length}只)
                </button>
              </div>
            </div>

            {battleMode === 'official_trainer' && meta.officialTrainers && meta.officialTrainers.length > 0 && (() => {
              const regions = ['全部', ...Array.from(new Set(meta.officialTrainers.map(t => t.region)))];
              const q = trainerSearch.trim().toLowerCase();
              const filteredTrainers = meta.officialTrainers.filter(t => {
                if (trainerRegionFilter !== '全部' && t.region !== trainerRegionFilter) return false;
                if (trainerKindFilter === 'gym' && t.kind !== 'gym') return false;
                if (trainerKindFilter === 'e4' && t.kind !== 'e4') return false;
                if (trainerKindFilter === 'champion' && t.kind !== 'champion') return false;
                if (trainerKindFilter === 'frontier' && !t.id.startsWith('frontier_')) return false;
                if (q && !(t.name.toLowerCase().includes(q) || t.title.toLowerCase().includes(q) || t.cityCn.toLowerCase().includes(q) || t.aceNameCn.toLowerCase().includes(q) || t.specialtyTypeCn.includes(q))) {
                  return false;
                }
                return true;
              });
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                    {regions.map(reg => (
                      <button
                        key={reg}
                        type="button"
                        className={`btn ${trainerRegionFilter === reg ? 'btn-gold' : ''}`}
                        style={{ padding: '2px 8px', fontSize: 11.5 }}
                        onClick={() => setTrainerRegionFilter(reg)}
                      >
                        {reg}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    {[
                      ['all', '全部身份'],
                      ['gym', '🏛️ 道馆/巡礼'],
                      ['e4', '🔥 四天王'],
                      ['champion', '👑 冠军/传奇'],
                      ['frontier', '🗼 开拓首脑'],
                    ].map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        className={`btn ${trainerKindFilter === k ? 'btn-primary' : ''}`}
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => setTrainerKindFilter(k)}
                      >
                        {lbl}
                      </button>
                    ))}
                    <input
                      className="input"
                      style={{ flex: 1, minWidth: 180, padding: '4px 8px', fontSize: 12 }}
                      placeholder="搜索馆主/天王/冠军名、城镇、属性或王牌宝可梦..."
                      value={trainerSearch}
                      onChange={e => setTrainerSearch(e.target.value)}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(225px, 1fr))', gap: 8, maxHeight: 290, overflowY: 'auto', paddingRight: 4 }}>
                    {filteredTrainers.map(tr => {
                      const isSel = officialTrainerId === tr.id;
                      return (
                        <button
                          key={tr.id}
                          type="button"
                          className="card"
                          onClick={() => {
                            sfx.play('click');
                            setOfficialTrainerId(tr.id);
                          }}
                          style={{
                            textAlign: 'left',
                            padding: 9,
                            cursor: 'pointer',
                            color: 'var(--text-primary)',
                            borderWidth: isSel ? 2 : 1,
                            borderColor: isSel ? 'var(--gold)' : undefined,
                            background: isSel ? 'rgba(250,204,21,0.12)' : undefined,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <PokemonSprite speciesId={tr.aceSpeciesId} num={tr.aceSpeciesNum} size={42} pixel={isPixel} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontWeight: 900, fontSize: 13, display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                              <span>{tr.name}</span>
                              <span className="tag-badge" style={{ fontSize: 9.5 }}>{tr.region}</span>
                            </div>
                            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {tr.title}
                            </div>
                            <div style={{ fontSize: 10.5, color: 'var(--accent)', marginTop: 2 }}>
                              {tr.styleLabel} · 王牌 {tr.aceNameCn}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {battleMode !== 'official_trainer' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 10 }}>
              {[
                {
                  key: 'cynthia',
                  mode: 'preset' as const,
                  boss: 'cynthia' as const,
                  title: '👑 神奥冠军 · 竹兰',
                  desc: '烈咬陆鲨 / 美纳斯 / 路卡利欧 / 波克基斯 · 擅长防守太晶、联防与反强化（默认 Lv.6）',
                  color: 'var(--gold)',
                },
                {
                  key: 'misty',
                  mode: 'preset' as const,
                  boss: 'misty' as const,
                  title: '🌊 华蓝道馆 · 小霞',
                  desc: '宝石海星 / 暴鲤龙 / 美纳斯 · 积水洞窟高速水系压制与 Z 斩杀（默认 Lv.4）',
                  color: 'var(--accent)',
                },
                {
                  key: 'dialga',
                  mode: 'preset' as const,
                  boss: 'dialga' as const,
                  title: '⏳ 传说神兽 · 帝牙卢卡',
                  desc: '神兽 HP×2 + 两阶段锁血破盾 + 时光复活 · 可测试破盾与投球收服（默认 Lv.6）',
                  color: 'var(--danger)',
                },
                {
                  key: 'wild',
                  mode: 'preset' as const,
                  boss: 'wild' as const,
                  title: '🌿 野外闪光遭遇战',
                  desc: '幽深密林单挑野生宝可梦 · 35% 概率闪光带大力士特性 · 可扔精灵球（默认 Lv.1）',
                  color: 'var(--success)',
                },
                {
                  key: 'random_3',
                  mode: 'random_3' as const,
                  title: '🎲 随机 3v3 全图鉴对战',
                  desc: '系统从全图鉴动态抽取 3 只成品配队迎战，每局完全不重样（默认 Lv.5）',
                  color: 'var(--purple)',
                },
                {
                  key: 'random_6',
                  mode: 'random_6' as const,
                  title: '🎲 随机 6v6 完整满编战',
                  desc: '全图鉴随机 6 只满编大战，最适合测试高难 AI 的联防换人与节奏博弈（默认 Lv.5）',
                  color: 'var(--purple)',
                },
                {
                  key: 'custom_enemy',
                  mode: 'custom_enemy' as const,
                  title: `🎯 自定义敌方阵容 (${enemyTeam.length}只)`,
                  desc: `直面你在配队器里亲手组建的敌方阵容：${enemyTeam.map(e => e.nameCn).join('、')}`,
                  color: '#ec4899',
                },
              ].map(card => {
                const isSelected =
                  battleMode === card.mode && (card.mode !== 'preset' || presetBoss === card.boss);
                return (
                  <button
                    key={card.key}
                    type="button"
                    className="card"
                    onClick={() => {
                      setBattleMode(card.mode);
                      if (card.boss) setPresetBoss(card.boss);
                    }}
                    style={{
                      textAlign: 'left',
                      padding: 12,
                      cursor: 'pointer',
                      color: 'var(--text-primary)',
                      borderWidth: isSelected ? 2 : 1,
                      borderColor: isSelected ? card.color : undefined,
                      background: isSelected ? 'rgba(56,189,248,0.1)' : undefined,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ fontWeight: 900, fontSize: 14, color: card.color }}>{card.title}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{card.desc}</div>
                  </button>
                );
              })}
            </div>
            )}
          </div>

          {/* Step 3: Rules & Mod Options + Start CTA */}
          <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <strong style={{ fontSize: 14.5 }}>⚙️ 第 3 步：规则与环境微调（支持单打/2v2双打 · 纯原版/魔改）</strong>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ display: 'inline-flex', gap: 4 }}>
                  <button
                    type="button"
                    className={`btn ${battleFormat === 'singles' ? 'btn-primary' : ''}`}
                    style={{ padding: '3px 9px', fontSize: 12 }}
                    onClick={() => { sfx.play('click'); setBattleFormat('singles'); }}
                  >
                    ⚔️ 单打 1v1
                  </button>
                  <button
                    type="button"
                    className={`btn ${battleFormat === 'doubles' ? 'btn-gold' : ''}`}
                    style={{ padding: '3px 9px', fontSize: 12 }}
                    onClick={() => { sfx.play('click'); setBattleFormat('doubles'); }}
                  >
                    ⚔️⚔️ 双打 2v2
                  </button>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 800, cursor: 'pointer', color: 'var(--gold)' }}>
                  <input type="checkbox" checked={pureVanilla} onChange={e => setPureVanilla(e.target.checked)} />
                  纯原版竞技模式（关闭气场、单机制上限 1 次）
                </label>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>对战场地</label>
                <select className="select" value={fieldId} onChange={e => setFieldId(e.target.value as DynamicFieldId)}>
                  {meta.fields.map(f => (
                    <option key={f.id} value={f.id}>{f.icon ? `${f.icon} ` : ''}{f.nameCn}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>我方气场 (14.5)</label>
                <select className="select" disabled={pureVanilla} value={playerAuraId} onChange={e => setPlayerAuraId(e.target.value)}>
                  <option value="">无气场</option>
                  {meta.auras.map(a => (
                    <option key={a.id} value={a.id}>[{a.rank}级] {a.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>敌方气场 (留空按Boss默认)</label>
                <select className="select" disabled={pureVanilla} value={opponentAuraId} onChange={e => setOpponentAuraId(e.target.value)}>
                  <option value="">默认 / 无气场</option>
                  {meta.auras.map(a => (
                    <option key={a.id} value={a.id}>[{a.rank}级] {a.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>双方机制次数上限</label>
                <select className="select" value={mechLimit} onChange={e => setMechLimit(Number(e.target.value))}>
                  <option value={0}>0 次（禁用 Mega/Z/极巨/太晶）</option>
                  <option value={1}>1 次（单机制标准）</option>
                  <option value={2}>2 次（双机制共存）</option>
                  <option value={3}>3 次（爽战）</option>
                  <option value={4}>4 次（四机制拉满）</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingTop: 6, borderTop: '1px dashed var(--border-color)' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  disabled={pureVanilla}
                  checked={enableEnemyPhysics}
                  onChange={e => setEnableEnemyPhysics(e.target.checked)}
                />
                开启「敌方同步地形交互」（高难对手可顺势借场地增伤）
              </label>

              <button
                type="button"
                className="btn btn-danger"
                style={{ padding: '10px 26px', fontSize: 15, fontWeight: 900 }}
                disabled={busy}
                onClick={() => launchBattle()}
              >
                <Swords size={17} /> {busy ? '正在准备战场...' : '立即开始对战！'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== LIVE BATTLE STAGE ====================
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

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          <span className="mult-chip">基伤估算 {rep.rawFormulaEstimate}</span>
          {rep.multipliers.map((m, idx) => (
            <span key={idx} className="mult-chip" title={m.detail}>
              {m.label} <strong>{m.factor}</strong>
              {m.detail ? <small style={{ opacity: 0.75 }}>({m.detail})</small> : null}
            </span>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4, borderTop: '1px dashed var(--border-color)' }}>
          <span style={{ fontWeight: 900, color: rep.finalDamage > 0 ? 'var(--danger)' : 'var(--text-muted)', fontSize: 13 }}>
            最终伤害：{rep.hit ? `-${rep.finalDamage} HP` : '0 HP (闪避/无效)'}
            {rep.isCrit ? ' 💥要害' : ''}
          </span>
          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            HP {rep.hpBefore} → {rep.hpAfter}/{rep.maxHp}
          </span>
        </div>
      </div>
    );
  };

  const pMon = isPlaying && displayMon.p1 ? displayMon.p1 : battle.playerActive;
  const oMon = isPlaying && displayMon.p2 ? displayMon.p2 : battle.opponentActive;
  const canUseMech = !battle.ended && battle.playerMechanicsUsed < battle.playerMechanicsLimit;

  const pSpriteAnim =
    activeStep?.kind === 'move_announce' && activeStep.actorSide === 'player'
      ? 'anim-attack-right'
      : activeStep?.kind === 'move_hit' && activeStep.targetSide === 'player' && !activeStep.missed
        ? 'anim-hit-shake'
        : activeStep?.kind === 'faint' && activeStep.targetSide === 'player'
          ? 'anim-faint-drop'
          : activeStep?.kind === 'switch' && activeStep.actorSide === 'player'
            ? 'anim-switch-in'
            : activeStep?.kind === 'item_use'
              ? 'anim-heal-pulse'
              : (activeStep?.kind === 'mechanic' || activeStep?.kind === 'bond') && activeStep.actorSide === 'player'
                ? 'anim-mega-glow'
                : '';

  const oSpriteAnim =
    activeStep?.kind === 'move_announce' && activeStep.actorSide === 'opponent'
      ? 'anim-attack-left'
      : activeStep?.kind === 'move_hit' && activeStep.targetSide === 'opponent' && !activeStep.missed
        ? 'anim-hit-shake'
        : activeStep?.kind === 'faint' && activeStep.targetSide === 'opponent'
          ? 'anim-faint-drop'
          : activeStep?.kind === 'switch' && activeStep.actorSide === 'opponent'
            ? (activeStep.isWildEntry ? 'anim-wild-entry' : 'anim-ball-sendout-mon')
            : activeStep?.kind === 'mechanic' && activeStep.actorSide === 'opponent'
              ? 'anim-mega-glow'
              : '';

  const activeMechType =
    activeStep?.kind === 'mechanic' && activeStep.mechanicType && activeStep.mechanicType !== 'dynamax_end'
      ? activeStep.mechanicType
      : undefined;
  const activeTeraColor =
    activeStep?.mechanicTeraType ? (TYPE_COLORS[activeStep.mechanicTeraType] || '#38bdf8') : '#38bdf8';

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
        key={`amech_${activeStep!.id}`}
        className={`mech-fx mech-fx-${activeMechType}`}
        style={activeMechType === 'tera' ? ({ '--tera-color': activeTeraColor } as React.CSSProperties) : undefined}
      >
        <div className="mech-fx-ring" />
        <div className="mech-fx-emblem">{emblem}</div>
      </div>
    );
  };

  const hideOppForBall =
    activeStep?.kind === 'ball_shake' || (activeStep?.kind === 'catch' && activeStep.ballCaught);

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
      <div key={`asendout_${activeStep.id}`} className="pokeball-sendout-fx">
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
  const cmdMon = isDoubles ? (pSlots[doublesCursor] || pMon) : pMon;
  const activeUids = new Set(pSlots.filter(m => m && !m.fainted).map(m => m.uid));

  const submitDoublesSlotAction = (slotAct: BattlePlayerSlotAction) => {
    sfx.play('click');
    const nextList = [...doublesPending.filter(x => x.slot !== slotAct.slot), slotAct];
    const otherSlot: 0 | 1 = slotAct.slot === 0 ? 1 : 0;
    const otherMon = pSlots[otherSlot];
    const otherNeedsOrder = Boolean(otherMon && !otherMon.fainted) && !nextList.some(x => x.slot === otherSlot);
    if (otherNeedsOrder) {
      setDoublesPending(nextList);
      setDoublesCursor(otherSlot);
      setSelectedMechanic('none');
      setSubMenu('moves');
    } else {
      setDoublesPending([]);
      setDoublesCursor(0);
      void doAction({ type: 'doubles_turn', slotActions: nextList });
    }
  };

  const ballsInBag = Object.entries(battle.bagItems).filter(([k, v]) => v > 0 && BAG_ITEM_CATALOG[k]?.category === 'ball');
  const medsInBag = Object.entries(battle.bagItems).filter(
    ([k, v]) => v > 0 && (BAG_ITEM_CATALOG[k]?.category === 'medicine' || BAG_ITEM_CATALOG[k]?.category === 'status'),
  );

  return (
    <div className="battle-layout">
      {/* LEFT: Arena + Controls */}
      <div className="battle-main">
        {/* Top Banner */}
        <div className="card" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <span className="tag-badge">第 {battle.turn} 回合</span>
            {isDoubles && (
              <span className="tag-badge" style={{ background: 'var(--gold)', color: '#111', fontWeight: 900 }}>
                ⚔️⚔️ 2v2 双打
              </span>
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
              title="实时切换对战难度模式（简单 / 一般 / 困难）"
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
                    const updated = await arenaApi.setBattleDifficultyMode(battle.battleId, nextMode);
                    setBattle(updated);
                    const mSpec = BATTLE_DIFFICULTY_MODE_META[nextMode];
                    showToast(`对战难度已切换为：${mSpec.icon} ${mSpec.label}`);
                  } catch (err: any) {
                    showToast(`切换失败：${err?.message || err}`);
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
              style={{ width: 126, padding: '3px 6px', fontSize: 11.5 }}
              value={speed}
              onChange={e => setSpeed(e.target.value as SpeedPreset)}
            >
              <option value="slow">慢速细品 (1.3s)</option>
              <option value="normal">标准掌机 (0.8s)</option>
              <option value="fast">较快演出 (0.38s)</option>
              <option value="instant">瞬间跳过动画</option>
            </select>
            <Heart size={13} color="var(--danger)" /> {battle.playerVitality}/{battle.playerMaxVitality}
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 8px', fontSize: 11.5 }}
              title="切换掌机战斗音效"
              onClick={() => {
                const next = !sfxOn;
                setSfxOn(next);
                sfx.setEnabled(next);
                if (next) sfx.play('confirm');
              }}
            >
              {sfxOn ? '🔔 音效开' : '🔕 静音'}
            </button>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 9px', fontSize: 11.5 }}
              onClick={() => {
                arenaApi.closeBattle(battle.battleId).catch(() => {});
                setBattle(null);
              }}
            >
              退出回大厅
            </button>
          </div>
        </div>

        {/* Aura & Last AI Intent Strip */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11.5 }}>
          <div className="card" style={{ padding: '7px 10px' }}>
            <strong style={{ color: 'var(--accent)' }}>
              我方气场 {battle.playerAura ? `[${battle.playerAura.rank}级] ${battle.playerAura.title}` : '（无）'}
            </strong>
            <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
              {battle.playerAura?.description || '纯原版 / 未装备气场'}
            </div>
          </div>
          <div className="card" style={{ padding: '7px 10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ color: 'var(--danger)' }}>
                敌方气场 {battle.opponentAura ? `[${battle.opponentAura.rank}级] ${battle.opponentAura.title}` : '（无）'}
              </strong>
              {battle.lastOpponentIntent && (
                <span style={{ fontSize: 10.5, color: 'var(--gold)', fontWeight: 700 }}>
                  🎯 上轮战术：{battle.lastOpponentIntent}
                </span>
              )}
            </div>
            <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
              {battle.opponentAura?.description || `${battle.opponentTitle} · ${battle.opponentTactic}`}
            </div>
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
              key={`aflash_${activeStep!.id}`}
              className={`arena-mech-flash ${activeMechType}`}
              style={activeMechType === 'tera' ? ({ '--tera-color': activeTeraColor } as React.CSSProperties) : undefined}
            />
          )}
          {isDoubles ? (
            <>
              <div className="doubles-arena-row">
                {oSlots.map((slotMon, sIdx) => {
                  const targetNum = sIdx + 1;
                  const isTargeted = doublesTarget === targetNum && !slotMon.fainted;
                  return (
                    <div
                      key={`arena_opp_${slotMon.uid}_${sIdx}`}
                      className="doubles-slot-card is-opponent"
                      onClick={() => {
                        if (!slotMon.fainted) {
                          sfx.play('click');
                          setDoublesTarget(targetNum);
                        }
                      }}
                      style={{
                        cursor: slotMon.fainted ? 'default' : 'pointer',
                        border: isTargeted ? '2px solid var(--danger)' : '1px dashed var(--border-color)',
                        background: isTargeted ? 'rgba(239,68,68,0.12)' : 'rgba(0,0,0,0.08)',
                        opacity: slotMon.fainted ? 0.45 : 1,
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 10, fontWeight: 800, color: isTargeted ? 'var(--danger)' : 'var(--text-muted)', marginBottom: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          敌方{targetNum}号 {isTargeted ? '🎯' : slotMon.fainted ? '(倒)' : ''}
                        </div>
                        {renderMonHud(slotMon, '敌方', 'opponent', true)}
                      </div>
                      <div className="sprite-stage-slot doubles-sprite-slot">
                        {renderMechanicOverlay('opponent', sIdx)}
                        {renderSendoutOverlay('opponent', sIdx, slotMon.ballId)}
                        {renderSemiOverlay(slotMon)}
                        {!isPendingOpeningEntry('opponent', sIdx) && (
                        <PokemonSprite
                          speciesId={slotMon.speciesId}
                          num={slotMon.speciesNum}
                          alt={slotMon.nameCn}
                          shiny={slotMon.shiny}
                          size={82}
                          pixel={isPixel}
                          className={`battle-sprite ${getSlotMechAnim('opponent', sIdx)} ${getPersistentMechClass(slotMon)}`}
                          style={getPersistentMechStyle(slotMon)}
                        />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="doubles-arena-row" style={{ marginTop: 6 }}>
                {pSlots.map((slotMon, sIdx) => {
                  const isCommanding = doublesCursor === sIdx && !slotMon.fainted;
                  const pendingAct = doublesPending.find(x => x.slot === sIdx);
                  return (
                    <div
                      key={`arena_ply_${slotMon.uid}_${sIdx}`}
                      className="doubles-slot-card is-player"
                      onClick={() => {
                        if (!slotMon.fainted && !battle.awaitingForceSwitch) {
                          sfx.play('click');
                          setDoublesCursor(sIdx as 0 | 1);
                        }
                      }}
                      style={{
                        cursor: slotMon.fainted ? 'default' : 'pointer',
                        border: isCommanding ? '2px solid var(--accent)' : '1px solid var(--border-color)',
                        background: isCommanding ? 'rgba(59,130,246,0.12)' : 'rgba(0,0,0,0.06)',
                        opacity: slotMon.fainted ? 0.45 : 1,
                      }}
                    >
                      <div className="sprite-stage-slot doubles-sprite-slot">
                        {renderMechanicOverlay('player', sIdx)}
                        {renderSendoutOverlay('player', sIdx, slotMon.ballId)}
                        {renderSemiOverlay(slotMon)}
                        {!isPendingOpeningEntry('player', sIdx) && (
                        <PokemonSprite
                          speciesId={slotMon.speciesId}
                          num={slotMon.speciesNum}
                          alt={slotMon.nameCn}
                          shiny={slotMon.shiny}
                          back
                          size={82}
                          pixel={isPixel}
                          className={`battle-sprite ${getSlotMechAnim('player', sIdx)} ${getPersistentMechClass(slotMon)}`}
                          style={getPersistentMechStyle(slotMon)}
                        />
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 10, fontWeight: 800, color: isCommanding ? 'var(--accent)' : 'var(--text-muted)', marginBottom: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          我方{sIdx + 1}号 {isCommanding ? '⚡' : pendingAct ? '✓' : slotMon.fainted ? '(倒)' : ''}
                        </div>
                        {renderMonHud(slotMon, '我方', 'player', true)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className="arena-row">
                {renderMonHud(oMon, `${battle.opponentName}`, 'opponent')}
                <div className="sprite-stage-slot">
                  {activeStep?.kind === 'move_hit' && activeStep.targetSide === 'opponent' && (
                    <div className={`floating-dmg ${activeStep.missed ? 'miss' : activeStep.effectiveness && activeStep.effectiveness >= 2 ? 'se' : ''}`}>
                      {activeStep.missed ? 'MISS!' : activeStep.effectiveness === 0 ? '无效!' : `-${activeStep.damageAmount} HP`}
                    </div>
                  )}
                  {(activeStep?.kind === 'ball_throw' || activeStep?.kind === 'ball_shake' || (activeStep?.kind === 'catch' && activeStep.ballCaught)) && (
                    <div className={`pokeball-fx ${activeStep.kind === 'ball_throw' ? 'throw' : activeStep.kind === 'ball_shake' ? 'shake' : 'caught'}`}>
                      <ItemIcon itemId={activeStep.ballId || 'pokeball'} nameCn={BAG_ITEM_CATALOG[activeStep.ballId || 'pokeball']?.nameCn || '精灵球'} size={30} />
                    </div>
                  )}
                  {renderMechanicOverlay('opponent', 0)}
                  {renderSendoutOverlay('opponent', 0, oMon.ballId)}
                  {renderSemiOverlay(oMon)}
                  {!hideOppForBall && !isPendingOpeningEntry('opponent', 0) && (
                    <div className={`${oSpriteAnim} ${getSlotMechAnim('opponent', 0)} ${getPersistentMechClass(oMon)}`} style={getPersistentMechStyle(oMon)}>
                      <PokemonSprite speciesId={oMon.speciesId} num={oMon.speciesNum} alt={oMon.nameCn} shiny={oMon.shiny} size={114} pixel={isPixel} />
                    </div>
                  )}
                </div>
              </div>

              <div className="arena-row bottom">
                <div className="sprite-stage-slot">
                  {activeStep?.kind === 'move_hit' && activeStep.targetSide === 'player' && (
                    <div className={`floating-dmg ${activeStep.missed ? 'miss' : activeStep.effectiveness && activeStep.effectiveness >= 2 ? 'se' : ''}`}>
                      {activeStep.missed ? 'MISS!' : activeStep.effectiveness === 0 ? '无效!' : `-${activeStep.damageAmount} HP`}
                    </div>
                  )}
                  {activeStep?.kind === 'item_use' && (
                    <div className="floating-dmg heal">
                      {activeStep.healAmount && activeStep.healAmount > 0 ? `+${activeStep.healAmount} HP` : '状态恢复!'}
                    </div>
                  )}
                  {renderMechanicOverlay('player', 0)}
                  {renderSendoutOverlay('player', 0, pMon.ballId)}
                  {renderSemiOverlay(pMon)}
                  {!isPendingOpeningEntry('player', 0) && (
                    <div className={`${pSpriteAnim} ${getSlotMechAnim('player', 0)} ${getPersistentMechClass(pMon)}`} style={getPersistentMechStyle(pMon)}>
                      <PokemonSprite speciesId={pMon.speciesId} num={pMon.speciesNum} alt={pMon.nameCn} shiny={pMon.shiny} back size={118} pixel={isPixel} />
                    </div>
                  )}
                </div>
                {renderMonHud(pMon, `${battle.playerName}`, 'player')}
              </div>
            </>
          )}

          <div className="stage-banner">
            <div style={{ flex: 1 }}>
              <div className="stage-banner-title">
                {activeStep
                  ? activeStep.bannerText
                  : battle.ended
                    ? `战斗结束！结果：${battle.winner === 'player' ? '我方胜利 🎉' : battle.winner === 'caught' ? '成功收服 🎊' : battle.winner === 'escaped' ? '成功逃跑' : '惜败'}`
                    : battle.awaitingForceSwitch
                      ? `${pMon.nameCn} 已倒下！请选择下一只接战宝可梦。`
                      : `${battle.opponentName} 的 ${oMon.nameCn} 虎视眈眈！请选择 ${pMon.nameCn} 的行动。`}
              </div>
              {(activeStep?.subText || (!activeStep && battle.lastSpeedComparison)) && (
                <div className="stage-banner-sub">
                  {activeStep?.subText || `上回合行动权：${battle.lastSpeedComparison?.first} 先手（${battle.lastSpeedComparison?.detail}）`}
                </div>
              )}
            </div>
            {isPlaying && (
              <button type="button" className="btn" style={{ padding: '4px 10px', fontSize: 11.5 }} onClick={skipPlayback}>
                <FastForward size={13} /> 跳过本轮 ({playbackIdx + 1}/{playbackQueue.length})
              </button>
            )}
          </div>
        </div>

        {/* Bottom Command Console */}
        {battle.ended && !isPlaying ? (
          <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontWeight: 900, fontSize: 16 }}>
              {battle.winner === 'player' ? '🏆 对战胜利！' : battle.winner === 'caught' ? '🎊 收服成功！' : '💥 战斗结束'}
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
              {battle.summary?.narrativeBrief}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {lastStartPayload && (
                <button type="button" className="btn btn-primary" onClick={() => launchBattle(lastStartPayload)}>
                  <RotateCcw size={14} /> 同阵容再来一局
                </button>
              )}
              <button
                type="button"
                className="btn btn-gold"
                onClick={() => {
                  arenaApi.closeBattle(battle.battleId).catch(() => {});
                  setBattle(null);
                }}
              >
                <Shuffle size={14} /> 换对手 / 换AI档位
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  arenaApi.closeBattle(battle.battleId).catch(() => {});
                  setBattle(null);
                  onBackToBuilder();
                }}
              >
                <Sliders size={14} /> 回配队器调配阵容
              </button>
            </div>
          </div>
        ) : (
          <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10, opacity: isPlaying ? 0.65 : 1 }}>
            {/* Tabs */}
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`btn ${subMenu === 'moves' ? 'btn-primary' : ''}`}
                  disabled={battle.awaitingForceSwitch || Boolean(battle.awaitingShiftSwitch) || isPlaying}
                  onClick={() => setSubMenu('moves')}
                >
                  <Swords size={14} /> 招式攻击
                </button>
                <button
                  type="button"
                  className={`btn ${subMenu === 'switch' ? 'btn-primary' : ''}`}
                  disabled={isPlaying}
                  onClick={() => setSubMenu('switch')}
                >
                  <RefreshCw size={14} /> 切换宝可梦 ({battle.playerBench.filter(b => !b.fainted).length})
                </button>
                <button
                  type="button"
                  className={`btn ${subMenu === 'bag' ? 'btn-primary' : ''}`}
                  disabled={battle.awaitingForceSwitch || Boolean(battle.awaitingShiftSwitch) || isPlaying}
                  onClick={() => setSubMenu('bag')}
                >
                  <Backpack size={14} /> 测试背包
                </button>
                {battle.canRun && !battle.awaitingForceSwitch && !battle.awaitingShiftSwitch && (
                  <button type="button" className="btn" disabled={busy || isPlaying} onClick={() => doAction({ type: 'run' })}>
                    <LogOut size={14} /> 逃跑
                  </button>
                )}
              </div>

              {subMenu === 'moves' && !battle.awaitingForceSwitch && (
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                  {(['mega', 'zmove', 'dynamax', 'tera'] as const).map(mech => {
                    const labels = { mega: 'Mega', zmove: 'Z招式', dynamax: '极巨化', tera: '太晶化' };
                    const active = selectedMechanic === mech;
                    const hasActiveForm = cmdMon.isMega || cmdMon.isDynamax || Boolean(cmdMon.terastallized);
                    const mechDisabled =
                      !canUseMech ||
                      isPlaying ||
                      ((mech === 'mega' || mech === 'dynamax' || mech === 'tera') && hasActiveForm) ||
                      (mech === 'zmove' && (cmdMon.usedZMove || cmdMon.isDynamax));
                    return (
                      <button
                        key={mech}
                        type="button"
                        className={`btn ${active ? 'btn-gold' : ''}`}
                        style={{ padding: '4px 9px', fontSize: 11.5 }}
                        disabled={mechDisabled}
                        onClick={() => setSelectedMechanic(active ? 'none' : mech)}
                      >
                        <Sparkles size={12} /> {labels[mech]}
                      </button>
                    );
                  })}
                  {selectedMechanic === 'tera' && (
                    <select
                      className="select"
                      style={{ width: 92, padding: '3px 6px', fontSize: 11.5 }}
                      value={teraType}
                      onChange={e => setTeraType(e.target.value)}
                    >
                      {ALL_TYPES.map(t => (
                        <option key={t} value={t}>{TYPE_CN[t]}</option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>

            {battle.awaitingShiftSwitch && !isPlaying && (
              <div
                style={{
                  padding: '8px 11px',
                  borderRadius: 8,
                  border: '1px solid var(--gold)',
                  background: 'rgba(245, 158, 11, 0.14)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                  fontSize: 12,
                }}
              >
                <span style={{ fontWeight: 800 }}>
                  🔄 {battle.opponentName} 即将派出【{battle.awaitingShiftSwitch.nextOpponentNameCn}】！是否先更换我方宝可梦？
                </span>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || isPlaying}
                  style={{ padding: '4px 11px', fontSize: 12 }}
                  onClick={() => {
                    doAction({ type: 'shift_keep' });
                    setSubMenu('moves');
                  }}
                >
                  <Swords size={13} /> 不换人，继续迎战
                </button>
              </div>
            )}

            {/* Moves Submenu */}
            {subMenu === 'moves' && !battle.awaitingForceSwitch && !battle.awaitingShiftSwitch && (
              <>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center', fontSize: 11.5 }}>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>
                    <Zap size={12} /> 羁绊指令：
                  </span>
                  {BOND_OPTIONS.map(b => (
                    <button
                      key={b.id}
                      type="button"
                      title={b.desc}
                      className={`btn ${selectedBond === b.id ? 'btn-danger' : ''}`}
                      style={{ padding: '3px 8px', fontSize: 11 }}
                      disabled={isPlaying}
                      onClick={() => setSelectedBond(selectedBond === b.id ? undefined : b.id)}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>

                {/* Preset Local Physics Maneuvers (0 LLM required) */}
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center', fontSize: 11.5 }}>
                  <span style={{ color: 'var(--purple)', fontWeight: 700 }}>🎬 地形物理战术(本地D100)：</span>
                  {PHYSICS_PRESET_OPTIONS.map(p => (
                    <button
                      key={p.id}
                      type="button"
                      title={p.desc}
                      className={`btn ${physicsPreset === p.id ? 'btn-primary' : ''}`}
                      style={{ padding: '3px 8px', fontSize: 11 }}
                      disabled={isPlaying}
                      onClick={() => setPhysicsPreset(physicsPreset === p.id ? 'none' : p.id)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {isDoubles && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '6px 10px', borderRadius: 'var(--radius-sm)', background: 'rgba(59,130,246,0.1)', border: '1px solid var(--accent)', fontSize: 12 }}>
                    <div>
                      <strong>⚡ 正在指挥我方 {doublesCursor + 1}号位：{cmdMon.nameCn}</strong>
                      <span style={{ marginLeft: 8, color: 'var(--text-secondary)' }}>
                        → 攻击目标：<strong>对手 {doublesTarget}号位（{oSlots[doublesTarget - 1]?.nameCn || '对手'}）</strong>
                      </span>
                    </div>
                    {doublesPending.length > 0 && (
                      <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => { setDoublesPending([]); setDoublesCursor(0); }}>
                        重选 1号位
                      </button>
                    )}
                  </div>
                )}

                {cmdMon.lockedMoveState && (
                  <div
                    style={{
                      padding: '8px 11px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1.5px solid var(--gold)',
                      background: 'rgba(245, 158, 11, 0.14)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                      fontSize: 12,
                    }}
                  >
                    <span style={{ fontWeight: 800 }}>
                      {cmdMon.lockedMoveState.kind === 'recharge'
                        ? `💤 【反作用力僵直】${cmdMon.nameCn} 本回合必须休息恢复！`
                        : `🔒 【跨回合招式锁定】${cmdMon.nameCn} 本回合锁定继续施展【${cmdMon.lockedMoveState.moveCn}】！`}
                    </span>
                    {cmdMon.lockedMoveState.kind === 'recharge' && (
                      <button
                        type="button"
                        className="btn btn-gold"
                        disabled={busy || isPlaying}
                        style={{ padding: '4px 11px', fontSize: 11.5 }}
                        onClick={() => {
                          if (isDoubles) submitDoublesSlotAction({ slot: doublesCursor, type: 'move', moveIndex: 0 });
                          else doAction({ type: 'move', moveIndex: 0 });
                        }}
                      >
                        💤 执行僵直恢复回合
                      </button>
                    )}
                  </div>
                )}

                <div className="move-grid">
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
                    const eff = mv.effectiveness ?? 1;
                    const effColor = eff >= 2 ? '#22c55e' : eff === 0 ? '#ef4444' : eff < 1 ? '#f59e0b' : 'var(--text-secondary)';
                    return (
                      <button
                        key={mv.id + idx}
                        type="button"
                        className={`move-btn ${isLockedChoice ? 'is-locked-move' : ''}`}
                        disabled={busy || isPlaying || mv.disabled}
                        style={{
                          borderColor: zPreview
                            ? '#facc15'
                            : maxPreview
                              ? '#f43f5e'
                              : TYPE_COLORS[mv.type] || 'var(--border-color)',
                          background: zPreview
                            ? 'rgba(250, 204, 21, 0.12)'
                            : maxPreview
                              ? 'rgba(244, 63, 94, 0.12)'
                              : undefined,
                        }}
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
                              physicsPreset,
                            });
                          }
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                          <strong style={{ fontSize: 14 }}>
                            {isLockedChoice ? '🔒 续发：' : ''}
                            {displayMoveName}
                          </strong>
                          <span className="type-pill" style={{ background: TYPE_COLORS[displayType] || '#64748b' }}>
                            {displayTypeCn}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontSize: 11.5, color: 'var(--text-secondary)', gap: 4 }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {zPreview
                              ? zPreview.effectSummaryCn
                              : maxPreview
                                ? maxPreview.effectSummaryCn
                                : `${mv.categoryCn} · 威力 ${mv.basePower || '-'} · 命中 ${mv.accuracy === true ? '必中' : `${mv.accuracy}%`}`}
                          </span>
                          <span style={{ color: effColor, fontWeight: 800, flexShrink: 0 }}>
                            {maxPreview?.isMaxGuard || mv.category === 'Status' ? '变化' : `${mv.effectiveness}×`}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* Switch Submenu */}
            {subMenu === 'switch' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: 8 }}>
                {battle.playerBench.map(mon => {
                  const isCurrent = isDoubles ? activeUids.has(mon.uid) : mon.uid === pMon.uid;
                  return (
                    <button
                      key={mon.uid}
                      type="button"
                      className="btn"
                      disabled={busy || isPlaying || mon.fainted || isCurrent}
                      style={{ justifyContent: 'flex-start', padding: '8px 10px' }}
                      onClick={() => {
                        if (battle.awaitingShiftSwitch) {
                          doAction({ type: 'shift_switch', switchIndex: mon.slot });
                          setSubMenu('moves');
                        } else if (isDoubles && !battle.awaitingForceSwitch) {
                          submitDoublesSlotAction({ slot: doublesCursor, type: 'switch', switchIndex: mon.slot });
                        } else {
                          doAction({ type: 'switch', switchIndex: mon.slot });
                        }
                      }}
                    >
                      <PokemonSprite speciesId={mon.speciesId} num={mon.speciesNum} alt={mon.nameCn} size={36} pixel={isPixel} />
                      <div style={{ textAlign: 'left', flex: 1 }}>
                        <div style={{ fontWeight: 800, fontSize: 12.5 }}>
                          {mon.nameCn} Lv.{mon.level}
                        </div>
                        <div style={{ fontSize: 11, color: mon.fainted ? 'var(--danger)' : 'var(--text-secondary)' }}>
                          {mon.fainted ? '濒死' : isCurrent ? '出战中' : `HP ${mon.hp}/${mon.maxHp}`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Bag Submenu */}
            {subMenu === 'bag' && !battle.awaitingForceSwitch && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {!battle.canCatch ? (
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: '6px 8px', borderRadius: 6, border: '1px dashed var(--border-color)' }}>
                    🚫 训练家正式对战中无法捕捉对手的宝可梦。
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 5, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>🔴 投掷精灵球（各球最新时代规则）：</span>
                      {battle.targetInWater && <span className="tag-badge" style={{ fontSize: 10.5, color: '#38bdf8' }}>🌊 对方在水中</span>}
                      {battle.isDarkOrCave && <span className="tag-badge" style={{ fontSize: 10.5, color: '#c084fc' }}>🌙 夜晚/洞窟</span>}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {ballsInBag.map(([k, count]) => (
                        <button
                          key={k}
                          type="button"
                          className="btn btn-gold"
                          title={BAG_ITEM_CATALOG[k]?.desc || k}
                          disabled={busy || isPlaying}
                          style={{ padding: '5px 9px', fontSize: 12 }}
                          onClick={() => doAction({ type: 'ball', itemId: k })}
                        >
                          <ItemIcon itemId={k} size={18} />
                          <span>{BAG_ITEM_CATALOG[k].nameCn} ×{count}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>🧪 测试恢复道具：</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {medsInBag.map(([k, count]) => (
                      <button
                        key={k}
                        type="button"
                        className="btn"
                        disabled={busy || isPlaying}
                        style={{ padding: '5px 9px', fontSize: 12 }}
                        onClick={() => doAction({ type: 'item', itemId: k })}
                      >
                        <ItemIcon itemId={k} size={18} />
                        <span>{BAG_ITEM_CATALOG[k].nameCn} ×{count}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* RIGHT: Damage Breakdown Report + Battle Log */}
      <aside className={`battle-log-panel${mobileLogOpen ? '' : ' mobile-collapsed'}`}>
        <div style={{ display: 'flex', alignItems: 'center', borderBottom: '1px solid var(--border-color)', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => {
              setRightTab('report');
              setMobileLogOpen(true);
            }}
            style={{
              flex: 1,
              padding: '9px 8px',
              border: 'none',
              cursor: 'pointer',
              background: rightTab === 'report' ? 'var(--accent)' : 'transparent',
              color: rightTab === 'report' ? '#fff' : 'var(--text-primary)',
              fontWeight: 800,
              fontSize: 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
            }}
          >
            <Calculator size={13} /> 伤害计算报表 ({battle.damageReports?.length || 0})
          </button>
          <button
            type="button"
            onClick={() => {
              setRightTab('log');
              setMobileLogOpen(true);
            }}
            style={{
              flex: 1,
              padding: '9px 8px',
              border: 'none',
              cursor: 'pointer',
              background: rightTab === 'log' ? 'var(--accent)' : 'transparent',
              color: rightTab === 'log' ? '#fff' : 'var(--text-primary)',
              fontWeight: 800,
              fontSize: 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
            }}
          >
            <ScrollText size={13} /> 战局日志 ({battle.logs.length})
          </button>
          <button
            type="button"
            className="btn battle-log-mobile-toggle"
            style={{ margin: '0 6px', padding: '4px 8px', fontSize: 11.5, flexShrink: 0, whiteSpace: 'nowrap' }}
            onClick={() => setMobileLogOpen(prev => !prev)}
          >
            {mobileLogOpen ? '收起战报 ▲' : '展开战报 ▼'}
          </button>
        </div>

        <div className="battle-log-list" ref={logListRef}>
          {rightTab === 'report' ? (
            battle.damageReports && battle.damageReports.length > 0 ? (
              battle.damageReports.map(rep => renderDamageReportCard(rep))
            ) : (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: 14, textAlign: 'center', lineHeight: 1.7 }}>
                出招后将在此展示每一次攻击的<strong>完整精确伤害拆解报表</strong>（攻防实战数值、能力阶、STAB、属性克制、气场/场地/机制倍率、最终伤害）。
              </div>
            )
          ) : (
            battle.logs.map(l => (
              <div key={l.id} className={`log-line ${l.kind}`}>
                {l.text}
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};
