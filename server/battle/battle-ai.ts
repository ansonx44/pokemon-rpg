import type { Battle, Pokemon as SimPokemon, Side } from '@pkmn/sim';
import type {
  AuraSpec,
  BattleAiDifficulty,
  BattleDifficultyMode,
  DynamicFieldSpec,
  PlayerBattleHabits,
  PokemonInstance,
  TrainerBattleStyleId,
} from '../../shared/types';
import { DYNAMIC_FIELDS, getTypeEffectiveness } from '../../shared/constants';
import { store } from '../data/store';

export interface AiMonMetaView {
  source: PokemonInstance;
  isMega: boolean;
  isDynamax: boolean;
  dynamaxTurnsLeft: number;
  terastallized: string;
  usedZMove: boolean;
  firstTurnOnField: boolean;
  firstHitDodged: boolean;
  reviveUsed: boolean;
  shieldStacks: number;
}

export interface ObservedMonIntel {
  revealedMoves: Set<string>;
  revealedAbility: boolean;
  revealedItem: boolean;
}

export interface BattleAiContext {
  battle: Battle;
  field: DynamicFieldSpec;
  difficulty: BattleAiDifficulty;
  difficultyMode?: BattleDifficultyMode;
  playerHabits?: PlayerBattleHabits | null;
  opponentTrainerId?: string;
  opponentStyle?: TrainerBattleStyleId;
  opponentPreferredMechanic?: 'mega' | 'zmove' | 'dynamax' | 'tera' | 'none';
  opponentSignatureMoves?: string[];
  playerAuras: AuraSpec[];
  opponentAuras: AuraSpec[];
  opponentMechanicsUsed: number;
  opponentMechanicsLimit: number;
  consecutiveSwitches: number;
  lastOpponentMoveId: string;
  getMeta: (mon: SimPokemon) => AiMonMetaView | undefined;
  canMegaEvolve: (mon: SimPokemon) => boolean;
  /** Strictly public/observed intel for player (p1) Pokémon — prevents peeking hidden moves/items/abilities */
  getObservedPlayerIntel: (mon: SimPokemon) => ObservedMonIntel;
}

export interface AiDecisionResult {
  choice: string;
  mechanic: 'none' | 'mega' | 'zmove' | 'dynamax' | 'tera';
  teraType?: string;
  intentNote: string;
}

interface DifficultyProfile {
  /** Gaussian-like random score jitter to create human/rookie imperfection */
  noise: number;
  /** Pure random pick chance (mostly for wild instinct) */
  randomPickChance: number;
  /** Whether AI may voluntarily switch on bad matchups */
  allowSwitch: boolean;
  /** Minimum net score edge required for a voluntary switch to beat best stay move */
  switchThreshold: number;
  /** Whether AI evaluates Mega / Z / Dynamax / Tera */
  allowMechanics: boolean;
  /** Willingness multiplier to trigger mechanics when beneficial */
  mechWillingness: number;
  /** Multiplier for status / setup / recovery / hazard move valuation */
  statusWeight: number;
  /** Lookahead depth: 0 = myopic damage only, 1 = threat-aware 1-ply, 2 = full 2-ply Expectiminimax */
  lookaheadDepth: 0 | 1 | 2;
  /** Whether AI evaluates full aura/shield/first-hit-dodge interactions */
  modAwareness: number; // 0..1
  /** Aggressive offense bias (favors direct heavy damage/disruption, dislikes passive healing/retreating) */
  aggressionBias: number;
  /** Crippling status / debuff / dirty tactics bias (favors Toxic/Paralyze/Burn/Confuse/Taunt/Knock Off + Hex/Venoshock punish) */
  debuffStatusBias: number;
  /** Rival adaptive counter-play weight reading PlayerBattleHabits */
  adaptiveHabitWeight: number;
}

const CONFUSION_AND_DISRUPT_MOVES = new Set([
  'confuseray',
  'supersonic',
  'swagger',
  'flatter',
  'sweetkiss',
  'teeterdance',
  'torment',
  'encore',
  'disable',
  'embargo',
  'healblock',
]);

const PHAZING_MOVES = new Set(['roar', 'whirlwind', 'dragontail', 'circlethrow']);
const HAZARD_CLEAR_MOVES = new Set(['rapidspin', 'defog', 'mortalspin', 'tidyup']);

const DIFFICULTY_PROFILES: Record<BattleAiDifficulty, DifficultyProfile> = {
  wild: {
    noise: 42,
    randomPickChance: 0.58,
    allowSwitch: false,
    switchThreshold: 999,
    allowMechanics: false,
    mechWillingness: 0,
    statusWeight: 0.12,
    lookaheadDepth: 0,
    modAwareness: 0,
    aggressionBias: 0,
    debuffStatusBias: 0,
    adaptiveHabitWeight: 0,
  },
  wild_elite: {
    noise: 6.5,
    randomPickChance: 0,
    allowSwitch: false,
    switchThreshold: 999,
    allowMechanics: true,
    mechWillingness: 0.85,
    statusWeight: 0.92,
    lookaheadDepth: 1,
    modAwareness: 0.82,
    aggressionBias: 14,
    debuffStatusBias: 10,
    adaptiveHabitWeight: 0,
  },
  casual: {
    noise: 26,
    randomPickChance: 0.15,
    allowSwitch: false,
    switchThreshold: 999,
    allowMechanics: true,
    mechWillingness: 0.3,
    statusWeight: 0.32,
    lookaheadDepth: 0,
    modAwareness: 0.22,
    aggressionBias: 0,
    debuffStatusBias: 0,
    adaptiveHabitWeight: 0,
  },
  regular: {
    noise: 15,
    randomPickChance: 0.04,
    allowSwitch: true,
    switchThreshold: 38,
    allowMechanics: true,
    mechWillingness: 0.5,
    statusWeight: 0.62,
    lookaheadDepth: 1,
    modAwareness: 0.48,
    aggressionBias: 2,
    debuffStatusBias: 0,
    adaptiveHabitWeight: 0,
  },
  villain_grunt: {
    noise: 14,
    randomPickChance: 0.02,
    allowSwitch: true,
    switchThreshold: 52,
    allowMechanics: false,
    mechWillingness: 0.2,
    statusWeight: 0.48,
    lookaheadDepth: 1,
    modAwareness: 0.52,
    aggressionBias: 24,
    debuffStatusBias: 6,
    adaptiveHabitWeight: 0,
  },
  villain_elite_grunt: {
    noise: 8.5,
    randomPickChance: 0,
    allowSwitch: true,
    switchThreshold: 30,
    allowMechanics: false,
    mechWillingness: 0,
    statusWeight: 1.02,
    lookaheadDepth: 1,
    modAwareness: 0.72,
    aggressionBias: 18,
    debuffStatusBias: 36,
    adaptiveHabitWeight: 0,
  },
  tactical: {
    noise: 9,
    randomPickChance: 0,
    allowSwitch: true,
    switchThreshold: 22,
    allowMechanics: true,
    mechWillingness: 0.72,
    statusWeight: 0.85,
    lookaheadDepth: 1,
    modAwareness: 0.72,
    aggressionBias: 4,
    debuffStatusBias: 4,
    adaptiveHabitWeight: 0,
  },
  gym: {
    noise: 3.6,
    randomPickChance: 0,
    allowSwitch: true,
    switchThreshold: 13,
    allowMechanics: true,
    mechWillingness: 0.92,
    statusWeight: 1.05,
    lookaheadDepth: 2,
    modAwareness: 0.92,
    aggressionBias: 6,
    debuffStatusBias: 6,
    adaptiveHabitWeight: 0,
  },
  villain_admin: {
    noise: 2.8,
    randomPickChance: 0,
    allowSwitch: true,
    switchThreshold: 10,
    allowMechanics: true,
    mechWillingness: 0.94,
    statusWeight: 1.08,
    lookaheadDepth: 2,
    modAwareness: 0.96,
    aggressionBias: 14,
    debuffStatusBias: 16,
    adaptiveHabitWeight: 0,
  },
  rival: {
    noise: 5,
    randomPickChance: 0,
    allowSwitch: true,
    switchThreshold: 14,
    allowMechanics: true,
    mechWillingness: 0.88,
    statusWeight: 0.95,
    lookaheadDepth: 2,
    modAwareness: 0.88,
    aggressionBias: 10,
    debuffStatusBias: 8,
    adaptiveHabitWeight: 1.0,
  },
  e4: {
    noise: 2.0,
    randomPickChance: 0,
    allowSwitch: true,
    switchThreshold: 8,
    allowMechanics: true,
    mechWillingness: 0.96,
    statusWeight: 1.1,
    lookaheadDepth: 2,
    modAwareness: 1.0,
    aggressionBias: 8,
    debuffStatusBias: 6,
    adaptiveHabitWeight: 0,
  },
  champion: {
    noise: 0.6,
    randomPickChance: 0,
    allowSwitch: true,
    switchThreshold: 5,
    allowMechanics: true,
    mechWillingness: 1.0,
    statusWeight: 1.15,
    lookaheadDepth: 2,
    modAwareness: 1.0,
    aggressionBias: 10,
    debuffStatusBias: 8,
    adaptiveHabitWeight: 0.25,
  },
};

function resolveEffectiveProfile(ctx: BattleAiContext): DifficultyProfile {
  let base: DifficultyProfile = { ...(DIFFICULTY_PROFILES[ctx.difficulty] || DIFFICULTY_PROFILES.tactical) };

  // Dynamic Rival Growth Curve: scales smoothly from rookie rival -> seasoned rival -> league master rival!
  // Exception: Nemona (`rival_paldea_nemona`) ALREADY possesses a true Champion-rank tactical brain even when sparring with her newly raised low-level team!
  if (ctx.difficulty === 'rival') {
    if (ctx.opponentTrainerId === 'rival_paldea_nemona') {
      base = {
        ...base,
        noise: 0.8,
        switchThreshold: 6,
        mechWillingness: 1.0,
        statusWeight: 1.14,
        lookaheadDepth: 2,
        modAwareness: 1.0,
        adaptiveHabitWeight: 1.2,
      };
    } else {
      const p2Mons = ctx.battle.p2.pokemon;
      const avgLv =
        p2Mons.length > 0 ? p2Mons.reduce((acc, m) => acc + (m?.level || 20), 0) / p2Mons.length : 25;
      const enc = ctx.playerHabits?.rivalEncounters || 0;
      const effectiveMaturity = avgLv + enc * 4;

      if (effectiveMaturity <= 20) {
        base = {
          ...base,
          noise: 13,
          switchThreshold: 28,
          mechWillingness: 0.6,
          statusWeight: 0.72,
          lookaheadDepth: 1,
          modAwareness: 0.58,
          adaptiveHabitWeight: 0.72,
        };
      } else if (effectiveMaturity <= 38) {
        base = {
          ...base,
          noise: 6.5,
          switchThreshold: 17,
          mechWillingness: 0.82,
          statusWeight: 0.9,
          lookaheadDepth: 1,
          modAwareness: 0.8,
          adaptiveHabitWeight: 0.92,
        };
      } else if (effectiveMaturity <= 56) {
        base = {
          ...base,
          noise: 2.9,
          switchThreshold: 10,
          mechWillingness: 0.94,
          statusWeight: 1.05,
          lookaheadDepth: 2,
          modAwareness: 0.95,
          adaptiveHabitWeight: 1.05,
        };
      } else {
        base = {
          ...base,
          noise: 1.0,
          switchThreshold: 6,
          mechWillingness: 1.0,
          statusWeight: 1.14,
          lookaheadDepth: 2,
          modAwareness: 1.0,
          adaptiveHabitWeight: 1.18,
        };
      }
    }
  }

  // Global 3-mode modulation: Easy / Normal / Hard
  const mode = ctx.difficultyMode || 'normal';
  if (mode === 'easy') {
    return {
      ...base,
      noise: base.noise * 1.65 + 9,
      randomPickChance: Math.min(0.68, base.randomPickChance + (ctx.difficulty === 'wild' ? 0.12 : 0.08)),
      switchThreshold: base.switchThreshold + 18,
      mechWillingness: base.mechWillingness * 0.75,
      lookaheadDepth: base.lookaheadDepth === 2 ? 1 : 0,
      modAwareness: Math.max(0, base.modAwareness - 0.2),
      debuffStatusBias: base.debuffStatusBias * 0.55,
      adaptiveHabitWeight: base.adaptiveHabitWeight * 0.45,
    };
  }
  if (mode === 'hard') {
    const isWildFamily = ctx.difficulty === 'wild' || ctx.difficulty === 'wild_elite';
    return {
      ...base,
      noise: Math.max(0.25, base.noise * 0.42),
      randomPickChance: ctx.difficulty === 'wild' ? 0.22 : 0,
      allowSwitch: isWildFamily ? false : true,
      switchThreshold: isWildFamily ? 999 : Math.max(4, base.switchThreshold - 5),
      mechWillingness: Math.min(1.15, base.mechWillingness * 1.1 + 0.05),
      lookaheadDepth: ctx.difficulty === 'wild' ? 0 : base.lookaheadDepth === 0 ? 1 : 2,
      modAwareness: Math.min(1, base.modAwareness + 0.22),
      aggressionBias: base.aggressionBias + 4,
      debuffStatusBias: base.debuffStatusBias * 1.15,
      adaptiveHabitWeight: base.adaptiveHabitWeight * 1.25,
    };
  }
  return base;
}

interface AnalyzedPlayerHabits {
  ready: boolean;
  likesSetup: boolean;
  likesSwitch: boolean;
  likesHazardStatus: boolean;
  likesEarlyMechanic: boolean;
  likesPriority: boolean;
  favoriteAttackTypes: string[];
}

function analyzePlayerHabits(habits?: PlayerBattleHabits | null): AnalyzedPlayerHabits {
  if (!habits || habits.totalTurns < 3) {
    return {
      ready: false,
      likesSetup: false,
      likesSwitch: false,
      likesHazardStatus: false,
      likesEarlyMechanic: false,
      likesPriority: false,
      favoriteAttackTypes: [],
    };
  }
  const turns = Math.max(1, habits.totalTurns);
  const battles = Math.max(1, habits.battlesRecorded || 1);
  const typeEntries = Object.entries(habits.moveTypeCounts || {}).filter(([, c]) => c > 0);
  const totalTypedMoves = typeEntries.reduce((s, [, c]) => s + c, 0);
  const favoriteAttackTypes =
    totalTypedMoves >= 3
      ? typeEntries
          .sort((a, b) => b[1] - a[1])
          .filter(([, count], idx) => idx < 2 && count / totalTypedMoves >= 0.24)
          .map(([t]) => t)
      : [];

  return {
    ready: true,
    likesSetup: habits.setupCount / turns >= 0.14 || habits.setupCount >= 3,
    likesSwitch: habits.switchCount / turns >= 0.15 || habits.switchCount >= 4,
    likesHazardStatus: habits.hazardStatusCount / turns >= 0.16 || habits.hazardStatusCount >= 4,
    likesEarlyMechanic: habits.earlyMechanicCount / battles >= 0.34 || habits.earlyMechanicCount >= 2,
    likesPriority: habits.priorityMoveCount / turns >= 0.22,
    favoriteAttackTypes,
  };
}

