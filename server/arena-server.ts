import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  BattleAiDifficulty,
  BattleConfig,
  BattleDifficultyMode,
  BattleKind,
  BattlePlayerAction,
  DynamicFieldId,
  PartnerTier,
  PhysicsVerdict,
  PokemonInstance,
} from '../shared/types';
import {
  BATTLE_AI_DIFFICULTY_META,
  BATTLE_AI_DIFFICULTY_ORDER,
  BATTLE_DIFFICULTY_MODE_META,
  BATTLE_DIFFICULTY_MODE_ORDER,
  BUILTIN_AURAS,
  DYNAMIC_FIELDS,
  TYPE_CHART,
  TYPE_CN,
  normalizeBattleDifficultyMode,
  resolveBattleAiDifficulty,
} from '../shared/constants';
import { DATA_DIR, store } from './data/store';
import { ModdedPokemonBattle, activeBattles, calculatePokemonStatsSummary } from './battle/modded-engine';
import {
  buildOfficialTrainerBattleSetup,
  classifyOpponentAiArchetype,
  computeTrimmedPartyLevel,
} from './battle/trainer-builder';
import { OFFICIAL_TRAINER_ROSTER, TRAINER_BATTLE_STYLES } from '../shared/trainers-roster';
import { evaluateLocalPhysicsPreset, type PhysicsJudgeContext } from './battle/physics-judge';
import { getSpeciesFullLearnset } from './battle/move-pool';
import { checkGithubUpdate, getUpdateProgress, startInPlaceUpdate } from './update-checker';

store.load();

const app = express();
app.use(cors());
app.use(express.json({ limit: '6mb' }));

const ARENA_TEAMS_PATH = path.join(DATA_DIR, 'arena_teams.json');

interface ArenaSavedTeam {
  id: string;
  name: string;
  description?: string;
  isBuiltin?: boolean;
  updatedAt: string;
  team: PokemonInstance[];
}

