import { Battle, Dex, Teams, type Pokemon as SimPokemon, type Side } from '@pkmn/sim';
import crypto from 'node:crypto';
import type {
  ActiveMonView,
  AuraSpec,
  BattleAiDifficulty,
  BattleConfig,
  BattleDifficultyMode,
  BattleLogEntry,
  BattlePlayerAction,
  BattlePlayerSlotAction,
  BattleSnapshot,
  BattleStatKey,
  BattleSummary,
  BattleTurnStep,
  BondCommandType,
  DamageBreakdownReport,
  DamageMultiplierItem,
  DiyAbilityEntry,
  DiyItemEntry,
  DiyMoveEntry,
  DynamicFieldSpec,
  EnemyTacticMove,
  MoveSlotView,
  PartnerTier,
  PhysicsVerdict,
  PlayerBattleHabits,
  PokemonInstance,
  StatKey,
  StatsBlock,
  UnofficialMegaSpec,
} from '../../shared/types';
import {
  BAG_ITEM_CATALOG,
  BATTLE_AI_DIFFICULTY_META,
  BATTLE_DIFFICULTY_MODE_META,
  DYNAMIC_FIELDS,
  TYPE_CN,
  consolidateBagRecord,
  getPartnerTierByCommandLevel,
  getTypeEffectiveness,
  getUnlockedMechanicsFromBag,
  normalizeBagItemKey,
  normalizeBattleDifficultyMode,
  resolveDynamicFieldSpec,
} from '../../shared/constants';
import { store } from '../data/store';
import { diyRegistry } from '../data/diy-registry';
import { getEvolutionCandidates } from '../pokemon/evolution-service';
import { formatBoostsCn, pickEnemyTacticForTurn } from './physics-judge';

const EV_STAT_LABEL_CN: Record<StatKey, string> = {
  hp: 'HP',
  atk: '攻击',
  def: '防御',
  spa: '特攻',
  spd: '特防',
  spe: '速度',
};

const POWER_ITEM_EV_STAT: Record<string, StatKey> = {
  powerweight: 'hp',
  powerbracer: 'atk',
  powerbelt: 'def',
  powerlens: 'spa',
  powerband: 'spd',
  poweranklet: 'spe',
};

const ALL_STAT_KEYS: StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];

/**
 * Derive authentic mainline-style EV yield (1–3 EVs) from defeated species' baseStats.
 * Works uniformly across all 1,416 species/forms (including Hisuian, regional & DIY forms).
 */
export function computeSpeciesEvYield(baseStats?: Partial<StatsBlock> | null): Partial<StatsBlock> {
  if (!baseStats) return { hp: 1 };
  const entries = ALL_STAT_KEYS.map(k => ({ key: k, val: Math.max(1, Number(baseStats[k]) || 50) }));
  const bst = entries.reduce((s, e) => s + e.val, 0);
  const totalYield = bst >= 500 ? 3 : bst >= 400 ? 2 : 1;
  entries.sort((a, b) => b.val - a.val);
  const primary = entries[0];
  const secondary = entries[1];
  const out: Partial<StatsBlock> = {};
  if (totalYield >= 2 && secondary && primary.val - secondary.val <= 10) {
    out[primary.key] = totalYield - 1;
    out[secondary.key] = 1;
  } else {
    out[primary.key] = totalYield;
  }
  return out;
}

/**
 * Apply EV deltas while strictly enforcing mainline caps (252 per stat, 510 total).
 */
export function applyEvDeltaWithCap(
  currentEvs: Partial<StatsBlock> | undefined,
  delta: Partial<StatsBlock>,
): { next: StatsBlock; gained: Partial<StatsBlock>; total: number } {
  const next: StatsBlock = {
    hp: Math.max(0, Math.min(252, Math.floor(Number(currentEvs?.hp) || 0))),
    atk: Math.max(0, Math.min(252, Math.floor(Number(currentEvs?.atk) || 0))),
    def: Math.max(0, Math.min(252, Math.floor(Number(currentEvs?.def) || 0))),
    spa: Math.max(0, Math.min(252, Math.floor(Number(currentEvs?.spa) || 0))),
    spd: Math.max(0, Math.min(252, Math.floor(Number(currentEvs?.spd) || 0))),
    spe: Math.max(0, Math.min(252, Math.floor(Number(currentEvs?.spe) || 0))),
  };
  let total = ALL_STAT_KEYS.reduce((s, k) => s + next[k], 0);
  const gained: Partial<StatsBlock> = {};

  for (const k of ALL_STAT_KEYS) {
    const rawAdd = Math.floor(Number(delta[k]) || 0);
    if (rawAdd === 0) continue;
    if (rawAdd > 0) {
      const roomStat = Math.max(0, 252 - next[k]);
      const roomTotal = Math.max(0, 510 - total);
      const actual = Math.min(rawAdd, roomStat, roomTotal);
      if (actual > 0) {
        next[k] += actual;
        total += actual;
        gained[k] = actual;
      }
    } else {
      const actualDrop = Math.min(next[k], Math.abs(rawAdd));
      if (actualDrop > 0) {
        next[k] -= actualDrop;
        total -= actualDrop;
        gained[k] = -actualDrop;
      }
    }
  }
  return { next, gained, total };
}

export function formatEvGainsCn(gained?: Partial<StatsBlock>): string {
  if (!gained) return '';
  const parts: string[] = [];
  for (const k of ALL_STAT_KEYS) {
    const v = gained[k];
    if (v && v !== 0) {
      parts.push(`${EV_STAT_LABEL_CN[k]}${v > 0 ? `+${v}` : v}`);
    }
  }
  return parts.join('·');
}
import { ensureLearnedMoves, getNewlyUnlockedLevelUpMoves } from './move-pool';
import { rollD100 } from '../dice';
import type { AiDecisionResult, BattleAiContext, ObservedMonIntel } from './battle-ai';
import { battleAiRegistry } from './ai-registry';
import {
  computeGen9CaptureOutcome,
  detectDarkOrCaveEnvironment,
  detectTargetInWater,
  evaluatePokeballCatchRule,
  normalizePokeballId,
  resolveSpeciesCatchRate,
} from './pokeball-rules';
import { findAnyBadgeOrMedalById } from '../../shared/badges';
import {
  resolveMaxMovePreview,
  resolveZMovePreview,
  type ResolvedMaxMovePreview,
  type ResolvedZMovePreview,
} from '../../shared/mechanics-catalog';

interface TurnMechanicMoveOverride {
  origMoveId: string;
  displayNameCn: string;
  moveType: string;
  category: 'Physical' | 'Special' | 'Status';
  basePower: number;
  isZMove?: boolean;
  isMaxMove?: boolean;
  isMaxGuard?: boolean;
  suppressMoveAnnounce?: boolean;
  afterEffectApplied?: boolean;
  zPreview?: ResolvedZMovePreview;
  maxPreview?: ResolvedMaxMovePreview;
}

interface MonMeta {
  uid: string;
  source: PokemonInstance;
  owner: 'player' | 'ally';
  ownerName: string;
  isDiySpecies?: boolean;
  diyBaseStats?: StatsBlock;
  diyTypes?: string[];
  diyNameCn?: string;
  diyMovesBySlot?: Record<number, DiyMoveEntry>;
  diyMovesByProxy?: Record<string, DiyMoveEntry>;
  diyAbility?: DiyAbilityEntry;
  diyItem?: DiyItemEntry;
  diyFocusUsed?: boolean;
  isMega: boolean;
  isDynamax: boolean;
  dynamaxTurnsLeft: number;
  terastallized: string;
  originalTypes: string[];
  activeMaxGuardThisTurn?: boolean;
  usedZMove: boolean;
  bondUsed: boolean;
  activeBond?: BondCommandType;
  firstTurnOnField: boolean;
  firstHitDodged: boolean;
  reviveUsed: boolean;
  shieldStacks: number;
  shieldPhasesTriggered: number; // bitmask or count: 0 -> 1 (2/3) -> 2 (1/3)
  expSettled: boolean;
  participated: boolean;
  breakBallBonus: number;
  caught?: boolean;
  unofficialMegaApplied?: UnofficialMegaSpec;
}

const DIY_PROXY_MOVES: Record<'Physical' | 'Special' | 'Status', string[]> = {
  Physical: ['tackle', 'pound', 'scratch', 'cut'],
  Special: ['swift', 'confusion', 'round', 'snore'],
  Status: ['splash', 'celebrate', 'holdhands', 'happyhour'],
};

const DOUBLES_NEEDS_TARGET = new Set(['normal', 'any', 'adjacentFoe', 'adjacentAlly', 'adjacentAllyOrSelf']);

const METRONOME_STRIKE_POOL: { nameCn: string; type: string; power: number; healPct?: number }[] = [
  { nameCn: '十万伏特', type: 'Electric', power: 70 },
  { nameCn: '喷射火焰', type: 'Fire', power: 70 },
  { nameCn: '急冻光线', type: 'Ice', power: 70 },
  { nameCn: '暗影球', type: 'Ghost', power: 65 },
  { nameCn: '月亮之力', type: 'Fairy', power: 70 },
  { nameCn: '精神强念', type: 'Psychic', power: 70 },
  { nameCn: '岩崩', type: 'Rock', power: 65 },
  { nameCn: '治愈波动', type: 'Psychic', power: 0, healPct: 0.15 },
];

const PARTNER_TIER_SPEC: Record<PartnerTier, { targetBst: number; bonus: number }> = {
  none: { targetBst: 0, bonus: 0 },
  iv31: { targetBst: 0, bonus: 0 },
  elite: { targetBst: 510, bonus: 10 },
  gym: { targetBst: 540, bonus: 20 },
  e4: { targetBst: 570, bonus: 30 },
  champion: { targetBst: 600, bonus: 40 },
};

const NATURE_MODS: Record<string, { plus?: BattleStatKey; minus?: BattleStatKey }> = {
  Lonely: { plus: 'atk', minus: 'def' },
  Brave: { plus: 'atk', minus: 'spe' },
  Adamant: { plus: 'atk', minus: 'spa' },
  Naughty: { plus: 'atk', minus: 'spd' },
  Bold: { plus: 'def', minus: 'atk' },
  Relaxed: { plus: 'def', minus: 'spe' },
  Impish: { plus: 'def', minus: 'spa' },
  Lax: { plus: 'def', minus: 'spd' },
  Timid: { plus: 'spe', minus: 'atk' },
  Hasty: { plus: 'spe', minus: 'def' },
  Jolly: { plus: 'spe', minus: 'spa' },
  Naive: { plus: 'spe', minus: 'spd' },
  Modest: { plus: 'spa', minus: 'atk' },
  Mild: { plus: 'spa', minus: 'def' },
  Quiet: { plus: 'spa', minus: 'spe' },
  Rash: { plus: 'spa', minus: 'spd' },
  Calm: { plus: 'spd', minus: 'atk' },
  Gentle: { plus: 'spd', minus: 'def' },
  Sassy: { plus: 'spd', minus: 'spe' },
  Careful: { plus: 'spd', minus: 'spa' },
};

const STAT_KEYS: StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const BATTLE_STAT_KEYS: BattleStatKey[] = ['atk', 'def', 'spa', 'spd', 'spe'];

const STATUS_CN: Record<string, string> = {
  brn: '灼伤',
  par: '麻痹',
  psn: '中毒',
  tox: '剧毒',
  slp: '睡眠',
  frz: '冰冻',
};

const WEATHER_CN: Record<string, string> = {
  SunnyDay: '大晴天',
  DesolateLand: '终结之地',
  RainDance: '下雨',
  PrimordialSea: '始源之海',
  Sandstorm: '沙暴',
  Snow: '下雪',
  Hail: '冰雹',
  DeltaStream: '德尔塔气流',
};

const TERRAIN_CN: Record<string, string> = {
  electricterrain: '电气场地',
  grassyterrain: '青草场地',
  mistyterrain: '薄雾场地',
  psychicterrain: '精神场地',
};

function computePartnerBaseStats(base: StatsBlock, tier: PartnerTier, focus: StatKey[]): StatsBlock {
  const spec = PARTNER_TIER_SPEC[tier];
  if (!spec || spec.targetBst === 0) return { ...base };
  const curBst = base.hp + base.atk + base.def + base.spa + base.spd + base.spe;
  const out: StatsBlock = { ...base };

  const addTotal = curBst < spec.targetBst ? spec.targetBst - curBst : spec.bonus;
  if (addTotal <= 0) return out;

  if (focus && focus.length > 0) {
    const per = Math.floor(addTotal / focus.length);
    let rem = addTotal - per * focus.length;
    for (const k of focus) {
      out[k] += per + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
    }
  } else {
    // Proportional scale
    let added = 0;
    for (let i = 0; i < STAT_KEYS.length; i++) {
      const k = STAT_KEYS[i];
      const delta = i === STAT_KEYS.length - 1 ? addTotal - added : Math.round((addTotal * base[k]) / curBst);
      out[k] += delta;
      added += delta;
    }
  }
  return out;
}

function buildUnofficialMegaSpec(spNameCn: string, types: string[], baseStats: StatsBlock): UnofficialMegaSpec {
  // Distribute +100 prioritizing top 2 offensive/speed stats or top 2 overall
  const ranked = [...BATTLE_STAT_KEYS].sort((a, b) => baseStats[b] - baseStats[a]);
  const bonuses: StatsBlock = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  bonuses[ranked[0]] = 45;
  bonuses[ranked[1]] = 35;
  bonuses[ranked[2]] = 20;

  let abilityId = 'adaptability';
  let abilityCn = '适应力';
  if (ranked[0] === 'atk') {
    abilityId = 'toughclaws';
    abilityCn = '硬爪';
  } else if (ranked[0] === 'spa') {
    abilityId = 'adaptability';
    abilityCn = '适应力';
  } else if (ranked[0] === 'spe') {
    abilityId = 'speedboost';
    abilityCn = '加速';
  } else {
    abilityId = 'regenerator';
    abilityCn = '再生力';
  }

  return {
    nameCn: `超级${spNameCn}`,
    types: [...types],
    abilityId,
    abilityCn,
    statBonuses: bonuses,
  };
}

function calcStat(base: number, iv: number, ev: number, level: number, isHp: boolean, natureMult: number): number {
  if (isHp) {
    return Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + level + 10;
  }
  const raw = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + 5;
  return Math.max(1, Math.floor(raw * natureMult));
}

/**
 * Compute exact battle-consistent stats & base stat breakdown for a PokemonInstance
 * (including Card partner tier BST boost & automatic 6V IV31 when isPartner).
 */
export function calculatePokemonStatsSummary(mon: PokemonInstance, commandLevel = 15) {
  store.load();
  const sp = store.findSpecies(mon.speciesId);
  const rawBase: StatsBlock = sp?.baseStats
    ? { ...sp.baseStats }
    : { hp: 70, atk: 70, def: 70, spa: 70, spd: 70, spe: 70 };

  const effectivePartnerTier: PartnerTier = mon.isPartner
    ? getPartnerTierByCommandLevel(commandLevel)
    : 'none';
  const effectiveBase: StatsBlock = mon.isPartner
    ? computePartnerBaseStats(rawBase, effectivePartnerTier, mon.partnerFocus || [])
    : { ...rawBase };

  const effectiveIvs: StatsBlock = mon.isPartner
    ? { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }
    : {
        hp: mon.ivs?.hp ?? 31,
        atk: mon.ivs?.atk ?? 31,
        def: mon.ivs?.def ?? 31,
        spa: mon.ivs?.spa ?? 31,
        spd: mon.ivs?.spd ?? 31,
        spe: mon.ivs?.spe ?? 31,
      };
  const evs: StatsBlock = {
    hp: mon.evs?.hp ?? 0,
    atk: mon.evs?.atk ?? 0,
    def: mon.evs?.def ?? 0,
    spa: mon.evs?.spa ?? 0,
    spd: mon.evs?.spd ?? 0,
    spe: mon.evs?.spe ?? 0,
  };

  const natMod = NATURE_MODS[mon.nature] || {};
  const level = Math.max(1, Math.min(100, mon.level || 1));
  let computedHp = calcStat(effectiveBase.hp, effectiveIvs.hp, evs.hp, level, true, 1);
  // Card Boss / Alpha / Totem / Legendary HP x2 (consistent with battle engine)
  if (mon.bossKind && mon.bossKind !== 'none') {
    computedHp *= 2;
  }
  const stats: StatsBlock = {
    hp: computedHp,
    atk: calcStat(effectiveBase.atk, effectiveIvs.atk, evs.atk, level, false, natMod.plus === 'atk' ? 1.1 : natMod.minus === 'atk' ? 0.9 : 1),
    def: calcStat(effectiveBase.def, effectiveIvs.def, evs.def, level, false, natMod.plus === 'def' ? 1.1 : natMod.minus === 'def' ? 0.9 : 1),
    spa: calcStat(effectiveBase.spa, effectiveIvs.spa, evs.spa, level, false, natMod.plus === 'spa' ? 1.1 : natMod.minus === 'spa' ? 0.9 : 1),
    spd: calcStat(effectiveBase.spd, effectiveIvs.spd, evs.spd, level, false, natMod.plus === 'spd' ? 1.1 : natMod.minus === 'spd' ? 0.9 : 1),
    spe: calcStat(effectiveBase.spe, effectiveIvs.spe, evs.spe, level, false, natMod.plus === 'spe' ? 1.1 : natMod.minus === 'spe' ? 0.9 : 1),
  };

  const sumBlock = (b: StatsBlock) => b.hp + b.atk + b.def + b.spa + b.spd + b.spe;
  const types = sp?.types || ['Normal'];
  const typesCn = types.map(t => TYPE_CN[t] || t);
  const ab = store.abilitiesById[mon.abilityId];
  const item = mon.itemId ? store.itemsById[mon.itemId] : undefined;

  return {
    types,
    typesCn,
    rawBaseStats: rawBase,
    rawBst: sumBlock(rawBase),
    effectiveBaseStats: effectiveBase,
    effectiveBst: sumBlock(effectiveBase),
    effectivePartnerTier,
    ivs: effectiveIvs,
    evs,
    evTotal: sumBlock(evs),
    stats,
    statTotal: sumBlock(stats),
    abilityCn: mon.abilityCn || ab?.nameCn || mon.abilityId,
    abilityDesc: ab?.descCn || ab?.shortDesc || '',
    itemCn: mon.itemCn || item?.nameCn || (mon.itemId ? mon.itemId : ''),
    itemDesc: item?.descCn || item?.shortDesc || '',
    naturePlus: natMod.plus || null,
    natureMinus: natMod.minus || null,
  };
}

function stageMultiplier(stage: number): number {
  const s = Math.max(-6, Math.min(6, Math.round(stage || 0)));
  return s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
}

function getEffectiveAuras(auras: (AuraSpec | null | undefined)[]): AuraSpec[] {
  return auras.filter((a): a is AuraSpec => Boolean(a));
}

export class ModdedPokemonBattle {
  readonly battleId: string;
  readonly config: BattleConfig;
  field: DynamicFieldSpec;
  private battle: Battle;
  private metaBySim = new WeakMap<SimPokemon, MonMeta>();
  private logs: BattleLogEntry[] = [];
  private nextLogId = 1;
  private simLogCursor = 0;
  private currentTurnSteps: BattleTurnStep[] = [];
  private nextStepId = 1;
  private damageReports: DamageBreakdownReport[] = [];
  private nextReportId = 1;
  private lastSpeedComparison?: { first: string; second: string; detail: string };
  private trackedHp = { p1: 0, p1Max: 1, p2: 0, p2Max: 1 };
  private trackedHpByUid: Record<string, { hp: number; maxHp: number; fainted?: boolean }> = {};
  private pendingShiftOffer: { nextOppSlot: number; nextOppNameCn: string } | null = null;
  private turnTempFlags: {
    p1Z: boolean;
    p2Z: boolean;
    p1MoveId?: string;
    p2MoveId?: string;
    p1Physics: PhysicsVerdict | null;
    p2Physics: { label: string; dmgMult: number; desc: string } | null;
  } = { p1Z: false, p2Z: false, p1Physics: null, p2Physics: null };

  private playerMechanicsUsed = 0;
  private opponentMechanicsUsed = 0;
  private playerMechanicsLog: string[] = [];
  private opponentMechanicsLog: string[] = [];
  private consecutiveOpponentSwitches = 0;
  private lastOpponentMoveId = '';
  private lastOpponentIntent = '';
  private isTagBattle = false;
  private allyAutoControl = true;
  private lastAllyIntent = '';
  private allyUidSet = new Set<string>();
  private turnMechanicOverrides = new Map<SimPokemon, TurnMechanicMoveOverride>();
  private playerIntelByUid = new Map<string, ObservedMonIntel>();
  private playerPhysicsPatternCounts: Record<string, number> = {};
  private sessionPlayerHabits: PlayerBattleHabits = {
    totalTurns: 0,
    battlesRecorded: 0,
    rivalEncounters: 0,
    setupCount: 0,
    switchCount: 0,
    hazardStatusCount: 0,
    earlyMechanicCount: 0,
    priorityMoveCount: 0,
    moveTypeCounts: {},
  };
  private recordedEarlyMechanicThisBattle = false;
  private enemyTactics: EnemyTacticMove[] = [];
  private playerVitality: number;
  private ended = false;
  private effectiveFormat: 'singles' | 'doubles' = 'singles';
  private winner?: BattleSummary['winner'];
  private caughtPokemon?: BattleSummary['caughtPokemon'];
  private caughtList: NonNullable<BattleSummary['caughtPokemon']>[] = [];
  private highlights: string[] = [];
  private bagItems: Record<string, number>;
  private pendingExpGains: BattleSummary['expGains'] = [];
  private summary?: BattleSummary;

  constructor(config: BattleConfig) {
    store.load();
    this.battleId = `bat_${crypto.randomBytes(6).toString('hex')}`;
    this.config = config;
    // Hard-enforce canonical Pokémon rule: trainer/gym/E4/champion battles can NEVER catch opponent Pokémon
    if (config.kind !== 'wild' && config.kind !== 'boss_legendary') {
      this.config.canCatch = false;
    }
    this.field = resolveDynamicFieldSpec(config.fieldId);
    this.playerVitality = config.playerVitality;
    this.bagItems = consolidateBagRecord(config.bagItems || {});
    this.enemyTactics = Array.isArray(config.enemyTactics)
      ? config.enemyTactics.map(t => ({ ...t, usedCount: t.usedCount || 0 }))
      : [];

    // Canonical Pokémon Lead Rule: Fainted party Pokémon (currentHp <= 0) must NEVER lead or magically revive!
    // Alive party Pokémon lead in their original order; fainted members stay on the bench at 0 HP (revivable via Revive!).
    const alivePlayerTeam = config.playerTeam.filter(p => p.currentHp === undefined || p.currentHp > 0);
    const faintedPlayerTeam = config.playerTeam.filter(p => p.currentHp !== undefined && p.currentHp <= 0);
    const aliveAllyTeam = (config.allyTeam || []).filter(p => p.currentHp === undefined || p.currentHp > 0);

    this.isTagBattle = Boolean(
      config.format === 'doubles' &&
      config.allyName &&
      aliveAllyTeam.length >= 1 &&
      alivePlayerTeam.length >= 1 &&
      config.opponentTeam.length >= 2,
    );
    this.allyAutoControl = config.allyAutoControl !== false;

    let orderedPlayerTeam: PokemonInstance[];
    if (this.isTagBattle) {
      // Canonical Multi-Battle / Tag Battle rule: up to 3 Pokémon from Player (Slot 0 lead) + up to 3 from Ally (Slot 1 lead)
      const pSquad = alivePlayerTeam.slice(0, 3);
      const aSquad = aliveAllyTeam.slice(0, 3);
      for (const am of aSquad) {
        this.allyUidSet.add(am.uid);
      }
      orderedPlayerTeam = [pSquad[0], aSquad[0], ...pSquad.slice(1), ...aSquad.slice(1)];
    } else {
      orderedPlayerTeam =
        alivePlayerTeam.length > 0 ? [...alivePlayerTeam, ...faintedPlayerTeam] : [...config.playerTeam];
    }

    // Use authentic 2v2 doubles when requested and both sides have >= 2 ALIVE Pokémon (in Tag Battle: 1 player + 1 ally >= 2!)
    const totalAliveOurSide = this.isTagBattle
      ? orderedPlayerTeam.length
      : alivePlayerTeam.length;
    const wantsDoubles =
      config.format === 'doubles' &&
      totalAliveOurSide >= 2 &&
      config.opponentTeam.length >= 2;
    this.effectiveFormat = wantsDoubles ? 'doubles' : 'singles';

    // Initialize @pkmn/sim Battle (no Team Preview, all gens, illegal abilities & duplicate species allowed)
    this.battle = new Battle({
      formatid: (wantsDoubles
        ? 'gen9doublescustomgame@@@!Team Preview'
        : 'gen9nationaldexag@@@!Team Preview') as any,
    });

    const p1Sets = orderedPlayerTeam.map(p => this.toShowdownSet(p));
    const p2Sets = config.opponentTeam.map(p => this.toShowdownSet(p));

    const p1SideDisplayName = this.isTagBattle
      ? `${config.playerName || '训练家'} & ${config.allyName}`
      : config.playerName || '训练家';
    this.battle.setPlayer('p1', { name: p1SideDisplayName, team: Teams.pack(p1Sets) });
    this.battle.setPlayer('p2', { name: config.opponentName || '对手', team: Teams.pack(p2Sets) });

    // Attach metadata & apply partner stats + boss HPx2 + aura stat multipliers
    this.attachTeamMeta(this.battle.p1, orderedPlayerTeam, [config.playerAura]);
    this.attachTeamMeta(this.battle.p2, config.opponentTeam, [config.opponentAura, config.opponentBossAura]);

    // Mark starting actives as participated
    const p1Actives = this.battle.p1.active.filter((x): x is SimPokemon => Boolean(x));
    const p2Actives = this.battle.p2.active.filter((x): x is SimPokemon => Boolean(x));
    const p2Act = p2Actives[0];
    for (const act of p1Actives) {
      const m = this.metaBySim.get(act);
      if (m) {
        m.participated = true;
        m.firstTurnOnField = true;
      }
    }
    for (const act of p2Actives) {
      const m = this.metaBySim.get(act);
      if (m) m.firstTurnOnField = true;
    }

    // Consume initial Showdown logs & emit intro logs
    this.simLogCursor = this.battle.log.length;

    if (config.tagRejectionNote) {
      this.pushLog('system', config.tagRejectionNote);
    }

    const formatTag = this.isTagBattle
      ? `【🤝 搭档组队 2v2 双打（我方：${config.playerName} & ${config.allyName}）】`
      : wantsDoubles
        ? '【2v2 双打对战】'
        : '';
    const titleText = config.kind === 'wild'
      ? `${formatTag}野生的 ${p2Actives.length >= 2 ? p2Actives.map(x => this.displayName(x)).join(' 与 ') : p2Act ? this.displayName(p2Act) : '宝可梦'} 跳了出来！`
      : `${formatTag}${config.opponentTitle ? config.opponentTitle + ' ' : ''}${config.opponentName} 发起了宝可梦对战！`;
    this.pushLog('system', titleText);
    this.pushLog('field', `【场地】${this.field.nameCn}：${this.field.rules.join('；')}`);

    // Auto-activate natural terrain / weather for the 12 new dynamic fields
    try {
      const fieldSrc = p1Actives[0] || p2Actives[0];
      if (this.field.naturalTerrain && fieldSrc) {
        this.battle.field.setTerrain(this.field.naturalTerrain, fieldSrc);
      }
      if (this.field.naturalWeather && fieldSrc) {
        this.battle.field.setWeather(this.field.naturalWeather.toLowerCase() as any, fieldSrc);
      }
    } catch {}

    // Emit & apply entry auras for all starting actives
    this.emitAuraIntro('我方', [config.playerAura]);
    if (this.isTagBattle && config.allyAura) {
      this.emitAuraIntro(`搭档·${config.allyName}`, [config.allyAura]);
    }
    this.emitAuraIntro('敌方', [config.opponentAura, config.opponentBossAura]);
    for (const act of p1Actives) {
      const actMeta = this.metaBySim.get(act);
      const actAuras =
        actMeta?.owner === 'ally' ? [config.allyAura || config.playerAura] : [config.playerAura];
      this.applyEntryHooks(act, this.battle.p1, this.battle.p2, actAuras, false);
    }
    for (const act of p2Actives) {
      this.applyEntryHooks(act, this.battle.p2, this.battle.p1, [config.opponentAura, config.opponentBossAura], false);
    }
    this.syncTrackedHpFromBattle();

    // Emit opening entry animation steps (Wild leaps in; Trainer/Player/Ally releases from matching Poké Ball!)
    const isWildFoe = config.kind === 'wild' || config.kind === 'boss_legendary';
    for (let sIdx = 0; sIdx < p2Actives.length; sIdx++) {
      const foeAct = p2Actives[sIdx];
      const foeMeta = this.metaBySim.get(foeAct);
      const foeBall = normalizePokeballId(foeMeta?.source.ballId || 'pokeball');
      const foeView = this.toActiveMonView(foeAct, this.battle.p2.pokemon.indexOf(foeAct), p1Actives[0]);
      this.pushStep({
        kind: 'switch',
        actorSide: 'opponent',
        actorSlot: (sIdx === 1 ? 1 : 0) as 0 | 1,
        actorUid: foeMeta?.source.uid,
        isWildEntry: isWildFoe,
        ballId: isWildFoe ? undefined : foeBall,
        switchedMon: foeView,
        bannerText: isWildFoe
          ? `野生的 ${this.displayName(foeAct)} 跳了出来！`
          : `${config.opponentName} 派出了 ${this.displayName(foeAct)}！`,
      });
    }
    for (let sIdx = 0; sIdx < p1Actives.length; sIdx++) {
      const allyAct = p1Actives[sIdx];
      const allyMeta = this.metaBySim.get(allyAct);
      const allyBall = normalizePokeballId(allyMeta?.source.ballId || 'pokeball');
      const allyView = this.toActiveMonView(allyAct, this.battle.p1.pokemon.indexOf(allyAct), p2Actives[0]);
      const isAllyNpcMon = allyMeta?.owner === 'ally';
      if (isAllyNpcMon) {
        this.pushLog('system', `🤝 搭档 ${allyMeta!.ownerName} 派出了 ${this.displayName(allyAct)}！`);
      }
      this.pushStep({
        kind: 'switch',
        actorSide: 'player',
        actorSlot: (sIdx === 1 ? 1 : 0) as 0 | 1,
        actorUid: allyMeta?.source.uid,
        isWildEntry: false,
        ballId: allyBall,
        switchedMon: allyView,
        bannerText: isAllyNpcMon
          ? `🤝 ${allyMeta!.ownerName} 派出了 ${this.displayName(allyAct)}！`
          : `去吧！${this.displayName(allyAct)}！`,
      });
    }
  }

  private toShowdownSet(mon: PokemonInstance) {
    const diyEntry = diyRegistry.getSpeciesEntry(mon.speciesId);
    const sp = store.findSpecies(mon.speciesId);
    // For DIY species not present in official @pkmn/sim Dex, safely host inside Silvally shell and override baseStats/types/name at runtime!
    const speciesName = diyEntry ? 'Silvally' : sp?.name || mon.speciesId;
    const clampedIvs = {
      hp: Math.min(31, Math.max(0, mon.ivs?.hp ?? 31)),
      atk: Math.min(31, Math.max(0, mon.ivs?.atk ?? 31)),
      def: Math.min(31, Math.max(0, mon.ivs?.def ?? 31)),
      spa: Math.min(31, Math.max(0, mon.ivs?.spa ?? 31)),
      spd: Math.min(31, Math.max(0, mon.ivs?.spd ?? 31)),
      spe: Math.min(31, Math.max(0, mon.ivs?.spe ?? 31)),
    };
    const rawMoves = (mon.moves && mon.moves.length > 0 ? mon.moves : ['tackle']).slice(0, 4);
    const usedProxies = new Set<string>();
    const safeMoves = rawMoves.map((mv, idx) => {
      const diyMove = diyRegistry.getMoveEntry(mv);
      if (diyMove) {
        const pool = DIY_PROXY_MOVES[diyMove.category] || DIY_PROXY_MOVES.Special;
        const pick = pool.find(p => !usedProxies.has(p)) || pool[idx % pool.length];
        usedProxies.add(pick);
        return pick;
      }
      return Dex.moves.get(mv).exists ? mv : 'tackle';
    });
    const chosenAbility = mon.abilityId || diyEntry?.abilities?.[0] || sp?.abilities[0] || 'Pressure';
    const diyAb = diyRegistry.getAbilityEntry(chosenAbility);
    const validAbility = !diyAb && Dex.abilities.get(chosenAbility).exists ? chosenAbility : 'Pressure';
    const diyItem = mon.itemId ? diyRegistry.getItemEntry(mon.itemId) : undefined;
    const validItem = !diyItem && mon.itemId && Dex.items.get(mon.itemId).exists ? mon.itemId : '';
    return {
      name: mon.nickname || diyEntry?.nameCn || sp?.name || mon.speciesId,
      species: speciesName,
      item: validItem,
      ability: validAbility,
      moves: safeMoves,
      nature: mon.nature || 'Hardy',
      gender: mon.gender === 'N' ? '' : mon.gender,
      evs: mon.evs || { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: clampedIvs,
      level: Math.max(1, Math.min(100, mon.level || 5)),
      shiny: Boolean(mon.shiny),
      happiness: mon.happiness ?? 70,
      teraType: mon.teraType || diyEntry?.types?.[0] || sp?.types[0] || 'Normal',
    };
  }

  private attachTeamMeta(side: Side, team: PokemonInstance[], auras: (AuraSpec | null | undefined)[]) {
    const activeAuras = getEffectiveAuras(auras);
    for (let i = 0; i < side.pokemon.length; i++) {
      const simMon = side.pokemon[i];
      const src = team[i];
      if (!simMon || !src) continue;

      const diyEntry = diyRegistry.getSpeciesEntry(src.speciesId);
      if (diyEntry) {
        try {
          const diyTypes = diyEntry.types.length > 0 ? [...diyEntry.types] : ['Normal'];
          const diyWeightKg = diyEntry.weightkg || 35;
          const patchedSpecies = {
            ...simMon.species,
            types: diyTypes,
            baseStats: { ...diyEntry.baseStats },
            weightkg: diyWeightKg,
            weighthg: Math.max(1, Math.round(diyWeightKg * 10)),
          };
          (simMon as any).species = patchedSpecies;
          (simMon as any).baseSpecies = patchedSpecies;
          (simMon as any).types = [...diyTypes];
          (simMon as any).baseTypes = [...diyTypes];
          simMon.setType(diyTypes as any);
        } catch {}
      }

      const diyMovesBySlot: Record<number, DiyMoveEntry> = {};
      const diyMovesByProxy: Record<string, DiyMoveEntry> = {};
      const srcMoves = (src.moves || []).slice(0, 4);
      for (let mIdx = 0; mIdx < srcMoves.length; mIdx++) {
        const dm = diyRegistry.getMoveEntry(srcMoves[mIdx]);
        const proxySlot = simMon.moveSlots[mIdx];
        if (dm && proxySlot) {
          diyMovesBySlot[mIdx] = dm;
          diyMovesByProxy[proxySlot.id] = dm;
        }
      }
      const diyAbility = src.abilityId ? diyRegistry.getAbilityEntry(src.abilityId) : undefined;
      const diyItem = src.itemId ? diyRegistry.getItemEntry(src.itemId) : undefined;

      const isAllyNpc = side.id === 'p1' && this.allyUidSet.has(src.uid);
      const owner: 'player' | 'ally' = isAllyNpc ? 'ally' : 'player';
      const ownerName =
        side.id === 'p1'
          ? isAllyNpc
            ? this.config.allyName || '搭档'
            : this.config.playerName || '训练家'
          : this.config.opponentName || '对手';

      const meta: MonMeta = {
        uid: src.uid,
        source: src,
        owner,
        ownerName,
        isDiySpecies: Boolean(diyEntry),
        diyBaseStats: diyEntry ? { ...diyEntry.baseStats } : undefined,
        diyTypes: diyEntry ? [...diyEntry.types] : undefined,
        diyNameCn: diyEntry?.nameCn,
        diyMovesBySlot: Object.keys(diyMovesBySlot).length > 0 ? diyMovesBySlot : undefined,
        diyMovesByProxy: Object.keys(diyMovesByProxy).length > 0 ? diyMovesByProxy : undefined,
        diyAbility,
        diyItem,
        diyFocusUsed: false,
        isMega: false,
        isDynamax: false,
        dynamaxTurnsLeft: 0,
        terastallized: '',
        originalTypes: diyEntry && diyEntry.types.length > 0 ? [...diyEntry.types] : [...simMon.types],
        usedZMove: false,
        bondUsed: false,
        firstTurnOnField: i === 0,
        firstHitDodged: false,
        reviveUsed: false,
        shieldStacks: 0,
        shieldPhasesTriggered: 0,
        expSettled: false,
        participated: i === 0,
        breakBallBonus: 0,
      };
      this.metaBySim.set(simMon, meta);
      const monAuras =
        meta.owner === 'ally'
          ? getEffectiveAuras([this.config.allyAura || this.config.playerAura])
          : activeAuras;
      this.recomputeModdedStats(simMon, meta, monAuras, true);

      // Restore persistent HP/status (including truly fainted 0-HP bench Pokémon!)
      if (src.currentHp !== undefined && src.currentHp <= 0 && side.active.indexOf(simMon) < 0) {
        simMon.hp = 0;
        simMon.fainted = true;
        simMon.status = '' as any;
        simMon.isActive = false;
        meta.participated = false;
      } else if (src.currentHp !== undefined && src.currentHp > 0 && src.currentHp < simMon.maxhp) {
        simMon.hp = Math.min(simMon.maxhp, Math.max(1, Math.round(src.currentHp)));
      }
      if (src.status && !simMon.fainted) {
        simMon.status = src.status as any;
      }
    }
    (side as any).pokemonLeft = side.pokemon.filter(p => p && !p.fainted && p.hp > 0).length;
  }

  private recomputeModdedStats(simMon: SimPokemon, meta: MonMeta, auras: AuraSpec[], resetHp: boolean) {
    const src = meta.source;
    const base = (meta.diyBaseStats ? { ...meta.diyBaseStats } : { ...simMon.species.baseStats }) as StatsBlock;

    // 1. Partner BST breakthrough (Card rule: player partner tier dynamically follows commandLevel!)
    let effectiveTier: PartnerTier = src.partnerTier;
    if (src.isPartner && simMon.side?.id === 'p1') {
      const tierOrder: PartnerTier[] = ['none', 'iv31', 'elite', 'gym', 'e4', 'champion'];
      const cmdTier = getPartnerTierByCommandLevel(this.config.playerCommandLevel);
      effectiveTier =
        tierOrder.indexOf(src.partnerTier) > tierOrder.indexOf(cmdTier) && this.config.playerCommandLevel >= 70
          ? src.partnerTier
          : cmdTier;
    }
    let moddedBase = src.isPartner
      ? computePartnerBaseStats(base, effectiveTier, src.partnerFocus)
      : base;

    // 2. Unofficial Mega +100 stacked on top of partner BST
    if (meta.unofficialMegaApplied) {
      for (const k of STAT_KEYS) {
        moddedBase[k] += meta.unofficialMegaApplied.statBonuses[k] || 0;
      }
    }

    // 3. Support IV > 31 (training breakthrough)
    const ivs = src.ivs || { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
    const evs = src.evs || { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    const nat = NATURE_MODS[src.nature] || {};

    let newMaxHp = calcStat(moddedBase.hp, ivs.hp, evs.hp, simMon.level, true, 1);
    // Boss / Alpha / Totem / Legendary HP x2
    if (src.bossKind && src.bossKind !== 'none') {
      newMaxHp *= 2;
    }
    // Dynamax HP x2 temporary
    if (meta.isDynamax) {
      newMaxHp *= 2;
    }

    const oldRatio = simMon.maxhp > 0 ? simMon.hp / simMon.maxhp : 1;
    simMon.maxhp = Math.max(1, newMaxHp);
    simMon.baseMaxhp = simMon.maxhp;
    if (resetHp) {
      simMon.hp = simMon.maxhp;
    } else if (!simMon.fainted) {
      simMon.hp = Math.max(1, Math.min(simMon.maxhp, Math.round(simMon.maxhp * oldRatio)));
    }

    // Compute 5 battle stats + Aura ② stat multipliers (multiplicative stack for trainer + boss aura)
    for (const k of BATTLE_STAT_KEYS) {
      const natMult = nat.plus === k ? 1.1 : nat.minus === k ? 0.9 : 1.0;
      let val = calcStat(moddedBase[k], ivs[k], evs[k], simMon.level, false, natMult);
      for (const aura of auras) {
        const mult = aura.statMultipliers[k];
        if (mult && mult !== 1) val = Math.round(val * mult);
      }
      simMon.storedStats[k] = Math.max(1, val);
      (simMon as any).baseStoredStats[k] = Math.max(1, val);
    }
  }

  private emitAuraIntro(sideLabel: string, auras: (AuraSpec | null | undefined)[]) {
    for (const a of getEffectiveAuras(auras)) {
      this.pushLog('aura', `【${sideLabel}气场 · ${a.rank}级】${a.ownerName}「${a.title}」：${a.description}`);
    }
  }

  private applyEntryHooks(
    mon: SimPokemon,
    ownSide: Side,
    foeSide: Side,
    auras: (AuraSpec | null | undefined)[],
    isSwitchIn = true,
  ) {
    const activeAuras = getEffectiveAuras(auras);
    const foe = foeSide.active.find(p => p && !p.fainted) || foeSide.active[0];
    for (const aura of activeAuras) {
      for (const hook of aura.hooks) {
        if (hook.type === 'entry_stealth_rock') {
          if (!foeSide.sideConditions['stealthrock']) {
            foeSide.addSideCondition('stealthrock' as any);
            this.pushLog('aura', `气场「${aura.title}」发动！尖锐的隐形岩悬浮在对手场地周围！`);
          }
        } else if (hook.type === 'entry_sticky_web') {
          if (!foeSide.sideConditions['stickyweb']) {
            foeSide.addSideCondition('stickyweb' as any);
            this.pushLog('aura', `气场「${aura.title}」发动！黏黏网铺满了对手脚下！`);
          }
        } else if (hook.type === 'entry_dragon_dance') {
          this.battle.boost({ atk: 1, spe: 1 }, mon, mon);
          this.pushLog('aura', `气场「${aura.title}」发动！${this.displayName(mon)} 登场便卷起龙之舞，攻击与速度提升！`);
        } else if (hook.type === 'entry_toxic_random') {
          if (foe && !foe.fainted && !foe.status) {
            foe.trySetStatus('tox', mon);
            this.pushLog('aura', `气场「${aura.title}」发动！毒雾弥漫，${this.displayName(foe)} 陷入了剧毒！`);
          }
        } else if (hook.type === 'entry_speed_x2_first_turn') {
          this.pushLog('aura', `气场「${aura.title}」发动！${this.displayName(mon)} 登场首回合势如破竹，速度翻倍！`);
        } else if (hook.type === 'entry_atk_or_spa_up') {
          const boostStat = mon.storedStats.atk >= mon.storedStats.spa ? 'atk' : 'spa';
          this.battle.boost({ [boostStat]: 1 }, mon, mon);
          this.pushLog('aura', `气场「${aura.title}」发动！${this.displayName(mon)} 登场战意高涨，${boostStat === 'atk' ? '物攻' : '特攻'}提升 1 阶！`);
        }
      }
    }

    // DIY Ability entry triggers
    const monMeta = this.metaBySim.get(mon);
    if (monMeta?.diyAbility && !mon.fainted) {
      const ab = monMeta.diyAbility;
      if (ab.effectType === 'entry_atk_up') {
        this.battle.boost({ atk: 1 }, mon, mon);
        this.pushLog('status', `DIY特性「${ab.nameCn}」发动！${this.displayName(mon)} 的物攻提升了！`);
      } else if (ab.effectType === 'entry_spa_up') {
        this.battle.boost({ spa: 1 }, mon, mon);
        this.pushLog('status', `DIY特性「${ab.nameCn}」发动！${this.displayName(mon)} 的特攻提升了！`);
      } else if (ab.effectType === 'entry_def_up') {
        this.battle.boost({ def: 1 }, mon, mon);
        this.pushLog('status', `DIY特性「${ab.nameCn}」发动！${this.displayName(mon)} 的防御提升了！`);
      }
    }

    // Lorelei's Aura (switch_freeze_30_and_ice_boost): 30% chance to freeze incoming opponent Pokémon on switch-in!
    if (isSwitchIn && !mon.fainted && !mon.status && !mon.types.includes('Ice')) {
      const foeAuras = this.getSideAuras(foeSide);
      const freezeAura = foeAuras.find(a => a.hooks.some(h => h.type === 'switch_freeze_30_and_ice_boost'));
      if (freezeAura) {
        const roll = rollD100();
        if (roll <= 30) {
          mon.trySetStatus('frz', foe || mon);
          this.pushLog('aura', `气场「${freezeAura.title}」极寒侵袭（D100=${roll}≤30）！刚登场的 ${this.displayName(mon)} 瞬间被冻住了！`);
          this.pushStep({
            kind: 'aura',
            actorSide: foeSide.id === 'p1' ? 'player' : 'opponent',
            targetSide: ownSide.id === 'p1' ? 'player' : 'opponent',
            bannerText: `❄️ 气场「${freezeAura.title}」极寒冻结！`,
            subText: `刚登场的 ${this.displayName(mon)} 被刺骨寒气冻住！`,
          });
        }
      }
    }
  }

  private getSideAuras(side: Side): AuraSpec[] {
    return side.id === 'p1'
      ? getEffectiveAuras([this.config.playerAura])
      : getEffectiveAuras([this.config.opponentAura, this.config.opponentBossAura]);
  }

  private pushLog(kind: BattleLogEntry['kind'], text: string) {
    this.logs.push({
      id: this.nextLogId++,
      turn: Math.max(1, this.battle.turn),
      kind,
      text,
    });
  }

  private syncTrackedHpFromBattle() {
    const p1Act = this.battle.p1.active[0];
    const p2Act = this.battle.p2.active[0];
    this.trackedHp = {
      p1: p1Act?.hp ?? 0,
      p1Max: p1Act?.maxhp ?? 1,
      p2: p2Act?.hp ?? 0,
      p2Max: p2Act?.maxhp ?? 1,
    };
    const nextMap: Record<string, { hp: number; maxHp: number; fainted?: boolean }> = {};
    for (const side of [this.battle.p1, this.battle.p2]) {
      for (const mon of side.pokemon) {
        const meta = this.metaBySim.get(mon);
        if (!meta) continue;
        nextMap[meta.source.uid] = {
          hp: Math.max(0, mon.hp),
          maxHp: Math.max(1, mon.maxhp),
          fainted: Boolean(mon.fainted || mon.hp <= 0),
        };
      }
    }
    this.trackedHpByUid = nextMap;
  }

  private snapshotTrackedHpByUid(): Record<string, { hp: number; maxHp: number; fainted?: boolean }> {
    const copy: Record<string, { hp: number; maxHp: number; fainted?: boolean }> = {};
    for (const [uid, entry] of Object.entries(this.trackedHpByUid)) {
      copy[uid] = { hp: entry.hp, maxHp: entry.maxHp, fainted: entry.fainted };
    }
    return copy;
  }

  private pushStep(step: Omit<BattleTurnStep, 'id' | 'turn'>) {
    const p1Act = this.battle.p1.active[0];
    const p2Act = this.battle.p2.active[0];
    this.currentTurnSteps.push({
      id: this.nextStepId++,
      turn: Math.max(1, this.battle.turn),
      playerHp: step.playerHp ?? p1Act?.hp,
      playerMaxHp: step.playerMaxHp ?? p1Act?.maxhp,
      opponentHp: step.opponentHp ?? p2Act?.hp,
      opponentMaxHp: step.opponentMaxHp ?? p2Act?.maxhp,
      hpByUid: step.hpByUid ?? this.snapshotTrackedHpByUid(),
      ...step,
    });
  }

  private displayName(simMon: SimPokemon): string {
    const meta = this.metaBySim.get(simMon);
    const sp = store.findSpecies(meta?.isDiySpecies ? meta.source.speciesId : simMon.species.id);
    const baseCn = meta?.unofficialMegaApplied?.nameCn || meta?.source.nickname || meta?.diyNameCn || sp?.nameCn || simMon.name;
    const prefix = meta?.source.isPartner ? '搭档' : meta?.source.bossKind === 'totem' ? '霸主' : meta?.source.bossKind === 'alpha' ? '头目' : '';
    return prefix && !baseCn.startsWith(prefix) ? `${prefix}${baseCn}` : baseCn;
  }

  /** Activate Mega / Unofficial Mega / Dynamax / Tera / Z-Move before turn execution */
  private triggerMechanic(side: Side, mon: SimPokemon, mechanic: 'mega' | 'zmove' | 'dynamax' | 'tera', teraType?: string, freeBond = false): string | null {
    const meta = this.metaBySim.get(mon);
    if (!meta) return null;
    const isP1 = side.id === 'p1';
    const used = isP1 ? this.playerMechanicsUsed : this.opponentMechanicsUsed;
    const limit = isP1 ? this.config.playerMechanicsLimit : this.config.opponentMechanicsLimit;
    if (!freeBond && used >= limit) {
      this.pushLog('system', '本场机制次数已耗尽，无法再次发动。');
      return null;
    }
    if (isP1 && !freeBond) {
      const unlocked = getUnlockedMechanicsFromBag(this.bagItems);
      if (!unlocked[mechanic]) {
        const reqNames = { mega: 'Mega手镯/钥石', zmove: 'Z强力手环', dynamax: '极巨腕带', tera: '太晶珠' };
        this.pushLog('system', `背包中尚未拥有【${reqNames[mechanic]}】，无法发动该机制（请在旅途中探索或击败野外异变宝可梦获得）！`);
        return null;
      }
    }

    const auras = this.getSideAuras(side);
    const actorSlotTag = (side.active.indexOf(mon) === 1 ? 1 : 0) as 0 | 1;

    if (mechanic === 'mega') {
      if (meta.isMega || meta.isDynamax || meta.terastallized) {
        this.pushLog('system', `${this.displayName(mon)} 已激活其他形态机制，无法叠加超级进化！`);
        return null;
      }
      const baseId = this.battle.dex.toID(mon.species.baseSpecies);
      const heldId = this.battle.dex.toID(mon.item || meta.source.itemId || '');
      const prefersY =
        heldId.endsWith('itey') || (!heldId.endsWith('itex') && mon.storedStats.spa > mon.storedStats.atk);
      const orderedCandidates = prefersY
        ? [`${baseId}mega`, `${baseId}megay`, `${baseId}megax`]
        : [`${baseId}mega`, `${baseId}megax`, `${baseId}megay`];
      const officialMega = orderedCandidates.map(c => this.battle.dex.species.get(c)).find(s => s.exists);

      meta.isMega = true;
      if (isP1) {
        this.getObservedPlayerIntel(mon).revealedAbility = true;
      }
      if (!freeBond) {
        if (isP1) this.playerMechanicsUsed++;
        else this.opponentMechanicsUsed++;
      }

      if (officialMega) {
        mon.formeChange(officialMega, null, true);
        meta.originalTypes = [...mon.types];
        if (officialMega.abilities['0']) {
          mon.setAbility(officialMega.abilities['0']);
        }
        this.recomputeModdedStats(mon, meta, auras, false);
        const cn = store.findSpecies(officialMega.id)?.nameCn || `超级${this.displayName(mon)}`;
        const mechEntry = `${this.displayName(mon)}·${freeBond ? '羁绊超级进化' : '超级进化'}（${cn}）`;
        if (isP1) this.playerMechanicsLog.push(mechEntry);
        else this.opponentMechanicsLog.push(mechEntry);
        this.pushLog('mechanic', `${freeBond ? '【羁绊超级进化】' : '【超级进化】'}耀眼光芒迸发！${this.displayName(mon)} 进化为 ${cn}（特性：${store.getAbilityCn(mon.ability)}）！`);
        this.pushStep({
          kind: 'mechanic',
          actorSide: isP1 ? 'player' : 'opponent',
          targetSlot: actorSlotTag,
          mechanicType: 'mega',
          switchedMon: this.toActiveMonView(mon, side.pokemon.indexOf(mon), (isP1 ? this.battle.p2 : this.battle.p1).active[0]),
          bannerText: `${freeBond ? '羁绊超级进化' : '超级进化'}！${this.displayName(mon)} → ${cn}`,
          subText: `特性变更：${store.getAbilityCn(mon.ability)} · 战力全面解放`,
        });
        try {
          this.battle.singleEvent('Start', mon.getAbility(), mon.abilityState, mon);
          this.drainSimLogs();
        } catch {}
        this.highlights.push(`${this.displayName(mon)} 发动超级进化`);
      } else {
        const spec = meta.source.unofficialMegaSpec || buildUnofficialMegaSpec(
          store.findSpecies(mon.species.id)?.nameCn || mon.name,
          [...mon.types],
          mon.species.baseStats as StatsBlock,
        );
        meta.unofficialMegaApplied = spec;
        if (!meta.source.isIllegalAbility) {
          mon.setAbility(spec.abilityId);
        }
        this.recomputeModdedStats(mon, meta, auras, false);
        const finalAbCn = store.getAbilityCn(mon.ability);
        const mechEntry = `${this.displayName(mon)}·${freeBond ? '羁绊全民Mega' : '全民超级进化'}（${spec.nameCn}）`;
        if (isP1) this.playerMechanicsLog.push(mechEntry);
        else this.opponentMechanicsLog.push(mechEntry);
        this.pushLog('mechanic', `${freeBond ? '【羁绊·全民Mega】' : '【全民超级进化】'}羁绊共鸣突破物种界限！${this.displayName(mon)} 觉醒为 ${spec.nameCn}（种族+100，特性：${finalAbCn}）！`);
        this.pushStep({
          kind: 'mechanic',
          actorSide: isP1 ? 'player' : 'opponent',
          targetSlot: actorSlotTag,
          mechanicType: 'mega',
          switchedMon: this.toActiveMonView(mon, side.pokemon.indexOf(mon), (isP1 ? this.battle.p2 : this.battle.p1).active[0]),
          bannerText: `${freeBond ? '羁绊全民Mega' : '全民超级进化'}！${spec.nameCn} 觉醒！`,
          subText: `种族值 +100 叠加 · 当前特性：${finalAbCn}`,
        });
        try {
          this.battle.singleEvent('Start', mon.getAbility(), mon.abilityState, mon);
          this.drainSimLogs();
        } catch {}
        this.highlights.push(`${this.displayName(mon)} 觉醒全民 Mega 形态`);
      }
      return 'mega';
    }

    if (mechanic === 'dynamax') {
      if (meta.isDynamax || meta.isMega || meta.terastallized) {
        this.pushLog('system', `${this.displayName(mon)} 已激活其他形态机制，无法叠加极巨化！`);
        return null;
      }
      meta.isDynamax = true;
      meta.dynamaxTurnsLeft = 3;
      const vols = ((mon as any).volatiles || {}) as Record<string, any>;
      for (const vk of ['disable', 'encore', 'taunt', 'torment', 'flinch', 'choicelock']) {
        delete vols[vk];
      }
      if (isP1) this.playerMechanicsUsed++;
      else this.opponentMechanicsUsed++;
      this.recomputeModdedStats(mon, meta, auras, false);
      const mechEntry = `${this.displayName(mon)}·极巨化`;
      if (isP1) this.playerMechanicsLog.push(mechEntry);
      else this.opponentMechanicsLog.push(mechEntry);
      this.pushLog('mechanic', `【极巨化】暗红伽勒尔能量席卷全场！${this.displayName(mon)} 巨大化，HP 翻倍并转化为全套极巨招式（持续 3 回合，免疫畏缩与强制吹飞）！`);
      this.pushStep({
        kind: 'mechanic',
        actorSide: isP1 ? 'player' : 'opponent',
        targetSlot: actorSlotTag,
        mechanicType: 'dynamax',
        playerHp: isP1 ? mon.hp : undefined,
        playerMaxHp: isP1 ? mon.maxhp : undefined,
        opponentHp: !isP1 ? mon.hp : undefined,
        opponentMaxHp: !isP1 ? mon.maxhp : undefined,
        switchedMon: this.toActiveMonView(mon, side.pokemon.indexOf(mon), (isP1 ? this.battle.p2 : this.battle.p1).active[0]),
        bannerText: `极巨化发动！${this.displayName(mon)} 体型暴涨！`,
        subText: `HP ×2（${mon.hp}/${mon.maxhp}）· 招式升华为极巨招式/极巨防壁 · 持续 3 回合`,
      });
      this.highlights.push(`${this.displayName(mon)} 发动极巨化`);
      return 'dynamax';
    }

    if (mechanic === 'tera') {
      if (meta.terastallized || meta.isMega || meta.isDynamax) {
        this.pushLog('system', `${this.displayName(mon)} 已激活其他形态机制，无法叠加太晶化！`);
        return null;
      }
      const chosenType = teraType && TYPE_CN[teraType] ? teraType : (meta.source.teraType || mon.types[0] || 'Normal');
      meta.originalTypes = [...mon.types];
      meta.terastallized = chosenType;
      mon.terastallized = chosenType;
      if (chosenType !== 'Stellar') {
        mon.setType(chosenType);
      }
      if (isP1) this.playerMechanicsUsed++;
      else this.opponentMechanicsUsed++;
      const mechEntry = `${this.displayName(mon)}·太晶化（${TYPE_CN[chosenType] || chosenType}）`;
      if (isP1) this.playerMechanicsLog.push(mechEntry);
      else this.opponentMechanicsLog.push(mechEntry);
      this.pushLog('mechanic', `【太晶化】璀璨太晶宝石绽放！${this.displayName(mon)} 太晶化为【${TYPE_CN[chosenType] || chosenType}】属性（保留原属性 1.5x 本系，同属性太晶 2.0x 本系，低威力太晶招式保底 60 威力）！`);
      this.pushStep({
        kind: 'mechanic',
        actorSide: isP1 ? 'player' : 'opponent',
        targetSlot: actorSlotTag,
        mechanicType: 'tera',
        mechanicTeraType: chosenType,
        switchedMon: this.toActiveMonView(mon, side.pokemon.indexOf(mon), (isP1 ? this.battle.p2 : this.battle.p1).active[0]),
        bannerText: `太晶化！${this.displayName(mon)} 转化为【${TYPE_CN[chosenType] || chosenType}】属性！`,
        subText: `防御面切换为单${TYPE_CN[chosenType] || chosenType}属性 · 保留原属性 STAB · 同系太晶 STAB ×2.0`,
      });
      this.highlights.push(`${this.displayName(mon)} 太晶化为${TYPE_CN[chosenType] || chosenType}属性`);
      return 'tera';
    }

    if (mechanic === 'zmove') {
      if (meta.usedZMove || meta.isDynamax) {
        if (meta.isDynamax) {
          this.pushLog('system', '极巨化状态下无法同时发动 Z 招式！');
        }
        return null;
      }
      meta.usedZMove = true;
      if (isP1) this.playerMechanicsUsed++;
      else this.opponentMechanicsUsed++;
      const mechEntry = `${this.displayName(mon)}·Z招式`;
      if (isP1) this.playerMechanicsLog.push(mechEntry);
      else this.opponentMechanicsLog.push(mechEntry);
      this.pushLog('mechanic', `【Z力量共鸣】全力姿势光芒贯注全身！${this.displayName(mon)} 即将释放必中 Z 招式！`);
      this.pushStep({
        kind: 'mechanic',
        actorSide: isP1 ? 'player' : 'opponent',
        targetSlot: actorSlotTag,
        mechanicType: 'zmove',
        bannerText: `Z 力量全力共鸣！${this.displayName(mon)} 气势解放！`,
        subText: `攻击招式转化为必中属性/专属 Z 招式（穿透守住25%）｜变化招式附加 Z-强化效果`,
      });
      this.highlights.push(`${this.displayName(mon)} 释放全力 Z 招式`);
      return 'zmove';
    }

    return null;
  }

  /** Apply Step B-1 Bond Command before turn execution */
  private applyBondCommand(mon: SimPokemon, cmd: BondCommandType) {
    const meta = this.metaBySim.get(mon);
    if (!meta || meta.bondUsed) return;
    if (meta.source.happiness < 100 && !meta.source.isPartner) {
      this.pushLog('bond', `${this.displayName(mon)} 亲密度不足 100，尚未达到羁绊共鸣条件。`);
      return;
    }

    if (cmd === 'bond_mega') {
      if (meta.source.happiness < 200 && !meta.source.isPartner) {
        this.pushLog('bond', `羁绊 Mega 需要亲密度达到 200 以上！`);
        return;
      }
      meta.bondUsed = true;
      this.triggerMechanic(this.battle.p1, mon, 'mega', undefined, true);
      return;
    }

    if (cmd === 'bond_evolve') {
      const evoCand = getEvolutionCandidates(meta.source, this.bagItems).find(
        c => !c.heldEverstone && c.ready && (c.methodKind === 'level' || c.methodKind === 'friendship' || c.methodKind === 'move'),
      );
      if (!evoCand) {
        this.pushLog('bond', `${this.displayName(mon)} 当前尚未满足临场进化条件！`);
        return;
      }
      const nextSp = store.findSpecies(evoCand.targetSpeciesId);
      const nextDexSp = this.battle.dex.species.get(evoCand.targetSpeciesId);
      if (!nextSp || !nextDexSp.exists) return;

      meta.bondUsed = true;
      const oldName = this.displayName(mon);
      const src = meta.source;
      if (!src.nickname || src.nickname === src.nameCn) {
        src.nickname = undefined;
      }
      src.speciesId = nextSp.id;
      src.speciesNum = nextSp.num;
      src.nameCn = nextSp.nameCn;
      if (nextSp.abilities?.[0]) {
        src.abilityId = nextSp.abilities[0].toLowerCase().replace(/[^a-z0-9]/g, '');
        src.abilityCn = store.getAbilityCn(src.abilityId);
      }
      // Unlock evolution-stage moves into permanent learnedMoves pool
      const unlocked = getNewlyUnlockedLevelUpMoves(nextSp.id, Math.max(0, src.level - 1), src.level);
      if (unlocked.length > 0) {
        const pool = new Set(ensureLearnedMoves(src));
        for (const mv of unlocked) pool.add(mv);
        src.learnedMoves = Array.from(pool);
      }
      // Mutate live Showdown SimPokemon species & types, recompute stats, and surge +35% HP!
      try {
        (mon as any).species = nextDexSp;
        (mon as any).baseSpecies = nextDexSp;
        (mon as any).types = [...nextDexSp.types];
        (mon as any).baseTypes = [...nextDexSp.types];
        mon.setType(nextDexSp.types as any);
      } catch {}
      this.recomputeModdedStats(mon, meta, this.getSideAuras(this.battle.p1), false);
      const surgeHeal = Math.max(1, Math.round(mon.maxhp * 0.35));
      mon.hp = Math.min(mon.maxhp, mon.hp + surgeHeal);
      mon.cureStatus();
      this.battle.boost({ atk: 1, spa: 1, spe: 1 }, mon, mon);
      this.syncTrackedHpFromBattle();

      const newName = this.displayName(mon);
      this.pushLog(
        'bond',
        `【🌟 危急羁绊 · 临场进化！】绝境之中耀眼的进化白光冲天而起！${oldName} 回应训练家的呼唤，当场进化成了 ${newName}（回复 ${surgeHeal} HP 并全攻速+1）！`,
      );
      this.pushStep({
        kind: 'bond',
        actorSide: 'player',
        switchedMon: this.toActiveMonView(mon, this.battle.p1.pokemon.indexOf(mon), this.battle.p2.active[0]),
        bannerText: `🌟 羁绊临场进化！${oldName} ➔ ${newName}！`,
        subText: `白光绽放突破极限！回复 ${surgeHeal} HP、解除异常且物攻/特攻/速度 +1！`,
      });
      this.highlights.push(`${oldName} 在危急关头羁绊临场进化为 ${newName}`);
      return;
    }

    meta.bondUsed = true;
    meta.activeBond = cmd;
    if (cmd === 'dodge') {
      this.battle.boost({ spe: 1, evasion: 1 }, mon, mon);
      this.pushLog('bond', `【羁绊指令 · 快躲开！】「快躲开！」${this.displayName(mon)} 眼神一凛敏捷闪身，本回合必定闪避敌方攻击且速度/闪避+1！`);
      this.pushStep({ kind: 'bond', actorSide: 'player', bannerText: `羁绊指令「快躲开！」`, subText: `${this.displayName(mon)} 速度+1、闪避+1，本回合规避敌方直击！` });
    } else if (cmd === 'standup') {
      this.battle.boost({ atk: 1, spa: 1 }, mon, mon);
      this.pushLog('bond', `【羁绊指令 · 站起来！】「站起来，绝不能在这里倒下！」${this.displayName(mon)} 咬牙稳住身形，攻/特攻+1 且本回合必保 1 点 HP！`);
      this.pushStep({ kind: 'bond', actorSide: 'player', bannerText: `羁绊指令「站起来！」`, subText: `${this.displayName(mon)} 双攻+1，本回合锁定 1 点底线 HP！` });
    } else if (cmd === 'endure') {
      mon.cureStatus();
      this.battle.boost({ def: 1, spd: 1 }, mon, mon);
      const healAmt = Math.max(1, Math.round(mon.maxhp * 0.3));
      mon.hp = Math.min(mon.maxhp, mon.hp + healAmt);
      this.pushLog('bond', `【羁绊指令 · 坚持住！】${this.displayName(mon)} 振作精神，解除异常状态，双防+1 并回复 ${healAmt} 点 HP！`);
      this.pushStep({ kind: 'bond', actorSide: 'player', bannerText: `羁绊指令「坚持住！」`, subText: `解除异常 + 双防+1 + 回复 ${healAmt} 点 HP！` });
    } else if (cmd === 'now') {
      this.pushLog('bond', `【羁绊指令 · 趁现在！】「就是现在，全力上吧！」${this.displayName(mon)} 锁定破绽，本回合必定先手且必定要害命中！`);
      this.pushStep({ kind: 'bond', actorSide: 'player', bannerText: `羁绊指令「趁现在！」`, subText: `${this.displayName(mon)} 锁定先手与要害爆发！` });
    }
    this.highlights.push(`发动羁绊指令「${cmd}」`);
  }

  /** Execute one full player action + opponent AI response (with optional resolved PhysicsVerdict) */
  public submitAction(action: BattlePlayerAction, physicsVerdict?: PhysicsVerdict | null): BattleSnapshot {
    if (action.type === 'toggle_ally_control') {
      this.currentTurnSteps = [];
      if (this.isTagBattle && !this.ended) {
        this.allyAutoControl =
          typeof action.allyAutoControl === 'boolean' ? action.allyAutoControl : !this.allyAutoControl;
        this.pushLog(
          'system',
          this.allyAutoControl
            ? `🤖 已切换为【搭档自主协同】：${this.config.allyName} 将根据战场局势自动配合你的指令出招与换人！`
            : `🎮 已切换为【亲自统筹指挥】：你可以同时为 ${this.config.allyName} 的宝可梦手动选择招式或搭档替补！`,
        );
      }
      return this.getSnapshot();
    }
    if (this.ended) return this.getSnapshot();
    this.currentTurnSteps = [];
    this.turnTempFlags = { p1Z: false, p2Z: false, p1Physics: null, p2Physics: null };
    this.turnMechanicOverrides.clear();
    for (const side of [this.battle.p1, this.battle.p2]) {
      for (const mon of side.pokemon) {
        const m = this.metaBySim.get(mon);
        if (m) m.activeMaxGuardThisTurn = false;
      }
    }

    const p1 = this.battle.p1;
    const p2 = this.battle.p2;
    const p1Act = p1.active[0];
    const p2Act = p2.active[0];
    this.syncTrackedHpFromBattle();

    // Dedicated 2v2 Doubles branch (preserves 100% of singles path untouched below!)
    if (this.effectiveFormat === 'doubles' && action.type !== 'run') {
      return this.submitDoublesAction(action, physicsVerdict);
    }

    // Handle Trainer Battle Shift Mode offer ("Opponent is about to send in X. Will you switch Pokémon?")
    if (this.pendingShiftOffer) {
      const offer = this.pendingShiftOffer;
      this.pendingShiftOffer = null;

      if (
        (action.type === 'shift_switch' || action.type === 'switch') &&
        typeof action.switchIndex === 'number'
      ) {
        const curAct = p1.active[0];
        const target = p1.pokemon[action.switchIndex];
        const foeAuras = this.getSideAuras(p2);
        const trapped =
          curAct?.status === 'tox' &&
          foeAuras.some(a => a.hooks.some(h => h.type === 'poison_toxic_and_trap'));
        if (trapped && curAct) {
          this.pushLog('aura', `剧毒忍法封锁了换人路线，${this.displayName(curAct)} 无法退回精灵球！`);
        } else if (target && target !== curAct && !target.fainted && target.hp > 0) {
          const prevLogLen = this.currentTurnSteps.length;
          let nativeSwitched = false;
          try {
            if (curAct?.status) {
              this.battle.singleEvent('CheckShow', this.battle.dex.abilities.get('naturalcure'), null, curAct);
            }
            nativeSwitched = Boolean((this.battle as any).actions?.switchIn?.(target, 0));
          } catch {
            nativeSwitched = false;
          }
          if (nativeSwitched) {
            this.drainSimLogs();
          }
          if (p1.active[0] !== target) {
            // Safe manual swap fallback (always keep side.pokemon & pokemon.position in sync!)
            const oldIdx = curAct ? p1.pokemon.indexOf(curAct) : 0;
            const newIdx = p1.pokemon.indexOf(target);
            if (curAct) {
              curAct.isActive = false;
              curAct.clearVolatile();
            }
            if (oldIdx >= 0 && newIdx >= 0 && oldIdx !== newIdx) {
              p1.pokemon[oldIdx] = target;
              p1.pokemon[newIdx] = curAct!;
              target.position = oldIdx;
              if (curAct) curAct.position = newIdx;
            } else {
              target.position = 0;
            }
            p1.active[0] = target;
            target.isActive = true;
          }
          const tMeta = this.metaBySim.get(target);
          if (tMeta) {
            tMeta.participated = true;
            tMeta.firstTurnOnField = true;
          }
          this.trackedHp.p1 = target.hp;
          this.trackedHp.p1Max = target.maxhp;
          if (tMeta) {
            this.trackedHpByUid[tMeta.source.uid] = {
              hp: target.hp,
              maxHp: target.maxhp,
              fainted: false,
            };
          }
          const emittedSwitchStep = this.currentTurnSteps
            .slice(prevLogLen)
            .some(s => s.kind === 'switch' && s.actorSide === 'player');
          if (!emittedSwitchStep) {
            const ballId = normalizePokeballId(tMeta?.source.ballId || 'pokeball');
            this.pushLog('system', `回来吧 ${curAct ? this.displayName(curAct) : ''}！去吧，${this.displayName(target)}！`);
            this.pushStep({
              kind: 'switch',
              actorSide: 'player',
              actorSlot: 0,
              actorUid: tMeta?.source.uid,
              isWildEntry: false,
              ballId,
              playerHp: target.hp,
              playerMaxHp: target.maxhp,
              switchedMon: this.toActiveMonView(target, p1.pokemon.indexOf(target), p2.active[0]),
              bannerText: `换上 ${this.displayName(target)}！`,
            });
          }
          this.applyEntryHooks(target, p1, p2, this.getSideAuras(p1), true);
        }
      }

      // Now send in the opponent's announced replacement Pokémon!
      this.executeOpponentReplacementSwitch(offer.nextOppSlot);
      this.ensureSinglesMoveRequestsReady();
      this.checkBattleEnd();
      return this.getSnapshot();
    }

    // Check awaiting forced switch after faint
    if (this.isAwaitingForceSwitch()) {
      if (action.type === 'switch' && typeof action.switchIndex === 'number') {
        const slotNum = action.switchIndex + 1;
        const ok = this.battle.choose('p1', `switch ${slotNum}`);
        if (ok) {
          this.drainSimLogs();
        } else {
          // Manual fallback swap when faint happened outside Showdown (e.g. Move Clash / Solo Turn)
          const target = p1.pokemon[action.switchIndex];
          if (target && !target.fainted && target.hp > 0) {
            let switchedViaActions = false;
            try {
              switchedViaActions = Boolean((this.battle as any).actions?.switchIn?.(target, 0));
            } catch {
              switchedViaActions = false;
            }
            if (switchedViaActions) {
              this.drainSimLogs();
            }
            if (p1.active[0] !== target) {
              const prevAct = p1.active[0];
              const oldIdx = prevAct ? p1.pokemon.indexOf(prevAct) : 0;
              const newIdx = p1.pokemon.indexOf(target);
              if (prevAct) prevAct.isActive = false;
              if (oldIdx >= 0 && newIdx >= 0 && oldIdx !== newIdx) {
                p1.pokemon[oldIdx] = target;
                p1.pokemon[newIdx] = prevAct!;
                target.position = oldIdx;
                if (prevAct) prevAct.position = newIdx;
              } else {
                target.position = 0;
              }
              p1.active[0] = target;
              target.isActive = true;
            }
            const tMeta = this.metaBySim.get(target);
            const tBall = normalizePokeballId(tMeta?.source.ballId || 'pokeball');
            this.pushLog('system', `去吧，${this.displayName(target)}！`);
            this.trackedHp.p1 = target.hp;
            this.trackedHp.p1Max = target.maxhp;
            if (tMeta) {
              this.trackedHpByUid[tMeta.source.uid] = { hp: target.hp, maxHp: target.maxhp, fainted: false };
            }
            this.pushStep({
              kind: 'switch',
              actorSide: 'player',
              actorSlot: 0,
              actorUid: tMeta?.source.uid,
              isWildEntry: false,
              ballId: tBall,
              playerHp: target.hp,
              playerMaxHp: target.maxhp,
              switchedMon: this.toActiveMonView(target, p1.pokemon.indexOf(target), p2.active[0]),
              bannerText: `换上 ${this.displayName(target)}！`,
            });
          }
        }
        const newAct = p1.active[0];
        if (newAct) {
          const m = this.metaBySim.get(newAct);
          if (m) {
            m.participated = true;
            m.firstTurnOnField = true;
          }
          this.applyEntryHooks(newAct, p1, p2, [this.config.playerAura]);
        }
        this.checkBattleEnd();
      }
      return this.getSnapshot();
    }

    // Handle Run (Escape)
    if (action.type === 'run') {
      if (!this.config.canRun) {
        this.pushLog('system', '正式对战中无法逃跑！');
        return this.getSnapshot();
      }
      this.ended = true;
      this.winner = 'escaped';
      this.pushLog('result', '顺利脱离了战斗！');
      this.finalizeBattle('escaped');
      return this.getSnapshot();
    }

    const p1LockState = p1Act && !p1Act.fainted ? this.getMonLockAndSemiState(p1Act) : null;

    // Handle Pokeball Throw (Unified singles & doubles multi-catch handler + 5-stage cinematic)
    if (action.type === 'ball') {
      if (p1LockState?.lockedMoveState) {
        this.pushLog('system', `${this.displayName(p1Act!)} 正处于【${p1LockState.lockedMoveState.moveCn}】跨回合动作锁定中，本回合必须先完成当前动作！`);
        return this.getSnapshot();
      }
      return this.handlePokeballThrow(action, false);
    }

    // Handle Bag Medicine / Status / Revive Item (Unified bug-free handler)
    if (action.type === 'item') {
      if (p1LockState?.lockedMoveState) {
        this.pushLog('system', `${this.displayName(p1Act!)} 正处于【${p1LockState.lockedMoveState.moveCn}】跨回合动作锁定中，本回合必须先完成当前动作！`);
        return this.getSnapshot();
      }
      return this.handleBagItemUse(action, false);
    }

    // 1. Opponent AI locks its action & mechanic FIRST on the pre-turn public state!
    //    This guarantees ZERO input reading & ZERO mechanic/bond peeking.
    const oppDecision = this.planOpponentAction();

    // 2. Normal Move / Switch turn: now reveal & apply player's Bond command & Mechanic
    if (p1Act && action.bond && !p1LockState?.lockedMoveState) {
      this.applyBondCommand(p1Act, action.bond);
    }

    let playerZBoost = false;
    if (
      action.type === 'move' &&
      p1Act &&
      !p1LockState?.lockedMoveState &&
      action.mechanic &&
      action.mechanic !== 'none'
    ) {
      const triggered = this.triggerMechanic(p1, p1Act, action.mechanic, action.teraType);
      if (triggered === 'zmove') playerZBoost = true;
    }

    // Disobedience & Locked-Move check (rule: Lv > commandLevel && happiness < 120; two-turn/rampage/recharge locks to 'move 1')
    let playerChoice = 'default';
    if (p1LockState?.lockedMoveState) {
      if (action.type === 'switch') {
        this.pushLog('status', `${this.displayName(p1Act!)} 正处于【${p1LockState.lockedMoveState.moveCn}】锁定状态，无法中途替换下场！继续执行当前招式！`);
      }
      playerChoice = 'move 1';
    } else if (action.type === 'switch' && typeof action.switchIndex === 'number') {
      // Check Koga aura trap or Showdown trapped volatile (Mean Look / Fire Spin / Shadow Tag)
      const foeAuras = this.getSideAuras(p2);
      const auraTrapped = p1Act?.status === 'tox' && foeAuras.some(a => a.hooks.some(h => h.type === 'poison_toxic_and_trap'));
      if (auraTrapped) {
        this.pushLog('aura', `剧毒忍法封锁了换人路线，${this.displayName(p1Act)} 无法退回精灵球！改由原地迎战！`);
        playerChoice = 'move 1';
      } else if (p1LockState?.trapped) {
        this.pushLog('status', `${this.displayName(p1Act!)} 已被束缚封锁，无法替换下场！`);
        return this.getSnapshot();
      } else {
        playerChoice = `switch ${action.switchIndex + 1}`;
      }
    } else if (action.type === 'move') {
      const p1Meta = p1Act ? this.metaBySim.get(p1Act) : undefined;
      // Card rule: Lv > commandLevel && happiness < 120 -> disobeys and acts on its own
      if (
        p1Act &&
        p1Meta &&
        p1Act.level > this.config.playerCommandLevel &&
        p1Meta.source.happiness < 120 &&
        Math.random() < 0.35
      ) {
        const randMove = Math.floor(Math.random() * Math.max(1, p1Act.moveSlots.length)) + 1;
        this.pushLog('status', `${this.displayName(p1Act)}（Lv.${p1Act.level} > 可命令等级 ${this.config.playerCommandLevel} 且亲密度 ${p1Meta.source.happiness} < 120）没听从指令，按自己的脾气使出了其他招式！`);
        playerChoice = `move ${randMove}`;
      } else {
        playerChoice = `move ${(action.moveIndex ?? 0) + 1}`;
      }
    }

    // 3. Commit opponent's pre-locked mechanic & choice
    const { choice: oppChoice, usedZ: oppZBoost } = this.commitOpponentAction(oppDecision);

    // Record player's turn habit AFTER opponent decision is already locked (zero current-turn input reading!)
    if (!p1LockState?.lockedMoveState) {
      if (playerChoice.startsWith('switch ')) {
        this.recordPlayerHabitTurn({ switched: true });
      } else if (action.type === 'move' && p1Act) {
        const chosenSlotIdx = Math.max(0, (Number(playerChoice.replace('move ', '')) || 1) - 1);
        const chosenMoveId = p1Act.moveSlots[chosenSlotIdx]?.id;
        this.recordPlayerHabitTurn({
          moveId: chosenMoveId,
          usedMechanic: Boolean(action.mechanic && action.mechanic !== 'none'),
        });
      }
    }

    // Snapshot HPs & boosts before Sim resolves turn so our hooks can adjust/post-process cleanly
    const p1PreHp = p1Act?.hp ?? 0;
    const p2PreHp = p2Act?.hp ?? 0;
    this.trackedHp = {
      p1: p1PreHp,
      p1Max: p1Act?.maxhp ?? 1,
      p2: p2PreHp,
      p2Max: p2Act?.maxhp ?? 1,
    };

    // Apply player freeform/preset Physics Verdict if provided on a move turn
    let activePhysics: PhysicsVerdict | null = action.type === 'move' ? (physicsVerdict || null) : null;
    if (activePhysics) {
      if (activePhysics.patternKey) {
        this.playerPhysicsPatternCounts[activePhysics.patternKey] =
          (this.playerPhysicsPatternCounts[activePhysics.patternKey] || 0) + 1;
      }

      const verdictTag = activePhysics.isMoveClash
        ? '触发对波'
        : `D100=${activePhysics.roll}/${activePhysics.threshold}% · ${activePhysics.succeeded ? '成功' : '失误'}${activePhysics.seenThroughPenalty ? ` · 被看穿-${activePhysics.seenThroughPenalty}%` : ''}`;
      this.pushLog('field', `【物理交互·${activePhysics.title}】(${verdictTag}) ${activePhysics.narration}（${activePhysics.reason}）`);
      this.pushStep({
        kind: 'physics',
        actorSide: 'player',
        playerHp: p1PreHp,
        playerMaxHp: p1Act?.maxhp ?? 1,
        opponentHp: p2PreHp,
        opponentMaxHp: p2Act?.maxhp ?? 1,
        bannerText: `🎬 ${activePhysics.title} [${verdictTag}]`,
        subText: `${activePhysics.narration} — ${activePhysics.reason}`,
      });
      // Preserve complete anime narration sentence for post-battle story AI!
      this.highlights.push(
        `【口糊名场面·${activePhysics.succeeded ? '成功' : '受挫'}】「${activePhysics.title}」：${activePhysics.narration}（${activePhysics.reason}）`,
      );

      // Apply stat-stage boosts / debuffs from approved physics maneuver (NO immunity breaking or type override!)
      if (activePhysics.succeeded && !activePhysics.isMoveClash) {
        if (activePhysics.selfBoosts && p1Act && !p1Act.fainted) {
          this.battle.boost(activePhysics.selfBoosts as any, p1Act, p1Act);
          const bTxt = formatBoostsCn(activePhysics.selfBoosts);
          if (bTxt) this.pushLog('status', `【战术能力变动】${this.displayName(p1Act)} ${bTxt}！`);
        }
        if (activePhysics.foeBoosts && p2Act && !p2Act.fainted) {
          this.battle.boost(activePhysics.foeBoosts as any, p2Act, p1Act || p2Act);
          const bTxt = formatBoostsCn(activePhysics.foeBoosts);
          if (bTxt) this.pushLog('status', `【战术能力压制】${this.displayName(p2Act)} ${bTxt}！`);
        }
      }

      if (activePhysics.succeeded && activePhysics.fieldChange && DYNAMIC_FIELDS[activePhysics.fieldChange]) {
        this.field = DYNAMIC_FIELDS[activePhysics.fieldChange];
        this.pushLog('field', `【场地变动】战场环境已被改写为【${this.field.nameCn}】：${this.field.rules.join('；')}`);
        this.pushStep({
          kind: 'field',
          playerHp: p1PreHp,
          playerMaxHp: p1Act?.maxhp ?? 1,
          opponentHp: p2PreHp,
          opponentMaxHp: p2Act?.maxhp ?? 1,
          bannerText: `🌍 场地变动 → ${this.field.nameCn}！`,
          subText: this.field.rules.join('；'),
        });
      }

      // Move Clash ("招式对抗 / 正面对波") direct branch
      if (activePhysics.isMoveClash && p1Act && p2Act && !p1Act.fainted && !p2Act.fainted) {
        const clashed = this.tryExecuteMoveClashTurn(
          p1Act,
          p2Act,
          action.moveIndex ?? 0,
          playerZBoost,
          oppChoice,
          oppZBoost,
          activePhysics,
        );
        if (clashed) {
          this.postTurnProcessing();
          return this.getSnapshot();
        }
        // Fallback to normal exchange if opponent switched or used a status move
        activePhysics = {
          ...activePhysics,
          isMoveClash: false,
          damageMultiplier: 1.1,
          reason: '对手未使出攻击招式，直接转为强攻突进（威力 ×1.10）',
        };
      }
    }

    // Enemy pre-battle generated signature tactics (scaled by opponent tier)
    const enemyPhysEnabled = action.enableEnemyPhysics ?? this.config.enableEnemyPhysics ?? this.enemyTactics.length > 0;
    let oppPhysics: { label: string; dmgMult: number; desc: string } | null = null;
    if (
      enemyPhysEnabled &&
      this.enemyTactics.length > 0 &&
      p2Act &&
      !p2Act.fainted &&
      oppChoice.startsWith('move')
    ) {
      const tactic = pickEnemyTacticForTurn(this.enemyTactics, this.config.aiDifficulty);
      if (tactic) {
        const boostParts: string[] = [];
        if (tactic.selfBoosts && !p2Act.fainted) {
          this.battle.boost(tactic.selfBoosts as any, p2Act, p2Act);
          const b = formatBoostsCn(tactic.selfBoosts);
          if (b) boostParts.push(`自身${b}`);
        }
        if (tactic.foeBoosts && p1Act && !p1Act.fainted) {
          this.battle.boost(tactic.foeBoosts as any, p1Act, p2Act);
          const b = formatBoostsCn(tactic.foeBoosts);
          if (b) boostParts.push(`我方${b}`);
        }
        const effectSummary = `威力×${tactic.dmgMult.toFixed(2)}${boostParts.length > 0 ? `，${boostParts.join('、')}` : ''}`;
        oppPhysics = {
          label: `敌方招牌套路·${tactic.name}`,
          dmgMult: tactic.dmgMult,
          desc: `${tactic.narration}（${effectSummary}）`,
        };
        this.pushLog('field', `【${oppPhysics.label}】${oppPhysics.desc}`);
        this.pushStep({
          kind: 'physics',
          actorSide: 'opponent',
          playerHp: p1PreHp,
          playerMaxHp: p1Act?.maxhp ?? 1,
          opponentHp: p2PreHp,
          opponentMaxHp: p2Act?.maxhp ?? 1,
          bannerText: `⚡ ${tactic.name}`,
          subText: oppPhysics.desc,
        });
        this.highlights.push(`【对手招牌套路】${this.config.opponentName}发动「${tactic.name}」：${tactic.narration}`);
      }
    }

    const extractMoveId = (choice: string, mon?: SimPokemon): string | undefined => {
      if (!mon) return undefined;
      const m = choice.match(/^move\s+(\d+)/i);
      if (!m) return undefined;
      const slot = mon.moveSlots[Number(m[1]) - 1];
      return slot?.id;
    };
    this.turnTempFlags = {
      p1Z: playerZBoost,
      p2Z: oppZBoost,
      p1MoveId: extractMoveId(playerChoice, p1Act),
      p2MoveId: extractMoveId(oppChoice, p2Act),
      p1Physics: activePhysics,
      p2Physics: oppPhysics,
    };
    const p1PreBoosts = p1Act ? { ...p1Act.boosts } : null;
    const p2PreBoosts = p2Act ? { ...p2Act.boosts } : null;

    // Emit explicit speed comparison step before executing turn
    if (p1Act && p2Act) {
      const p1Spe = Math.round(p1Act.storedStats.spe * stageMultiplier(p1Act.boosts.spe) * (this.metaBySim.get(p1Act)?.activeBond === 'now' ? 4 : 1));
      const p2Spe = Math.round(p2Act.storedStats.spe * stageMultiplier(p2Act.boosts.spe));
      const p1Name = this.displayName(p1Act);
      const p2Name = this.displayName(p2Act);
      const p1First = p1Spe >= p2Spe;
      const detail = `${p1Name}(速 ${p1Spe}${p1Act.boosts.spe ? `, ${p1Act.boosts.spe > 0 ? '+' : ''}${p1Act.boosts.spe}阶` : ''}) vs ${p2Name}(速 ${p2Spe}${p2Act.boosts.spe ? `, ${p2Act.boosts.spe > 0 ? '+' : ''}${p2Act.boosts.spe}阶` : ''})`;
      this.lastSpeedComparison = {
        first: p1First ? p1Name : p2Name,
        second: p1First ? p2Name : p1Name,
        detail,
      };
      this.pushStep({
        kind: 'speed_order',
        playerHp: p1PreHp,
        playerMaxHp: p1Act.maxhp,
        opponentHp: p2PreHp,
        opponentMaxHp: p2Act.maxhp,
        bannerText: `行动权判定：${p1First ? p1Name : p2Name} 占得先手！`,
        subText: detail,
      });
    }

    // Temporary pre-turn stat boosts for Z-Move / Dynamax / Tera / Bond 'now' / Misty first-turn speed
    const tempRestore = this.applyPreTurnModifiers(p1Act, p2Act, playerZBoost, oppZBoost, playerChoice, oppChoice);

    // Run authentic @pkmn/sim turn!
    const p1PreActive = p1.active[0];
    const p2PreActive = p2.active[0];
    const ok1 = this.battle.choose('p1', playerChoice);
    if (!ok1) this.battle.choose('p1', 'default');
    const ok2 = this.battle.choose('p2', oppChoice);
    if (!ok2) this.battle.choose('p2', 'default');

    // Restore temporary pre-turn modifiers
    tempRestore();

    // Translate newly emitted Showdown logs into crisp Chinese battle logs
    const turnRawLogs = this.drainSimLogs();

    // Trigger entry hooks (and Lorelei's switch-in freeze aura) on voluntary mid-turn switch-ins!
    if (p1.active[0] && p1.active[0] !== p1PreActive && !p1.active[0].fainted) {
      const m1 = this.metaBySim.get(p1.active[0]);
      if (m1) {
        m1.participated = true;
        m1.firstTurnOnField = true;
      }
      this.applyEntryHooks(p1.active[0], p1, p2, this.getSideAuras(p1), true);
    }
    if (p2.active[0] && p2.active[0] !== p2PreActive && !p2.active[0].fainted) {
      const m2 = this.metaBySim.get(p2.active[0]);
      if (m2) m2.firstTurnOnField = true;
      this.applyEntryHooks(p2.active[0], p2, p1, this.getSideAuras(p2), true);
    }

    // Apply post-hit hooks (Bond dodge/standup, Boss 2/3 & 1/3 Shield, Auras, Dynamic Field)
    this.applyPostTurnModHooks(turnRawLogs, p1PreHp, p2PreHp, p1PreBoosts, p2PreBoosts);

    // Handle opponent fainted in singles: settle EXP first, then offer Shift Mode switch (for trainer battles) or auto-send next!
    if (!this.battle.ended && (p2.activeRequest as any)?.forceSwitch) {
      for (const foe of p2.pokemon) {
        if (foe.fainted) this.settleExpForDefeated(foe);
      }
      const nextSlot = this.pickBestSwitchSlot(p2, p1.active[0]);
      if (nextSlot !== null) {
        if (this.canOfferTrainerShiftSwitch()) {
          const nextOpp = p2.pokemon[nextSlot];
          const nextName = nextOpp ? this.displayName(nextOpp) : '下一只宝可梦';
          this.pendingShiftOffer = { nextOppSlot: nextSlot, nextOppNameCn: nextName };
          this.pushLog('system', `${this.config.opponentName} 即将派出 ${nextName}！是否要更换我方宝可梦？`);
          this.pushStep({
            kind: 'status',
            actorSide: 'opponent',
            bannerText: `${this.config.opponentName} 即将派出 ${nextName}！`,
            subText: '可免费更换我方出战宝可梦，或继续迎战',
          });
          this.postTurnProcessing();
          return this.getSnapshot();
        }
        this.executeOpponentReplacementSwitch(nextSlot);
      }
    }

    this.postTurnProcessing();
    return this.getSnapshot();
  }

  private canOfferTrainerShiftSwitch(): boolean {
    if (this.ended || this.effectiveFormat !== 'singles') return false;
    if (this.config.kind === 'wild' || this.config.kind === 'boss_legendary') return false;
    const p1 = this.battle.p1;
    const p1Act = p1.active[0];
    if (!p1Act || p1Act.fainted || p1Act.hp <= 0) return false;
    // Must not also be awaiting player's own forceSwitch
    if (this.isAwaitingForceSwitch()) return false;
    // Check if player has at least 1 alive reserve Pokémon on bench
    return p1.pokemon.some(m => m && m !== p1Act && !m.fainted && m.hp > 0);
  }

  private executeOpponentReplacementSwitch(nextSlot: number) {
    const p1 = this.battle.p1;
    const p2 = this.battle.p2;
    const prevSteps = this.currentTurnSteps.length;
    const choseOk = (p2.activeRequest as any)?.forceSwitch
      ? this.battle.choose('p2', `switch ${nextSlot + 1}`)
      : false;
    if (choseOk) {
      this.drainSimLogs();
    } else {
      const nextOpp = p2.pokemon[nextSlot];
      if (nextOpp && !nextOpp.fainted && nextOpp.hp > 0) {
        let switchedViaActions = false;
        try {
          switchedViaActions = Boolean((this.battle as any).actions?.switchIn?.(nextOpp, 0));
        } catch {
          switchedViaActions = false;
        }
        if (switchedViaActions) {
          this.drainSimLogs();
        }
        if (p2.active[0] !== nextOpp) {
          const prevOpp = p2.active[0];
          const oldIdx = prevOpp ? p2.pokemon.indexOf(prevOpp) : 0;
          const newIdx = p2.pokemon.indexOf(nextOpp);
          if (prevOpp) prevOpp.isActive = false;
          if (oldIdx >= 0 && newIdx >= 0 && oldIdx !== newIdx) {
            p2.pokemon[oldIdx] = nextOpp;
            p2.pokemon[newIdx] = prevOpp!;
            nextOpp.position = oldIdx;
            if (prevOpp) prevOpp.position = newIdx;
          } else {
            nextOpp.position = 0;
          }
          p2.active[0] = nextOpp;
          nextOpp.isActive = true;
        }
      }
    }
    const newOpp = p2.active[0];
    if (newOpp && !newOpp.fainted) {
      const m = this.metaBySim.get(newOpp);
      if (m) {
        m.firstTurnOnField = true;
        this.trackedHpByUid[m.source.uid] = { hp: newOpp.hp, maxHp: newOpp.maxhp, fainted: false };
      }
      this.trackedHp.p2 = newOpp.hp;
      this.trackedHp.p2Max = newOpp.maxhp;
      const emitted = this.currentTurnSteps
        .slice(prevSteps)
        .some(s => s.kind === 'switch' && s.actorSide === 'opponent');
      if (!emitted) {
        const isWild = this.config.kind === 'wild' || this.config.kind === 'boss_legendary';
        const bId = normalizePokeballId(m?.source.ballId || 'pokeball');
        this.pushLog('system', `${this.config.opponentName} 派出了 ${this.displayName(newOpp)}！`);
        this.pushStep({
          kind: 'switch',
          actorSide: 'opponent',
          actorSlot: 0,
          actorUid: m?.source.uid,
          isWildEntry: isWild,
          ballId: isWild ? undefined : bId,
          opponentHp: newOpp.hp,
          opponentMaxHp: newOpp.maxhp,
          switchedMon: this.toActiveMonView(newOpp, p2.pokemon.indexOf(newOpp), p1.active[0]),
          bannerText: `${this.config.opponentName} 派出了 ${this.displayName(newOpp)}！`,
        });
      }
      this.applyEntryHooks(newOpp, p2, p1, this.getSideAuras(p2));
    }
  }

  private buildMoveRequestSlotForMon(actMon: SimPokemon) {
    if ((actMon as any).volatiles?.['mustrecharge']) {
      return {
        moves: [{ move: 'Recharge', id: 'recharge' }],
        trapped: true,
      };
    }
    const rawLocked =
      (typeof (actMon as any).getLockedMove === 'function' ? (actMon as any).getLockedMove() : null) ||
      (actMon as any).volatiles?.['twoturnmove']?.move ||
      (actMon as any).volatiles?.['lockedmove']?.move;
    if (rawLocked) {
      const mv = this.battle.dex.moves.get(rawLocked);
      return {
        moves: [{ move: mv.name || String(rawLocked), id: mv.id || this.battle.dex.toID(rawLocked) }],
        trapped: true,
      };
    }
    return {
      moves: actMon.moveSlots.map(ms => ({
        move: ms.move,
        id: ms.id,
        pp: ms.pp,
        maxpp: ms.maxpp,
        target: ms.target,
        disabled: Boolean(ms.disabled),
      })),
    };
  }

  private getMonLockAndSemiState(mon: SimPokemon): {
    semiInvulnerable?: ActiveMonView['semiInvulnerable'];
    lockedMoveState?: ActiveMonView['lockedMoveState'];
    trapped: boolean;
  } {
    const vols = ((mon as any).volatiles || {}) as Record<string, any>;
    let semiInvulnerable: ActiveMonView['semiInvulnerable'];
    if (vols['dig']) semiInvulnerable = 'underground';
    else if (vols['fly'] || vols['bounce'] || vols['skydrop']) semiInvulnerable = 'sky';
    else if (vols['dive']) semiInvulnerable = 'water';
    else if (vols['phantomforce'] || vols['shadowforce']) semiInvulnerable = 'shadow';

    const activeSlotIdx = mon.side ? mon.side.active.indexOf(mon) : -1;
    const reqSlot =
      activeSlotIdx >= 0 ? (mon.side.activeRequest as any)?.active?.[activeSlotIdx] : undefined;
    const reqMoves = Array.isArray(reqSlot?.moves) ? reqSlot.moves : [];

    let lockedMoveState: ActiveMonView['lockedMoveState'];
    if (
      vols['mustrecharge'] ||
      (reqMoves.length === 1 && reqMoves[0]?.id === 'recharge')
    ) {
      lockedMoveState = {
        moveId: 'recharge',
        moveCn: '反作用力僵直',
        kind: 'recharge',
      };
    } else {
      const rawLocked =
        (typeof (mon as any).getLockedMove === 'function' ? (mon as any).getLockedMove() : null) ||
        vols['twoturnmove']?.move ||
        vols['lockedmove']?.move ||
        (reqSlot?.trapped && reqMoves.length === 1 ? reqMoves[0]?.id : null);
      if (rawLocked) {
        const mvId = this.battle.dex.toID(rawLocked);
        const meta = this.metaBySim.get(mon);
        const diyMove = meta?.diyMovesByProxy?.[mvId];
        const moveCn = diyMove?.nameCn || store.getMoveCn(mvId);
        const kind: NonNullable<ActiveMonView['lockedMoveState']>['kind'] = semiInvulnerable
          ? 'semi_invulnerable'
          : vols['twoturnmove']
            ? 'charging'
            : 'rampage';
        lockedMoveState = { moveId: diyMove?.id || mvId, moveCn, kind };
      }
    }

    const foeSide = mon.side?.id === 'p1' ? this.battle.p2 : this.battle.p1;
    const foeAuras = foeSide ? this.getSideAuras(foeSide) : [];
    const kogaTrapped =
      mon.status === 'tox' && foeAuras.some(a => a.hooks.some(h => h.type === 'poison_toxic_and_trap'));
    const trapped = Boolean(
      lockedMoveState ||
      reqSlot?.trapped ||
      reqSlot?.maybeTrapped ||
      (mon as any).trapped ||
      kogaTrapped,
    );

    return { semiInvulnerable, lockedMoveState, trapped };
  }

  private ensureSinglesMoveRequestsReady() {
    if (this.ended || this.battle.ended || this.effectiveFormat !== 'singles') return;
    for (const side of [this.battle.p1, this.battle.p2]) {
      const actMon = side.active[0];
      if (!actMon || actMon.fainted) continue;
      const req = side.activeRequest as any;
      if (!req || req.forceSwitch || req.wait || !Array.isArray(req.active)) {
        (side as any).activeRequest = {
          active: [this.buildMoveRequestSlotForMon(actMon)],
          side: side.getRequestData(),
          rqid: (this.battle as any).rqid,
        };
        side.clearChoice();
      }
    }
    if ((this.battle as any).requestState !== 'move') {
      (this.battle as any).requestState = 'move';
    }
  }

  /** Temporarily swap a SimPokemon's moveSlot + activeRequest move entry for 1 turn (Z-Move / Max Move / Max Guard / Tera Blast) */
  private swapTempMoveSlotForTurn(
    mon: SimPokemon,
    slotIdx: number,
    newMoveId: string,
    restores: (() => void)[],
  ) {
    if (slotIdx < 0 || slotIdx >= mon.moveSlots.length) return;
    const dexMv = this.battle.dex.moves.get(newMoveId);
    if (!dexMv.exists) return;
    const origSlot = { ...mon.moveSlots[slotIdx] };
    mon.moveSlots[slotIdx] = {
      ...origSlot,
      move: dexMv.name,
      id: dexMv.id,
      target: dexMv.target,
      disabled: false,
    };
    const activeIdx = mon.side.active.indexOf(mon);
    const reqActiveSlot = (mon.side.activeRequest as any)?.active?.[activeIdx];
    const reqMoveObj = reqActiveSlot?.moves?.[slotIdx];
    const origReqMove = reqMoveObj ? { ...reqMoveObj } : null;
    if (reqMoveObj) {
      reqMoveObj.move = dexMv.name;
      reqMoveObj.id = dexMv.id;
      reqMoveObj.target = dexMv.target;
      reqMoveObj.disabled = false;
    }
    restores.push(() => {
      mon.moveSlots[slotIdx] = {
        ...origSlot,
        pp: Math.max(0, origSlot.pp - 1),
      };
      if (reqMoveObj && origReqMove) {
        Object.assign(reqMoveObj, origReqMove);
      }
    });
  }

  /** Pick a single-target 100%-accurate no-side-effect proxy move that is NEVER immune against `targetMon` */
  private pickSureHitSingleTurnProxyMove(
    category: 'Physical' | 'Special',
    targetMon?: SimPokemon,
  ): { id: string; basePower: number; type: string } {
    if (category === 'Physical') {
      // Smart Strike (Steel, 70 BP, accuracy: true) has 0 type immunities across all 18 Pokémon types!
      return { id: 'smartstrike', basePower: 70, type: 'Steel' };
    }
    const targetAb = (targetMon?.ability || '').toLowerCase();
    const targetTypes = targetMon?.types || ['Normal'];
    // Magical Leaf (Grass, 60 BP, accuracy: true) has 0 type immunities unless target has Sap Sipper!
    if (targetAb !== 'sapsipper' && getTypeEffectiveness('Grass', targetTypes) > 0) {
      return { id: 'magicalleaf', basePower: 60, type: 'Grass' };
    }
    // Fallback to Aura Sphere (Fighting, 80 BP, accuracy: true) when not Ghost/Bulletproof
    if (targetAb !== 'bulletproof' && getTypeEffectiveness('Fighting', targetTypes) > 0) {
      return { id: 'aurasphere', basePower: 80, type: 'Fighting' };
    }
    // Fallback to Shock Wave (Electric, 60 BP, accuracy: true)
    return { id: 'shockwave', basePower: 60, type: 'Electric' };
  }

  /**
   * Apply authentic Gen 7 Z-Moves (Z-Attack conversion + Z-Status pre-boosts + Exclusive Z-Moves),
   * Gen 8 Max Moves / Max Guard, and Gen 9 Terastallization STAB / Tera Blast rules for one actor!
   */
  private applyActorMechanicPreTurnRules(params: {
    act: SimPokemon;
    meta: MonMeta;
    foe?: SimPokemon;
    chosenSlotIdx: number;
    isZ: boolean;
    boostTemp: (mon: SimPokemon | undefined, factor: number, speedFactor?: number) => void;
    restores: (() => void)[];
  }) {
    const { act, meta, foe, chosenSlotIdx, isZ, boostTemp, restores } = params;
    if (chosenSlotIdx < 0 || chosenSlotIdx >= act.moveSlots.length) return;

    const rawSlot = act.moveSlots[chosenSlotIdx];
    const diyMove = meta.diyMovesBySlot?.[chosenSlotIdx] || meta.diyMovesByProxy?.[rawSlot.id];
    const dexMove = this.battle.dex.moves.get(rawSlot.id);
    const rawMoveId = diyMove?.id || dexMove.id;
    const rawNameCn = diyMove?.nameCn || store.getMoveCn(dexMove.id);
    let effMoveType = diyMove?.type || dexMove.type || 'Normal';
    let effCategory: 'Physical' | 'Special' | 'Status' = (diyMove?.category || dexMove.category || 'Physical') as any;
    const rawBp = diyMove ? diyMove.basePower : dexMove.basePower || 0;

    // Gen 9 Tera Blast (`terablast`): changes type to Terastallized type and uses higher of effective Atk / SpA!
    if (rawMoveId === 'terablast' && meta.terastallized) {
      effMoveType = meta.terastallized === 'Stellar' ? (meta.originalTypes[0] || 'Normal') : meta.terastallized;
      const effAtk = act.storedStats.atk * stageMultiplier(act.boosts.atk);
      const effSpa = act.storedStats.spa * stageMultiplier(act.boosts.spa);
      effCategory = effAtk > effSpa ? 'Physical' : 'Special';
    }

    const computeTrueStab = (mType: string): number => {
      const hasOrig = meta.originalTypes.includes(mType);
      const hasTera = Boolean(meta.terastallized && meta.terastallized === mType);
      const isAdapt = act.ability === 'adaptability';
      if (hasOrig && hasTera) return isAdapt ? 2.25 : 2.0;
      if (hasOrig || hasTera) return isAdapt ? 2.0 : 1.5;
      return 1.0;
    };

    const foeMeta = foe ? this.metaBySim.get(foe) : undefined;
    const foeDefTypes = foe
      ? foeMeta?.terastallized && foeMeta.terastallized !== 'Stellar'
        ? [foeMeta.terastallized]
        : foe.types
      : ['Normal'];

    // ==================== 1. GEN 7 Z-MOVE ====================
    if (isZ) {
      const zSpec = resolveZMovePreview({
        speciesId: meta.source.speciesId,
        moveId: rawMoveId,
        moveNameCn: rawNameCn,
        moveType: effMoveType,
        category: effCategory,
        basePower: rawBp,
      });

      const isP1 = act.side.id === 'p1';
      const actorSide: 'player' | 'opponent' = isP1 ? 'player' : 'opponent';
      const actorSlotIdx = (act.side.active.indexOf(act) === 1 ? 1 : 0) as 0 | 1;

      if (zSpec.category === 'Status') {
        // Exclusive Eevee Extreme Evoboost!
        if (zSpec.exclusiveAfterEffect === 'eevee_evoboost_2') {
          this.battle.boost({ atk: 2, def: 2, spa: 2, spd: 2, spe: 2 }, act, act);
          const msg = `🌈【专属Z招式 · 九彩升华齐聚顶】九系进化光辉齐聚！${this.displayName(act)} 的攻、防、特攻、特防、速度全部大幅提升了 +2 阶！`;
          this.pushLog('mechanic', msg);
          this.pushStep({
            kind: 'move_announce',
            actorSide,
            actorSlot: actorSlotIdx,
            actorUid: meta.source.uid,
            moveId: rawMoveId,
            moveNameCn: zSpec.nameCn,
            moveType: 'Normal',
            moveCategory: 'Status',
            isZMove: true,
            statDirection: 'up',
            bannerText: `${this.displayName(act)} 释放了专属Z招式【${zSpec.nameCn}】！`,
            subText: '攻击 · 防御 · 特攻 · 特防 · 速度 全能力 +2 阶！',
          });
          this.turnMechanicOverrides.set(act, {
            origMoveId: rawMoveId,
            displayNameCn: zSpec.nameCn,
            moveType: 'Normal',
            category: 'Status',
            basePower: 0,
            isZMove: true,
            suppressMoveAnnounce: true,
            zPreview: zSpec,
          });
          this.swapTempMoveSlotForTurn(act, chosenSlotIdx, 'splash', restores);
          return;
        }

        // Standard Gen 7 Z-Status pre-move power bonus!
        const zSt = zSpec.zStatusEffect;
        if (zSt) {
          if (zSt.kind === 'heal_full') {
            act.hp = act.maxhp;
            this.trackedHpByUid[meta.source.uid] = { hp: act.hp, maxHp: act.maxhp, fainted: false };
            if (actorSlotIdx === 0) {
              if (isP1) this.trackedHp.p1 = act.hp;
              else this.trackedHp.p2 = act.hp;
            }
            this.pushLog('mechanic', `✨【${zSpec.nameCn}】Z力量涌入体内，${this.displayName(act)} 在行动前完全恢复了全部 HP！`);
          } else if (zSt.kind === 'clear_negative') {
            this.clearNegativeBoosts(act);
            this.pushLog('mechanic', `✨【${zSpec.nameCn}】Z力量洗净了负面干扰，${this.displayName(act)} 下降的能力全部复原了！`);
          } else if ((zSt.kind === 'omni_plus_one' || zSt.kind === 'boost') && zSt.boosts) {
            this.battle.boost(zSt.boosts as any, act, act);
            this.pushLog('mechanic', `✨【${zSpec.nameCn}】${zSt.descCn}`);
          } else if (zSt.kind === 'crit_focus') {
            act.addVolatile('focusenergy' as any);
            this.pushLog('mechanic', `✨【${zSpec.nameCn}】${this.displayName(act)} 进入聚气状态，击中要害率大幅提升！`);
          }
        }
        this.turnMechanicOverrides.set(act, {
          origMoveId: rawMoveId,
          displayNameCn: zSpec.nameCn,
          moveType: effMoveType,
          category: 'Status',
          basePower: 0,
          isZMove: true,
          zPreview: zSpec,
        });
        return;
      }

      // Attacking Z-Move: guaranteed hit, single-turn (no charge/recharge/recoil), authentic Z-Power!
      const trueEff = foe ? getTypeEffectiveness(zSpec.type, foeDefTypes) : 1;
      this.turnMechanicOverrides.set(act, {
        origMoveId: rawMoveId,
        displayNameCn: zSpec.nameCn,
        moveType: zSpec.type,
        category: zSpec.category,
        basePower: zSpec.zPower,
        isZMove: true,
        zPreview: zSpec,
      });

      if (zSpec.exclusiveAfterEffect === 'high_crit') {
        act.addVolatile('focusenergy' as any);
      }

      if (trueEff > 0) {
        const proxy = this.pickSureHitSingleTurnProxyMove(zSpec.category, foe);
        this.swapTempMoveSlotForTurn(act, chosenSlotIdx, proxy.id, restores);
        const proxyStab = act.hasType(proxy.type) ? (act.ability === 'adaptability' ? 2.0 : 1.5) : 1.0;
        const proxyEff = Math.max(0.25, foe ? getTypeEffectiveness(proxy.type, foeDefTypes) : 1);
        const trueStab = computeTrueStab(zSpec.type);
        const scaleRatio = Math.min(8, Math.max(0.2, (zSpec.zPower / proxy.basePower) * (trueStab / proxyStab) * (trueEff / proxyEff)));
        boostTemp(act, scaleRatio, 1);
      }
      return;
    }

    // ==================== 2. GEN 8 DYNAMAX / MAX MOVES ====================
    if (meta.isDynamax) {
      // Dynamax passive immunity to Flinch & Disable/Taunt/Encore
      const vols = ((act as any).volatiles || {}) as Record<string, any>;
      delete vols['flinch'];

      const maxSpec = resolveMaxMovePreview({
        speciesId: meta.source.speciesId,
        moveType: effMoveType,
        category: effCategory,
        basePower: rawBp,
      });

      if (maxSpec.isMaxGuard) {
        meta.activeMaxGuardThisTurn = true;
        this.turnMechanicOverrides.set(act, {
          origMoveId: rawMoveId,
          displayNameCn: '极巨防壁',
          moveType: 'Normal',
          category: 'Status',
          basePower: 0,
          isMaxMove: true,
          isMaxGuard: true,
          maxPreview: maxSpec,
        });
        this.swapTempMoveSlotForTurn(act, chosenSlotIdx, 'protect', restores);
        return;
      }

      const trueEff = foe ? getTypeEffectiveness(maxSpec.type, foeDefTypes) : 1;
      this.turnMechanicOverrides.set(act, {
        origMoveId: rawMoveId,
        displayNameCn: maxSpec.nameCn,
        moveType: maxSpec.type,
        category: maxSpec.category,
        basePower: maxSpec.maxPower,
        isMaxMove: true,
        maxPreview: maxSpec,
      });

      if (trueEff > 0) {
        const proxy = this.pickSureHitSingleTurnProxyMove(
          maxSpec.category === 'Special' ? 'Special' : 'Physical',
          foe,
        );
        this.swapTempMoveSlotForTurn(act, chosenSlotIdx, proxy.id, restores);
        const proxyStab = act.hasType(proxy.type) ? (act.ability === 'adaptability' ? 2.0 : 1.5) : 1.0;
        const proxyEff = Math.max(0.25, foe ? getTypeEffectiveness(proxy.type, foeDefTypes) : 1);
        const trueStab = computeTrueStab(maxSpec.type);
        const scaleRatio = Math.min(8, Math.max(0.2, (maxSpec.maxPower / proxy.basePower) * (trueStab / proxyStab) * (trueEff / proxyEff)));
        boostTemp(act, scaleRatio, 1);
      }
      return;
    }

    // ==================== 3. GEN 9 TERASTALLIZATION STAB & TERA BLAST ====================
    if (meta.terastallized && effCategory !== 'Status') {
      if (rawMoveId === 'terablast') {
        this.turnMechanicOverrides.set(act, {
          origMoveId: rawMoveId,
          displayNameCn: `太晶爆发·${TYPE_CN[effMoveType] || effMoveType}`,
          moveType: effMoveType,
          category: effCategory,
          basePower: 80,
        });
        const trueEff = foe ? getTypeEffectiveness(effMoveType, foeDefTypes) : 1;
        if (trueEff > 0) {
          const proxy = this.pickSureHitSingleTurnProxyMove(effCategory, foe);
          this.swapTempMoveSlotForTurn(act, chosenSlotIdx, proxy.id, restores);
          const proxyStab = act.hasType(proxy.type) ? (act.ability === 'adaptability' ? 2.0 : 1.5) : 1.0;
          const proxyEff = Math.max(0.25, foe ? getTypeEffectiveness(proxy.type, foeDefTypes) : 1);
          const trueStab = computeTrueStab(effMoveType);
          const scaleRatio = Math.min(6, Math.max(0.2, (80 / proxy.basePower) * (trueStab / proxyStab) * (trueEff / proxyEff)));
          boostTemp(act, scaleRatio, 1);
        }
        return;
      }

      // Compensate Showdown's single-type `setType` so original STAB (1.5x), matching Tera STAB (2.0x / 2.25x Adaptability),
      // and <60 BP Tera-type floor (60 BP) match canonical Gen 9 rules!
      const hasOrig = meta.originalTypes.includes(effMoveType);
      const matchesTera = meta.terastallized === effMoveType || meta.terastallized === 'Stellar';
      const isAdapt = act.ability === 'adaptability';
      let teraFactor = 1.0;

      if (hasOrig && !matchesTera && !act.hasType(effMoveType)) {
        // Retained original STAB!
        teraFactor *= 1.5;
      } else if (hasOrig && matchesTera && act.hasType(effMoveType)) {
        // Upgrade Showdown's 1.5x (or 2.0x Adaptability) to 2.0x (or 2.25x Adaptability)!
        teraFactor *= isAdapt ? 2.25 / 2.0 : 2.0 / 1.5;
      }

      // Gen 9 <60 BP Tera-type floor (excludes priority > 0 and multi-hit moves)
      if (
        matchesTera &&
        rawBp > 0 &&
        rawBp < 60 &&
        (dexMove.priority || 0) <= 0 &&
        !dexMove.multihit
      ) {
        teraFactor *= 60 / rawBp;
      }

      if (Math.abs(teraFactor - 1) > 0.01) {
        boostTemp(act, teraFactor, 1);
      }
    }
  }

  /** Trigger post-hit Exclusive Z-Move secondary effects & Gen 8 Max Move / G-Max battlefield effects */
  private applyMechanicMoveAfterEffects(
    atkMon: SimPokemon | undefined,
    defMon: SimPokemon | undefined,
    override: TurnMechanicMoveOverride | undefined,
  ) {
    if (!atkMon || !override || override.afterEffectApplied || atkMon.fainted) return;
    override.afterEffectApplied = true;
    const ownSide = atkMon.side;
    const foeSide = ownSide.id === 'p1' ? this.battle.p2 : this.battle.p1;
    const ownLabel = ownSide.id === 'p1' ? '我方' : '敌方';
    const foeLabel = ownSide.id === 'p1' ? '敌方' : '我方';

    // Exclusive Z-Move after-effects
    if (override.isZMove && override.zPreview?.exclusiveAfterEffect) {
      const eff = override.zPreview.exclusiveAfterEffect;
      if (eff === 'paralyze_target' && defMon && !defMon.fainted && !defMon.status) {
        if (defMon.trySetStatus('par', atkMon)) {
          this.pushLog('status', `⚡【驾雷驭电戏冲浪】高压电浪余波使 ${this.displayName(defMon)} 陷入了麻痹！`);
        }
      } else if (eff === 'psychic_terrain') {
        this.battle.field.setTerrain('psychicterrain' as any, atkMon);
        this.pushLog('field', `🔮【起源超新星大爆炸】浩瀚精神能量铺满地面，展开了【精神场地】！`);
      } else if (eff === 'clear_terrain' && this.battle.field.terrain) {
        this.battle.field.clearTerrain();
        this.pushLog('field', `🪨【狼啸石牙飓风暴】狂暴岩刃彻底粉碎了场上的领域场地！`);
      } else if (eff === 'omni_boost_1') {
        this.battle.boost({ atk: 1, def: 1, spa: 1, spd: 1, spe: 1 }, atkMon, atkMon);
        this.pushLog('mechanic', `🔥【炽魂热舞烈音爆】战舞轰鸣！${this.displayName(atkMon)} 的攻、防、特攻、特防、速度全能力提升了 +1 阶！`);
      } else if (eff === 'tapu_75_percent_current_hp' && defMon && !defMon.fainted && defMon.hp > 1) {
        const targetRemain = Math.max(1, Math.floor(defMon.hp * 0.25));
        if (defMon.hp > targetRemain) {
          defMon.hp = targetRemain;
          const dMeta = this.metaBySim.get(defMon);
          if (dMeta) {
            this.trackedHpByUid[dMeta.source.uid] = { hp: defMon.hp, maxHp: defMon.maxhp, fainted: false };
          }
          if (defMon === this.battle.p1.active[0]) this.trackedHp.p1 = defMon.hp;
          if (defMon === this.battle.p2.active[0]) this.trackedHp.p2 = defMon.hp;
          this.pushLog('mechanic', `🗿【巨人卫士·阿罗拉】守护神巨像重锤大地，将 ${this.displayName(defMon)} 的剩余体力削减了 75%！`);
        }
      }
    }

    // Gen 8 Max Move & G-Max Move battlefield after-effects
    if (override.isMaxMove && !override.isMaxGuard && override.maxPreview) {
      const mp = override.maxPreview;
      if (mp.isGmax && mp.gmaxSpec) {
        const gk = mp.gmaxSpec.gmaxBonusKind;
        if (gk === 'aurora_veil' && !ownSide.sideConditions['auroraveil']) {
          ownSide.addSideCondition('auroraveil' as any);
          this.pushLog('field', `❄️【${mp.nameCn}】极光垂落，为${ownLabel}铺开了【极光幕】！`);
        } else if (gk === 'stealth_rock' && !foeSide.sideConditions['stealthrock']) {
          foeSide.addSideCondition('stealthrock' as any);
          this.pushLog('field', `🪨【${mp.nameCn}】飞溅的岩块悬浮在${foeLabel}周围，布下了【隐形岩】！`);
        } else if (gk === 'paralyze_foes') {
          for (const f of foeSide.active) {
            if (f && !f.fainted && !f.status) {
              if (f.trySetStatus('par', atkMon)) {
                this.pushLog('status', `⚡【${mp.nameCn}】万雷奔涌使 ${this.displayName(f)} 陷入了麻痹！`);
              }
            }
          }
        } else if (gk === 'crit_focus') {
          for (const a of ownSide.active) {
            if (a && !a.fainted) a.addVolatile('focusenergy' as any);
          }
          this.pushLog('status', `🥊【${mp.nameCn}】${ownLabel}全员斗志沸腾，击中要害率大幅提升！`);
        } else if (gk === 'wildfire_dot' && defMon && !defMon.fainted && defMon.hp > 1) {
          const splashDmg = Math.max(1, Math.floor(defMon.maxhp / 6));
          defMon.hp = Math.max(1, defMon.hp - splashDmg);
          const dMeta = this.metaBySim.get(defMon);
          if (dMeta) this.trackedHpByUid[dMeta.source.uid] = { hp: defMon.hp, maxHp: defMon.maxhp, fainted: false };
          if (defMon === this.battle.p1.active[0]) this.trackedHp.p1 = defMon.hp;
          if (defMon === this.battle.p2.active[0]) this.trackedHp.p2 = defMon.hp;
          this.pushLog('damage', `🔥【${mp.nameCn}】超极巨元素余波席卷，额外对 ${this.displayName(defMon)} 造成了 ${splashDmg} 点追伤！`);
        }
      }

      const fs = mp.fieldSpec;
      if (fs && !mp.isGmax) {
        if (fs.effectKind === 'weather' && fs.weatherId) {
          const wId = fs.weatherId.toLowerCase();
          this.battle.field.setWeather(wId as any, atkMon);
          this.pushLog('field', `🌩️【${mp.nameCn}】极巨能量改写天象，天气变为【${WEATHER_CN[fs.weatherId] || fs.weatherId}】！`);
        } else if (fs.effectKind === 'terrain' && fs.terrainId) {
          this.battle.field.setTerrain(fs.terrainId as any, atkMon);
          this.pushLog('field', `✨【${mp.nameCn}】极巨能量浸润大地，展开了【${TERRAIN_CN[fs.terrainId] || fs.terrainId}】！`);
        } else if (fs.effectKind === 'ally_boost' && fs.stat) {
          for (const a of ownSide.active) {
            if (a && !a.fainted) this.battle.boost({ [fs.stat]: 1 } as any, a, atkMon);
          }
          this.pushLog('status', `⬆️【${mp.nameCn}】极巨余波鼓舞了${ownLabel}全员（${EV_STAT_LABEL_CN[fs.stat]} +1 阶）！`);
        } else if (fs.effectKind === 'foe_unboost' && fs.stat) {
          for (const f of foeSide.active) {
            if (f && !f.fainted) this.battle.boost({ [fs.stat]: -1 } as any, f, atkMon);
          }
          this.pushLog('status', `⬇️【${mp.nameCn}】极巨威压削弱了${foeLabel}全员（${EV_STAT_LABEL_CN[fs.stat]} -1 阶）！`);
        }
      }
    }
  }

  private applyPreTurnModifiers(
    p1Act: SimPokemon | undefined,
    p2Act: SimPokemon | undefined,
    p1Z: boolean,
    p2Z: boolean,
    p1Choice?: string,
    p2Choice?: string,
  ): () => void {
    const restores: (() => void)[] = [];

    const boostTemp = (mon: SimPokemon | undefined, factor: number, speedFactor = 1) => {
      if (!mon || mon.fainted) return;
      const origAtk = mon.storedStats.atk;
      const origSpa = mon.storedStats.spa;
      const origSpe = mon.storedStats.spe;
      mon.storedStats.atk = Math.max(1, Math.round(origAtk * factor));
      mon.storedStats.spa = Math.max(1, Math.round(origSpa * factor));
      mon.storedStats.spe = Math.max(1, Math.round(origSpe * speedFactor));
      restores.push(() => {
        mon.storedStats.atk = origAtk;
        mon.storedStats.spa = origSpa;
        mon.storedStats.spe = origSpe;
      });
    };

    const boostDefTemp = (mon: SimPokemon | undefined, defFactor: number) => {
      if (!mon || mon.fainted || Math.abs(defFactor - 1) <= 0.01) return;
      const origDef = mon.storedStats.def;
      const origSpd = mon.storedStats.spd;
      mon.storedStats.def = Math.max(1, Math.round(origDef * defFactor));
      mon.storedStats.spd = Math.max(1, Math.round(origSpd * defFactor));
      restores.push(() => {
        mon.storedStats.def = origDef;
        mon.storedStats.spd = origSpd;
      });
    };

    const p1Meta = p1Act ? this.metaBySim.get(p1Act) : undefined;
    const p2Meta = p2Act ? this.metaBySim.get(p2Act) : undefined;

    const parseChoiceSlot = (ch?: string): number => {
      const m = String(ch || '').match(/^move\s+(\d+)/i);
      return m ? Number(m[1]) - 1 : -1;
    };

    if (p1Act && p1Meta) {
      this.applyActorMechanicPreTurnRules({
        act: p1Act,
        meta: p1Meta,
        foe: p2Act,
        chosenSlotIdx: parseChoiceSlot(p1Choice),
        isZ: p1Z,
        boostTemp,
        restores,
      });
    }
    if (p2Act && p2Meta) {
      this.applyActorMechanicPreTurnRules({
        act: p2Act,
        meta: p2Meta,
        foe: p1Act,
        chosenSlotIdx: parseChoiceSlot(p2Choice),
        isZ: p2Z,
        boostTemp,
        restores,
      });
    }

    // Bond 'now' -> guaranteed first + crit-like x1.5 burst
    if (p1Meta?.activeBond === 'now') {
      boostTemp(p1Act, 1.5, 4.0);
    }

    // Player & Enemy Physics maneuver offensive & defensive multipliers (applied directly in pre-turn damage formula!)
    const p1Phys = this.turnTempFlags.p1Physics;
    if (p1Phys && !p1Phys.isMoveClash) {
      const physFactor = p1Phys.damageMultiplier * (p1Phys.critBonus ? 1.35 : 1);
      if (Math.abs(physFactor - 1) > 0.01) {
        boostTemp(p1Act, physFactor, 1);
      }
      if (Math.abs(p1Phys.incomingDamageMultiplier - 1) > 0.01 && p1Phys.incomingDamageMultiplier > 0.05) {
        boostDefTemp(p1Act, 1 / p1Phys.incomingDamageMultiplier);
      }
    }
    const p2Phys = this.turnTempFlags.p2Physics;
    if (p2Phys && Math.abs(p2Phys.dmgMult - 1) > 0.01) {
      boostTemp(p2Act, p2Phys.dmgMult, 1);
    }

    // Aura hooks: Misty first turn x2 speed / Dialga odd turn priority / Damage multiplier all / Lorelei ice boost
    for (const [side, act, meta, foe] of [
      [this.battle.p1, p1Act, p1Meta, p2Act],
      [this.battle.p2, p2Act, p2Meta, p1Act],
    ] as const) {
      if (!act || !meta) continue;
      const chosenMoveId = side.id === 'p1' ? this.turnTempFlags.p1MoveId : this.turnTempFlags.p2MoveId;
      const diyMove = chosenMoveId ? meta.diyMovesByProxy?.[chosenMoveId] : undefined;
      const mv = chosenMoveId ? Dex.moves.get(chosenMoveId) : null;
      const effMoveType = diyMove?.type || mv?.type || 'Normal';
      const effMoveCat = diyMove?.category || mv?.category || 'Status';

      for (const aura of this.getSideAuras(side)) {
        for (const h of aura.hooks) {
          if (h.type === 'entry_speed_x2_first_turn' && meta.firstTurnOnField) {
            boostTemp(act, 1, 2.0);
          } else if (h.type === 'odd_turn_priority_even_stun' && this.battle.turn % 2 === 1) {
            boostTemp(act, 1, 3.0);
          } else if (h.type === 'damage_multiplier_all' && h.value) {
            boostTemp(act, h.value, 1);
          } else if (h.type === 'low_hp_power_boost' && act.hp <= act.maxhp * 0.5) {
            boostTemp(act, h.value || 1.25, 1);
          } else if (h.type === 'switch_freeze_30_and_ice_boost' && effMoveCat !== 'Status' && effMoveType === 'Ice') {
            if (foe && (foe.status === 'frz' || foe.storedStats.spe < act.storedStats.spe)) {
              boostTemp(act, h.value || 1.4, 1);
            }
          } else if (h.type === 'damage_reduction_flat') {
            const pct = Math.min(0.35, Math.max(0.05, h.value || 0.15));
            boostDefTemp(act, 1 / (1 - pct));
          } else if (h.type === 'entry_barrier_15' && meta.firstTurnOnField) {
            const pct = Math.min(0.35, Math.max(0.05, h.value || 0.15));
            boostDefTemp(act, 1 / (1 - pct));
          } else if (h.type === 'contact_power_boost' || h.type === 'stab_power_boost') {
            if (effMoveCat !== 'Status') {
              if (h.type === 'contact_power_boost' && (mv?.flags?.contact || effMoveCat === 'Physical')) {
                boostTemp(act, h.value || 1.2, 1);
              } else if (
                h.type === 'stab_power_boost' &&
                (act.hasType(effMoveType) ||
                  act.species.types.includes(effMoveType as any) ||
                  meta.terastallized === effMoveType)
              ) {
                boostTemp(act, h.value || 1.2, 1);
              }
            }
          }
        }
      }

      // Dynamic field type damage multipliers (all 16 fields)
      const fieldMult = this.field.typeMultipliers?.[effMoveType];
      if (fieldMult && fieldMult !== 1 && effMoveCat !== 'Status') {
        boostTemp(act, fieldMult, 1);
      }

      // DIY Ability & DIY Item pre-turn offensive / defensive / speed multipliers
      if (meta.diyAbility) {
        const ab = meta.diyAbility;
        if (ab.effectType === 'power_boost') boostTemp(act, ab.effectValue || 1.2, 1);
        else if (ab.effectType === 'stab_boost' && effMoveCat !== 'Status' && act.hasType(effMoveType)) {
          boostTemp(act, ab.effectValue || 1.25, 1);
        } else if (ab.effectType === 'speed_boost') boostTemp(act, 1, ab.effectValue || 1.3);
        else if (ab.effectType === 'damage_reduction') {
          const pct = Math.min(0.45, Math.max(0.05, ab.effectValue || 0.15));
          boostDefTemp(act, 1 / (1 - pct));
        }
      }
      if (meta.diyItem) {
        const it = meta.diyItem;
        if (it.effectType === 'power_boost') boostTemp(act, it.effectValue || 1.2, 1);
        else if (it.effectType === 'speed_boost') boostTemp(act, 1, it.effectValue || 1.3);
        else if (it.effectType === 'damage_reduction') {
          const pct = Math.min(0.4, Math.max(0.05, it.effectValue || 0.15));
          boostDefTemp(act, 1 / (1 - pct));
        }
      }

      // DIY Attack Move scaling: scale proxy move's base power/STAB/effectiveness to match DIY move's real stats!
      if (diyMove && diyMove.category !== 'Status' && mv && foe && !foe.fainted) {
        const proxyBp = Math.max(10, mv.basePower || 40);
        const targetBp = Math.max(10, diyMove.basePower || 80);
        const proxyStab = act.hasType(mv.type) ? 1.5 : 1;
        const diyStab = act.hasType(diyMove.type) || meta.terastallized === diyMove.type ? 1.5 : 1;
        const foeMeta = this.metaBySim.get(foe);
        const foeTypes = foeMeta?.terastallized && foeMeta.terastallized !== 'Stellar' ? [foeMeta.terastallized] : foe.types;
        const proxyEff = Math.max(0.25, getTypeEffectiveness(mv.type, foeTypes) || 1);
        const diyEff = getTypeEffectiveness(diyMove.type, foeTypes);
        const ratio = diyEff === 0 ? 0.01 : Math.min(6, Math.max(0.15, (targetBp / proxyBp) * (diyStab / proxyStab) * (diyEff / proxyEff)));
        const prioSpeed = (diyMove.priority || 0) > 0 ? 3.5 : (diyMove.priority || 0) < 0 ? 0.25 : 1;
        boostTemp(act, ratio, prioSpeed);
      }
    }

    return () => {
      for (let i = restores.length - 1; i >= 0; i--) restores[i]();
    };
  }

  private restoreUndeadMon(mon: SimPokemon, side: Side, targetHp: number) {
    const wasFainted = mon.fainted || Boolean((mon as any).faintQueued) || mon.status === 'fnt' || mon.hp <= 0;
    const restoredHp = Math.max(1, Math.min(mon.maxhp, targetHp));
    mon.hp = restoredHp;
    mon.fainted = false;
    (mon as any).faintQueued = false;
    (mon as any).subFainted = false;
    mon.isActive = side.active.includes(mon);
    if (mon.isActive) {
      (mon as any).isStarted = true;
    }
    if (mon.status === 'fnt') {
      mon.status = '' as any;
      mon.statusState = {} as any;
    }
    const meta = this.metaBySim.get(mon);
    if (meta) {
      this.trackedHpByUid[meta.source.uid] = { hp: restoredHp, maxHp: mon.maxhp, fainted: false };
    }
    if (mon === this.battle.p1.active[0]) this.trackedHp.p1 = restoredHp;
    if (mon === this.battle.p2.active[0]) this.trackedHp.p2 = restoredHp;

    if (wasFainted) {
      (side as any).pokemonLeft = side.pokemon.filter(p => !p.fainted && p.hp > 0).length;
      if (typeof (side as any).totalFainted === 'number' && (side as any).totalFainted > 0) {
        (side as any).totalFainted--;
      }
      if ((side as any).faintedThisTurn === mon) (side as any).faintedThisTurn = null;
      if (Array.isArray((this.battle as any).faintQueue)) {
        (this.battle as any).faintQueue = (this.battle as any).faintQueue.filter((e: any) => e?.target !== mon);
      }
      // Remove premature faint step/log emitted before survive/lock-HP hook rescued this Pokémon
      const uid = meta?.source.uid;
      const monDisplay = this.displayName(mon);
      this.currentTurnSteps = this.currentTurnSteps.filter(
        st => !(st.kind === 'faint' && ((uid && st.targetUid === uid) || st.bannerText?.includes(monDisplay))),
      );
      for (let li = this.logs.length - 1; li >= 0 && li >= this.logs.length - 6; li--) {
        if (this.logs[li].text.includes(`${monDisplay} 失去了战斗能力`)) {
          this.logs.splice(li, 1);
          break;
        }
      }
      this.battle.ended = false;
      this.battle.winner = '';
      try {
        (this.battle as any).queue?.clear?.();
      } catch {}
      const rebuildMoveReq = (targetSide: Side) => {
        const actMon = targetSide.active[0];
        if (!actMon || actMon.fainted) return;
        (targetSide as any).activeRequest = {
          active: [this.buildMoveRequestSlotForMon(actMon)],
          side: targetSide.getRequestData(),
          rqid: (this.battle as any).rqid,
        };
        targetSide.clearChoice();
      };
      // Rebuild normal move requests whenever Showdown ended the battle or entered forceSwitch/wait on this faint
      if (
        !side.activeRequest ||
        (side.activeRequest as any)?.forceSwitch ||
        (side.activeRequest as any)?.wait
      ) {
        rebuildMoveReq(this.battle.p1);
        rebuildMoveReq(this.battle.p2);
        (this.battle as any).requestState = 'move';
      }
    }
  }

  private applyPostTurnModHooks(
    turnRawLogs: string[],
    p1PreHp: number,
    p2PreHp: number,
    p1PreBoosts: Record<string, number> | null,
    p2PreBoosts: Record<string, number> | null,
  ) {
    const p1 = this.battle.p1;
    const p2 = this.battle.p2;
    const p1Act = p1.active[0];
    const p2Act = p2.active[0];

    // 1. Bond Dodge (undo damage received by p1Act) & Bond Standup (survive at 1 HP)
    if (p1Act) {
      const m1 = this.metaBySim.get(p1Act);
      if (m1?.activeBond === 'dodge' && p1Act.hp < p1PreHp) {
        this.restoreUndeadMon(p1Act, p1, p1PreHp);
        this.patchLatestReportForSide('opponent', rep => {
          rep.multipliers.push({ label: '羁绊·快躲开', factor: '×0', detail: '完美闪避免伤' });
          rep.finalDamage = 0;
          rep.hpAfter = p1PreHp;
          rep.hit = false;
          rep.notes.push('「快躲开！」触发：完美闪避本次直击伤害');
        });
        this.pushLog('bond', `「快躲开！」奏效！${this.displayName(p1Act)} 完美闪避了本回合所有伤害！`);
        this.pushStep({
          kind: 'bond',
          actorSide: 'player',
          bannerText: `「快躲开！」完美闪避！`,
          subText: `${this.displayName(p1Act)} 毫发无损（HP 保持 ${p1Act.hp}/${p1Act.maxhp}）`,
        });
      } else if (m1?.activeBond === 'standup' && p1Act.hp <= 0) {
        this.restoreUndeadMon(p1Act, p1, 1);
        this.patchLatestReportForSide('opponent', rep => {
          rep.hpAfter = 1;
          rep.finalDamage = Math.max(0, rep.hpBefore - 1);
          rep.notes.push('「站起来！」触发：死守 1 点 HP 抵住致命伤');
        });
        this.pushLog('bond', `「站起来！」奏效！${this.displayName(p1Act)} 死死咬牙撑在了 HP 1！`);
        this.pushStep({
          kind: 'bond',
          actorSide: 'player',
          bannerText: `「站起来！」顶住致命伤！`,
          subText: `${this.displayName(p1Act)} 死死咬牙撑在 HP 1！`,
        });
      }
      if (m1) {
        m1.activeBond = undefined;
        m1.firstTurnOnField = false;
      }

      // 1b. Player Physics Defense / Force-Dodge / Recoil modifiers
      const p1Phys = this.turnTempFlags.p1Physics;
      if (p1Phys && !p1Phys.isMoveClash) {
        if (p1Phys.forceDodge && p1Act.hp < p1PreHp) {
          this.restoreUndeadMon(p1Act, p1, p1PreHp);
          this.patchLatestReportForSide('opponent', rep => {
            rep.multipliers.push({ label: `物理交互·${p1Phys.title}`, factor: '×0', detail: '掩体完美规避' });
            rep.finalDamage = 0;
            rep.hpAfter = p1PreHp;
            rep.hit = false;
            rep.notes.push(`物理交互「${p1Phys.title}」完美闪避敌方直击！`);
          });
          this.pushLog('field', `【物理规避】${this.displayName(p1Act)} 完美借掩体闪过了本回合直击！`);
          this.pushStep({
            kind: 'physics',
            actorSide: 'player',
            playerHp: p1Act.hp,
            playerMaxHp: p1Act.maxhp,
            opponentHp: p2Act?.hp ?? 0,
            opponentMaxHp: p2Act?.maxhp ?? 1,
            bannerText: `✨ 物理规避：毫发无损！`,
            subText: `${this.displayName(p1Act)} 借地形死角完全避开了正面轰击`,
          });
        } else if (Math.abs(p1Phys.incomingDamageMultiplier - 1) > 0.01 && p1Act.hp < p1PreHp) {
          // Damage scaling was already applied accurately via pre-turn boostDefTemp; annotate breakdown report only!
          this.patchLatestReportForSide('opponent', rep => {
            rep.multipliers.push({
              label: `物理防御·${p1Phys.title}`,
              factor: `×${p1Phys.incomingDamageMultiplier.toFixed(2)}`,
              detail: p1Phys.reason,
            });
          });
        }

        if (p1Phys.selfRecoilPercent > 0 && !p1Act.fainted && p1Act.hp > 1) {
          const recoil = Math.max(1, Math.round(p1Act.maxhp * p1Phys.selfRecoilPercent));
          p1Act.hp = Math.max(1, p1Act.hp - recoil);
          this.pushLog('status', `【战术反伤】${this.displayName(p1Act)} 因动作失衡自伤 ${recoil} 点 HP！`);
          this.pushStep({
            kind: 'status',
            actorSide: 'player',
            playerHp: p1Act.hp,
            playerMaxHp: p1Act.maxhp,
            opponentHp: p2Act?.hp ?? 0,
            opponentMaxHp: p2Act?.maxhp ?? 1,
            damageAmount: recoil,
            bannerText: `战术失衡反伤 -${recoil} HP`,
            subText: `${this.displayName(p1Act)} 当前 HP ${p1Act.hp}/${p1Act.maxhp}`,
          });
        }
      }
    }

    // 2. Boss Legendary 2/3 & 1/3 HP Lock + Shield mechanic (14.5 <特殊战斗> 神兽战)
    if (p2Act) {
      const m2 = this.metaBySim.get(p2Act);
      if (m2 && m2.source.bossKind === 'legendary') {
        const dmgTaken = p2PreHp - p2Act.hp;
        if (dmgTaken > 0) {
          if (m2.shieldStacks > 0) {
            // While shield active: reduce damage to 25% and break 1 stack
            const reduced = Math.max(1, Math.round(dmgTaken * 0.25));
            p2Act.hp = Math.max(1, p2PreHp - reduced);
            p2Act.fainted = false;
            m2.shieldStacks--;
            this.patchLatestReportForSide('player', rep => {
              rep.multipliers.push({ label: '神格减伤护盾', factor: '×0.25', detail: `剩余护盾 ${m2.shieldStacks} 层` });
              rep.finalDamage = reduced;
              rep.hpAfter = p2Act.hp;
              rep.notes.push(`神格护盾减伤 75%，实际扣血 ${reduced}（剩 ${m2.shieldStacks} 层）`);
            });
            this.pushLog('aura', `神格护盾大幅削减了伤害（减伤75%），护盾剩余 ${m2.shieldStacks} 层！${m2.shieldStacks === 0 ? '护盾应声碎裂！' : ''}`);
            this.pushStep({ kind: 'aura', actorSide: 'opponent', bannerText: `神格护盾减伤 75%！`, subText: `仅受到 ${reduced} 点伤害，护盾剩余 ${m2.shieldStacks} 层` });
          } else {
            const twoThirds = Math.ceil((p2Act.maxhp * 2) / 3);
            const oneThird = Math.ceil(p2Act.maxhp / 3);
            if (m2.shieldPhasesTriggered === 0 && p2Act.hp < twoThirds) {
              this.restoreUndeadMon(p2Act, p2, twoThirds);
              m2.shieldPhasesTriggered = 1;
              m2.shieldStacks = 2;
              p2Act.cureStatus();
              this.clearNegativeBoosts(p2Act);
              this.patchLatestReportForSide('player', rep => {
                rep.hpAfter = twoThirds;
                rep.finalDamage = Math.max(0, rep.hpBefore - twoThirds);
                rep.notes.push('神兽一阶段锁血（2/3 HP），展开 2 层减伤护盾');
              });
              this.pushLog('aura', `【神兽锁血阶段一】${this.displayName(p2Act)} 在 2/3 血线爆发神格威压！清除异常与负面状态并展开 2 层减伤护盾！`);
              this.pushStep({ kind: 'aura', actorSide: 'opponent', bannerText: `神兽锁血阶段一（2/3 HP）！`, subText: `清除异常并展开 2 层 75% 减伤神格护盾！` });
              this.highlights.push(`${this.displayName(p2Act)} 触发一阶段神格护盾`);
            } else if (m2.shieldPhasesTriggered === 1 && p2Act.hp < oneThird) {
              this.restoreUndeadMon(p2Act, p2, oneThird);
              m2.shieldPhasesTriggered = 2;
              m2.shieldStacks = 2;
              p2Act.cureStatus();
              this.clearNegativeBoosts(p2Act);
              this.patchLatestReportForSide('player', rep => {
                rep.hpAfter = oneThird;
                rep.finalDamage = Math.max(0, rep.hpBefore - oneThird);
                rep.notes.push('神兽二阶段锁血（1/3 HP），再次展开 2 层减伤护盾');
              });
              this.pushLog('aura', `【神兽锁血阶段二】${this.displayName(p2Act)} 在 1/3 血线彻底解放神威！再次展开 2 层神格护盾！`);
              this.pushStep({ kind: 'aura', actorSide: 'opponent', bannerText: `神兽锁血阶段二（1/3 HP）！`, subText: `再次展开 2 层 75% 减伤神格护盾！` });
              this.highlights.push(`${this.displayName(p2Act)} 触发二阶段神格护盾`);
            }
          }
        }
        m2.firstTurnOnField = false;
      } else if (m2) {
        m2.firstTurnOnField = false;
      }
    }

    // 3. Aura post-hit / residual hooks for both sides
    this.processSideAuraHooks(p1, p2, p1PreHp, p2PreHp, p1PreBoosts, p2PreBoosts, turnRawLogs);
    this.processSideAuraHooks(p2, p1, p2PreHp, p1PreHp, p2PreBoosts, p1PreBoosts, turnRawLogs);

    // 4. Dynamic Field end-of-turn effects (both slots in doubles!)
    for (const side of [p1, p2]) {
      for (const act of side.active) {
        if (act && !act.fainted) this.applyFieldEndTurn(act);
      }
    }

    // 5. Optional No-PP rule: refill PP each turn (Dynamax countdown moved to postTurnProcessing so item/ball turns also tick!)
    if (this.config.allowNoPP) {
      for (const side of [p1, p2]) {
        for (const mon of side.pokemon) {
          for (const slot of mon.moveSlots) {
            slot.pp = slot.maxpp;
          }
        }
      }
    }
  }

  private processSideAuraHooks(
    ownSide: Side,
    foeSide: Side,
    ownPreHp: number,
    foePreHp: number,
    ownPreBoosts: Record<string, number> | null,
    foePreBoosts: Record<string, number> | null,
    turnRawLogs: string[],
  ) {
    const own = ownSide.active[0];
    const foe = foeSide.active[0];
    if (!own) return;
    const ownMeta = this.metaBySim.get(own);
    const foeMeta = foe ? this.metaBySim.get(foe) : undefined;
    const auras = this.getSideAuras(ownSide);
    let ownDamaged = ownPreHp - own.hp;
    const foeDamaged = foe ? foePreHp - foe.hp : 0;

    const ownMoveId = ownSide.id === 'p1' ? this.turnTempFlags.p1MoveId : this.turnTempFlags.p2MoveId;
    const foeMoveId = foeSide.id === 'p1' ? this.turnTempFlags.p1MoveId : this.turnTempFlags.p2MoveId;
    const ownDiyMove = ownMoveId ? ownMeta?.diyMovesByProxy?.[ownMoveId] : undefined;
    const foeDiyMove = foeMoveId ? foeMeta?.diyMovesByProxy?.[foeMoveId] : undefined;
    const ownMoveType = ownDiyMove?.type || (ownMoveId ? Dex.moves.get(ownMoveId).type : '');
    const foeMoveType = foeDiyMove?.type || (foeMoveId ? Dex.moves.get(foeMoveId).type : '');

    // 0. DIY Move Type Immunity zero-out (if proxy hit when DIY type should be immune)
    if (ownDamaged > 0 && foeDiyMove && foeDiyMove.category !== 'Status') {
      const ownTypes = ownMeta?.terastallized && ownMeta.terastallized !== 'Stellar' ? [ownMeta.terastallized] : own.types;
      if (getTypeEffectiveness(foeDiyMove.type, ownTypes) === 0) {
        this.restoreUndeadMon(own, ownSide, ownPreHp);
        ownDamaged = 0;
        this.pushLog('damage', `【DIY招式】${foeDiyMove.nameCn}（${TYPE_CN[foeDiyMove.type] || foeDiyMove.type}系）对 ${this.displayName(own)} 没有效果！`);
      }
    }

    for (const aura of auras) {
      for (const hook of aura.hooks) {
        if (hook.type === 'first_hit_auto_dodge' && ownDamaged > 0 && ownMeta && !ownMeta.firstHitDodged) {
          ownMeta.firstHitDodged = true;
          const wasDead = own.fainted || own.hp <= 0;
          this.restoreUndeadMon(own, ownSide, ownPreHp);
          if (wasDead && ownPreBoosts) Object.assign(own.boosts, ownPreBoosts);
          ownDamaged = 0;
          const attackerSide = ownSide.id === 'p1' ? 'opponent' : 'player';
          this.patchLatestReportForSide(attackerSide, rep => {
            rep.multipliers.push({ label: `气场·${aura.title}`, factor: '×0', detail: '首次受击必闪（限1次/只）' });
            rep.finalDamage = 0;
            rep.hpAfter = ownPreHp;
            rep.hit = false;
            rep.notes.push(`气场「${aura.title}」令 ${this.displayName(own)} 闪过了首次受击！`);
          });
          this.pushLog('aura', `气场「${aura.title}」幻影闪避！${this.displayName(own)} 灵巧避开了首次攻击，毫发无伤！`);
          this.pushStep({
            kind: 'aura',
            actorSide: ownSide.id === 'p1' ? 'player' : 'opponent',
            bannerText: `✨ 气场「${aura.title}」首次受击必闪！`,
            subText: `${this.displayName(own)} 躲过了首次直击（本只已消耗必闪次数）`,
          });
        } else if (
          hook.type === 'immune_ice_fairy_atk_up' &&
          ownDamaged > 0 &&
          (foeMoveType === 'Ice' || foeMoveType === 'Fairy')
        ) {
          const wasDead = own.fainted || own.hp <= 0;
          this.restoreUndeadMon(own, ownSide, ownPreHp);
          if (wasDead && ownPreBoosts) Object.assign(own.boosts, ownPreBoosts);
          ownDamaged = 0;
          this.battle.boost({ atk: 1 }, own, own);
          const attackerSide = ownSide.id === 'p1' ? 'opponent' : 'player';
          this.patchLatestReportForSide(attackerSide, rep => {
            rep.multipliers.push({ label: `气场·${aura.title}`, factor: '×0', detail: '免疫冰/妖精并转物攻+1' });
            rep.finalDamage = 0;
            rep.hpAfter = ownPreHp;
            rep.notes.push(`气场「${aura.title}」完全免疫了${TYPE_CN[foeMoveType] || foeMoveType}系伤害，并转化为物攻+1阶！`);
          });
          this.pushLog('aura', `气场「${aura.title}」御龙护体！完全免疫${TYPE_CN[foeMoveType] || foeMoveType}系伤害，${this.displayName(own)} 战意反升物攻 +1 阶！`);
          this.pushStep({
            kind: 'aura',
            actorSide: ownSide.id === 'p1' ? 'player' : 'opponent',
            bannerText: `🐉 气场「${aura.title}」免疫${TYPE_CN[foeMoveType] || foeMoveType}系！`,
            subText: `${this.displayName(own)} 毫发无伤且物攻提升 1 阶！`,
          });
        } else if (hook.type === 'damage_cap_30_percent_shield' && ownDamaged > 0) {
          const cap = Math.max(1, Math.round(own.maxhp * (hook.value || 0.3)));
          if (ownDamaged > cap) {
            this.restoreUndeadMon(own, ownSide, Math.max(1, ownPreHp - cap));
            this.pushLog('aura', `气场「${aura.title}」精神护盾拦截！${this.displayName(own)} 本次受伤被压制至最大 HP 的 30%（${cap}）！`);
          }
        } else if (hook.type === 'revive_once_50_percent' && own.hp <= 0 && ownMeta && !ownMeta.reviveUsed) {
          ownMeta.reviveUsed = true;
          this.restoreUndeadMon(own, ownSide, Math.max(1, Math.round(own.maxhp * 0.5)));
          own.cureStatus();
          this.pushLog('aura', `气场「${aura.title}」时光倒流！${this.displayName(own)} 逆转时间恢复了 50% HP 并解除异常！`);
          this.highlights.push(`${this.displayName(own)} 触发时光倒流复活`);
        } else if (hook.type === 'contact_recoil_third' && ownDamaged > 0 && foe && !foe.fainted) {
          const recoil = Math.max(1, Math.round(ownDamaged / 3));
          foe.hp = Math.max(0, foe.hp - recoil);
          this.pushLog('aura', `气场「${aura.title}」磐石反震！${this.displayName(foe)} 受到 ${recoil} 点反伤！`);
          if (foe.hp <= 0) this.markFainted(foe);
        } else if (hook.type === 'faster_bonus_hit_30' && foeDamaged > 0 && !own.fainted && foe && !foe.fainted && own.storedStats.spe > foe.storedStats.spe) {
          const extra = Math.max(1, Math.round(foeDamaged * (hook.value || 0.3)));
          foe.hp = Math.max(0, foe.hp - extra);
          this.pushLog('aura', `气场「${aura.title}」激流追击！凭借速度优势追加 ${extra} 点水流伤害！`);
          if (foe.hp <= 0) this.markFainted(foe);
        } else if (hook.type === 'double_strike_60_ignore_def' && foeDamaged > 0 && !own.fainted && foe && !foe.fainted) {
          const extra = Math.max(1, Math.round(foeDamaged * 0.4));
          foe.hp = Math.max(0, foe.hp - extra);
          this.pushLog('aura', `气场「${aura.title}」刚猛连拳追击！追加 ${extra} 点破防打击！`);
          if (foe.hp <= 0) this.markFainted(foe);
        } else if (hook.type === 'copy_foe_boosts_and_se_reduce_30') {
          if (foe && foePreBoosts && !own.fainted) {
            const gained: Partial<Record<BattleStatKey, number>> = {};
            for (const k of BATTLE_STAT_KEYS) {
              const diff = (foe.boosts[k] || 0) - (foePreBoosts[k] || 0);
              if (diff > 0) gained[k] = diff;
            }
            if (Object.keys(gained).length > 0) {
              this.battle.boost(gained, own, own);
              this.pushLog('aura', `气场「${aura.title}」同步共鸣！${this.displayName(own)} 复制了对手本回合的能力提升！`);
            }
          }
          const ownTag = `|-supereffective|${ownSide.id}`;
          if (ownDamaged > 0 && turnRawLogs.some(l => l.startsWith(ownTag))) {
            const refund = Math.round(ownDamaged * 0.3);
            if (refund > 0 && !own.fainted) {
              own.hp = Math.min(own.maxhp, own.hp + refund);
              const attackerSide = ownSide.id === 'p1' ? 'opponent' : 'player';
              this.patchLatestReportForSide(attackerSide, rep => {
                rep.multipliers.push({ label: `气场·${aura.title}`, factor: '×0.7', detail: `绝佳减伤 -${refund} HP` });
                rep.finalDamage = Math.max(0, rep.finalDamage - refund);
                rep.hpAfter = own.hp;
                rep.notes.push(`气场「${aura.title}」化解绝佳攻击，减轻 ${refund} 点伤害`);
              });
              this.pushLog('aura', `气场「${aura.title}」化解绝佳攻击，减轻了 ${refund} 点伤害！`);
              this.pushStep({ kind: 'aura', actorSide: ownSide.id === 'p1' ? 'player' : 'opponent', bannerText: `气场「${aura.title}」绝佳减伤！`, subText: `减轻了 ${refund} 点绝佳伤害` });
            }
          }
        } else if (hook.type === 'end_turn_heal_8' && !own.fainted && own.hp < own.maxhp) {
          const heal = Math.max(1, Math.round(own.maxhp * (hook.value || 0.08)));
          own.hp = Math.min(own.maxhp, own.hp + heal);
          this.pushLog('aura', `气场「${aura.title}」续航生效！${this.displayName(own)} 回复了 ${heal} 点 HP！`);
        } else if (hook.type === 'entry_barrier_15' && ownDamaged > 0 && ownMeta?.firstTurnOnField && !own.fainted && own.hp > 0) {
          const pct = Math.min(0.35, Math.max(0.05, hook.value || 0.15));
          const attackerSide = ownSide.id === 'p1' ? 'opponent' : 'player';
          this.patchLatestReportForSide(attackerSide, rep => {
            rep.multipliers.push({ label: `气场·${aura.title}`, factor: `×${(1 - pct).toFixed(2)}`, detail: `登场护身屏障减伤 ${Math.round(pct * 100)}%` });
          });
          this.pushLog('aura', `气场「${aura.title}」登场护身屏障减轻了受到的伤害！`);
        } else if (hook.type === 'ko_speed_or_heal' && foe && (foe.fainted || foe.hp <= 0) && foePreHp > 0 && !own.fainted) {
          this.battle.boost({ spe: 1 }, own, own);
          const heal = Math.max(1, Math.round(own.maxhp * (hook.value || 0.12)));
          own.hp = Math.min(own.maxhp, own.hp + heal);
          this.pushLog('aura', `气场「${aura.title}」乘胜凯歌！击倒对手后 ${this.displayName(own)} 速度 +1 阶并回复 ${heal} 点 HP！`);
        } else if (hook.type === 'status_punish_boost' && foeDamaged > 0 && foe && !foe.fainted && Boolean(foe.status)) {
          const mult = Math.max(1.1, hook.value || 1.25);
          const extra = Math.max(1, Math.round(foeDamaged * (mult - 1)));
          foe.hp = Math.max(0, foe.hp - extra);
          this.pushLog('aura', `气场「${aura.title}」锁定异常破绽，追加 ${extra} 点追击伤害！`);
          if (foe.hp <= 0) this.markFainted(foe);
        } else if (hook.type === 'terrain_weather_resonance') {
          const hasEnv = Boolean(this.battle.field.weather || this.battle.field.terrain || this.field.id !== 'standard');
          if (hasEnv) {
            if (foeDamaged > 0 && foe && !foe.fainted) {
              const mult = Math.max(1.1, hook.value || 1.22);
              const extra = Math.max(1, Math.round(foeDamaged * (mult - 1)));
              foe.hp = Math.max(0, foe.hp - extra);
              this.pushLog('aura', `气场「${aura.title}」天象地脉谐振，追加 ${extra} 点共鸣伤害！`);
              if (foe.hp <= 0) this.markFainted(foe);
            }
            if (!own.fainted && own.hp < own.maxhp) {
              const heal = Math.max(1, Math.round(own.maxhp * 0.05));
              own.hp = Math.min(own.maxhp, own.hp + heal);
            }
          }
        } else if (
          hook.type === 'first_hit_item_snatch' &&
          foeDamaged > 0 &&
          foe &&
          !foe.fainted &&
          foe.item &&
          !foe.item.endsWith('ite') &&
          !foe.item.endsWith('iumz')
        ) {
          const dropped = store.getItemCn(foe.item) || foe.item;
          foe.item = '' as any;
          this.pushLog('aura', `气场「${aura.title}」巧手卸甲！拍落了 ${this.displayName(foe)} 携带的【${dropped}】！`);
        } else if (hook.type === 'damage_reduction_flat' && ownDamaged > 0 && !own.fainted && own.hp > 0) {
          // Applied accurately before damage calculation via boostDefTemp; NEVER resurrect an OHKO'd Pokémon!
          const pct = Math.min(0.35, Math.max(0.05, hook.value || 0.15));
          const attackerSide = ownSide.id === 'p1' ? 'opponent' : 'player';
          this.patchLatestReportForSide(attackerSide, rep => {
            rep.multipliers.push({ label: `气场·${aura.title}`, factor: `×${(1 - pct).toFixed(2)}`, detail: `常驻减伤 ${Math.round(pct * 100)}%` });
          });
          this.pushLog('aura', `气场「${aura.title}」坚韧减伤减轻了 ${Math.round(pct * 100)}% 冲击！`);
        } else if (hook.type === 'end_turn_team_heal_8_acc_drop' && !own.fainted) {
          const heal = Math.max(1, Math.round(own.maxhp * 0.08));
          own.hp = Math.min(own.maxhp, own.hp + heal);
          if (foe && !foe.fainted) this.battle.boost({ accuracy: -1 }, foe, own);
          this.pushLog('aura', `气场「${aura.title}」族群援护！${this.displayName(own)} 回复 ${heal} 点 HP，对手命中下降！`);
        } else if (hook.type === 'end_turn_dragon_breath_eighth' && !own.fainted && foe && !foe.fainted) {
          const chip = Math.max(1, Math.round(foe.maxhp / 8));
          foe.hp = Math.max(0, foe.hp - chip);
          this.pushLog('aura', `气场「${aura.title}」回合末威压爆发！${this.displayName(foe)} 受到 ${chip} 点伤害！`);
          if (foe.hp <= 0) this.markFainted(foe);
        } else if (
          hook.type === 'poison_toxic_and_trap' &&
          foeDamaged > 0 &&
          ownMoveType === 'Poison' &&
          foe &&
          !foe.fainted &&
          !foe.status &&
          !foe.types.includes('Poison') &&
          !foe.types.includes('Steel')
        ) {
          const roll = rollD100();
          if (roll <= 70) {
            foe.trySetStatus('tox', own);
            this.pushLog('aura', `气场「${aura.title}」紫雾侵蚀（D100=${roll}≤70）！${this.displayName(foe)} 陷入了剧毒并被封锁换人！`);
          }
        } else if (
          hook.type === 'odd_turn_priority_even_stun' &&
          this.battle.turn % 2 === 0 &&
          !own.fainted &&
          foe &&
          !foe.fainted
        ) {
          const roll = rollD100();
          if (roll <= 35) {
            this.battle.boost({ spe: -1 }, foe, own);
            this.pushLog('aura', `气场「${aura.title}」偶数回合时空震颤（D100=${roll}≤35）！${this.displayName(foe)} 节奏受阻，速度下降 1 阶！`);
          }
        } else if (hook.type === 'end_turn_metronome_40' && !own.fainted && foe && !foe.fainted) {
          const roll = rollD100();
          if (roll <= 40) {
            const pick = METRONOME_STRIKE_POOL[Math.floor(Math.random() * METRONOME_STRIKE_POOL.length)];
            if (pick.healPct) {
              const heal = Math.max(1, Math.round(own.maxhp * pick.healPct));
              own.hp = Math.min(own.maxhp, own.hp + heal);
              this.pushLog('aura', `气场「${aura.title}」挥指奇袭触发【${pick.nameCn}】！${this.displayName(own)} 回复了 ${heal} 点 HP！`);
            } else {
              const eff = getTypeEffectiveness(pick.type, foe.types);
              const rawDmg = eff === 0 ? 0 : Math.max(1, Math.round((foe.maxhp * 0.12) * eff));
              if (rawDmg > 0) {
                foe.hp = Math.max(0, foe.hp - rawDmg);
                this.pushLog('aura', `气场「${aura.title}」挥指奇袭触发【${pick.nameCn}】！对 ${this.displayName(foe)} 造成 ${rawDmg} 点伤害！`);
                if (foe.hp <= 0) this.markFainted(foe);
              }
            }
          }
        }
      }
    }

    // DIY Move secondary / status effects
    if (ownDiyMove && !own.fainted) {
      const eff = ownDiyMove.effectType || 'none';
      const chance = ownDiyMove.effectChance ?? 30;
      const shouldProc = eff !== 'none' && (chance >= 100 || rollD100() <= chance);
      if (shouldProc) {
        if (eff === 'heal_half' && own.hp < own.maxhp) {
          const heal = Math.max(1, Math.round(own.maxhp * 0.5));
          own.hp = Math.min(own.maxhp, own.hp + heal);
          this.pushLog('status', `【DIY招式·${ownDiyMove.nameCn}】${this.displayName(own)} 回复了 ${heal} 点 HP！`);
        } else if (eff === 'boost_atk_1') {
          this.battle.boost({ atk: 1 }, own, own);
          this.pushLog('status', `【DIY招式·${ownDiyMove.nameCn}】${this.displayName(own)} 的物攻提升了！`);
        } else if (eff === 'boost_spa_1') {
          this.battle.boost({ spa: 1 }, own, own);
          this.pushLog('status', `【DIY招式·${ownDiyMove.nameCn}】${this.displayName(own)} 的特攻提升了！`);
        } else if (eff === 'boost_spe_1') {
          this.battle.boost({ spe: 1 }, own, own);
          this.pushLog('status', `【DIY招式·${ownDiyMove.nameCn}】${this.displayName(own)} 的速度提升了！`);
        } else if (eff === 'boost_all_1') {
          this.battle.boost({ atk: 1, def: 1, spa: 1, spd: 1, spe: 1 }, own, own);
          this.pushLog('status', `【DIY招式·${ownDiyMove.nameCn}】${this.displayName(own)} 全能力全面提升！`);
        } else if (eff === 'drain_half' && foeDamaged > 0) {
          const drain = Math.max(1, Math.round(foeDamaged * 0.5));
          own.hp = Math.min(own.maxhp, own.hp + drain);
          this.pushLog('status', `【DIY招式·${ownDiyMove.nameCn}】吸取了对手体力，回复 ${drain} 点 HP！`);
        } else if (eff === 'recoil_quarter' && foeDamaged > 0 && own.hp > 1) {
          const rec = Math.max(1, Math.round(foeDamaged * 0.25));
          own.hp = Math.max(1, own.hp - rec);
          this.pushLog('status', `【DIY招式·${ownDiyMove.nameCn}】反作用力自伤 ${rec} 点 HP！`);
        } else if (foe && !foe.fainted && !foe.status) {
          const statusMap: Record<string, string> = {
            burn: 'brn',
            paralyze: 'par',
            poison: 'tox',
            sleep: 'slp',
            freeze: 'frz',
          };
          const stCode = statusMap[eff];
          if (stCode && foe.trySetStatus(stCode as any, own)) {
            this.pushLog('status', `【DIY招式·${ownDiyMove.nameCn}】追加特效触发！${this.displayName(foe)} 陷入了${STATUS_CN[stCode] || stCode}状态！`);
          }
        }
      }
    }

    // DIY Ability & DIY Item defensive / residual effects
    if (ownMeta?.diyAbility) {
      const ab = ownMeta.diyAbility;
      if (ab.effectType === 'damage_reduction' && ownDamaged > 0 && !own.fainted && own.hp > 0) {
        this.pushLog('status', `DIY特性「${ab.nameCn}」减伤生效！`);
      } else if (ab.effectType === 'end_turn_heal' && !own.fainted && own.hp < own.maxhp) {
        const heal = Math.max(1, Math.round(own.maxhp * Math.min(0.25, ab.effectValue || 0.08)));
        own.hp = Math.min(own.maxhp, own.hp + heal);
        this.pushLog('status', `DIY特性「${ab.nameCn}」续航生效！回复 ${heal} 点 HP！`);
      } else if (ab.effectType === 'contact_recoil' && ownDamaged > 0 && foe && !foe.fainted) {
        const recoil = Math.max(1, Math.round(foe.maxhp * Math.min(0.25, ab.effectValue || 0.125)));
        foe.hp = Math.max(0, foe.hp - recoil);
        this.pushLog('status', `DIY特性「${ab.nameCn}」反震！${this.displayName(foe)} 受到 ${recoil} 点伤害！`);
        if (foe.hp <= 0) this.markFainted(foe);
      }
    }
    if (ownMeta?.diyItem) {
      const it = ownMeta.diyItem;
      if (it.effectType === 'focus_survive' && ownPreHp >= own.maxhp && own.hp <= 0 && !ownMeta.diyFocusUsed) {
        ownMeta.diyFocusUsed = true;
        this.restoreUndeadMon(own, ownSide, 1);
        this.pushLog('status', `DIY道具「${it.nameCn}」闪耀守护！${this.displayName(own)} 凭毅力留住了 1 点 HP！`);
      } else if (it.effectType === 'damage_reduction' && ownDamaged > 0 && !own.fainted && own.hp > 0) {
        this.pushLog('status', `DIY道具「${it.nameCn}」缓冲减轻了受到的伤害！`);
      } else if (it.effectType === 'end_turn_heal' && !own.fainted && own.hp < own.maxhp) {
        const heal = Math.max(1, Math.round(own.maxhp * Math.min(0.2, it.effectValue || 0.0625)));
        own.hp = Math.min(own.maxhp, own.hp + heal);
        this.pushLog('status', `DIY道具「${it.nameCn}」生效，回复了 ${heal} 点 HP！`);
      }
    }
  }

  private applyFieldEndTurn(mon: SimPokemon | undefined) {
    if (!mon || mon.fainted) return;
    const syncMonHp = () => {
      const uid = this.metaBySim.get(mon)?.source.uid;
      if (uid) {
        this.trackedHpByUid[uid] = { hp: Math.max(0, mon.hp), maxHp: Math.max(1, mon.maxhp), fainted: Boolean(mon.fainted || mon.hp <= 0) };
      }
    };
    if (this.field.id === 'dense_forest' && mon.types.includes('Grass') && mon.hp < mon.maxhp) {
      const heal = Math.max(1, Math.round(mon.maxhp / 16));
      mon.hp = Math.min(mon.maxhp, mon.hp + heal);
      syncMonHp();
      this.pushLog('field', `【幽深密林】草木滋养，${this.displayName(mon)} 回复了 ${heal} 点 HP！`);
    } else if (this.field.id === 'flower_meadow' && mon.types.some(t => t === 'Fairy' || t === 'Grass') && mon.hp < mon.maxhp) {
      const heal = Math.max(1, Math.round(mon.maxhp / 16));
      mon.hp = Math.min(mon.maxhp, mon.hp + heal);
      syncMonHp();
      this.pushLog('field', `【缤纷花海】花香疗愈，${this.displayName(mon)} 回复了 ${heal} 点 HP！`);
    } else if (this.field.id === 'volcanic_crater' && !mon.types.some(t => ['Fire', 'Rock', 'Steel', 'Ground'].includes(t))) {
      const dmg = Math.max(1, Math.round(mon.maxhp / 16));
      mon.hp = Math.max(0, mon.hp - dmg);
      this.pushLog('field', `【炽热火山口】灼热气浪烤灼，${this.displayName(mon)} 损失了 ${dmg} 点 HP！`);
      if (mon.hp <= 0) this.markFainted(mon);
      syncMonHp();
    } else if (this.field.id === 'scorching_desert' && !mon.types.some(t => ['Ground', 'Rock', 'Steel'].includes(t))) {
      const dmg = Math.max(1, Math.round(mon.maxhp / 16));
      mon.hp = Math.max(0, mon.hp - dmg);
      this.pushLog('field', `【烈日荒漠】风沙磨蚀，${this.displayName(mon)} 损失了 ${dmg} 点 HP！`);
      if (mon.hp <= 0) this.markFainted(mon);
      syncMonHp();
    } else if (this.field.id === 'toxic_swamp' && !mon.types.some(t => ['Poison', 'Steel', 'Grass'].includes(t)) && Math.random() < 0.2) {
      const dmg = Math.max(1, Math.round(mon.maxhp / 16));
      mon.hp = Math.max(0, mon.hp - dmg);
      this.pushLog('field', `【毒雾沼泽】泥沼侵蚀，${this.displayName(mon)} 损失了 ${dmg} 点 HP！`);
      if (mon.hp <= 0) this.markFainted(mon);
      syncMonHp();
    } else if (this.field.id === 'wind_valley' && !mon.types.includes('Flying') && mon.species.weightkg <= 30 && Math.random() < 0.2) {
      const dmg = Math.max(1, Math.round(mon.maxhp / 16));
      mon.hp = Math.max(0, mon.hp - dmg);
      this.pushLog('field', `【烈风峡谷】狂风卷起轻盈的 ${this.displayName(mon)}，造成 ${dmg} 点碰撞伤害！`);
      if (mon.hp <= 0) this.markFainted(mon);
      syncMonHp();
    } else if (this.field.id === 'sky_pillar' && (mon.types.includes('Flying') || mon.ability === 'levitate') && mon.hp < mon.maxhp) {
      const heal = Math.max(1, Math.round(mon.maxhp / 16));
      mon.hp = Math.min(mon.maxhp, mon.hp + heal);
      syncMonHp();
      this.pushLog('field', `【苍穹云海高塔】高空气流托举，${this.displayName(mon)} 回复了 ${heal} 点 HP！`);
    } else if (this.field.id === 'magnetic_foundry' && mon.types.includes('Steel') && mon.hp < mon.maxhp) {
      const heal = Math.max(1, Math.round(mon.maxhp / 16));
      mon.hp = Math.min(mon.maxhp, mon.hp + heal);
      syncMonHp();
      this.pushLog('field', `【强磁钢铁熔炉】磁力共鸣修复，${this.displayName(mon)} 回复了 ${heal} 点 HP！`);
    } else if (this.field.id === 'sakura_dojo' && mon.types.includes('Fighting') && mon.hp < mon.maxhp) {
      const heal = Math.max(1, Math.round(mon.maxhp / 16));
      mon.hp = Math.min(mon.maxhp, mon.hp + heal);
      syncMonHp();
      this.pushLog('field', `【古风落樱武道馆】武道吐纳调息，${this.displayName(mon)} 回复了 ${heal} 点 HP！`);
    } else if (this.field.id === 'distortion_rift' && !mon.types.some(t => ['Dragon', 'Ghost', 'Psychic'].includes(t))) {
      const dmg = Math.max(1, Math.round(mon.maxhp / 16));
      mon.hp = Math.max(0, mon.hp - dmg);
      this.pushLog('field', `【反转时空裂隙】次元乱流冲刷，${this.displayName(mon)} 损失了 ${dmg} 点 HP！`);
      if (mon.hp <= 0) this.markFainted(mon);
      syncMonHp();
    }
  }

  private clearNegativeBoosts(mon: SimPokemon) {
    for (const k of Object.keys(mon.boosts) as (keyof typeof mon.boosts)[]) {
      if (mon.boosts[k] < 0) mon.boosts[k] = 0;
    }
  }

  private tryExecuteMoveClashTurn(
    p1Act: SimPokemon,
    p2Act: SimPokemon,
    playerMoveIndex: number,
    playerZBoost: boolean,
    oppChoice: string,
    oppZBoost: boolean,
    verdict: PhysicsVerdict,
  ): boolean {
    if (!oppChoice.startsWith('move')) return false;
    const oppMoveIdx = Math.max(0, Number(oppChoice.split(' ')[1] || 1) - 1);
    const p1Slot = p1Act.moveSlots[playerMoveIndex] || p1Act.moveSlots[0];
    const p2Slot = p2Act.moveSlots[oppMoveIdx] || p2Act.moveSlots[0];
    if (!p1Slot || !p2Slot) return false;

    const m1 = this.battle.dex.moves.get(p1Slot.id);
    const m2 = this.battle.dex.moves.get(p2Slot.id);
    if (!m1.basePower || !m2.basePower) return false;
    // Publicly revealed via clash
    this.getObservedPlayerIntel(p1Act).revealedMoves.add(m1.id);

    const calcClashPower = (
      mon: SimPokemon,
      side: Side,
      mv: ReturnType<typeof this.battle.dex.moves.get>,
      zBoost: boolean,
    ) => {
      const meta = this.metaBySim.get(mon);
      const isSp = mv.category === 'Special';
      const baseStat = isSp ? mon.storedStats.spa : mon.storedStats.atk;
      const stg = isSp ? mon.boosts.spa : mon.boosts.atk;
      const effStat = Math.max(1, Math.round(baseStat * stageMultiplier(stg)));
      const hasOrig = mon.species.types.includes(mv.type as any) || mon.types.includes(mv.type as any);
      const hasTera = meta?.terastallized === mv.type;
      const stab = hasOrig && hasTera ? 2.0 : hasOrig || hasTera ? 1.5 : 1.0;
      let mult = stab;
      if (zBoost) mult *= 1.65;
      else if (meta?.isDynamax) mult *= 1.3;
      if (meta?.activeBond === 'now') mult *= 1.5;
      for (const a of this.getSideAuras(side)) {
        for (const h of a.hooks) {
          if (h.type === 'damage_multiplier_all' && h.value) mult *= h.value;
        }
      }
      const core = Math.floor((((2 * mon.level) / 5 + 2) * mv.basePower * (effStat / 100)) / 50) + 2;
      return {
        power: Math.max(10, Math.round(core * mult)),
        effStat,
        baseStat,
        stg,
        stab,
        mult,
      };
    };

    const p1Name = this.displayName(p1Act);
    const p2Name = this.displayName(p2Act);
    const m1Cn = store.getMoveCn(m1.id);
    const m2Cn = store.getMoveCn(m2.id);
    const c1 = calcClashPower(p1Act, this.battle.p1, m1, playerZBoost);
    const c2 = calcClashPower(p2Act, this.battle.p2, m2, oppZBoost);

    const p1PreHp = p1Act.hp;
    const p2PreHp = p2Act.hp;
    const diff = Math.abs(c1.power - c2.power);
    const diffRatio = diff / Math.max(1, Math.max(c1.power, c2.power));

    this.pushLog('move', `【正面招式对波】${p1Name} 的【${m1Cn}】(势能 ${c1.power}) ⚔️ ${p2Name} 的【${m2Cn}】(势能 ${c2.power})！`);
    this.pushStep({
      kind: 'move_announce',
      actorSide: 'player',
      targetSide: 'opponent',
      playerHp: p1PreHp,
      playerMaxHp: p1Act.maxhp,
      opponentHp: p2PreHp,
      opponentMaxHp: p2Act.maxhp,
      bannerText: `⚔️ 正面对波！【${m1Cn}】vs【${m2Cn}】`,
      subText: `${p1Name} 势能 ${c1.power} ⚔️ ${p2Name} 势能 ${c2.power}（差值 ${(diffRatio * 100).toFixed(1)}%）`,
    });

    const curTurn = Math.max(1, this.battle.turn);

    if (diffRatio <= 0.2) {
      const recoil = Math.max(5, diff + 5);
      p1Act.hp = Math.max(0, p1Act.hp - recoil);
      p2Act.hp = Math.max(0, p2Act.hp - recoil);
      if (p1Act.hp <= 0) this.markFainted(p1Act);
      if (p2Act.hp <= 0) this.markFainted(p2Act);

      const rep: DamageBreakdownReport = {
        id: this.nextReportId++,
        turn: curTurn,
        attackerSide: 'player',
        attackerName: p1Name,
        defenderName: p2Name,
        moveNameCn: `${m1Cn} ⚔️ ${m2Cn}（对波僵持）`,
        moveType: m1.type,
        moveTypeCn: TYPE_CN[m1.type] || m1.type,
        categoryCn: m1.category === 'Special' ? '特殊' : '物理',
        basePower: m1.basePower,
        accuracyText: '对波必中',
        hit: true,
        isCrit: false,
        effectiveness: 1,
        attackerLevel: p1Act.level,
        atkStatLabel: m1.category === 'Special' ? '特攻' : '物攻',
        atkBaseStat: c1.baseStat,
        atkStage: c1.stg,
        atkEffectiveStat: c1.effStat,
        defStatLabel: '敌方势能',
        defBaseStat: c2.power,
        defStage: 0,
        defEffectiveStat: c2.power,
        multipliers: [
          { label: '对波规则·势均力敌', factor: `差值 ${(diffRatio * 100).toFixed(1)}% ≤ 20%`, detail: `双方各吃 ${recoil} 点冲击余波` },
        ],
        rawFormulaEstimate: c1.power,
        finalDamage: recoil,
        hpBefore: p2PreHp,
        hpAfter: p2Act.hp,
        maxHp: p2Act.maxhp,
        notes: [verdict.reason, `我方势能 ${c1.power} vs 敌方势能 ${c2.power}，能量炸裂双方各受 ${recoil} 点余波伤害`],
      };
      this.damageReports.push(rep);
      this.pushLog('damage', `两股能量势均力敌轰然炸裂！双方各自承受了 ${recoil} 点冲击余波！`);
      this.pushStep({
        kind: 'move_hit',
        actorSide: 'player',
        targetSide: 'opponent',
        playerHp: p1Act.hp,
        playerMaxHp: p1Act.maxhp,
        opponentHp: p2Act.hp,
        opponentMaxHp: p2Act.maxhp,
        damageAmount: recoil,
        bannerText: `💥 对波僵持爆裂！双方各受 -${recoil} HP 余波！`,
        subText: `${p1Name} ${p1Act.hp}/${p1Act.maxhp} ｜ ${p2Name} ${p2Act.hp}/${p2Act.maxhp}`,
        breakdown: rep,
      });
    } else if (c1.power > c2.power) {
      const dmg = Math.max(12, diff);
      p2Act.hp = Math.max(0, p2Act.hp - dmg);
      if (p2Act.hp <= 0) this.markFainted(p2Act);
      const rep: DamageBreakdownReport = {
        id: this.nextReportId++,
        turn: curTurn,
        attackerSide: 'player',
        attackerName: p1Name,
        defenderName: p2Name,
        moveNameCn: `${m1Cn}（对波压制）`,
        moveType: m1.type,
        moveTypeCn: TYPE_CN[m1.type] || m1.type,
        categoryCn: m1.category === 'Special' ? '特殊' : '物理',
        basePower: m1.basePower,
        accuracyText: '贯通压制',
        hit: true,
        isCrit: false,
        effectiveness: 1,
        attackerLevel: p1Act.level,
        atkStatLabel: m1.category === 'Special' ? '特攻' : '物攻',
        atkBaseStat: c1.baseStat,
        atkStage: c1.stg,
        atkEffectiveStat: c1.effStat,
        defStatLabel: '敌方势能',
        defBaseStat: c2.power,
        defStage: 0,
        defEffectiveStat: c2.power,
        multipliers: [
          { label: '对波规则·强方贯通', factor: `${c1.power} - ${c2.power}`, detail: `贯通压制造成 ${dmg} 点伤害且我方无伤` },
        ],
        rawFormulaEstimate: c1.power,
        finalDamage: dmg,
        hpBefore: p2PreHp,
        hpAfter: p2Act.hp,
        maxHp: p2Act.maxhp,
        notes: [verdict.reason, `${p1Name} 正面击溃【${m2Cn}】，余威直贯 ${p2Name}！`],
      };
      this.damageReports.push(rep);
      this.pushLog('damage', `${p1Name} 的【${m1Cn}】彻底碾碎了对手的攻势！贯通造成 ${dmg} 点伤害，我方毫发无损！`);
      this.pushStep({
        kind: 'move_hit',
        actorSide: 'player',
        targetSide: 'opponent',
        playerHp: p1Act.hp,
        playerMaxHp: p1Act.maxhp,
        opponentHp: p2Act.hp,
        opponentMaxHp: p2Act.maxhp,
        damageAmount: dmg,
        bannerText: `🔥 对波胜利！${p1Name} 贯通击穿造成 -${dmg} HP！`,
        subText: `我方势能 ${c1.power} 碾压敌方 ${c2.power}，完全抵消对手攻击！`,
        breakdown: rep,
      });
    } else {
      const dmg = Math.max(12, diff);
      p1Act.hp = Math.max(0, p1Act.hp - dmg);
      if (p1Act.hp <= 0) this.markFainted(p1Act);
      const rep: DamageBreakdownReport = {
        id: this.nextReportId++,
        turn: curTurn,
        attackerSide: 'opponent',
        attackerName: p2Name,
        defenderName: p1Name,
        moveNameCn: `${m2Cn}（对波压制）`,
        moveType: m2.type,
        moveTypeCn: TYPE_CN[m2.type] || m2.type,
        categoryCn: m2.category === 'Special' ? '特殊' : '物理',
        basePower: m2.basePower,
        accuracyText: '贯通压制',
        hit: true,
        isCrit: false,
        effectiveness: 1,
        attackerLevel: p2Act.level,
        atkStatLabel: m2.category === 'Special' ? '特攻' : '物攻',
        atkBaseStat: c2.baseStat,
        atkStage: c2.stg,
        atkEffectiveStat: c2.effStat,
        defStatLabel: '我方势能',
        defBaseStat: c1.power,
        defStage: 0,
        defEffectiveStat: c1.power,
        multipliers: [
          { label: '对波规则·敌方贯通', factor: `${c2.power} - ${c1.power}`, detail: `敌方压制造成 ${dmg} 点伤害` },
        ],
        rawFormulaEstimate: c2.power,
        finalDamage: dmg,
        hpBefore: p1PreHp,
        hpAfter: p1Act.hp,
        maxHp: p1Act.maxhp,
        notes: [verdict.reason, `${p2Name} 的【${m2Cn}】反压击穿了我方攻势！`],
      };
      this.damageReports.push(rep);
      this.pushLog('damage', `糟糕！${p2Name} 的【${m2Cn}】威力更胜一筹，贯通造成 ${dmg} 点伤害！`);
      this.pushStep({
        kind: 'move_hit',
        actorSide: 'opponent',
        targetSide: 'player',
        playerHp: p1Act.hp,
        playerMaxHp: p1Act.maxhp,
        opponentHp: p2Act.hp,
        opponentMaxHp: p2Act.maxhp,
        damageAmount: dmg,
        bannerText: `⚠️ 对波失利！${p2Name} 贯通造成 -${dmg} HP！`,
        subText: `敌方势能 ${c2.power} 压过我方 ${c1.power}`,
        breakdown: rep,
      });
    }

    // If opponent active fainted during clash, settle EXP and either offer Shift switch or swap to next alive opponent mon
    if (p2Act.fainted) {
      this.settleExpForDefeated(p2Act);
      const nextSlot = this.pickBestSwitchSlot(this.battle.p2, this.battle.p1.active[0]);
      if (nextSlot !== null) {
        if (this.canOfferTrainerShiftSwitch()) {
          const nextOpp = this.battle.p2.pokemon[nextSlot];
          const nextName = nextOpp ? this.displayName(nextOpp) : '下一只宝可梦';
          this.pendingShiftOffer = { nextOppSlot: nextSlot, nextOppNameCn: nextName };
          this.pushLog('system', `${this.config.opponentName} 即将派出 ${nextName}！是否要更换我方宝可梦？`);
          this.pushStep({
            kind: 'status',
            actorSide: 'opponent',
            bannerText: `${this.config.opponentName} 即将派出 ${nextName}！`,
            subText: '可免费更换我方出战宝可梦，或继续迎战',
          });
        } else {
          this.executeOpponentReplacementSwitch(nextSlot);
        }
      }
    }

    const m1Meta = this.metaBySim.get(p1Act);
    if (m1Meta) m1Meta.activeBond = undefined;
    this.applyFieldEndTurn(p1Act);
    this.applyFieldEndTurn(this.battle.p2.active[0]);
    this.battle.turn++;
    return true;
  }

  private markFainted(mon: SimPokemon) {
    mon.hp = 0;
    mon.fainted = true;
    mon.status = 'fnt' as any;
    (mon.side as any).pokemonLeft = mon.side.pokemon.filter(p => !p.fainted && p.hp > 0).length;
    this.pushLog('status', `${this.displayName(mon)} 失去了战斗能力！`);
  }

  private handlePokeballThrow(action: BattlePlayerAction, isDoubles: boolean): BattleSnapshot {
    const p1 = this.battle.p1;
    const p2 = this.battle.p2;
    const p1Act = p1.active.find(m => m && !m.fainted && m.hp > 0) || p1.active[0];

    let targetSlot = 0;
    let p2Act: SimPokemon | null | undefined = null;
    if (isDoubles) {
      const preferredSlot = action.target === 2 ? 1 : 0;
      const preferredMon = p2.active[preferredSlot];
      if (preferredMon && !preferredMon.fainted && preferredMon.hp > 0) {
        targetSlot = preferredSlot;
        p2Act = preferredMon;
      } else {
        const firstAliveIdx = p2.active.findIndex(m => m && !m.fainted && m.hp > 0);
        if (firstAliveIdx >= 0) {
          targetSlot = firstAliveIdx;
          p2Act = p2.active[firstAliveIdx];
        }
      }
    } else {
      targetSlot = 0;
      p2Act = p2.active[0];
    }

    const isCatchableKind = this.config.kind === 'wild' || this.config.kind === 'boss_legendary';
    if (!this.config.canCatch || !isCatchableKind || !p2Act || p2Act.fainted || p2Act.hp <= 0) {
      this.pushLog('catch', !isCatchableKind ? '训练家对战中无法捕捉对手的宝可梦！' : '无法对训练家的宝可梦或已退场目标使用精灵球！');
      return this.getSnapshot();
    }
    const targetSemi = this.getMonLockAndSemiState(p2Act).semiInvulnerable;
    if (targetSemi) {
      this.pushLog('catch', `看不见 ${this.displayName(p2Act)} 的身影（正处于离场隐匿状态），无法瞄准投出精灵球！`);
      return this.getSnapshot();
    }

    const rawKey = action.itemId || 'pokeball';
    const ballId = normalizePokeballId(rawKey);
    const bagLookupKey = (this.bagItems[rawKey] || 0) > 0 ? rawKey : ballId;
    if ((this.bagItems[bagLookupKey] || 0) <= 0) {
      this.pushLog('catch', `背包里没有足够的 ${BAG_ITEM_CATALOG[ballId]?.nameCn || ballId}！`);
      return this.getSnapshot();
    }
    this.bagItems[bagLookupKey]--;

    const meta2 = this.metaBySim.get(p2Act)!;
    const meta1 = p1Act ? this.metaBySim.get(p1Act) : undefined;
    const sp = store.findSpecies(p2Act.species.id);
    const dexSp2 = this.battle.dex.species.get(p2Act.species.id);
    const targetSlotTag = (targetSlot === 1 ? 1 : 0) as 0 | 1;

    const rule = evaluatePokeballCatchRule({
      ballId,
      turn: Math.max(1, this.battle.turn),
      fieldId: this.field.id,
      locationName: this.config.locationName,
      timeOfDay: this.config.timeOfDay,
      targetInWater: this.config.targetInWater,
      isDarkOrCave: this.config.isDarkOrCave,
      ownedSpeciesNums: this.config.ownedSpeciesNums ? new Set(this.config.ownedSpeciesNums) : undefined,
      playerActive: p1Act
        ? {
            speciesId: p1Act.species.id,
            speciesNum: meta1?.source.speciesNum || p1Act.species.num || 0,
            level: p1Act.level,
            gender: (p1Act.gender || meta1?.source.gender || '') as any,
          }
        : undefined,
      target: {
        speciesId: p2Act.species.id,
        speciesNum: meta2.source.speciesNum || dexSp2?.num || sp?.num || 0,
        nameCn: this.displayName(p2Act),
        level: p2Act.level,
        gender: (p2Act.gender || meta2.source.gender || '') as any,
        types: [...p2Act.types],
        status: p2Act.status || '',
        baseSpeed: dexSp2?.baseStats?.spe,
        weightKg: dexSp2?.weightkg,
      },
    });

    const diyBst = meta2.diyBaseStats
      ? meta2.diyBaseStats.hp +
        meta2.diyBaseStats.atk +
        meta2.diyBaseStats.def +
        meta2.diyBaseStats.spa +
        meta2.diyBaseStats.spd +
        meta2.diyBaseStats.spe
      : undefined;
    const speciesCatchRate = resolveSpeciesCatchRate(
      meta2.isDiySpecies ? meta2.source.speciesId : p2Act.species.id,
      diyBst,
    );
    const isTotemOrAlpha = Boolean(
      meta2.source.bossKind && meta2.source.bossKind !== 'none' && meta2.source.bossKind !== 'legendary',
    );
    const calc = computeGen9CaptureOutcome({
      speciesCatchRate,
      curHp: p2Act.hp,
      maxHp: p2Act.maxhp,
      status: p2Act.status || '',
      ballMultiplier: rule.multiplier,
      ballFlatBonus: rule.flatBonus,
      guaranteed: rule.guaranteed,
      targetLevel: p2Act.level,
      playerCommandLevel: this.config.playerCommandLevel,
      isBossTotemOrAlpha: isTotemOrAlpha,
      pokedexCaughtCount: this.config.ownedSpeciesNums?.length || 0,
    });
    const caught = calc.caught;

    if (rule.guaranteed) {
      this.pushLog('catch', `掷出了【${rule.ballCn}】！${rule.reasonCn}`);
    } else {
      this.pushLog(
        'catch',
        `掷出了【${rule.ballCn}】！${rule.reasonCn}${calc.isCriticalCapture ? ' · ✨触发会心捕捉！' : ''}（${calc.formulaBreakdownCn}）`,
      );
    }

    const foeName = this.displayName(p2Act);

    // Stage 1: Throw Pokeball arc animation
    this.pushStep({
      kind: 'ball_throw',
      actorSide: 'player',
      targetSide: 'opponent',
      targetSlot: targetSlotTag,
      ballId,
      ballPhase: 'throw',
      bannerText: `${this.config.playerName} 朝 ${foeName} 掷出了【${rule.ballCn}】！`,
      subText: rule.reasonCn,
    });

    // Stage 2: Red-beam absorb animation
    this.pushStep({
      kind: 'ball_throw',
      actorSide: 'player',
      targetSide: 'opponent',
      targetSlot: targetSlotTag,
      ballId,
      ballPhase: 'absorb',
      bannerText: calc.isCriticalCapture
        ? `✨ 咻——！【${rule.ballCn}】在半空发出清脆的会心共鸣音，将 ${foeName} 吸入球中！`
        : `红光一闪，${foeName} 被吸入了【${rule.ballCn}】中！`,
      subText: calc.isCriticalCapture ? '会心捕捉触发：仅需摇晃 1 下即可决出胜负！' : '精灵球稳稳落在了地面上……',
    });

    // Stage 3: Authentic 0~3 shake animation matching the exact 4-check Gen 9 simulation
    if (rule.guaranteed) {
      this.pushStep({
        kind: 'ball_shake',
        actorSide: 'player',
        targetSide: 'opponent',
        targetSlot: targetSlotTag,
        ballId,
        ballCaught: true,
        ballPhase: 'shake',
        ballShakeIndex: 3,
        bannerText: `【${rule.ballCn}】绽放绝对捕获光辉！`,
        subText: `${rule.ballCn}锁定必定捕获！`,
      });
    } else if (calc.isCriticalCapture) {
      this.pushStep({
        kind: 'ball_shake',
        actorSide: 'player',
        targetSide: 'opponent',
        targetSlot: targetSlotTag,
        ballId,
        ballCaught: caught,
        ballPhase: 'shake',
        ballShakeIndex: 1,
        bannerText: '✨ 【会心捕捉】精灵球在地上沉稳地摇晃了唯一一下……',
        subText: calc.formulaBreakdownCn,
      });
    } else {
      for (let i = 1; i <= calc.shakesShown; i++) {
        this.pushStep({
          kind: 'ball_shake',
          actorSide: 'player',
          targetSide: 'opponent',
          targetSlot: targetSlotTag,
          ballId,
          ballCaught: caught,
          ballPhase: 'shake',
          ballShakeIndex: i,
          bannerText: i === 3 ? '摇晃第 3 下……屏住呼吸！' : `【${rule.ballCn}】摇晃第 ${i} 下……`,
          subText: calc.formulaBreakdownCn,
        });
      }
    }

    if (caught) {
      const caughtEntry: NonNullable<BattleSummary['caughtPokemon']> = {
        speciesId: meta2.isDiySpecies ? meta2.source.speciesId : p2Act.species.id,
        nameCn: foeName,
        level: p2Act.level,
        shiny: meta2.source.shiny,
        ballId,
        ballCn: rule.ballCn,
        gender: (p2Act.gender === 'M' || p2Act.gender === 'F' ? p2Act.gender : meta2.source.gender || 'N') as 'M' | 'F' | 'N',
        nature: meta2.source.nature,
        abilityId: meta2.diyAbility?.id || p2Act.ability || meta2.source.abilityId,
        isIllegalAbility: Boolean(meta2.source.isIllegalAbility),
        moves: meta2.source.moves && meta2.source.moves.length > 0
          ? [...meta2.source.moves]
          : p2Act.moveSlots.map(ms => ms.id).filter(Boolean),
        ivs: meta2.source.ivs ? { ...meta2.source.ivs } : undefined,
        hp: rule.postCatch.healFull ? p2Act.maxhp : Math.max(1, p2Act.hp),
        maxHp: p2Act.maxhp,
        status: rule.postCatch.healFull ? '' : (p2Act.status || ''),
        postCatchHealFull: Boolean(rule.postCatch.healFull),
        postCatchHappiness: rule.postCatch.initialHappiness,
      };
      this.caughtList.push(caughtEntry);
      this.caughtPokemon = this.caughtList[0];
      meta2.caught = true;

      const postEffectNote = rule.postCatch.healFull
        ? '（治愈球生效：已回满 HP 并清除异常）'
        : rule.postCatch.initialHappiness
          ? `（友友球生效：基础亲密度直达 ${rule.postCatch.initialHappiness}）`
          : rule.postCatch.doubleFriendshipGrowth
            ? '（豪华球生效：今后亲密度成长翻倍）'
            : '';
      this.pushLog('catch', `咔哒！用【${rule.ballCn}】成功收服了 ${foeName}（Lv.${p2Act.level}）！${postEffectNote}`);
      this.pushStep({
        kind: 'catch',
        actorSide: 'player',
        targetSide: 'opponent',
        targetSlot: targetSlotTag,
        ballId,
        ballCaught: true,
        ballPhase: 'caught',
        bannerText: `✦ 咔哒！用【${rule.ballCn}】成功收服了 ${foeName}（Lv.${p2Act.level}）！`,
        subText: postEffectNote || `已收编至同行队伍或电脑盒子`,
      });
      this.highlights.push(`用${rule.ballCn}收服了 Lv.${p2Act.level} ${foeName}`);
      this.settleExpForDefeated(p2Act);

      // Remove caught wild Pokémon from active battle field cleanly
      p2Act.hp = 0;
      p2Act.fainted = true;
      p2Act.isActive = false;
      (p2 as any).pokemonLeft = p2.pokemon.filter(p => p && !p.fainted && p.hp > 0).length;

      const remainingFoes = p2.pokemon.filter(m => m && !m.fainted && m.hp > 0);
      if (remainingFoes.length === 0) {
        this.pushStep({
          kind: 'result',
          actorSide: 'player',
          bannerText: '🏆 野生遭遇战结算完成！',
          subText: `共收服 ${this.caughtList.length} 只野生宝可梦，战报与经验已同步。`,
        });
        this.ended = true;
        this.winner = 'caught';
        this.finalizeBattle('caught');
        return this.getSnapshot();
      }

      // Battle continues with remaining wild Pokémon!
      if (!isDoubles) {
        const nextFoe = remainingFoes[0];
        p2.active[0] = nextFoe;
        nextFoe.isActive = true;
        this.trackedHp.p2 = nextFoe.hp;
        this.trackedHp.p2Max = nextFoe.maxhp;
        this.pushLog('system', `另一只野生 ${this.displayName(nextFoe)} 冲了出来！`);
        this.pushStep({
          kind: 'switch',
          actorSide: 'opponent',
          targetSlot: 0,
          opponentHp: nextFoe.hp,
          opponentMaxHp: nextFoe.maxhp,
          switchedMon: this.toActiveMonView(nextFoe, p2.pokemon.indexOf(nextFoe), p1Act),
          bannerText: `另一只野生 ${this.displayName(nextFoe)} 冲了出来！`,
          subText: `剩余 ${remainingFoes.length} 只野生宝可梦仍在对峙中！`,
        });
        this.applyEntryHooks(nextFoe, p2, p1, this.getSideAuras(p2));
        return this.getSnapshot();
      }

      // Doubles continuation: bring in bench wild Pokémon into the freed slot if available
      const nextBench = remainingFoes.find(m => !p2.active.includes(m));
      if (nextBench) {
        p2.active[targetSlot] = nextBench;
        nextBench.isActive = true;
        this.pushLog('system', `另一只野生 ${this.displayName(nextBench)} 补位冲了上来！`);
        this.pushStep({
          kind: 'switch',
          actorSide: 'opponent',
          targetSlot: targetSlotTag,
          switchedMon: this.toActiveMonView(nextBench, p2.pokemon.indexOf(nextBench), p1Act),
          bannerText: `另一只野生 ${this.displayName(nextBench)} 补位冲了上来！`,
          subText: `剩余 ${remainingFoes.length} 只野生宝可梦仍在场上！`,
        });
        this.applyEntryHooks(nextBench, p2, p1, this.getSideAuras(p2), true);
      } else {
        this.pushLog('system', `场上仍有 ${remainingFoes.length} 只野生宝可梦虎视眈眈，战斗继续！`);
      }

      // Remaining active wild Pokémon counter-attack safely without touching mutated Showdown slots
      this.executeOpponentDoublesSoloTurn();
      this.postTurnProcessing();
      return this.getSnapshot();
    }

    // Breakout (catch failed — authentic Gen 9 behavior, no artificial +15% pity stacking)
    this.pushLog('catch', `${calc.breakoutFlavorCn}（尝试削减 HP、施加睡眠/麻痹异常或选用克制精灵球可显著提升捕获率）`);
    this.pushStep({
      kind: 'catch',
      actorSide: 'player',
      targetSide: 'opponent',
      targetSlot: targetSlotTag,
      ballId,
      ballCaught: false,
      ballPhase: 'breakout',
      bannerText: `砰！${foeName} 破球脱出了！`,
      subText: calc.breakoutFlavorCn,
    });

    if (isDoubles) {
      this.executeOpponentDoublesSoloTurn();
    } else {
      this.executeOpponentSoloTurn();
    }
    this.postTurnProcessing();
    return this.getSnapshot();
  }

  private handleBagItemUse(action: BattlePlayerAction, isDoubles: boolean): BattleSnapshot {
    const p1 = this.battle.p1;
    const p2 = this.battle.p2;
    const p1Act = p1.active.find(m => m && !m.fainted && m.hp > 0) || p1.active[0];
    const p2Act = p2.active.find(m => m && !m.fainted && m.hp > 0) || p2.active[0];

    const itemId = normalizeBagItemKey(action.itemId || 'potion');
    const bagKey = (this.bagItems[action.itemId || ''] || 0) > 0 ? (action.itemId || itemId) : itemId;
    const itemInfo = BAG_ITEM_CATALOG[itemId];
    if (!itemInfo || (this.bagItems[bagKey] || 0) <= 0) {
      this.pushLog('system', '道具数量不足！');
      return this.getSnapshot();
    }

    if (itemInfo.revive) {
      const targetMon =
        typeof action.targetSlot === 'number'
          ? p1.pokemon[action.targetSlot]
          : p1.pokemon.find(m => m && (m.fainted || m.hp <= 0));
      if (!targetMon || (!targetMon.fainted && targetMon.hp > 0)) {
        this.pushLog('system', '当前没有濒死的宝可梦需要复活（未消耗道具）。');
        return this.getSnapshot();
      }
      this.bagItems[bagKey]--;
      targetMon.fainted = false;
      targetMon.status = '';
      const revivedHp = Math.max(1, Math.round(targetMon.maxhp * (itemInfo.healPercent || 0.5)));
      targetMon.hp = Math.min(targetMon.maxhp, revivedHp);
      (p1 as any).pokemonLeft = p1.pokemon.filter(p => p && !p.fainted && p.hp > 0).length;
      this.pushLog('system', `对濒死的 ${this.displayName(targetMon)} 使用了【${itemInfo.nameCn}】，已复活并回复至 ${targetMon.hp}/${targetMon.maxhp} HP！`);
      this.pushStep({
        kind: 'item_use',
        actorSide: 'player',
        targetSide: 'player',
        playerHp: p1Act?.hp,
        playerMaxHp: p1Act?.maxhp,
        opponentHp: p2Act?.hp,
        opponentMaxHp: p2Act?.maxhp,
        healAmount: targetMon.hp,
        bannerText: `${this.config.playerName} 使用了【${itemInfo.nameCn}】！`,
        subText: `${this.displayName(targetMon)} 重新振作起来（HP ${targetMon.hp}/${targetMon.maxhp}）`,
      });
    } else {
      const targetMon =
        typeof action.targetSlot === 'number'
          ? p1.pokemon[action.targetSlot]
          : p1.active.find(m => m && !m.fainted && m.hp > 0) || p1.active[0];
      if (!targetMon || targetMon.fainted || targetMon.hp <= 0) {
        this.pushLog('system', '该宝可梦已濒死，请使用活力碎片 / 活力块复活（未消耗道具）。');
        return this.getSnapshot();
      }
      const canHeal = Boolean((itemInfo.healHp || itemInfo.healPercent) && targetMon.hp < targetMon.maxhp);
      const matchesStatus = Boolean(
        itemInfo.cureStatus &&
          targetMon.status &&
          (!itemInfo.cureStatuses || itemInfo.cureStatuses.includes(String(targetMon.status))),
      );
      if (!canHeal && !matchesStatus) {
        this.pushLog('system', `当前目标无需使用【${itemInfo.nameCn}】（满血或状态不匹配，未消耗道具）。`);
        return this.getSnapshot();
      }

      this.bagItems[itemId]--;
      const beforeHp = targetMon.hp;
      let cured = false;
      if (matchesStatus && targetMon.status) {
        targetMon.cureStatus();
        cured = true;
      }
      let healed = 0;
      if (itemInfo.healPercent) {
        const amt = Math.max(1, Math.round(targetMon.maxhp * itemInfo.healPercent));
        targetMon.hp = Math.min(targetMon.maxhp, targetMon.hp + amt);
        healed = targetMon.hp - beforeHp;
      } else if (itemInfo.healHp) {
        targetMon.hp = Math.min(targetMon.maxhp, targetMon.hp + itemInfo.healHp);
        healed = targetMon.hp - beforeHp;
      }
      if (targetMon === p1.active[0]) {
        this.trackedHp.p1 = targetMon.hp;
      }
      const detail =
        healed > 0 && cured
          ? `回复 ${healed} HP 并解除异常`
          : healed > 0
            ? `回复 ${healed} HP`
            : '解除异常状态';
      this.pushLog('system', `对 ${this.displayName(targetMon)} 使用了【${itemInfo.nameCn}】，${detail}！`);
      this.pushStep({
        kind: 'item_use',
        actorSide: 'player',
        targetSide: 'player',
        playerHp: p1Act?.hp,
        playerMaxHp: p1Act?.maxhp,
        opponentHp: p2Act?.hp,
        opponentMaxHp: p2Act?.maxhp,
        healAmount: healed,
        bannerText: `${this.config.playerName} 使用了【${itemInfo.nameCn}】！`,
        subText: `${this.displayName(targetMon)} ${detail}（HP ${beforeHp} → ${targetMon.hp}/${targetMon.maxhp}）`,
      });
    }

    // Properly advance ONLY opponent counter-turn (prevents free player moves in 2v2 doubles!)
    if (isDoubles) {
      this.executeOpponentDoublesSoloTurn();
    } else {
      this.executeOpponentSoloTurn();
    }
    this.postTurnProcessing();
    return this.getSnapshot();
  }

  private executeOpponentDoublesSoloTurn() {
    const p1 = this.battle.p1;
    const p2 = this.battle.p2;
    const aliveFoes = p2.active.filter(m => m && !m.fainted && m.hp > 0);
    for (const foe of aliveFoes) {
      const alivePlayers = p1.active.filter(m => m && !m.fainted && m.hp > 0);
      if (alivePlayers.length === 0) break;
      const targetPlayer = alivePlayers[Math.floor(Math.random() * alivePlayers.length)];
      this.executeOpponentSoloAttack(foe, targetPlayer);
    }
  }

  private executeOpponentSoloTurn() {
    const p1Act = this.battle.p1.active[0];
    const p2Act = this.battle.p2.active[0];
    if (!p1Act || !p2Act || p1Act.fainted || p2Act.fainted) return;
    this.executeOpponentSoloAttack(p2Act, p1Act);
  }

  private executeOpponentSoloAttack(p2Act: SimPokemon, p1Act: SimPokemon) {
    if (!p1Act || !p2Act || p1Act.fainted || p2Act.fainted) return;

    const p2Vols = ((p2Act as any).volatiles || {}) as Record<string, any>;
    // Respect recharge immobilization during solo turn!
    if (p2Vols['mustrecharge']) {
      delete p2Vols['mustrecharge'];
      this.ensureSinglesMoveRequestsReady();
      this.pushLog('status', `对手的 ${this.displayName(p2Act)} 因招式的反作用力动弹不得！`);
      this.pushStep({
        kind: 'status',
        actorSide: 'opponent',
        bannerText: `对手的 ${this.displayName(p2Act)} 因反作用力无法行动！`,
      });
      return;
    }
    if (p2Act.status === 'slp') {
      this.pushLog('status', `对手的 ${this.displayName(p2Act)} 正在熟睡中，没有发起追击！`);
      this.pushStep({
        kind: 'status',
        actorSide: 'opponent',
        bannerText: `对手的 ${this.displayName(p2Act)} 正在熟睡中！`,
      });
      return;
    }
    if (p2Act.status === 'frz') {
      this.pushLog('status', `对手的 ${this.displayName(p2Act)} 身体被冰冻住，无法动弹！`);
      this.pushStep({
        kind: 'status',
        actorSide: 'opponent',
        bannerText: `对手的 ${this.displayName(p2Act)} 处于冰冻状态无法行动！`,
      });
      return;
    }
    if (p2Act.status === 'par' && Math.random() < 0.25) {
      this.pushLog('status', `对手的 ${this.displayName(p2Act)} 身体麻痹，没能使出招式！`);
      this.pushStep({
        kind: 'status',
        actorSide: 'opponent',
        bannerText: `对手的 ${this.displayName(p2Act)} 因麻痹无法行动！`,
      });
      return;
    }

    const lockedTwoTurnMove = p2Vols['twoturnmove']?.move;
    const engine = battleAiRegistry.resolve(this.config.aiEngineId);
    const chosenId = lockedTwoTurnMove || engine.pickSoloTurnMove(this.buildAiContext());
    if (lockedTwoTurnMove) {
      for (const vKey of ['twoturnmove', 'dig', 'fly', 'bounce', 'skydrop', 'dive', 'phantomforce', 'shadowforce']) {
        delete p2Vols[vKey];
      }
      this.ensureSinglesMoveRequestsReady();
    }
    const chosen = this.battle.dex.moves.get(chosenId || p2Act.moveSlots[0]?.id || 'tackle');
    // Respect player semi-invulnerable state in doubles solo counter-attacks
    const p1Semi = this.getMonLockAndSemiState(p1Act).semiInvulnerable;
    if (p1Semi) {
      this.pushLog('move', `对手的 ${this.displayName(p2Act)} 使出了【${store.getMoveCn(chosen.id)}】，但 ${this.displayName(p1Act)} 不在场上，攻击落空了！`);
      this.pushStep({
        kind: 'move_hit',
        actorSide: 'opponent',
        targetSide: 'player',
        missed: true,
        bannerText: `对手的【${store.getMoveCn(chosen.id)}】没有打中离场中的 ${this.displayName(p1Act)}！`,
      });
      return;
    }
    const p1Meta = this.metaBySim.get(p1Act);
    const defTypes = p1Meta?.terastallized && p1Meta.terastallized !== 'Stellar' ? [p1Meta.terastallized] : [...p1Act.types];
    const eff = getTypeEffectiveness(chosen.type, defTypes);
    const stab = p2Act.types.includes(chosen.type) ? 1.5 : 1;
    const isSpecial = chosen.category === 'Special';
    const atkBase = isSpecial ? p2Act.storedStats.spa : p2Act.storedStats.atk;
    const defBase = isSpecial ? p1Act.storedStats.spd : p1Act.storedStats.def;
    const atkStage = isSpecial ? p2Act.boosts.spa : p2Act.boosts.atk;
    const defStage = isSpecial ? p1Act.boosts.spd : p1Act.boosts.def;
    const atkEff = Math.max(1, Math.round(atkBase * stageMultiplier(atkStage)));
    const defEff = Math.max(1, Math.round(defBase * stageMultiplier(defStage)));

    const raw = Math.floor((((2 * p2Act.level) / 5 + 2) * (chosen.basePower || 40) * (atkEff / defEff)) / 50) + 2;
    const rand = 0.85 + Math.random() * 0.15;
    const dmg = eff === 0 ? 0 : Math.max(1, Math.round(raw * stab * eff * rand));
    const mvCn = store.getMoveCn(chosen.id);
    const mvTypeCn = TYPE_CN[chosen.type] || chosen.type;
    const catCn = isSpecial ? '特殊' : '物理';
    const prevHp = p1Act.hp;

    this.pushLog('move', `对手的 ${this.displayName(p2Act)} 趁机使出了【${mvCn}】！`);
    this.pushStep({
      kind: 'move_announce',
      actorSide: 'opponent',
      targetSide: 'player',
      playerHp: prevHp,
      playerMaxHp: p1Act.maxhp,
      opponentHp: p2Act.hp,
      opponentMaxHp: p2Act.maxhp,
      bannerText: `对手的 ${this.displayName(p2Act)} 趁机使出了【${mvCn}】！`,
      subText: `${mvTypeCn}属性 · ${catCn} · 威力 ${chosen.basePower || 40}`,
    });

    if (eff === 0) {
      this.pushLog('damage', `似乎对 ${this.displayName(p1Act)} 没有效果……`);
      this.pushStep({
        kind: 'move_hit',
        actorSide: 'opponent',
        targetSide: 'player',
        playerHp: prevHp,
        playerMaxHp: p1Act.maxhp,
        opponentHp: p2Act.hp,
        opponentMaxHp: p2Act.maxhp,
        effectiveness: 0,
        bannerText: `完全免疫！对 ${this.displayName(p1Act)} 没有效果……`,
      });
    } else {
      p1Act.hp = Math.max(0, p1Act.hp - dmg);
      const mults: DamageMultiplierItem[] = [];
      if (stab > 1) mults.push({ label: '本系一致 STAB', factor: `×${stab}` });
      mults.push({ label: '属性克制', factor: `×${eff}`, detail: `${mvTypeCn} → ${defTypes.map(t => TYPE_CN[t] || t).join('·')}` });

      const report: DamageBreakdownReport = {
        id: this.nextReportId++,
        turn: Math.max(1, this.battle.turn),
        attackerSide: 'opponent',
        attackerName: this.displayName(p2Act),
        defenderName: this.displayName(p1Act),
        moveNameCn: mvCn,
        moveType: chosen.type,
        moveTypeCn: mvTypeCn,
        categoryCn: catCn,
        basePower: chosen.basePower || 40,
        accuracyText: chosen.accuracy === true ? '必中' : `${chosen.accuracy}%`,
        hit: true,
        isCrit: false,
        effectiveness: eff,
        attackerLevel: p2Act.level,
        atkStatLabel: isSpecial ? '特攻' : '物攻',
        atkBaseStat: atkBase,
        atkStage,
        atkEffectiveStat: atkEff,
        defStatLabel: isSpecial ? '特防' : '物防',
        defBaseStat: defBase,
        defStage,
        defEffectiveStat: defEff,
        multipliers: mults,
        rawFormulaEstimate: raw,
        finalDamage: dmg,
        hpBefore: prevHp,
        hpAfter: p1Act.hp,
        maxHp: p1Act.maxhp,
        notes: ['玩家使用道具期间对手发动攻击'],
      };
      this.damageReports.push(report);

      this.pushLog('damage', `${this.displayName(p1Act)} 受到 ${dmg} 点伤害${eff >= 2 ? '（效果绝佳！）' : eff < 1 ? '（效果不佳）' : ''}！`);
      this.pushStep({
        kind: 'move_hit',
        actorSide: 'opponent',
        targetSide: 'player',
        playerHp: p1Act.hp,
        playerMaxHp: p1Act.maxhp,
        opponentHp: p2Act.hp,
        opponentMaxHp: p2Act.maxhp,
        damageAmount: dmg,
        effectiveness: eff,
        bannerText: `${this.displayName(p1Act)} 受到 ${dmg} 点伤害！${eff >= 2 ? '效果绝佳！' : ''}`,
        subText: `${report.atkStatLabel}${atkEff} vs ${report.defStatLabel}${defEff} · HP ${prevHp} → ${p1Act.hp}/${p1Act.maxhp}`,
        breakdown: report,
      });

      if (p1Act.hp <= 0) {
        this.markFainted(p1Act);
        this.pushStep({
          kind: 'faint',
          targetSide: 'player',
          playerHp: 0,
          playerMaxHp: p1Act.maxhp,
          opponentHp: p2Act.hp,
          opponentMaxHp: p2Act.maxhp,
          bannerText: `${this.displayName(p1Act)} 失去了战斗能力！`,
        });
      }
    }
  }

  public getPhysicsPatternCounts(): Record<string, number> {
    return { ...this.playerPhysicsPatternCounts };
  }

  public setAiEngine(engineId: string): BattleSnapshot {
    const resolved = battleAiRegistry.resolve(engineId);
    this.config.aiEngineId = resolved.id;
    this.pushLog('system', `【对战 AI 引擎切换】已切换至：${resolved.name} (v${resolved.version})`);
    return this.getSnapshot();
  }

  public setAiDifficulty(difficulty: BattleAiDifficulty): BattleSnapshot {
    if (!BATTLE_AI_DIFFICULTY_META[difficulty]) return this.getSnapshot();
    this.config.aiDifficulty = difficulty;
    const meta = BATTLE_AI_DIFFICULTY_META[difficulty];
    this.pushLog('system', `【对战 AI 原型切换】当前对手战术身份已切换为 ${meta.label}（${meta.summary}）`);
    return this.getSnapshot();
  }

  public setDifficultyMode(mode: BattleDifficultyMode): BattleSnapshot {
    const normalized = normalizeBattleDifficultyMode(mode);
    this.config.difficultyMode = normalized;
    const meta = BATTLE_DIFFICULTY_MODE_META[normalized];
    this.pushLog('system', `【对战难度模式】已切换为 ${meta.icon} ${meta.label}模式（${meta.summary}）`);
    return this.getSnapshot();
  }

  private recordPlayerHabitTurn(opts: { moveId?: string; switched?: boolean; usedMechanic?: boolean }) {
    this.sessionPlayerHabits.totalTurns += 1;
    if (opts.usedMechanic && this.battle.turn <= 2 && !this.recordedEarlyMechanicThisBattle) {
      this.recordedEarlyMechanicThisBattle = true;
      this.sessionPlayerHabits.earlyMechanicCount += 1;
    }
    if (opts.switched) {
      this.sessionPlayerHabits.switchCount += 1;
      return;
    }
    if (!opts.moveId) return;
    const mv = this.battle.dex.moves.get(opts.moveId);
    if (!mv?.exists) return;

    if (mv.selfSwitch) {
      this.sessionPlayerHabits.switchCount += 1;
    }
    if (mv.priority > 0 && mv.category !== 'Status') {
      this.sessionPlayerHabits.priorityMoveCount += 1;
    }
    if (mv.category === 'Status') {
      const hasPositiveSelfBoost =
        Boolean(mv.boosts) &&
        (mv.target === 'self' || mv.target === 'adjacentAllyOrSelf') &&
        Object.values(mv.boosts || {}).some(v => (v || 0) > 0);
      if (hasPositiveSelfBoost) {
        this.sessionPlayerHabits.setupCount += 1;
      }
      const isHazardOrStatusControl =
        Boolean(mv.status) ||
        mv.id === 'stealthrock' ||
        mv.id === 'spikes' ||
        mv.id === 'toxicspikes' ||
        mv.id === 'stickyweb' ||
        mv.id === 'yawn' ||
        mv.id === 'leechseed' ||
        mv.id === 'taunt' ||
        mv.id === 'substitute';
      if (isHazardOrStatusControl) {
        this.sessionPlayerHabits.hazardStatusCount += 1;
      }
    } else if (mv.type) {
      this.sessionPlayerHabits.moveTypeCounts[mv.type] =
        (this.sessionPlayerHabits.moveTypeCounts[mv.type] || 0) + 1;
    }
  }

  private getEffectivePlayerHabits(): PlayerBattleHabits {
    const base = this.config.playerHabits;
    const mergedTypes: Record<string, number> = { ...(base?.moveTypeCounts || {}) };
    for (const [t, c] of Object.entries(this.sessionPlayerHabits.moveTypeCounts)) {
      mergedTypes[t] = (mergedTypes[t] || 0) + c;
    }
    return {
      totalTurns: (base?.totalTurns || 0) + this.sessionPlayerHabits.totalTurns,
      battlesRecorded: (base?.battlesRecorded || 0) + (this.sessionPlayerHabits.totalTurns > 0 ? 1 : 0),
      rivalEncounters: base?.rivalEncounters || 0,
      setupCount: (base?.setupCount || 0) + this.sessionPlayerHabits.setupCount,
      switchCount: (base?.switchCount || 0) + this.sessionPlayerHabits.switchCount,
      hazardStatusCount: (base?.hazardStatusCount || 0) + this.sessionPlayerHabits.hazardStatusCount,
      earlyMechanicCount: (base?.earlyMechanicCount || 0) + this.sessionPlayerHabits.earlyMechanicCount,
      priorityMoveCount: (base?.priorityMoveCount || 0) + this.sessionPlayerHabits.priorityMoveCount,
      moveTypeCounts: mergedTypes,
    };
  }

  private getObservedPlayerIntel(mon: SimPokemon): ObservedMonIntel {
    const uid = this.metaBySim.get(mon)?.uid || mon.species.id;
    let intel = this.playerIntelByUid.get(uid);
    if (!intel) {
      intel = { revealedMoves: new Set<string>(), revealedAbility: false, revealedItem: false };
      this.playerIntelByUid.set(uid, intel);
    }
    return intel;
  }

  private recordPublicIntelFromSimLogs(lines: string[]) {
    const p1Act = this.battle.p1.active[0];
    if (!p1Act) return;
    const intel = this.getObservedPlayerIntel(p1Act);

    for (const line of lines) {
      if (!line.startsWith('|')) continue;
      const parts = line.split('|');
      const cmd = parts[1];
      const actor = parts[2] || '';
      const isP1Target = actor.startsWith('p1');

      if (cmd === 'move' && isP1Target && parts[3]) {
        const mv = this.battle.dex.moves.get(parts[3]);
        const id = mv.id || parts[3].toLowerCase().replace(/[^a-z0-9]/g, '');
        if (id) intel.revealedMoves.add(id);
      }

      if (
        (cmd === '-ability' && isP1Target) ||
        (cmd === '-activate' && isP1Target && line.includes('ability:')) ||
        (isP1Target && line.includes('[from] ability:')) ||
        line.includes('[of] p1') && line.includes('[from] ability:')
      ) {
        intel.revealedAbility = true;
      }

      if (
        ((cmd === '-item' || cmd === '-enditem') && isP1Target) ||
        (isP1Target && line.includes('[from] item:')) ||
        (line.includes('[of] p1') && line.includes('[from] item:'))
      ) {
        intel.revealedItem = true;
      }
    }
  }

  private buildAiContext(): BattleAiContext {
    return {
      battle: this.battle,
      field: this.field,
      difficulty: this.config.aiDifficulty,
      difficultyMode: normalizeBattleDifficultyMode(this.config.difficultyMode),
      playerHabits: this.getEffectivePlayerHabits(),
      opponentTrainerId: this.config.opponentTrainerId,
      opponentStyle: this.config.opponentStyle,
      opponentPreferredMechanic: this.config.opponentPreferredMechanic,
      opponentSignatureMoves: this.config.opponentSignatureMoves,
      playerAuras: this.getSideAuras(this.battle.p1),
      opponentAuras: this.getSideAuras(this.battle.p2),
      opponentMechanicsUsed: this.opponentMechanicsUsed,
      opponentMechanicsLimit: this.config.opponentMechanicsLimit,
      consecutiveSwitches: this.consecutiveOpponentSwitches,
      lastOpponentMoveId: this.lastOpponentMoveId,
      getMeta: mon => this.metaBySim.get(mon),
      getObservedPlayerIntel: mon => this.getObservedPlayerIntel(mon),
      canMegaEvolve: mon => {
        const m = this.metaBySim.get(mon);
        if (!m || m.isMega || m.isDynamax || m.terastallized) return false;
        const baseId = this.battle.dex.toID(mon.species.baseSpecies);
        const hasOfficial = [`${baseId}mega`, `${baseId}megax`, `${baseId}megay`].some(c => this.battle.dex.species.get(c).exists);
        // Official Mega always eligible; Unofficial Universal Mega reserved for partners / aces
        return hasOfficial || Boolean(m.source.isPartner || m.source.unofficialMegaSpec);
      },
    };
  }

  /** Step 1: Lock opponent's decision strictly BEFORE player's turn action/mechanic/bond is revealed */
  private planOpponentAction(): AiDecisionResult {
    const p2 = this.battle.p2;
    const p1Act = this.battle.p1.active[0];
    const p2Act = p2.active[0];
    if (!p2Act || !p1Act) {
      return { choice: 'default', mechanic: 'none', intentNote: '默认行动' };
    }
    const engine = battleAiRegistry.resolve(this.config.aiEngineId);
    return engine.decideAction(this.buildAiContext());
  }

  /** Step 2: Execute the opponent's pre-locked mechanic & return its chosen action */
  private commitOpponentAction(decision: AiDecisionResult): { choice: string; usedZ: boolean } {
    const p2 = this.battle.p2;
    const p2Act = p2.active[0];
    this.lastOpponentIntent = decision.intentNote;

    let usedZ = false;
    if (p2Act && decision.mechanic !== 'none' && !decision.choice.startsWith('switch')) {
      const triggered = this.triggerMechanic(p2, p2Act, decision.mechanic, decision.teraType);
      if (triggered === 'zmove') usedZ = true;
    }

    if (decision.choice.startsWith('switch')) {
      this.consecutiveOpponentSwitches++;
      this.lastOpponentMoveId = '';
    } else {
      this.consecutiveOpponentSwitches = 0;
      const moveMatch = decision.choice.match(/^move\s+(\d+)/);
      const reqMoves = ((p2.activeRequest as any)?.active?.[0]?.moves || []) as { id: string }[];
      const mvIdx = moveMatch ? Number(moveMatch[1]) - 1 : -1;
      this.lastOpponentMoveId = mvIdx >= 0 && reqMoves[mvIdx]?.id ? reqMoves[mvIdx].id : '';
    }

    return { choice: decision.choice, usedZ };
  }

  private pickBestSwitchSlot(_side: Side, _foe: SimPokemon | undefined): number | null {
    const engine = battleAiRegistry.resolve(this.config.aiEngineId);
    return engine.pickForceSwitch(this.buildAiContext());
  }

  private patchLatestReportForSide(attackerSide: 'player' | 'opponent', fn: (rep: DamageBreakdownReport) => void) {
    const curTurn = Math.max(1, this.battle.turn);
    for (let i = this.damageReports.length - 1; i >= 0; i--) {
      const r = this.damageReports[i];
      if (r.turn === curTurn && r.attackerSide === attackerSide) {
        fn(r);
        return;
      }
    }
  }

  private parseHpFromToken(hpToken: string, fallbackMax: number): { hp: number; maxHp: number } {
    const clean = (hpToken || '').split(' ')[0];
    if (clean === '0') return { hp: 0, maxHp: fallbackMax };
    const m = clean.match(/^(\d+)\/(\d+)$/);
    if (m) return { hp: Number(m[1]), maxHp: Number(m[2]) };
    return { hp: fallbackMax, maxHp: fallbackMax };
  }

  private drainSimLogs(): string[] {
    const slice = this.battle.log.slice(this.simLogCursor);
    this.simLogCursor = this.battle.log.length;
    this.recordPublicIntelFromSimLogs(slice);

    interface ActiveMoveCtx {
      attackerSide: 'player' | 'opponent';
      attackerMon?: SimPokemon;
      defenderMon?: SimPokemon;
      attackerUid?: string;
      defenderUid?: string;
      moveId: string;
      moveCn: string;
      moveType: string;
      moveTypeCn: string;
      category: string;
      categoryCn: string;
      basePower: number;
      accuracyText: string;
      isSpreadMove?: boolean;
      isZMove?: boolean;
      isMaxMove?: boolean;
      isMaxGuard?: boolean;
      mechanicOverride?: TurnMechanicMoveOverride;
      isCrit: boolean;
      effectiveness: number;
      immune: boolean;
      missed: boolean;
      reported: boolean;
    }

    let activeMove: ActiveMoveCtx | null = null;
    let skipNextAfterSplit = false;

    for (let i = 0; i < slice.length; i++) {
      const line = slice[i];
      if (!line.startsWith('|')) continue;
      const parts = line.split('|');
      const cmd = parts[1];
      if (cmd === 'split') {
        skipNextAfterSplit = false;
        continue;
      }
      if (skipNextAfterSplit) {
        skipNextAfterSplit = false;
        continue;
      }
      if (i > 0 && slice[i - 1].startsWith('|split|')) {
        skipNextAfterSplit = true;
      }

      if (cmd === 'move') {
        const isP1 = (parts[2] || '').startsWith('p1');
        const actorSide: 'player' | 'opponent' = isP1 ? 'player' : 'opponent';
        const attackerMon =
          this.resolveSimMonFromToken(parts[2]) || (isP1 ? this.battle.p1.active[0] : this.battle.p2.active[0]);
        const defenderMon =
          this.resolveSimMonFromToken(parts[4]) || (isP1 ? this.battle.p2.active[0] : this.battle.p1.active[0]);
        const dexMove = this.battle.dex.moves.get(parts[3]);
        const rawMoveId = dexMove.id || parts[3].toLowerCase().replace(/[^a-z0-9]/g, '');
        const atkMeta = attackerMon ? this.metaBySim.get(attackerMon) : undefined;
        const mechOv = attackerMon ? this.turnMechanicOverrides.get(attackerMon) : undefined;
        const diyMove = !mechOv ? atkMeta?.diyMovesByProxy?.[rawMoveId] : undefined;
        const moveId = mechOv?.origMoveId || diyMove?.id || rawMoveId;
        const moveCn = mechOv?.displayNameCn || diyMove?.nameCn || store.getMoveCn(rawMoveId);
        const moveType = mechOv?.moveType || diyMove?.type || dexMove.type || 'Normal';
        const moveTypeCn = TYPE_CN[moveType] || moveType;
        const category = mechOv?.category || diyMove?.category || dexMove.category || 'Physical';
        const categoryCn =
          mechOv || diyMove
            ? (category === 'Physical' ? '物理' : category === 'Special' ? '特殊' : '变化')
            : store.movesById[rawMoveId]?.categoryCn || (category === 'Physical' ? '物理' : category === 'Special' ? '特殊' : '变化');
        const moveBasePower = mechOv ? mechOv.basePower : diyMove ? diyMove.basePower : (dexMove.basePower || 0);
        const moveAcc = mechOv?.isZMove || mechOv?.isMaxMove ? true : diyMove ? diyMove.accuracy : dexMove.accuracy;
        const isSpreadMove =
          !mechOv?.isZMove &&
          !mechOv?.isMaxMove &&
          (dexMove.target === 'allAdjacentFoes' || dexMove.target === 'allAdjacent');
        const defMeta = defenderMon ? this.metaBySim.get(defenderMon) : undefined;
        const defEffTypes = defenderMon
          ? (defMeta?.terastallized && defMeta.terastallized !== 'Stellar' ? [defMeta.terastallized] : defenderMon.types)
          : [];
        const eff = defenderMon && moveBasePower > 0 ? getTypeEffectiveness(moveType, defEffTypes) : 1;

        const attackerUid = attackerMon ? this.metaBySim.get(attackerMon)?.source.uid : undefined;
        const defenderUid = defenderMon ? this.metaBySim.get(defenderMon)?.source.uid : undefined;

        activeMove = {
          attackerSide: actorSide,
          attackerMon,
          defenderMon,
          attackerUid,
          defenderUid,
          moveId,
          moveCn,
          moveType,
          moveTypeCn,
          category,
          categoryCn,
          basePower: moveBasePower,
          accuracyText: moveAcc === true ? '必中' : `${moveAcc}%`,
          isSpreadMove,
          isZMove: mechOv?.isZMove,
          isMaxMove: mechOv?.isMaxMove,
          isMaxGuard: mechOv?.isMaxGuard,
          mechanicOverride: mechOv,
          isCrit: false,
          effectiveness: eff,
          immune: false,
          missed: false,
          reported: false,
        };

        const actor = this.resolveSlotName(parts[2]);
        const actorSlotLetter = (parts[2] || '').match(/^p[12]([ab])/)?.[1];
        const actorSlotIdx: 0 | 1 = actorSlotLetter === 'b' ? 1 : 0;
        const nextLine = slice[i + 1] || '';
        const isPrepareNext = nextLine.startsWith('|-prepare|');
        const isFailNext = nextLine.startsWith('|-fail|');
        if (!mechOv?.suppressMoveAnnounce) {
          const verb = mechOv?.isZMove
            ? '释放了全力 Z 招式'
            : mechOv?.isMaxGuard
              ? '展开了'
              : mechOv?.isMaxMove
                ? '发动了极巨招式'
                : '使出了';
          this.pushLog('move', `${actor} ${verb}【${moveCn}】！`);
          if (!isPrepareNext) {
            const origDex = this.battle.dex.moves.get(moveId);
            const selfBoostVals = origDex.boosts ? Object.values(origDex.boosts) : [];
            const statDirection: 'up' | 'down' | undefined =
              category === 'Status' && selfBoostVals.length > 0
                ? selfBoostVals.some(v => (v || 0) > 0)
                  ? 'up'
                  : 'down'
                : undefined;
            this.pushStep({
              kind: 'move_announce',
              actorSide,
              actorSlot: actorSlotIdx,
              targetSide: isP1 ? 'opponent' : 'player',
              actorUid: attackerUid,
              targetUid: defenderUid,
              moveId,
              moveNameCn: moveCn,
              moveType,
              moveCategory: (category === 'Physical' || category === 'Special' || category === 'Status' ? category : 'Physical'),
              movePower: moveBasePower,
              isSpreadMove,
              isZMove: mechOv?.isZMove,
              isMaxMove: mechOv?.isMaxMove,
              statDirection,
              semiInvulnerable: isFailNext ? undefined : 'clear',
              playerHp: this.trackedHp.p1,
              playerMaxHp: this.trackedHp.p1Max,
              opponentHp: this.trackedHp.p2,
              opponentMaxHp: this.trackedHp.p2Max,
              bannerText: `${actor} ${verb}【${moveCn}】！`,
              subText: `${moveTypeCn}属性 · ${categoryCn}${moveBasePower ? ` · 威力 ${moveBasePower}` : ''}${moveAcc === true ? ' · 必中' : ''}`,
            });
          }
        }
      } else if (cmd === '-prepare') {
        const isP1 = (parts[2] || '').startsWith('p1');
        const actorSide: 'player' | 'opponent' = isP1 ? 'player' : 'opponent';
        const actorSlotLetter = (parts[2] || '').match(/^p[12]([ab])/)?.[1];
        const actorSlotIdx: 0 | 1 = actorSlotLetter === 'b' ? 1 : 0;
        const actorMon = this.resolveSimMonFromToken(parts[2]);
        const actorUid = actorMon ? this.metaBySim.get(actorMon)?.source.uid : undefined;
        const actor = this.resolveSlotName(parts[2]);
        const prepMove = this.battle.dex.moves.get(parts[3]);
        const prepId = prepMove.id || (parts[3] || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const prepCn = store.getMoveCn(prepId);

        let semiKind: NonNullable<BattleTurnStep['semiInvulnerable']> = 'charging';
        let prepText = `${actor} 正在为【${prepCn}】积蓄力量！`;
        if (prepId === 'dig') {
          semiKind = 'underground';
          prepText = `${actor} 钻入了地下深处，隐去了身形！`;
        } else if (prepId === 'fly') {
          semiKind = 'sky';
          prepText = `${actor} 高高飞向了天空，消失在云层上方！`;
        } else if (prepId === 'bounce') {
          semiKind = 'sky';
          prepText = `${actor} 猛地弹跳到了高空之中！`;
        } else if (prepId === 'skydrop') {
          semiKind = 'sky';
          prepText = `${actor} 将目标一并带向了高空！`;
        } else if (prepId === 'dive') {
          semiKind = 'water';
          prepText = `${actor} 潜入了水底深处，隐去了踪迹！`;
        } else if (prepId === 'phantomforce' || prepId === 'shadowforce') {
          semiKind = 'shadow';
          prepText = `${actor} 瞬间隐没进了异次元暗影之中！`;
        } else if (prepId === 'solarbeam' || prepId === 'solarblade') {
          semiKind = 'charging';
          prepText = `${actor} 正在吸收耀眼的光芒蓄力！`;
        } else if (prepId === 'meteorbeam') {
          semiKind = 'charging';
          prepText = `${actor} 身上溢出了浩瀚的宇宙能量！`;
        } else if (prepId === 'skullbash') {
          semiKind = 'charging';
          prepText = `${actor} 缩起脑袋压低重心准备猛撞！`;
        } else if (prepId === 'skyattack') {
          semiKind = 'charging';
          prepText = `${actor} 全身包裹在了凌厉的强光之中！`;
        }

        this.pushLog('status', prepText);
        this.pushStep({
          kind: 'status',
          actorSide,
          actorSlot: actorSlotIdx,
          actorUid,
          semiInvulnerable: semiKind,
          playerHp: this.trackedHp.p1,
          playerMaxHp: this.trackedHp.p1Max,
          opponentHp: this.trackedHp.p2,
          opponentMaxHp: this.trackedHp.p2Max,
          bannerText: prepText,
          subText:
            semiKind === 'charging'
              ? `⚡ 跨回合蓄力中：下一回合将自动锁定释放【${prepCn}】`
              : `🫥 已进入离场隐匿状态：常规招式无法命中，下一回合将锁定使出【${prepCn}】`,
        });
      } else if (cmd === '-mustrecharge') {
        const actor = this.resolveSlotName(parts[2]);
        this.pushLog('status', `${actor} 承受着强烈的反作用力，下一回合需要休息恢复！`);
      } else if (cmd === 'cant') {
        const actor = this.resolveSlotName(parts[2]);
        const isP1 = (parts[2] || '').startsWith('p1');
        const reason = (parts[3] || '').toLowerCase();
        let msg = `${actor} 无法行动！`;
        if (reason === 'recharge') msg = `${actor} 因上回合招式的反作用力动弹不得！`;
        else if (reason === 'slp') msg = `${actor} 正在熟睡中，无法行动！`;
        else if (reason === 'frz') msg = `${actor} 身体被冻得僵硬，无法动弹！`;
        else if (reason === 'par') msg = `${actor} 身体麻痹，没能使出招式！`;
        else if (reason === 'flinch') msg = `${actor} 畏缩了，没能使出招式！`;
        else if (reason === 'truant') msg = `${actor} 正在懒洋洋地偷懒……`;
        else if (reason.includes('taunt')) msg = `${actor} 受到挑衅，无法使出变化招式！`;
        else if (reason.includes('disable')) msg = `${actor} 的招式被定身法封锁了！`;
        this.pushLog('status', msg);
        this.pushStep({
          kind: 'status',
          actorSide: isP1 ? 'player' : 'opponent',
          playerHp: this.trackedHp.p1,
          playerMaxHp: this.trackedHp.p1Max,
          opponentHp: this.trackedHp.p2,
          opponentMaxHp: this.trackedHp.p2Max,
          bannerText: msg,
        });
      } else if (cmd === '-fail') {
        const actor = this.resolveSlotName(parts[2]);
        const phazeMove =
          activeMove && (activeMove.moveId === 'roar' || activeMove.moveId === 'whirlwind')
            ? activeMove
            : null;
        if (phazeMove && this.tryResolveWildPhazing(phazeMove)) {
          // Handled as authentic mainline wild Pokémon phazing!
          break;
        }
        const failReason = parts.slice(3).join(' ');
        let failText = `但是 ${actor} 的招式失败了！`;
        if (phazeMove) {
          failText = `但是没有可被替换的后备宝可梦，【${phazeMove.moveCn}】失败了！`;
        } else if (failReason.includes('ability: Suction Cups')) {
          failText = '对手用吸盘牢牢吸附在地面上，无法吹飞！';
        } else if (failReason.includes('ability: Good as Gold')) {
          failText = '对手的【黄金之躯】免疫了变化招式！';
        }
        this.pushLog('status', failText);
        this.pushStep({
          kind: 'status',
          actorSide: activeMove?.attackerSide,
          bannerText: failText,
        });
      } else if (cmd === '-activate') {
        const target = this.resolveSlotName(parts[2]);
        const effStr = parts[3] || '';
        if (/move:\s*(?:Protect|Detect|Spiky Shield|Baneful Bunker|King's Shield|Silk Trap|Burning Bulwark|Max Guard)/i.test(effStr)) {
          const defSim = this.resolveSimMonFromToken(parts[2]);
          const defMetaGuard = defSim ? this.metaBySim.get(defSim) : undefined;
          const isMaxGuard = Boolean(defMetaGuard?.activeMaxGuardThisTurn || /Max Guard/i.test(effStr));
          const isUrshifuBypass = Boolean(
            activeMove?.isMaxMove &&
            activeMove.mechanicOverride?.maxPreview?.isGmax &&
            /夺命一击|流水连击/.test(activeMove.moveCn),
          );

          // Canonical Gen 7/8 rule: Z-Moves & Max Moves pierce regular Protect for 25% damage (Max Guard blocks 100% unless G-Max Urshifu!)
          if (
            activeMove &&
            (activeMove.isZMove || activeMove.isMaxMove) &&
            activeMove.basePower > 0 &&
            defSim &&
            !defSim.fainted &&
            (!isMaxGuard || isUrshifuBypass) &&
            activeMove.effectiveness > 0
          ) {
            const atkSim = activeMove.attackerMon;
            const isSp = activeMove.category === 'Special';
            const atkVal = atkSim
              ? Math.max(1, Math.round((isSp ? atkSim.storedStats.spa : atkSim.storedStats.atk) * stageMultiplier(isSp ? atkSim.boosts.spa : atkSim.boosts.atk)))
              : 100;
            const defVal = Math.max(
              1,
              Math.round((isSp ? defSim.storedStats.spd : defSim.storedStats.def) * stageMultiplier(isSp ? defSim.boosts.spd : defSim.boosts.def)),
            );
            const lv = atkSim?.level || 50;
            const stab = atkSim?.hasType(activeMove.moveType) ? 1.5 : 1.0;
            const fullEst =
              (((2 * lv) / 5 + 2) * activeMove.basePower * (atkVal / defVal)) / 50 * stab * activeMove.effectiveness;
            const pierceMult = isUrshifuBypass ? 1.0 : 0.25;
            const chipDmg = Math.max(1, Math.min(defSim.hp, Math.round(fullEst * pierceMult)));
            const prevHp = defSim.hp;
            defSim.hp = Math.max(0, defSim.hp - chipDmg);
            const targetIsP1 = (parts[2] || '').startsWith('p1');
            if (defMetaGuard) {
              this.trackedHpByUid[defMetaGuard.source.uid] = {
                hp: defSim.hp,
                maxHp: defSim.maxhp,
                fainted: defSim.hp <= 0,
              };
            }
            if (defSim === (targetIsP1 ? this.battle.p1.active[0] : this.battle.p2.active[0])) {
              if (targetIsP1) this.trackedHp.p1 = defSim.hp;
              else this.trackedHp.p2 = defSim.hp;
            }
            if (defSim.hp <= 0) {
              this.markFainted(defSim);
            }
            const pierceMsg = isUrshifuBypass
              ? `💥 【${activeMove.moveCn}】无视防御架势直接击穿防壁，对 ${target} 造成了 ${chipDmg} 点全额伤害！`
              : `💥 ${activeMove.isZMove ? 'Z招式' : '极巨招式'}【${activeMove.moveCn}】无法被守住完全挡下，穿透防线造成了 ${chipDmg} 点伤害（25%穿透）！`;
            this.pushLog('damage', pierceMsg);
            this.pushStep({
              kind: 'move_hit',
              actorSide: activeMove.attackerSide,
              targetSide: targetIsP1 ? 'player' : 'opponent',
              actorUid: activeMove.attackerUid,
              targetUid: defMetaGuard?.source.uid,
              moveId: activeMove.moveId,
              moveNameCn: activeMove.moveCn,
              moveType: activeMove.moveType,
              moveCategory: activeMove.category as any,
              movePower: activeMove.basePower,
              isZMove: activeMove.isZMove,
              isMaxMove: activeMove.isMaxMove,
              damageAmount: chipDmg,
              effectiveness: activeMove.effectiveness,
              playerHp: this.trackedHp.p1,
              playerMaxHp: this.trackedHp.p1Max,
              opponentHp: this.trackedHp.p2,
              opponentMaxHp: this.trackedHp.p2Max,
              bannerText: pierceMsg,
              subText: `HP ${prevHp} → ${defSim.hp}/${defSim.maxhp}`,
            });
            this.applyMechanicMoveAfterEffects(atkSim, defSim, activeMove.mechanicOverride);
          } else {
            const guardName = isMaxGuard ? '【极巨防壁】' : '守住防线';
            const msg = `🛡️ ${target} 展开${guardName}，完全防下了攻击！`;
            this.pushLog('status', msg);
            this.pushStep({ kind: 'status', bannerText: msg });
          }
        } else if (/confusion/i.test(effStr)) {
          this.pushLog('status', `${target} 处于混乱之中！`);
        } else if (/ability:\s*Suction Cups/i.test(effStr)) {
          const msg = `${target} 用【吸盘】牢牢吸住地面，没有被吹飞！`;
          this.pushLog('status', msg);
          this.pushStep({ kind: 'status', bannerText: msg });
        } else if (/ability:\s*Guard Dog/i.test(effStr)) {
          const msg = `${target} 的【看门犬】特性挡下了威吓与强制换人！`;
          this.pushLog('status', msg);
          this.pushStep({ kind: 'status', bannerText: msg });
        } else if (/move:\s*Substitute/i.test(effStr) && (parts[4] || '').includes('[damage]')) {
          this.pushLog('damage', `${target} 的替身代替承受了攻击！`);
        }
      } else if (cmd === '-start' || cmd === '-end') {
        const target = this.resolveSlotName(parts[2]);
        const tag = parts[3] || '';
        if (tag === 'confusion') {
          const msg = cmd === '-start' ? `${target} 陷入了混乱！` : `${target} 解除了混乱！`;
          this.pushLog('status', msg);
          if (cmd === '-start') this.pushStep({ kind: 'status', bannerText: msg });
        } else if (tag === 'Substitute') {
          const msg = cmd === '-start' ? `${target} 制造出了一个替身！` : `${target} 的替身消失了！`;
          this.pushLog('status', msg);
          this.pushStep({ kind: 'status', bannerText: msg });
        } else if (tag === 'move: Ingrain') {
          this.pushLog('status', `${target} 在大地扎下了根！`);
        }
      } else if (cmd === '-sidestart' || cmd === '-sideend') {
        const isP1Side = (parts[2] || '').startsWith('p1');
        const sideLabel = isP1Side ? '我方场地' : '敌方场地';
        const cond = (parts[3] || '').replace(/^move:\s*/i, '');
        const condCn = store.getMoveCn(this.battle.dex.toID(cond)) || cond;
        this.pushLog('field', cmd === '-sidestart' ? `${sideLabel}布下了【${condCn}】！` : `${sideLabel}的【${condCn}】效果消散了！`);
      } else if (cmd === '-fieldstart' || cmd === '-fieldend') {
        const cond = (parts[2] || '').replace(/^move:\s*/i, '');
        const condCn = TERRAIN_CN[this.battle.dex.toID(cond)] || store.getMoveCn(this.battle.dex.toID(cond)) || cond;
        this.pushLog('field', cmd === '-fieldstart' ? `战场展开了【${condCn}】！` : `战场的【${condCn}】恢复了原状！`);
      } else if (cmd === '-crit') {
        if (activeMove) activeMove.isCrit = true;
        this.pushLog('damage', '击中了要害！');
      } else if (cmd === '-supereffective') {
        this.pushLog('damage', '效果绝佳！');
      } else if (cmd === '-resisted') {
        this.pushLog('damage', '效果不是很理想……');
      } else if (cmd === '-immune') {
        if (activeMove) {
          activeMove.immune = true;
          activeMove.effectiveness = 0;
        }
        const target = this.resolveSlotName(parts[2]);
        this.pushLog('damage', `似乎对 ${target} 没有效果……`);
        const targetMonImm = this.resolveSimMonFromToken(parts[2]);
        const targetUidImm = targetMonImm ? this.metaBySim.get(targetMonImm)?.source.uid : activeMove?.defenderUid;
        this.pushStep({
          kind: 'move_hit',
          actorSide: activeMove?.attackerSide,
          targetSide: (parts[2] || '').startsWith('p1') ? 'player' : 'opponent',
          actorUid: activeMove?.attackerUid,
          targetUid: targetUidImm,
          playerHp: this.trackedHp.p1,
          playerMaxHp: this.trackedHp.p1Max,
          opponentHp: this.trackedHp.p2,
          opponentMaxHp: this.trackedHp.p2Max,
          effectiveness: 0,
          bannerText: `完全免疫！对 ${target} 没有效果……`,
        });
      } else if (cmd === '-miss') {
        if (activeMove) activeMove.missed = true;
        const actor = this.resolveSlotName(parts[2]);
        this.pushLog('move', `${actor} 的攻击没有命中！`);
        this.pushStep({
          kind: 'move_hit',
          actorSide: activeMove?.attackerSide,
          targetSide: activeMove?.attackerSide === 'player' ? 'opponent' : 'player',
          actorUid: activeMove?.attackerUid,
          targetUid: activeMove?.defenderUid,
          playerHp: this.trackedHp.p1,
          playerMaxHp: this.trackedHp.p1Max,
          opponentHp: this.trackedHp.p2,
          opponentMaxHp: this.trackedHp.p2Max,
          missed: true,
          bannerText: `${actor} 的【${activeMove?.moveCn || '攻击'}】落空了！`,
        });
      } else if (cmd === '-damage') {
        const targetIsP1 = (parts[2] || '').startsWith('p1');
        const targetSide: 'player' | 'opponent' = targetIsP1 ? 'player' : 'opponent';
        const targetMon = this.resolveSimMonFromToken(parts[2]);
        const targetUid = targetMon ? this.metaBySim.get(targetMon)?.source.uid : undefined;
        const targetName = this.resolveSlotName(parts[2]);
        const hpStr = parts[3] || '';
        const fromTag = parts[4] ? parts[4].replace('[from] ', '') : '';
        const src = fromTag ? `（${fromTag}）` : '';
        this.pushLog('damage', `${targetName} 受到了伤害（HP: ${hpStr}）${src}`);

        const prevEntry = targetUid ? this.trackedHpByUid[targetUid] : undefined;
        const prevHp = prevEntry ? prevEntry.hp : (targetIsP1 ? this.trackedHp.p1 : this.trackedHp.p2);
        const fallbackMax = prevEntry ? prevEntry.maxHp : (targetIsP1 ? this.trackedHp.p1Max : this.trackedHp.p2Max);
        const { hp: nextHp, maxHp } = this.parseHpFromToken(hpStr, fallbackMax);
        const dmg = Math.max(0, prevHp - nextHp);

        if (targetUid) {
          this.trackedHpByUid[targetUid] = { hp: nextHp, maxHp, fainted: nextHp <= 0 };
        }
        const isPrimarySlot = !targetMon || targetMon === (targetIsP1 ? this.battle.p1.active[0] : this.battle.p2.active[0]);
        if (isPrimarySlot) {
          if (targetIsP1) {
            this.trackedHp.p1 = nextHp;
            this.trackedHp.p1Max = maxHp;
          } else {
            this.trackedHp.p2 = nextHp;
            this.trackedHp.p2Max = maxHp;
          }
        }

        // If this is a direct move hit on the opposing side (not recoil/item chip), generate full DamageBreakdownReport!
        const isDirectHit = activeMove && !fromTag && activeMove.attackerSide !== targetSide && activeMove.basePower > 0;
        if (isDirectHit && activeMove) {
          const atkMon = activeMove.attackerMon;
          const defMon = activeMove.defenderMon;
          const isSpecial = activeMove.category === 'Special';
          const atkBase = atkMon ? (isSpecial ? atkMon.storedStats.spa : atkMon.storedStats.atk) : 100;
          const defBase = defMon ? (isSpecial ? defMon.storedStats.spd : defMon.storedStats.def) : 100;
          const atkStage = atkMon ? (isSpecial ? atkMon.boosts.spa : atkMon.boosts.atk) : 0;
          const defStage = defMon ? (isSpecial ? defMon.boosts.spd : defMon.boosts.def) : 0;
          // Crit ignores negative attack stage & positive defense stage
          const effAtkStage = activeMove.isCrit && atkStage < 0 ? 0 : atkStage;
          const effDefStage = activeMove.isCrit && defStage > 0 ? 0 : defStage;
          const atkEff = Math.max(1, Math.round(atkBase * stageMultiplier(effAtkStage)));
          const defEff = Math.max(1, Math.round(defBase * stageMultiplier(effDefStage)));

          const mults: DamageMultiplierItem[] = [];
          const atkMeta = atkMon ? this.metaBySim.get(atkMon) : undefined;
          const ownSide = activeMove.attackerSide === 'player' ? this.battle.p1 : this.battle.p2;
          const ownAuras = this.getSideAuras(ownSide);

          // STAB
          const hasOrigType = atkMon?.species.types.includes(activeMove.moveType as any) || atkMon?.types.includes(activeMove.moveType as any);
          const hasTeraMatch = atkMeta?.terastallized === activeMove.moveType;
          let stabVal = 1;
          if (hasOrigType && hasTeraMatch) {
            stabVal = 2.0;
            mults.push({ label: '太晶双本系 STAB', factor: '×2.0' });
          } else if (hasOrigType || hasTeraMatch) {
            stabVal = atkMon?.ability === 'adaptability' ? 2.0 : 1.5;
            mults.push({ label: atkMon?.ability === 'adaptability' ? '适应力本系 STAB' : '本系一致 STAB', factor: `×${stabVal}` });
          }

          // Type effectiveness (respect Terastallized defensive type)
          const defMeta2 = defMon ? this.metaBySim.get(defMon) : undefined;
          const realDefTypes = defMon
            ? (defMeta2?.terastallized && defMeta2.terastallized !== 'Stellar' ? [defMeta2.terastallized] : defMon.types)
            : [];
          const defTypesCn = realDefTypes.map(t => TYPE_CN[t] || t).join('·');
          mults.push({
            label: '属性克制',
            factor: `×${activeMove.effectiveness}`,
            detail: `${activeMove.moveTypeCn} → ${defTypesCn}`,
          });

          // Crit
          if (activeMove.isCrit) {
            mults.push({ label: '击中要害', factor: '×1.5', detail: '无视攻降与防升' });
          }

          // Field type multiplier
          const fieldTypeMult = this.field.typeMultipliers?.[activeMove.moveType];
          if (fieldTypeMult && fieldTypeMult !== 1) {
            mults.push({ label: `场地·${this.field.nameCn}`, factor: `×${fieldTypeMult}` });
          }
          // Mechanics / Z / Dynamax / Bond / Aura
          if (activeMove.isZMove) {
            mults.push({ label: `Z招式·${activeMove.moveCn}`, factor: `威力${activeMove.basePower}`, detail: '必中 · 穿透守住25%' });
          } else if (activeMove.isMaxMove) {
            mults.push({ label: `极巨招式·${activeMove.moveCn}`, factor: `威力${activeMove.basePower}`, detail: '必中 · 附带全场极巨效果' });
          }
          if (atkMeta?.activeBond === 'now') {
            mults.push({ label: '羁绊·趁现在', factor: '×1.5', detail: '必先手要害增幅' });
          }
          for (const aura of ownAuras) {
            for (const h of aura.hooks) {
              if (h.type === 'damage_multiplier_all' && h.value) {
                mults.push({ label: `气场·${aura.title}`, factor: `×${h.value}` });
              } else if (h.type === 'low_hp_power_boost' && atkMon && atkMon.hp <= atkMon.maxhp * 0.5) {
                mults.push({ label: `气场·${aura.title}`, factor: `×${h.value || 1.25}`, detail: 'HP≤50% 逆境爆发' });
              } else if (h.type === 'contact_power_boost') {
                const mvData = Dex.moves.get(activeMove.moveId || '');
                if (mvData && mvData.category !== 'Status' && (mvData.flags?.contact || mvData.category === 'Physical')) {
                  mults.push({ label: `气场·${aura.title}`, factor: `×${h.value || 1.2}`, detail: '接触/近身招式增幅' });
                }
              } else if (h.type === 'stab_power_boost' && atkMon && atkMon.hasType(activeMove.moveType)) {
                mults.push({ label: `气场·${aura.title}`, factor: `×${h.value || 1.2}`, detail: '本系招式共鸣' });
              }
            }
          }
          if (atkMon?.item === 'lifeorb') {
            mults.push({ label: '生命宝珠', factor: '×1.3' });
          }
          if (activeMove.attackerSide === 'player' && this.turnTempFlags.p1Physics && !this.turnTempFlags.p1Physics.isMoveClash) {
            const pv = this.turnTempFlags.p1Physics;
            if (Math.abs(pv.damageMultiplier - 1) > 0.01) {
              mults.push({
                label: `物理交互·${pv.title}`,
                factor: `×${pv.damageMultiplier.toFixed(2)}`,
                detail: `D100=${pv.roll}/${pv.threshold}% (${pv.succeeded ? '成功' : '失误'})`,
              });
            }
            if (pv.critBonus) {
              mults.push({ label: '物理交互·弱点破防', factor: '×1.35', detail: '精准命中要害部位' });
            }
          }
          if (activeMove.attackerSide === 'opponent' && this.turnTempFlags.p2Physics) {
            const ep = this.turnTempFlags.p2Physics;
            mults.push({ label: ep.label, factor: `×${ep.dmgMult.toFixed(2)}`, detail: ep.desc });
          }

          const lv = atkMon?.level || 50;
          const baseCore = Math.floor((((2 * lv) / 5 + 2) * activeMove.basePower * (atkEff / defEff)) / 50) + 2;

          const report: DamageBreakdownReport = {
            id: this.nextReportId++,
            turn: Math.max(1, this.battle.turn),
            attackerSide: activeMove.attackerSide,
            attackerName: atkMon ? this.displayName(atkMon) : '攻方',
            defenderName: defMon ? this.displayName(defMon) : targetName,
            moveNameCn: activeMove.moveCn,
            moveType: activeMove.moveType,
            moveTypeCn: activeMove.moveTypeCn,
            categoryCn: activeMove.categoryCn,
            basePower: activeMove.basePower,
            accuracyText: activeMove.accuracyText,
            hit: true,
            isCrit: activeMove.isCrit,
            effectiveness: activeMove.effectiveness,
            attackerLevel: lv,
            atkStatLabel: isSpecial ? '特攻' : '物攻',
            atkBaseStat: atkBase,
            atkStage: effAtkStage,
            atkEffectiveStat: atkEff,
            defStatLabel: isSpecial ? '特防' : '物防',
            defBaseStat: defBase,
            defStage: effDefStage,
            defEffectiveStat: defEff,
            multipliers: mults,
            rawFormulaEstimate: baseCore,
            finalDamage: dmg,
            hpBefore: prevHp,
            hpAfter: nextHp,
            maxHp,
            notes: [],
          };
          this.damageReports.push(report);
          activeMove.reported = true;

          const effNote = activeMove.effectiveness >= 4 ? '四倍绝佳！' : activeMove.effectiveness >= 2 ? '效果绝佳！' : activeMove.effectiveness < 1 ? '效果不佳…' : '';
          this.pushStep({
            kind: 'move_hit',
            actorSide: activeMove.attackerSide,
            targetSide,
            actorUid: activeMove.attackerUid,
            targetUid,
            moveId: activeMove.moveId,
            moveNameCn: activeMove.moveCn,
            moveType: activeMove.moveType,
            moveCategory: activeMove.category as any,
            movePower: activeMove.basePower,
            isSpreadMove: activeMove.isSpreadMove,
            isZMove: activeMove.isZMove,
            isMaxMove: activeMove.isMaxMove,
            playerHp: this.trackedHp.p1,
            playerMaxHp: this.trackedHp.p1Max,
            opponentHp: this.trackedHp.p2,
            opponentMaxHp: this.trackedHp.p2Max,
            damageAmount: dmg,
            effectiveness: activeMove.effectiveness,
            isCrit: activeMove.isCrit,
            bannerText: `${targetName} 受到 ${dmg} 点伤害！${activeMove.isCrit ? '（要害！）' : ''}${effNote}`,
            subText: `${report.atkStatLabel}${atkEff} vs ${report.defStatLabel}${defEff} · HP ${prevHp} → ${nextHp}/${maxHp}`,
            breakdown: report,
          });
          this.applyMechanicMoveAfterEffects(atkMon, defMon, activeMove.mechanicOverride);
        } else {
          this.pushStep({
            kind: 'status',
            targetSide,
            targetUid,
            playerHp: this.trackedHp.p1,
            playerMaxHp: this.trackedHp.p1Max,
            opponentHp: this.trackedHp.p2,
            opponentMaxHp: this.trackedHp.p2Max,
            damageAmount: dmg,
            bannerText: `${targetName} 损失了 ${dmg} 点 HP${src}`,
            subText: `当前 HP：${nextHp}/${maxHp}`,
          });
        }
      } else if (cmd === '-heal') {
        const targetIsP1 = (parts[2] || '').startsWith('p1');
        const targetMonHeal = this.resolveSimMonFromToken(parts[2]);
        const targetUidHeal = targetMonHeal ? this.metaBySim.get(targetMonHeal)?.source.uid : undefined;
        const target = this.resolveSlotName(parts[2]);
        const prevMaxHeal = (targetUidHeal && this.trackedHpByUid[targetUidHeal]?.maxHp) || (targetIsP1 ? this.trackedHp.p1Max : this.trackedHp.p2Max);
        const { hp: nextHp, maxHp } = this.parseHpFromToken(parts[3] || '', prevMaxHeal);
        if (targetUidHeal) {
          this.trackedHpByUid[targetUidHeal] = { hp: nextHp, maxHp, fainted: false };
        }
        const isPrimaryHeal = !targetMonHeal || targetMonHeal === (targetIsP1 ? this.battle.p1.active[0] : this.battle.p2.active[0]);
        if (isPrimaryHeal) {
          if (targetIsP1) this.trackedHp.p1 = nextHp;
          else this.trackedHp.p2 = nextHp;
        }
        this.pushLog('status', `${target} 回复了体力（HP: ${parts[3]}）`);
      } else if (cmd === '-status') {
        const target = this.resolveSlotName(parts[2]);
        const stCn = STATUS_CN[parts[3]] || parts[3];
        this.pushLog('status', `${target} 陷入了【${stCn}】状态！`);
        this.pushStep({ kind: 'status', bannerText: `${target} 陷入了【${stCn}】状态！` });
      } else if (cmd === '-curestatus') {
        const target = this.resolveSlotName(parts[2]);
        this.pushLog('status', `${target} 的【${STATUS_CN[parts[3]] || parts[3]}】状态解除了！`);
      } else if (cmd === '-boost') {
        const target = this.resolveSlotName(parts[2]);
        const bSim = this.resolveSimMonFromToken(parts[2]);
        const bUid = bSim ? this.metaBySim.get(bSim)?.source.uid : undefined;
        const isP1Boost = (parts[2] || '').startsWith('p1');
        const stLabel = EV_STAT_LABEL_CN[parts[3] as StatKey] || parts[3].toUpperCase();
        const msg = `${target} 的 ${stLabel} 提升了 +${parts[4]} 阶！`;
        this.pushLog('status', msg);
        if (!activeMove) {
          this.pushStep({
            kind: 'status',
            actorSide: isP1Boost ? 'player' : 'opponent',
            actorUid: bUid,
            statDirection: 'up',
            bannerText: msg,
          });
        }
      } else if (cmd === '-unboost') {
        const target = this.resolveSlotName(parts[2]);
        const bSim = this.resolveSimMonFromToken(parts[2]);
        const bUid = bSim ? this.metaBySim.get(bSim)?.source.uid : undefined;
        const isP1Boost = (parts[2] || '').startsWith('p1');
        const stLabel = EV_STAT_LABEL_CN[parts[3] as StatKey] || parts[3].toUpperCase();
        const msg = `${target} 的 ${stLabel} 下降了 -${parts[4]} 阶！`;
        this.pushLog('status', msg);
        if (!activeMove) {
          this.pushStep({
            kind: 'status',
            actorSide: isP1Boost ? 'player' : 'opponent',
            actorUid: bUid,
            statDirection: 'down',
            bannerText: msg,
          });
        }
      } else if (cmd === '-ability') {
        const target = this.resolveSlotName(parts[2]);
        this.pushLog('status', `${target} 发动了特性【${store.getAbilityCn(parts[3])}】！`);
      } else if (cmd === '-weather') {
        const w = WEATHER_CN[parts[2]] || parts[2];
        if (w !== 'none') this.pushLog('field', `天气变为【${w}】！`);
      } else if (cmd === 'switch' || cmd === 'drag') {
        const isDrag = cmd === 'drag';
        const monName = this.resolveSlotName(parts[2]);
        const isP1 = (parts[2] || '').startsWith('p1');
        const slotLetter = (parts[2] || '').match(/^p[12]([ab])/)?.[1];
        const actorSlot: 0 | 1 = slotLetter === 'b' ? 1 : 0;
        const switchedSim = this.resolveSimMonFromToken(parts[2]);
        const fallbackMax = switchedSim?.maxhp || (isP1 ? this.trackedHp.p1Max : this.trackedHp.p2Max) || 100;
        const parsedHp = parts[4]
          ? this.parseHpFromToken(parts[4], fallbackMax)
          : { hp: switchedSim?.hp ?? fallbackMax, maxHp: fallbackMax };
        const swMeta = switchedSim ? this.metaBySim.get(switchedSim) : undefined;
        if (isP1 && swMeta) {
          swMeta.participated = true;
        }
        const switchedUid = swMeta?.source.uid;
        if (switchedUid) {
          this.trackedHpByUid[switchedUid] = { hp: parsedHp.hp, maxHp: parsedHp.maxHp, fainted: parsedHp.hp <= 0 };
        }
        const isPrimarySw = !switchedSim || actorSlot === 0;
        if (isPrimarySw) {
          if (isP1) {
            this.trackedHp.p1 = parsedHp.hp;
            this.trackedHp.p1Max = parsedHp.maxHp;
          } else {
            this.trackedHp.p2 = parsedHp.hp;
            this.trackedHp.p2Max = parsedHp.maxHp;
          }
        }
        let switchedMon: ActiveMonView | undefined;
        if (switchedSim) {
          const ownSide = isP1 ? this.battle.p1 : this.battle.p2;
          const oppSide = isP1 ? this.battle.p2 : this.battle.p1;
          const view = this.toActiveMonView(switchedSim, ownSide.pokemon.indexOf(switchedSim), oppSide.active[0]);
          switchedMon = { ...view, hp: parsedHp.hp, maxHp: parsedHp.maxHp };
        }
        const isWildFoe = !isP1 && (this.config.kind === 'wild' || this.config.kind === 'boss_legendary');
        const swBallId = normalizePokeballId(swMeta?.source.ballId || 'pokeball');
        if (isDrag) {
          this.pushLog('status', `💨 冲击席卷战场！${monName} 被强行拖出了场！`);
        } else {
          this.pushLog('system', `${monName} 上场了！`);
        }
        this.pushStep({
          kind: 'switch',
          actorSide: isP1 ? 'player' : 'opponent',
          actorSlot,
          actorUid: switchedUid,
          isWildEntry: isWildFoe,
          isForcedDrag: isDrag || undefined,
          ballId: isWildFoe ? undefined : swBallId,
          semiInvulnerable: 'clear',
          playerHp: this.trackedHp.p1,
          playerMaxHp: this.trackedHp.p1Max,
          opponentHp: this.trackedHp.p2,
          opponentMaxHp: this.trackedHp.p2Max,
          switchedMon,
          bannerText: isDrag
            ? `💨 强制换人！${monName} 被强行拖出了战场！`
            : isP1
              ? (swMeta?.owner === 'ally'
                  ? `🤝 ${swMeta.ownerName} 派出了 ${monName}！`
                  : `去吧！${monName}！`)
              : isWildFoe
                ? `野生的 ${monName.replace(/^对手的\s*/, '')} 冲了出来！`
                : `${this.config.opponentName} 派出了 ${monName.replace(/^对手的\s*/, '')}！`,
        });
      } else if (cmd === 'faint') {
        const target = this.resolveSlotName(parts[2]);
        const isP1 = (parts[2] || '').startsWith('p1');
        const faintSim = this.resolveSimMonFromToken(parts[2]);
        const faintUid = faintSim ? this.metaBySim.get(faintSim)?.source.uid : undefined;
        if (faintUid) {
          const prevMax = this.trackedHpByUid[faintUid]?.maxHp || faintSim?.maxhp || 1;
          this.trackedHpByUid[faintUid] = { hp: 0, maxHp: prevMax, fainted: true };
        }
        const isPrimaryFaint = !faintSim || faintSim === (isP1 ? this.battle.p1.active[0] : this.battle.p2.active[0]);
        if (isPrimaryFaint) {
          if (isP1) this.trackedHp.p1 = 0;
          else this.trackedHp.p2 = 0;
        }
        this.pushLog('status', `${target} 失去了战斗能力！`);
        this.pushStep({
          kind: 'faint',
          targetSide: isP1 ? 'player' : 'opponent',
          targetUid: faintUid,
          playerHp: this.trackedHp.p1,
          playerMaxHp: this.trackedHp.p1Max,
          opponentHp: this.trackedHp.p2,
          opponentMaxHp: this.trackedHp.p2Max,
          bannerText: `${target} 失去了战斗能力！`,
        });
      }
    }
    // Check damaging phazing moves (Dragon Tail / Circle Throw) in single-wild battles without reserve foes
    if (
      !this.ended &&
      this.config.kind === 'wild' &&
      activeMove &&
      (activeMove.moveId === 'dragontail' || activeMove.moveId === 'circlethrow') &&
      activeMove.reported &&
      !slice.some(l => l.startsWith('|drag|'))
    ) {
      this.tryResolveWildPhazing(activeMove);
    }
    return slice;
  }

  /**
   * Mainline Pokémon Wild Battle Phazing Rule:
   * In wild encounters (`kind === 'wild'`), Roar / Whirlwind / Dragon Tail / Circle Throw blow away a wild Pokémon
   * when there are no reserve bench Pokémon to drag in, ending a 1v1 wild battle immediately (or removing that wild target in 2v2)!
   */
  private tryResolveWildPhazing(moveCtx: {
    attackerSide: 'player' | 'opponent';
    attackerMon?: SimPokemon;
    defenderMon?: SimPokemon;
    moveId: string;
    moveCn: string;
  }): boolean {
    if (this.config.kind !== 'wild' || this.ended) return false;
    const atk = moveCtx.attackerMon;
    const def = moveCtx.defenderMon;
    if (!atk || !def || atk.fainted || def.fainted || def.hp <= 0) return false;

    const defMeta = this.metaBySim.get(def);
    const defVols = ((def as any).volatiles || {}) as Record<string, any>;
    // Respect Boss/Totem/Dynamax/Ingrain/Suction Cups/Guard Dog/Soundproof/Good as Gold immunities
    if (defMeta?.isDynamax || (defMeta?.source.bossKind && defMeta.source.bossKind !== 'none')) {
      return false;
    }
    if (defVols['ingrain']) return false;
    const defAb = (def.ability || '').toLowerCase();
    if (defAb === 'suctioncups' || defAb === 'guarddog') return false;
    if ((moveCtx.moveId === 'roar' || moveCtx.moveId === 'whirlwind') && defAb === 'goodasgold') return false;
    if (moveCtx.moveId === 'roar' && defAb === 'soundproof') return false;
    if (this.getMonLockAndSemiState(def).semiInvulnerable) return false;

    const defSide = moveCtx.attackerSide === 'player' ? this.battle.p2 : this.battle.p1;
    const hasBenchReserve = defSide.pokemon.some(p => p && !p.isActive && !p.fainted && p.hp > 0);
    if (hasBenchReserve) return false;

    if (moveCtx.attackerSide === 'player') {
      const foeName = this.displayName(def);
      const otherAliveFoes = this.battle.p2.pokemon.filter(p => p && p !== def && !p.fainted && p.hp > 0);
      if (otherAliveFoes.length === 0) {
        const msg = `💨 野生的 ${foeName} 被【${moveCtx.moveCn}】吹飞，惊慌逃向了野外深处！战斗结束！`;
        this.pushLog('result', msg);
        this.pushStep({
          kind: 'result',
          actorSide: 'player',
          targetSide: 'opponent',
          bannerText: msg,
        });
        this.ended = true;
        this.winner = 'escaped';
        this.finalizeBattle('escaped');
        return true;
      }
      // 2v2 wild battle where 1 wild foe is blown away while the 2nd wild foe remains on the field!
      def.hp = 0;
      def.fainted = true;
      if (defMeta) {
        defMeta.expSettled = true; // Blown away, not KO'd — no KO EXP
        this.trackedHpByUid[defMeta.source.uid] = { hp: 0, maxHp: def.maxhp, fainted: true };
      }
      (this.battle.p2 as any).pokemonLeft = otherAliveFoes.length;
      const msg = `💨 野生的 ${foeName} 被【${moveCtx.moveCn}】吹飞逃离了战场！`;
      this.pushLog('status', msg);
      this.pushStep({
        kind: 'faint',
        targetSide: 'opponent',
        targetUid: defMeta?.source.uid,
        bannerText: msg,
      });
      return true;
    } else {
      // Wild Pokémon used Roar/Whirlwind on player with only 1 surviving mon
      if (atk.level < def.level) {
        const msg = `${this.displayName(def)} 等级更高、稳稳扎住脚步，没有被野生宝可梦的【${moveCtx.moveCn}】吓退！`;
        this.pushLog('status', msg);
        this.pushStep({ kind: 'status', actorSide: 'player', bannerText: msg });
        return true;
      }
      const msg = `💨 ${this.displayName(def)} 被野生宝可梦的【${moveCtx.moveCn}】吹退，被迫脱离了战斗！`;
      this.pushLog('result', msg);
      this.pushStep({ kind: 'result', actorSide: 'opponent', targetSide: 'player', bannerText: msg });
      this.ended = true;
      this.winner = 'escaped';
      this.finalizeBattle('escaped');
      return true;
    }
  }

  private resolveSimMonFromToken(token?: string): SimPokemon | null {
    if (!token) return null;
    const isP1 = token.startsWith('p1');
    const isP2 = token.startsWith('p2');
    const side = isP1 ? this.battle.p1 : isP2 ? this.battle.p2 : null;
    if (!side) return null;
    const slotMatch = token.match(/^p[12]([ab])/);
    const slotIdx = slotMatch ? (slotMatch[1] === 'b' ? 1 : 0) : -1;
    const rawName = token.includes(': ') ? token.split(': ')[1] : '';
    if (rawName) {
      const slotAct = slotIdx >= 0 ? side.active[slotIdx] : undefined;
      if (slotAct && (slotAct.name === rawName || slotAct.species.name === rawName)) return slotAct;
      const exact = side.pokemon.find(p => p.name === rawName || p.species.name === rawName);
      if (exact) return exact;
    }
    if (slotIdx >= 0 && side.active[slotIdx]) return side.active[slotIdx]!;
    return side.active[0] || null;
  }

  private resolveSlotName(token?: string): string {
    if (!token) return '宝可梦';
    const isP1 = token.startsWith('p1');
    const isP2 = token.startsWith('p2');
    const rawName = token.includes(': ') ? token.split(': ')[1] : token;
    const side = isP1 ? this.battle.p1 : isP2 ? this.battle.p2 : null;
    if (side) {
      const found = side.pokemon.find(p => p.name === rawName || p.species.name === rawName);
      if (found) return `${isP2 ? '对手的 ' : ''}${this.displayName(found)}`;
    }
    const sp = store.findSpecies(rawName);
    return `${isP2 ? '对手的 ' : ''}${sp?.nameCn || rawName}`;
  }

  private postTurnProcessing() {
    // Hard invariant guard: never allow any Pokémon with <= 0 HP to remain unfainted or negative
    for (const side of [this.battle.p1, this.battle.p2]) {
      for (const mon of side.pokemon) {
        if (mon && mon.hp <= 0) {
          mon.hp = 0;
          if (!mon.fainted) this.markFainted(mon);
        }
      }
    }
    // Settle EXP for any newly fainted opponent Pokémon
    for (const foe of this.battle.p2.pokemon) {
      if (foe.fainted) this.settleExpForDefeated(foe);
    }
    this.checkBattleEnd();
    if (this.ended) return;

    // Auto-resolve Tag Battle partner force-switches whenever no manual player switch choice is required
    if (this.effectiveFormat === 'doubles') {
      this.tryAutoResolveTagForceSwitch();
      this.checkBattleEnd();
      if (this.ended) return;
    }

    // Dynamax turn countdown runs on EVERY completed turn (moves, items, ball breakouts, singles & doubles slot 0/1)
    const p1 = this.battle.p1;
    const p2 = this.battle.p2;
    for (const side of [p1, p2]) {
      for (let slotIdx = 0; slotIdx < side.active.length; slotIdx++) {
        const act = side.active[slotIdx];
        if (!act || act.fainted) continue;
        const meta = this.metaBySim.get(act);
        if (meta?.isDynamax) {
          meta.dynamaxTurnsLeft--;
          if (meta.dynamaxTurnsLeft <= 0) {
            meta.isDynamax = false;
            this.recomputeModdedStats(act, meta, this.getSideAuras(side), false);
            const isP1 = side.id === 'p1';
            this.pushLog('mechanic', `${this.displayName(act)} 的极巨化时间结束，恢复了原本的体型！`);
            this.pushStep({
              kind: 'mechanic',
              actorSide: isP1 ? 'player' : 'opponent',
              targetSlot: (slotIdx === 1 ? 1 : 0) as 0 | 1,
              mechanicType: 'dynamax_end',
              playerHp: isP1 && slotIdx === 0 ? act.hp : undefined,
              playerMaxHp: isP1 && slotIdx === 0 ? act.maxhp : undefined,
              opponentHp: !isP1 && slotIdx === 0 ? act.hp : undefined,
              opponentMaxHp: !isP1 && slotIdx === 0 ? act.maxhp : undefined,
              switchedMon: this.toActiveMonView(act, side.pokemon.indexOf(act), (isP1 ? p2 : p1).active[0]),
              bannerText: `${this.displayName(act)} 的极巨化时间结束，恢复了原本的体型！`,
            });
          }
        }
      }
    }
  }

  private settleExpForDefeated(foe: SimPokemon) {
    const foeMeta = this.metaBySim.get(foe);
    if (!foeMeta || foeMeta.expSettled) return;
    foeMeta.expSettled = true;

    // Step F-1 EXP formula: foeLv * 18 * (trainer 1.5 / wild 1.0)
    const mult = this.config.kind === 'wild' ? 1.0 : 1.5;
    const basePool = Math.round(foe.level * 18 * mult);

    // Mainline Gen 8/9 EV yield based on defeated foe's baseStats (supports Power items +8 & Macho Brace ×2)
    const foeSpecies = store.findSpecies(foeMeta.source.speciesId);
    const foeBaseYield = computeSpeciesEvYield(foeSpecies?.baseStats || (foe.species?.baseStats as Partial<StatsBlock> | undefined));

    for (const ally of this.battle.p1.pokemon) {
      const meta = this.metaBySim.get(ally);
      if (!meta || meta.owner === 'ally' || ally.fainted || ally.hp <= 0) continue;
      const src = meta.source;
      const heldItemKey = normalizeBagItemKey(ally.item || src.itemId || '');
      const hasLuckyEgg = heldItemKey === 'luckyegg';
      const rawGain = meta.participated ? basePool : Math.round(basePool * 0.5);
      const gain = hasLuckyEgg ? Math.round(rawGain * 1.5) : rawGain;
      const oldLv = src.level;
      src.exp = (src.exp || 0) + gain;

      // Mainline EV Rule: ONLY Pokémon that actually participated (`meta.participated`) OR hold Exp. Share (`expshare`)
      // earn EVs from the defeated foe (preventing bench stat pollution)!
      const earnsEvs = Boolean(meta.participated || heldItemKey === 'expshare');
      let evRes: { next: StatsBlock; gained: Partial<StatsBlock>; total: number } = {
        next: src.evs || { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
        gained: {},
        total: ALL_STAT_KEYS.reduce((s, k) => s + (src.evs?.[k] || 0), 0),
      };
      let evBonusTag = '';
      if (earnsEvs) {
        const evDelta: Partial<StatsBlock> = { ...foeBaseYield };
        const powerStat = POWER_ITEM_EV_STAT[heldItemKey];
        if (powerStat) {
          evDelta[powerStat] = (evDelta[powerStat] || 0) + 8;
          evBonusTag = `（${BAG_ITEM_CATALOG[heldItemKey]?.nameCn || '力量道具'}+8）`;
        } else if (heldItemKey === 'machobrace') {
          for (const k of ALL_STAT_KEYS) {
            if (evDelta[k]) evDelta[k] = (evDelta[k] || 0) * 2;
          }
          evBonusTag = '（强制锻炼器×2）';
        } else if (!meta.participated && heldItemKey === 'expshare') {
          evBonusTag = '（学习装置同步）';
        }
        evRes = applyEvDeltaWithCap(src.evs, evDelta);
        src.evs = evRes.next;
      }
      const evGainText = earnsEvs ? formatEvGainsCn(evRes.gained) : '';

      let threshold = Math.round(16 * src.level + 0.6 * src.level * src.level);
      let levelsGained = 0;
      while (src.exp >= threshold && src.level < 100) {
        src.exp -= threshold;
        src.level++;
        levelsGained++;
        (ally as any).level = src.level;
        threshold = Math.round(16 * src.level + 0.6 * src.level * src.level);
      }
      if (src.level > oldLv || evGainText) {
        this.recomputeModdedStats(ally, meta, this.getSideAuras(this.battle.p1), false);
      }
      if (src.level > oldLv) {
        const hapMult =
          normalizePokeballId(src.ballId || 'pokeball') === 'luxuryball' ||
          heldItemKey === 'soothebell'
            ? 2
            : 1;
        src.happiness = Math.min(255, (src.happiness ?? 70) + 4 * levelsGained * hapMult);
      }
      src.nextLevelExp = threshold;

      let evolvedTo: string | undefined;
      let newlyLearned: string[] = [];
      const evSuffix = evGainText ? ` ｜ 努力值 ${evGainText}${evBonusTag}（总计 ${evRes.total}/510）` : '';
      if (src.level > oldLv) {
        const evoCands = getEvolutionCandidates(src, this.bagItems).filter(
          c => !c.heldEverstone && c.ready && (c.methodKind === 'level' || c.methodKind === 'friendship' || c.methodKind === 'move'),
        );
        if (evoCands.length > 0) {
          evolvedTo = evoCands.map(c => c.targetNameCn).join(' / ');
        }
        // Automatically record all newly unlocked level-up moves into permanent learnedMoves pool (no forced forgetting!)
        const unlocked = getNewlyUnlockedLevelUpMoves(src.speciesId, oldLv, src.level);
        if (unlocked.length > 0) {
          const pool = new Set(ensureLearnedMoves(src));
          for (const mvId of unlocked) {
            if (!pool.has(mvId)) newlyLearned.push(mvId);
            pool.add(mvId);
          }
          src.learnedMoves = Array.from(pool);
        }
        const learnText =
          newlyLearned.length > 0
            ? `（领悟新招式：${newlyLearned.map(m => store.getMoveCn(m)).join('、')}，已收入招式库，战后可自由换装！）`
            : '';
        this.pushLog('exp', `${this.displayName(ally)} 获得 ${gain} EXP${hasLuckyEgg ? '（幸运蛋×1.5）' : ''}，升至 Lv.${src.level}！${evolvedTo ? `（✨ 已满足进化条件：战后可在队伍面板进化为 ${evolvedTo}！）` : ''}${learnText}${evSuffix}`);
      } else {
        this.pushLog('exp', `${this.displayName(ally)} 获得 ${gain} EXP${hasLuckyEgg ? '（幸运蛋×1.5）' : ''}（${src.exp}/${threshold}）${evSuffix}`);
      }

      const existing = this.pendingExpGains.find(g => g.uid === src.uid);
      if (existing) {
        existing.expAdded += gain;
        existing.newLevel = src.level;
        if (evolvedTo) existing.evolvedTo = evolvedTo;
        if (newlyLearned.length > 0) {
          existing.learnedMoves = Array.from(new Set([...(existing.learnedMoves || []), ...newlyLearned]));
        }
        if (evGainText) {
          const merged: Partial<StatsBlock> = { ...(existing.evGains || {}) };
          for (const k of ALL_STAT_KEYS) {
            const add = evRes.gained[k];
            if (add) merged[k] = (merged[k] || 0) + add;
          }
          existing.evGains = merged;
        }
      } else {
        this.pendingExpGains.push({
          uid: src.uid,
          nameCn: this.displayName(ally),
          expAdded: gain,
          oldLevel: oldLv,
          newLevel: src.level,
          evolvedTo,
          learnedMoves: newlyLearned.length > 0 ? newlyLearned : undefined,
          evGains: evGainText ? { ...evRes.gained } : undefined,
        });
      }
    }
  }

  private checkBattleEnd() {
    if (this.ended) return;
    const p1Alive = this.battle.p1.pokemon.some(p => !p.fainted && p.hp > 0);
    const p2Alive = this.battle.p2.pokemon.some(p => !p.fainted && p.hp > 0);

    if (!p2Alive && p1Alive) {
      this.ended = true;
      this.winner = 'player';
      this.finalizeBattle('player');
    } else if (!p1Alive && p2Alive) {
      this.ended = true;
      this.winner = 'opponent';
      this.finalizeBattle('opponent');
    } else if (!p1Alive && !p2Alive) {
      this.ended = true;
      this.winner = 'draw';
      this.finalizeBattle('draw');
    } else if (this.battle.ended) {
      this.ended = true;
      const w = this.battle.winner === this.battle.p1.name ? 'player' : this.battle.winner === this.battle.p2.name ? 'opponent' : 'draw';
      this.winner = w;
      this.finalizeBattle(w);
    }
  }

  private buildTurnChronicleFromLogs(): string[] {
    const grouped = new Map<number, string[]>();
    const importantTurns = new Set<number>();

    const shouldSkip = (entry: BattleLogEntry): boolean => {
      const t = entry.text.trim();
      if (!t) return true;
      if (/^【战斗结束】/.test(t)) return true;
      if (/^(?:本场机制次数已耗尽|背包中尚未拥有|亲密度不足|羁绊 Mega 需要|正式对战中无法逃跑|无法对训练家的宝可梦|背包里没有足够的|道具数量不足|无法对濒死宝可梦)/.test(t)) {
        return true;
      }
      if (entry.kind === 'field' && entry.turn <= 0) return true;
      if (entry.kind === 'system' && entry.turn <= 0) return true;
      return false;
    };

    for (const entry of this.logs) {
      if (shouldSkip(entry)) continue;
      if (entry.kind === 'system' && !/去吧，|使用了【|回来吧|物理交互|招式对抗|收回|替补|换上|派出/.test(entry.text)) {
        continue;
      }
      const turnNo = Math.max(0, entry.turn || 0);
      const compact = entry.text.replace(/\s+/g, ' ').trim().slice(0, 95);
      if (!grouped.has(turnNo)) grouped.set(turnNo, []);
      grouped.get(turnNo)!.push(compact);
      if (
        entry.kind === 'mechanic' ||
        entry.kind === 'bond' ||
        entry.kind === 'catch' ||
        /濒死|倒下|失去战斗能力|要害|效果绝佳|超级进化|极巨化|太晶化|Z招式|成功收服/.test(compact)
      ) {
        importantTurns.add(turnNo);
      }
    }

    const sortedTurns = Array.from(grouped.keys()).sort((a, b) => a - b);
    const keepTurns = new Set<number>();
    if (sortedTurns.length <= 20) {
      for (const t of sortedTurns) keepTurns.add(t);
    } else {
      for (const t of sortedTurns.slice(0, 4)) keepTurns.add(t);
      for (const t of sortedTurns.slice(-14)) keepTurns.add(t);
      for (const t of importantTurns) keepTurns.add(t);
    }

    const lines: string[] = [];
    let skipped = false;
    let totalChars = 0;
    for (const t of sortedTurns) {
      if (!keepTurns.has(t)) {
        if (!skipped) {
          lines.push('…（中间常规交锋已略过）…');
          skipped = true;
        }
        continue;
      }
      skipped = false;
      const body = grouped.get(t)!.slice(0, 10).join('｜');
      const line = t === 0 ? `开场：${body}` : `第${t}回合：${body}`;
      if (totalChars + line.length > 2600 && lines.length >= 6) {
        lines.push('…（后续常规日志过长已截断，请以最终状态为准）…');
        break;
      }
      lines.push(line);
      totalChars += line.length;
    }
    return lines;
  }

  private finalizeBattle(winner: BattleSummary['winner']) {
    // Revert any still-active Dynamax HP x2 before snapshotting post-battle HP back to the save!
    for (const side of [this.battle.p1, this.battle.p2]) {
      const auras = this.getSideAuras(side);
      for (const mon of side.pokemon) {
        const m = this.metaBySim.get(mon);
        if (m && m.isDynamax) {
          m.isDynamax = false;
          m.dynamaxTurnsLeft = 0;
          this.recomputeModdedStats(mon, m, auras, false);
        }
      }
    }
    this.syncTrackedHpFromBattle();

    const maxFoeLv = Math.max(...this.battle.p2.pokemon.map(p => p.level), 1);
    const prizeMult = this.config.kind === 'gym' ? 400 : this.config.kind === 'e4' || this.config.kind === 'champion' ? 500 : this.config.kind === 'wild' ? 0 : 100;
    const prizeMoney = winner === 'player' ? maxFoeLv * prizeMult : 0;

    const statusCnMap: Record<string, string> = {
      brn: '灼伤',
      par: '麻痹',
      psn: '中毒',
      tox: '剧毒',
      slp: '睡眠',
      frz: '冰冻',
    };

    const playerSurvivors = this.battle.p1.pokemon
      .filter(p => this.metaBySim.get(p)?.owner !== 'ally')
      .map(p => ({
        nameCn: this.displayName(p),
        hp: Math.max(0, p.hp),
        maxHp: p.maxhp,
        level: p.level,
        fainted: p.fainted || p.hp <= 0,
        status: p.status ? statusCnMap[p.status] || String(p.status) : '',
      }));

    const allySurvivors = this.isTagBattle
      ? this.battle.p1.pokemon
          .filter(p => this.metaBySim.get(p)?.owner === 'ally')
          .map(p => ({
            nameCn: this.displayName(p),
            hp: Math.max(0, p.hp),
            maxHp: p.maxhp,
            level: p.level,
            fainted: p.fainted || p.hp <= 0,
            status: p.status ? statusCnMap[p.status] || String(p.status) : '',
          }))
      : undefined;

    const opponentRoster = this.battle.p2.pokemon.map(p => {
      const m = this.metaBySim.get(p);
      const src = m?.source;
      return {
        speciesId: m?.isDiySpecies ? src?.speciesId : p.species.id,
        speciesNum: src?.speciesNum || p.species.num,
        nameCn: this.displayName(p),
        level: p.level,
        hp: Math.max(0, p.hp),
        maxHp: p.maxhp,
        fainted: p.fainted || p.hp <= 0,
        status: p.status ? statusCnMap[p.status] || String(p.status) : '',
        shiny: Boolean(src?.shiny),
        caught: Boolean(m?.caught),
        gender: src?.gender,
        nature: src?.nature,
        abilityId: src?.abilityId,
        isIllegalAbility: src?.isIllegalAbility,
        moves: p.moveSlots.map(ms => ms.id),
        ivs: src?.ivs,
      };
    });

    const caughtNames = this.caughtList.map(c => c.nameCn).join('、');
    const outcomeLabel =
      winner === 'player'
        ? this.caughtList.length > 0
          ? `我方获胜（期间成功收服 ${caughtNames}）`
          : '我方获胜'
        : winner === 'caught'
          ? `成功收服 ${caughtNames || this.caughtPokemon?.nameCn}`
          : winner === 'escaped'
            ? '成功脱离战斗'
            : winner === 'draw'
              ? '双方同归于尽平局'
              : '我方全灭战败';

    this.pushLog('result', `【战斗结束】${outcomeLabel}！${prizeMoney > 0 ? `获得奖金 ₽${prizeMoney}。` : ''}`);

    const turnChronicle = this.buildTurnChronicleFromLogs();
    const usedMechanics = {
      player: [...this.playerMechanicsLog],
      opponent: [...this.opponentMechanicsLog],
    };

    const mechanicsSummaryLine =
      usedMechanics.player.length === 0 && usedMechanics.opponent.length === 0
        ? '机制发动记录：双方均未发动任何特殊机制（无 Mega / 极巨化 / 太晶化 / Z招式）。'
        : `机制发动记录：我方[${usedMechanics.player.join('、') || '无'}]｜对手[${usedMechanics.opponent.join('、') || '无'}]。`;

    const rewardHint = (() => {
      if (winner !== 'player' || !this.config.rewardBadgeId) return '';
      const found = findAnyBadgeOrMedalById(this.config.rewardBadgeId);
      if (!found) return '';
      return `对应规范徽章/荣誉：「${found.label}」（若属正式道馆/联盟/开拓试炼胜利且玩家尚未持有，请于 <state_patch> badgesAdd 写明该规范名）。`;
    })();

    const caughtSummaryLine =
      this.caughtList.length > 1
        ? `收服（共 ${this.caughtList.length} 只）：${this.caughtList.map(c => `Lv.${c.level} ${c.shiny ? '闪光' : ''}${c.nameCn}（${c.ballCn || c.ballId}）`).join('、')}（已自动同步入队/盒子）。`
        : this.caughtPokemon
          ? `收服：Lv.${this.caughtPokemon.level} ${this.caughtPokemon.shiny ? '闪光' : ''}${this.caughtPokemon.nameCn}（使用：${this.caughtPokemon.ballCn || this.caughtPokemon.ballId}，已自动同步入队/盒子）。`
          : '';
    const unlockedMechs = getUnlockedMechanicsFromBag(this.bagItems);
    const unseenMechHints: string[] = [];
    if (usedMechanics.opponent.some(s => /Mega|超级进化/i.test(s)) && !unlockedMechs.mega) {
      unseenMechHints.push('Mega手镯/钥石');
    }
    if (usedMechanics.opponent.some(s => /Z招式/i.test(s)) && !unlockedMechs.zmove) {
      unseenMechHints.push('Z强力手环');
    }
    if (usedMechanics.opponent.some(s => /极巨/i.test(s)) && !unlockedMechs.dynamax) {
      unseenMechHints.push('极巨腕带');
    }
    if (usedMechanics.opponent.some(s => /太晶/i.test(s)) && !unlockedMechs.tera) {
      unseenMechHints.push('太晶珠');
    }
    const mechanicUnlockGuidanceLine =
      unseenMechHints.length > 0
        ? `【机制见闻指引】：对手在本战展现了玩家尚未持有的【${unseenMechHints.join(' / ')}】机制力量；战后交流时可让馆主/对手自然指点该机制装置在本地区或跨地区的获取线索（严禁直接白送进背包）。`
        : '';

    const formatLabel = this.isTagBattle
      ? `🤝 搭档组队 2v2 双打（我方：${this.config.playerName} & 搭档【${this.config.allyName}】）`
      : this.effectiveFormat === 'doubles'
        ? '2v2 双打'
        : '单打';
    const briefLines = [
      `[真实引擎战报] 对手：${this.config.opponentTitle ? this.config.opponentTitle + ' ' : ''}${this.config.opponentName}（${this.config.kind} · ${formatLabel}${this.config.opponentStyleLabel ? ` · ${this.config.opponentStyleLabel}` : ''}，场地：${this.field.nameCn}）`,
      `结果：${outcomeLabel}，历时 ${Math.max(1, this.battle.turn)} 回合${prizeMoney > 0 ? `，奖金 ₽${prizeMoney}` : ''}。`,
      rewardHint,
      mechanicUnlockGuidanceLine,
      caughtSummaryLine,
      `对手阵容实况：${opponentRoster.map(s => `${s.shiny ? '✨闪光' : ''}${s.nameCn}(Lv.${s.level} ${s.caught ? '已收服' : s.fainted ? '濒死' : `${s.hp}/${s.maxHp}`}${!s.caught && !s.fainted && s.status ? `·${s.status}` : ''})`).join('、')}。`,
      `我方（${this.config.playerName}）阵容实况：${playerSurvivors.map(s => `${s.nameCn}(Lv.${s.level} ${s.fainted ? '濒死' : `${s.hp}/${s.maxHp}`}${!s.fainted && s.status ? `·${s.status}` : ''})`).join('、')}。`,
      allySurvivors && allySurvivors.length > 0
        ? `同行搭档（${this.config.allyName}）阵容实况：${allySurvivors.map(s => `${s.nameCn}(Lv.${s.level} ${s.fainted ? '濒死' : `${s.hp}/${s.maxHp}`}${!s.fainted && s.status ? `·${s.status}` : ''})`).join('、')}（注：搭档宝可梦归属于 ${this.config.allyName}，严禁写入玩家队伍）。`
        : '',
      mechanicsSummaryLine,
      this.pendingExpGains.filter(g => g.newLevel > g.oldLevel).length > 0
        ? `升级成长：${this.pendingExpGains.filter(g => g.newLevel > g.oldLevel).map(g => `${g.nameCn} Lv.${g.oldLevel}→${g.newLevel}${g.evolvedTo ? `(可进化:${g.evolvedTo})` : ''}${g.learnedMoves && g.learnedMoves.length > 0 ? `(领悟新招式入库:${g.learnedMoves.map(m => store.getMoveCn(m)).join('·')})` : ''}`).join('、')}。`
        : '',
      this.pendingExpGains.filter(g => formatEvGainsCn(g.evGains)).length > 0
        ? `努力值锻炼：${this.pendingExpGains.filter(g => formatEvGainsCn(g.evGains)).map(g => `${g.nameCn}(${formatEvGainsCn(g.evGains)})`).join('、')}。`
        : '',
      this.highlights.length > 0 ? `高光与演出名场面：${this.highlights.slice(0, 10).join('；')}。` : '',
      turnChronicle.length > 0 ? `逐回合交锋实况：\n${turnChronicle.map(l => `  - ${l}`).join('\n')}` : '',
    ].filter(Boolean);

    this.summary = {
      winner,
      turns: Math.max(1, this.battle.turn),
      opponentName: this.config.opponentName,
      opponentTitle: this.config.opponentTitle,
      battleKind: this.config.kind,
      format: this.effectiveFormat,
      fieldNameCn: this.field.nameCn,
      canCatch: Boolean(this.config.canCatch),
      caughtPokemon: this.caughtPokemon,
      caughtPokemonList: this.caughtList.length > 0 ? [...this.caughtList] : undefined,
      allyName: this.isTagBattle ? this.config.allyName : undefined,
      allyTitle: this.isTagBattle ? this.config.allyTitle : undefined,
      allySurvivors,
      playerSurvivors,
      opponentRoster,
      usedMechanics,
      turnChronicle,
      expGains: this.pendingExpGains,
      prizeMoney,
      highlights: this.highlights,
      narrativeBrief: briefLines.join('\n'),
      playerHabitDelta: {
        ...this.sessionPlayerHabits,
        moveTypeCounts: { ...this.sessionPlayerHabits.moveTypeCounts },
      },
    };
  }

  private getRawDoublesForceSwitchFlags(): boolean[] {
    if (this.ended) return [];
    const p1 = this.battle.p1;
    const reqFs = (p1.activeRequest as any)?.forceSwitch;
    if (Array.isArray(reqFs) && reqFs.some(Boolean)) {
      return reqFs.map(Boolean);
    }
    if (this.effectiveFormat === 'doubles') {
      const activeSet = new Set(p1.active.filter(Boolean));
      const hasBench = p1.pokemon.some(p => p && !p.fainted && p.hp > 0 && !activeSet.has(p));
      if (hasBench) {
        const flags = [0, 1].map(idx => {
          const act = p1.active[idx];
          return Boolean(!act || act.fainted || act.hp <= 0);
        });
        if (flags.some(Boolean)) return flags;
      }
    }
    return [];
  }

  private getAwaitingForceSwitchSlots(): number[] {
    if (this.ended) return [];
    if (this.effectiveFormat === 'doubles') {
      const flags = this.getRawDoublesForceSwitchFlags();
      if (flags.length === 0) return [];
      const slots: number[] = [];
      for (let i = 0; i < flags.length; i++) {
        if (!flags[i]) continue;
        if (this.isTagBattle && this.allyAutoControl) {
          // In Tag Auto-Control mode, ONLY pause for player UI choice if a player-owned slot fainted AND player still has bench mons!
          const curMon = this.battle.p1.active[i];
          const curOwner = curMon ? this.metaBySim.get(curMon)?.owner : i === 0 ? 'player' : 'ally';
          const activeSet = new Set(this.battle.p1.active.filter(Boolean));
          const hasPlayerBench = this.battle.p1.pokemon.some(
            p => p && !p.fainted && p.hp > 0 && !activeSet.has(p) && this.metaBySim.get(p)?.owner !== 'ally',
          );
          if (curOwner === 'ally' || !hasPlayerBench) {
            continue;
          }
        }
        slots.push(i);
      }
      return slots;
    }
    const reqFs = (this.battle.p1.activeRequest as any)?.forceSwitch;
    if (Array.isArray(reqFs)) {
      const slots: number[] = [];
      for (let i = 0; i < reqFs.length; i++) {
        if (reqFs[i]) slots.push(i);
      }
      if (slots.length > 0) return slots;
    }
    if (this.effectiveFormat === 'singles') {
      const act = this.battle.p1.active[0];
      if ((!act || act.fainted || act.hp <= 0) && this.battle.p1.pokemon.some(p => !p.fainted && p.hp > 0)) {
        return [0];
      }
    }
    return [];
  }

  /** Pick the best available bench Pokémon index for a Tag Battle slot, strictly respecting owner priority */
  private pickBestTagBenchIndex(desiredOwner: 'player' | 'ally', usedBench: Set<number>): number | undefined {
    const p1 = this.battle.p1;
    const p2 = this.battle.p2;
    const activeSet = new Set(p1.active.filter(Boolean));
    const candidates = p1.pokemon
      .map((m, idx) => ({ m, idx, owner: this.metaBySim.get(m)?.owner || 'player' }))
      .filter(x => x.m && !x.m.fainted && x.m.hp > 0 && !activeSet.has(x.m) && !usedBench.has(x.idx));

    if (candidates.length === 0) return undefined;
    const sameOwner = candidates.filter(c => c.owner === desiredOwner);
    const pool = sameOwner.length > 0 ? sameOwner : candidates;
    const aliveFoes = p2.active.filter((f): f is SimPokemon => Boolean(f && !f.fainted && f.hp > 0));

    let bestIdx = pool[0].idx;
    let bestScore = -9999;
    for (const cand of pool) {
      let sc = (cand.m.hp / Math.max(1, cand.m.maxhp)) * 30;
      for (const foe of aliveFoes) {
        for (const ms of cand.m.moveSlots) {
          const mv = this.battle.dex.moves.get(ms.id);
          if (mv.category !== 'Status') {
            sc = Math.max(sc, (mv.basePower || 60) * getTypeEffectiveness(mv.type, foe.types));
          }
        }
      }
      if (sc > bestScore) {
        bestScore = sc;
        bestIdx = cand.idx;
      }
    }
    return bestIdx;
  }

  private performManualDoublesSlotSwap(slotIdx: 0 | 1, benchIdx: number) {
    const p1 = this.battle.p1;
    const p2 = this.battle.p2;
    const target = p1.pokemon[benchIdx];
    if (!target || target.fainted || target.hp <= 0) return;
    let switchedViaActions = false;
    try {
      switchedViaActions = Boolean((this.battle as any).actions?.switchIn?.(target, slotIdx));
    } catch {
      switchedViaActions = false;
    }
    if (switchedViaActions) {
      this.drainSimLogs();
    }
    if (p1.active[slotIdx] !== target) {
      const prevAct = p1.active[slotIdx];
      const oldIdx = prevAct ? p1.pokemon.indexOf(prevAct) : slotIdx;
      const newIdx = p1.pokemon.indexOf(target);
      if (prevAct) prevAct.isActive = false;
      if (oldIdx >= 0 && newIdx >= 0 && oldIdx !== newIdx) {
        p1.pokemon[oldIdx] = target;
        p1.pokemon[newIdx] = prevAct!;
        target.position = oldIdx;
        if (prevAct) prevAct.position = newIdx;
      } else {
        target.position = slotIdx;
      }
      p1.active[slotIdx] = target;
      target.isActive = true;
      const tMeta = this.metaBySim.get(target);
      const tBall = normalizePokeballId(tMeta?.source.ballId || 'pokeball');
      const isAlly = tMeta?.owner === 'ally';
      const banner = isAlly
        ? `🤝 ${tMeta!.ownerName} 派出了 ${this.displayName(target)}！`
        : `去吧！${this.displayName(target)}！`;
      this.pushLog('system', banner);
      if (tMeta) {
        this.trackedHpByUid[tMeta.source.uid] = { hp: target.hp, maxHp: target.maxhp, fainted: false };
      }
      this.pushStep({
        kind: 'switch',
        actorSide: 'player',
        actorSlot: slotIdx,
        actorUid: tMeta?.source.uid,
        isWildEntry: false,
        ballId: tBall,
        switchedMon: this.toActiveMonView(target, p1.pokemon.indexOf(target), p2.active[0]),
        bannerText: banner,
      });
    }
  }

  /**
   * When only the AI-controlled Tag Partner's slot fainted (or player's 3 mons are all KO'd and ally covers),
   * immediately resolve the switch without pausing for player input!
   */
  private tryAutoResolveTagForceSwitch() {
    if (!this.isTagBattle || !this.allyAutoControl || this.ended) return;
    const flags = this.getRawDoublesForceSwitchFlags();
    if (flags.length === 0) return;

    // If any slot still requires manual player selection, wait for player UI
    if (this.getAwaitingForceSwitchSlots().length > 0) return;

    const p1 = this.battle.p1;
    const p2 = this.battle.p2;
    const usedBench = new Set<number>();
    const cmds: string[] = [];
    const manualPairs: { slot: 0 | 1; pickIdx: number }[] = [];

    for (let slot = 0; slot < Math.max(2, flags.length); slot++) {
      if (!flags[slot]) {
        cmds.push('pass');
        continue;
      }
      const desiredOwner: 'player' | 'ally' = slot === 1 ? 'ally' : 'player';
      const pickIdx = this.pickBestTagBenchIndex(desiredOwner, usedBench);
      if (pickIdx !== undefined) {
        usedBench.add(pickIdx);
        cmds.push(`switch ${pickIdx + 1}`);
        manualPairs.push({ slot: (slot === 1 ? 1 : 0) as 0 | 1, pickIdx });
      } else {
        cmds.push('pass');
      }
    }

    const reqFs = (p1.activeRequest as any)?.forceSwitch;
    if (Array.isArray(reqFs) && reqFs.some(Boolean)) {
      if (!this.battle.choose('p1', cmds.join(', '))) {
        this.battle.choose('p1', 'default');
      }
      this.drainSimLogs();
    } else {
      for (const mp of manualPairs) {
        this.performManualDoublesSlotSwap(mp.slot, mp.pickIdx);
      }
    }

    for (const act of p1.active) {
      if (act && !act.fainted) {
        const m = this.metaBySim.get(act);
        if (m && !m.participated) {
          m.participated = true;
          m.firstTurnOnField = true;
          const auras =
            m.owner === 'ally'
              ? getEffectiveAuras([this.config.allyAura || this.config.playerAura])
              : this.getSideAuras(p1);
          this.applyEntryHooks(act, p1, p2, auras, true);
        }
      }
    }
    this.autoOpponentDoublesForceSwitch();
  }

  /** Cooperative Tag Partner AI for Slot 1 (or any ally-owned active mon): zero friendly-fire, smart focus & support */
  private buildAllyPartnerSlotChoice(
    allyMon: SimPokemon,
    slotIdx: number,
    playerSlotAct?: BattlePlayerSlotAction,
  ): { moveIndex: number; target: number; intentLabel: string } {
    const p1 = this.battle.p1;
    const p2 = this.battle.p2;
    const partnerSlotIdx = 1 - slotIdx;
    const partnerMon = p1.active[partnerSlotIdx];
    const partnerAlive = Boolean(partnerMon && !partnerMon.fainted && partnerMon.hp > 0);
    const partnerUsingProtect = (() => {
      if (!partnerAlive || !partnerMon || !playerSlotAct || playerSlotAct.type !== 'move') return false;
      const pMvId = partnerMon.moveSlots[playerSlotAct.moveIndex ?? 0]?.id || '';
      return pMvId === 'protect' || pMvId === 'detect' || pMvId === 'kingsshield' || pMvId === 'spikyshield';
    })();

    const aliveFoes = p2.active
      .map((m, idx) => ({ mon: m, slotNum: idx + 1 }))
      .filter((x): x is { mon: SimPokemon; slotNum: number } => Boolean(x.mon && !x.mon.fainted && x.mon.hp > 0));

    if (aliveFoes.length === 0) {
      return { moveIndex: 0, target: 1, intentLabel: `${this.displayName(allyMon)}:待命` };
    }

    const isPartnerImmuneToType = (moveType: string): boolean => {
      if (!partnerAlive || !partnerMon || partnerUsingProtect) return true;
      const ab = (partnerMon.ability || '').toLowerCase();
      if (ab === 'telepathy') return true;
      if (moveType === 'Ground' && (ab === 'levitate' || partnerMon.hasType('Flying'))) return true;
      if (moveType === 'Water' && (ab === 'waterabsorb' || ab === 'stormdrain' || ab === 'dryskin')) return true;
      if (moveType === 'Electric' && (ab === 'voltabsorb' || ab === 'lightningrod' || ab === 'motordrive')) return true;
      if (moveType === 'Fire' && (ab === 'flashfire' || ab === 'wellbakedbody')) return true;
      if (moveType === 'Grass' && ab === 'sapsipper') return true;
      return getTypeEffectiveness(moveType, partnerMon.types) === 0;
    };

    // Estimate whether player's chosen attack is already likely to KO its target
    const playerLikelyKoSlotNum = (() => {
      if (!partnerAlive || !partnerMon || !playerSlotAct || playerSlotAct.type !== 'move') return -1;
      const pMs = partnerMon.moveSlots[playerSlotAct.moveIndex ?? 0];
      if (!pMs) return -1;
      const pMv = this.battle.dex.moves.get(pMs.id);
      if (pMv.category === 'Status') return -1;
      const tNum = playerSlotAct.target && playerSlotAct.target > 0 ? playerSlotAct.target : 1;
      const foe = p2.active[tNum - 1];
      if (!foe || foe.fainted) return -1;
      const eff = getTypeEffectiveness(pMv.type, foe.types);
      const stab = partnerMon.hasType(pMv.type) ? 1.5 : 1;
      const roughRatio = ((pMv.basePower || 60) * eff * stab) / 140;
      return foe.hp / Math.max(1, foe.maxhp) <= Math.min(0.45, roughRatio * 0.42) ? tNum : -1;
    })();

    let bestScore = -99999;
    let bestMoveIdx = 0;
    let bestTarget = aliveFoes[0].slotNum;
    let bestLabel = '';

    for (let mIdx = 0; mIdx < allyMon.moveSlots.length; mIdx++) {
      const ms = allyMon.moveSlots[mIdx];
      if (!ms || ms.disabled || (ms.pp <= 0 && !this.config.allowNoPP)) continue;
      const diyMove = this.metaBySim.get(allyMon)?.diyMovesBySlot?.[mIdx];
      const mv = this.battle.dex.moves.get(ms.id);
      const moveNameCn = diyMove?.nameCn || store.getMoveCn(ms.id);
      const moveType = diyMove?.type || mv.type;
      const moveCat = diyMove?.category || mv.category;
      const moveBp = diyMove ? diyMove.basePower : mv.basePower || 0;

      // Never self-destruct alongside player unless ally is below 15% HP AND partner is immune!
      if ((mv.id === 'explosion' || mv.id === 'selfdestruct') && (!isPartnerImmuneToType(moveType) || allyMon.hp > allyMon.maxhp * 0.15)) {
        continue;
      }

      if (moveCat === 'Status') {
        let sc = -10;
        let tgt = aliveFoes[0].slotNum;
        const partnerTargetCode = -(partnerSlotIdx + 1);
        if (mv.id === 'helpinghand' && partnerAlive && playerSlotAct?.type === 'move') {
          sc = 112;
          tgt = partnerTargetCode;
        } else if (
          (mv.id === 'healpulse' || mv.id === 'floralhealing') &&
          partnerAlive &&
          partnerMon!.hp < partnerMon!.maxhp * 0.55
        ) {
          sc = 135;
          tgt = partnerTargetCode;
        } else if (
          mv.id === 'lifedew' &&
          ((partnerAlive && partnerMon!.hp < partnerMon!.maxhp * 0.65) || allyMon.hp < allyMon.maxhp * 0.6)
        ) {
          sc = 120;
        } else if (mv.id === 'tailwind' && !p1.sideConditions['tailwind']) {
          sc = 108;
        } else if ((mv.id === 'protect' || mv.id === 'detect') && allyMon.hp < allyMon.maxhp * 0.32) {
          sc = 82;
        } else if (mv.id === 'wideguard') {
          sc = 58;
        } else if (
          (mv.id === 'thunderwave' || mv.id === 'willowisp' || mv.id === 'spore' || mv.id === 'sleeppowder') &&
          aliveFoes.some(f => !f.mon.status)
        ) {
          const healthyFoe = aliveFoes.find(f => !f.mon.status)!;
          const eff = getTypeEffectiveness(moveType, healthyFoe.mon.types);
          if (eff > 0) {
            sc = 88;
            tgt = healthyFoe.slotNum;
          }
        } else if (mv.boosts && mv.target === 'self' && allyMon.hp > allyMon.maxhp * 0.72 && this.battle.turn <= 2) {
          sc = 75;
        }
        if (sc > bestScore) {
          bestScore = sc;
          bestMoveIdx = mIdx;
          bestTarget = tgt;
          bestLabel =
            tgt < 0 && partnerMon
              ? `${this.displayName(allyMon)} 支援 ${this.displayName(partnerMon)}（${moveNameCn}）`
              : `${this.displayName(allyMon)} 施展【${moveNameCn}】`;
        }
        continue;
      }

      const isAllAdjacentFriendlyFire = mv.target === 'allAdjacent';
      const isSpreadFoes = mv.target === 'allAdjacentFoes' || isAllAdjacentFriendlyFire;

      if (isSpreadFoes) {
        if (isAllAdjacentFriendlyFire && !isPartnerImmuneToType(moveType)) {
          // Hard penalty against hitting the player's Pokémon with Earthquake/Surf/Discharge!
          const ffScore = -500;
          if (ffScore > bestScore) {
            bestScore = ffScore;
            bestMoveIdx = mIdx;
            bestTarget = aliveFoes[0].slotNum;
            bestLabel = `${this.displayName(allyMon)} → 全体（${moveNameCn}）`;
          }
          continue;
        }
        let totalSc = 0;
        for (const f of aliveFoes) {
          const eff = getTypeEffectiveness(moveType, f.mon.types);
          const stab = allyMon.hasType(moveType) ? 1.5 : 1;
          totalSc += (moveBp || 60) * eff * stab * (aliveFoes.length >= 2 ? 0.82 : 1);
        }
        if (mv.id === 'icywind' || mv.id === 'electroweb' || mv.id === 'snarl' || mv.id === 'rockslide') {
          totalSc += 26; // Great doubles utility spread moves
        }
        if (totalSc > bestScore) {
          bestScore = totalSc;
          bestMoveIdx = mIdx;
          bestTarget = aliveFoes[0].slotNum;
          bestLabel = `${this.displayName(allyMon)} 压制敌方全体（${moveNameCn}）`;
        }
      } else {
        for (const f of aliveFoes) {
          const eff = getTypeEffectiveness(moveType, f.mon.types);
          if (eff === 0) continue;
          const stab = allyMon.hasType(moveType) ? 1.5 : 1;
          let sc = (moveBp || 60) * eff * stab;
          if ((mv.priority || 0) > 0 && f.mon.hp < f.mon.maxhp * 0.35) {
            sc += 45; // Priority finish!
          }
          if (f.slotNum === playerLikelyKoSlotNum && aliveFoes.length >= 2) {
            sc -= 55; // Avoid wasting overkill on a target player is already finishing off!
          } else if (playerSlotAct?.target === f.slotNum && f.mon.hp > f.mon.maxhp * 0.45) {
            sc += 22; // Focus-fire healthy threat together with player!
          }
          if (sc > bestScore) {
            bestScore = sc;
            bestMoveIdx = mIdx;
            bestTarget = f.slotNum;
            bestLabel = `${this.displayName(allyMon)} → ${this.displayName(f.mon)}（${moveNameCn}）`;
          }
        }
      }
    }

    return {
      moveIndex: bestMoveIdx,
      target: bestTarget,
      intentLabel: bestLabel || `${this.displayName(allyMon)} 协同进攻`,
    };
  }

  private isAwaitingForceSwitch(): boolean {
    return this.getAwaitingForceSwitchSlots().length > 0;
  }

  private formatDoublesMoveCmd(
    mon: SimPokemon,
    moveSlotIdx: number,
    desiredTarget?: number,
    ownSlotIdx = 0,
    isZThisTurn = false,
  ): string {
    const slot = mon.moveSlots[moveSlotIdx];
    const mv = slot ? this.battle.dex.moves.get(slot.id) : null;
    const base = `move ${moveSlotIdx + 1}`;
    const meta = this.metaBySim.get(mon);
    // Max Guard (Status move under Dynamax) targets self and MUST NOT append a target argument!
    if (meta?.isDynamax && mv?.category === 'Status') {
      return base;
    }
    const forceSingleFoeTarget = Boolean(
      (isZThisTurn || meta?.isDynamax) && mv && mv.category !== 'Status',
    );
    if (!mv || (!DOUBLES_NEEDS_TARGET.has(mv.target) && !forceSingleFoeTarget)) {
      return base;
    }
    const partnerTarget = -(ownSlotIdx === 0 ? 2 : 1); // Showdown ally slot: -1 = slot 0, -2 = slot 1
    const selfTarget = -(ownSlotIdx + 1);
    if (!forceSingleFoeTarget && mv.target === 'adjacentAlly') {
      return `${base} ${partnerTarget}`;
    }
    if (!forceSingleFoeTarget && mv.target === 'adjacentAllyOrSelf') {
      const t = desiredTarget && desiredTarget < 0 ? desiredTarget : selfTarget;
      return `${base} ${t}`;
    }
    let tgt = desiredTarget && desiredTarget > 0 ? desiredTarget : 1;
    // Auto-redirect to surviving foe slot if chosen positive foe target is already fainted/absent
    if (tgt > 0) {
      const foeSide = mon.side.id === 'p1' ? this.battle.p2 : this.battle.p1;
      const chosenFoe = foeSide.active[tgt - 1];
      if (!chosenFoe || chosenFoe.fainted || chosenFoe.hp <= 0) {
        const aliveIdx = foeSide.active.findIndex(f => f && !f.fainted && f.hp > 0);
        if (aliveIdx >= 0) tgt = aliveIdx + 1;
      }
    }
    return `${base} ${tgt}`;
  }

  private buildOpponentDoublesChoice(): { choice: string; intents: string[]; usedZ: boolean } {
    const p1 = this.battle.p1;
    const p2 = this.battle.p2;
    const req = p2.activeRequest as any;
    const activeArr = Array.isArray(req?.active) ? req.active : p2.active.map(() => ({}));
    const parts: string[] = [];
    const intents: string[] = [];
    let usedZ = false;

    for (let slot = 0; slot < p2.active.length; slot++) {
      const mon = p2.active[slot];
      if (!mon || mon.fainted || mon.hp <= 0 || !activeArr[slot]) {
        parts.push('pass');
        continue;
      }
      const lockState = this.getMonLockAndSemiState(mon);
      if (lockState.lockedMoveState) {
        parts.push('move 1');
        intents.push(`${this.displayName(mon)}:锁定${lockState.lockedMoveState.moveCn}`);
        continue;
      }
      // Score every usable move against alive player targets
      let bestScore = -9999;
      let bestMoveIdx = 0;
      let bestTarget = 1;
      let bestLabel = '';

      const p1AliveSlots = p1.active
        .map((m, idx) => ({ mon: m, slotNum: idx + 1 }))
        .filter(x => x.mon && !x.mon.fainted && x.mon.hp > 0);
      if (p1AliveSlots.length === 0) {
        parts.push('pass');
        continue;
      }

      const sigSet = new Set((this.config.opponentSignatureMoves || []).map(s => this.battle.dex.toID(s)));
      const diffMode = normalizeBattleDifficultyMode(this.config.difficultyMode);
      const isStatusHeavyGrunt = this.config.aiDifficulty === 'villain_elite_grunt' || this.config.aiDifficulty === 'villain_admin';
      const isHyperGrunt = this.config.aiDifficulty === 'villain_grunt' || isStatusHeavyGrunt;
      const doublesNoise =
        diffMode === 'easy'
          ? 24
          : diffMode === 'hard'
            ? 2
            : this.config.aiDifficulty === 'wild'
              ? 34
              : this.config.aiDifficulty === 'casual'
                ? 18
                : 6;

      for (let mIdx = 0; mIdx < mon.moveSlots.length; mIdx++) {
        const ms = mon.moveSlots[mIdx];
        if (!ms || ms.disabled || (ms.pp <= 0 && !this.config.allowNoPP)) continue;
        const mv = this.battle.dex.moves.get(ms.id);
        const isSig = sigSet.has(mv.id);
        const sigBonus = isSig ? 22 : 0;
        const isSpread = mv.target === 'allAdjacentFoes' || mv.target === 'allAdjacent';
        const needsTgt = DOUBLES_NEEDS_TARGET.has(mv.target);
        const jitter = (Math.random() - 0.5) * doublesNoise;

        if (mv.category === 'Status') {
          let sc = 24 + (isSig ? 16 : 0) + jitter;
          let statusTarget = p1AliveSlots[0].slotNum;
          if (mv.id === 'protect' || mv.id === 'detect' || mv.id === 'obstruct') {
            sc = (mon.hp < mon.maxhp * 0.45 ? 48 : 15) - (isHyperGrunt ? 16 : 0) + jitter;
          } else if (mv.id === 'tailwind' || mv.id === 'trickroom') {
            sc = 65 + jitter;
          } else if (mv.boosts && (mv.target === 'self' || mv.target === 'adjacentAllyOrSelf')) {
            sc = 52 + (isSig ? 14 : 0) + jitter;
          } else if (mv.status || mv.id === 'taunt' || mv.id === 'confuseray' || mv.id === 'yawn') {
            const unstatusedFoe = p1AliveSlots.find(x => !x.mon.status);
            if (unstatusedFoe) {
              statusTarget = unstatusedFoe.slotNum;
              sc = (isStatusHeavyGrunt ? 86 : 48) + jitter;
            } else {
              sc = -30;
            }
          }
          if (sc > bestScore) {
            bestScore = sc;
            bestMoveIdx = mIdx;
            bestTarget = statusTarget;
            bestLabel = `${this.displayName(mon)}:${isSig ? '★' : ''}${store.getMoveCn(ms.id)}`;
          }
          continue;
        }

        if (isSpread) {
          let totalSc = sigBonus + (isHyperGrunt ? 12 : 0) + jitter;
          for (const tgt of p1AliveSlots) {
            const eff = getTypeEffectiveness(mv.type, tgt.mon.types);
            const stab = mon.hasType(mv.type) ? 1.5 : 1;
            totalSc += (mv.basePower || 60) * eff * stab * 0.75;
          }
          // Penalize hitting own partner if allAdjacent
          if (mv.target === 'allAdjacent') {
            const ally = p2.active[1 - slot];
            if (ally && !ally.fainted) {
              const allyEff = getTypeEffectiveness(mv.type, ally.types);
              if (allyEff > 0) totalSc -= (mv.basePower || 60) * allyEff * 0.85;
            }
          }
          if (totalSc > bestScore) {
            bestScore = totalSc;
            bestMoveIdx = mIdx;
            bestTarget = 1;
            bestLabel = `${this.displayName(mon)}:${isSig ? '★' : ''}范围${store.getMoveCn(ms.id)}`;
          }
        } else {
          for (const tgt of p1AliveSlots) {
            const eff = getTypeEffectiveness(mv.type, tgt.mon.types);
            const stab = mon.hasType(mv.type) ? 1.5 : 1;
            const lowHpBonus = tgt.mon.hp < tgt.mon.maxhp * 0.45 ? 25 : 0;
            const hexBonus =
              tgt.mon.status && (mv.id === 'hex' || mv.id === 'venoshock') ? 40 : 0;
            const knockBonus = mv.id === 'knockoff' && tgt.mon.item && isHyperGrunt ? 24 : 0;
            const sc =
              eff === 0
                ? -100
                : (mv.basePower || 60) * eff * stab + lowHpBonus + sigBonus + hexBonus + knockBonus + (isHyperGrunt ? 10 : 0) + jitter;
            if (sc > bestScore) {
              bestScore = sc;
              bestMoveIdx = mIdx;
              bestTarget = needsTgt ? tgt.slotNum : 1;
              bestLabel = `${this.displayName(mon)}→${this.displayName(tgt.mon)}(${isSig ? '★' : ''}${store.getMoveCn(ms.id)})`;
            }
          }
        }
      }

      // Allow ace mechanic trigger on slot 0/1 once available
      let slotUsedZ = false;
      const monMeta = this.metaBySim.get(mon);
      if (
        monMeta?.source.isPartner &&
        this.opponentMechanicsUsed < this.config.opponentMechanicsLimit &&
        !monMeta.isMega &&
        !monMeta.isDynamax &&
        !monMeta.terastallized
      ) {
        const pref = this.config.opponentPreferredMechanic;
        const baseId = this.battle.dex.toID(mon.species.baseSpecies);
        const hasMega = [`${baseId}mega`, `${baseId}megax`, `${baseId}megay`].some(c => this.battle.dex.species.get(c).exists);
        if (pref === 'dynamax') {
          this.triggerMechanic(p2, mon, 'dynamax');
        } else if (pref === 'zmove' && !monMeta.usedZMove) {
          if (this.triggerMechanic(p2, mon, 'zmove') === 'zmove') {
            usedZ = true;
            slotUsedZ = true;
          }
        } else if (hasMega && pref !== 'tera') {
          this.triggerMechanic(p2, mon, 'mega');
        } else if (this.battle.turn >= 2) {
          const tRes = this.triggerMechanic(p2, mon, 'tera', monMeta.source.teraType);
          if (tRes === 'zmove') {
            usedZ = true;
            slotUsedZ = true;
          }
        }
      }

      parts.push(this.formatDoublesMoveCmd(mon, bestMoveIdx, bestTarget, slot, slotUsedZ));
      if (bestLabel) intents.push(bestLabel);
    }

    return { choice: parts.join(', '), intents, usedZ };
  }

  private autoOpponentDoublesForceSwitch() {
    const p2 = this.battle.p2;
    const reqFs = (p2.activeRequest as any)?.forceSwitch;
    if (!Array.isArray(reqFs) || !reqFs.some(Boolean)) return;

    const activeIds = new Set(p2.active.filter(Boolean));
    const benchIndices: number[] = [];
    for (let i = 0; i < p2.pokemon.length; i++) {
      const cand = p2.pokemon[i];
      if (cand && !cand.fainted && cand.hp > 0 && !activeIds.has(cand)) {
        benchIndices.push(i);
      }
    }
    const cmds: string[] = [];
    const switchedIn: SimPokemon[] = [];
    for (let slot = 0; slot < reqFs.length; slot++) {
      if (reqFs[slot] && benchIndices.length > 0) {
        const pick = benchIndices.shift()!;
        cmds.push(`switch ${pick + 1}`);
        switchedIn.push(p2.pokemon[pick]);
      } else {
        cmds.push('pass');
      }
    }
    if (!this.battle.choose('p2', cmds.join(', '))) {
      this.battle.choose('p2', 'default');
    }
    this.drainSimLogs();
    for (const mon of switchedIn) {
      if (!mon.fainted) {
        const m = this.metaBySim.get(mon);
        if (m) m.firstTurnOnField = true;
        this.applyEntryHooks(mon, p2, this.battle.p1, this.getSideAuras(p2), true);
      }
    }
  }

  private submitDoublesAction(action: BattlePlayerAction, physicsVerdict?: PhysicsVerdict | null): BattleSnapshot {
    const p1 = this.battle.p1;
    const p2 = this.battle.p2;

    // 1. Handle Doubles Force-Switch
    const fsSlots = this.getAwaitingForceSwitchSlots();
    if (fsSlots.length > 0) {
      const rawFlags = this.getRawDoublesForceSwitchFlags();
      const reqFs: boolean[] = rawFlags.length > 0 ? rawFlags : [true, false];
      const usedBench = new Set<number>();
      const cmds: string[] = [];
      const manualPairs: { slot: 0 | 1; pickIdx: number }[] = [];
      const activeSet = new Set(p1.active.filter(Boolean));
      const availableBench = p1.pokemon
        .map((m, idx) => ({ m, idx }))
        .filter(x => x.m && !x.m.fainted && x.m.hp > 0 && !activeSet.has(x.m))
        .map(x => x.idx);

      for (let slot = 0; slot < reqFs.length; slot++) {
        if (!reqFs[slot]) {
          cmds.push('pass');
          continue;
        }
        const desiredOwner: 'player' | 'ally' =
          this.isTagBattle && slot === 1 ? 'ally' : 'player';
        const explicitSlotAct = action.slotActions?.find(sa => sa.slot === slot && sa.type === 'switch');
        let pickIdx =
          explicitSlotAct?.switchIndex !== undefined
            ? explicitSlotAct.switchIndex
            : slot === fsSlots[0] && typeof action.switchIndex === 'number'
              ? action.switchIndex
              : this.isTagBattle
                ? this.pickBestTagBenchIndex(desiredOwner, usedBench)
                : availableBench.find(idx => !usedBench.has(idx));

        // Guard against accidentally picking an ally-owned bench Pokémon for player's slot while player still has bench mons!
        if (this.isTagBattle && pickIdx !== undefined) {
          const pickedMon = p1.pokemon[pickIdx];
          const pickedOwner = pickedMon ? this.metaBySim.get(pickedMon)?.owner : 'player';
          const hasMatchingOwnerBench = availableBench.some(
            idx => !usedBench.has(idx) && (this.metaBySim.get(p1.pokemon[idx])?.owner || 'player') === desiredOwner,
          );
          if (pickedOwner !== desiredOwner && hasMatchingOwnerBench) {
            pickIdx = this.pickBestTagBenchIndex(desiredOwner, usedBench);
          }
        }

        if (pickIdx !== undefined && !usedBench.has(pickIdx) && availableBench.includes(pickIdx)) {
          usedBench.add(pickIdx);
          cmds.push(`switch ${pickIdx + 1}`);
          manualPairs.push({ slot: (slot === 1 ? 1 : 0) as 0 | 1, pickIdx });
        } else {
          cmds.push('pass');
        }
      }
      const simReqFs = (p1.activeRequest as any)?.forceSwitch;
      if (Array.isArray(simReqFs) && simReqFs.some(Boolean)) {
        if (!this.battle.choose('p1', cmds.join(', '))) {
          this.battle.choose('p1', 'default');
        }
        this.drainSimLogs();
      } else {
        for (const mp of manualPairs) {
          this.performManualDoublesSlotSwap(mp.slot, mp.pickIdx);
        }
      }
      for (const act of p1.active) {
        if (act && !act.fainted) {
          const m = this.metaBySim.get(act);
          if (m && !m.participated) {
            m.participated = true;
            m.firstTurnOnField = true;
            const auras =
              m.owner === 'ally'
                ? getEffectiveAuras([this.config.allyAura || this.config.playerAura])
                : this.getSideAuras(p1);
            this.applyEntryHooks(act, p1, p2, auras, true);
          }
        }
      }
      this.autoOpponentDoublesForceSwitch();
      this.tryAutoResolveTagForceSwitch();
      this.checkBattleEnd();
      return this.getSnapshot();
    }

    // 1b. Handle Pokeball Throw in 2v2 Doubles (supports targeting slot 0 or slot 1 + multi-catch continuation!)
    if (action.type === 'ball') {
      return this.handlePokeballThrow(action, true);
    }

    // 2. Bag Medicine / Status / Revive Item in Doubles (no free player moves!)
    if (action.type === 'item') {
      return this.handleBagItemUse(action, true);
    }

    // 3. Normal Doubles 2v2 Turn: Lock opponent choice first (zero input-reading)
    const oppDoubles = this.buildOpponentDoublesChoice();
    this.lastOpponentIntent = oppDoubles.intents.join(' / ');

    // Build player choice across slot 0 and slot 1
    const p1PreActive = [...p1.active];
    const p2PreActive = [...p2.active];
    const p1PreHps = p1.active.map(m => m?.hp ?? 0);
    const p2PreHps = p2.active.map(m => m?.hp ?? 0);
    const p1Cmds: string[] = [];
    const p1MovesBySlot: (string | undefined)[] = [undefined, undefined];
    const p1ZSlots = new Set<number>();
    const usedSwitchTargets = new Set<number>();
    let playerZBoost = false;

    const p1ActiveReq = (p1.activeRequest as any)?.active || [];
    const allyIntents: string[] = [];
    const playerPrimarySlotAct: BattlePlayerSlotAction | undefined =
      action.slotActions?.find(x => x.slot === 0) ||
      (action.type === 'move' || action.type === 'switch'
        ? {
            slot: 0,
            type: action.type,
            moveIndex: action.moveIndex,
            switchIndex: action.switchIndex,
            target: action.target,
            mechanic: action.mechanic,
            teraType: action.teraType,
          }
        : undefined);

    for (let slot = 0; slot < p1.active.length; slot++) {
      const mon = p1.active[slot];
      if (!mon || mon.fainted || mon.hp <= 0 || !p1ActiveReq[slot]) {
        p1Cmds.push('pass');
        continue;
      }
      const monMeta = this.metaBySim.get(mon);
      const isAllyControlledByAi = Boolean(this.isTagBattle && this.allyAutoControl && monMeta?.owner === 'ally');
      const slotLock = this.getMonLockAndSemiState(mon);
      if (slotLock.lockedMoveState) {
        p1MovesBySlot[slot] = slotLock.lockedMoveState.moveId;
        p1Cmds.push('move 1');
        if (isAllyControlledByAi) {
          allyIntents.push(`${this.displayName(mon)}:续发【${slotLock.lockedMoveState.moveCn}】`);
        }
        continue;
      }
      let sa: BattlePlayerSlotAction | undefined =
        action.slotActions?.find(x => x.slot === slot) ||
        (slot === 0 ? playerPrimarySlotAct : undefined);

      // Cooperative Tag Partner AI automatically drives ally-owned slots when no manual override is supplied!
      if (!sa && isAllyControlledByAi) {
        const aiPick = this.buildAllyPartnerSlotChoice(mon, slot, playerPrimarySlotAct);
        allyIntents.push(aiPick.intentLabel);
        sa = {
          slot,
          type: 'move',
          moveIndex: aiPick.moveIndex,
          target: aiPick.target,
        };
      }

      if (sa?.type === 'switch' && typeof sa.switchIndex === 'number' && !usedSwitchTargets.has(sa.switchIndex)) {
        const switchCand = p1.pokemon[sa.switchIndex];
        const candOwner = switchCand ? this.metaBySim.get(switchCand)?.owner || 'player' : 'player';
        const slotOwner = monMeta?.owner || (slot === 1 && this.isTagBattle ? 'ally' : 'player');
        if (this.isTagBattle && candOwner !== slotOwner) {
          // Block cross-trainer voluntary switching (cannot pull partner's reserve into player's own command slot!)
          const fallbackPick = this.pickBestTagBenchIndex(slotOwner, usedSwitchTargets);
          if (fallbackPick !== undefined) {
            usedSwitchTargets.add(fallbackPick);
            p1Cmds.push(`switch ${fallbackPick + 1}`);
          } else {
            const mIdx = 0;
            p1MovesBySlot[slot] = mon.moveSlots[mIdx]?.id;
            p1Cmds.push(this.formatDoublesMoveCmd(mon, mIdx, 1, slot));
          }
        } else {
          usedSwitchTargets.add(sa.switchIndex);
          p1Cmds.push(`switch ${sa.switchIndex + 1}`);
        }
      } else if (sa?.type === 'pass') {
        p1Cmds.push('pass');
      } else {
        if (sa?.mechanic && sa.mechanic !== 'none') {
          const trig = this.triggerMechanic(p1, mon, sa.mechanic, sa.teraType);
          if (trig === 'zmove') {
            playerZBoost = true;
            p1ZSlots.add(slot);
          }
        }
        const mIdx = sa?.moveIndex ?? 0;
        p1MovesBySlot[slot] = mon.moveSlots[mIdx]?.id;
        const aliveFoeSlot = p2.active.findIndex(f => f && !f.fainted && f.hp > 0);
        const defaultTgt = aliveFoeSlot >= 0 ? aliveFoeSlot + 1 : 1;
        p1Cmds.push(this.formatDoublesMoveCmd(mon, mIdx, sa?.target || defaultTgt, slot, p1ZSlots.has(slot)));
      }

      // Record player's own slot actions (exclude Tag AI ally slot!)
      if (!isAllyControlledByAi && monMeta?.owner !== 'ally') {
        const issuedCmd = p1Cmds[p1Cmds.length - 1] || '';
        if (issuedCmd.startsWith('switch ')) {
          this.recordPlayerHabitTurn({ switched: true });
        } else if (p1MovesBySlot[slot]) {
          this.recordPlayerHabitTurn({
            moveId: p1MovesBySlot[slot],
            usedMechanic: Boolean(sa?.mechanic && sa.mechanic !== 'none'),
          });
        }
      }
    }
    if (allyIntents.length > 0) {
      this.lastAllyIntent = allyIntents.join(' ｜ ');
      this.pushLog('system', `🤝 【搭档协同 · ${this.config.allyName}】${this.lastAllyIntent}`);
    }

    const p2MovesBySlot: (string | undefined)[] = oppDoubles.choice.split(',').map((part, sIdx) => {
      const m = part.trim().match(/^move\s+(\d+)/);
      if (!m) return undefined;
      const idx = Number(m[1]) - 1;
      return p2.active[sIdx]?.moveSlots[idx]?.id;
    });

    const p1ChoiceStr = p1Cmds.join(', ');
    const p1Act0 = p1.active.find(m => m && !m.fainted) || p1.active[0];
    const p2Act0 = p2.active.find(m => m && !m.fainted) || p2.active[0];
    const p1PreBoosts = p1Act0 ? { ...p1Act0.boosts } : null;
    const p2PreBoosts = p2Act0 ? { ...p2Act0.boosts } : null;

    this.turnTempFlags = {
      p1Z: playerZBoost,
      p2Z: oppDoubles.usedZ,
      p1MoveId: p1MovesBySlot[0] || p1MovesBySlot[1],
      p2MoveId: p2MovesBySlot[0] || p2MovesBySlot[1],
      p1Physics: physicsVerdict || null,
      p2Physics: null,
    };

    if (physicsVerdict) {
      if (physicsVerdict.patternKey) {
        this.playerPhysicsPatternCounts[physicsVerdict.patternKey] =
          (this.playerPhysicsPatternCounts[physicsVerdict.patternKey] || 0) + 1;
      }
      const verdictTag = physicsVerdict.isMoveClash
        ? '协同突进'
        : `D100=${physicsVerdict.roll}/${physicsVerdict.threshold}% · ${physicsVerdict.succeeded ? '成功' : '失误'}${physicsVerdict.seenThroughPenalty ? ` · 被看穿-${physicsVerdict.seenThroughPenalty}%` : ''}`;
      this.pushLog('field', `【物理交互·${physicsVerdict.title}】(${verdictTag}) ${physicsVerdict.narration}（${physicsVerdict.reason}）`);
      this.pushStep({
        kind: 'physics',
        actorSide: 'player',
        playerHp: p1Act0?.hp ?? 0,
        playerMaxHp: p1Act0?.maxhp ?? 1,
        opponentHp: p2Act0?.hp ?? 0,
        opponentMaxHp: p2Act0?.maxhp ?? 1,
        bannerText: `🎬 ${physicsVerdict.title} [${verdictTag}]`,
        subText: `${physicsVerdict.narration} — ${physicsVerdict.reason}`,
      });
      this.highlights.push(
        `【口糊名场面·${physicsVerdict.succeeded ? '成功' : '受挫'}】「${physicsVerdict.title}」：${physicsVerdict.narration}（${physicsVerdict.reason}）`,
      );
      if (physicsVerdict.succeeded) {
        if (physicsVerdict.selfBoosts && p1Act0 && !p1Act0.fainted) {
          this.battle.boost(physicsVerdict.selfBoosts as any, p1Act0, p1Act0);
          const bTxt = formatBoostsCn(physicsVerdict.selfBoosts);
          if (bTxt) this.pushLog('status', `【战术能力变动】${this.displayName(p1Act0)} ${bTxt}！`);
        }
        if (physicsVerdict.foeBoosts && p2Act0 && !p2Act0.fainted) {
          this.battle.boost(physicsVerdict.foeBoosts as any, p2Act0, p1Act0 || p2Act0);
          const bTxt = formatBoostsCn(physicsVerdict.foeBoosts);
          if (bTxt) this.pushLog('status', `【战术能力压制】${this.displayName(p2Act0)} ${bTxt}！`);
        }
        if (physicsVerdict.fieldChange && DYNAMIC_FIELDS[physicsVerdict.fieldChange]) {
          this.field = DYNAMIC_FIELDS[physicsVerdict.fieldChange];
          this.pushLog('field', `【场地变动】战场环境已被改写为【${this.field.nameCn}】：${this.field.rules.join('；')}`);
          this.pushStep({
            kind: 'field',
            playerHp: p1Act0?.hp ?? 0,
            playerMaxHp: p1Act0?.maxhp ?? 1,
            opponentHp: p2Act0?.hp ?? 0,
            opponentMaxHp: p2Act0?.maxhp ?? 1,
            bannerText: `🌍 场地变动 → ${this.field.nameCn}！`,
            subText: this.field.rules.join('；'),
          });
        }
      }
    }

    const tempRestore = this.applyDoublesPreTurnModifiers(
      p1MovesBySlot,
      p2MovesBySlot,
      p1ZSlots,
      oppDoubles.usedZ,
    );

    const ok1 = this.battle.choose('p1', p1ChoiceStr);
    if (!ok1) this.battle.choose('p1', 'default');
    const ok2 = this.battle.choose('p2', oppDoubles.choice);
    if (!ok2) this.battle.choose('p2', 'default');

    tempRestore();

    const turnRawLogs = this.drainSimLogs();

    // Voluntary switch-in entry hooks
    for (let i = 0; i < p1.active.length; i++) {
      const cur = p1.active[i];
      if (cur && cur !== p1PreActive[i] && !cur.fainted) {
        const m = this.metaBySim.get(cur);
        if (m) {
          m.participated = true;
          m.firstTurnOnField = true;
        }
        this.applyEntryHooks(cur, p1, p2, this.getSideAuras(p1), true);
      }
    }
    for (let i = 0; i < p2.active.length; i++) {
      const cur = p2.active[i];
      if (cur && cur !== p2PreActive[i] && !cur.fainted) {
        const m = this.metaBySim.get(cur);
        if (m) m.firstTurnOnField = true;
        this.applyEntryHooks(cur, p2, p1, this.getSideAuras(p2), true);
      }
    }

    this.applyPostTurnModHooks(turnRawLogs, p1PreHps[0] ?? 0, p2PreHps[0] ?? 0, p1PreBoosts, p2PreBoosts);

    // Clear firstTurnOnField on slot 1 actives as well
    for (const side of [p1, p2]) {
      for (const act of side.active) {
        if (!act) continue;
        const meta = this.metaBySim.get(act);
        if (meta) meta.firstTurnOnField = false;
      }
    }

    // Handle opponent doubles force-switch automatically
    if (!this.battle.ended) {
      this.autoOpponentDoublesForceSwitch();
    }

    this.postTurnProcessing();
    return this.getSnapshot();
  }

  /** Apply pre-turn modifiers across ALL 4 active slots in 2v2 Doubles (field multipliers, auras, Z/Dynamax, DIY moves) */
  private applyDoublesPreTurnModifiers(
    p1MovesBySlot: (string | undefined)[],
    p2MovesBySlot: (string | undefined)[],
    p1ZSlots: Set<number>,
    p2UsedZ: boolean,
  ): () => void {
    const restores: (() => void)[] = [];
    const boostTemp = (mon: SimPokemon | undefined, factor: number, speedFactor = 1) => {
      if (!mon || mon.fainted) return;
      const origAtk = mon.storedStats.atk;
      const origSpa = mon.storedStats.spa;
      const origSpe = mon.storedStats.spe;
      mon.storedStats.atk = Math.round(origAtk * factor);
      mon.storedStats.spa = Math.round(origSpa * factor);
      mon.storedStats.spe = Math.round(origSpe * speedFactor);
      restores.push(() => {
        mon.storedStats.atk = origAtk;
        mon.storedStats.spa = origSpa;
        mon.storedStats.spe = origSpe;
      });
    };

    const boostDefTemp = (mon: SimPokemon | undefined, defFactor: number) => {
      if (!mon || mon.fainted || Math.abs(defFactor - 1) <= 0.01) return;
      const origDef = mon.storedStats.def;
      const origSpd = mon.storedStats.spd;
      mon.storedStats.def = Math.max(1, Math.round(origDef * defFactor));
      mon.storedStats.spd = Math.max(1, Math.round(origSpd * defFactor));
      restores.push(() => {
        mon.storedStats.def = origDef;
        mon.storedStats.spd = origSpd;
      });
    };

    const pairs: [Side, Side, (string | undefined)[], (s: number) => boolean][] = [
      [this.battle.p1, this.battle.p2, p1MovesBySlot, s => p1ZSlots.has(s)],
      [this.battle.p2, this.battle.p1, p2MovesBySlot, s => p2UsedZ && s === 0],
    ];

    for (const [ownSide, foeSide, moveIds, isZSlot] of pairs) {
      const auras = this.getSideAuras(ownSide);
      const anyFoe = foeSide.active.find(f => f && !f.fainted);
      for (let slot = 0; slot < ownSide.active.length; slot++) {
        const act = ownSide.active[slot];
        if (!act || act.fainted) continue;
        const meta = this.metaBySim.get(act);
        if (!meta) continue;

        const chosenMoveId = moveIds[slot];
        const chosenSlotIdx = chosenMoveId ? act.moveSlots.findIndex(ms => ms.id === chosenMoveId) : -1;
        this.applyActorMechanicPreTurnRules({
          act,
          meta,
          foe: anyFoe,
          chosenSlotIdx,
          isZ: isZSlot(slot),
          boostTemp,
          restores,
        });
        if (
          ownSide === this.battle.p1 &&
          this.turnTempFlags.p1Physics?.succeeded &&
          this.turnTempFlags.p1Physics.damageMultiplier &&
          this.turnTempFlags.p1Physics.damageMultiplier !== 1
        ) {
          boostTemp(act, this.turnTempFlags.p1Physics.damageMultiplier);
        }

        const diyMove = chosenMoveId ? meta.diyMovesByProxy?.[chosenMoveId] : undefined;
        const mv = chosenMoveId ? Dex.moves.get(chosenMoveId) : null;
        const effMoveType = diyMove?.type || mv?.type || 'Normal';
        const effMoveCat = diyMove?.category || mv?.category || 'Status';

        for (const aura of auras) {
          for (const h of aura.hooks) {
            if (h.type === 'entry_speed_x2_first_turn' && meta.firstTurnOnField) {
              boostTemp(act, 1, 2.0);
            } else if (h.type === 'odd_turn_priority_even_stun' && this.battle.turn % 2 === 1) {
              boostTemp(act, 1, 3.0);
            } else if (h.type === 'damage_multiplier_all' && h.value) {
              boostTemp(act, h.value, 1);
            } else if (h.type === 'low_hp_power_boost' && act.hp <= act.maxhp * 0.5) {
              boostTemp(act, h.value || 1.25, 1);
            } else if (h.type === 'switch_freeze_30_and_ice_boost' && effMoveCat !== 'Status' && effMoveType === 'Ice') {
              if (anyFoe && (anyFoe.status === 'frz' || anyFoe.storedStats.spe < act.storedStats.spe)) {
                boostTemp(act, h.value || 1.4, 1);
              }
            } else if (h.type === 'damage_reduction_flat') {
              const pct = Math.min(0.35, Math.max(0.05, h.value || 0.15));
              boostDefTemp(act, 1 / (1 - pct));
            } else if (h.type === 'entry_barrier_15' && meta.firstTurnOnField) {
              const pct = Math.min(0.35, Math.max(0.05, h.value || 0.15));
              boostDefTemp(act, 1 / (1 - pct));
            } else if (h.type === 'contact_power_boost' || h.type === 'stab_power_boost') {
              if (effMoveCat !== 'Status') {
                if (h.type === 'contact_power_boost' && (mv?.flags?.contact || effMoveCat === 'Physical')) {
                  boostTemp(act, h.value || 1.2, 1);
                } else if (
                  h.type === 'stab_power_boost' &&
                  (act.hasType(effMoveType) ||
                    act.species.types.includes(effMoveType as any) ||
                    meta.terastallized === effMoveType)
                ) {
                  boostTemp(act, h.value || 1.2, 1);
                }
              }
            }
          }
        }

        const fieldMult = this.field.typeMultipliers?.[effMoveType];
        if (fieldMult && fieldMult !== 1 && effMoveCat !== 'Status') {
          boostTemp(act, fieldMult, 1);
        }

        if (meta.diyAbility) {
          const ab = meta.diyAbility;
          if (ab.effectType === 'power_boost') boostTemp(act, ab.effectValue || 1.2, 1);
          else if (ab.effectType === 'stab_boost' && effMoveCat !== 'Status' && act.hasType(effMoveType)) {
            boostTemp(act, ab.effectValue || 1.25, 1);
          } else if (ab.effectType === 'speed_boost') boostTemp(act, 1, ab.effectValue || 1.3);
        }
        if (meta.diyItem) {
          const it = meta.diyItem;
          if (it.effectType === 'power_boost') boostTemp(act, it.effectValue || 1.2, 1);
          else if (it.effectType === 'speed_boost') boostTemp(act, 1, it.effectValue || 1.3);
        }

        if (diyMove && diyMove.category !== 'Status' && mv && anyFoe) {
          const proxyBp = Math.max(10, mv.basePower || 40);
          const targetBp = Math.max(10, diyMove.basePower || 80);
          const proxyStab = act.hasType(mv.type) ? 1.5 : 1;
          const diyStab = act.hasType(diyMove.type) || meta.terastallized === diyMove.type ? 1.5 : 1;
          const foeMeta = this.metaBySim.get(anyFoe);
          const foeTypes = foeMeta?.terastallized && foeMeta.terastallized !== 'Stellar' ? [foeMeta.terastallized] : anyFoe.types;
          const proxyEff = Math.max(0.25, getTypeEffectiveness(mv.type, foeTypes) || 1);
          const diyEff = getTypeEffectiveness(diyMove.type, foeTypes);
          const ratio = diyEff === 0 ? 0.01 : Math.min(6, Math.max(0.15, (targetBp / proxyBp) * (diyStab / proxyStab) * (diyEff / proxyEff)));
          const prioSpeed = (diyMove.priority || 0) > 0 ? 3.5 : (diyMove.priority || 0) < 0 ? 0.25 : 1;
          boostTemp(act, ratio, prioSpeed);
        }
      }
    }

    return () => {
      for (let i = restores.length - 1; i >= 0; i--) restores[i]();
    };
  }

  private toActiveMonView(mon: SimPokemon, slot: number, target?: SimPokemon): ActiveMonView {
    const meta = this.metaBySim.get(mon)!;
    const activeSlotIdx = mon.side ? mon.side.active.indexOf(mon) : -1;
    const reqMoves =
      activeSlotIdx >= 0
        ? ((mon.side.activeRequest as any)?.active?.[activeSlotIdx]?.moves as { id?: string; disabled?: boolean | string }[] | undefined)
        : undefined;
    const lockInfo = activeSlotIdx >= 0 && !mon.fainted ? this.getMonLockAndSemiState(mon) : { trapped: false };
    const targetMeta = target ? this.metaBySim.get(target) : undefined;
    const targetDefTypes = target
      ? (targetMeta?.terastallized && targetMeta.terastallized !== 'Stellar'
          ? [targetMeta.terastallized]
          : target.types)
      : undefined;
    const baseOrigTypes: string[] = (mon as any).baseTypes || mon.species.types || mon.types;
    const moves: MoveSlotView[] = mon.moveSlots.map((ms, idx) => {
      const diyMove = meta.diyMovesBySlot?.[idx] || meta.diyMovesByProxy?.[ms.id];
      const dexMove = this.battle.dex.moves.get(ms.id);
      const cnMove = store.movesById[ms.id];
      const moveType = diyMove?.type || dexMove.type;
      const moveCat = (diyMove?.category || dexMove.category) as 'Physical' | 'Special' | 'Status';
      const moveBp = diyMove ? diyMove.basePower : dexMove.basePower;
      const eff = moveBp > 0 && targetDefTypes ? getTypeEffectiveness(moveType, targetDefTypes) : undefined;
      const stab =
        moveBp > 0 &&
        (mon.types.includes(moveType) ||
          baseOrigTypes.includes(moveType) ||
          meta.terastallized === moveType);
      const displayMoveId = diyMove?.id || ms.id;
      let isMoveDisabled = false;
      if (lockInfo.lockedMoveState) {
        if (lockInfo.lockedMoveState.kind === 'recharge') {
          isMoveDisabled = true;
        } else {
          isMoveDisabled =
            ms.id !== lockInfo.lockedMoveState.moveId &&
            displayMoveId !== lockInfo.lockedMoveState.moveId;
        }
      } else {
        const matchedReq = reqMoves?.find(rm => rm.id === ms.id) ?? reqMoves?.[idx];
        const reqDis = Boolean(matchedReq?.disabled);
        const noPpDis = !this.config.allowNoPP && ms.pp <= 0;
        isMoveDisabled = Boolean(ms.disabled || reqDis || noPpDis);
      }
      return {
        id: displayMoveId,
        name: diyMove?.nameEn || dexMove.name,
        nameCn: diyMove?.nameCn || cnMove?.nameCn || dexMove.name,
        type: moveType,
        typeCn: TYPE_CN[moveType] || moveType,
        category: moveCat,
        categoryCn:
          diyMove
            ? (moveCat === 'Physical' ? '物理' : moveCat === 'Special' ? '特殊' : '变化')
            : cnMove?.categoryCn || dexMove.category,
        basePower: moveBp,
        accuracy: diyMove ? diyMove.accuracy : dexMove.accuracy,
        pp: ms.pp,
        maxpp: ms.maxpp,
        disabled: isMoveDisabled,
        effectiveness: eff,
        stab,
        descCn: diyMove ? `[DIY] ${diyMove.descCn}` : (cnMove?.descCn || dexMove.shortDesc || ''),
      };
    });

    return {
      slot,
      uid: meta.uid,
      owner: mon.side?.id === 'p1' ? meta.owner : undefined,
      ownerName: mon.side?.id === 'p1' ? meta.ownerName : undefined,
      speciesId: meta.isDiySpecies ? meta.source.speciesId : mon.species.id,
      speciesNum: meta.isDiySpecies ? (meta.source.speciesNum || 9001) : (mon.species.num || store.findSpecies(mon.species.id)?.num || 25),
      catchRate: resolveSpeciesCatchRate(
        meta.isDiySpecies ? meta.source.speciesId : mon.species.id,
        meta.diyBaseStats
          ? meta.diyBaseStats.hp +
              meta.diyBaseStats.atk +
              meta.diyBaseStats.def +
              meta.diyBaseStats.spa +
              meta.diyBaseStats.spd +
              meta.diyBaseStats.spe
          : undefined,
      ),
      nameCn: this.displayName(mon),
      nickname: meta.source.nickname,
      level: mon.level,
      gender: mon.gender || 'N',
      shiny: meta.source.shiny,
      types: [...mon.types],
      typesCn: mon.types.map(t => TYPE_CN[t] || t),
      hp: Math.max(0, mon.hp),
      maxHp: Math.max(1, mon.maxhp),
      hpPercent: Math.max(0, Math.min(100, Math.round((Math.max(0, mon.hp) / Math.max(1, mon.maxhp)) * 100))),
      fainted: mon.fainted || mon.hp <= 0,
      status: mon.fainted || mon.hp <= 0 ? '' : (mon.status ? STATUS_CN[mon.status] || mon.status : ''),
      statusCode: (mon.fainted || mon.hp <= 0 ? '' : (mon.status as PokemonInstance['status']) || ''),
      semiInvulnerable: lockInfo.semiInvulnerable,
      lockedMoveState: lockInfo.lockedMoveState,
      trapped: lockInfo.trapped || undefined,
      abilityId: meta.diyAbility?.id || mon.ability,
      abilityCn: meta.diyAbility?.nameCn || store.getAbilityCn(mon.ability),
      itemId: meta.diyItem?.id || mon.item || '',
      itemCn: meta.diyItem?.nameCn || (mon.item ? store.getItemCn(mon.item) : '无'),
      stats: {
        hp: mon.maxhp,
        atk: mon.storedStats.atk,
        def: mon.storedStats.def,
        spa: mon.storedStats.spa,
        spd: mon.storedStats.spd,
        spe: mon.storedStats.spe,
      },
      evs: {
        hp: meta.source.evs?.hp ?? 0,
        atk: meta.source.evs?.atk ?? 0,
        def: meta.source.evs?.def ?? 0,
        spa: meta.source.evs?.spa ?? 0,
        spd: meta.source.evs?.spd ?? 0,
        spe: meta.source.evs?.spe ?? 0,
      },
      boosts: { ...mon.boosts },
      isPartner: meta.source.isPartner,
      partnerTier:
        meta.source.isPartner && mon.side?.id === 'p1'
          ? getPartnerTierByCommandLevel(this.config.playerCommandLevel)
          : meta.source.partnerTier,
      bossKind: meta.source.bossKind,
      ballId: normalizePokeballId(meta.source.ballId || 'pokeball'),
      isMega: meta.isMega,
      isDynamax: meta.isDynamax,
      dynamaxTurnsLeft: meta.dynamaxTurnsLeft,
      terastallized: meta.terastallized,
      usedZMove: meta.usedZMove,
      happiness: meta.source.happiness,
      exp: meta.source.exp || 0,
      nextLevelExp: meta.source.nextLevelExp || Math.round(16 * mon.level + 0.6 * mon.level * mon.level),
      bondUsed: meta.bondUsed,
      canBondEvolve: (() => {
        if (
          mon.side?.id !== 'p1' ||
          meta.owner === 'ally' ||
          meta.bondUsed ||
          mon.fainted ||
          mon.hp <= 0 ||
          mon.hp > Math.ceil(mon.maxhp * 0.35) ||
          ((meta.source.happiness ?? 70) < 100 && !meta.source.isPartner)
        ) {
          return undefined;
        }
        const cand = getEvolutionCandidates(meta.source, this.bagItems).find(
          c =>
            !c.heldEverstone &&
            c.ready &&
            (c.methodKind === 'level' || c.methodKind === 'friendship' || c.methodKind === 'move'),
        );
        return cand ? { targetSpeciesId: cand.targetSpeciesId, targetNameCn: cand.targetNameCn } : undefined;
      })(),
      shieldStacks: meta.shieldStacks,
      shieldPhasesTriggered: meta.shieldPhasesTriggered,
      moves,
    };
  }

  public getSnapshot(): BattleSnapshot {
    const p1 = this.battle.p1;
    const p2 = this.battle.p2;
    const p1Act = p1.active.find(m => m && !m.fainted) || p1.active[0] || p1.pokemon[0];
    const p2Act = p2.active.find(m => m && !m.fainted) || p2.active[0] || p2.pokemon[0];
    const p1ActiveSlots = p1.active
      .filter((m): m is SimPokemon => Boolean(m))
      .map(m => this.toActiveMonView(m, p1.pokemon.indexOf(m), p2Act));
    const p2ActiveSlots = p2.active
      .filter((m): m is SimPokemon => Boolean(m))
      .map(m => this.toActiveMonView(m, p2.pokemon.indexOf(m), p1Act));
    const fsSlots = this.getAwaitingForceSwitchSlots();

    const weatherId = this.battle.field.weather;
    const terrainId = this.battle.field.terrain;

    return {
      battleId: this.battleId,
      kind: this.config.kind,
      format: this.effectiveFormat,
      turn: Math.max(1, this.battle.turn),
      ended: this.ended,
      winner: this.winner,
      awaitingForceSwitch: fsSlots.length > 0,
      awaitingForceSwitchSlots: fsSlots.length > 0 ? fsSlots : undefined,
      awaitingShiftSwitch:
        !this.ended && this.pendingShiftOffer
          ? { nextOpponentNameCn: this.pendingShiftOffer.nextOppNameCn }
          : undefined,
      field: this.field,
      weather: weatherId ? WEATHER_CN[this.battle.dex.conditions.get(weatherId).name] || weatherId : '晴朗',
      terrain: terrainId ? TERRAIN_CN[terrainId] || terrainId : '常规',
      playerName: this.config.playerName,
      playerVitality: this.playerVitality,
      playerMaxVitality: this.config.playerMaxVitality,
      playerMechanicsUsed: this.playerMechanicsUsed,
      playerMechanicsLimit: this.config.playerMechanicsLimit,
      playerAura: this.config.playerAura,
      allyName: this.isTagBattle ? this.config.allyName : undefined,
      allyTitle: this.isTagBattle ? this.config.allyTitle : undefined,
      allyAura: this.isTagBattle ? this.config.allyAura : undefined,
      allyAutoControl: this.isTagBattle ? this.allyAutoControl : undefined,
      lastAllyIntent: this.isTagBattle && this.lastAllyIntent ? this.lastAllyIntent : undefined,
      tagRejectionNote: this.config.tagRejectionNote || undefined,
      playerActive: this.toActiveMonView(p1Act, p1.pokemon.indexOf(p1Act), p2Act),
      playerActiveSlots: p1ActiveSlots,
      playerBench: p1.pokemon.map((m, i) => this.toActiveMonView(m, i, p2Act)),
      opponentName: this.config.opponentName,
      opponentTitle: this.config.opponentTitle,
      opponentTactic: this.config.opponentTactic,
      opponentStyle: this.config.opponentStyle,
      opponentStyleLabel: this.config.opponentStyleLabel,
      aiDifficulty: this.config.aiDifficulty,
      aiDifficultyLabel: BATTLE_AI_DIFFICULTY_META[this.config.aiDifficulty]?.label || this.config.aiDifficulty,
      difficultyMode: normalizeBattleDifficultyMode(this.config.difficultyMode),
      aiEngineId: battleAiRegistry.resolve(this.config.aiEngineId).id,
      aiEngineName: battleAiRegistry.resolve(this.config.aiEngineId).name,
      lastOpponentIntent: this.lastOpponentIntent || undefined,
      enemyTactics: this.enemyTactics.map(t => ({ ...t })),
      physicsRepeatCounts: { ...this.playerPhysicsPatternCounts },
      opponentMechanicsUsed: this.opponentMechanicsUsed,
      opponentMechanicsLimit: this.config.opponentMechanicsLimit,
      opponentAura: this.config.opponentAura,
      opponentBossAura: this.config.opponentBossAura,
      opponentActive: this.toActiveMonView(p2Act, p2.pokemon.indexOf(p2Act), p1Act),
      opponentActiveSlots: p2ActiveSlots,
      opponentBench: p2.pokemon.map((m, i) => this.toActiveMonView(m, i, p1Act)),
      canCatch: this.config.canCatch,
      canRun: this.config.canRun,
      targetInWater: detectTargetInWater({
        targetInWater: this.config.targetInWater,
        fieldId: this.field.id,
        locationName: this.config.locationName,
      }),
      isDarkOrCave: detectDarkOrCaveEnvironment({
        isDarkOrCave: this.config.isDarkOrCave,
        fieldId: this.field.id,
        locationName: this.config.locationName,
        timeOfDay: this.config.timeOfDay,
      }),
      bagItems: { ...this.bagItems },
      logs: this.logs.slice(-60),
      turnEvents: this.currentTurnSteps,
      damageReports: this.damageReports.slice(-24),
      lastSpeedComparison: this.lastSpeedComparison,
      summary: this.summary,
    };
  }
}

export const activeBattles = new Map<string, ModdedPokemonBattle>();