function stageMult(stage: number): number {
  const s = Math.max(-6, Math.min(6, stage || 0));
  return s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
}

/**
 * Return the ability visible to the opponent AI without cheating:
 * - Own team (p2): always known.
 * - Player team (p1): only known if already revealed in battle; otherwise for tactical+ AI,
 *   if the official species has a SINGLE possible standard ability (e.g. Latios -> Levitate),
 *   infer by public Pokedex common knowledge (still fooled by unrevealed illegal abilities!).
 */
function getKnownAbility(ctx: BattleAiContext, mon: SimPokemon): string {
  if (mon.side.id === 'p2') return (mon.ability || '').toLowerCase();
  const intel = ctx.getObservedPlayerIntel(mon);
  if (intel.revealedAbility) return (mon.ability || '').toLowerCase();

  const profile = resolveEffectiveProfile(ctx);
  if (profile.modAwareness >= 0.7) {
    const sp = ctx.battle.dex.species.get(mon.species.id);
    if (sp?.exists && sp.abilities) {
      const a0 = sp.abilities['0'];
      const hasAlt = Boolean(sp.abilities['1'] || sp.abilities['H'] || sp.abilities['S']);
      if (a0 && !hasAlt) {
        return ctx.battle.dex.toID(a0);
      }
    }
  }
  return '';
}

/**
 * Return the held item visible to the opponent AI without cheating:
 * - Own team (p2): always known.
 * - Player team (p1): ONLY known after the item is revealed in battle (e.g. Life Orb recoil, Leftovers, Focus Sash).
 */
function getKnownItem(ctx: BattleAiContext, mon: SimPokemon): string {
  if (mon.side.id === 'p2') return (mon.item || '').toLowerCase();
  const intel = ctx.getObservedPlayerIntel(mon);
  return intel.revealedItem ? (mon.item || '').toLowerCase() : '';
}

/**
 * Build the threat move pool the AI believes `attacker` might have:
 * - Own team (p2): exact non-disabled moveSlots.
 * - Player team (p1): ONLY moves actually revealed so far, PLUS generic public-Pokedex STAB assumptions
 *   (`__assumed_<Type>_<Physical|Special>`) when fewer than 4 moves have been seen. Never peeks unrevealed coverage/status moves!
 */
function getThreatMoveIds(ctx: BattleAiContext, attacker: SimPokemon): string[] {
  if (attacker.side.id === 'p2') {
    return attacker.moveSlots.filter(s => s && !s.disabled).map(s => s.id);
  }
  const intel = ctx.getObservedPlayerIntel(attacker);
  const revealed = Array.from(intel.revealedMoves);
  if (revealed.length >= 4) return revealed;

  const pool = [...revealed];
  const sp = ctx.battle.dex.species.get(attacker.species.id);
  const baseAtk = sp?.baseStats?.atk ?? 80;
  const baseSpa = sp?.baseStats?.spa ?? 80;
  const primaryCat: 'Physical' | 'Special' = baseAtk >= baseSpa ? 'Physical' : 'Special';
  const effTypes = getEffectiveTypes(attacker, ctx.getMeta(attacker));

  for (const t of effTypes) {
    const alreadyHasTypeAttack = revealed.some(id => {
      const m = ctx.battle.dex.moves.get(id);
      return m.exists && m.category !== 'Status' && m.type === t;
    });
    if (!alreadyHasTypeAttack) {
      pool.push(`__assumed_${t}_${primaryCat}`);
    }
  }
  return pool;
}

interface SyntheticMoveView {
  exists: boolean;
  id: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  basePower: number;
  accuracy: number | true;
  priority: number;
  flags: Record<string, number | undefined>;
  ohko?: boolean | string;
  multihit?: number | number[];
  secondary?: any;
  secondaries?: any;
  recoil?: number[];
  willCrit?: boolean;
  drain?: number[];
  selfdestruct?: string | boolean;
}

function resolveMoveForEstimate(ctx: BattleAiContext, moveId: string): SyntheticMoveView {
  if (moveId.startsWith('__assumed_')) {
    const [, type = 'Normal', cat = 'Physical'] = moveId.split('_').filter(Boolean);
    return {
      exists: true,
      id: moveId,
      type,
      category: cat === 'Special' ? 'Special' : 'Physical',
      basePower: 85,
      accuracy: 100,
      priority: 0,
      flags: {},
    };
  }
  return ctx.battle.dex.moves.get(moveId) as unknown as SyntheticMoveView;
}

function getEffectiveTypes(mon: SimPokemon, meta?: AiMonMetaView, overrideTera?: string): string[] {
  const tera = overrideTera || meta?.terastallized || '';
  if (tera && tera !== 'Stellar') return [tera];
  return [...mon.types];
}

function hasAuraHook(auras: AuraSpec[], type: string): boolean {
  return auras.some(a => a.hooks.some(h => h.type === type));
}

function getAuraDamageMult(auras: AuraSpec[]): number {
  let m = 1;
  for (const a of auras) {
    for (const h of a.hooks) {
      if (h.type === 'damage_multiplier_all' && h.value) m *= h.value;
    }
  }
  return m;
}

const PROTECT_MOVES = new Set([
  'protect', 'detect', 'kingsshield', 'spikyshield', 'banefulbunker', 'obstruct', 'silktrap', 'burningbulwark', 'endure', 'maxguard',
]);

const RECOVERY_MOVES = new Set([
  'recover', 'roost', 'slackoff', 'softboiled', 'milkdrink', 'moonlight', 'morningsun', 'synthesis',
  'shoreup', 'healorder', 'strengthsap', 'rest', 'wish', 'lifedew', 'floralhealing', 'junglehealing',
]);

const PIVOT_MOVES = new Set([
  'uturn', 'voltswitch', 'flipturn', 'partingshot', 'teleport', 'chillyreception', 'shedtail', 'batonpass',
]);

const HAZARD_MOVES = new Set(['stealthrock', 'spikes', 'toxicspikes', 'stickyweb', 'stoneaxe', 'ceaselessedge']);

const SCREEN_MOVES = new Set(['reflect', 'lightscreen', 'auroraveil']);
const WEATHER_SET_MOVES: Record<string, string> = {
  raindance: 'raindance',
  sunnyday: 'sunnyday',
  sandstorm: 'sandstorm',
  snowscape: 'snow',
  hail: 'hail',
};
const TERRAIN_SET_MOVES: Record<string, string> = {
  electricterrain: 'electricterrain',
  grassyterrain: 'grassyterrain',
  psychicterrain: 'psychicterrain',
  mistyterrain: 'mistyterrain',
};

const DYNAMIC_FIELD_TYPE_MULT: Record<string, Record<string, number>> = {
  wind_valley: { Flying: 1.2 },
  ice_rink: { Ice: 1.2 },
  flooded_cave: { Water: 1.2, Electric: 1.2, Fire: 0.85 },
  volcanic_crater: { Fire: 1.25, Water: 0.8 },
  ancient_ruins: { Psychic: 1.15, Dragon: 1.15 },
  urban_street: { Normal: 1.1, Steel: 1.1 },
};

export interface DamageEstimate {
  moveId: string;
  moveType: string;
  category: 'Physical' | 'Special' | 'Status';
  expectedDamage: number;
  expectedPct: number; // % of defender's current maxHP (0..200+)
  expectedCurrentHpPct: number; // % of defender's CURRENT HP (0..300+)
  maxDamage: number;
  koChance: number; // 0..1
  effectiveness: number;
  effectivePriority: number;
  accuracy: number; // 0..1
  blockedByFirstHitDodge: boolean;
}

export interface DamageWhatIfOptions {
  overrideAttackerTera?: string;
  overrideDefenderTera?: string;
  assumeAttackerMega?: boolean;
  assumeAttackerDynamax?: boolean;
  assumeAttackerZ?: boolean;
  assumeDefenderDynamax?: boolean;
  attackerAtkStageDelta?: number;
  attackerSpaStageDelta?: number;
  ignoreFirstHitDodge?: boolean;
  modAwareness?: number;
}

export function estimateEffectiveSpeed(
  ctx: BattleAiContext,
  mon: SimPokemon,
  sideAuras: AuraSpec[],
  opts?: { assumeMega?: boolean; overrideSpeStage?: number },
): number {
  const meta = ctx.getMeta(mon);
  let spe = mon.storedStats.spe || 60;
  if (opts?.assumeMega) spe = Math.round(spe * 1.15);
  const stage = opts?.overrideSpeStage ?? mon.boosts.spe ?? 0;
  spe *= stageMult(stage);

  const ab = getKnownAbility(ctx, mon);
  const item = getKnownItem(ctx, mon);
  const weather = (ctx.battle.field.weather || '').toLowerCase();

  if (mon.status === 'par' && ab !== 'quickfeet') spe *= 0.5;
  if (ab === 'quickfeet' && mon.status) spe *= 1.5;
  if (item === 'choicescarf') spe *= 1.5;
  if (item === 'ironball' || item === 'machobrace') spe *= 0.5;

  if (ab === 'chlorophyll' && (weather.includes('sun') || weather === 'desolateland')) spe *= 2;
  if (ab === 'swiftswim' && (weather.includes('rain') || weather === 'primordialsea')) spe *= 2;
  if (ab === 'sandrush' && weather === 'sandstorm') spe *= 2;
  if (ab === 'slushrush' && (weather === 'hail' || weather === 'snow')) spe *= 2;
  if (ab === 'surgesurfer' && ctx.battle.field.terrain === 'electricterrain') spe *= 2;
  if (mon.side.sideConditions?.['tailwind']) spe *= 2;

  // Aura speed hooks
  if (meta?.firstTurnOnField && hasAuraHook(sideAuras, 'entry_speed_x2_first_turn')) {
    spe *= 2.0;
  }
  if (ctx.battle.turn % 2 === 1 && hasAuraHook(sideAuras, 'odd_turn_priority_even_stun')) {
    spe *= 3.0;
  }
  return Math.max(1, Math.round(spe));
}

export function getEffectivePriority(
  ctx: BattleAiContext,
  attacker: SimPokemon,
  moveId: string,
): number {
  const mv = resolveMoveForEstimate(ctx, moveId);
  let prio = mv.priority || 0;
  const ab = getKnownAbility(ctx, attacker);
  if (ab === 'prankster' && mv.category === 'Status') prio += 1;
  if (ab === 'galewings' && mv.type === 'Flying' && attacker.hp >= attacker.maxhp) prio += 1;
  if (ab === 'triage' && (mv.flags?.heal || RECOVERY_MOVES.has(mv.id))) prio += 3;
  return prio;
}

/**
 * High-accuracy, zero-side-effect damage & KO estimator aligned with ModdedPokemonBattle (Gen9 + mods).
 */
