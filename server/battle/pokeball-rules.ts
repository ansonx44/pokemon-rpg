import { Dex } from '@pkmn/sim';
import { BAG_ITEM_CATALOG, DYNAMIC_FIELDS } from '../../shared/constants';
import { store } from '../data/store';

/**
 * Complete Poké Ball capture mechanics based on each ball's LAST MAINLINE APPEARANCE generation:
 * - Gen IX (Scarlet & Violet): Poké, Great, Ultra, Master, Premier, Luxury, Heal, Friend,
 *   Quick, Dusk, Dive (in/on water!), Lure (in/on water!), Net, Repeat, Timer, Nest,
 *   Level, Love, Fast, Moon, Heavy, Dream, Beast, Safari, Sport, Cherish, Strange.
 * - Gen IV (Pal Park): Park Ball (guaranteed capture).
 */

/** Ultra Beasts (Gen VII–IX): Beast Ball = 5x, all other non-Master/Park balls = 0.1x */
const ULTRA_BEAST_NUMS = new Set<number>([
  793, // Nihilego 虚吾伊德
  794, // Buzzwole 爆肌蚊
  795, // Pheromosa 费洛美螂
  796, // Xurkitree 电束木
  797, // Celesteela 铁火辉夜
  798, // Kartana 纸御剑
  799, // Guzzlord 恶食大王
  803, // Poipole 毒贝比
  804, // Naganadel 四颚针龙
  805, // Stakataka 垒磊石
  806, // Blacephalon 砰头小丑
]);

/** Moon Stone evolutionary families (Gen IX Moon Ball 4x): Nidoran♀/♂, Clefairy, Jigglypuff, Skitty, Munna lines */
const MOON_STONE_FAMILY_NUMS = new Set<number>([
  29, 30, 31,   // Nidoran♀ -> Nidorina -> Nidoqueen
  32, 33, 34,   // Nidoran♂ -> Nidorino -> Nidoking
  173, 35, 36,  // Cleffa -> Clefairy -> Clefable
  174, 39, 40,  // Igglybuff -> Jigglypuff -> Wigglytuff
  300, 301,     // Skitty -> Delcatty
  517, 518,     // Munna -> Musharna
]);

export interface BallCatchContext {
  ballId: string;
  turn: number; // 1-based current battle turn
  fieldId?: string;
  locationName?: string;
  timeOfDay?: string;
  targetInWater?: boolean;
  isDarkOrCave?: boolean;
  ownedSpeciesNums?: Set<number>;
  playerActive?: {
    speciesId: string;
    speciesNum: number;
    level: number;
    gender?: 'M' | 'F' | 'N' | '';
  };
  target: {
    speciesId: string;
    speciesNum: number;
    nameCn: string;
    level: number;
    gender?: 'M' | 'F' | 'N' | '';
    types: string[];
    status?: string;
    baseSpeed?: number;
    weightKg?: number;
  };
}

export interface BallRuleEvaluation {
  ballId: string;
  ballCn: string;
  eraLabel: string;
  guaranteed: boolean;
  multiplier: number;
  /** Flat catch-rate additive adjustment (Heavy Ball in Gen IX: -20 / 0 / +20 / +30) */
  flatBonus: number;
  conditionMet: boolean;
  reasonCn: string;
  postCatch: {
    healFull?: boolean;
    initialHappiness?: number;
    doubleFriendshipGrowth?: boolean;
  };
}

export function normalizePokeballId(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return 'pokeball';
  const clean = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  const hisuiAliasMap: Record<string, string> = {
    hisuianpokeball: 'hisuipokeball',
    pokeballhisui: 'hisuipokeball',
    ancientpokeball: 'hisuipokeball',
    hisuiangreatball: 'hisuigreatball',
    greatballhisui: 'hisuigreatball',
    hisuianultraball: 'hisuiultraball',
    ultraballhisui: 'hisuiultraball',
    hisuianheavyball: 'hisuiheavyball',
    heavyballhisui: 'hisuiheavyball',
  };
  if (hisuiAliasMap[clean]) return hisuiAliasMap[clean];
  if (BAG_ITEM_CATALOG[clean]?.category === 'ball') return clean;
  for (const [id, info] of Object.entries(BAG_ITEM_CATALOG)) {
    if (info.category === 'ball') {
      if (info.nameCn === trimmed || info.aliasesCn?.includes(trimmed)) return id;
    }
  }
  store.load();
  const it = store.itemsById[clean];
  if (it?.isPokeball) return it.id;
  const byCn = Object.values(store.itemsById).find(x => x.isPokeball && x.nameCn === trimmed);
  if (byCn) return byCn.id;
  return clean || 'pokeball';
}