function createArenaPokemon(
  speciesQuery: string,
  level: number,
  opts?: Partial<PokemonInstance>,
): PokemonInstance {
  const sp = store.findSpecies(speciesQuery) || store.speciesList[24] || store.speciesList[0];
  const allLevelUpLearned = (sp.levelUpMoves || [])
    .filter(([lv]) => lv <= level)
    .map(([, mv]) => mv);
  const learned = allLevelUpLearned.slice(-4);
  const resolvedMoves = (
    opts?.moves && opts.moves.length > 0
      ? opts.moves
      : learned.length > 0
        ? learned
        : ['tackle', 'quickattack']
  )
    .map(m => {
      const clean = String(m || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (store.movesById[clean]) return clean;
      const byCn = Object.values(store.movesById).find(x => x.nameCn === m);
      return byCn ? byCn.id : clean || 'tackle';
    })
    .filter(Boolean)
    .slice(0, 4);

  const rawAb = (opts?.abilityId || sp.abilities[0] || 'pressure').toLowerCase().replace(/[^a-z0-9]/g, '');
  const legalAbs = new Set([
    ...(sp.abilities || []).map(a => a.toLowerCase().replace(/[^a-z0-9]/g, '')),
    ...(sp.hiddenAbility ? [sp.hiddenAbility.toLowerCase().replace(/[^a-z0-9]/g, '')] : []),
  ]);
  const isIllegal = opts?.isIllegalAbility !== undefined ? Boolean(opts.isIllegalAbility) : !legalAbs.has(rawAb);

  const itemId = (opts?.itemId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const lv = Math.max(1, Math.min(100, Number(level) || 50));

  return {
    uid: opts?.uid || `arena_${crypto.randomBytes(4).toString('hex')}`,
    speciesId: sp.id,
    speciesNum: sp.num,
    nameCn: opts?.nameCn || sp.nameCn,
    nickname: opts?.nickname || undefined,
    level: lv,
    exp: 0,
    nextLevelExp: Math.round(16 * lv + 0.6 * lv * lv),
    gender: opts?.gender || 'M',
    shiny: Boolean(opts?.shiny),
    abilityId: rawAb,
    abilityCn: opts?.abilityCn || store.getAbilityCn(rawAb),
    isIllegalAbility: isIllegal,
    nature: opts?.nature || 'Hardy',
    ivs: opts?.ivs || { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
    evs: opts?.evs || { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    moves: resolvedMoves.length > 0 ? resolvedMoves : ['tackle'],
    learnedMoves: Array.from(new Set([...resolvedMoves, ...allLevelUpLearned])),
    itemId,
    itemCn: itemId ? store.getItemCn(itemId) : '',
    ballId: opts?.ballId || 'pokeball',
    happiness: opts?.happiness ?? 220,
    teraType: opts?.teraType || sp.types[0] || 'Normal',
    isPartner: Boolean(opts?.isPartner),
    partnerTier: opts?.partnerTier || 'none',
    partnerFocus: opts?.partnerFocus || [],
    bossKind: opts?.bossKind || 'none',
  };
}

function buildBuiltinPresetTeams(): ArenaSavedTeam[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'preset_classic_65',
      name: '🌟 经典全能主力队 (Lv.65)',
      description: '攻防平衡、涵盖 Mega/太晶/联防与先制收割，适合直接挑战小霞、竹兰或 6 档 AI',
      isBuiltin: true,
      updatedAt: now,
      team: [
        createArenaPokemon('garchomp', 65, {
          nature: 'Jolly',
          itemId: 'lifeorb',
          teraType: 'Steel',
          moves: ['earthquake', 'dragonclaw', 'ironhead', 'swordsdance'],
          evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 4, spe: 252 },
          isPartner: true,
          partnerTier: 'gym',
        }),
        createArenaPokemon('charizard', 65, {
          nature: 'Timid',
          itemId: 'heavydutyboots',
          teraType: 'Fire',
          moves: ['flamethrower', 'airslash', 'solarbeam', 'roost'],
          evs: { hp: 0, atk: 0, def: 0, spa: 252, spd: 4, spe: 252 },
        }),
        createArenaPokemon('greninja', 65, {
          nature: 'Timid',
          abilityId: 'protean',
          itemId: 'choicespecs',
          teraType: 'Water',
          moves: ['scald', 'darkpulse', 'icebeam', 'uturn'],
          evs: { hp: 0, atk: 0, def: 0, spa: 252, spd: 4, spe: 252 },
        }),
        createArenaPokemon('scizor', 65, {
          nature: 'Adamant',
          abilityId: 'technician',
          itemId: 'leftovers',
          teraType: 'Steel',
          moves: ['bulletpunch', 'uturn', 'closecombat', 'swordsdance'],
          evs: { hp: 248, atk: 252, def: 0, spa: 0, spd: 8, spe: 0 },
        }),
        createArenaPokemon('gardevoir', 65, {
          nature: 'Timid',
          abilityId: 'trace',
          itemId: 'focussash',
          teraType: 'Fairy',
          moves: ['moonblast', 'psychic', 'thunderbolt', 'calmmind'],
          evs: { hp: 0, atk: 0, def: 0, spa: 252, spd: 4, spe: 252 },
        }),
        createArenaPokemon('ferrothorn', 65, {
          nature: 'Impish',
          abilityId: 'ironbarbs',
          itemId: 'rockyhelmet',
          teraType: 'Water',
          moves: ['powerwhip', 'gyroball', 'stealthrock', 'leechseed'],
          evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 4, spe: 0 },
        }),
      ],
    },
    {
      id: 'preset_fog_bait_65',
      name: '🎭 暗牌钓鱼专项测试队 (Lv.65)',
      description: '专测零读指令与暗牌迷雾：太晶幽灵卡比兽骗格斗、非法蓄电美纳斯钓电招、纯水箭龟藏冰光偷袭龙系！',
      isBuiltin: true,
      updatedAt: now,
      team: [
        createArenaPokemon('snorlax', 65, {
          nature: 'Adamant',
          abilityId: 'thickfat',
          itemId: 'leftovers',
          teraType: 'Ghost',
          moves: ['bodyslam', 'earthquake', 'crunch', 'curse'],
          evs: { hp: 252, atk: 252, def: 4, spa: 0, spd: 0, spe: 0 },
        }),
        createArenaPokemon('milotic', 65, {
          nature: 'Bold',
          abilityId: 'voltabsorb',
          isIllegalAbility: true,
          itemId: 'leftovers',
          teraType: 'Fairy',
          moves: ['scald', 'icebeam', 'recover', 'mirrorcoat'],
          evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 4, spe: 0 },
        }),
        createArenaPokemon('blastoise', 65, {
          nature: 'Modest',
          abilityId: 'torrent',
          itemId: 'focussash',
          teraType: 'Ice',
          moves: ['icebeam', 'hydropump', 'aurasphere', 'shellsmash'],
          evs: { hp: 0, atk: 0, def: 0, spa: 252, spd: 4, spe: 252 },
        }),
        createArenaPokemon('weavile', 65, {
          nature: 'Jolly',
          itemId: 'lifeorb',
          teraType: 'Ice',
          moves: ['iciclecrash', 'knockoff', 'iceshard', 'swordsdance'],
          evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 4, spe: 252 },
        }),
      ],
    },
    {
      id: 'preset_cynthia_mirror',
      name: '👑 冠军级标准 6v6 队 (Lv.68)',
      description: '竹兰同款王牌配置，适合与 Lv.6 冠军 AI 镜像高强度博弈',
      isBuiltin: true,
      updatedAt: now,
      team: [
        createArenaPokemon('garchomp', 68, {
          nature: 'Jolly',
          itemId: 'lifeorb',
          teraType: 'Steel',
          moves: ['earthquake', 'dragonclaw', 'stoneedge', 'swordsdance'],
          evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 4, spe: 252 },
          isPartner: true,
          partnerTier: 'champion',
        }),
        createArenaPokemon('milotic', 66, {
          nature: 'Bold',
          itemId: 'leftovers',
          teraType: 'Fairy',
          moves: ['scald', 'icebeam', 'recover', 'mirrorcoat'],
          evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 4, spe: 0 },
        }),
        createArenaPokemon('lucario', 67, {
          nature: 'Naive',
          itemId: 'focussash',
          teraType: 'Fighting',
          moves: ['closecombat', 'flashcannon', 'extremespeed', 'aurasphere'],
          evs: { hp: 0, atk: 128, def: 0, spa: 128, spd: 0, spe: 252 },
        }),
        createArenaPokemon('togekiss', 66, {
          nature: 'Timid',
          abilityId: 'serenegrace',
          itemId: 'leftovers',
          teraType: 'Steel',
          moves: ['airslash', 'dazzlinggleam', 'flamethrower', 'thunderwave'],
          evs: { hp: 252, atk: 0, def: 0, spa: 4, spd: 0, spe: 252 },
        }),
        createArenaPokemon('spiritomb', 66, {
          nature: 'Calm',
          itemId: 'leftovers',
          teraType: 'Dark',
          moves: ['shadowball', 'darkpulse', 'willowisp', 'suckerpunch'],
          evs: { hp: 252, atk: 0, def: 128, spa: 0, spd: 128, spe: 0 },
        }),
        createArenaPokemon('roserade', 66, {
          nature: 'Timid',
          abilityId: 'naturalcure',
          itemId: 'blacksludge',
          teraType: 'Grass',
          moves: ['energyball', 'sludgebomb', 'shadowball', 'sleeppowder'],
          evs: { hp: 0, atk: 0, def: 0, spa: 252, spd: 4, spe: 252 },
        }),
      ],
    },
    {
      id: 'preset_lv50_vgc',
      name: '⚡ Lv.50 标准平衡对战小队',
      description: '经典 50 级标准强度：沙暴/联防/反强化均衡配置',
      isBuiltin: true,
      updatedAt: now,
      team: [
        createArenaPokemon('tyranitar', 50, {
          nature: 'Adamant',
          abilityId: 'sandstream',
          itemId: 'assaultvest',
          teraType: 'Flying',
          moves: ['stoneedge', 'crunch', 'earthquake', 'icepunch'],
          evs: { hp: 252, atk: 252, def: 0, spa: 0, spd: 4, spe: 0 },
        }),
        createArenaPokemon('excadrill', 50, {
          nature: 'Jolly',
          abilityId: 'sandrush',
          itemId: 'lifeorb',
          teraType: 'Ground',
          moves: ['earthquake', 'ironhead', 'rockslide', 'swordsdance'],
          evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 4, spe: 252 },
        }),
        createArenaPokemon('rotomwash', 50, {
          nature: 'Bold',
          abilityId: 'levitate',
          itemId: 'leftovers',
          teraType: 'Steel',
          moves: ['hydropump', 'voltswitch', 'willowisp', 'protect'],
          evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 4, spe: 0 },
        }),
        createArenaPokemon('dragapult', 50, {
          nature: 'Timid',
          abilityId: 'infiltrator',
          itemId: 'choicespecs',
          teraType: 'Ghost',
          moves: ['shadowball', 'dracometeor', 'flamethrower', 'uturn'],
          evs: { hp: 0, atk: 0, def: 0, spa: 252, spd: 4, spe: 252 },
        }),
      ],
    },
  ];
}