export function estimateMoveDamage(
  ctx: BattleAiContext,
  attacker: SimPokemon,
  defender: SimPokemon,
  moveId: string,
  atkAuras: AuraSpec[],
  defAuras: AuraSpec[],
  opts?: DamageWhatIfOptions,
): DamageEstimate {
  const mv = resolveMoveForEstimate(ctx, moveId);
  const prio = getEffectivePriority(ctx, attacker, moveId);
  const accRaw = mv.accuracy === true ? 100 : Math.max(1, Math.min(100, Number(mv.accuracy) || 100));
  const atkAb = getKnownAbility(ctx, attacker);
  const defAb = getKnownAbility(ctx, defender);
  const atkItem = getKnownItem(ctx, attacker);
  const defItem = getKnownItem(ctx, defender);
  const atkMeta = ctx.getMeta(attacker);
  const defMeta = ctx.getMeta(defender);
  const modAw = opts?.modAwareness ?? 1;

  const accuracy = atkAb === 'noguard' || defAb === 'noguard'
    ? 1
    : Math.min(1, (accRaw / 100) * (atkAb === 'compoundeyes' ? 1.3 : atkAb === 'hustle' && mv.category === 'Physical' ? 0.8 : 1));

  if (!mv.exists || mv.category === 'Status') {
    return {
      moveId: mv.id || moveId,
      moveType: mv.type || 'Normal',
      category: 'Status',
      expectedDamage: 0,
      expectedPct: 0,
      expectedCurrentHpPct: 0,
      maxDamage: 0,
      koChance: 0,
      effectiveness: 1,
      effectivePriority: prio,
      accuracy,
      blockedByFirstHitDodge: false,
    };
  }

  // Determine effective move type (Aerilate/Pixilate/Refrigerate/Galvanize/Normalize)
  let moveType = mv.type;
  let ateBoost = 1;
  if (moveType === 'Normal') {
    if (atkAb === 'pixilate') { moveType = 'Fairy'; ateBoost = 1.2; }
    else if (atkAb === 'aerilate') { moveType = 'Flying'; ateBoost = 1.2; }
    else if (atkAb === 'refrigerate') { moveType = 'Ice'; ateBoost = 1.2; }
    else if (atkAb === 'galvanize') { moveType = 'Electric'; ateBoost = 1.2; }
  }
  if (atkAb === 'normalize') { moveType = 'Normal'; ateBoost = 1.2; }

  const defTypes = getEffectiveTypes(defender, defMeta, opts?.overrideDefenderTera);
  let eff = getTypeEffectiveness(moveType, defTypes);

  // Scrappy / Mind's Eye lets Normal/Fighting hit Ghost
  if (eff === 0 && (atkAb === 'scrappy' || atkAb === 'mindseye') && (moveType === 'Normal' || moveType === 'Fighting') && defTypes.includes('Ghost')) {
    eff = getTypeEffectiveness(moveType, defTypes.filter(t => t !== 'Ghost'));
  }

  // Ability-based immunities (unless Mold Breaker / Teravolt / Turboblaze / Mycelium Might)
  const ignoresDefAb = atkAb === 'moldbreaker' || atkAb === 'teravolt' || atkAb === 'turboblaze';
  if (!ignoresDefAb && eff > 0) {
    if ((defAb === 'levitate' || defAb === 'eartheater') && moveType === 'Ground') eff = 0;
    if ((defAb === 'flashfire' || defAb === 'wellbakedbody') && moveType === 'Fire') eff = 0;
    if ((defAb === 'waterabsorb' || defAb === 'stormdrain' || defAb === 'dryskin') && moveType === 'Water') eff = 0;
    if ((defAb === 'voltabsorb' || defAb === 'lightningrod' || defAb === 'motordrive') && moveType === 'Electric') eff = 0;
    if (defAb === 'sapsipper' && moveType === 'Grass') eff = 0;
    if (defAb === 'soundproof' && mv.flags?.sound) eff = 0;
    if (defAb === 'bulletproof' && mv.flags?.bullet) eff = 0;
    if (defAb === 'wonderguard' && eff < 2) eff = 0;
    if (defAb === 'dazzling' || defAb === 'queenlymajesty' || defAb === 'armortail') {
      if (prio > 0) eff = 0;
    }
    if (ctx.battle.field.terrain === 'psychicterrain' && prio > 0 && !defTypes.includes('Flying') && defAb !== 'levitate') {
      eff = 0;
    }
  }

  const defMaxHp = Math.max(1, opts?.assumeDefenderDynamax && !defMeta?.isDynamax ? defender.maxhp * 2 : defender.maxhp);
  const defCurHp = Math.max(1, opts?.assumeDefenderDynamax && !defMeta?.isDynamax ? defender.hp * 2 : defender.hp);

  // First-hit dodge aura check (e.g. Ash / Pikachu first hit dodge)
  const blockedByFirstHitDodge = modAw > 0.5 && !opts?.ignoreFirstHitDodge && !defMeta?.firstHitDodged && hasAuraHook(defAuras, 'first_hit_dodge');

  if (eff === 0) {
    return {
      moveId: mv.id,
      moveType,
      category: mv.category as 'Physical' | 'Special',
      expectedDamage: 0,
      expectedPct: 0,
      expectedCurrentHpPct: 0,
      maxDamage: 0,
      koChance: 0,
      effectiveness: 0,
      effectivePriority: prio,
      accuracy,
      blockedByFirstHitDodge,
    };
  }

  // Fixed-damage & special damage moves
  let baseDamage = 0;
  let fixedMove = false;
  if (mv.id === 'seismictoss' || mv.id === 'nightshade') {
    baseDamage = attacker.level;
    fixedMove = true;
  } else if (mv.id === 'superfang' || mv.id === 'naturesmadness' || mv.id === 'ruination') {
    baseDamage = Math.max(1, Math.floor(defCurHp / 2));
    fixedMove = true;
  } else if (mv.id === 'endeavor') {
    baseDamage = Math.max(0, defCurHp - attacker.hp);
    fixedMove = true;
  } else if (mv.ohko) {
    baseDamage = defCurHp;
    fixedMove = true;
  } else if (mv.id === 'counter' || mv.id === 'mirrorcoat' || mv.id === 'metalburst') {
    // Handled specially by status/counter tactical bonus; base direct damage is 0 unless predicted
    return {
      moveId: mv.id,
      moveType,
      category: mv.category as 'Physical' | 'Special',
      expectedDamage: 0,
      expectedPct: 0,
      expectedCurrentHpPct: 0,
      maxDamage: 0,
      koChance: 0,
      effectiveness: eff,
      effectivePriority: prio,
      accuracy,
      blockedByFirstHitDodge,
    };
  }

  let avgDamage: number;
  let maxDamage: number;

  if (fixedMove) {
    avgDamage = baseDamage;
    maxDamage = baseDamage;
  } else {
    let power = mv.basePower || 0;
    if (power <= 0) {
      // Dynamic power moves approximations
      if (mv.id === 'lowkick' || mv.id === 'grassknot') power = 80;
      else if (mv.id === 'gyroball' || mv.id === 'electroball') power = 85;
      else if (mv.id === 'heavyslam' || mv.id === 'heatcrash') power = 85;
      else if (mv.id === 'return' || mv.id === 'frustration') power = 100;
      else if (mv.id === 'eruption' || mv.id === 'waterspout' || mv.id === 'dragonenergy') {
        power = Math.max(1, Math.round(150 * (attacker.hp / Math.max(1, attacker.maxhp))));
      } else if (mv.id === 'storedpower' || mv.id === 'powertrip') {
        const totalPos = Object.values(attacker.boosts).reduce((acc, b) => acc + Math.max(0, b || 0), 0);
        power = 20 + totalPos * 20;
      } else if (mv.id === 'flail' || mv.id === 'reversal') {
        const r = attacker.hp / Math.max(1, attacker.maxhp);
        power = r < 0.05 ? 200 : r < 0.12 ? 150 : r < 0.25 ? 100 : r < 0.4 ? 80 : 40;
      } else {
        power = 65;
      }
    }

    // Move-specific power conditions
    if (mv.id === 'facade' && attacker.status) power *= 2;
    if (mv.id === 'retaliate' && Boolean((attacker.side as any).faintedLastTurn)) power *= 2;
    if (mv.id === 'venoshock' && (defender.status === 'psn' || defender.status === 'tox')) power *= 2;
    if (mv.id === 'hex' && defender.status) power *= 2;
    if (mv.id === 'brine' && defCurHp * 2 <= defMaxHp) power *= 2;
    if (mv.id === 'acrobatics' && !atkItem) power *= 2;
    if (mv.id === 'knockoff' && defItem) power *= 1.5;

    // Multi-hit multiplier
    let hitCount = 1;
    if (Array.isArray(mv.multihit)) {
      hitCount = atkAb === 'skilllink' ? mv.multihit[1] : (mv.multihit[0] + mv.multihit[1]) / 2;
    } else if (typeof mv.multihit === 'number') {
      hitCount = mv.multihit;
    }

    // Power-boosting abilities
    power *= ateBoost;
    if (atkAb === 'technician' && power <= 60) power *= 1.5;
    if (atkAb === 'sheerforce' && (mv.secondary || mv.secondaries)) power *= 1.3;
    if (atkAb === 'toughclaws' && mv.flags?.contact) power *= 1.3;
    if (atkAb === 'ironfist' && mv.flags?.punch) power *= 1.2;
    if (atkAb === 'strongjaw' && mv.flags?.bite) power *= 1.5;
    if (atkAb === 'megalauncher' && mv.flags?.pulse) power *= 1.5;
    if (atkAb === 'sharpness' && mv.flags?.slicing) power *= 1.5;
    if (atkAb === 'reckless' && mv.recoil) power *= 1.2;
    if (atkAb === 'overgrow' && moveType === 'Grass' && attacker.hp * 3 <= attacker.maxhp) power *= 1.5;
    if (atkAb === 'blaze' && moveType === 'Fire' && attacker.hp * 3 <= attacker.maxhp) power *= 1.5;
    if (atkAb === 'torrent' && moveType === 'Water' && attacker.hp * 3 <= attacker.maxhp) power *= 1.5;
    if (atkAb === 'swarm' && moveType === 'Bug' && attacker.hp * 3 <= attacker.maxhp) power *= 1.5;

    // Physical vs Special stat selection
    const isSpec = mv.category === 'Special';
    let atkStat: number;
    let defStat: number;
    const atkStageBonus = isSpec ? (opts?.attackerSpaStageDelta || 0) : (opts?.attackerAtkStageDelta || 0);
    const atkUnaware = defAb === 'unaware' && !ignoresDefAb;
    const defUnaware = atkAb === 'unaware';

    if (mv.id === 'bodypress') {
      atkStat = attacker.storedStats.def * (atkUnaware ? 1 : stageMult(attacker.boosts.def));
      defStat = defender.storedStats.def * (defUnaware ? 1 : stageMult(defender.boosts.def));
    } else if (mv.id === 'foulplay') {
      atkStat = defender.storedStats.atk * (atkUnaware ? 1 : stageMult(defender.boosts.atk));
      defStat = defender.storedStats.def * (defUnaware ? 1 : stageMult(defender.boosts.def));
    } else if (mv.id === 'psyshock' || mv.id === 'psystrike' || mv.id === 'secretsword') {
      atkStat = attacker.storedStats.spa * (atkUnaware ? 1 : stageMult((attacker.boosts.spa || 0) + atkStageBonus));
      defStat = defender.storedStats.def * (defUnaware ? 1 : stageMult(defender.boosts.def));
    } else {
      atkStat = (isSpec ? attacker.storedStats.spa : attacker.storedStats.atk) *
        (atkUnaware ? 1 : stageMult((isSpec ? attacker.boosts.spa : attacker.boosts.atk) + atkStageBonus));
      defStat = (isSpec ? defender.storedStats.spd : defender.storedStats.def) *
        (defUnaware ? 1 : stageMult(isSpec ? defender.boosts.spd : defender.boosts.def));
    }

    if (opts?.assumeAttackerMega) atkStat *= 1.2;

    // Stat-modifying abilities & items
    if (!isSpec) {
      if (atkAb === 'hugepower' || atkAb === 'purepower') atkStat *= 2;
      if (atkAb === 'hustle') atkStat *= 1.5;
      if (atkAb === 'guts' && attacker.status) atkStat *= 1.5;
      if (atkItem === 'choiceband') atkStat *= 1.5;
      if (!ignoresDefAb && defAb === 'furcoat') defStat *= 2;
    } else {
      if (atkItem === 'choicespecs') atkStat *= 1.5;
      if (defItem === 'assaultvest') defStat *= 1.5;
      if (!ignoresDefAb && defAb === 'icescales') defStat *= 2;
    }
    if (defItem === 'eviolite') defStat *= 1.5;

    // Weather defense boosts
    const weather = (ctx.battle.field.weather || '').toLowerCase();
    if (isSpec && weather === 'sandstorm' && defTypes.includes('Rock')) defStat *= 1.5;
    if (!isSpec && (weather === 'snow' || weather === 'hail') && defTypes.includes('Ice')) defStat *= 1.5;

    const raw = Math.floor((((2 * attacker.level) / 5 + 2) * power * (Math.max(1, atkStat) / Math.max(1, defStat))) / 50) + 2;

    // Multiplier chain
    let mult = eff;

    // STAB + Tera STAB
    const origTypes = attacker.types || [];
    const atkTera = opts?.overrideAttackerTera || atkMeta?.terastallized || '';
    const hasOrigStab = origTypes.includes(moveType);
    const hasTeraStab = Boolean(atkTera && (atkTera === moveType || atkTera === 'Stellar'));
    if (hasOrigStab && hasTeraStab && atkTera !== 'Stellar') {
      mult *= atkAb === 'adaptability' ? 2.25 : 2.0;
    } else if (hasOrigStab || hasTeraStab) {
      mult *= atkAb === 'adaptability' ? 2.0 : 1.5;
    }

    // Burn penalty
    if (!isSpec && attacker.status === 'brn' && atkAb !== 'guts' && mv.id !== 'facade') {
      mult *= 0.5;
    }

    // Weather offensive multipliers
    if (weather.includes('sun') || weather === 'desolateland') {
      if (moveType === 'Fire') mult *= 1.5;
      if (moveType === 'Water') mult *= weather === 'desolateland' ? 0 : 0.5;
    } else if (weather.includes('rain') || weather === 'primordialsea') {
      if (moveType === 'Water') mult *= 1.5;
      if (moveType === 'Fire') mult *= weather === 'primordialsea' ? 0 : 0.5;
    }

    // Terrain multipliers
    const terrain = (ctx.battle.field.terrain || '').toLowerCase();
    const atkGrounded = !origTypes.includes('Flying') && atkAb !== 'levitate';
    const defGrounded = !defTypes.includes('Flying') && defAb !== 'levitate';
    if (terrain === 'electricterrain' && atkGrounded && moveType === 'Electric') mult *= 1.3;
    if (terrain === 'grassyterrain' && atkGrounded && moveType === 'Grass') mult *= 1.3;
    if (terrain === 'psychicterrain' && atkGrounded && moveType === 'Psychic') mult *= 1.3;
    if (terrain === 'mistyterrain' && defGrounded && moveType === 'Dragon') mult *= 0.5;

    // Screens
    if (!isSpec && defender.side.sideConditions?.['reflect'] && !mv.willCrit) mult *= 0.5;
    if (isSpec && defender.side.sideConditions?.['lightscreen'] && !mv.willCrit) mult *= 0.5;
    if (defender.side.sideConditions?.['auroraveil'] && !mv.willCrit) mult *= 0.5;

    // Offensive items
    if (atkItem === 'lifeorb') mult *= 1.3;
    if (atkItem === 'expertbelt' && eff >= 2) mult *= 1.2;
    if (atkItem === 'muscleband' && !isSpec) mult *= 1.1;
    if (atkItem === 'wiseglasses' && isSpec) mult *= 1.1;

    // Defensive abilities
    if (!ignoresDefAb) {
      if (defAb === 'thickfat' && (moveType === 'Fire' || moveType === 'Ice')) mult *= 0.5;
      if ((defAb === 'filter' || defAb === 'solidrock' || defAb === 'prismarmor') && eff >= 2) mult *= 0.75;
      if ((defAb === 'multiscale' || defAb === 'shadowshield') && defender.hp >= defender.maxhp) mult *= 0.5;
      if (defAb === 'purifyingsalt' && moveType === 'Ghost') mult *= 0.5;
      if (defAb === 'fluffy') {
        if (mv.flags?.contact) mult *= 0.5;
        if (moveType === 'Fire') mult *= 2.0;
      }
      if (defAb === 'dryskin' && moveType === 'Fire') mult *= 1.25;
    }
    if (atkAb === 'tintedlens' && eff < 1) mult *= 2.0;
    if (mv.willCrit) mult *= 1.5;

    // Mod multipliers (scaled by modAwareness so low-tier AI ignores subtleties while Gym/E4/Champ accounts for everything)
    if (modAw > 0) {
      // Dynamic field type boosts/nerfs aligned with DYNAMIC_FIELDS
      const fieldTypeMult = (DYNAMIC_FIELDS[ctx.field.id]?.typeMultipliers || DYNAMIC_FIELD_TYPE_MULT[ctx.field.id])?.[moveType];
      if (fieldTypeMult && fieldTypeMult !== 1) {
        mult *= 1 + (fieldTypeMult - 1) * modAw;
      }
      if (ctx.field.id === 'ancient_ruins' && defTypes.includes('Ghost') && eff < 2) {
        mult *= 1 - 0.1 * modAw;
      }

      // Aura offensive multiplier
      const auraOff = getAuraDamageMult(atkAuras);
      if (auraOff !== 1) mult *= 1 + (auraOff - 1) * modAw;

      // Aura super-effective damage reduction (e.g., Cynthia's -30%)
      if (eff >= 2 && hasAuraHook(defAuras, 'super_effective_dmg_reduction')) {
        mult *= 1 - 0.3 * modAw;
      }

      // Z-Move & Dynamax offensive bursts
      if (opts?.assumeAttackerZ) {
        mult *= 1.65;
      } else if (opts?.assumeAttackerDynamax || atkMeta?.isDynamax) {
        mult *= 1.3;
      }

      // Legendary Boss Shield (×0.25 damage while shieldStacks > 0)
      if ((defMeta?.shieldStacks || 0) > 0) {
        mult *= 1 - 0.75 * modAw;
      }
    }

    avgDamage = Math.max(1, Math.round(raw * mult * 0.925 * hitCount));
    maxDamage = Math.max(1, Math.round(raw * mult * 1.0 * hitCount));
  }

  // Focus Sash / Sturdy prevents 1HKO at full HP (except multi-hit)
  const isMulti = Boolean(mv.multihit);
  const hasFullHpSurvive =
    !isMulti &&
    defender.hp >= defender.maxhp &&
    (defItem === 'focussash' || (!ignoresDefAb && defAb === 'sturdy'));

  const effectiveAvg = blockedByFirstHitDodge ? 0 : avgDamage * accuracy;
  const effectiveMax = blockedByFirstHitDodge ? 0 : hasFullHpSurvive ? Math.min(maxDamage, defCurHp - 1) : maxDamage;

  let koChance = 0;
  if (!blockedByFirstHitDodge && !hasFullHpSurvive) {
    const minRoll = Math.round(maxDamage * 0.85);
    if (minRoll >= defCurHp) koChance = accuracy;
    else if (maxDamage >= defCurHp) {
      const span = Math.max(1, maxDamage - minRoll);
      koChance = Math.max(0.05, Math.min(1, (maxDamage - defCurHp + 1) / span)) * accuracy;
    }
  }

  return {
    moveId: mv.id,
    moveType,
    category: mv.category as 'Physical' | 'Special',
    expectedDamage: Math.round(effectiveAvg),
    expectedPct: (effectiveAvg / defMaxHp) * 100,
    expectedCurrentHpPct: (effectiveAvg / defCurHp) * 100,
    maxDamage: effectiveMax,
    koChance,
    effectiveness: eff,
    effectivePriority: prio,
    accuracy,
    blockedByFirstHitDodge,
  };
}