export function getPokeballNameCn(ballId?: string | null): string {
  const id = normalizePokeballId(ballId || 'pokeball');
  if (BAG_ITEM_CATALOG[id]?.nameCn) return BAG_ITEM_CATALOG[id].nameCn;
  store.load();
  return store.itemsById[id]?.nameCn || '精灵球';
}

export function detectTargetInWater(ctx: {
  targetInWater?: boolean;
  fieldId?: string;
  locationName?: string;
}): boolean {
  if (ctx.targetInWater === true) return true;
  if (ctx.targetInWater === false) return false;
  const field = ctx.fieldId ? DYNAMIC_FIELDS[ctx.fieldId] : undefined;
  return Boolean(field?.waterSurface);
}

export function detectDarkOrCaveEnvironment(ctx: {
  isDarkOrCave?: boolean;
  fieldId?: string;
  locationName?: string;
  timeOfDay?: string;
}): boolean {
  if (ctx.isDarkOrCave === true) return true;
  if (ctx.isDarkOrCave === false) return false;
  const field = ctx.fieldId ? DYNAMIC_FIELDS[ctx.fieldId] : undefined;
  if (field?.isCave) return true;
  const tod = String(ctx.timeOfDay || '');
  if (/夜|晚|深夜|凌晨|黄昏|傍晚|night|dusk|midnight/i.test(tod)) return true;
  const m = tod.match(/(\d{1,2})\s*:\s*(\d{2})/);
  if (m) {
    const hour = parseInt(m[1], 10);
    if (hour >= 18 || hour < 6) return true;
  }
  return false;
}

export function isUltraBeast(speciesNum: number, speciesId?: string): boolean {
  if (ULTRA_BEAST_NUMS.has(speciesNum)) return true;
  if (speciesId) {
    const sp = store.findSpecies(speciesId);
    if (sp?.tags?.some(t => /ultra\s*beast/i.test(t))) return true;
  }
  return false;
}

