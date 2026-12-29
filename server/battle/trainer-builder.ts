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
  AuraSpec,
  BattleKind,
  DynamicFieldId,
  PartnerTier,
  PokemonInstance,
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
  referenceLevel: number;
  opponentTrainerId: string;
  opponentName: string;
  opponentTitle: string;
  opponentTactic: string;
  opponentStyle: TrainerBattleStyleId;
  opponentStyleLabel: string;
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
): OfficialTrainerMonSpec[] {
  const full = profile.team;
  if (full.length <= 2 || tier === 'late' || profile.kind === 'e4' || profile.kind === 'champion') {
    return full.slice(0, 6);
  }
  const aceIdx = full.findIndex(m => m.ace);
  const aceMon = aceIdx >= 0 ? full[aceIdx] : full[full.length - 1];
  const others = full.filter(m => m !== aceMon);
  const desiredCount = tier === 'early' ? Math.min(full.length, full.length >= 4 ? 3 : 2) : Math.min(full.length, 4);
  const pickedOthers = others.slice(0, Math.max(0, desiredCount - 1));
  return [...pickedOthers, aceMon];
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
  const tier = resolveTier(profile, partyRefLevel);
  const aceLv = computeAceLevel(profile, tier, partyRefLevel);

  let team: PokemonInstance[];
  const hasExplicitOverride = Array.isArray(opts.overrideSpeciesIds) && opts.overrideSpeciesIds.length > 0;

  if (hasExplicitOverride) {
    const speciesList = opts.overrideSpeciesIds!;
    const lvList = opts.overrideLevels || [];
    team = speciesList.slice(0, 6).map((rawSid, idx) => {
      const sp = store.findSpecies(rawSid);
      const normSid = toId(sp?.id || rawSid);
      const isAce = idx === speciesList.length - 1;
      const lv = clamp(
        lvList[idx] || Math.max(10, aceLv - (speciesList.length - 1 - idx) * 2),
        5,
        100,
      );
      // Match against canonical profile spec so curated moves/items/nature still apply when LLM names a signature mon
      const matchedSpec = profile.team.find(
        m => toId(m.speciesId) === normSid || toId(m.earlySpecies) === normSid,
      );
      if (matchedSpec) {
        const specOverride: OfficialTrainerMonSpec = {
          ...matchedSpec,
          speciesId: sp?.id || matchedSpec.speciesId,
          earlySpecies: undefined,
        };
        return instantiateFromSpec(specOverride, lv, isAce, tier, profile, partyRefLevel, kind);
      }
      const fallbackSpec: OfficialTrainerMonSpec = {
        speciesId: sp?.id || 'pikachu',
        ace: isAce,
        moves: [],
      };
      return instantiateFromSpec(fallbackSpec, lv, isAce, tier, profile, partyRefLevel, kind);
    });
  } else {
    const picked = selectTeamSpecs(profile, tier);
    team = picked.map((spec, idx) => {
      const isAce = idx === picked.length - 1 || Boolean(spec.ace);
      const offset = isAce ? 0 : Math.min(4, picked.length - 1 - idx);
      const lv = clamp(aceLv - offset, 8, 100);
      return instantiateFromSpec(spec, lv, isAce, tier, profile, partyRefLevel, kind);
    });
  }

  const styleMeta = TRAINER_BATTLE_STYLES[profile.style];
  const resolvedAura =
    (opts.overrideAuraId ? BUILTIN_AURAS.find(a => a.id === opts.overrideAuraId) : undefined) ||
    resolveTrainerProfileAura(profile, BUILTIN_AURAS);
  const opponentBossAura = profile.id.startsWith('trial_alola_')
    ? BUILTIN_AURAS.find(a => a.id === 'aura_totem') || null
    : null;

  const mechLimit =
    kind === 'champion' || kind === 'e4'
      ? 3
      : profile.id.startsWith('frontier_')
        ? 2
        : tier === 'early'
          ? (profile.mechanic === 'none' ? 1 : 1)
          : 2;

  return {
    kind,
    tier,
    referenceLevel: partyRefLevel,
    opponentTrainerId: profile.id,
    opponentName: profile.name,
    opponentTitle: opts.overrideTitle || profile.title,
    opponentTactic: opts.overrideTactic || `${styleMeta.icon} ${styleMeta.labelCn} · ${profile.tacticCn}`,
    opponentStyle: profile.style,
    opponentStyleLabel: `${styleMeta.icon} ${styleMeta.labelCn}`,
    rewardBadgeId: profile.badgeId,
    opponentAura: resolvedAura,
    opponentBossAura,
    opponentMechanicsLimit: mechLimit,
    opponentTeam: team,
    fieldId: opts.overrideFieldId || profile.fieldId,
  };
}