/** Find the strongest attack threat a given mon poses to a target (Fog-of-War compliant for p1) */
function findBestAttack(
  ctx: BattleAiContext,
  attacker: SimPokemon,
  defender: SimPokemon,
  atkAuras: AuraSpec[],
  defAuras: AuraSpec[],
  opts?: DamageWhatIfOptions,
): DamageEstimate | null {
  let best: DamageEstimate | null = null;
  for (const moveId of getThreatMoveIds(ctx, attacker)) {
    const est = estimateMoveDamage(ctx, attacker, defender, moveId, atkAuras, defAuras, opts);
    if (est.category === 'Status') continue;
    if (!best || est.expectedCurrentHpPct > best.expectedCurrentHpPct) {
      best = est;
    }
  }
  return best;
}

/** Check if attacker has a known priority move that can KO defender (never peeks unrevealed p1 priority moves!) */
function findBestPriorityAttack(
  ctx: BattleAiContext,
  attacker: SimPokemon,
  defender: SimPokemon,
  atkAuras: AuraSpec[],
  defAuras: AuraSpec[],
  opts?: DamageWhatIfOptions,
): DamageEstimate | null {
  let best: DamageEstimate | null = null;
  for (const moveId of getThreatMoveIds(ctx, attacker)) {
    if (moveId.startsWith('__assumed_')) continue;
    const est = estimateMoveDamage(ctx, attacker, defender, moveId, atkAuras, defAuras, opts);
    if (est.category === 'Status' || est.effectivePriority <= 0) continue;
    if (!best || est.expectedCurrentHpPct > best.expectedCurrentHpPct) {
      best = est;
    }
  }
  return best;
}

/** Check whether a status condition is legal/useful against the defender */
function canInflictStatus(defender: SimPokemon, statusId: string, ctx: BattleAiContext): boolean {
  if (defender.status) return false;
  const defTypes = getEffectiveTypes(defender, ctx.getMeta(defender));
  const defAb = getKnownAbility(ctx, defender);
  if (defAb === 'purifyingsalt' || defAb === 'comatose' || defAb === 'goodasgold') return false;
  if (defender.side.sideConditions?.['safeguard']) return false;
  const terrain = (ctx.battle.field.terrain || '').toLowerCase();
  const grounded = !defTypes.includes('Flying') && defAb !== 'levitate';
  if (terrain === 'mistyterrain' && grounded) return false;

  if (statusId === 'brn') {
    return !defTypes.includes('Fire') && defAb !== 'waterveil' && defAb !== 'waterbubble' && defAb !== 'thermalexchange';
  }
  if (statusId === 'par') {
    return !defTypes.includes('Electric') && defAb !== 'limber';
  }
  if (statusId === 'psn' || statusId === 'tox') {
    return !defTypes.includes('Poison') && !defTypes.includes('Steel') && defAb !== 'immunity';
  }
  if (statusId === 'slp') {
    if (terrain === 'electricterrain' && grounded) return false;
    return defAb !== 'insomnia' && defAb !== 'vitalspirit' && defAb !== 'sweetveil';
  }
  return true;
}

/** Score a status / utility / setup / recovery / counter move in context */
function scoreStatusMove(
  ctx: BattleAiContext,
  p2Act: SimPokemon,
  p1Act: SimPokemon,
  moveId: string,
  p1BestThreat: DamageEstimate | null,
  p2Faster: boolean,
  profile: DifficultyProfile,
): { score: number; reason: string } {
  const mv = ctx.battle.dex.moves.get(moveId);
  const p2HpPct = (p2Act.hp / Math.max(1, p2Act.maxhp)) * 100;
  const p1HpPct = (p1Act.hp / Math.max(1, p1Act.maxhp)) * 100;
  const threatPct = p1BestThreat ? (p1BestThreat.maxDamage / Math.max(1, p2Act.maxhp)) * 100 : 25;
  const threatCurPct = p1BestThreat ? (p1BestThreat.maxDamage / Math.max(1, p2Act.hp)) * 100 : 25;
  const p1Ab = getKnownAbility(ctx, p1Act);

  // Good as Gold blocks all status moves targeting opponent
  if (p1Ab === 'goodasgold' && mv.target !== 'self' && mv.target !== 'allySide' && mv.target !== 'all') {
    return { score: -40, reason: '目标免疫变化技' };
  }

  // 1. Recovery moves
  if (RECOVERY_MOVES.has(mv.id) || mv.flags?.heal) {
    if (p2HpPct >= 82) return { score: -25, reason: '血量充裕无需回复' };
    if (threatCurPct >= 95 && !p2Faster) return { score: -15, reason: '先手会被秒杀无法回复' };
    if (threatPct >= 62) return { score: 8, reason: '对手伤害过高回复难稳' };
    if (p2HpPct < 45) return { score: 88, reason: '低血量稳健回复续航' };
    if (p2HpPct < 65) return { score: 56, reason: '中血量保持安全线' };
    return { score: 22, reason: '小幅回复' };
  }

  // 2. Protect / Detect / King's Shield / Obstruct
  if (PROTECT_MOVES.has(mv.id) || mv.id === 'obstruct') {
    if (PROTECT_MOVES.has(ctx.lastOpponentMoveId) || ctx.lastOpponentMoveId === 'obstruct') {
      return { score: -55, reason: '连用守住易失败' };
    }
    let sc = 15;
    const p1Meta = ctx.getMeta(p1Act);
    if (p1Meta?.isDynamax) sc += 48; // Stall player Dynamax turns!
    if (p1Act.status === 'tox' || p1Act.status === 'brn') sc += 32;
    if ((p2Act.item || '').toLowerCase() === 'leftovers' && p2HpPct < 80) sc += 18;
    if ((p2Act.ability || '').toLowerCase() === 'speedboost') sc += 36;
    if ((mv.id === 'obstruct' || mv.id === 'kingsshield') && p1BestThreat?.category === 'Physical') sc += 24;
    if (ctx.battle.turn === 1 && p2Act.moveSlots.some(s => s.id === 'fakeout')) sc -= 20;
    return { score: sc, reason: mv.id === 'obstruct' ? '拦堵诱捕降防' : '守住试探/拖回合' };
  }

  // 2.5 Attract (Whitney's Miltank infatuation lock)
  if (mv.id === 'attract') {
    const g1 = p1Act.gender;
    const g2 = p2Act.gender;
    const oppositeGender = (g1 === 'M' && g2 === 'F') || (g1 === 'F' && g2 === 'M');
    if (!oppositeGender || Boolean((p1Act as any).volatiles?.['attract']) || p1Ab === 'oblivious') {
      return { score: -60, reason: '迷人无效或已着迷' };
    }
    return { score: 74, reason: '迷人干扰封锁对手行动' };
  }

  // 3. Setup / Stat-boosting moves (Swords Dance, Calm Mind, Dragon Dance, Quiver Dance, Nasty Plot, etc.)
  if (mv.boosts && (mv.target === 'self' || mv.target === 'adjacentAllyOrSelf')) {
    const boosts = mv.boosts;
    const hasPhysAttack = p2Act.moveSlots.some(s => ctx.battle.dex.moves.get(s.id).category === 'Physical');
    const hasSpecAttack = p2Act.moveSlots.some(s => ctx.battle.dex.moves.get(s.id).category === 'Special');

    let usefulGain = 0;
    if ((boosts.atk || 0) > 0 && hasPhysAttack && (p2Act.boosts.atk || 0) < 3) usefulGain += (boosts.atk || 0) * 26;
    if ((boosts.spa || 0) > 0 && hasSpecAttack && (p2Act.boosts.spa || 0) < 3) usefulGain += (boosts.spa || 0) * 26;
    if ((boosts.spe || 0) > 0 && (p2Act.boosts.spe || 0) < 3) usefulGain += (boosts.spe || 0) * (p2Faster ? 14 : 30);
    if ((boosts.def || 0) > 0 && (p2Act.boosts.def || 0) < 3) usefulGain += (boosts.def || 0) * 14;
    if ((boosts.spd || 0) > 0 && (p2Act.boosts.spd || 0) < 3) usefulGain += (boosts.spd || 0) * 14;

    if (usefulGain <= 0) return { score: -20, reason: '强化收益饱和或不匹配招式' };
    // Unsafe to setup if player can KO or chunk over 65% of current HP
    if (threatCurPct >= 88) return { score: -35, reason: '濒危不可贪强化' };
    if (threatCurPct >= 62) usefulGain *= 0.45;
    else if (threatCurPct <= 35 && p2HpPct >= 55) usefulGain *= 1.25;
    // Slight bonus if opponent has Cynthia-like aura or player is healthy
    if (p1HpPct < 30) usefulGain *= 0.55; // Just KO instead of setting up on a 25% HP foe
    return { score: Math.min(92, usefulGain + 14), reason: `抓安全空档使用${store.getMoveCn(mv.id)}强化` };
  }

  // 4. Status-inflicting moves (Will-O-Wisp, Thunder Wave, Toxic, Spore, Sleep Powder, Yawn)
  if (mv.status) {
    // Grass types immune to powder moves
    if (mv.flags?.powder && getEffectiveTypes(p1Act, ctx.getMeta(p1Act)).includes('Grass')) {
      return { score: -45, reason: '草系免疫粉类招式' };
    }
    if (mv.id === 'thunderwave' && getEffectiveTypes(p1Act, ctx.getMeta(p1Act)).includes('Ground')) {
      return { score: -45, reason: '地面系免疫电磁波' };
    }
    if (!canInflictStatus(p1Act, mv.status, ctx)) {
      return { score: -45, reason: '目标已异常或免疫' };
    }
    const acc = mv.accuracy === true ? 1 : (Number(mv.accuracy) || 85) / 100;
    const statusBias = profile.debuffStatusBias;
    if (mv.status === 'slp') {
      return { score: Math.round((92 + statusBias * 0.65) * acc), reason: '催眠强控场' };
    }
    if (mv.status === 'brn') {
      const p1IsPhys = p1Act.storedStats.atk >= p1Act.storedStats.spa;
      return {
        score: Math.round(((p1IsPhys ? 78 : 42) + statusBias) * acc),
        reason: p1IsPhys ? '鬼火废掉对手物攻手' : '施加灼伤侵蚀压制',
      };
    }
    if (mv.status === 'par') {
      return {
        score: Math.round(((p2Faster ? 46 : 76) + statusBias) * acc),
        reason: p2Faster ? '麻痹封锁行动' : '麻痹控速反抢先手',
      };
    }
    if (mv.status === 'tox' || mv.status === 'psn') {
      return {
        score: Math.round(((p1HpPct >= 65 ? 70 : 42) + statusBias * 1.05) * acc),
        reason: '施放毒素持续侵蚀目标',
      };
    }
  }

  // 5. Entry Hazards (Stealth Rock, Spikes, Toxic Spikes, Sticky Web)
  if (HAZARD_MOVES.has(mv.id)) {
    const sc = p1Act.side.sideConditions || {};
    if (mv.id === 'stealthrock' && sc['stealthrock']) return { score: -50, reason: '隐形岩已在场' };
    if (mv.id === 'stickyweb' && sc['stickyweb']) return { score: -50, reason: '黏黏网已在场' };
    if (mv.id === 'spikes' && (sc['spikes']?.layers || 0) >= 3) return { score: -50, reason: '撒菱已满层' };
    if (mv.id === 'toxicspikes' && (sc['toxicspikes']?.layers || 0) >= 2) return { score: -50, reason: '毒菱已满层' };
    const alivePlayerBench = p1Act.side.pokemon.filter(p => !p.fainted && p !== p1Act).length;
    if (alivePlayerBench === 0) return { score: -30, reason: '对手无后排无需撒钉' };
    const base = mv.id === 'stealthrock' ? 68 : 54;
    return { score: base + Math.min(20, alivePlayerBench * 6), reason: `趁前排压制布置${store.getMoveCn(mv.id)}` };
  }

  // 6. Screens & Tailwind
  if (SCREEN_MOVES.has(mv.id)) {
    if (p2Act.side.sideConditions?.[mv.id]) return { score: -45, reason: '护盾壁已在场' };
    if (mv.id === 'auroraveil') {
      const w = (ctx.battle.field.weather || '').toLowerCase();
      if (w !== 'snow' && w !== 'hail') return { score: -50, reason: '非雪天极光幕无效' };
    }
    return { score: 66, reason: `展开${store.getMoveCn(mv.id)}减伤` };
  }
  if (mv.id === 'tailwind') {
    if (p2Act.side.sideConditions?.['tailwind']) return { score: -45, reason: '顺风已在场' };
    return { score: p2Faster ? 36 : 74, reason: '开启顺风抢占全队速度线' };
  }

  // 6.5 Weather / Terrain / Trick Room
  if (WEATHER_SET_MOVES[mv.id]) {
    const curW = (ctx.battle.field.weather || '').toLowerCase();
    const targetW = WEATHER_SET_MOVES[mv.id];
    const alreadyActive =
      curW === targetW ||
      ((targetW === 'snow' || targetW === 'hail') && (curW === 'snow' || curW === 'hail'));
    if (alreadyActive) return { score: -50, reason: '相同天气已在场' };
    return { score: ctx.opponentStyle === 'weather_terrain' ? 84 : 58, reason: `开启${store.getMoveCn(mv.id)}掌控天气` };
  }
  if (TERRAIN_SET_MOVES[mv.id]) {
    const curT = (ctx.battle.field.terrain || '').toLowerCase();
    if (curT === TERRAIN_SET_MOVES[mv.id]) return { score: -50, reason: '相同场地已在场' };
    return { score: ctx.opponentStyle === 'weather_terrain' ? 82 : 56, reason: `展开${store.getMoveCn(mv.id)}增益场地` };
  }
  if (mv.id === 'trickroom') {
    const trActive = Boolean(ctx.battle.field.pseudoWeather?.['trickroom']);
    if (trActive) return { score: -60, reason: '戏法空间已生效无需撤销' };
    return {
      score: p2Faster ? -28 : (ctx.opponentStyle === 'trick_bulky' ? 86 : 64),
      reason: '开启戏法空间逆转速度线',
    };
  }

  // 7. Haze / Clear Smog / Encore / Taunt / Trick Room / Yawn
  if (mv.id === 'haze') {
    const p1PosBoosts = Object.values(p1Act.boosts).reduce((a, b) => a + Math.max(0, b || 0), 0);
    return { score: p1PosBoosts >= 2 ? 78 + p1PosBoosts * 8 : -25, reason: '黑雾清除对手强化' };
  }
  if (mv.id === 'taunt') {
    if (Boolean((p1Act as any).volatiles?.['taunt'])) return { score: -50, reason: '目标已被挑衅' };
    const intel = ctx.getObservedPlayerIntel(p1Act);
    const revealedStatus = Array.from(intel.revealedMoves).some(id => ctx.battle.dex.moves.get(id).category === 'Status');
    const sp = ctx.battle.dex.species.get(p1Act.species.id);
    const looksBulkySupport = sp?.exists && (sp.baseStats.def + sp.baseStats.spd) > (sp.baseStats.atk + sp.baseStats.spa) + 25;
    const baseTaunt = revealedStatus ? 64 : looksBulkySupport ? 38 : 18;
    return {
      score: baseTaunt + profile.debuffStatusBias * 0.65 + profile.aggressionBias * 0.35,
      reason: '挑衅封锁变化技',
    };
  }
  if (mv.id === 'roar' || mv.id === 'whirlwind') {
    const aliveBench = p1Act.side.pokemon.filter(p => !p.fainted && p !== p1Act).length;
    if (aliveBench === 0) return { score: -50, reason: '对手无后排无法吹飞' };
    const p1PosBoosts = Object.values(p1Act.boosts).reduce((a, b) => a + Math.max(0, b || 0), 0);
    const hasHazards = Boolean(
      p1Act.side.sideConditions?.['stealthrock'] ||
      p1Act.side.sideConditions?.['spikes'] ||
      p1Act.side.sideConditions?.['toxicspikes'],
    );
    if (p1PosBoosts >= 1) return { score: 74 + p1PosBoosts * 10, reason: '咆哮驱逐强化对手' };
    if (hasHazards) return { score: 62, reason: '强制驱逐配合场地钉子磨血' };
    if (ctx.difficulty === 'wild_elite' && threatPct >= 48) return { score: 56, reason: '霸主咆哮震退强敌' };
    return { score: -12, reason: '无需强行吹飞' };
  }
  if (CONFUSION_AND_DISRUPT_MOVES.has(mv.id)) {
    if (
      (mv.id === 'confuseray' || mv.id === 'supersonic' || mv.id === 'swagger' || mv.id === 'flatter' || mv.id === 'sweetkiss' || mv.id === 'teeterdance') &&
      Boolean((p1Act as any).volatiles?.['confusion'])
    ) {
      return { score: -50, reason: '目标已处于混乱状态' };
    }
    if (mv.id === 'encore' && Boolean((p1Act as any).volatiles?.['encore'])) {
      return { score: -50, reason: '目标已被锁定再来一次' };
    }
    const acc = mv.accuracy === true ? 1 : (Number(mv.accuracy) || 85) / 100;
    return {
      score: Math.round((44 + profile.debuffStatusBias * 0.95) * acc),
      reason: `使用${store.getMoveCn(mv.id)}扰乱折磨对手`,
    };
  }
  if (mv.id === 'substitute') {
    if (Boolean((p2Act as any).volatiles?.['substitute']) || p2HpPct <= 35) {
      return { score: -45, reason: '已有替身或血量不足' };
    }
    return { score: threatPct <= 35 ? 58 : 16, reason: '构筑替身规避状态与试探' };
  }
  if (mv.id === 'yawn') {
    if (!canInflictStatus(p1Act, 'slp', ctx) || Boolean((p1Act as any).volatiles?.['yawn'])) {
      return { score: -40, reason: '目标免疫睡眠或已打哈欠' };
    }
    return { score: 68 + profile.debuffStatusBias * 0.45, reason: '哈欠逼退或催眠' };
  }

  // 8. Debuff moves against opponent
  if (mv.boosts && mv.target !== 'self') {
    let negValue = 0;
    for (const [, v] of Object.entries(mv.boosts)) {
      if ((v || 0) < 0) negValue += Math.abs(v || 0) * 16;
    }
    return {
      score: (Math.min(52, negValue) + profile.debuffStatusBias * 0.75) * profile.statusWeight,
      reason: '削弱对手能力等级',
    };
  }

  return { score: 18, reason: '常规辅助招式' };
}

