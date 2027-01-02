import crypto from 'crypto';
import { Dex } from '@pkmn/dex';
import { BUILTIN_AURAS } from '../../shared/constants';
import {
  OfficialTrainerMonSpec,
  OfficialTrainerProfile,
  OfficialTrainerStageSpec,
  TRAINER_BATTLE_STYLES,
  TrainerRoleClass,
  resolveTrainerProfileAura,
} from '../../shared/trainers-roster';
import type {
  AuraRank,
  AuraSpec,
  BattleAiDifficulty,
  BattleKind,
  DynamicFieldId,
  PartnerTier,
  PlayerBattleHabits,
  PokemonInstance,
  RivalEntry,
  StatsBlock,
  TrainerBattleStyleId,
} from '../../shared/types';
import { BATTLE_AI_DIFFICULTY_META } from '../../shared/constants';
import { store } from '../data/store';

const dex9 = Dex.forGen(9);

export type TrainerScalingTier = 'early' | 'mid' | 'late';

export interface BuildTrainerSetupOptions {
  playerCommandLevel: number;
  playerBaseLevel: number;
  /** Optional active player party; used to compute trimmed average level (drop highest & lowest when >=3 mons) */
  playerParty?: ReadonlyArray<{ level?: number }>;
  /** Explicit precomputed trimmed average level override */
  playerPartyLevel?: number;
  /** Number of regional gym badges currently held by the player in this trainer's region (0..8) */
  regionalBadgeCount?: number;
  /** Dual-Track Gym System: false = badge-scaled Gym Test Roster; true = Lv.65+ 6-mon Full-Power Main Roster */
  fullPower?: boolean;
  requestedKind?: BattleKind;
  /** When true (Manual Battle with explicit speciesIds, or explicit special story override), build exact requested Pokémon */
  explicitCustomRoster?: boolean;
  /** Optional explicit manual reference level override from Manual Battle UI */
  manualRefLevel?: number;
  /** Combined encounter context (opponentName + title + tactic + reason + location) for legendary-armed / acting-champion detection */
  contextText?: string;
  overrideSpeciesIds?: string[];
  overrideLevels?: number[];
  overrideFieldId?: DynamicFieldId;
  overrideTitle?: string;
  overrideTactic?: string;
  overrideAuraId?: string;
}

export interface BuiltOfficialTrainerSetup {
  kind: BattleKind;
  tier: TrainerScalingTier;
  fullPower: boolean;
  referenceLevel: number;
  opponentTrainerId: string;
  opponentName: string;
  opponentTitle: string;
  opponentTactic: string;
  opponentStyle: TrainerBattleStyleId;
  opponentStyleLabel: string;
  opponentPreferredMechanic: 'mega' | 'zmove' | 'dynamax' | 'tera' | 'none';
  opponentSignatureMoves?: string[];
  rewardBadgeId?: string;
  opponentAura: AuraSpec | null;
  opponentBossAura: AuraSpec | null;
  opponentMechanicsLimit: number;
  opponentTeam: PokemonInstance[];
  fieldId: DynamicFieldId;
}

const HEAVY_ITEMS = new Set([
  'lifeorb',
  'choiceband',
  'choicespecs',
  'choicescarf',
  'focussash',
  'assaultvest',
  'weaknesspolicy',
  'flameorb',
  'toxicorb',
  'loadeddice',
]);

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

/**
 * Compute trimmed average level of the player's current active party:
 * - 0 mons -> fallback 15
 * - 1..2 mons -> simple rounded average
 * - 3+ mons -> drop one highest and one lowest level, then rounded average of the middle mons
 * Ensures raising a fresh low-level team in a new region (even with 1 carry or 1 newly hatched Lv.1 mon)
 * gets a fair, well-paced Gym challenge.
 */
export function computeTrimmedPartyLevel(party: ReadonlyArray<{ level?: number }> | undefined | null): number {
  if (!party || party.length === 0) return 15;
  const sorted = party
    .map(m => clamp(Number(m.level) || 1, 1, 100))
    .sort((a, b) => a - b);
  if (sorted.length <= 2) {
    return Math.round(sorted.reduce((acc, lv) => acc + lv, 0) / sorted.length);
  }
  const trimmed = sorted.slice(1, -1);
  return Math.round(trimmed.reduce((acc, lv) => acc + lv, 0) / trimmed.length);
}