function loadSavedTeams(): ArenaSavedTeam[] {
  const builtins = buildBuiltinPresetTeams();
  if (!fs.existsSync(ARENA_TEAMS_PATH)) return builtins;
  try {
    const raw = JSON.parse(fs.readFileSync(ARENA_TEAMS_PATH, 'utf-8'));
    const userTeams = Array.isArray(raw) ? raw.filter((t: any) => t && !t.isBuiltin && Array.isArray(t.team)) : [];
    return [...builtins, ...userTeams];
  } catch {
    return builtins;
  }
}

function saveUserTeams(allUserTeams: ArenaSavedTeam[]) {
  fs.mkdirSync(path.dirname(ARENA_TEAMS_PATH), { recursive: true });
  fs.writeFileSync(ARENA_TEAMS_PATH, JSON.stringify(allUserTeams, null, 2), 'utf-8');
}

/** Generate a strong random battle-ready team from the full National Dex */
function generateRandomTeam(count: number, level: number, allowLegendaries = false): PokemonInstance[] {
  const pool = store.speciesList.filter(sp => {
    if (sp.isMega || sp.isPrimal || sp.canGigantamax) return false;
    const bst = sp.baseStats.hp + sp.baseStats.atk + sp.baseStats.def + sp.baseStats.spa + sp.baseStats.spd + sp.baseStats.spe;
    if (bst < 440) return false;
    if (!allowLegendaries && bst >= 660) return false;
    return true;
  });

  const picked: PokemonInstance[] = [];
  const usedNums = new Set<number>();
  const competitiveItems = ['lifeorb', 'leftovers', 'focussash', 'choiceband', 'choicespecs', 'choicescarf', 'assaultvest', 'expertbelt', 'rockyhelmet', 'sitrusberry'];
  const statusGood = new Set(['swordsdance', 'dragondance', 'calmmind', 'nastyplot', 'quiverdance', 'recover', 'roost', 'slackoff', 'willowisp', 'thunderwave', 'stealthrock', 'protect', 'toxic', 'spore']);

  let guard = 0;
  while (picked.length < count && guard < 200) {
    guard++;
    const sp = pool[Math.floor(Math.random() * pool.length)];
    if (!sp || usedNums.has(sp.num)) continue;
    usedNums.add(sp.num);

    const isPhys = sp.baseStats.atk >= sp.baseStats.spa;
    const learnset = getSpeciesFullLearnset(sp.id).allMoves;

    // Pick strong STAB & coverage moves matching physical/special preference
    const atkMoves = learnset
      .filter(m => m.category !== 'Status' && m.basePower >= 60 && m.basePower <= 130)
      .sort((a, b) => {
        const scoreM = (m: typeof a) => {
          let sc = m.basePower;
          if (sp.types.includes(m.type)) sc += 38;
          if ((isPhys && m.category === 'Physical') || (!isPhys && m.category === 'Special')) sc += 32;
          if (m.accuracy === true || (typeof m.accuracy === 'number' && m.accuracy >= 90)) sc += 12;
          return sc;
        };
        return scoreM(b) - scoreM(a);
      });

    const chosenMoves: string[] = [];
    const seenTypes = new Set<string>();
    for (const m of atkMoves) {
      if (chosenMoves.length >= 3) break;
      if (chosenMoves.includes(m.id)) continue;
      if (seenTypes.has(m.type) && chosenMoves.length >= 1) continue;
      chosenMoves.push(m.id);
      seenTypes.add(m.type);
    }

    const util = learnset.find(m => statusGood.has(m.id) && !chosenMoves.includes(m.id));
    if (util && chosenMoves.length < 4) chosenMoves.push(util.id);
    for (const m of atkMoves) {
      if (chosenMoves.length >= 4) break;
      if (!chosenMoves.includes(m.id)) chosenMoves.push(m.id);
    }

    const nature = isPhys
      ? sp.baseStats.spe >= 85 ? 'Jolly' : 'Adamant'
      : sp.baseStats.spe >= 85 ? 'Timid' : 'Modest';
    const evs = isPhys
      ? sp.baseStats.spe >= 80
        ? { hp: 4, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 }
        : { hp: 252, atk: 252, def: 4, spa: 0, spd: 0, spe: 0 }
      : sp.baseStats.spe >= 80
        ? { hp: 4, atk: 0, def: 0, spa: 252, spd: 0, spe: 252 }
        : { hp: 252, atk: 0, def: 4, spa: 252, spd: 0, spe: 0 };

    const item = competitiveItems[Math.floor(Math.random() * competitiveItems.length)];
    picked.push(
      createArenaPokemon(sp.id, level, {
        nature,
        evs,
        itemId: item,
        moves: chosenMoves.length > 0 ? chosenMoves : undefined,
        teraType: sp.types[0] || 'Steel',
      }),
    );
  }
  return picked;
}