/** Score a special counter/revenge move (Mirror Coat / Counter) */
function scoreCounterMove(
  moveId: string,
  p2Act: SimPokemon,
  p1BestThreat: DamageEstimate | null,
): { score: number; reason: string } | null {
  if (moveId !== 'mirrorcoat' && moveId !== 'counter') return null;
  if (!p1BestThreat || p1BestThreat.category === 'Status') return { score: -25, reason: '对手无直接威胁' };
  const matchesCat =
    (moveId === 'mirrorcoat' && p1BestThreat.category === 'Special') ||
    (moveId === 'counter' && p1BestThreat.category === 'Physical');
  if (!matchesCat) return { score: -35, reason: '攻防类别不匹配反击技' };

  const dmgPctOfCur = (p1BestThreat.expectedDamage / Math.max(1, p2Act.hp)) * 100;
  const maxPctOfCur = (p1BestThreat.maxDamage / Math.max(1, p2Act.hp)) * 100;
  // Sweet spot: opponent hits hard (30%~88% HP) without killing us -> double damage counter KOs them!
  if (dmgPctOfCur >= 28 && maxPctOfCur < 92) {
    const reflected = p1BestThreat.expectedDamage * 2;
    const score = reflected >= p2Act.maxhp * 0.65 ? 108 : 82;
    return { score, reason: `精准读招${store.getMoveCn(moveId)}双倍反杀` };
  }
  return { score: -18, reason: '反击风险过高或伤害不足' };
}

/** Evaluate how favorable a 1v1 matchup (cand vs foe) is for our side */
function evaluateMatchupScore(
  ctx: BattleAiContext,
  cand: SimPokemon,
  foe: SimPokemon,
  modAw: number,
  opts?: { candTera?: string; candMega?: boolean; candDynamax?: boolean },
): {
  score: number;
  myBest: DamageEstimate | null;
  foeBest: DamageEstimate | null;
  myFaster: boolean;
} {
  const myBest = findBestAttack(ctx, cand, foe, ctx.opponentAuras, ctx.playerAuras, {
    overrideAttackerTera: opts?.candTera,
    assumeAttackerMega: opts?.candMega,
    assumeAttackerDynamax: opts?.candDynamax,
    modAwareness: modAw,
  });
  const foeBest = findBestAttack(ctx, foe, cand, ctx.playerAuras, ctx.opponentAuras, {
    overrideDefenderTera: opts?.candTera,
    assumeDefenderDynamax: opts?.candDynamax,
    modAwareness: modAw,
  });

  const mySpe = estimateEffectiveSpeed(ctx, cand, ctx.opponentAuras, { assumeMega: opts?.candMega });
  const foeSpe = estimateEffectiveSpeed(ctx, foe, ctx.playerAuras);
  const trickRoom = Boolean(ctx.battle.field.pseudoWeather?.['trickroom']);
  const myFaster = trickRoom ? mySpe < foeSpe : mySpe >= foeSpe;

  const myDmgPct = myBest ? Math.min(130, myBest.expectedCurrentHpPct) : 10;
  const foeDmgPct = foeBest ? Math.min(130, foeBest.expectedCurrentHpPct) : 10;

  let score = myDmgPct * 0.72 - foeDmgPct * 0.82;
  if (myBest && myBest.koChance >= 0.75 && myFaster) score += 45;
  if (foeBest && foeBest.koChance >= 0.75 && !myFaster) score -= 52;
  score += (cand.hp / Math.max(1, cand.maxhp)) * 18;
  return { score, myBest, foeBest, myFaster };
}

/**
 * Evaluate a candidate move (with optional mechanic activation) using 1-ply or 2-ply Expectiminimax.
 */