export function evaluatePokeballCatchRule(ctx: BallCatchContext): BallRuleEvaluation {
  const ballId = normalizePokeballId(ctx.ballId);
  const ballCn = getPokeballNameCn(ballId);
  const turn = Math.max(1, Math.floor(ctx.turn || 1));

  const dexSp = Dex.species.get(ctx.target.speciesId);
  const targetNum = ctx.target.speciesNum || dexSp?.num || 0;
  const targetBaseSpe = ctx.target.baseSpeed ?? dexSp?.baseStats?.spe ?? 50;
  const targetWeightKg = ctx.target.weightKg ?? dexSp?.weightkg ?? 50;
  const targetIsUb = isUltraBeast(targetNum, ctx.target.speciesId);

  const inWater = detectTargetInWater({
    targetInWater: ctx.targetInWater,
    fieldId: ctx.fieldId,
    locationName: ctx.locationName,
  });
  const isDarkOrCave = detectDarkOrCaveEnvironment({
    isDarkOrCave: ctx.isDarkOrCave,
    fieldId: ctx.fieldId,
    locationName: ctx.locationName,
    timeOfDay: ctx.timeOfDay,
  });

  // 1. Guaranteed capture balls
  if (ballId === 'masterball') {
    return {
      ballId,
      ballCn,
      eraLabel: 'Gen 9',
      guaranteed: true,
      multiplier: 255,
      flatBonus: 0,
      conditionMet: true,
      reasonCn: '大师球（Gen 9）：必定捕获，无视一切限制',
      postCatch: {},
    };
  }
  if (ballId === 'parkball') {
    return {
      ballId,
      ballCn,
      eraLabel: 'Gen 4',
      guaranteed: true,
      multiplier: 255,
      flatBonus: 0,
      conditionMet: true,
      reasonCn: '公园球（最后出场 Gen 4 伙伴公园）：必定捕获',
      postCatch: {},
    };
  }
  if (ballId === 'originball') {
    const isCreationOrLegend =
      [483, 484, 487, 493].includes(targetNum) ||
      Boolean(store.findSpecies(ctx.target.speciesId)?.isLegendary || store.findSpecies(ctx.target.speciesId)?.isMythical);
    if (isCreationOrLegend) {
      return {
        ballId,
        ballCn,
        eraLabel: '洗翠古球',
        guaranteed: true,
        multiplier: 255,
        flatBonus: 0,
        conditionMet: true,
        reasonCn: '起源球（洗翠神殿红色锁链结晶）：对神话/传说宝可梦共鸣，必定捕获！',
        postCatch: {},
      };
    }
    return {
      ballId,
      ballCn,
      eraLabel: '洗翠古球',
      guaranteed: false,
      multiplier: 4.0,
      flatBonus: 0,
      conditionMet: true,
      reasonCn: '起源球（洗翠传说古球）：蕴含时空神殿威压，捕获倍率 ×4.0',
      postCatch: {},
    };
  }

  // 2. Ultra Beast special rules (Gen 9): Beast Ball = 5x, all other standard balls = 0.1x
  if (ballId === 'beastball') {
    if (targetIsUb) {
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: 5.0,
        flatBonus: 0,
        conditionMet: true,
        reasonCn: '究极球（Gen 9）：目标为究极异兽，触发 ×5.0 特效！',
        postCatch: {},
      };
    }
    return {
      ballId,
      ballCn,
      eraLabel: 'Gen 9',
      guaranteed: false,
      multiplier: 0.1,
      flatBonus: 0,
      conditionMet: false,
      reasonCn: '究极球（Gen 9）：对非究极异兽捕获倍率仅 ×0.1',
      postCatch: {},
    };
  }

  if (targetIsUb) {
    return {
      ballId,
      ballCn,
      eraLabel: 'Gen 9',
      guaranteed: false,
      multiplier: 0.1,
      flatBonus: 0,
      conditionMet: false,
      reasonCn: `${ballCn}（Gen 9）：普通球对究极异兽捕获倍率强制降至 ×0.1`,
      postCatch: {
        healFull: ballId === 'healball',
        initialHappiness: ballId === 'friendball' ? 150 : undefined,
        doubleFriendshipGrowth: ballId === 'luxuryball',
      },
    };
  }

  // 3. Individual Gen IX latest-appearance rules
  switch (ballId) {
    case 'greatball':
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: 1.5,
        flatBonus: 0,
        conditionMet: true,
        reasonCn: '超级球（Gen 9）：固定捕获倍率 ×1.5',
        postCatch: {},
      };
    case 'ultraball':
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: 2.0,
        flatBonus: 0,
        conditionMet: true,
        reasonCn: '高级球（Gen 9）：固定捕获倍率 ×2.0',
        postCatch: {},
      };
    case 'quickball': {
      const met = turn === 1;
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: met ? 5.0 : 1.0,
        flatBonus: 0,
        conditionMet: met,
        reasonCn: met ? '先机球（Gen 9）：第 1 回合投掷，触发 ×5.0！' : `先机球（Gen 9）：已过第 1 回合（当前第 ${turn} 回合），倍率 ×1.0`,
        postCatch: {},
      };
    }
    case 'duskball': {
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: isDarkOrCave ? 3.0 : 1.0,
        flatBonus: 0,
        conditionMet: isDarkOrCave,
        reasonCn: isDarkOrCave ? '黑暗球（Gen 9）：夜晚或洞窟环境，触发 ×3.0！' : '黑暗球（Gen 9）：非夜晚且非洞窟环境，倍率 ×1.0',
        postCatch: {},
      };
    }
    case 'diveball': {
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: inWater ? 3.5 : 1.0,
        flatBonus: 0,
        conditionMet: inWater,
        reasonCn: inWater ? '潜水球（Gen 9）：对方处于水中/水面上，触发 ×3.5！' : '潜水球（Gen 9）：对方不在水中，倍率 ×1.0',
        postCatch: {},
      };
    }
    case 'lureball': {
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: inWater ? 4.0 : 1.0,
        flatBonus: 0,
        conditionMet: inWater,
        reasonCn: inWater ? '诱饵球（Gen 9 朱紫规则）：对方处于水中/水面上，触发 ×4.0！' : '诱饵球（Gen 9 朱紫规则）：对方不在水中，倍率 ×1.0',
        postCatch: {},
      };
    }
    case 'netball': {
      const met = ctx.target.types.some(t => t === 'Water' || t === 'Bug');
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: met ? 3.5 : 1.0,
        flatBonus: 0,
        conditionMet: met,
        reasonCn: met ? '捕网球（Gen 9）：目标为水或虫属性，触发 ×3.5！' : '捕网球（Gen 9）：目标非水/虫属性，倍率 ×1.0',
        postCatch: {},
      };
    }
    case 'repeatball': {
      const met = Boolean(targetNum > 0 && ctx.ownedSpeciesNums?.has(targetNum));
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: met ? 3.5 : 1.0,
        flatBonus: 0,
        conditionMet: met,
        reasonCn: met ? '重复球（Gen 9）：图鉴已收录/曾捕获同物种，触发 ×3.5！' : '重复球（Gen 9）：尚未捕获过该物种，倍率 ×1.0',
        postCatch: {},
      };
    }
    case 'timerball': {
      // Gen IX exact formula: min(1 + turnsPassed * (1229/4096), 4.0)
      const turnsPassed = Math.max(0, turn - 1);
      const mult = Math.min(4.0, Math.round((1 + turnsPassed * (1229 / 4096)) * 100) / 100);
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: mult,
        flatBonus: 0,
        conditionMet: mult > 1.0,
        reasonCn: `计时球（Gen 9）：第 ${turn} 回合（已历 ${turnsPassed} 回合），倍率 ×${mult.toFixed(2)}（上限 ×4.0）`,
        postCatch: {},
      };
    }
    case 'nestball': {
      const lv = Math.max(1, ctx.target.level || 1);
      const mult = lv <= 29 ? Math.max(1.0, Math.round(((41 - lv) / 10) * 100) / 100) : 1.0;
      const met = lv <= 29;
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: mult,
        flatBonus: 0,
        conditionMet: met,
        reasonCn: met ? `巢穴球（Gen 9）：目标 Lv.${lv} ≤ 29，倍率 ×${mult.toFixed(2)}` : `巢穴球（Gen 9）：目标 Lv.${lv} ≥ 30，倍率 ×1.0`,
        postCatch: {},
      };
    }
    case 'levelball': {
      const pLv = Math.max(1, ctx.playerActive?.level || 1);
      const tLv = Math.max(1, ctx.target.level || 1);
      let mult = 1.0;
      if (pLv >= tLv * 4) mult = 8.0;
      else if (pLv >= tLv * 2) mult = 4.0;
      else if (pLv > tLv) mult = 2.0;
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: mult,
        flatBonus: 0,
        conditionMet: mult > 1.0,
        reasonCn: `等级球（Gen 9）：我方 Lv.${pLv} vs 目标 Lv.${tLv} → 倍率 ×${mult.toFixed(1)}`,
        postCatch: {},
      };
    }
    case 'loveball': {
      const sameSpecies =
        Boolean(ctx.playerActive) &&
        ((ctx.playerActive!.speciesNum > 0 && ctx.playerActive!.speciesNum === targetNum) ||
          ctx.playerActive!.speciesId === ctx.target.speciesId);
      const g1 = ctx.playerActive?.gender;
      const g2 = ctx.target.gender;
      const oppGender = (g1 === 'M' && g2 === 'F') || (g1 === 'F' && g2 === 'M');
      const met = sameSpecies && oppGender;
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: met ? 8.0 : 1.0,
        flatBonus: 0,
        conditionMet: met,
        reasonCn: met ? '甜蜜球（Gen 9）：同物种且与我方场上异性，触发 ×8.0！' : '甜蜜球（Gen 9）：未满足同物种且异性条件，倍率 ×1.0',
        postCatch: {},
      };
    }
    case 'fastball': {
      const met = targetBaseSpe >= 100;
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: met ? 4.0 : 1.0,
        flatBonus: 0,
        conditionMet: met,
        reasonCn: met ? `速度球（Gen 9）：目标速度种族值 ${targetBaseSpe} ≥ 100，触发 ×4.0！` : `速度球（Gen 9）：目标速度种族值 ${targetBaseSpe} < 100，倍率 ×1.0`,
        postCatch: {},
      };
    }
    case 'moonball': {
      const met = MOON_STONE_FAMILY_NUMS.has(targetNum);
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: met ? 4.0 : 1.0,
        flatBonus: 0,
        conditionMet: met,
        reasonCn: met ? '月亮球（Gen 9）：目标属于月之石进化家族，触发 ×4.0！' : '月亮球（Gen 9）：非月之石进化家族，倍率 ×1.0',
        postCatch: {},
      };
    }
    case 'heavyball': {
      let flatBonus = 0;
      let band = '100~199.9kg (±0)';
      if (targetWeightKg < 100) {
        flatBonus = -20;
        band = '<100kg (-20)';
      } else if (targetWeightKg >= 300) {
        flatBonus = 30;
        band = '≥300kg (+30)';
      } else if (targetWeightKg >= 200) {
        flatBonus = 20;
        band = '200~299.9kg (+20)';
      }
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: 1.0,
        flatBonus,
        conditionMet: flatBonus > 0,
        reasonCn: `沉重球（Gen 9）：目标体重 ${targetWeightKg.toFixed(1)}kg（${band}），基础捕获率修正 ${flatBonus >= 0 ? `+${flatBonus}` : flatBonus}`,
        postCatch: {},
      };
    }
    case 'dreamball': {
      const met = ctx.target.status === 'slp';
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: met ? 4.0 : 1.0,
        flatBonus: 0,
        conditionMet: met,
        reasonCn: met ? '梦境球（Gen 9）：目标正处于睡眠状态，触发 ×4.0！' : '梦境球（Gen 9）：目标未处于睡眠状态，倍率 ×1.0',
        postCatch: {},
      };
    }
    case 'healball':
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: 1.0,
        flatBonus: 0,
        conditionMet: true,
        reasonCn: '治愈球（Gen 9）：倍率 ×1.0，收服后立即回满 HP 并解除异常状态',
        postCatch: { healFull: true },
      };
    case 'friendball':
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: 1.0,
        flatBonus: 0,
        conditionMet: true,
        reasonCn: '友友球（Gen 9）：倍率 ×1.0，收服后基础亲密度直达 150',
        postCatch: { initialHappiness: 150 },
      };
    case 'luxuryball':
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: 1.0,
        flatBonus: 0,
        conditionMet: true,
        reasonCn: '豪华球（Gen 9）：倍率 ×1.0，收服后亲密度成长翻倍',
        postCatch: { doubleFriendshipGrowth: true },
      };
    case 'sportball':
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: 1.0,
        flatBonus: 0,
        conditionMet: false,
        reasonCn: '竞赛球（Gen 9）：常规野生战倍率 ×1.0',
        postCatch: {},
      };
    case 'safariball':
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: 1.0,
        flatBonus: 0,
        conditionMet: false,
        reasonCn: '狩猎球（Gen 9）：常规野生战倍率 ×1.0',
        postCatch: {},
      };

    // === Hisuian Ancient Steam-Craft Poké Balls (Pokémon Legends: Arceus) ===
    case 'hisuipokeball':
      return {
        ballId,
        ballCn,
        eraLabel: '洗翠古球',
        guaranteed: false,
        multiplier: 1.0,
        flatBonus: 0,
        conditionMet: false,
        reasonCn: '洗翠精灵球（古法柑果蒸汽球）：标准捕获倍率 ×1.0',
        postCatch: {},
      };
    case 'hisuigreatball':
      return {
        ballId,
        ballCn,
        eraLabel: '洗翠古球',
        guaranteed: false,
        multiplier: 1.5,
        flatBonus: 0,
        conditionMet: true,
        reasonCn: '洗翠超级球（古法强化铜扣球）：固定捕获倍率 ×1.5',
        postCatch: {},
      };
    case 'hisuiultraball':
      return {
        ballId,
        ballCn,
        eraLabel: '洗翠古球',
        guaranteed: false,
        multiplier: 2.0,
        flatBonus: 0,
        conditionMet: true,
        reasonCn: '洗翠高级球（黑漆金箍古球）：固定捕获倍率 ×2.0',
        postCatch: {},
      };
    case 'hisuiheavyball': {
      const ambush = turn === 1;
      const heavy = targetWeightKg >= 100;
      const veryHeavy = targetWeightKg >= 200;
      const mult = veryHeavy || (ambush && heavy) ? 3.0 : ambush || heavy ? 2.5 : 1.25;
      const met = ambush || heavy;
      return {
        ballId,
        ballCn,
        eraLabel: '洗翠古球',
        guaranteed: false,
        multiplier: mult,
        flatBonus: 0,
        conditionMet: met,
        reasonCn: met
          ? `洗翠沉重球：${ambush ? '首回合突袭' : ''}${ambush && heavy ? '+' : ''}${heavy ? `体重 ${targetWeightKg.toFixed(1)}kg` : ''}，触发 ×${mult.toFixed(2)}！`
          : `洗翠沉重球：已过首回合且体重 ${targetWeightKg.toFixed(1)}kg < 100kg，基础倍率 ×1.25`,
        postCatch: {},
      };
    }
    case 'leadenball': {
      const ambush = turn === 1;
      const heavy = targetWeightKg >= 100;
      const veryHeavy = targetWeightKg >= 250;
      const mult = veryHeavy || (ambush && heavy) ? 3.75 : ambush || heavy ? 3.25 : 1.75;
      const met = ambush || heavy;
      return {
        ballId,
        ballCn,
        eraLabel: '洗翠古球',
        guaranteed: false,
        multiplier: mult,
        flatBonus: 0,
        conditionMet: met,
        reasonCn: met
          ? `巨重球（洗翠）：${ambush ? '首回合突袭' : ''}${ambush && heavy ? '+' : ''}${heavy ? `体重 ${targetWeightKg.toFixed(1)}kg` : ''}，触发 ×${mult.toFixed(2)}！`
          : `巨重球（洗翠）：非首回合且体重 ${targetWeightKg.toFixed(1)}kg < 100kg，基础倍率 ×1.75`,
        postCatch: {},
      };
    }
    case 'gigatonball': {
      const ambush = turn === 1;
      const heavy = targetWeightKg >= 150;
      const mult = ambush && heavy ? 5.5 : ambush || heavy ? 4.5 : 2.25;
      const met = ambush || heavy;
      return {
        ballId,
        ballCn,
        eraLabel: '洗翠古球',
        guaranteed: false,
        multiplier: mult,
        flatBonus: 0,
        conditionMet: met,
        reasonCn: met
          ? `超重球（洗翠最高重球）：${ambush ? '首回合突袭' : ''}${ambush && heavy ? '+' : ''}${heavy ? `重型 ${targetWeightKg.toFixed(1)}kg` : ''}，触发 ×${mult.toFixed(2)}！`
          : `超重球（洗翠）：非首回合且体重 ${targetWeightKg.toFixed(1)}kg < 150kg，基础倍率 ×2.25`,
        postCatch: {},
      };
    }
    case 'featherball': {
      const isFlying = ctx.target.types.includes('Flying');
      const isFast = targetBaseSpe >= 80;
      const met = isFlying || isFast;
      const mult = met ? 2.5 : 1.25;
      return {
        ballId,
        ballCn,
        eraLabel: '洗翠古球',
        guaranteed: false,
        multiplier: mult,
        flatBonus: 0,
        conditionMet: met,
        reasonCn: met
          ? `飞羽球（洗翠破空球）：${isFlying ? '飞行属性' : `高速种族值 ${targetBaseSpe}`}，触发 ×2.5！`
          : '飞羽球（洗翠）：目标非飞行属性且速度一般，基础倍率 ×1.25',
        postCatch: {},
      };
    }
    case 'wingball': {
      const isFlying = ctx.target.types.includes('Flying');
      const isFast = targetBaseSpe >= 90;
      const met = isFlying || isFast;
      const mult = met ? 3.5 : 1.75;
      return {
        ballId,
        ballCn,
        eraLabel: '洗翠古球',
        guaranteed: false,
        multiplier: mult,
        flatBonus: 0,
        conditionMet: met,
        reasonCn: met
          ? `飞梭球（洗翠强化破空球）：${isFlying ? '飞行属性' : `高速种族值 ${targetBaseSpe}`}，触发 ×3.5！`
          : '飞梭球（洗翠）：目标非飞行属性且速度 <90，基础倍率 ×1.75',
        postCatch: {},
      };
    }
    case 'jetball': {
      const isFlying = ctx.target.types.includes('Flying');
      const isFast = targetBaseSpe >= 100;
      const met = isFlying || isFast;
      const mult = met ? 4.75 : 2.25;
      return {
        ballId,
        ballCn,
        eraLabel: '洗翠古球',
        guaranteed: false,
        multiplier: mult,
        flatBonus: 0,
        conditionMet: met,
        reasonCn: met
          ? `飞翼球（洗翠顶级破空球）：${isFlying ? '飞行属性' : `极速种族值 ${targetBaseSpe} ≥ 100`}，触发 ×4.75！`
          : '飞翼球（洗翠）：目标非飞行属性且速度 <100，基础倍率 ×2.25',
        postCatch: {},
      };
    }
    default:
      return {
        ballId,
        ballCn,
        eraLabel: 'Gen 9',
        guaranteed: false,
        multiplier: 1.0,
        flatBonus: 0,
        conditionMet: false,
        reasonCn: `${ballCn}（Gen 9）：标准捕获倍率 ×1.0`,
        postCatch: {},
      };
  }
}