const ARENA_TEST_BAG: Record<string, number> = {
  megaring: 1,
  zpowerring: 1,
  dynamaxband: 1,
  teraorb: 1,
  fullrestore: 5,
  hyperpotion: 5,
  maxrevive: 2,
  ultraball: 10,
  masterball: 1,
};

const NATURES_LIST = [
  { id: 'Hardy', label: '勤奋 (无修正)' },
  { id: 'Adamant', label: '固执 (+物攻 -特攻)' },
  { id: 'Jolly', label: '爽朗 (+速度 -特攻)' },
  { id: 'Modest', label: '内敛 (+特攻 -物攻)' },
  { id: 'Timid', label: '胆小 (+速度 -物攻)' },
  { id: 'Bold', label: '大胆 (+物防 -物攻)' },
  { id: 'Impish', label: '淘气 (+物防 -特攻)' },
  { id: 'Calm', label: '温和 (+特防 -物攻)' },
  { id: 'Careful', label: '慎重 (+特防 -特攻)' },
  { id: 'Brave', label: '勇敢 (+物攻 -速度)' },
  { id: 'Quiet', label: '冷静 (+特攻 -速度)' },
  { id: 'Relaxed', label: '悠闲 (+物防 -速度)' },
  { id: 'Sassy', label: '自大 (+特防 -速度)' },
  { id: 'Naive', label: '天真 (+速度 -特防)' },
  { id: 'Hasty', label: '急躁 (+速度 -物防)' },
  { id: 'Lonely', label: '怕寂寞 (+物攻 -物防)' },
  { id: 'Naughty', label: '顽皮 (+物攻 -特防)' },
  { id: 'Mild', label: '慢吞吞 (+特攻 -物防)' },
  { id: 'Rash', label: '马虎 (+特攻 -特防)' },
  { id: 'Gentle', label: '温顺 (+特防 -物防)' },
  { id: 'Lax', label: '乐天 (+物防 -特防)' },
  { id: 'Docile', label: '坦率 (无修正)' },
  { id: 'Serious', label: '认真 (无修正)' },
  { id: 'Bashful', label: '害羞 (无修正)' },
  { id: 'Quirky', label: '浮躁 (无修正)' },
];

const POPULAR_ITEMS = [
  'leftovers', 'lifeorb', 'focussash', 'choiceband', 'choicespecs', 'choicescarf',
  'assaultvest', 'heavydutyboots', 'rockyhelmet', 'eviolite', 'expertbelt', 'weaknesspolicy',
  'sitrusberry', 'lumberry', 'blacksludge', 'airballoon', 'clearamulet', 'covertcloak',
  'loadeddice', 'throatspray', 'lightball', 'thickclub', 'muscleband', 'wiseglasses',
];

// ---------- Arena Meta, In-Place Auto-Update & Offline Pokedex Endpoints ----------
app.get('/api/arena/update/check', async (_req, res) => {
  res.json(await checkGithubUpdate('arena'));
});

app.post('/api/arena/update/apply', async (_req, res) => {
  res.json(await startInPlaceUpdate('arena'));
});

app.get('/api/arena/update/progress', (_req, res) => {
  res.json(getUpdateProgress());
});