function scoreStayMoveCandidate(
  ctx: BattleAiContext,
  p2Act: SimPokemon,
  p1Act: SimPokemon,
  moveIdx: number,
  moveId: string,
  mechanic: 'none' | 'mega' | 'zmove' | 'dynamax' | 'tera',
  teraType: string | undefined,
  profile: DifficultyProfile,
): { score: number; reason: string } {
  const mv = ctx.battle.dex.moves.get(moveId);
  const mvCn = store.getMoveCn(mv.id);
  const modAw = profile.modAwareness;
  const isSignatureMove = Boolean(
    ctx.opponentSignatureMoves &&
      ctx.opponentSignatureMoves.some(sig => ctx.battle.dex.toID(sig) === mv.id),
  );
  const SPA_DROP_NUKE_MOVES = new Set(['dracometeor', 'overheat', 'leafstorm', 'fleurcannon', 'psychoboost']);
  const p2Meta = ctx.getMeta(p2Act);
  const p1Meta = ctx.getMeta(p1Act);

  // Z-Move only works on attacking moves
  if (mechanic === 'zmove' && mv.category === 'Status') {
    return { score: -999, reason: 'Z招式仅作用于攻击招式' };
  }

  const est = estimateMoveDamage(ctx, p2Act, p1Act, moveId, ctx.opponentAuras, ctx.playerAuras, {
    overrideAttackerTera: mechanic === 'tera' ? teraType : undefined,
    assumeAttackerMega: mechanic === 'mega',
    assumeAttackerDynamax: mechanic === 'dynamax',
    assumeAttackerZ: mechanic === 'zmove',
    modAwareness: modAw,
  });

  // Recompute player's best reply under our hypothetical mechanic!
  const p1Best = findBestAttack(ctx, p1Act, p2Act, ctx.playerAuras, ctx.opponentAuras, {
    overrideDefenderTera: mechanic === 'tera' ? teraType : undefined,
    assumeDefenderDynamax: mechanic === 'dynamax',
    modAwareness: modAw,
  });
  const p1BestPrio = findBestPriorityAttack(ctx, p1Act, p2Act, ctx.playerAuras, ctx.opponentAuras, {
    overrideDefenderTera: mechanic === 'tera' ? teraType : undefined,
    assumeDefenderDynamax: mechanic === 'dynamax',
    modAwareness: modAw,
  });

  const p2Spe = estimateEffectiveSpeed(ctx, p2Act, ctx.opponentAuras, { assumeMega: mechanic === 'mega' });
  const p1Spe = estimateEffectiveSpeed(ctx, p1Act, ctx.playerAuras);
  const trickRoom = Boolean(ctx.battle.field.pseudoWeather?.['trickroom']);
  const baseP2Faster = trickRoom ? p2Spe < p1Spe : p2Spe >= p1Spe;

  // Compare move priority against player's threat priority
  const p1ThreatPrio = p1BestPrio && p1BestPrio.koChance >= 0.65 ? p1BestPrio.effectivePriority : (p1Best?.effectivePriority || 0);
  const p2MovesFirst =
    est.effectivePriority > p1ThreatPrio
      ? true
      : est.effectivePriority < p1ThreatPrio
        ? false
        : baseP2Faster;

  let score = 0;
  let reason = `使用${mvCn}`;

  // Counter / Mirror Coat special branch
  const counterEval = scoreCounterMove(mv.id, p2Act, p1Best);
  if (counterEval) {
    score = counterEval.score * profile.statusWeight;
    reason = counterEval.reason;
  } else if (mv.category === 'Status') {
    const st = scoreStatusMove(ctx, p2Act, p1Act, mv.id, p1Best, baseP2Faster, profile);
    score = st.score * profile.statusWeight;
    reason = st.reason;
  } else {
    // Attacking move scoring
    if (est.effectiveness === 0) {
      return { score: -120, reason: `${mvCn}对目标无效` };
    }

    // Base damage reward (capped so overkill doesn't distort trade-offs, with accuracy baked in)
    score = Math.min(115, est.expectedCurrentHpPct) * 0.92 + Math.min(80, est.expectedPct) * 0.18;

    // First-hit dodge awareness: don't waste Z-Move or huge nuke on guaranteed dodge!
    if (est.blockedByFirstHitDodge) {
      if (mechanic === 'zmove') return { score: -150, reason: '规避对手首击闪避不浪费Z招式' };
      score = 22 + (est.effectivePriority > 0 ? 15 : 0);
      reason = `以${mvCn}破除首击闪避`;
    } else {
      // KO bonus — huge reward for securing a clean knockout, especially when moving first!
      if (est.koChance >= 0.85) {
        score += p2MovesFirst ? 72 : 42;
        reason = p2MovesFirst ? `先手${mvCn}稳健斩杀` : `${mvCn}强行换血斩杀`;
        // Prefer safer higher-accuracy move when multiple moves both KO!
        score += est.accuracy * 16;
        // Prefer priority KO when opponent is faster and threatening
        if (est.effectivePriority > 0 && !baseP2Faster) {
          score += 24;
          reason = `先制${mvCn}反超斩杀`;
        }
      } else if (est.koChance >= 0.4) {
        score += p2MovesFirst ? 34 : 18;
        reason = `${mvCn}博取高概率斩杀`;
      } else if (est.effectiveness >= 2) {
        reason = `${mvCn}(${est.effectiveness}×克制)压制`;
      }

      // Secondary tactical value: Pivot moves (U-turn / Volt Switch / Flip Turn)
      if (PIVOT_MOVES.has(mv.id) && p2Act.side.pokemon.some(p => !p.fainted && p !== p2Act)) {
        const threatCur = p1Best ? p1Best.expectedCurrentHpPct : 25;
        if (threatCur >= 55 && p2MovesFirst) {
          score += 22;
          reason = `${mvCn}游击蹭伤并安全轮转`;
        } else {
          score += 8;
        }
      }

      // Drain / healing attack bonus when damaged
      if (mv.drain && p2Act.hp < p2Act.maxhp * 0.75) {
        score += 14;
      }

      // Penalty for self-fainting / heavy recoil / recharge moves unless securing a key KO (exempt Trainer Signature Moves & hyper-aggressive grunts!)
      const selfSacrificeDiscount = profile.aggressionBias >= 18 ? 30 : 0;
      if (mv.selfdestruct && est.koChance < 0.7) {
        score -= p2Act.hp <= p2Act.maxhp * 0.35 && profile.aggressionBias >= 18 ? 15 : 75 - selfSacrificeDiscount;
      }
      if (mv.flags?.recharge && est.koChance < 0.75 && !isSignatureMove) score -= Math.max(4, 22 - profile.aggressionBias * 0.5);
      if (mv.recoil && p2Act.hp / Math.max(1, p2Act.maxhp) < 0.35 && est.koChance < 0.7 && profile.aggressionBias < 16) score -= 12;

      // ---------- Aggression & Dirty Status/Debuff Archetype Biases (Villain Grunts, Elite Grunts, Admins, Elite Wild) ----------
      if (profile.aggressionBias > 0) {
        score += profile.aggressionBias * (0.48 + (est.effectiveness >= 2 ? 0.25 : 0) + (est.effectivePriority > 0 ? 0.18 : 0));
        if ((mv.basePower || 0) >= 85) {
          score += profile.aggressionBias * 0.24;
        }
      }

      if (mv.id === 'knockoff' && Boolean(p1Act.item)) {
        const knockBonus = 16 + profile.debuffStatusBias * 0.55 + profile.aggressionBias * 0.35;
        score += knockBonus;
        if (knockBonus >= 28) reason = '狠辣拍落废除对手携带道具';
      }

      if (profile.debuffStatusBias > 0) {
        //Moves with high secondary status/debuff chance (Nuzzle, Scald, Sludge Bomb, Poison Fang, Snarl, Icy Wind, Spirit Break)
        const secChance = Number(mv.secondary?.chance || 0);
        const hasSecDebuff = Boolean(mv.secondary?.status || mv.secondary?.volatileStatus === 'confusion' || mv.secondary?.boosts);
        if (hasSecDebuff && secChance >= 25 && (!mv.secondary?.status || !p1Act.status)) {
          score += (profile.debuffStatusBias * Math.min(100, secChance)) / 120;
        }
        // Relentless follow-up once foe is already crippled with status!
        if (p1Act.status) {
          if (mv.id === 'hex' || mv.id === 'venoshock' || mv.id === 'barbbarrage' || mv.id === 'infernalparade' || mv.id === 'bitterblade') {
            score += 24 + profile.debuffStatusBias * 0.6;
            reason = `趁对手异常状态以${mvCn}翻倍追击`;
          } else {
            score += profile.debuffStatusBias * 0.35;
          }
        }
      }

      // Smart SpA-drop nuke discipline (Draco Meteor / Overheat / Leaf Storm):
      // - Huge first-strike reward with White Herb (e.g. Flannery's Torkoal)
      // - Avoid mindlessly spamming at -2/-4 SpA if another viable attack exists and it doesn't KO
      if (SPA_DROP_NUKE_MOVES.has(mv.id)) {
        const curItem = (p2Act.item || '').toLowerCase();
        const curSpaStage = p2Act.boosts.spa || 0;
        if (curItem === 'whiteherb') {
          score += 22;
          reason = `白色香草零负作用${mvCn}满额轰炸`;
        } else if (curSpaStage <= -2 && est.koChance < 0.7) {
          const hasAlternativeAttack = p2Act.moveSlots.some(
            s => s && !s.disabled && s.id !== mv.id && ctx.battle.dex.moves.get(s.id).category !== 'Status',
          );
          if (hasAlternativeAttack) score -= 20;
        }
      }

      // Specialized tactical move intelligence: Focus Punch / Glaive Rush / Charge Beam / Retaliate
      if (mv.id === 'focuspunch') {
        const targetHelpless = p1Act.status === 'slp' || p1Act.status === 'frz';
        const behindSub = Boolean((p2Act as any).volatiles?.['substitute']);
        if (targetHelpless || behindSub) {
          score += 34;
          reason = `趁对手受控蓄力轰出${mvCn}`;
        } else if (p1Best && p1Best.expectedDamage > 0) {
          score -= 85; // Direct hit breaks Focus Punch!
        }
      } else if (mv.id === 'glaiverush') {
        const p1CanPunishNext = p1Best && (p1Best.expectedDamage * 2 >= p2Act.hp * 0.95);
        if (est.koChance < 0.75 && p1CanPunishNext) {
          score -= 24;
        }
      } else if (mv.id === 'chargebeam') {
        const safeToSnowball = (p1Best ? p1Best.koChance : 0) < 0.35 && p2Act.hp >= p2Act.maxhp * 0.55;
        if (safeToSnowball && (p2Act.boosts.spa || 0) < 2) {
          score += 22;
          reason = `${mvCn}稳步叠特攻滚雪球`;
        }
      } else if (mv.id === 'retaliate' && Boolean((p2Act.side as any).faintedLastTurn)) {
        score += 26;
        reason = `同伴倒下双倍威力${mvCn}反扑`;
      }

      // Sucker Punch check: only penalize if opponent has revealed 4 moves and all of them are Status (never peek!)
      if (mv.id === 'suckerpunch') {
        const intel = ctx.getObservedPlayerIntel(p1Act);
        const rev = Array.from(intel.revealedMoves);
        if (rev.length >= 4 && !rev.some(id => ctx.battle.dex.moves.get(id).category !== 'Status')) {
          score -= 55;
        }
      }
      // Fake Out only works on first turn on field
      if (mv.id === 'fakeout') {
        if (p2Meta?.firstTurnOnField) {
          score += 36;
          reason = '击掌奇袭白嫖先制畏缩';
        } else {
          return { score: -110, reason: '击掌奇袭非首回合无效' };
        }
      }
    }
  }

  // ---------- 1-Ply / 2-Ply Expectiminimax Opponent Reply Evaluation ----------
  if (profile.lookaheadDepth >= 1 && p1Best) {
    const p2SimMaxHp = mechanic === 'dynamax' && !p2Meta?.isDynamax ? p2Act.maxhp * 2 : p2Act.maxhp;
    const p2SimCurHp = mechanic === 'dynamax' && !p2Meta?.isDynamax ? p2Act.hp * 2 : p2Act.hp;
    const p1DmgPct = (p1Best.expectedDamage / Math.max(1, p2SimCurHp)) * 100;
    const p1KoProb = p1Best.koChance;

    // Probability player actually gets to strike back this turn
    const playerSurvivesToStrike = p2MovesFirst ? Math.max(0, 1 - est.koChance) : 1;

    // Survival penalty if we stay in and get KO'd before doing meaningful work
    if (!p2MovesFirst && p1KoProb >= 0.75) {
      // We move second and player can OHKO us -> terrible unless we're using a priority move or protective mechanic!
      score -= 68 * p1KoProb;
    } else {
      // General incoming damage drag scaled by probability player survives
      score -= Math.min(100, p1DmgPct) * 0.42 * playerSurvivesToStrike;
      if (p1KoProb >= 0.75 && playerSurvivesToStrike > 0.5) {
        score -= 32 * playerSurvivesToStrike;
      }
    }

    // 2-Ply Next-Turn Tempo Evaluation (for E4 & Champion):
    // Simulate remaining HP ratios after this turn exchange -> who wins the 2-turn race?
    if (profile.lookaheadDepth >= 2 && mv.category !== 'Status' && !est.blockedByFirstHitDodge) {
      const p1RemHp = Math.max(0, p1Act.hp - est.expectedDamage);
      const p2RemHp = Math.max(0, p2SimCurHp - p1Best.expectedDamage * playerSurvivesToStrike);

      if (p1RemHp <= 0 && p2RemHp > 0) {
        // We win the duel with HP left!
        score += 24 + (p2RemHp / Math.max(1, p2SimMaxHp)) * 18;
      } else if (p2RemHp > 0 && p1RemHp > 0) {
        // Both survive Turn 1 -> check Turn 2 race!
        const weKoTurn2 = est.expectedDamage >= p1RemHp;
        const foeKoTurn2 = p1Best.expectedDamage >= p2RemHp;
        if (weKoTurn2 && baseP2Faster) score += 26;
        else if (foeKoTurn2 && !baseP2Faster) score -= 28;
      }
    }
  }

  // ---------- Mechanic Resource Value & Timing Gate ----------
  if (mechanic !== 'none') {
    const baseBestNoMech = estimateMoveDamage(ctx, p2Act, p1Act, moveId, ctx.opponentAuras, ctx.playerAuras, { modAwareness: modAw });
    const baseThreatNoMech = findBestAttack(ctx, p1Act, p2Act, ctx.playerAuras, ctx.opponentAuras, { modAwareness: modAw });
    const baseThreatCurPct = baseThreatNoMech ? (baseThreatNoMech.expectedDamage / Math.max(1, p2Act.hp)) * 100 : 20;

    if (mechanic === 'mega') {
      // Mega is a permanent huge stat + ability upgrade: lightly penalize only if about to die immediately
      const immediateDeath = !p2MovesFirst && (p1Best?.koChance || 0) >= 0.85;
      score += immediateDeath ? -38 : (p2Meta?.source.isPartner ? 18 : 11) * profile.mechWillingness;
      if (!immediateDeath) reason = `超级进化 + ${reason}`;
    } else if (mechanic === 'tera') {
      // Defensive Tera (flipping a lethal 2x/4x weakness into safety) OR Offensive Tera (turning non-KO into KO)
      const afterThreatCurPct = p1Best ? (p1Best.expectedDamage / Math.max(1, p2Act.hp)) * 100 : 20;
      const savedFromLethal = baseThreatCurPct >= 75 && afterThreatCurPct <= 48;
      const turnedIntoKo = baseBestNoMech.koChance < 0.45 && est.koChance >= 0.8;
      if (savedFromLethal) {
        score += 34 * profile.mechWillingness;
        reason = `防守太晶·${teraType} 化解致命弱点并${reason}`;
      } else if (turnedIntoKo) {
        score += 24 * profile.mechWillingness;
        reason = `进攻太晶·${teraType} 补足斩杀线(${mvCn})`;
      } else {
        // Save Tera for a better moment rather than wasting it
        score -= 22;
      }
    } else if (mechanic === 'zmove') {
      // Z-Move should convert a high-value non-KO into a KO or break a tough target, never wasted on tiny HP
      const playerLowWithoutZ = baseBestNoMech.koChance >= 0.8;
      const convertedToKo = !playerLowWithoutZ && est.koChance >= 0.78;
      const bigChunkOnHealthy = !playerLowWithoutZ && est.expectedCurrentHpPct >= 70 && p1Act.hp / Math.max(1, p1Act.maxhp) >= 0.55;
      if (playerLowWithoutZ) {
        score -= 36; // Don't waste Z-Move when regular attack already KOs!
      } else if (convertedToKo) {
        score += 30 * profile.mechWillingness;
        reason = `Z力量爆发「${mvCn}」精准斩杀`;
      } else if (bigChunkOnHealthy && (p1Meta?.shieldStacks || 0) === 0) {
        score += 12 * profile.mechWillingness;
        reason = `Z力量「${mvCn}」强压血线`;
      } else {
        score -= 26;
      }
    } else if (mechanic === 'dynamax') {
      // Dynamax doubles HP + 1.3x offense for 3 turns: awesome to survive a lethal blow and counter-sweep!
      const afterThreatCurPct = p1Best ? (p1Best.expectedDamage / Math.max(1, p2Act.hp * 2)) * 100 : 20;
      const survivedByDmax = baseThreatCurPct >= 80 && afterThreatCurPct <= 55;
      const isLateAce = p2Act.side.pokemon.filter(p => !p.fainted).length <= 2 || Boolean(p2Meta?.source.isPartner);
      if (survivedByDmax) {
        score += 32 * profile.mechWillingness;
        reason = `极巨化翻倍HP硬吃爆发 + ${mvCn}`;
      } else if (isLateAce && p2Act.hp / Math.max(1, p2Act.maxhp) >= 0.5 && ctx.battle.turn >= 2) {
        score += 14 * profile.mechWillingness;
        reason = `王牌极巨化强攻 + ${mvCn}`;
      } else {
        score -= 24;
      }
    }
  }

  // ---------- Trainer Tactical Style Bias (Gym Leaders / E4 / Champions) ----------
  const style = ctx.opponentStyle;
  if (style && profile.lookaheadDepth >= 1) {
    const mvId = mv.id;
    const isSelfBoost = Boolean(mv.category === 'Status' && mv.boosts && (mv.target === 'self' || mv.target === 'adjacentAllyOrSelf'));
    const hasPosBoost = (p2Act.boosts.atk || 0) >= 1 || (p2Act.boosts.spa || 0) >= 1 || (p2Act.boosts.spe || 0) >= 1;
    if (style === 'hyper_offense') {
      if (mv.category !== 'Status' && est.effectiveness >= 1) {
        score += 12 + (est.effectiveness >= 2 ? 6 : 0) + (est.effectivePriority > 0 ? 8 : 0);
      } else if (mv.category === 'Status' && !isSelfBoost && mvId !== 'tailwind') {
        score -= 14;
      }
    } else if (style === 'weather_terrain') {
      if (WEATHER_SET_MOVES[mvId] || TERRAIN_SET_MOVES[mvId]) {
        if (score > 0) score += 26;
      } else if (mvId === 'auroraveil' || mvId === 'tailwind') {
        if (score > 0) score += 12;
      } else if (mv.category !== 'Status') {
        const curW = (ctx.battle.field.weather || '').toLowerCase();
        const curT = (ctx.battle.field.terrain || '').toLowerCase();
        const weatherSynergy =
          (curW === 'raindance' && (mv.type === 'Water' || mvId === 'thunder' || mvId === 'hurricane')) ||
          (curW === 'sunnyday' && (mv.type === 'Fire' || mvId === 'solarbeam' || mvId === 'solarblade')) ||
          ((curW === 'snow' || curW === 'hail') && (mv.type === 'Ice' || mvId === 'blizzard')) ||
          (curW === 'sandstorm' && (mv.type === 'Rock' || mv.type === 'Ground')) ||
          (curT === 'electricterrain' && mv.type === 'Electric') ||
          (curT === 'grassyterrain' && mv.type === 'Grass') ||
          (curT === 'psychicterrain' && mv.type === 'Psychic');
        if (weatherSynergy && est.effectiveness >= 1) score += 14;
      }
    } else if (style === 'setup_sweep') {
      if (isSelfBoost && score > 0) {
        score += 22;
      } else if (hasPosBoost && mv.category !== 'Status' && est.effectiveness >= 1) {
        score += 12;
      }
    } else if (style === 'status_stall') {
      if (
        (mv.status || HAZARD_MOVES.has(mvId) || PROTECT_MOVES.has(mvId) || RECOVERY_MOVES.has(mvId) || mvId === 'yawn' || mvId === 'leechseed') &&
        score > 0
      ) {
        score += 18;
      } else if (mv.drain && score > 0) {
        score += 12;
      }
    } else if (style === 'pivot_balance') {
      if (PIVOT_MOVES.has(mvId) && score > 0) {
        score += 22;
      } else if ((SCREEN_MOVES.has(mvId) || mvId === 'defog' || mvId === 'rapidspin') && score > 0) {
        score += 10;
      }
    } else if (style === 'trick_bulky') {
      if (mvId === 'trickroom' && score > 0) {
        score += 28;
      } else if (
        (mvId === 'counter' || mvId === 'mirrorcoat' || mvId === 'bodypress' || mvId === 'irondefense' || RECOVERY_MOVES.has(mvId) || SCREEN_MOVES.has(mvId)) &&
        score > 0
      ) {
        score += 16;
      } else if (trickRoom && mv.category !== 'Status' && est.effectiveness >= 1) {
        score += 14;
      }
    }
  }

  //Aggressive archetypes (Villain Grunts / Elite Grunts / Admins) dislike passive stalling/healing when attacks are available
  if (mv.category === 'Status' && profile.aggressionBias >= 12) {
    if (RECOVERY_MOVES.has(mv.id) || mv.flags?.heal || PROTECT_MOVES.has(mv.id) || SCREEN_MOVES.has(mv.id)) {
      score -= profile.aggressionBias * 0.85;
    } else if (HAZARD_MOVES.has(mv.id) && mv.id === 'toxicspikes' && profile.debuffStatusBias >= 20) {
      score += profile.debuffStatusBias * 0.55;
      reason = '布下毒菱侵蚀敌方全队';
    }
  }

  // ---------- Rival Adaptive Habit Counter-Play Engine (Reads & Counters PlayerBattleHabits!) ----------
  if (profile.adaptiveHabitWeight > 0 && ctx.playerHabits) {
    const habits = analyzePlayerHabits(ctx.playerHabits);
    if (habits.ready) {
      const w = profile.adaptiveHabitWeight;
      const p1PosBoosts = Object.values(p1Act.boosts).reduce((a, b) => a + Math.max(0, b || 0), 0);

      // 1. Counter Setup-Happy Players: shut down greedy Swords Dance / Dragon Dance / Calm Mind!
      if (habits.likesSetup || p1PosBoosts >= 1) {
        if (mv.id === 'taunt' && !Boolean((p1Act as any).volatiles?.['taunt'])) {
          score += 32 * w;
          reason = '看穿你的强化习惯·先手挑衅封锁';
        } else if (mv.id === 'encore' && p1PosBoosts >= 1 && !Boolean((p1Act as any).volatiles?.['encore'])) {
          score += 34 * w;
          reason = '抓住强化破绽·再来一次锁死行动';
        } else if ((mv.id === 'haze' || mv.id === 'clearsmog' || PHAZING_MOVES.has(mv.id)) && p1PosBoosts >= 1) {
          score += 36 * w;
          reason = `针对强化套路·${mvCn}瓦解增益`;
        } else if (mv.category !== 'Status' && est.expectedCurrentHpPct >= 42) {
          // Don't passively trade setup against a setup addict — punish immediately!
          score += 14 * w;
        } else if (mv.category === 'Status' && mv.boosts && mv.target === 'self' && p1PosBoosts >= 1) {
          score -= 18 * w;
        }
      }

      // 2. Counter Switch-Happy Players: Read-Switch prediction when player is in a bad active matchup!
      if (habits.likesSwitch) {
        const playerThreatCur = p1Best ? p1Best.expectedCurrentHpPct : 20;
        const playerLikelyToSwitchOut =
          playerThreatCur <= 38 &&
          p1Act.side.pokemon.some(p => !p.fainted && p !== p1Act);
        if (playerLikelyToSwitchOut) {
          if (HAZARD_MOVES.has(mv.id) && score > 0) {
            score += 28 * w;
            reason = `预判你换人联防·趁机铺设${mvCn}`;
          } else if (mv.id === 'knockoff') {
            score += 24 * w;
            reason = '读换拍落拦截后排联防盾牌';
          } else if (PIVOT_MOVES.has(mv.id) && p2Act.side.pokemon.some(p => !p.fainted && p !== p2Act)) {
            score += 20 * w;
            reason = `预判换人·${mvCn}后手跟换抓对位`;
          } else if (mv.category !== 'Status' && est.effectiveness > 0) {
            // Check how well this move hits the player's alive backline (avoid clicking a move easily immunized by player's bench!)
            const playerBench = p1Act.side.pokemon.filter(p => !p.fainted && p !== p1Act);
            if (playerBench.length > 0) {
              let benchHitSum = 0;
              let immuneCount = 0;
              for (const bMon of playerBench) {
                const bEff = getTypeEffectiveness(mv.type, getEffectiveTypes(bMon, ctx.getMeta(bMon)));
                if (bEff === 0) immuneCount++;
                benchHitSum += bEff;
              }
              const avgBenchEff = benchHitSum / playerBench.length;
              if (immuneCount > 0 && est.koChance < 0.85) {
                score -= 16 * w;
              } else if (avgBenchEff >= 1.25) {
                score += 18 * w;
                reason = `读换双预判·${mvCn}兼顾压制后排换入`;
              }
            }
          }
        }
      }

      // 3. Counter Hazard / Stall-Happy Players
      if (habits.likesHazardStatus) {
        const myHazards = Boolean(
          p2Act.side.sideConditions?.['stealthrock'] ||
          p2Act.side.sideConditions?.['spikes'] ||
          p2Act.side.sideConditions?.['toxicspikes'] ||
          p2Act.side.sideConditions?.['stickyweb'],
        );
        if (HAZARD_CLEAR_MOVES.has(mv.id) && myHazards) {
          score += 30 * w;
          reason = `针对撒钉消耗习惯·${mvCn}扫除场地隐患`;
        } else if (mv.id === 'taunt' && !Boolean((p1Act as any).volatiles?.['taunt'])) {
          score += 24 * w;
          reason = '针对异常撒钉习惯·挑衅封锁控场';
        } else if (mv.id === 'substitute' && score > 0) {
          score += 22 * w;
          reason = '立起替身防备惯用异常干扰';
        }
      }

      // 4. Counter Early-Mechanic Burst Players (Turns 1~2 Mega/Tera/Z/Dynamax rush)
      if (habits.likesEarlyMechanic && ctx.battle.turn <= 2) {
        if ((PROTECT_MOVES.has(mv.id) || mv.id === 'obstruct') && score > 0) {
          score += 22 * w;
          reason = '防备开局爆发机制·守住试探消耗回合';
        }
      }

      // 5. Counter Favorite Spammed Move Types: prioritize attacks super-effective against users of that type
      if (habits.favoriteAttackTypes.length > 0 && mv.category !== 'Status' && est.effectiveness > 0) {
        for (const favType of habits.favoriteAttackTypes) {
          const counterEff = getTypeEffectiveness(mv.type, [favType]);
          if (counterEff >= 2) {
            score += 10 * w;
            break;
          }
        }
      }
    }
  }
  // ---------- Canonical Trainer Signature Move Personality (e.g. Lance's Hyper Beam, Cynthia's Draco Meteor, Whitney's Rollout) ----------
  if (isSignatureMove && profile.lookaheadDepth >= 1 && score > -20) {
    const imminentLethalBeforeWeAct = !p2MovesFirst && (p1Best?.koChance || 0) >= 0.85;
    if (!imminentLethalBeforeWeAct) {
      if (mv.category === 'Status') {
        if (score > 0) {
          score += 18;
          reason = `★招牌绝技「${mvCn}」· ${reason}`;
        }
      } else if (est.effectiveness > 0 && !est.blockedByFirstHitDodge) {
        if (mv.flags?.recharge) {
          // Lance's Hyper Beam / Red's Blast Burn / Norman's Giga Impact:
          // Unleash signature beam aggressively on KO lines, heavy neutral/SE chunks, or Ace climax!
          const goodNukeWindow =
            est.koChance >= 0.38 ||
            est.expectedCurrentHpPct >= 46 ||
            Boolean(p2Meta?.source.isPartner && p2Act.hp >= p2Act.maxhp * 0.55);
          if (goodNukeWindow) {
            score += est.koChance >= 0.65 ? 38 : 28;
            reason = `★招牌绝技「${mvCn}」霸道轰击`;
          }
        } else if (SPA_DROP_NUKE_MOVES.has(mv.id)) {
          // Cynthia's Draco Meteor / Flannery's Overheat:
          // Fire signature nuke while SpA is fresh (>= -1) for devastating shock & awe!
          if ((p2Act.boosts.spa || 0) >= -1 && (est.expectedCurrentHpPct >= 40 || est.koChance >= 0.35)) {
            score += 24;
            reason = `★招牌绝技「${mvCn}」倾泻强袭`;
          }
        } else if (mv.id === 'rollout') {
          // Whitney's Miltank Rollout snowball once foe is infatuated/paralyzed/asleep or Miltank is healthy
          const foeDisrupted =
            Boolean((p1Act as any).volatiles?.['attract']) ||
            p1Act.status === 'par' ||
            p1Act.status === 'slp';
          if (foeDisrupted || p2Act.hp >= p2Act.maxhp * 0.65) {
            score += foeDisrupted ? 38 : 26;
            reason = `★招牌绝技「${mvCn}」连续滚雪球碾压`;
          }
        } else {
          // General signature attacks (Steven's Meteor Mash, Blaine/Leon's Fire Blast, Lenora's Retaliate, Iono's Charge Beam, etc.)
          score += 18;
          reason = `★招牌绝技「${mvCn}」· ${reason}`;
        }
      }
    }
  }

  return { score, reason };
}