export interface Gen9CaptureCalcInput {
  speciesCatchRate: number;
  curHp: number;
  maxHp: number;
  status?: string;
  ballMultiplier: number;
  ballFlatBonus?: number;
  guaranteed?: boolean;
  targetLevel: number;
  playerCommandLevel?: number;
  isBossTotemOrAlpha?: boolean;
  pokedexCaughtCount?: number;
  postBattleExhaustedBonus?: number;
}

export interface Gen9CaptureCalcResult {
  caught: boolean;
  isCriticalCapture: boolean;
  /** Visual shakes before catch or breakout (0..3; critical capture uses 1) */
  shakesShown: number;
  effectiveCatchRate: number;
  modifiedCatchValue: number;
  singleShakeProb: number;
  overallCatchChancePct: number;
  breakoutFlavorCn: string;
  formulaBreakdownCn: string;
}

export function resolveSpeciesCatchRate(speciesId?: string, bstFallback?: number): number {
  if (speciesId) {
    const sp = store.findSpecies(speciesId);
    if (sp && typeof sp.catchRate === 'number' && sp.catchRate > 0) {
      return Math.max(1, Math.min(255, Math.round(sp.catchRate)));
    }
  }
  if (typeof bstFallback === 'number' && bstFallback > 0) {
    if (bstFallback >= 580) return 3;
    if (bstFallback >= 520) return 25;
    if (bstFallback >= 450) return 45;
    if (bstFallback >= 360) return 90;
    return 190;
  }
  return 45;
}