function toId(raw?: string): string {
  return String(raw || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function buildTrainerIvs(tier: TrainerScalingTier, isAce: boolean, kind: BattleKind): StatsBlock {
  if (kind === 'champion' || (kind === 'e4' && isAce)) {
    return { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
  }
  const base =
    kind === 'e4' ? 28 :
    tier === 'late' ? (isAce ? 30 : 25) :
    tier === 'mid' ? (isAce ? 24 : 18) :
    isAce ? 18 : 12;
  return { hp: base, atk: base, def: base, spa: base, spd: base, spe: base };
}

function buildTrainerEvs(
  tier: TrainerScalingTier,
  isAce: boolean,
  kind: BattleKind,
  style: TrainerBattleStyleId,
  baseStats: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number },
): StatsBlock {
  const zero: StatsBlock = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  if (tier === 'early' && kind !== 'e4' && kind !== 'champion') return zero;
  const budget =
    kind === 'champion' ? 252 :
    kind === 'e4' ? (isAce ? 252 : 180) :
    tier === 'late' ? (isAce ? 220 : 140) :
    isAce ? 100 : 48;

  const isSpecial = baseStats.spa > baseStats.atk;
  if (style === 'status_stall' || style === 'trick_bulky') {
    const defBulk = baseStats.def >= baseStats.spd ? 'def' : 'spd';
    return {
      ...zero,
      hp: budget,
      [defBulk]: Math.round(budget * 0.8),
      [isSpecial ? 'spa' : 'atk']: Math.round(budget * 0.2),
    };
  }
  return {
    ...zero,
    [isSpecial ? 'spa' : 'atk']: budget,
    spe: style === 'hyper_offense' || style === 'setup_sweep' || baseStats.spe >= 75 ? budget : 0,
    hp: style === 'hyper_offense' || style === 'setup_sweep' || baseStats.spe >= 75 ? 4 : budget,
  };
}

function sanitizeDexMoves(candidates: string[], fallbackSpeciesId: string, level: number): string[] {
  const valid: string[] = [];
  for (const raw of candidates) {
    const id = toId(raw);
    if (!id || valid.includes(id)) continue;
    const mv = dex9.moves.get(id);
    if (mv.exists && !mv.isNonstandard?.includes?.('CAP')) {
      valid.push(mv.id);
    }
    if (valid.length >= 4) break;
  }
  if (valid.length > 0) return valid;

  const sp = store.findSpecies(fallbackSpeciesId);
  const lvPool = Array.from(
    new Set((sp?.levelUpMoves || []).filter(([lv]) => lv <= level).map(([, mv]) => toId(mv))),
  ).filter(id => dex9.moves.get(id).exists);
  return lvPool.length > 0 ? lvPool.slice(-4) : ['tackle', 'quickattack'];
}

function selectTeamSpecs(
  profile: OfficialTrainerProfile,
  tier: TrainerScalingTier,
  fullPower: boolean,
  regionalBadgeCount?: number,
): OfficialTrainerMonSpec[] {
  const full = profile.team;
  const aceIdx = full.findIndex(m => m.ace);
  const aceMon = aceIdx >= 0 ? full[aceIdx] : full[full.length - 1];

  if (
    fullPower ||
    profile.kind === 'e4' ||
    profile.kind === 'champion'
  ) {
    return padTeamToDesiredCount(full, aceMon, 6, profile.specialtyType);
  }

  if (
    full.length <= 2 ||
    profile.id.startsWith('frontier_') ||
    profile.id.startsWith('org_')
  ) {
    return [...full.filter(m => m !== aceMon), aceMon].slice(0, 6);
  }

  // Dynamic Gym Test Track: scale roster count cleanly by regional badge count (or level tier fallback)
  let desiredCount: number;
  if (typeof regionalBadgeCount === 'number' && profile.kind === 'gym') {
    if (regionalBadgeCount <= 1) desiredCount = 2;
    else if (regionalBadgeCount <= 3) desiredCount = 3;
    else if (regionalBadgeCount <= 5) desiredCount = 4;
    else if (regionalBadgeCount === 6) desiredCount = 5;
    else desiredCount = 6;
    return padTeamToDesiredCount(full, aceMon, desiredCount, profile.specialtyType);
  }

  desiredCount = tier === 'early' ? Math.min(full.length, 3) : tier === 'mid' ? Math.min(full.length, 4) : Math.min(full.length, 6);
  const others = full.filter(m => m !== aceMon);
  const pickedOthers = others.slice(0, Math.max(0, desiredCount - 1));
  return [...pickedOthers, aceMon];
}

const SPECIALTY_FULL_POWER_RESERVES: Record<string, OfficialTrainerMonSpec[]> = {
  Rock: [
    { speciesId: 'aerodactyl', moves: ['stoneedge', 'dualwingbeat', 'earthquake', 'stealthrock'], itemId: 'focussash' },
    { speciesId: 'tyranitar', moves: ['stoneedge', 'crunch', 'earthquake', 'dragonclaw'], itemId: 'assaultvest' },
    { speciesId: 'cradily', moves: ['gigadrain', 'ancientpower', 'recover', 'leechseed'], itemId: 'leftovers' },
    { speciesId: 'lycanrocdusk', moves: ['accelerock', 'closecombat', 'stoneedge', 'crunch'], itemId: 'lifeorb' },
  ],
  Grass: [
    { speciesId: 'roserade', moves: ['leafstorm', 'sludgebomb', 'dazzlinggleam', 'sleeppowder'], itemId: 'focussash' },
    { speciesId: 'breloom', moves: ['machpunch', 'bulletseed', 'spore', 'rocktomb'], itemId: 'loadeddice' },
    { speciesId: 'ferrothorn', moves: ['powerwhip', 'gyroball', 'leechseed', 'stealthrock'], itemId: 'leftovers' },
    { speciesId: 'venusaur', moves: ['gigadrain', 'sludgebomb', 'earthpower', 'synthesis'], itemId: 'blacksludge' },
  ],
  Water: [
    { speciesId: 'gyarados', moves: ['waterfall', 'icefang', 'earthquake', 'dragondance'], itemId: 'lumberry' },
    { speciesId: 'milotic', moves: ['scald', 'icebeam', 'recover', 'mirrorcoat'], itemId: 'leftovers' },
    { speciesId: 'pelipper', moves: ['hurricane', 'weatherball', 'uturn', 'roost'], abilityId: 'drizzle', itemId: 'damprock' },
    { speciesId: 'starmie', moves: ['hydropump', 'psychic', 'icebeam', 'thunderbolt'], itemId: 'lifeorb' },
  ],
  Fire: [
    { speciesId: 'arcanine', moves: ['flareblitz', 'extremespeed', 'wildcharge', 'closecombat'], itemId: 'heavydutyboots' },
    { speciesId: 'torkoal', moves: ['lavaplume', 'earthpower', 'solarbeam', 'stealthrock'], abilityId: 'drought', itemId: 'heatrock' },
    { speciesId: 'chandelure', moves: ['fireblast', 'shadowball', 'energyball', 'trick'], itemId: 'choicescarf' },
    { speciesId: 'volcarona', moves: ['fierydance', 'bugbuzz', 'gigadrain', 'quiverdance'], itemId: 'heavydutyboots' },
  ],
  Electric: [
    { speciesId: 'magnezone', moves: ['thunderbolt', 'flashcannon', 'voltswitch', 'bodypress'], itemId: 'airballoon' },
    { speciesId: 'rotomwash', moves: ['hydropump', 'voltswitch', 'willowisp', 'painsplit'], itemId: 'leftovers' },
    { speciesId: 'luxray', moves: ['wildcharge', 'facade', 'crunch', 'icefang'], abilityId: 'guts', itemId: 'flameorb' },
    { speciesId: 'jolteon', moves: ['thunderbolt', 'voltswitch', 'shadowball', 'alluringvoice'], itemId: 'choicespecs' },
  ],
  Normal: [
    { speciesId: 'snorlax', moves: ['bodyslam', 'earthquake', 'crunch', 'curse'], itemId: 'leftovers' },
    { speciesId: 'staraptor', moves: ['bravebird', 'doubleedge', 'closecombat', 'uturn'], itemId: 'choicescarf' },
    { speciesId: 'porygonz', moves: ['triattack', 'shadowball', 'thunderbolt', 'icebeam'], itemId: 'lifeorb' },
    { speciesId: 'blissey', moves: ['seismictoss', 'softboiled', 'thunderwave', 'stealthrock'], itemId: 'heavydutyboots' },
  ],
  Fighting: [
    { speciesId: 'lucario', moves: ['closecombat', 'meteorash', 'extremespeed', 'swordsdance'], itemId: 'focussash' },
    { speciesId: 'machamp', moves: ['dynamicpunch', 'knockoff', 'stoneedge', 'bulletpunch'], abilityId: 'noguard', itemId: 'assaultvest' },
    { speciesId: 'hawlucha', moves: ['closecombat', 'acrobatics', 'swordsdance', 'roost'], itemId: 'whiteherb' },
    { speciesId: 'conkeldurr', moves: ['drainpunch', 'machpunch', 'knockoff', 'facade'], abilityId: 'guts', itemId: 'flameorb' },
  ],
  Flying: [
    { speciesId: 'corviknight', moves: ['bravebird', 'bodypress', 'irondefense', 'roost'], itemId: 'leftovers' },
    { speciesId: 'togekiss', moves: ['airslash', 'dazzlinggleam', 'aurasphere', 'roost'], abilityId: 'serenegrace', itemId: 'leftovers' },
    { speciesId: 'gliscor', moves: ['earthquake', 'knockoff', 'protect', 'swordsdance'], abilityId: 'poisonheal', itemId: 'toxicorb' },
    { speciesId: 'crobat', moves: ['bravebird', 'crosspoison', 'uturn', 'roost'], itemId: 'heavydutyboots' },
  ],
  Poison: [
    { speciesId: 'crobat', moves: ['bravebird', 'sludgebomb', 'uturn', 'taunt'], itemId: 'heavydutyboots' },
    { speciesId: 'toxapex', moves: ['scald', 'sludgebomb', 'recover', 'toxic'], itemId: 'blacksludge' },
    { speciesId: 'nidoking', moves: ['sludgewave', 'earthpower', 'icebeam', 'flamethrower'], abilityId: 'sheerforce', itemId: 'lifeorb' },
    { speciesId: 'drapion', moves: ['knockoff', 'poisonjab', 'earthquake', 'swordsdance'], itemId: 'blacksludge' },
  ],
  Ground: [
    { speciesId: 'hippowdon', moves: ['earthquake', 'slackoff', 'stealthrock', 'whirlwind'], abilityId: 'sandstream', itemId: 'leftovers' },
    { speciesId: 'excadrill', moves: ['earthquake', 'ironhead', 'rockslide', 'swordsdance'], itemId: 'focussash' },
    { speciesId: 'mamoswine', moves: ['earthquake', 'iciclecrash', 'iceshard', 'knockoff'], itemId: 'lifeorb' },
    { speciesId: 'gastrodon', moves: ['earthpower', 'scald', 'icebeam', 'recover'], itemId: 'leftovers' },
  ],
  Psychic: [
    { speciesId: 'alakazam', moves: ['psychic', 'focusblast', 'shadowball', 'dazzlinggleam'], itemId: 'focussash' },
    { speciesId: 'gardevoir', moves: ['psychic', 'moonblast', 'mysticalfire', 'calmmind'], itemId: 'leftovers' },
    { speciesId: 'metagross', moves: ['meteormash', 'zenheadbutt', 'earthquake', 'bulletpunch'], itemId: 'assaultvest' },
    { speciesId: 'espeon', moves: ['psychic', 'dazzlinggleam', 'shadowball', 'morningSun'], abilityId: 'magicbounce', itemId: 'lightclay' },
  ],
  Bug: [
    { speciesId: 'scizor', moves: ['bulletpunch', 'uturn', 'knockoff', 'swordsdance'], abilityId: 'technician', itemId: 'lifeorb' },
    { speciesId: 'heracross', moves: ['megahorn', 'closecombat', 'knockoff', 'facade'], abilityId: 'guts', itemId: 'flameorb' },
    { speciesId: 'volcarona', moves: ['fierydance', 'bugbuzz', 'quiverdance', 'gigadrain'], itemId: 'heavydutyboots' },
    { speciesId: 'ribombee', moves: ['moonblast', 'bugbuzz', 'stickyweb', 'stunspore'], itemId: 'focussash' },
  ],
  Ghost: [
    { speciesId: 'gengar', moves: ['shadowball', 'sludgewave', 'focusblast', 'nastyplot'], itemId: 'focussash' },
    { speciesId: 'mimikyu', moves: ['playrough', 'shadowclaw', 'shadowsneak', 'swordsdance'], itemId: 'lifeorb' },
    { speciesId: 'aegislash', moves: ['shadowball', 'flashcannon', 'kingsshield', 'shadowsneak'], itemId: 'leftovers' },
    { speciesId: 'mismagius', moves: ['shadowball', 'dazzlinggleam', 'mysticalfire', 'nastyplot'], itemId: 'colburberry' },
  ],
  Ice: [
    { speciesId: 'weavile', moves: ['tripleaxel', 'knockoff', 'iceshard', 'lowkick'], itemId: 'heavydutyboots' },
    { speciesId: 'ninetalesalola', moves: ['blizzard', 'moonblast', 'freezedry', 'auroraveil'], abilityId: 'snowwarning', itemId: 'lightclay' },
    { speciesId: 'mamoswine', moves: ['iciclecrash', 'earthquake', 'iceshard', 'stoneedge'], itemId: 'lifeorb' },
    { speciesId: 'lapras', moves: ['freezedry', 'hydropump', 'icebeam', 'thunderbolt'], itemId: 'leftovers' },
  ],
  Dragon: [
    { speciesId: 'dragonite', moves: ['outrage', 'extremespeed', 'earthquake', 'dragondance'], abilityId: 'multiscale', itemId: 'heavydutyboots' },
    { speciesId: 'salamence', moves: ['dracometeor', 'dualwingbeat', 'flamethrower', 'earthquake'], itemId: 'lifeorb' },
    { speciesId: 'hydreigon', moves: ['darkpulse', 'dracometeor', 'flashcannon', 'nastyplot'], itemId: 'leftovers' },
    { speciesId: 'haxorus', moves: ['outrage', 'earthquake', 'poisonjab', 'dragondance'], itemId: 'lumberry' },
  ],
  Dark: [
    { speciesId: 'weavile', moves: ['knockoff', 'tripleaxel', 'iceshard', 'swordsdance'], itemId: 'focussash' },
    { speciesId: 'krookodile', moves: ['earthquake', 'knockoff', 'stoneedge', 'stealthrock'], itemId: 'choicescarf' },
    { speciesId: 'umbreon', moves: ['foulplay', 'wish', 'protect', 'yawn'], itemId: 'leftovers' },
    { speciesId: 'bisharp', moves: ['kowtowcleave', 'ironhead', 'suckerpunch', 'swordsdance'], itemId: 'eviolite' },
  ],
  Steel: [
    { speciesId: 'scizor', moves: ['bulletpunch', 'uturn', 'closecombat', 'swordsdance'], itemId: 'choiceband' },
    { speciesId: 'skarmory', moves: ['bodypress', 'bravebird', 'roost', 'spikes'], itemId: 'rockyhelmet' },
    { speciesId: 'magnezone', moves: ['thunderbolt', 'flashcannon', 'voltswitch', 'bodypress'], itemId: 'assaultvest' },
    { speciesId: 'metagross', moves: ['meteormash', 'earthquake', 'zenheadbutt', 'bulletpunch'], itemId: 'leftovers' },
  ],
  Fairy: [
    { speciesId: 'togekiss', moves: ['airslash', 'dazzlinggleam', 'flamethrower', 'roost'], itemId: 'leftovers' },
    { speciesId: 'sylveon', moves: ['hypervoice', 'mysticalfire', 'wish', 'protect'], abilityId: 'pixilate', itemId: 'leftovers' },
    { speciesId: 'azumarill', moves: ['playrough', 'liquidation', 'aquajet', 'bellydrum'], abilityId: 'hugepower', itemId: 'sitrusberry' },
    { speciesId: 'gardevoir', moves: ['moonblast', 'psychic', 'mysticalfire', 'calmmind'], itemId: 'choicescarf' },
  ],
};

function padTeamToDesiredCount(
  baseList: OfficialTrainerMonSpec[],
  aceMon: OfficialTrainerMonSpec,
  desiredCount: number,
  specialtyType?: string,
): OfficialTrainerMonSpec[] {
  const nonAce = baseList.filter(m => m !== aceMon);
  if (nonAce.length + 1 >= desiredCount) {
    return [...nonAce.slice(0, Math.max(0, desiredCount - 1)), aceMon];
  }
  const usedIds = new Set(baseList.map(m => toId(m.speciesId)));
  const pool =
    (specialtyType && SPECIALTY_FULL_POWER_RESERVES[specialtyType]) ||
    SPECIALTY_FULL_POWER_RESERVES.Normal;
  for (const cand of pool) {
    if (nonAce.length + 1 >= desiredCount) break;
    const cid = toId(cand.speciesId);
    if (!usedIds.has(cid)) {
      usedIds.add(cid);
      nonAce.push({ ...cand });
    }
  }
  return [...nonAce.slice(0, Math.max(0, desiredCount - 1)), aceMon];
}

function resolveTier(profile: OfficialTrainerProfile, partyRefLevel: number): TrainerScalingTier {
  if (profile.kind === 'e4' || profile.kind === 'champion') return 'late';
  if (profile.id.startsWith('frontier_')) return 'late';
  if (partyRefLevel <= 24) return 'early';
  if (partyRefLevel <= 44) return 'mid';
  return 'late';
}

function computeAceLevel(
  profile: OfficialTrainerProfile,
  tier: TrainerScalingTier,
  partyRefLevel: number,
): number {
  if (profile.kind === 'champion') {
    return clamp(Math.max(66, partyRefLevel + 3), 66, 90);
  }
  if (profile.kind === 'e4') {
    return clamp(Math.max(58, partyRefLevel + 2), 58, 84);
  }
  if (profile.id.startsWith('frontier_')) {
    return clamp(Math.max(55, partyRefLevel + 2), 55, 84);
  }
  if (tier === 'early') {
    return clamp(partyRefLevel + 2, 12, 26);
  }
  if (tier === 'mid') {
    return clamp(partyRefLevel + 2, 26, 46);
  }
  return clamp(partyRefLevel + 2, 46, 78);
}

const SPECIALTY_TRAINEE_CANDIDATES: Record<string, string[]> = {
  Rock: ['larvitar', 'aron', 'rockruff'],
  Grass: ['budew', 'turtwig', 'petilil'],
  Water: ['feebas', 'horsea', 'lapras'],
  Fire: ['larvesta', 'growlithe', 'charcadet'],
  Electric: ['elekid', 'shinx', 'rotom'],
  Normal: ['eevee', 'togepi', 'munchlax'],
  Fighting: ['riolu', 'mienfoo', 'kubfu'],
  Flying: ['swablu', 'rookidee', 'gligar'],
  Poison: ['croagunk', 'skorupi', 'gastly'],
  Ground: ['gible', 'trapinch', 'drilbur'],
  Psychic: ['ralts', 'beldum', 'abra'],
  Bug: ['larvesta', 'scyther', 'wimpod'],
  Ghost: ['dreepy', 'misdreavus', 'litwick'],
  Ice: ['snorunt', 'sneasel', 'swinub'],
  Dragon: ['gible', 'dratini', 'bagon'],
  Dark: ['zorua', 'pawniard', 'sneasel'],
  Steel: ['beldum', 'riolu', 'honedge'],
  Fairy: ['togepi', 'ralts', 'eevee'],
};

function resolveEffectiveRoleClass(profile: OfficialTrainerProfile): TrainerRoleClass {
  if (profile.roleClass) return profile.roleClass;
  if (profile.id.startsWith('frontier_') || profile.id.startsWith('partner_') || profile.id.startsWith('canon_')) {
    return profile.kind === 'champion' ? 'champion' : profile.kind === 'e4' ? 'e4' : 'elite_npc';
  }
  if (profile.kind === 'champion') return 'champion';
  if (profile.kind === 'e4') return 'e4';
  return 'gym_leader';
}

/**
 * Adjust a species along its canonical evolution line to match `targetLevel` for level-matched Rivals & trainee slots
 * (e.g. Lv.14 Blastoise -> Squirtle, Lv.24 Blastoise -> Wartortle, Lv.38 -> Blastoise).
 */
function fitSpeciesStageToMatchedLevel(speciesId: string, targetLevel: number): string {
  // First find the base stage
  let base = dex9.species.get(speciesId);
  let guard = 0;
  while (base.exists && base.prevo && guard++ < 4) {
    const prev = dex9.species.get(base.prevo);
    if (!prev.exists) break;
    base = prev;
  }
  if (!base.exists) return speciesId;
  // Walk forward up to targetLevel towards the target species branch
  let cur = store.findSpecies(base.id);
  if (!cur) return speciesId;
  const targetId = toId(speciesId);
  for (let step = 0; step < 3; step++) {
    if (toId(cur.id) === targetId || !cur.evos || cur.evos.length === 0) break;
    // Prefer the branch leading to `speciesId`
    let chosen: typeof cur | null = null;
    for (const evoName of cur.evos) {
      const cand = store.findSpecies(evoName);
      if (!cand) continue;
      const reqLv = cand.evoLevel && cand.evoLevel > 0 ? cand.evoLevel : step === 0 ? 18 : 34;
      if (targetLevel >= reqLv) {
        if (toId(cand.id) === targetId || areSameEvolutionLine(cand.id, speciesId)) {
          chosen = cand;
          break;
        }
        if (!chosen) chosen = cand;
      }
    }
    if (!chosen) break;
    cur = chosen;
  }
  return cur.id;
}

function areSameEvolutionLine(spA: string, spB: string): boolean {
  const getBase = (id: string) => {
    let cur = dex9.species.get(id);
    let guard = 0;
    while (cur.exists && cur.prevo && guard++ < 4) {
      const p = dex9.species.get(cur.prevo);
      if (!p.exists) break;
      cur = p;
    }
    return cur.exists ? cur.id : toId(id);
  };
  return Boolean(spA && spB && getBase(spA) === getBase(spB));
}

/**
 * Match a canonical story stage ONLY for `staged_foe` antagonists like N.
 */
function resolveCanonicalEarlyStage(
  profile: OfficialTrainerProfile,
  encounterRefLv: number,
  overrideSpeciesIds?: string[],
): OfficialTrainerStageSpec | null {
  if (!Array.isArray(profile.earlyStages) || profile.earlyStages.length === 0) return null;
  const sortedStages = [...profile.earlyStages].sort((a, b) => a.maxRefLevel - b.maxRefLevel);

  if (Array.isArray(overrideSpeciesIds) && overrideSpeciesIds.length > 0) {
    const requestedIds = overrideSpeciesIds
      .map(raw => toId(store.findSpecies(String(raw))?.id || String(raw)))
      .filter(Boolean);
    if (requestedIds.length > 0) {
      const bySpeciesStage = sortedStages.find(
        st =>
          encounterRefLv <= st.maxRefLevel + 10 &&
          st.team.some(mon => requestedIds.includes(toId(mon.speciesId))),
      );
      if (bySpeciesStage) return bySpeciesStage;
    }
  }

  return sortedStages.find(st => encounterRefLv <= st.maxRefLevel) || null;
}

function instantiateFromSpec(
  spec: OfficialTrainerMonSpec,
  level: number,
  isAce: boolean,
  tier: TrainerScalingTier,
  profile: OfficialTrainerProfile,
  partyRefLevel: number,
  kind: BattleKind,
): PokemonInstance {
  const useEarlyForm =
    Boolean(spec.earlySpecies) &&
    (tier === 'early' || (tier === 'mid' && !isAce && partyRefLevel <= 32));
  const rawSpecies = useEarlyForm ? spec.earlySpecies! : spec.speciesId;
  const dexSp = dex9.species.get(rawSpecies);
  const resolvedSpeciesId = dexSp.exists ? dexSp.id : dex9.species.get(spec.speciesId).id || 'pikachu';
  const sp = store.findSpecies(resolvedSpeciesId) || store.findSpecies(spec.speciesId) || store.speciesList[0];

  const candidateMoves =
    useEarlyForm && spec.earlyMoves && spec.earlyMoves.length > 0
      ? spec.earlyMoves
      : tier === 'early' && spec.earlyMoves && spec.earlyMoves.length > 0
        ? spec.earlyMoves
        : spec.moves;
  const moves = sanitizeDexMoves(candidateMoves, sp.id, level);

  // Ability validation
  let abId = toId(spec.abilityId);
  if (!abId || !dex9.abilities.get(abId).exists) {
    abId = toId(sp.abilities[0] || dexSp.abilities?.[0] || 'pressure');
  }

  // Item Rule scaled to current party trimmed average level for Gyms (so new-region fresh teams stay balanced);
  // E4 / Champions / Frontier Brains always carry full items.
  const allowFullItems =
    partyRefLevel > 30 || kind === 'e4' || kind === 'champion' || profile.id.startsWith('frontier_');
  const allowMegaStone =
    isAce &&
    Boolean(spec.megaItemId) &&
    profile.mechanic === 'mega' &&
    (partyRefLevel >= 35 || kind === 'e4' || kind === 'champion' || profile.id.startsWith('frontier_'));

  let rawItemId = '';
  if (allowMegaStone && spec.megaItemId) {
    rawItemId = toId(spec.megaItemId);
  } else if (allowFullItems && spec.itemId) {
    rawItemId = toId(spec.itemId);
  } else if (isAce && spec.itemId) {
    const cleanItem = toId(spec.itemId);
    rawItemId = HEAVY_ITEMS.has(cleanItem) ? 'sitrusberry' : cleanItem;
  }
  const itemId = rawItemId && dex9.items.get(rawItemId).exists ? dex9.items.get(rawItemId).id : '';

  const partnerTier: PartnerTier =
    !isAce
      ? 'none'
      : kind === 'champion'
        ? 'champion'
        : kind === 'e4'
          ? 'e4'
          : 'gym';

  const isTotemAce = isAce && profile.id.startsWith('trial_alola_');
  const teraType =
    isAce && profile.mechanic === 'tera' && profile.teraType
      ? profile.teraType
      : sp.types[0] || 'Normal';

  return {
    uid: `opp_${crypto.randomBytes(4).toString('hex')}`,
    speciesId: sp.id,
    speciesNum: sp.num,
    nameCn: sp.nameCn,
    level,
    exp: 0,
    nextLevelExp: Math.round(16 * level + 0.6 * level * level),
    gender: dexSp.gender || (Math.random() < 0.5 ? 'M' : 'F'),
    shiny: false,
    abilityId: abId,
    abilityCn: store.getAbilityCn(abId),
    isIllegalAbility: false,
    nature: spec.nature || 'Hardy',
    ivs: buildTrainerIvs(tier, isAce, kind),
    evs: buildTrainerEvs(tier, isAce, kind, profile.style, sp.baseStats),
    moves,
    learnedMoves: [...moves],
    itemId,
    itemCn: itemId ? store.getItemCn(itemId) : '',
    ballId:
      kind === 'champion'
        ? (isAce ? 'cherishball' : 'luxuryball')
        : kind === 'e4'
          ? (isAce ? 'luxuryball' : 'ultraball')
          : kind === 'gym'
            ? (isAce ? 'premierball' : 'ultraball')
            : isAce
              ? 'greatball'
              : 'pokeball',
    happiness: isAce ? 220 : 140,
    teraType,
    isPartner: isAce,
    partnerTier,
    partnerFocus: [],
    bossKind: isTotemAce ? 'totem' : 'none',
  };
}

export function buildOfficialTrainerBattleSetup(
  profile: OfficialTrainerProfile,
  opts: BuildTrainerSetupOptions,
): BuiltOfficialTrainerSetup {
  store.load();
  const partyRefLevel = clamp(
    typeof opts.manualRefLevel === 'number' && opts.manualRefLevel > 0
      ? Number(opts.manualRefLevel)
      : opts.playerPartyLevel !== undefined
        ? Number(opts.playerPartyLevel)
        : opts.playerParty && opts.playerParty.length > 0
          ? computeTrimmedPartyLevel(opts.playerParty)
          : Number(opts.playerBaseLevel) || Number(opts.playerCommandLevel) || 15,
    1,
    100,
  );

  const validOverrideSpecies = (opts.overrideSpeciesIds || [])
    .map(raw => store.findSpecies(String(raw))?.id || (dex9.species.get(String(raw)).exists ? dex9.species.get(String(raw)).id : ''))
    .filter(Boolean)
    .slice(0, 6);

  // Explicit custom roster ONLY when user manually configured custom Pokémon in Manual Battle UI (or special story override)
  const honorExplicitManualRoster = Boolean(opts.explicitCustomRoster) && validOverrideSpecies.length > 0;

  const baseRole = resolveEffectiveRoleClass(profile);
  const combinedContext = [
    opts.contextText || '',
    opts.overrideTitle || '',
    opts.overrideTactic || '',
    ...(opts.overrideSpeciesIds || []),
  ].join(' ');

  // Special dual-role rule #1: Giovanni, Blue, Wallace, or Iris acting as a Gym Leader in an official Gym Challenge (`requestedKind === 'gym'`)
  const isActingAsGymLeader =
    !honorExplicitManualRoster &&
    opts.requestedKind === 'gym' &&
    (Boolean(profile.badgeId) || baseRole === 'gym_leader' || profile.id === 'champ_unova_iris');

  // Special dual-role rule #2: Wallace (`gym_hoenn_wallace`) has Champion-tier strength (Lv.72), acting as Gym Leader in Sootopolis Gym
  // and only stepping in as Acting Hoenn Champion when Steven is away (or fighting outside Gym at full strength)!
  const isWallaceChampionPower =
    profile.id === 'gym_hoenn_wallace' &&
    !isActingAsGymLeader &&
    (Boolean(opts.fullPower) ||
      opts.requestedKind === 'champion' ||
      opts.requestedKind === 'trainer' ||
      /代理冠军|暂代冠军|彩幽|冠军殿堂/.test(combinedContext));

  // Special dual-role rule #3: Nemona (`rival_paldea_nemona`) IS already an official Champion-Rank prodigy (> Chief Champion Geeta)!
  // Normally she holds back with her newly raised sparring team (`rival` level-matching) so she doesn't scare the player off;
  // BUT if fighting a Champion match (`requestedKind === 'champion'`), `fullPower: true`, 8 Paldea badges climax, or story asks for her true Champion team, she unleashes her Lv.74 Champion roster!
  const isNemonaUnleashedChampion =
    profile.id === 'rival_paldea_nemona' &&
    !honorExplicitManualRoster &&
    !isActingAsGymLeader &&
    (Boolean(opts.fullPower) ||
      opts.requestedKind === 'champion' ||
      (typeof opts.regionalBadgeCount === 'number' && opts.regionalBadgeCount >= 8 && /决战|中央广场|联盟|冠军/.test(combinedContext)) ||
      /全力|真本事|真正实力|原本的队伍|原本的主力|冠军主力|压箱底|不放水|不留手/.test(combinedContext));

  const effectiveRole: TrainerRoleClass = isActingAsGymLeader
    ? 'gym_leader'
    : isWallaceChampionPower || isNemonaUnleashedChampion
      ? 'champion'
      : baseRole;

  // Check Legendary-Armed Boss / Final-Stage Variant (Maxie+Groudon, Archie+Kyogre, Giovanni+Mewtwo, Cyrus+Dialga/Palkia, N+Reshiram)
  const activeLegendaryVariant =
    !honorExplicitManualRoster &&
    !isActingAsGymLeader &&
    profile.legendaryVariant &&
    new RegExp(profile.legendaryVariant.keywordRegex, 'i').test(combinedContext)
      ? profile.legendaryVariant
      : null;

  // 1) Staged Antagonist (`staged_foe`, e.g. N in BW1): match fixed story stage unless in final castle / fullPower / legendary-armed
  const encounterProbeLv =
    Array.isArray(opts.overrideLevels) && Number(opts.overrideLevels[0]) > 0
      ? Math.min(partyRefLevel, clamp(Number(opts.overrideLevels[0]), 1, 100))
      : partyRefLevel;
  const matchedEarlyStage =
    !honorExplicitManualRoster &&
    effectiveRole === 'staged_foe' &&
    !opts.fullPower &&
    !activeLegendaryVariant &&
    opts.requestedKind !== 'champion' &&
    opts.requestedKind !== 'e4'
      ? resolveCanonicalEarlyStage(profile, encounterProbeLv, opts.overrideSpeciesIds)
      : null;

  // 2) Rivals (`rival`, including Rocket Trio & BW1 era-capped Iris): dynamically match player's level unless `fullPower` or true Champion title match!
  const isEraCappedRival = effectiveRole === 'rival' && typeof profile.maxRivalLevelCap === 'number';
  const isLevelMatchedRival =
    !honorExplicitManualRoster &&
    effectiveRole === 'rival' &&
    !opts.fullPower &&
    (isEraCappedRival || opts.requestedKind !== 'champion');

  // 3) E4 & Champions (`e4` | `champion`): ALWAYS carry their main high-level team!
  // When met casually outside the League (`requestedKind === 'trainer'` and `!opts.fullPower`), they still carry 4~5 main high-level mons
  // (including their peak Ace!) alongside 1~2 newly raised Pokémon in lead slots for training!
  const isCasualOutingEliteOrChamp =
    !honorExplicitManualRoster &&
    (effectiveRole === 'e4' || effectiveRole === 'champion') &&
    opts.requestedKind === 'trainer' &&
    !opts.fullPower;

  // 4) Villain Admins (`villain_admin`, >= Gym Leader main power) & Villain Bosses (`villain_boss`, >= E4 / >= Champion):
  // ALWAYS field fixed main teams at their canonical fixedAceLevel!
  const isFixedVillainMainRoster =
    !honorExplicitManualRoster &&
    (effectiveRole === 'villain_admin' || effectiveRole === 'villain_boss' || effectiveRole === 'elite_npc');

  const kind: BattleKind = matchedEarlyStage || isLevelMatchedRival
    ? 'trainer'
    : isActingAsGymLeader
      ? 'gym'
      : isWallaceChampionPower || isNemonaUnleashedChampion
        ? 'champion'
        : effectiveRole === 'villain_boss'
          ? (profile.kind === 'champion' || activeLegendaryVariant ? 'champion' : 'e4')
          : effectiveRole === 'villain_admin'
            ? 'e4'
            : opts.requestedKind && opts.requestedKind !== 'wild'
              ? opts.requestedKind
              : profile.kind;

  const isFullPower =
    !honorExplicitManualRoster &&
    !matchedEarlyStage &&
    !isLevelMatchedRival &&
    (Boolean(opts.fullPower) ||
      effectiveRole === 'e4' ||
      effectiveRole === 'champion' ||
      effectiveRole === 'staged_foe' ||
      (effectiveRole === 'rival' && opts.requestedKind === 'champion') ||
      isFixedVillainMainRoster ||
      (effectiveRole === 'gym_leader' && typeof opts.regionalBadgeCount === 'number' && opts.regionalBadgeCount >= 8));

  // Determine exact Ace Level according to the canonical World Power Ladder:
  // - Gym Test Track: badge-calibrated
  // - Gym Main Track: fixedAceLevel || 56
  // - Villain Admin: fixedAceLevel (56..62, >= Gym Leader)
  // - Elite Four: fixedAceLevel || 64 (63..66)
  // - Villain Boss: fixedAceLevel (64..75, >= E4; Cyrus 74 = Cynthia 74; Giovanni 72 = Lance 72; Maxie/Archie 68 < Wallace 72 / Steven 73, or 77 with Groudon/Kyogre > Champion!)
  // - Champion: fixedAceLevel || 72 (Alder 71, Iris 70, Lance 72, Wallace 72, Steven 73, Cynthia 74, Final N 75 > Unova Champions, Red 78)
  const badgeRefFloor =
    !isFullPower && effectiveRole === 'gym_leader' && typeof opts.regionalBadgeCount === 'number'
      ? 12 + Math.min(7, Math.max(0, opts.regionalBadgeCount)) * 5
      : partyRefLevel;

  let aceLv: number;
  let effectiveRefLv: number;
  if (honorExplicitManualRoster) {
    effectiveRefLv = clamp(
      Array.isArray(opts.overrideLevels) && opts.overrideLevels.length > 0 && Number(opts.overrideLevels[0]) > 0
        ? Number(opts.overrideLevels[0])
        : partyRefLevel,
      1,
      100,
    );
    aceLv = effectiveRefLv;
  } else if (matchedEarlyStage) {
    aceLv = matchedEarlyStage.aceLevel;
    effectiveRefLv = aceLv;
  } else if (isLevelMatchedRival) {
    const rivalCap = profile.maxRivalLevelCap || 88;
    effectiveRefLv = Math.min(partyRefLevel, rivalCap);
    aceLv = clamp(effectiveRefLv + (effectiveRefLv >= 35 ? 2 : 1), 6, rivalCap);
  } else if (activeLegendaryVariant) {
    aceLv = clamp(Math.max(activeLegendaryVariant.aceLevel, partyRefLevel + 3), activeLegendaryVariant.aceLevel, 95);
    effectiveRefLv = aceLv;
  } else if (isFullPower) {
    const baseFixed =
      profile.fixedAceLevel ||
      (effectiveRole === 'champion'
        ? 72
        : effectiveRole === 'villain_boss'
          ? 68
          : effectiveRole === 'e4'
            ? 64
            : effectiveRole === 'villain_admin'
              ? 58
              : 56);
    if (typeof profile.maxRivalLevelCap === 'number') {
      // Era-capped rival-like character (e.g. BW1 Iris in training): never scale up to Champion-tier levels!
      aceLv = Math.min(baseFixed, profile.maxRivalLevelCap);
    } else {
      // Admins & Gym Main rosters stay anchored at their fixed main power unless player is even higher; Champions/Bosses scale up if player exceeds them
      aceLv =
        effectiveRole === 'villain_admin' || effectiveRole === 'gym_leader' || effectiveRole === 'elite_npc'
          ? clamp(Math.max(baseFixed, partyRefLevel + 1), baseFixed, 85)
          : clamp(Math.max(baseFixed, partyRefLevel + 3), baseFixed, 92);
    }
    effectiveRefLv = aceLv;
  } else {
    // Dynamic Gym Test Track (0..7 badges)
    const rawGymRef = clamp(Math.round(partyRefLevel * 0.65 + badgeRefFloor * 0.35), 11, 62);
    effectiveRefLv = typeof profile.maxRivalLevelCap === 'number' ? Math.min(rawGymRef, profile.maxRivalLevelCap) : rawGymRef;
    const gymTier: TrainerScalingTier = effectiveRefLv <= 24 ? 'early' : effectiveRefLv <= 44 ? 'mid' : 'late';
    const rawGymAce = computeAceLevel(profile, gymTier, effectiveRefLv);
    aceLv = typeof profile.maxRivalLevelCap === 'number' ? Math.min(rawGymAce, profile.maxRivalLevelCap) : rawGymAce;
  }

  const tier: TrainerScalingTier =
    effectiveRefLv <= 24 ? 'early' : effectiveRefLv <= 44 ? 'mid' : 'late';

  let team: PokemonInstance[];
  if (honorExplicitManualRoster) {
    team = validOverrideSpecies.map((spId, idx) => {
      const explicitLv =
        Array.isArray(opts.overrideLevels) && Number(opts.overrideLevels[idx]) > 0
          ? clamp(Number(opts.overrideLevels[idx]), 1, 100)
          : Array.isArray(opts.overrideLevels) && Number(opts.overrideLevels[0]) > 0
            ? clamp(Number(opts.overrideLevels[0]), 1, 100)
            : clamp(effectiveRefLv, 1, 100);
      const isAce = idx === validOverrideSpecies.length - 1;
      const matchedRosterSpec = profile.team.find(
        m =>
          toId(m.speciesId) === toId(spId) ||
          toId(m.earlySpecies) === toId(spId) ||
          areSameEvolutionLine(m.speciesId, spId),
      );
      const customSpec: OfficialTrainerMonSpec = {
        speciesId: spId,
        moves:
          matchedRosterSpec && toId(matchedRosterSpec.speciesId) === toId(spId)
            ? matchedRosterSpec.moves
            : matchedRosterSpec && toId(matchedRosterSpec.earlySpecies) === toId(spId) && matchedRosterSpec.earlyMoves?.length
              ? matchedRosterSpec.earlyMoves
              : [],
        abilityId:
          matchedRosterSpec && toId(matchedRosterSpec.speciesId) === toId(spId)
            ? matchedRosterSpec.abilityId
            : undefined,
        itemId: explicitLv >= 30 ? matchedRosterSpec?.itemId : undefined,
        megaItemId: explicitLv >= 38 ? matchedRosterSpec?.megaItemId : undefined,
        nature: matchedRosterSpec?.nature || 'Hardy',
        ace: isAce,
      };
      const dexSp = dex9.species.get(spId);
      const sp = store.findSpecies(spId) || store.speciesList[0];
      const moves = sanitizeDexMoves(customSpec.moves, sp.id, explicitLv);
      const built = instantiateFromSpec(customSpec, explicitLv, isAce, tier, profile, explicitLv, kind);
      return {
        ...built,
        speciesId: sp.id,
        speciesNum: sp.num,
        nameCn: sp.nameCn,
        level: explicitLv,
        abilityId:
          customSpec.abilityId && dex9.abilities.get(customSpec.abilityId).exists
            ? toId(customSpec.abilityId)
            : toId(sp.abilities[0] || dexSp.abilities?.[0] || built.abilityId),
        abilityCn: store.getAbilityCn(
          customSpec.abilityId && dex9.abilities.get(customSpec.abilityId).exists
            ? toId(customSpec.abilityId)
            : toId(sp.abilities[0] || dexSp.abilities?.[0] || built.abilityId),
        ),
        moves,
        learnedMoves: [...moves],
      };
    });
  } else if (matchedEarlyStage) {
    let stagePicked = [...matchedEarlyStage.team];
    if (Array.isArray(opts.overrideSpeciesIds) && opts.overrideSpeciesIds.length > 0 && stagePicked.length >= 2) {
      const leadHint = store.findSpecies(opts.overrideSpeciesIds[0]);
      const hintId = toId(leadHint?.id || opts.overrideSpeciesIds[0]);
      if (hintId) {
        const matchIdx = stagePicked.findIndex(
          (m, idx) => idx < stagePicked.length - 1 && !m.ace && toId(m.speciesId) === hintId,
        );
        if (matchIdx > 0) {
          const [leadSpec] = stagePicked.splice(matchIdx, 1);
          stagePicked = [leadSpec, ...stagePicked];
        }
      }
    }
    team = stagePicked.map((spec, idx) => {
      const isAce = idx === stagePicked.length - 1 || Boolean(spec.ace);
      const offset = isAce ? 0 : Math.min(3, stagePicked.length - 1 - idx);
      const lv = clamp(matchedEarlyStage.aceLevel - offset, 5, 100);
      return instantiateFromSpec(spec, lv, isAce, tier, profile, matchedEarlyStage.aceLevel, 'trainer');
    });
  } else if (isLevelMatchedRival) {
    // Dynamic Level-Matched Rival (and Rocket Trio): scale party size & evolution stage smoothly to match player's level!
    const full = profile.team;
    const aceIdx = full.findIndex(m => m.ace);
    const aceMon = aceIdx >= 0 ? full[aceIdx] : full[full.length - 1];
    const desiredCount =
      partyRefLevel < 16
        ? Math.min(full.length, 2)
        : partyRefLevel < 26
          ? Math.min(full.length, 3)
          : partyRefLevel < 38
            ? Math.min(full.length, 4)
            : partyRefLevel < 50
              ? Math.min(full.length, 5)
              : full.length;
    const others = full.filter(m => m !== aceMon).slice(0, Math.max(0, desiredCount - 1));
    let rivalSpecs = [...others, aceMon];
    // If `<battle_trigger>` mentioned one of the rival's mons, promote it to lead
    if (validOverrideSpecies.length > 0 && rivalSpecs.length >= 2) {
      const hintId = toId(validOverrideSpecies[0]);
      const matchIdx = rivalSpecs.findIndex(
        (m, idx) => idx < rivalSpecs.length - 1 && !m.ace && areSameEvolutionLine(m.speciesId, hintId),
      );
      if (matchIdx > 0) {
        const [leadSpec] = rivalSpecs.splice(matchIdx, 1);
        rivalSpecs = [leadSpec, ...rivalSpecs];
      }
    }
    team = rivalSpecs.map((spec, idx) => {
      const isAce = idx === rivalSpecs.length - 1 || Boolean(spec.ace);
      const offset = isAce ? 0 : Math.min(3, rivalSpecs.length - 1 - idx);
      const lv = clamp(aceLv - offset, 5, 100);
      const fittedSpId = fitSpeciesStageToMatchedLevel(spec.speciesId, lv);
      const evolvedMatchesFull = toId(fittedSpId) === toId(spec.speciesId);
      const fittedSpec: OfficialTrainerMonSpec = {
        ...spec,
        speciesId: fittedSpId,
        earlySpecies: undefined,
        moves: evolvedMatchesFull ? spec.moves : spec.earlyMoves?.length ? spec.earlyMoves : [],
        itemId: lv >= 28 ? spec.itemId : isAce && lv >= 18 ? 'oranberry' : undefined,
        megaItemId: lv >= 42 ? spec.megaItemId : undefined,
      };
      return instantiateFromSpec(fittedSpec, lv, isAce, tier, profile, lv, 'trainer');
    });
  } else if (isCasualOutingEliteOrChamp) {
    // Elite Four & Champions outside formal League defense:
    // They STILL bring 4~5 peak high-level main team members (including their full-level Ace!),
    // plus 1~2 newly raised Pokémon in lead slots for field training!
    const full = profile.team;
    const aceIdx = full.findIndex(m => m.ace);
    const aceMon = aceIdx >= 0 ? full[aceIdx] : full[full.length - 1];
    const mainRosterIds = new Set(full.map(m => toId(m.speciesId)));

    // Check if story `<battle_trigger>` mentioned 1~2 non-main Pokémon that the E4/Champion is currently raising
    const storyTrainees = validOverrideSpecies
      .filter(spId => !mainRosterIds.has(toId(spId)))
      .slice(0, 2);
    const fallbackPool = SPECIALTY_TRAINEE_CANDIDATES[profile.specialtyType] || SPECIALTY_TRAINEE_CANDIDATES.Normal;
    const pickedTraineeIds =
      storyTrainees.length > 0
        ? storyTrainees
        : [fallbackPool.find(id => !mainRosterIds.has(toId(id))) || 'eevee'];

    const traineeLv = clamp(Math.max(28, Math.min(46, partyRefLevel + 4)), 24, 48);
    const traineeMons: PokemonInstance[] = pickedTraineeIds.map((rawId, idx) => {
      const spId = storyTrainees.length > 0 ? rawId : fitSpeciesStageToMatchedLevel(rawId, traineeLv);
      const tSpec: OfficialTrainerMonSpec = {
        speciesId: spId,
        moves: [],
        itemId: 'eviolite',
        nature: 'Jolly',
      };
      const inst = instantiateFromSpec(tSpec, clamp(traineeLv - idx, 20, 50), false, 'mid', profile, traineeLv, kind);
      return {
        ...inst,
        nameCn: `${inst.nameCn}`,
      };
    });

    const mainCountNeeded = Math.max(4, 6 - traineeMons.length);
    const paddedMains = padTeamToDesiredCount(full, aceMon, mainCountNeeded, profile.specialtyType);
    const mainMons: PokemonInstance[] = paddedMains.map((spec, idx) => {
      const isAce = idx === paddedMains.length - 1 || Boolean(spec.ace);
      const offset = isAce ? 0 : Math.min(4, paddedMains.length - 1 - idx);
      const lv = clamp(aceLv - offset, 58, 100);
      return instantiateFromSpec(spec, lv, isAce, 'late', profile, aceLv, kind);
    });

    team = [...traineeMons, ...mainMons].slice(0, 6);
  } else {
    // Canonical Gym / E4 / Champion / Villain Admin / Villain Boss Roster:
    const fullWithLegendary = activeLegendaryVariant
      ? [
          ...profile.team.map(m => ({ ...m, ace: false, megaItemId: undefined })),
          { ...activeLegendaryVariant.aceMon, ace: true },
        ].slice(-6)
      : profile.team;

    let picked: OfficialTrainerMonSpec[];
    if (activeLegendaryVariant) {
      picked = fullWithLegendary;
    } else if (effectiveRole === 'villain_admin' || effectiveRole === 'elite_npc') {
      // Villain Admins & Elite NPCs keep their fixed 4~5 mon elite main roster (never padded with random generic mons, never shrunk!)
      const aceIdx = profile.team.findIndex(m => m.ace);
      const aceMon = aceIdx >= 0 ? profile.team[aceIdx] : profile.team[profile.team.length - 1];
      picked = [...profile.team.filter(m => m !== aceMon), aceMon].slice(0, 6);
    } else if (isFullPower) {
      const aceIdx = profile.team.findIndex(m => m.ace);
      const aceMon = aceIdx >= 0 ? profile.team[aceIdx] : profile.team[profile.team.length - 1];
      picked = padTeamToDesiredCount(profile.team, aceMon, 6, profile.specialtyType);
    } else {
      picked = selectTeamSpecs(profile, tier, false, opts.regionalBadgeCount);
    }

    if (Array.isArray(opts.overrideSpeciesIds) && opts.overrideSpeciesIds.length > 0 && picked.length >= 2) {
      const leadHint = store.findSpecies(opts.overrideSpeciesIds[0]);
      const hintId = toId(leadHint?.id || opts.overrideSpeciesIds[0]);
      if (hintId) {
        const matchIdx = picked.findIndex(
          (m, idx) =>
            idx < picked.length - 1 &&
            !m.ace &&
            (toId(m.speciesId) === hintId || toId(m.earlySpecies) === hintId),
        );
        if (matchIdx > 0) {
          const [leadSpec] = picked.splice(matchIdx, 1);
          picked = [leadSpec, ...picked];
        }
      }
    }

    team = picked.map((spec, idx) => {
      const isAce = idx === picked.length - 1 || Boolean(spec.ace);
      const offset = isAce ? 0 : Math.min(4, picked.length - 1 - idx);
      const lv = clamp(aceLv - offset, 8, 100);
      return instantiateFromSpec(spec, lv, isAce, isFullPower ? 'late' : tier, profile, effectiveRefLv, kind);
    });
  }

  const styleMeta = TRAINER_BATTLE_STYLES[profile.style];
  let resolvedAura: AuraSpec | null =
    (activeLegendaryVariant?.auraId ? BUILTIN_AURAS.find(a => a.id === activeLegendaryVariant.auraId) : undefined) ||
    (opts.overrideAuraId ? BUILTIN_AURAS.find(a => a.id === opts.overrideAuraId) : undefined) ||
    resolveTrainerProfileAura(profile, BUILTIN_AURAS);

  if (activeLegendaryVariant && resolvedAura && activeLegendaryVariant.auraTitle) {
    resolvedAura = {
      ...resolvedAura,
      rank: 'S',
      title: activeLegendaryVariant.auraTitle,
    };
  } else if (matchedEarlyStage && resolvedAura) {
    const stageRank: AuraRank = matchedEarlyStage.auraRank || (matchedEarlyStage.aceLevel <= 20 ? 'C' : 'B');
    resolvedAura = {
      ...resolvedAura,
      rank: stageRank,
      title: `${resolvedAura.title}（${stageRank === 'C' ? '初遇萌芽' : '旅途交锋'}）`,
      hooks: resolvedAura.hooks.slice(0, 1),
      statMultipliers:
        stageRank === 'C'
          ? {}
          : Object.fromEntries(Object.entries(resolvedAura.statMultipliers || {}).slice(0, 1)),
    };
  } else if (isLevelMatchedRival && resolvedAura) {
    const rivalRank: AuraRank = partyRefLevel <= 22 ? 'C' : partyRefLevel <= 45 ? 'B' : 'A';
    resolvedAura = {
      ...resolvedAura,
      rank: rivalRank,
      hooks: rivalRank === 'C' ? resolvedAura.hooks.slice(0, 1) : resolvedAura.hooks,
      statMultipliers: rivalRank === 'C' ? {} : resolvedAura.statMultipliers,
    };
  } else if (!isFullPower && effectiveRole === 'gym_leader' && tier === 'early' && resolvedAura && resolvedAura.rank !== 'C') {
    resolvedAura = {
      ...resolvedAura,
      rank: 'B',
      title: `${resolvedAura.title}（道馆考核压制）`,
      hooks: resolvedAura.hooks.slice(0, 1),
      statMultipliers: Object.fromEntries(Object.entries(resolvedAura.statMultipliers || {}).slice(0, 1)),
    };
  }

  const opponentBossAura = profile.id.startsWith('trial_alola_') && !matchedEarlyStage
    ? BUILTIN_AURAS.find(a => a.id === 'aura_totem') || null
    : null;

  const isEarlyZeroMech =
    matchedEarlyStage
      ? !matchedEarlyStage.allowMechanic
      : isLevelMatchedRival
        ? partyRefLevel <= 28
        : !isFullPower &&
          effectiveRole === 'gym_leader' &&
          ((typeof opts.regionalBadgeCount === 'number' && opts.regionalBadgeCount <= 1) || effectiveRefLv <= 20);

  const mechLimit =
    (profile.mechanic === 'none' && !activeLegendaryVariant?.aceMon.megaItemId) || isEarlyZeroMech
      ? 0
      : kind === 'champion'
        ? 2
        : 1;

  const trackBadgeLabel =
    isActingAsGymLeader || (!matchedEarlyStage && effectiveRole === 'gym_leader' && profile.badgeId)
      ? isFullPower
        ? '【主力真本领阵容】'
        : `【道馆挑战考核阵容${typeof opts.regionalBadgeCount === 'number' ? ` · 第${Math.min(8, opts.regionalBadgeCount + 1)}枚徽章阶` : ''}】`
      : isWallaceChampionPower
        ? '【代理冠军 · 准冠军全力阵容】'
        : isCasualOutingEliteOrChamp
          ? '【微服巡游 · 主力携新育历练】'
          : '';

  return {
    kind,
    tier: isFullPower ? 'late' : tier,
    fullPower: isFullPower,
    referenceLevel: effectiveRefLv,
    opponentTrainerId: profile.id,
    opponentName: profile.name,
    opponentTitle:
      opts.overrideTitle ||
      (activeLegendaryVariant
        ? activeLegendaryVariant.title
        : matchedEarlyStage
          ? matchedEarlyStage.title
          : `${profile.title}${trackBadgeLabel ? ` ${trackBadgeLabel}` : ''}`),
    opponentTactic: opts.overrideTactic || `${styleMeta.icon} ${styleMeta.labelCn} · ${profile.tacticCn}`,
    opponentStyle: profile.style,
    opponentStyleLabel: `${styleMeta.icon} ${styleMeta.labelCn}`,
    opponentPreferredMechanic: isEarlyZeroMech
      ? 'none'
      : activeLegendaryVariant?.aceMon.megaItemId
        ? 'mega'
        : profile.mechanic,
    opponentSignatureMoves: profile.signatureMoves ? [...profile.signatureMoves] : undefined,
    rewardBadgeId: (isActingAsGymLeader || (effectiveRole === 'gym_leader' && kind === 'gym')) ? profile.badgeId : undefined,
    opponentAura: resolvedAura,
    opponentBossAura,
    opponentMechanicsLimit: mechLimit,
    opponentTeam: team,
    fieldId: opts.overrideFieldId || profile.fieldId,
  };
}

/** Evolve a species ID along its canonical level-up evolution chain up to `targetLevel` */
function evolveSpeciesForLevel(rawSpeciesId: string, targetLevel: number): string {
  const start = store.findSpecies(rawSpeciesId);
  if (!start) return 'pikachu';
  let cur = start;
  for (let step = 0; step < 3; step++) {
    if (!cur.evos || cur.evos.length === 0) break;
    let foundNext = null as typeof start | null;
    for (const evoName of cur.evos) {
      const sp = store.findSpecies(evoName);
      if (sp && (!sp.evoLevel || sp.evoLevel <= targetLevel)) {
        foundNext = sp;
        break;
      }
    }
    if (!foundNext) break;
    cur = foundNext;
  }
  return cur.id;
}

/**
 * Dynamically build an evolving rival team from `save.state.rivals` matching the player's current growth,
 * evolving their starter/known partners and matching the player's highest unlocked Aura rank!
 */
export function buildDynamicRivalBattleSetup(
  rival: RivalEntry,
  opts: {
    playerParty?: ReadonlyArray<{ level?: number }>;
    playerHighestAuraRank?: AuraRank;
    overrideFieldId?: DynamicFieldId;
  },
): BuiltOfficialTrainerSetup {
  store.load();
  const refLv = clamp(computeTrimmedPartyLevel(opts.playerParty), 8, 95);
  const tier: TrainerScalingTier = refLv <= 24 ? 'early' : refLv <= 46 ? 'mid' : 'late';
  const desiredSize = refLv < 18 ? 2 : refLv < 28 ? 3 : refLv < 40 ? 4 : refLv < 52 ? 5 : 6;

  const baseKnown = Array.isArray(rival.knownTeam) ? [...rival.knownTeam] : [];
  if (rival.starterSpeciesId && !baseKnown.some(k => toId(k.speciesId) === toId(rival.starterSpeciesId))) {
    baseKnown.push({ speciesId: rival.starterSpeciesId, isAce: true });
  }
  const fillerPool = ['staraptor', 'lucario', 'roserade', 'arcanine', 'floatzel', 'garchomp', 'gardevoir', 'electivire'];
  for (const f of fillerPool) {
    if (baseKnown.length >= desiredSize) break;
    if (!baseKnown.some(k => toId(k.speciesId) === f)) {
      baseKnown.unshift({ speciesId: f, isAce: false });
    }
  }
  // Ensure Ace/starter is last
  const aceIdx = baseKnown.findIndex(k => k.isAce);
  if (aceIdx >= 0 && aceIdx !== baseKnown.length - 1) {
    const [ace] = baseKnown.splice(aceIdx, 1);
    baseKnown.push(ace);
  }
  const pickedKnown = baseKnown.slice(-desiredSize);

  const auraRank: AuraRank = opts.playerHighestAuraRank || (tier === 'late' ? 'A' : tier === 'mid' ? 'B' : 'C');
  const syntheticProfile: OfficialTrainerProfile = {
    id: `dynamic_rival_${rival.id}`,
    name: rival.name,
    aliases: [],
    title: rival.title || '宿命劲敌',
    region: rival.region || '神奥',
    cityCn: rival.lastSeenLocation || '',
    kind: tier === 'late' ? 'e4' : 'trainer',
    specialtyType: 'Normal',
    style: 'hyper_offense',
    tacticCn: '与你同步成长进化的宿命劲敌攻势，压轴搭档保留底牌决胜',
    fieldId: opts.overrideFieldId || 'standard',
    auraTitle: `${rival.name}的劲敌斗魂`,
    mechanic: refLv >= 38 ? 'tera' : 'none',
    team: [],
  };

  const team: PokemonInstance[] = pickedKnown.map((entry, idx) => {
    const isAce = idx === pickedKnown.length - 1 || Boolean(entry.isAce);
    const lv = clamp(refLv + (isAce ? 2 : -Math.min(3, pickedKnown.length - 1 - idx)), 6, 96);
    const evolvedId = evolveSpeciesForLevel(entry.speciesId, lv);
    const spec: OfficialTrainerMonSpec = {
      speciesId: evolvedId,
      ace: isAce,
      moves: [],
      itemId: isAce ? 'expertbelt' : tier !== 'early' ? 'sitrusberry' : undefined,
    };
    return instantiateFromSpec(spec, lv, isAce, tier, syntheticProfile, refLv, syntheticProfile.kind);
  });

  const baseAura = resolveTrainerProfileAura(syntheticProfile, BUILTIN_AURAS);
  const opponentAura: AuraSpec = {
    ...baseAura,
    rank: auraRank,
    hooks: auraRank === 'C' ? baseAura.hooks.slice(0, 1) : baseAura.hooks,
    statMultipliers: auraRank === 'C' ? {} : baseAura.statMultipliers,
  };

  return {
    kind: syntheticProfile.kind,
    tier,
    fullPower: tier === 'late',
    referenceLevel: refLv,
    opponentTrainerId: syntheticProfile.id,
    opponentName: rival.name,
    opponentTitle: `${rival.title || '宿命劲敌'}（${rival.badgesCount || 0} 枚徽章）`,
    opponentTactic: '⚡ 宿命劲敌 · 同步成长进化与王牌压轴强攻',
    opponentStyle: 'hyper_offense',
    opponentStyleLabel: '⚡ 强攻速推',
    opponentPreferredMechanic: syntheticProfile.mechanic,
    opponentAura,
    opponentBossAura: null,
    opponentMechanicsLimit: refLv >= 38 ? 1 : 0,
    opponentTeam: team,
    fieldId: opts.overrideFieldId || 'standard',
  };
}

export interface OpponentAiClassificationInput {
  kind: BattleKind;
  explicitAiDifficulty?: BattleAiDifficulty | null;
  officialProfile?: OfficialTrainerProfile | null;
  isDynamicRival?: boolean;
  diyAiDifficulty?: BattleAiDifficulty | null;
  opponentName?: string;
  opponentTitle?: string;
  opponentTeam?: PokemonInstance[];
  playerPartyLevel?: number;
}

/**
 * Resolve the opponent's canonical 12-tier Battle AI archetype from their ecological/social identity:
 * - wild / wild_elite (totems, alphas, pack leaders, wild legendaries/mythicals)
 * - casual (novice trainers) / regular (standard route trainers)
 * - villain_grunt (> casual, < tactical, aggressive) / villain_elite_grunt (~ tactical, aggressive + status-heavy)
 * - tactical (ace/veteran trainers) / gym (Gym Leaders) / villain_admin (> gym, < e4)
 * - rival (growth-scaled + learns & counters playerBattleHabits)
 * - e4 (Elite Four & normal Villain Bosses) / champion (Champions & Legendary-armed Bosses)
 */
export function classifyOpponentAiArchetype(input: OpponentAiClassificationInput): BattleAiDifficulty {
  if (input.explicitAiDifficulty && BATTLE_AI_DIFFICULTY_META[input.explicitAiDifficulty]) {
    return input.explicitAiDifficulty;
  }
  if (input.diyAiDifficulty && BATTLE_AI_DIFFICULTY_META[input.diyAiDifficulty]) {
    return input.diyAiDifficulty;
  }
  if (input.isDynamicRival) {
    return 'rival';
  }

  const identifyText = `${input.opponentName || ''} ${input.opponentTitle || ''}`.trim();
  const oppMons = input.opponentTeam || [];
  const maxOppLv = oppMons.length > 0 ? Math.max(...oppMons.map(m => m.level || 1)) : 15;

  // 1. Wild & Legendary Boss Encounters
  if (input.kind === 'boss_legendary') {
    return 'wild_elite';
  }
  if (input.kind === 'wild') {
    const hasTotemOrLeaderKeyword =
      /霸主|头目|首领|最强|王者|领主|守护神|远古|悖谬|异兽|传说|幻之|Totem|Alpha|Apex|Boss/i.test(identifyText);
    const hasHighBstOrBossFlag = oppMons.some(m => {
      if (m.bossKind) return true;
      const sp = dex9.species.get(m.speciesId);
      if (!sp?.exists) return false;
      const bst =
        sp.baseStats.hp + sp.baseStats.atk + sp.baseStats.def + sp.baseStats.spa + sp.baseStats.spd + sp.baseStats.spe;
      const tags = (sp.tags || []).map(t => String(t).toLowerCase());
      return (
        bst >= 570 ||
        tags.some(t => t.includes('legendary') || t.includes('mythical') || t.includes('ultrabeast') || t.includes('paradox'))
      );
    });
    const overleveledAlpha =
      typeof input.playerPartyLevel === 'number' &&
      input.playerPartyLevel > 0 &&
      maxOppLv >= input.playerPartyLevel + 8 &&
      maxOppLv >= 25;
    return hasTotemOrLeaderKeyword || hasHighBstOrBossFlag || overleveledAlpha ? 'wild_elite' : 'wild';
  }

  // 2. Official Canonical Roster Characters
  if (input.officialProfile) {
    const rc = input.officialProfile.roleClass;
    if (rc === 'rival' || rc === 'staged_foe') {
      return 'rival';
    }
    if (rc === 'villain_admin') {
      return 'villain_admin';
    }
    if (rc === 'villain_boss') {
      if (input.kind === 'gym') return 'gym'; // Giovanni as Viridian Gym Leader!
      return input.kind === 'champion' ? 'champion' : 'e4';
    }
    if (input.kind === 'champion') return 'champion';
    if (input.kind === 'e4') return 'e4';
    if (input.kind === 'gym') return 'gym';
    if (input.officialProfile.roleClass === 'elite_npc') {
      return maxOppLv >= 58 ? 'e4' : 'tactical';
    }
    return 'gym';
  }

  // 3. Generic Villain Organization Grunts / Elite Grunts / Generic Admins
  const isVillainOrg =
    /火箭队|熔岩队|海洋队|银河队|等离子队|闪焰队|骷髅队|以太基金会|天星队|呐喊团|暗影队|盗猎|偷猎|反派/.test(identifyText) ||
    /手下|小兵|杂兵|团员|喽啰|Grunt/i.test(identifyText);
  if (isVillainOrg) {
    if (/首领|老大|魁首|Boss/i.test(identifyText)) {
      return input.kind === 'champion' ? 'champion' : 'e4';
    }
    if (/干部|执行官|指挥官|七贤人|科学家头目|Admin|Executive/i.test(identifyText)) {
      return 'villain_admin';
    }
    if (/精锐|高级|护卫|小队长|队长|分队长|特工|暗影精锐|干部候补|Elite/i.test(identifyText)) {
      return 'villain_elite_grunt';
    }
    return 'villain_grunt';
  }

  // 4. Generic Rivals & Non-Roster League / Route Trainers
  if (/劲敌|宿敌|Rival/i.test(identifyText)) {
    return 'rival';
  }
  if (input.kind === 'champion') return 'champion';
  if (input.kind === 'e4') return 'e4';
  if (input.kind === 'gym') return 'gym';

  if (
    /精英训练家|王牌训练家|老手|达人|名门|龙之使者|空手道王|战斗少女|超能力者|退魔师|对战开拓|馆主候补|准天王|名师|Ace Trainer|Veteran/i.test(
      identifyText,
    )
  ) {
    return 'tactical';
  }
  if (
    /短裤小子|捕虫少年|迷你裙|幼儿园|学徒|新手|初学者|小学生|露营少年|野餐女孩|Youngster|Bug Catcher|Lass|Preschooler/i.test(
      identifyText,
    ) ||
    maxOppLv <= 14
  ) {
    return 'casual';
  }
  return 'regular';
}

/** Merge a completed battle's player action delta into persistent save habits */
export function mergePlayerBattleHabits(
  prev: PlayerBattleHabits | undefined | null,
  delta: Partial<PlayerBattleHabits> | undefined | null,
  wasRivalBattle: boolean,
): PlayerBattleHabits {
  const base: PlayerBattleHabits = {
    totalTurns: prev?.totalTurns || 0,
    battlesRecorded: prev?.battlesRecorded || 0,
    rivalEncounters: prev?.rivalEncounters || 0,
    setupCount: prev?.setupCount || 0,
    switchCount: prev?.switchCount || 0,
    hazardStatusCount: prev?.hazardStatusCount || 0,
    earlyMechanicCount: prev?.earlyMechanicCount || 0,
    priorityMoveCount: prev?.priorityMoveCount || 0,
    moveTypeCounts: { ...(prev?.moveTypeCounts || {}) },
  };
  if (!delta) {
    if (wasRivalBattle) base.rivalEncounters += 1;
    return base;
  }
  const addedTurns = Math.max(0, Number(delta.totalTurns || 0));
  base.totalTurns += addedTurns;
  if (addedTurns > 0) base.battlesRecorded += 1;
  if (wasRivalBattle) base.rivalEncounters += 1;
  base.setupCount += Math.max(0, Number(delta.setupCount || 0));
  base.switchCount += Math.max(0, Number(delta.switchCount || 0));
  base.hazardStatusCount += Math.max(0, Number(delta.hazardStatusCount || 0));
  base.earlyMechanicCount += Math.max(0, Number(delta.earlyMechanicCount || 0));
  base.priorityMoveCount += Math.max(0, Number(delta.priorityMoveCount || 0));
  if (delta.moveTypeCounts) {
    for (const [t, c] of Object.entries(delta.moveTypeCounts)) {
      const n = Math.max(0, Number(c || 0));
      if (n > 0) base.moveTypeCounts[t] = (base.moveTypeCounts[t] || 0) + n;
    }
  }
  return base;
}