app.get('/api/arena/meta', (_req, res) => {
  res.json({
    difficulties: BATTLE_AI_DIFFICULTY_ORDER.map(id => BATTLE_AI_DIFFICULTY_META[id]),
    difficultyModes: BATTLE_DIFFICULTY_MODE_ORDER.map(id => BATTLE_DIFFICULTY_MODE_META[id]),
    auras: BUILTIN_AURAS,
    fields: Object.values(DYNAMIC_FIELDS),
    natures: NATURES_LIST,
    types: Object.keys(TYPE_CN).filter(t => t !== 'Stellar').map(id => ({ id, nameCn: TYPE_CN[id] })),
    typeChart: TYPE_CHART,
    popularItems: POPULAR_ITEMS.map(id => ({
      id,
      nameCn: store.itemsById[id]?.nameCn || id,
      descCn: store.itemsById[id]?.descCn || store.itemsById[id]?.shortDesc || '',
    })),
    stats: {
      speciesCount: store.speciesList.length,
      movesCount: Object.keys(store.movesById).length,
      abilitiesCount: Object.keys(store.abilitiesById).length,
      itemsCount: Object.keys(store.itemsById).length,
      trainersCount: OFFICIAL_TRAINER_ROSTER.length,
    },
    trainerStyles: TRAINER_BATTLE_STYLES,
    officialTrainers: OFFICIAL_TRAINER_ROSTER.map(t => {
      const styleMeta = TRAINER_BATTLE_STYLES[t.style];
      const aceSpec = t.team.find(m => m.ace) || t.team[t.team.length - 1];
      const aceSp = aceSpec ? store.findSpecies(aceSpec.speciesId) : undefined;
      return {
        id: t.id,
        name: t.name,
        title: t.title,
        region: t.region,
        cityCn: t.cityCn,
        kind: t.kind,
        specialtyType: t.specialtyType,
        specialtyTypeCn: TYPE_CN[t.specialtyType] || t.specialtyType,
        style: t.style,
        styleLabel: `${styleMeta.icon} ${styleMeta.labelCn}`,
        tacticCn: t.tacticCn,
        fieldId: t.fieldId,
        fieldNameCn: DYNAMIC_FIELDS[t.fieldId]?.nameCn || '标准场地',
        mechanic: t.mechanic,
        teamCount: t.team.length,
        aceSpeciesId: aceSpec?.speciesId || 'pikachu',
        aceSpeciesNum: aceSp?.num || 25,
        aceNameCn: aceSp?.nameCn || aceSpec?.speciesId || '',
      };
    }),
  });
});

app.get('/api/arena/pokedex/species', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const typeFilter = String(req.query.type || '').trim();
  const includeForms = req.query.forms !== '0';
  const limit = Math.min(120, Math.max(10, Number(req.query.limit) || 60));
  const offset = Math.max(0, Number(req.query.offset) || 0);

  const filtered = store.speciesList.filter(sp => {
    if (!includeForms && sp.forme) return false;
    if (typeFilter && !sp.types.includes(typeFilter)) return false;
    if (!q) return true;
    return (
      sp.nameCn.toLowerCase().includes(q) ||
      sp.name.toLowerCase().includes(q) ||
      sp.id.includes(q) ||
      String(sp.num) === q
    );
  });

  res.json({
    total: filtered.length,
    items: filtered.slice(offset, offset + limit).map(sp => ({
      id: sp.id,
      num: sp.num,
      name: sp.name,
      nameCn: sp.nameCn,
      forme: sp.forme,
      types: sp.types,
      typesCn: sp.typesCn,
      baseStats: sp.baseStats,
      abilities: sp.abilities,
      abilitiesCn: (sp.abilities || []).map(a => store.getAbilityCn(a)),
      hiddenAbility: sp.hiddenAbility,
      hiddenAbilityCn: sp.hiddenAbility ? store.getAbilityCn(sp.hiddenAbility) : undefined,
    })),
  });
});

app.get('/api/arena/pokedex/species/:id/detail', (req, res) => {
  const sp = store.findSpecies(req.params.id);
  if (!sp) return res.status(404).json({ error: '未找到该宝可梦' });
  const learnset = getSpeciesFullLearnset(sp.id).allMoves;
  res.json({
    species: {
      ...sp,
      abilitiesCn: (sp.abilities || []).map(a => store.getAbilityCn(a)),
      hiddenAbilityCn: sp.hiddenAbility ? store.getAbilityCn(sp.hiddenAbility) : undefined,
    },
    learnset,
    defaultInstance: createArenaPokemon(sp.id, Number(req.query.level) || 65),
  });
});

app.get('/api/arena/pokedex/moves', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const type = String(req.query.type || '').trim();
  const limit = Math.min(120, Number(req.query.limit) || 60);
  const list = Object.values(store.movesById)
    .filter(m => {
      if (type && m.type !== type) return false;
      if (!q) return true;
      return m.nameCn.toLowerCase().includes(q) || m.name.toLowerCase().includes(q) || m.id.includes(q);
    })
    .slice(0, limit);
  res.json({ items: list });
});

app.get('/api/arena/pokedex/abilities', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const limit = Math.min(120, Number(req.query.limit) || 60);
  const list = Object.values(store.abilitiesById)
    .filter(a => !q || a.nameCn.toLowerCase().includes(q) || a.name.toLowerCase().includes(q) || a.id.includes(q))
    .slice(0, limit);
  res.json({ items: list });
});

app.get('/api/arena/pokedex/items', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const limit = Math.min(120, Number(req.query.limit) || 60);
  const list = Object.values(store.itemsById)
    .filter(it => !q || it.nameCn.toLowerCase().includes(q) || it.name.toLowerCase().includes(q) || it.id.includes(q))
    .slice(0, limit);
  res.json({ items: list });
});