/**
 * Authentic Gen VIII / Gen IX (Sword/Shield & Scarlet/Violet) Capture Formula:
 * - Uses each Pokémon's true 1..255 `catchRate` (with Heavy Ball additive modifier applied to `catchRate`)
 * - `(3 * MaxHP - 2 * CurHP) / (3 * MaxHP)` HP factor
 * - Status multiplier: Sleep / Freeze = 2.5x; Paralysis / Burn / Poison = 1.5x; None = 1.0x
 * - Gen 9 low-level rookie route modifier (Lv <= 13 non-legendaries) & badge/command-cap overlevel penalty
 * - Official Critical Capture check (1 shake check) & 4 independent shake checks (`(a / 255)^0.1875` each -> `(a / 255)^0.75` total)
 */
export function computeGen9CaptureOutcome(input: Gen9CaptureCalcInput): Gen9CaptureCalcResult {
  const rawRate = Math.max(1, Math.min(255, Math.round(input.speciesCatchRate || 45)));
  const effectiveCatchRate = Math.max(
    1,
    Math.min(255, Math.round(rawRate + (input.ballFlatBonus || 0))),
  );

  if (input.guaranteed) {
    return {
      caught: true,
      isCriticalCapture: false,
      shakesShown: 3,
      effectiveCatchRate,
      modifiedCatchValue: 255,
      singleShakeProb: 1,
      overallCatchChancePct: 100,
      breakoutFlavorCn: '',
      formulaBreakdownCn: '必中法则生效（捕获率 100%）',
    };
  }

  const safeMaxHp = Math.max(1, input.maxHp || 1);
  const safeCurHp = Math.max(1, Math.min(safeMaxHp, input.curHp || 1));
  const hpFactor = (3 * safeMaxHp - 2 * safeCurHp) / (3 * safeMaxHp);

  const st = String(input.status || '').toLowerCase();
  const statusMult =
    st === 'slp' || st === 'frz' || st === '睡眠' || st === '冰冻'
      ? 2.5
      : st === 'par' || st === 'brn' || st === 'psn' || st === 'tox' || st === '麻痹' || st === '灼伤' || st === '中毒' || st === '剧毒'
        ? 1.5
        : 1.0;

  // Gen 9 Scarlet/Violet rookie wild route modifier (only Lv <= 13 non-rare wild Pokémon)
  const lowLevelMult =
    input.targetLevel <= 13 && rawRate > 15
      ? Math.max(1, (36 - 2 * input.targetLevel) / 10)
      : 1.0;

  // Gen 8/9 overlevel badge-cap penalty when trying to catch wild Pokémon way above current command level
  const cmdLv = input.playerCommandLevel ?? 100;
  const overLevels = Math.max(0, input.targetLevel - (cmdLv + 5));
  const overlevelMult =
    overLevels > 0 ? Math.max(0.2, Math.pow(0.85, Math.ceil(overLevels / 5))) : 1.0;

  const bossMult = input.isBossTotemOrAlpha ? 0.7 : 1.0;
  const exhaustedMult = input.postBattleExhaustedBonus && input.postBattleExhaustedBonus > 0 ? input.postBattleExhaustedBonus : 1.0;
  const ballMult = Math.max(0.1, input.ballMultiplier || 1.0);

  const a =
    hpFactor *
    effectiveCatchRate *
    ballMult *
    statusMult *
    lowLevelMult *
    overlevelMult *
    bossMult *
    exhaustedMult;

  const clampedA = Math.max(0.25, a);
  const singleShakeProb = clampedA >= 255 ? 1.0 : Math.pow(clampedA / 255, 0.1875);
  const normalCatchProb = clampedA >= 255 ? 1.0 : Math.pow(clampedA / 255, 0.75);
  const overallCatchChancePct = Number(Math.min(100, Math.max(0.1, normalCatchProb * 100)).toFixed(1));

  // Gen 9 Critical Capture probability based on Pokédex caught count
  const dexCount = Math.max(0, input.pokedexCaughtCount || 0);
  const critDexFactor =
    dexCount > 600
      ? 2.5
      : dexCount > 450
        ? 2.0
        : dexCount > 300
          ? 1.5
          : dexCount > 150
            ? 1.0
            : dexCount >= 30
              ? 0.5
              : 0.15;
  const critChance =
    clampedA >= 255 ? 0 : Math.min(0.2, (Math.min(255, clampedA) * critDexFactor) / (12 * 255) * 2);
  const isCriticalCapture = critChance > 0 && Math.random() < critChance;

  let caught = false;
  let shakesShown = 3;

  if (clampedA >= 255) {
    caught = true;
    shakesShown = 3;
  } else if (isCriticalCapture) {
    caught = Math.random() < singleShakeProb;
    shakesShown = 1;
  } else {
    let passed = 0;
    for (let i = 0; i < 4; i++) {
      if (Math.random() < singleShakeProb) {
        passed++;
      } else {
        break;
      }
    }
    if (passed >= 4) {
      caught = true;
      shakesShown = 3;
    } else {
      caught = false;
      shakesShown = passed; // 0, 1, 2, or 3 shakes before breakout!
    }
  }

  const breakoutFlavorCn = caught
    ? ''
    : shakesShown === 0
      ? '好强！精灵球刚合拢连一下都没摇就被直接震开了！'
      : shakesShown === 1
        ? '唔！精灵球只摇晃了 1 下就被挣脱了！'
        : shakesShown === 2
          ? '可惜！精灵球摇晃了 2 下还是被挣脱了！'
          : '啊呀！明明已经摇晃了 3 下，就差最后一点点就能抓住了！';

  const hpPct = Math.round((safeCurHp / safeMaxHp) * 100);
  const breakdownParts = [
    `物种捕获度 ${rawRate}${input.ballFlatBonus ? `(修正→${effectiveCatchRate})` : ''}`,
    `HP ${hpPct}%`,
    `球×${ballMult}`,
  ];
  if (statusMult > 1) breakdownParts.push(`异常×${statusMult}`);
  if (lowLevelMult > 1) breakdownParts.push(`新手路线×${lowLevelMult.toFixed(1)}`);
  if (overlevelMult < 1) breakdownParts.push(`越级压制×${overlevelMult.toFixed(2)}`);
  if (bossMult < 1) breakdownParts.push(`霸主气场×${bossMult}`);
  if (exhaustedMult > 1) breakdownParts.push(`力竭追捕×${exhaustedMult}`);

  return {
    caught,
    isCriticalCapture,
    shakesShown,
    effectiveCatchRate,
    modifiedCatchValue: Number(clampedA.toFixed(2)),
    singleShakeProb,
    overallCatchChancePct,
    breakoutFlavorCn,
    formulaBreakdownCn: `${breakdownParts.join(' · ')} → 捕获率 ${overallCatchChancePct}%`,
  };
}