/**
 * Evaluate voluntarily switching to bench candidate `cand` (simulates tanking player's best strike on switch-in!).
 */
function scoreVoluntarySwitchCandidate(
  ctx: BattleAiContext,
  cand: SimPokemon,
  p1Act: SimPokemon,
  profile: DifficultyProfile,
): { score: number; reason: string } {
  const modAw = profile.modAwareness;
  // 1. Estimate incoming Stealth Rock / Spikes hazard chip on switch-in
  let hazardChipPct = 0;
  const p2Sc = cand.side.sideConditions || {};
  const candTypes = getEffectiveTypes(cand, ctx.getMeta(cand));
  const candAb = (cand.ability || '').toLowerCase();
  const candItem = (cand.item || '').toLowerCase();
  if (candItem !== 'heavydutyboots' && candAb !== 'magicguard') {
    if (p2Sc['stealthrock']) {
      hazardChipPct += 12.5 * getTypeEffectiveness('Rock', candTypes);
    }
    const grounded = !candTypes.includes('Flying') && candAb !== 'levitate';
    if (grounded && p2Sc['spikes']?.layers) {
      const l = p2Sc['spikes'].layers;
      hazardChipPct += l === 1 ? 12.5 : l === 2 ? 16.7 : 25;
    }
  }

  // 2. Estimate free hit taken from player's active mon on the switch-in turn!
  const incomingOnSwitch = findBestAttack(ctx, p1Act, cand, ctx.playerAuras, ctx.opponentAuras, { modAwareness: modAw });
  const incomingPct = incomingOnSwitch ? (incomingOnSwitch.expectedDamage / Math.max(1, cand.maxhp)) * 100 : 18;
  const curHpPct = (cand.hp / Math.max(1, cand.maxhp)) * 100;
  const remHpPctAfterSwitch = curHpPct - hazardChipPct - incomingPct;

  if (remHpPctAfterSwitch <= 12) {
    // Switching into an immediate death is catastrophic
    return { score: -140, reason: '换上即被重创不可取' };
  }

  // 3. Evaluate next-turn 1v1 matchup once cand is safely in
  const matchup = evaluateMatchupScore(ctx, cand, p1Act, modAw);
  let score = matchup.score - incomingPct * 0.78 - hazardChipPct * 0.85;

  // Strong reward if cand resists/laughs at player's best attack (< 28% chip) and threatens hard back!
  if (incomingPct <= 28 && matchup.myBest && matchup.myBest.expectedCurrentHpPct >= 55) {
    score += 34;
  }

  // Style-specific voluntary switch preference
  if (ctx.opponentStyle === 'pivot_balance') {
    score += 12;
  } else if (ctx.opponentStyle === 'status_stall') {
    score += 7;
  } else if (ctx.opponentStyle === 'hyper_offense') {
    score -= 10;
  } else if (ctx.opponentStyle === 'setup_sweep') {
    const activeP2 = ctx.battle.p2.active[0];
    if (activeP2 && ((activeP2.boosts.atk || 0) >= 1 || (activeP2.boosts.spa || 0) >= 1 || (activeP2.boosts.spe || 0) >= 1)) {
      score -= 26;
    }
  }

  // Aggressive grunts strongly dislike retreating unless hopelessly walled
  if (profile.aggressionBias >= 16) {
    score -= profile.aggressionBias * 0.65;
  }

  // Rival Adaptive Habit Counter: favor switching into bench teammates that resist/immunize the player's most-spammed move types!
  if (profile.adaptiveHabitWeight > 0 && ctx.playerHabits) {
    const habits = analyzePlayerHabits(ctx.playerHabits);
    if (habits.ready && habits.favoriteAttackTypes.length > 0) {
      for (const favType of habits.favoriteAttackTypes) {
        const typeEffOnCand = getTypeEffectiveness(favType, candTypes);
        if (typeEffOnCand === 0) {
          score += 22 * profile.adaptiveHabitWeight;
        } else if (typeEffOnCand <= 0.5) {
          score += 14 * profile.adaptiveHabitWeight;
        } else if (typeEffOnCand >= 2) {
          score -= 12 * profile.adaptiveHabitWeight;
        }
      }
    }
  }

  // Anti-loop penalty so AI never ping-pongs switches endlessly
  if (ctx.consecutiveSwitches >= 1) score -= 42 * ctx.consecutiveSwitches;

  const candName = store.findSpecies(cand.species.id)?.nameCn || cand.name;
  return {
    score,
    reason: `联防换上${candName}(预计吃伤${Math.round(incomingPct)}%并反制)`,
  };
}