app.post('/api/arena/pokemon/stats', (req, res) => {
  try {
    const raw = req.body?.pokemon as Partial<PokemonInstance>;
    const inst = createArenaPokemon(raw?.speciesId || 'pikachu', Number(raw?.level) || 50, raw);
    const summary = calculatePokemonStatsSummary(inst, 100);
    res.json({ pokemon: inst, stats: summary });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

// ---------- Saved Teams & Random Team Generator ----------
app.get('/api/arena/teams', (_req, res) => {
  res.json({ teams: loadSavedTeams() });
});

app.post('/api/arena/teams', (req, res) => {
  const { id, name, description, team } = req.body || {};
  if (!Array.isArray(team) || team.length === 0) {
    return res.status(400).json({ error: '队伍至少需要 1 只宝可梦' });
  }
  const normalized = team.slice(0, 6).map((m: Partial<PokemonInstance>) =>
    createArenaPokemon(m.speciesId || 'pikachu', Number(m.level) || 50, m),
  );
  const all = loadSavedTeams().filter(t => !t.isBuiltin);
  const targetId = id && !String(id).startsWith('preset_') ? String(id) : `team_${Date.now()}`;
  const entry: ArenaSavedTeam = {
    id: targetId,
    name: String(name || '自定义测试队').trim(),
    description: String(description || '').trim(),
    isBuiltin: false,
    updatedAt: new Date().toISOString(),
    team: normalized,
  };
  const idx = all.findIndex(t => t.id === targetId);
  if (idx >= 0) all[idx] = entry;
  else all.unshift(entry);
  saveUserTeams(all);
  res.json({ saved: entry, teams: loadSavedTeams() });
});

app.delete('/api/arena/teams/:id', (req, res) => {
  const id = req.params.id;
  if (id.startsWith('preset_')) {
    return res.status(400).json({ error: '内置示例队伍不可删除' });
  }
  const next = loadSavedTeams().filter(t => !t.isBuiltin && t.id !== id);
  saveUserTeams(next);
  res.json({ ok: true, teams: loadSavedTeams() });
});

app.post('/api/arena/random-team', (req, res) => {
  const count = Math.max(1, Math.min(6, Number(req.body?.count) || 4));
  const level = Math.max(5, Math.min(100, Number(req.body?.level) || 65));
  const allowLegendaries = Boolean(req.body?.allowLegendaries);
  res.json({ team: generateRandomTeam(count, level, allowLegendaries) });
});

// ---------- Battle Lifecycle Endpoints ----------
app.post('/api/arena/battle/start', (req, res) => {
  try {
    const body = req.body || {};
    const mode = String(body.mode || 'preset'); // 'preset' | 'official_trainer' | 'custom_enemy' | 'random_3' | 'random_6'
    const battleFormat: 'singles' | 'doubles' = body.format === 'doubles' ? 'doubles' : 'singles';
    const presetBoss = String(body.presetBoss || 'cynthia');
    const explicitDiff = body.aiDifficulty as BattleAiDifficulty | undefined;
    const difficultyMode: BattleDifficultyMode = normalizeBattleDifficultyMode(body.difficultyMode || 'normal');
    const fieldId = (body.fieldId as DynamicFieldId) || 'standard';
    const playerMechLimit = Math.max(0, Math.min(4, Number(body.playerMechanicsLimit ?? 3)));
    const oppMechLimit = Math.max(0, Math.min(4, Number(body.opponentMechanicsLimit ?? 3)));
    const enableEnemyPhysics = Boolean(body.enableEnemyPhysics);
    const pureVanilla = Boolean(body.pureVanilla);

    const rawPlayerTeam = Array.isArray(body.playerTeam) && body.playerTeam.length > 0
      ? body.playerTeam
      : buildBuiltinPresetTeams()[0].team;
    const playerTeam: PokemonInstance[] = rawPlayerTeam
      .slice(0, 6)
      .map((m: Partial<PokemonInstance>) => createArenaPokemon(m.speciesId || 'pikachu', Number(m.level) || 65, m));

    const playerAura = pureVanilla
      ? null
      : body.playerAuraId
        ? BUILTIN_AURAS.find(a => a.id === body.playerAuraId) || null
        : null;

    let opponentName = '对手训练家';
    let opponentTitle = '自定义对手';
    let opponentTactic = '全能博弈';
    let opponentStyle: BattleConfig['opponentStyle'];
    let opponentStyleLabel: string | undefined;
    let opponentPreferredMechanic: BattleConfig['opponentPreferredMechanic'];
    let opponentSignatureMoves: string[] | undefined;
    let opponentTrainerId: string | undefined;
    let opponentBossAura: BattleConfig['opponentBossAura'] = null;
    let kind: BattleKind = 'champion';
    let opponentTeam: PokemonInstance[] = [];
    let opponentAura = pureVanilla
      ? null
      : body.opponentAuraId
        ? BUILTIN_AURAS.find(a => a.id === body.opponentAuraId) || null
        : null;
    let resolvedField: DynamicFieldId = fieldId;
    let canCatch = false;
    let canRun = true;

    const avgPlayerLv = computeTrimmedPartyLevel(playerTeam);

    if (mode === 'official_trainer' && body.officialTrainerId) {
      const profile = OFFICIAL_TRAINER_ROSTER.find(t => t.id === String(body.officialTrainerId));
      if (!profile) {
        return res.status(404).json({ error: `未找到官方训练家：${body.officialTrainerId}` });
      }
      const built = buildOfficialTrainerBattleSetup(profile, {
        playerCommandLevel: 100,
        playerBaseLevel: avgPlayerLv,
        playerParty: playerTeam,
        playerPartyLevel: avgPlayerLv,
        overrideFieldId: fieldId !== 'standard' ? fieldId : undefined,
      });
      kind = built.kind;
      opponentName = built.opponentName;
      opponentTitle = built.opponentTitle;
      opponentTactic = built.opponentTactic;
      opponentStyle = built.opponentStyle;
      opponentStyleLabel = built.opponentStyleLabel;
      opponentPreferredMechanic = built.opponentPreferredMechanic;
      opponentSignatureMoves = built.opponentSignatureMoves;
      opponentTrainerId = built.opponentTrainerId;
      opponentTeam = built.opponentTeam;
      if (!pureVanilla && !opponentAura) opponentAura = built.opponentAura;
      if (!pureVanilla) opponentBossAura = built.opponentBossAura;
      resolvedField = built.fieldId;
    } else if (mode === 'custom_enemy' && Array.isArray(body.enemyTeam) && body.enemyTeam.length > 0) {
      opponentTeam = body.enemyTeam
        .slice(0, 6)
        .map((m: Partial<PokemonInstance>) => createArenaPokemon(m.speciesId || 'garchomp', Number(m.level) || avgPlayerLv, m));
      opponentName = String(body.opponentName || '自定义敌方阵容');
      opponentTitle = '全图鉴镜像测试';
      opponentTactic = '自定义阵容对抗';
      kind = 'champion';
    } else if (mode === 'random_3' || mode === 'random_6') {
      const cnt = mode === 'random_6' ? 6 : 3;
      opponentTeam = generateRandomTeam(cnt, avgPlayerLv, Boolean(body.allowLegendaries));
      opponentName = `随机${cnt}v${cnt}挑战者`;
      opponentTitle = '随机全图鉴实战';
      opponentTactic = '随机配队与临场联防';
      kind = 'e4';
    } else {
      // Built-in Boss Presets
      if (presetBoss === 'misty') {
        kind = 'gym';
        opponentName = '小霞';
        opponentTitle = '华蓝道馆馆主';
        opponentTactic = '高速水系压制与联防';
        if (!pureVanilla && !opponentAura) opponentAura = BUILTIN_AURAS.find(a => a.id === 'aura_misty') || null;
        if (fieldId === 'standard') resolvedField = 'flooded_cave';
        opponentTeam = [
          createArenaPokemon('starmie', Math.max(45, avgPlayerLv - 2), { nature: 'Timid', itemId: 'lifeorb', moves: ['surf', 'icebeam', 'thunderbolt', 'recover'], teraType: 'Water' }),
          createArenaPokemon('gyarados', Math.max(48, avgPlayerLv), { nature: 'Jolly', itemId: 'leftovers', moves: ['waterfall', 'earthquake', 'icefang', 'dragondance'], isPartner: true, partnerTier: 'gym', teraType: 'Flying' }),
          createArenaPokemon('milotic', Math.max(47, avgPlayerLv - 1), { nature: 'Bold', itemId: 'leftovers', moves: ['scald', 'icebeam', 'recover', 'mirrorcoat'], teraType: 'Fairy' }),
        ];
      } else if (presetBoss === 'dialga') {
        kind = 'boss_legendary';
        opponentName = '帝牙卢卡';
        opponentTitle = '时间之神·传说降临';
        opponentTactic = '两阶段锁血破盾与时空领域';
        if (!pureVanilla && !opponentAura) opponentAura = BUILTIN_AURAS.find(a => a.id === 'aura_dialga') || null;
        if (fieldId === 'standard') resolvedField = 'ancient_ruins';
        canCatch = true;
        opponentTeam = [
          createArenaPokemon('dialga', Math.max(70, avgPlayerLv + 6), {
            bossKind: 'legendary',
            nature: 'Modest',
            moves: ['roaroftime', 'flashcannon', 'earthpower', 'thunder'],
            teraType: 'Steel',
          }),
        ];
      } else if (presetBoss === 'wild') {
        kind = 'wild';
        const chosen = ['zoroark', 'mimikyu', 'scizor', 'garchomp', 'dragapult', 'tinkaton'][Math.floor(Math.random() * 6)];
        const isShiny = Math.random() < 0.35;
        opponentName = `野生${store.findSpecies(chosen)?.nameCn || chosen}`;
        opponentTitle = isShiny ? '闪光异色个体' : '野外遭遇';
        opponentTactic = '野生本能';
        opponentAura = null;
        if (fieldId === 'standard') resolvedField = 'dense_forest';
        canCatch = true;
        opponentTeam = [
          createArenaPokemon(chosen, Math.max(10, avgPlayerLv - 3), {
            shiny: isShiny,
            abilityId: isShiny ? 'hugepower' : undefined,
            isIllegalAbility: isShiny,
          }),
        ];
      } else {
        // Cynthia Champion Default
        kind = 'champion';
        opponentName = '竹兰';
        opponentTitle = '神奥冠军';
        opponentTactic = '全能压制、流星群核爆、防守太晶与反强化';
        opponentSignatureMoves = ['dracometeor', 'aurasphere'];
        if (!pureVanilla && !opponentAura) opponentAura = BUILTIN_AURAS.find(a => a.id === 'aura_cynthia') || null;
        if (fieldId === 'standard') resolvedField = 'ancient_ruins';
        opponentTeam = [
          createArenaPokemon('garchomp', Math.max(65, avgPlayerLv), { nature: 'Naive', isPartner: true, partnerTier: 'champion', moves: ['earthquake', 'dracometeor', 'dragonrush', 'swordsdance'], itemId: 'lifeorb', teraType: 'Steel' }),
          createArenaPokemon('milotic', Math.max(63, avgPlayerLv - 1), { nature: 'Bold', isPartner: true, partnerTier: 'champion', moves: ['scald', 'icebeam', 'recover', 'mirrorcoat'], itemId: 'leftovers', teraType: 'Fairy' }),
          createArenaPokemon('lucario', Math.max(64, avgPlayerLv - 1), { nature: 'Naive', isPartner: true, partnerTier: 'champion', moves: ['closecombat', 'flashcannon', 'extremespeed', 'aurasphere'], itemId: 'focussash', teraType: 'Fighting' }),
          createArenaPokemon('togekiss', Math.max(63, avgPlayerLv - 2), { nature: 'Timid', abilityId: 'serenegrace', moves: ['airslash', 'dazzlinggleam', 'flamethrower', 'thunderwave'], itemId: 'leftovers', teraType: 'Steel' }),
        ];
      }
    }

    const matchedOfficialForArena =
      mode === 'official_trainer' && body.officialTrainerId
        ? OFFICIAL_TRAINER_ROSTER.find(t => t.id === String(body.officialTrainerId))
        : undefined;
    const aiDifficulty = classifyOpponentAiArchetype({
      kind,
      explicitAiDifficulty: explicitDiff,
      officialProfile: matchedOfficialForArena,
      opponentName,
      opponentTitle,
      opponentTeam,
      playerPartyLevel: avgPlayerLv,
    });

    const cfg: BattleConfig = {
      kind,
      format: battleFormat,
      allowNoPP: true,
      allowMultiMechanics: true,
      playerName: String(body.playerName || '测试训练家'),
      playerCommandLevel: 100, // Full command control in Arena test build
      playerVitality: 3,
      playerMaxVitality: 3,
      playerTeam,
      playerAura,
      playerMechanicsLimit: pureVanilla ? Math.min(1, playerMechLimit) : playerMechLimit,
      opponentName,
      opponentTitle,
      opponentTactic,
      opponentStyle,
      opponentStyleLabel,
      opponentPreferredMechanic,
      opponentSignatureMoves,
      opponentTrainerId,
      opponentTeam,
      opponentAura,
      opponentBossAura,
      opponentMechanicsLimit: kind === 'wild' ? 0 : pureVanilla ? Math.min(1, oppMechLimit) : oppMechLimit,
      fieldId: resolvedField,
      canCatch,
      canRun,
      aiDifficulty,
      difficultyMode,
      enableEnemyPhysics: pureVanilla ? false : enableEnemyPhysics,
      bagItems: { ...ARENA_TEST_BAG },
    };

    const battle = new ModdedPokemonBattle(cfg);
    activeBattles.set(battle.battleId, battle);
    res.json(battle.getSnapshot());
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/arena/battle/:battleId/action', (req, res) => {
  const battle = activeBattles.get(req.params.battleId);
  if (!battle) return res.status(404).json({ error: '战斗实例不存在或已结束' });
  const action = req.body as BattlePlayerAction;

  let physicsVerdict: PhysicsVerdict | null = null;
  if (action.type === 'move' && action.physicsPreset && action.physicsPreset !== 'none') {
    const preSnap = battle.getSnapshot();
    const pMon = preSnap.playerActive;
    const oMon = preSnap.opponentActive;
    const chosenMove = pMon?.moves?.[action.moveIndex ?? 0];
    if (pMon && oMon && chosenMove) {
      const judgeCtx: PhysicsJudgeContext = {
        playerMon: pMon,
        opponentMon: oMon,
        moveNameCn: chosenMove.nameCn,
        moveType: chosenMove.type,
        movePower: chosenMove.basePower,
        field: preSnap.field,
        weather: preSnap.weather,
        preset: action.physicsPreset,
      };
      physicsVerdict = evaluateLocalPhysicsPreset(judgeCtx);
    }
  }

  const snap = battle.submitAction(action, physicsVerdict);
  res.json(snap);
});

app.put('/api/arena/battle/:battleId/difficulty', (req, res) => {
  const battle = activeBattles.get(req.params.battleId);
  if (!battle) return res.status(404).json({ error: '战斗实例不存在' });
  const rawMode = req.body?.difficultyMode || req.body?.mode;
  if (rawMode) {
    return res.json(battle.setDifficultyMode(normalizeBattleDifficultyMode(String(rawMode))));
  }
  const difficulty = String(req.body?.difficulty || '');
  if (difficulty === 'easy' || difficulty === 'normal' || difficulty === 'hard') {
    return res.json(battle.setDifficultyMode(difficulty));
  }
  if (!BATTLE_AI_DIFFICULTY_META[difficulty as BattleAiDifficulty]) {
    return res.status(400).json({ error: '无效的对战难度设置' });
  }
  res.json(battle.setAiDifficulty(difficulty as BattleAiDifficulty));
});

app.post('/api/arena/battle/:battleId/close', (req, res) => {
  activeBattles.delete(req.params.battleId);
  res.json({ ok: true });
});

// ---------- Serve Built Arena Frontend ----------
const clientDistDir = process.env.POKEMON_ARENA_CLIENT_DIR
  ? path.resolve(process.env.POKEMON_ARENA_CLIENT_DIR)
  : path.resolve(process.cwd(), 'dist-arena', 'client');

if (fs.existsSync(path.join(clientDistDir, 'arena.html'))) {
  app.use(express.static(clientDistDir));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(clientDistDir, 'arena.html'));
  });
} else if (fs.existsSync(path.join(clientDistDir, 'index.html'))) {
  app.use(express.static(clientDistDir));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 0);
const server = app.listen(PORT, '127.0.0.1', () => {
  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : PORT;
  console.log(`[PokemonArena Server] Listening on http://127.0.0.1:${actualPort}`);
  console.log(`POKEMON_ARENA_READY:${actualPort}`);
});
