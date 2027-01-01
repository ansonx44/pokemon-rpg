import crypto from 'crypto';
import { Dex } from '@pkmn/dex';
import { BUILTIN_AURAS } from '../../shared/constants';
import {
  OfficialTrainerMonSpec,
  OfficialTrainerProfile,
  TRAINER_BATTLE_STYLES,
  resolveTrainerProfileAura,
} from '../../shared/trainers-roster';
import type {
  AuraRank,
  AuraSpec,
  BattleKind,
  DynamicFieldId,
  PartnerTier,
  PokemonInstance,
  RivalEntry,
  StatsBlock,
  TrainerBattleStyleId,
} from '../../shared/types';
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
  const kind: BattleKind = opts.requestedKind && opts.requestedKind !== 'wild' ? opts.requestedKind : profile.kind;
  const partyRefLevel = clamp(
    opts.playerPartyLevel !== undefined
      ? Number(opts.playerPartyLevel)
      : opts.playerParty && opts.playerParty.length > 0
        ? computeTrimmedPartyLevel(opts.playerParty)
        : Number(opts.playerBaseLevel) || Number(opts.playerCommandLevel) || 15,
    5,
    100,
  );
  const isFullPower =
    Boolean(opts.fullPower) ||
    profile.kind === 'e4' ||
    profile.kind === 'champion' ||
    (profile.kind === 'gym' && typeof opts.regionalBadgeCount === 'number' && opts.regionalBadgeCount >= 8);

  // Badge-calibrated reference level for Dynamic Gym Test Track vs. Full-Power Track
  const badgeRefFloor =
    !isFullPower && profile.kind === 'gym' && typeof opts.regionalBadgeCount === 'number'
      ? 12 + Math.min(7, Math.max(0, opts.regionalBadgeCount)) * 5
      : partyRefLevel;
  const effectiveRefLv = isFullPower
    ? Math.max(66, partyRefLevel)
    : profile.kind === 'gym'
      ? clamp(Math.round(partyRefLevel * 0.65 + badgeRefFloor * 0.35), 11, 62)
      : partyRefLevel;

  const tier: TrainerScalingTier = isFullPower ? 'late' : resolveTier(profile, effectiveRefLv);
  const aceLv = isFullPower
    ? clamp(Math.max(profile.kind === 'champion' ? 72 : 66, partyRefLevel + 3), 65, 92)
    : computeAceLevel(profile, tier, effectiveRefLv);

  // Dual-Track Official Roster Integrity:
  // NEVER let LLM `<battle_trigger>` `overrideSpeciesIds` wipe out an official trainer's canonical team!
  // Only promote a mentioned non-ace team member to lead slot #0 so story lead-in prose matches 100%!
  let picked = selectTeamSpecs(profile, tier, isFullPower, opts.regionalBadgeCount);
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

  const team: PokemonInstance[] = picked.map((spec, idx) => {
    const isAce = idx === picked.length - 1 || Boolean(spec.ace);
    const offset = isAce ? 0 : Math.min(4, picked.length - 1 - idx);
    const lv = clamp(aceLv - offset, 8, 100);
    return instantiateFromSpec(spec, lv, isAce, tier, profile, effectiveRefLv, kind);
  });

  const styleMeta = TRAINER_BATTLE_STYLES[profile.style];
  let resolvedAura: AuraSpec | null =
    (opts.overrideAuraId ? BUILTIN_AURAS.find(a => a.id === opts.overrideAuraId) : undefined) ||
    resolveTrainerProfileAura(profile, BUILTIN_AURAS);

  // Scale down Gym Leader's Aura during early badge tests (0~2 badges -> B-rank single effect) so 1st Gym isn't unfair
  if (!isFullPower && profile.kind === 'gym' && tier === 'early' && resolvedAura && resolvedAura.rank !== 'C') {
    resolvedAura = {
      ...resolvedAura,
      rank: 'B',
      title: `${resolvedAura.title}（道馆考核压制）`,
      hooks: resolvedAura.hooks.slice(0, 1),
      statMultipliers: Object.fromEntries(Object.entries(resolvedAura.statMultipliers || {}).slice(0, 1)),
    };
  }

  const opponentBossAura = profile.id.startsWith('trial_alola_')
    ? BUILTIN_AURAS.find(a => a.id === 'aura_totem') || null
    : null;

  // Mechanic limit discipline:
  // - 0~1 badge early Gym tests or `profile.mechanic === 'none'`: 0 mechanics!
  // - Regular Gym / Elite / Rival: 1 mechanic (strictly reserved for Ace by Battle AI!)
  // - Full-Power E4 / Champion: 1~2 mechanics
  const isEarlyZeroMechGym =
    !isFullPower &&
    profile.kind === 'gym' &&
    ((typeof opts.regionalBadgeCount === 'number' && opts.regionalBadgeCount <= 1) || effectiveRefLv <= 20);
  const mechLimit =
    profile.mechanic === 'none' || isEarlyZeroMechGym
      ? 0
      : kind === 'champion'
        ? 2
        : 1;

  const trackBadgeLabel =
    profile.kind === 'gym'
      ? isFullPower
        ? '【主力真本领阵容】'
        : `【道馆挑战考核阵容${typeof opts.regionalBadgeCount === 'number' ? ` · 第${Math.min(8, opts.regionalBadgeCount + 1)}枚徽章阶` : ''}】`
      : '';

  return {
    kind,
    tier,
    fullPower: isFullPower,
    referenceLevel: effectiveRefLv,
    opponentTrainerId: profile.id,
    opponentName: profile.name,
    opponentTitle: opts.overrideTitle || `${profile.title}${trackBadgeLabel ? ` ${trackBadgeLabel}` : ''}`,
    opponentTactic: opts.overrideTactic || `${styleMeta.icon} ${styleMeta.labelCn} · ${profile.tacticCn}`,
    opponentStyle: profile.style,
    opponentStyleLabel: `${styleMeta.icon} ${styleMeta.labelCn}`,
    opponentPreferredMechanic: isEarlyZeroMechGym ? 'none' : profile.mechanic,
    rewardBadgeId: profile.badgeId,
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