/** Pick the best defensive/offensive Tera type for the opponent's active mon */
function chooseBestTeraType(ctx: BattleAiContext, p2Act: SimPokemon): string {
  const m2 = ctx.getMeta(p2Act);
  if (m2?.source.teraType) return m2.source.teraType;
  return p2Act.types[0] || 'Steel';
}

/**
 * Main entry point: decide opponent's action (move/switch + mechanics) according to difficulty tier.
 */
export function decideModdedOpponentAction(ctx: BattleAiContext): AiDecisionResult {
  const p2 = ctx.battle.p2;
  const p1Act = ctx.battle.p1.active[0];
  const p2Act = p2.active[0];
  if (!p2Act || !p1Act) {
    return { choice: 'default', mechanic: 'none', intentNote: '默认行动' };
  }

  const profile = resolveEffectiveProfile(ctx);
  const req = p2.activeRequest as any;
  const availMoves = (req?.active?.[0]?.moves || []) as { id: string; disabled?: boolean }[];

  // If locked into a two-turn charge/semi-invulnerable move, rampage move, or recharge turn,
  // Showdown activeRequest exposes a single move slot and forbids switching/mechanics!
  if (
    (p2Act as any).volatiles?.['mustrecharge'] ||
    (typeof (p2Act as any).getLockedMove === 'function' && (p2Act as any).getLockedMove()) ||
    (req?.active?.[0]?.trapped && availMoves.length === 1)
  ) {
    return { choice: 'move 1', mechanic: 'none', intentNote: '跨回合锁定继续行动' };
  }

  const usableIndices = availMoves.map((m, i) => (!m.disabled ? i : -1)).filter(i => i >= 0);

  if (usableIndices.length === 0) {
    return { choice: 'default', mechanic: 'none', intentNote: '挣扎' };
  }

  // Lv.1 Wild Instinct: mostly random move with slight natural super-effective tendency
  if (ctx.difficulty === 'wild') {
    if (Math.random() < profile.randomPickChance) {
      const idx = usableIndices[Math.floor(Math.random() * usableIndices.length)];
      return { choice: `move ${idx + 1}`, mechanic: 'none', intentNote: '野生本能随机攻击' };
    }
    let bestIdx = usableIndices[0];
    let bestSc = -999;
    for (const idx of usableIndices) {
      const mv = ctx.battle.dex.moves.get(availMoves[idx].id);
      const eff = mv.basePower > 0 ? getTypeEffectiveness(mv.type, getEffectiveTypes(p1Act, ctx.getMeta(p1Act))) : 0.6;
      const sc = (mv.basePower || 30) * eff + Math.random() * profile.noise;
      if (sc > bestSc) {
        bestSc = sc;
        bestIdx = idx;
      }
    }
    return { choice: `move ${bestIdx + 1}`, mechanic: 'none', intentNote: '野生本能出招' };
  }

  // Lv.2 Casual occasional lapse
  if (profile.randomPickChance > 0 && Math.random() < profile.randomPickChance) {
    const attacking = usableIndices.filter(i => ctx.battle.dex.moves.get(availMoves[i].id).basePower > 0);
    const pool = attacking.length > 0 ? attacking : usableIndices;
    const idx = pool[Math.floor(Math.random() * pool.length)];
    return { choice: `move ${idx + 1}`, mechanic: 'none', intentNote: '随性出招' };
  }

  const m2 = ctx.getMeta(p2Act);
  const remainingMechs = Math.max(0, ctx.opponentMechanicsLimit - ctx.opponentMechanicsUsed);
  const isCurrentMonAce = Boolean(m2?.source.isPartner);
  const hasAliveAceInBack = p2.pokemon.some(
    p => p && p !== p2Act && !p.fainted && p.hp > 0 && Boolean(ctx.getMeta(p)?.source.isPartner),
  );
  // ACE MECHANIC RESERVATION RULE:
  // Never waste the last mechanic charge on a non-Ace frontliner while the Trainer's signature Ace is alive in the back!
  const reserveForBackAce = !isCurrentMonAce && hasAliveAceInBack && remainingMechs <= 1;
  const prefMech = ctx.opponentPreferredMechanic;

  const canUseAnyMech =
    profile.allowMechanics &&
    remainingMechs > 0 &&
    !reserveForBackAce &&
    prefMech !== 'none' &&
    Boolean(m2);

  // Build candidate list of mechanics to evaluate alongside moves (respecting Trainer's signature regional mechanic!)
  const mechanicOptions: { mech: 'none' | 'mega' | 'zmove' | 'dynamax' | 'tera'; teraType?: string }[] = [
    { mech: 'none' },
  ];
  if (canUseAnyMech && m2) {
    const alreadyTransformed = m2.isMega || m2.isDynamax || Boolean(m2.terastallized);
    const allowAllMechs = !prefMech;
    if (!alreadyTransformed) {
      if ((allowAllMechs || prefMech === 'mega') && ctx.canMegaEvolve(p2Act)) {
        mechanicOptions.push({ mech: 'mega' });
      }
      if (allowAllMechs || prefMech === 'tera') {
        mechanicOptions.push({ mech: 'tera', teraType: chooseBestTeraType(ctx, p2Act) });
      }
      if (allowAllMechs || prefMech === 'dynamax') {
        mechanicOptions.push({ mech: 'dynamax' });
      }
    }
    if (!m2.usedZMove && (allowAllMechs || prefMech === 'zmove')) {
      mechanicOptions.push({ mech: 'zmove' });
    }
    // Fallback: if trainer prefers 'mega' on an Ace without a valid Mega form, allow Tera only on the Ace itself
    if (mechanicOptions.length === 1 && isCurrentMonAce && !alreadyTransformed && prefMech === 'mega') {
      mechanicOptions.push({ mech: 'tera', teraType: chooseBestTeraType(ctx, p2Act) });
    }
  }

  // Evaluate all legal (move, mechanic) combinations
  interface ScoredCandidate {
    choice: string;
    mechanic: 'none' | 'mega' | 'zmove' | 'dynamax' | 'tera';
    teraType?: string;
    score: number;
    rawScore: number;
    isSwitch: boolean;
    reason: string;
  }

  const candidates: ScoredCandidate[] = [];
  let bestStayRawScore = -9999;

  for (const idx of usableIndices) {
    const moveId = availMoves[idx].id;
    for (const opt of mechanicOptions) {
      const ev = scoreStayMoveCandidate(ctx, p2Act, p1Act, idx, moveId, opt.mech, opt.teraType, profile);
      if (ev.score <= -500) continue;
      if (ev.score > bestStayRawScore) bestStayRawScore = ev.score;
      const jitter = (Math.random() - 0.5) * 2 * profile.noise;
      candidates.push({
        choice: `move ${idx + 1}`,
        mechanic: opt.mech,
        teraType: opt.teraType,
        rawScore: ev.score,
        score: ev.score + jitter,
        isSwitch: false,
        reason: ev.reason,
      });
    }
  }

  // Evaluate voluntary switches (only if allowed, not trapped, and healthy bench exists)
  const trapped = Boolean(req?.active?.[0]?.trapped || req?.active?.[0]?.maybeTrapped);
  if (profile.allowSwitch && !trapped && ctx.consecutiveSwitches < 2) {
    for (let i = 0; i < p2.pokemon.length; i++) {
      const cand = p2.pokemon[i];
      if (!cand || cand.fainted || cand === p2Act) continue;
      const sw = scoreVoluntarySwitchCandidate(ctx, cand, p1Act, profile);
      // Require switch to clear the difficulty's switchThreshold over staying!
      const effectiveRaw = sw.score - profile.switchThreshold;
      const jitter = (Math.random() - 0.5) * 2 * profile.noise;
      candidates.push({
        choice: `switch ${i + 1}`,
        mechanic: 'none',
        rawScore: effectiveRaw,
        score: effectiveRaw + jitter,
        isSwitch: true,
        reason: sw.reason,
      });
    }
  }

  if (candidates.length === 0) {
    return { choice: `move ${usableIndices[0] + 1}`, mechanic: 'none', intentNote: '常规进攻' };
  }

  candidates.sort((a, b) => b.score - a.score);
  const picked = candidates[0];

  //For low-willingness rookies/grunts, dampen mechanic trigger rate so they don't spam mechanics every battle
  if ((ctx.difficulty === 'casual' || ctx.difficulty === 'regular' || ctx.difficulty === 'villain_grunt') && picked.mechanic !== 'none' && Math.random() > profile.mechWillingness) {
    const fallbackNoMech = candidates.find(c => !c.isSwitch && c.mechanic === 'none') || picked;
    return {
      choice: fallbackNoMech.choice,
      mechanic: 'none',
      intentNote: fallbackNoMech.reason,
    };
  }

  return {
    choice: picked.choice,
    mechanic: picked.mechanic,
    teraType: picked.teraType,
    intentNote: picked.reason,
  };
}

/**
 * Pick the best replacement Pokemon when an opponent Pokemon has fainted (forceSwitch).
 * Uses accurate bidirectional damage + speed matchup for Tactical ~ Champion tiers.
 */
export function pickBestForceSwitchSlot(ctx: BattleAiContext): number | null {
  const p2 = ctx.battle.p2;
  const foe = ctx.battle.p1.active[0];
  const profile = resolveEffectiveProfile(ctx);

  const aliveIndices: number[] = [];
  for (let i = 0; i < p2.pokemon.length; i++) {
    const cand = p2.pokemon[i];
    if (cand && !cand.fainted && cand !== p2.active[0]) aliveIndices.push(i);
  }
  if (aliveIndices.length === 0) return null;
  if (aliveIndices.length === 1) return aliveIndices[0];

  if (ctx.difficulty === 'wild') {
    return aliveIndices[Math.floor(Math.random() * aliveIndices.length)];
  }

  let bestSlot = aliveIndices[0];
  let bestScore = -9999;

  for (const idx of aliveIndices) {
    const cand = p2.pokemon[idx];
    let score = (cand.hp / Math.max(1, cand.maxhp)) * 20;
    if (foe && !foe.fainted) {
      const mu = evaluateMatchupScore(ctx, cand, foe, profile.modAwareness);
      score = mu.score;
      // Keep Trainer's signature Ace as the dramatic anchor when other non-Ace teammates can still fight!
      const meta = ctx.getMeta(cand);
      if (meta?.source.isPartner && aliveIndices.length >= 2) {
        score -= score >= 75 ? 12 : 28;
      }
      // Rival habit counter on replacement switch: reward sending in a counter to player's spammed move types
      if (profile.adaptiveHabitWeight > 0 && ctx.playerHabits) {
        const habits = analyzePlayerHabits(ctx.playerHabits);
        const candTypes = getEffectiveTypes(cand, meta);
        for (const favType of habits.favoriteAttackTypes) {
          const eff = getTypeEffectiveness(favType, candTypes);
          if (eff <= 0.5) score += 12 * profile.adaptiveHabitWeight;
        }
      }
    }
    score += (Math.random() - 0.5) * profile.noise;
    if (score > bestScore) {
      bestScore = score;
      bestSlot = idx;
    }
  }
  return bestSlot;
}

/**
 * Pick the opponent's attack during a player item/pokeball solo turn.
 */
export function pickOpponentSoloTurnMove(ctx: BattleAiContext): string {
  const p1Act = ctx.battle.p1.active[0];
  const p2Act = ctx.battle.p2.active[0];
  if (!p2Act) return 'tackle';

  const slots = p2Act.moveSlots.filter(s => !s.disabled);
  const atkSlots = slots.filter(s => ctx.battle.dex.moves.get(s.id).basePower > 0);
  const pool = atkSlots.length > 0 ? atkSlots : slots;
  if (pool.length === 0) return 'tackle';

  if (ctx.difficulty === 'wild' || !p1Act) {
    return pool[Math.floor(Math.random() * pool.length)].id;
  }

  const profile = resolveEffectiveProfile(ctx);
  let bestId = pool[0].id;
  let bestScore = -9999;
  for (const s of pool) {
    const est = estimateMoveDamage(ctx, p2Act, p1Act, s.id, ctx.opponentAuras, ctx.playerAuras, {
      modAwareness: profile.modAwareness,
    });
    const sc = est.expectedCurrentHpPct + (est.koChance >= 0.8 ? 40 : 0) + (Math.random() - 0.5) * profile.noise;
    if (sc > bestScore) {
      bestScore = sc;
      bestId = s.id;
    }
  }
  return bestId;
}
