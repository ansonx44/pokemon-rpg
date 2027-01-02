import type { BattleStatKey } from './types';

export interface ZStatusEffectSpec {
  kind: 'boost' | 'heal_full' | 'clear_negative' | 'crit_focus' | 'omni_plus_one';
  boosts?: Partial<Record<BattleStatKey | 'accuracy' | 'evasion', number>>;
  descCn: string;
}

export interface ExclusiveZMoveSpec {
  speciesIds: string[];
  baseMoveId: string;
  nameCn: string;
  basePower: number;
  category: 'Physical' | 'Special' | 'Status';
  afterEffect?:
    | 'paralyze_target'
    | 'psychic_terrain'
    | 'clear_terrain'
    | 'omni_boost_1'
    | 'eevee_evoboost_2'
    | 'high_crit'
    | 'tapu_75_percent_current_hp';
  descCn: string;
}

export interface ResolvedZMovePreview {
  nameCn: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  zPower: number;
  isExclusive: boolean;
  exclusiveAfterEffect?: ExclusiveZMoveSpec['afterEffect'];
  zStatusEffect?: ZStatusEffectSpec;
  effectSummaryCn: string;
}

export const TYPE_ZMOVE_NAME_CN: Record<string, string> = {
  Normal: '究极无敌大冲撞',
  Fire: '超强极限爆焰弹',
  Water: '超级水流大漩涡',
  Electric: '终极伏特狂雷闪',
  Grass: '绚烂缤纷花怒放',
  Ice: '激狂大地万里冰',
  Fighting: '全力无双激烈拳',
  Poison: '强酸剧毒灭绝雨',
  Ground: '地隆啸天大终结',
  Flying: '极速俯冲轰烈撞',
  Psychic: '至高精神破坏波',
  Bug: '绝对捕食回旋斩',
  Rock: '毁天灭地巨岩坠',
  Ghost: '无尽暗夜之诱惑',
  Dragon: '究极巨龙震天地',
  Dark: '黑洞吞噬万物灭',
  Steel: '超绝螺旋连击',
  Fairy: '可爱星星飞天撞',
};

export const EXCLUSIVE_ZMOVES: ExclusiveZMoveSpec[] = [
  {
    speciesIds: ['pikachu', 'pikachupartner', 'pikachuoriginal', 'pikachuhoenn', 'pikachusinnoh', 'pikachuunova', 'pikachukalos', 'pikachualola', 'pikachuworld'],
    baseMoveId: 'thunderbolt',
    nameCn: '千万伏特',
    basePower: 195,
    category: 'Special',
    afterEffect: 'high_crit',
    descCn: '必中 · 极高击中要害率（+2阶）',
  },
  {
    speciesIds: ['pikachu', 'pikachupartner'],
    baseMoveId: 'volttackle',
    nameCn: '皮卡皮卡必杀击',
    basePower: 210,
    category: 'Physical',
    descCn: '必中 · 无反伤的全力电击突进',
  },
  {
    speciesIds: ['raichualola'],
    baseMoveId: 'thunderbolt',
    nameCn: '驾雷驭电戏冲浪',
    basePower: 175,
    category: 'Special',
    afterEffect: 'paralyze_target',
    descCn: '必中 · 命中后必定使对手陷入麻痹',
  },
  {
    speciesIds: ['eevee', 'eeveestarter'],
    baseMoveId: 'lastresort',
    nameCn: '九彩升华齐聚顶',
    basePower: 0,
    category: 'Status',
    afterEffect: 'eevee_evoboost_2',
    descCn: '专属强化 Z：自身物攻/物防/特攻/特防/速度全五维 +2 阶！',
  },
  {
    speciesIds: ['snorlax'],
    baseMoveId: 'gigaimpact',
    nameCn: '认真起来大爆击',
    basePower: 210,
    category: 'Physical',
    descCn: '必中 · 无次轮僵直的超重压杀',
  },
  {
    speciesIds: ['mew'],
    baseMoveId: 'psychic',
    nameCn: '起源超新星大爆炸',
    basePower: 185,
    category: 'Special',
    afterEffect: 'psychic_terrain',
    descCn: '必中 · 攻击后自动在全场展开 5 回合精神场地',
  },
  {
    speciesIds: ['decidueye'],
    baseMoveId: 'spiritshackle',
    nameCn: '遮天蔽日暗影箭',
    basePower: 180,
    category: 'Physical',
    descCn: '必中 · 漫天暗影箭雨齐射',
  },
  {
    speciesIds: ['incineroar'],
    baseMoveId: 'darkestlariat',
    nameCn: '极恶飞跃粉碎击',
    basePower: 180,
    category: 'Physical',
    descCn: '必中 · 无视防御提升的擂台飞扑',
  },
  {
    speciesIds: ['primarina'],
    baseMoveId: 'sparklingaria',
    nameCn: '海神庄严交响乐',
    basePower: 195,
    category: 'Special',
    descCn: '必中 · 巨型水球咏叹调轰击',
  },
  {
    speciesIds: ['mimikyu', 'mimikyubusted'],
    baseMoveId: 'playrough',
    nameCn: '亲密无间大乱揍',
    basePower: 190,
    category: 'Physical',
    descCn: '必中 · 暗影布偶裹挟目标全力痛击',
  },
  {
    speciesIds: ['kommoo'],
    baseMoveId: 'clangingscales',
    nameCn: '炽魂热舞烈音爆',
    basePower: 185,
    category: 'Special',
    afterEffect: 'omni_boost_1',
    descCn: '必中 · 命中后自身物攻/物防/特攻/特防/速度全五维 +1 阶！',
  },
  {
    speciesIds: ['lycanroc', 'lycanrocmidnight', 'lycanrocdusk'],
    baseMoveId: 'stoneedge',
    nameCn: '狼啸石牙飓风暴',
    basePower: 190,
    category: 'Physical',
    afterEffect: 'clear_terrain',
    descCn: '必中 · 攻击同时粉碎消除场上领域场地',
  },
  {
    speciesIds: ['solgaleo', 'necrozmaduskmane'],
    baseMoveId: 'sunsteelstrike',
    nameCn: '日光回旋下苍穹',
    basePower: 200,
    category: 'Physical',
    descCn: '必中 · 无视对手特性的烈日天降斩',
  },
  {
    speciesIds: ['lunala', 'necrozmadawnwings'],
    baseMoveId: 'moongeistbeam',
    nameCn: '月华飞溅落灵霄',
    basePower: 200,
    category: 'Special',
    descCn: '必中 · 无视对手特性的满月魔光炮',
  },
  {
    speciesIds: ['necrozma', 'necrozmaultra'],
    baseMoveId: 'photongeyser',
    nameCn: '焚天灭世炽光爆',
    basePower: 200,
    category: 'Special',
    descCn: '必中 · 究极光辉毁灭吐息',
  },
  {
    speciesIds: ['marshadow'],
    baseMoveId: 'spectralthief',
    nameCn: '七星夺魂腿',
    basePower: 195,
    category: 'Physical',
    descCn: '必中 · 夺影七星连环乱舞',
  },
  {
    speciesIds: ['tapukoko', 'tapulele', 'tapubulu', 'tapufini'],
    baseMoveId: 'naturesmadness',
    nameCn: '巨人卫士·阿罗拉',
    basePower: 100,
    category: 'Special',
    afterEffect: 'tapu_75_percent_current_hp',
    descCn: '必中 · 召唤神像重击，直接削减目标当前剩余 HP 的 75%！',
  },
];

const SPECIAL_Z_POWER_OVERRIDES: Record<string, number> = {
  megadrain: 120,
  weatherball: 160,
  hex: 160,
  technoblast: 190,
  multiattack: 185,
  coreenforcer: 140,
  flyingpress: 170,
  thousandarrows: 180,
  vcreate: 220,
  // OHKO moves become 180 BP guaranteed-hit Z-moves in Gen 7
  fissure: 180,
  guillotine: 180,
  horndrill: 180,
  sheercold: 180,
  // Multi-hit moves canonical Gen 7 Z-power
  bulletseed: 140,
  iciclespear: 140,
  rockblast: 140,
  pinmissile: 140,
  tailslap: 140,
  scaleshot: 140,
  bonerush: 140,
  watershuriken: 100,
  doublehit: 140,
  dualwingbeat: 100,
  tripleaxel: 120,
  triplekick: 120,
  armthrust: 100,
  furyswipes: 100,
  doublekick: 100,
  twineedle: 100,
  // Variable-power moves canonical Gen 7 Z-power
  gyroball: 160,
  electroball: 160,
  lowkick: 160,
  grassknot: 160,
  heavyslam: 160,
  heatcrash: 160,
  flail: 160,
  reversal: 160,
  endeavor: 160,
  counter: 100,
  mirrorcoat: 100,
  metalburst: 100,
  seismicToss: 100,
  seismictoss: 100,
  nightshade: 100,
  finalgambit: 180,
};

/** Authentic Gen 7 Z-Move Base Power Conversion Curve */
export function computeCanonicalZMovePower(moveId: string, rawBasePower: number): number {
  const id = String(moveId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (SPECIAL_Z_POWER_OVERRIDES[id] !== undefined) {
    return SPECIAL_Z_POWER_OVERRIDES[id];
  }
  const bp = Math.max(0, Number(rawBasePower) || 0);
  if (bp <= 0) return 100;
  if (bp <= 55) return 100;
  if (bp <= 65) return 120;
  if (bp <= 75) return 140;
  if (bp <= 85) return 160;
  if (bp <= 95) return 175;
  if (bp === 100) return 180;
  if (bp <= 110) return 185;
  if (bp <= 125) return 190;
  if (bp === 130) return 195;
  return 200;
}

const FULL_HEAL_Z_STATUS_MOVES = new Set([
  'bellydrum', 'memento', 'partingshot', 'healbell', 'aromatherapy',
  'haze', 'mist', 'refresh', 'spite', 'stockpile', 'swallow', 'lunarblessing', 'healingwish', 'lunardance',
]);

const OMNI_BOOST_Z_STATUS_MOVES = new Set([
  'celebrate', 'happyhour', 'holdhands', 'conversion', 'purify',
  'trickortreat', 'forestscurse', 'geomancy', 'clangoroussoul',
]);

const CRIT_FOCUS_Z_STATUS_MOVES = new Set([
  'tailwind', 'foresight', 'miracleeye', 'sleeptalk', 'naturepower', 'copycat', 'acupressure', 'heartswap',
]);

const SPECIFIC_BOOST_Z_STATUS_MOVES: Record<
  string,
  { boosts: Partial<Record<BattleStatKey | 'accuracy' | 'evasion', number>>; descCn: string }
> = {
  splash: { boosts: { atk: 3 }, descCn: 'Z力量：物攻大幅提升 +3 阶！' },
  hypnosis: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  lovelykiss: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  sing: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  grasswhistle: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  yawn: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  encore: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  afteryou: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  alleyswitch: { boosts: { spe: 2 }, descCn: 'Z力量：速度提升 +2 阶' },
  willowisp: { boosts: { atk: 1 }, descCn: 'Z力量：物攻提升 +1 阶' },
  taunt: { boosts: { atk: 1 }, descCn: 'Z力量：物攻提升 +1 阶' },
  howl: { boosts: { atk: 1 }, descCn: 'Z力量：额外物攻 +1 阶' },
  meditate: { boosts: { atk: 1 }, descCn: 'Z力量：额外物攻 +1 阶' },
  sharpen: { boosts: { atk: 1 }, descCn: 'Z力量：额外物攻 +1 阶' },
  leer: { boosts: { atk: 1 }, descCn: 'Z力量：自身物攻 +1 阶' },
  tailwhip: { boosts: { atk: 1 }, descCn: 'Z力量：自身物攻 +1 阶' },
  screech: { boosts: { atk: 1 }, descCn: 'Z力量：自身物攻 +1 阶' },
  thunderwave: { boosts: { spd: 1 }, descCn: 'Z力量：特防提升 +1 阶' },
  glare: { boosts: { spd: 1 }, descCn: 'Z力量：特防提升 +1 阶' },
  stunspore: { boosts: { spd: 1 }, descCn: 'Z力量：特防提升 +1 阶' },
  confuseray: { boosts: { spa: 1 }, descCn: 'Z力量：特攻提升 +1 阶' },
  supersonic: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  sweetkiss: { boosts: { spa: 1 }, descCn: 'Z力量：特攻提升 +1 阶' },
  faketears: { boosts: { spa: 1 }, descCn: 'Z力量：自身特攻 +1 阶' },
  metalsound: { boosts: { spa: 1 }, descCn: 'Z力量：自身特攻 +1 阶' },
  toxic: { boosts: { def: 1 }, descCn: 'Z力量：物防提升 +1 阶' },
  poisonpowder: { boosts: { def: 1 }, descCn: 'Z力量：物防提升 +1 阶' },
  poisongas: { boosts: { def: 1 }, descCn: 'Z力量：物防提升 +1 阶' },
  spore: { boosts: { def: 1 }, descCn: 'Z力量：洗净自身能力下降' },
  sleeppowder: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  stealthrock: { boosts: { def: 1 }, descCn: 'Z力量：物防提升 +1 阶' },
  spikes: { boosts: { def: 1 }, descCn: 'Z力量：物防提升 +1 阶' },
  toxicspikes: { boosts: { def: 1 }, descCn: 'Z力量：物防提升 +1 阶' },
  stickyweb: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  reflect: { boosts: { def: 1 }, descCn: 'Z力量：物防提升 +1 阶' },
  lightscreen: { boosts: { spd: 1 }, descCn: 'Z力量：特防提升 +1 阶' },
  auroraveil: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  safeguard: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  charm: { boosts: { def: 1 }, descCn: 'Z力量：自身物防 +1 阶' },
  featherdance: { boosts: { def: 1 }, descCn: 'Z力量：自身物防 +1 阶' },
  babydolleyes: { boosts: { def: 1 }, descCn: 'Z力量：自身物防 +1 阶' },
  growl: { boosts: { def: 1 }, descCn: 'Z力量：自身物防 +1 阶' },
  harden: { boosts: { def: 1 }, descCn: 'Z力量：额外物防 +1 阶' },
  withdraw: { boosts: { def: 1 }, descCn: 'Z力量：额外物防 +1 阶' },
  sunnyday: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  raindance: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  sandstorm: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  snowscape: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  hail: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  electricterrain: { boosts: { spe: 1 }, descCn: 'Z力量：速度提升 +1 阶' },
  grassyterrain: { boosts: { def: 1 }, descCn: 'Z力量：物防提升 +1 阶' },
  mistyterrain: { boosts: { spd: 1 }, descCn: 'Z力量：特防提升 +1 阶' },
  psychicterrain: { boosts: { spa: 1 }, descCn: 'Z力量：特攻提升 +1 阶' },
  trickroom: { boosts: { accuracy: 1 }, descCn: 'Z力量：命中率提升 +1 阶' },
  destinybond: { boosts: { spe: 1 }, descCn: 'Z力量：吸引注意并提升机动' },
};

/** Resolve authentic Gen 7 Z-Status bonus effect before executing the underlying status move */
export function resolveZStatusEffect(moveId: string): ZStatusEffectSpec {
  const id = String(moveId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (FULL_HEAL_Z_STATUS_MOVES.has(id)) {
    return { kind: 'heal_full', descCn: 'Z力量：发动前先将自身 HP 100% 完全回满！' };
  }
  if (OMNI_BOOST_Z_STATUS_MOVES.has(id)) {
    return {
      kind: 'omni_plus_one',
      boosts: { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 },
      descCn: 'Z力量：自身攻/防/特攻/特防/速全五维 +1 阶！',
    };
  }
  if (CRIT_FOCUS_Z_STATUS_MOVES.has(id)) {
    return { kind: 'crit_focus', descCn: 'Z力量：进入聚气状态，本场击中要害率 +2 阶！' };
  }
  const spec = SPECIFIC_BOOST_Z_STATUS_MOVES[id];
  if (spec && id !== 'spore') {
    return { kind: 'boost', boosts: spec.boosts, descCn: spec.descCn };
  }
  return { kind: 'clear_negative', descCn: 'Z力量：洗净消除自身全部能力下降等级！' };
}

/** Resolve complete Z-Move preview & execution spec for any move + species */
export function resolveZMovePreview(params: {
  speciesId: string;
  moveId: string;
  moveNameCn: string;
  moveType: string;
  category: 'Physical' | 'Special' | 'Status';
  basePower: number;
}): ResolvedZMovePreview {
  const spId = String(params.speciesId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const mvId = String(params.moveId || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  const excl = EXCLUSIVE_ZMOVES.find(
    e => e.baseMoveId === mvId && e.speciesIds.includes(spId),
  );
  if (excl) {
    return {
      nameCn: excl.nameCn,
      type: params.moveType,
      category: excl.category,
      zPower: excl.basePower,
      isExclusive: true,
      exclusiveAfterEffect: excl.afterEffect,
      effectSummaryCn: excl.descCn,
    };
  }

  if (params.category === 'Status') {
    const zSt = resolveZStatusEffect(mvId);
    return {
      nameCn: `Z-${params.moveNameCn}`,
      type: params.moveType,
      category: 'Status',
      zPower: 0,
      isExclusive: false,
      zStatusEffect: zSt,
      effectSummaryCn: zSt.descCn,
    };
  }

  const zPower = computeCanonicalZMovePower(mvId, params.basePower);
  return {
    nameCn: TYPE_ZMOVE_NAME_CN[params.moveType] || '究极无敌大冲撞',
    type: params.moveType,
    category: params.category,
    zPower,
    isExclusive: false,
    effectSummaryCn: `必中 · 威力 ${zPower} · 穿透守住25%`,
  };
}

// ==================== GEN 8 DYNAMAX & G-MAX MOVES ====================

export interface MaxMoveFieldEffectSpec {
  nameCn: string;
  effectKind: 'weather' | 'terrain' | 'ally_boost' | 'foe_unboost';
  weatherId?: 'SunnyDay' | 'RainDance' | 'Sandstorm' | 'Snow';
  terrainId?: 'electricterrain' | 'grassyterrain' | 'mistyterrain' | 'psychicterrain';
  stat?: BattleStatKey;
  effectDescCn: string;
}

export const TYPE_MAX_MOVE_SPEC: Record<string, MaxMoveFieldEffectSpec> = {
  Normal: { nameCn: '极巨攻击', effectKind: 'foe_unboost', stat: 'spe', effectDescCn: '敌方全员速度 -1' },
  Fire: { nameCn: '极巨火爆', effectKind: 'weather', weatherId: 'SunnyDay', effectDescCn: '开启 5 回合大晴天' },
  Water: { nameCn: '极巨水流', effectKind: 'weather', weatherId: 'RainDance', effectDescCn: '开启 5 回合大雨' },
  Electric: { nameCn: '极巨闪电', effectKind: 'terrain', terrainId: 'electricterrain', effectDescCn: '展开电气场地' },
  Grass: { nameCn: '极巨草原', effectKind: 'terrain', terrainId: 'grassyterrain', effectDescCn: '展开青草场地' },
  Ice: { nameCn: '极巨寒冰', effectKind: 'weather', weatherId: 'Snow', effectDescCn: '开启 5 回合下雪' },
  Fighting: { nameCn: '极巨拳斗', effectKind: 'ally_boost', stat: 'atk', effectDescCn: '我方全员物攻 +1' },
  Poison: { nameCn: '极巨酸毒', effectKind: 'ally_boost', stat: 'spa', effectDescCn: '我方全员特攻 +1' },
  Ground: { nameCn: '极巨大地', effectKind: 'ally_boost', stat: 'spd', effectDescCn: '我方全员特防 +1' },
  Flying: { nameCn: '极巨飞冲', effectKind: 'ally_boost', stat: 'spe', effectDescCn: '我方全员速度 +1' },
  Psychic: { nameCn: '极巨超能', effectKind: 'terrain', terrainId: 'psychicterrain', effectDescCn: '展开精神场地' },
  Bug: { nameCn: '极巨虫蛊', effectKind: 'foe_unboost', stat: 'spa', effectDescCn: '敌方全员特攻 -1' },
  Rock: { nameCn: '极巨岩石', effectKind: 'weather', weatherId: 'Sandstorm', effectDescCn: '开启 5 回合沙暴' },
  Ghost: { nameCn: '极巨幽魂', effectKind: 'foe_unboost', stat: 'def', effectDescCn: '敌方全员物防 -1' },
  Dragon: { nameCn: '极巨龙骑', effectKind: 'foe_unboost', stat: 'atk', effectDescCn: '敌方全员物攻 -1' },
  Dark: { nameCn: '极巨恶霸', effectKind: 'foe_unboost', stat: 'spd', effectDescCn: '敌方全员特防 -1' },
  Steel: { nameCn: '极巨钢铁', effectKind: 'ally_boost', stat: 'def', effectDescCn: '我方全员物防 +1' },
  Fairy: { nameCn: '极巨妖精', effectKind: 'terrain', terrainId: 'mistyterrain', effectDescCn: '展开薄雾场地' },
};

export interface GmaxExclusiveSpec {
  type: string;
  nameCn: string;
  gmaxBonusKind: 'wildfire_dot' | 'paralyze_foes' | 'aurora_veil' | 'trap_foes' | 'crit_focus' | 'stealth_rock';
  effectDescCn: string;
}

export const SPECIES_GMAX_MOVE_BY_ID: Record<string, GmaxExclusiveSpec> = {
  charizard: { type: 'Fire', nameCn: '超极巨地狱灭焰', gmaxBonusKind: 'wildfire_dot', effectDescCn: '灼烧敌方造成额外 1/6 HP 业火追伤' },
  blastoise: { type: 'Water', nameCn: '超极巨水炮轰灭', gmaxBonusKind: 'wildfire_dot', effectDescCn: '激流轰击造成额外 1/6 HP 奔流追伤' },
  venusaur: { type: 'Grass', nameCn: '超极巨灰飞鞭灭', gmaxBonusKind: 'wildfire_dot', effectDescCn: '荆棘抽击造成额外 1/6 HP 藤蔓追伤' },
  pikachu: { type: 'Electric', nameCn: '超极巨万雷轰顶', gmaxBonusKind: 'paralyze_foes', effectDescCn: '雷暴席卷使敌方陷入麻痹' },
  lapras: { type: 'Ice', nameCn: '超极巨极光旋律', gmaxBonusKind: 'aurora_veil', effectDescCn: '为我方铺开 5 回合极光幕减伤壁！' },
  gengar: { type: 'Ghost', nameCn: '超极巨幻影幽魂', gmaxBonusKind: 'trap_foes', effectDescCn: '影缚笼罩并削弱敌方全员物防 -1' },
  machamp: { type: 'Fighting', nameCn: '超极巨会心一击', gmaxBonusKind: 'crit_focus', effectDescCn: '我方全员物攻 +1 且要害率大幅提升' },
  coalossal: { type: 'Rock', nameCn: '超极巨炎石喷发', gmaxBonusKind: 'wildfire_dot', effectDescCn: '熔岩飞溅造成额外 1/6 HP 灼烧追伤' },
  drednaw: { type: 'Water', nameCn: '超极巨岩阵以待', gmaxBonusKind: 'stealth_rock', effectDescCn: '水流轰击并在敌方场地撒下隐形岩！' },
  rillaboom: { type: 'Grass', nameCn: '超极巨鼓击轰鸣', gmaxBonusKind: 'wildfire_dot', effectDescCn: '无视特性重击（固定威力 160）' },
  cinderace: { type: 'Fire', nameCn: '超极巨威烈火球', gmaxBonusKind: 'wildfire_dot', effectDescCn: '无视特性爆射（固定威力 160）' },
  inteleon: { type: 'Water', nameCn: '超极巨狙击神射', gmaxBonusKind: 'wildfire_dot', effectDescCn: '无视特性狙击（固定威力 160）' },
  urshifu: { type: 'Dark', nameCn: '超极巨夺命一击', gmaxBonusKind: 'wildfire_dot', effectDescCn: '完全击穿极巨防壁与守住！' },
  urshifurapidstrike: { type: 'Water', nameCn: '超极巨流水连击', gmaxBonusKind: 'wildfire_dot', effectDescCn: '完全击穿极巨防壁与守住！' },
};

/** Authentic Gen 8 Max Move Base Power Conversion Curve */
export function computeCanonicalMaxMovePower(moveType: string, rawBasePower: number, speciesId?: string): number {
  const sp = String(speciesId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if ((sp === 'rillaboom' && moveType === 'Grass') || (sp === 'cinderace' && moveType === 'Fire') || (sp === 'inteleon' && moveType === 'Water')) {
    return 160;
  }
  const bp = Math.max(0, Number(rawBasePower) || 0);
  if (moveType === 'Fighting' || moveType === 'Poison') {
    if (bp < 45) return 70;
    if (bp <= 54) return 75;
    if (bp <= 64) return 80;
    if (bp <= 74) return 85;
    if (bp <= 109) return 90;
    if (bp <= 149) return 95;
    return 100;
  }
  if (bp < 45) return 90;
  if (bp <= 54) return 100;
  if (bp <= 64) return 110;
  if (bp <= 74) return 120;
  if (bp <= 109) return 130;
  if (bp <= 149) return 140;
  return 150;
}

export interface ResolvedMaxMovePreview {
  nameCn: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  maxPower: number;
  isMaxGuard: boolean;
  isGmax: boolean;
  gmaxSpec?: GmaxExclusiveSpec;
  fieldSpec?: MaxMoveFieldEffectSpec;
  effectSummaryCn: string;
}

export function resolveMaxMovePreview(params: {
  speciesId: string;
  moveType: string;
  category: 'Physical' | 'Special' | 'Status';
  basePower: number;
}): ResolvedMaxMovePreview {
  if (params.category === 'Status') {
    return {
      nameCn: '极巨防壁',
      type: 'Normal',
      category: 'Status',
      maxPower: 0,
      isMaxGuard: true,
      isGmax: false,
      effectSummaryCn: '完全抵挡本回合一切攻击（含Z招式与极巨招式）',
    };
  }
  const spId = String(params.speciesId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const gmax = SPECIES_GMAX_MOVE_BY_ID[spId];
  const maxPower = computeCanonicalMaxMovePower(params.moveType, params.basePower, spId);
  if (gmax && gmax.type === params.moveType) {
    return {
      nameCn: gmax.nameCn,
      type: params.moveType,
      category: params.category,
      maxPower,
      isMaxGuard: false,
      isGmax: true,
      gmaxSpec: gmax,
      fieldSpec: TYPE_MAX_MOVE_SPEC[params.moveType],
      effectSummaryCn: `必中 · 威力 ${maxPower} · ${gmax.effectDescCn}`,
    };
  }
  const spec = TYPE_MAX_MOVE_SPEC[params.moveType] || TYPE_MAX_MOVE_SPEC.Normal;
  return {
    nameCn: spec.nameCn,
    type: params.moveType,
    category: params.category,
    maxPower,
    isMaxGuard: false,
    isGmax: false,
    fieldSpec: spec,
    effectSummaryCn: `必中 · 威力 ${maxPower} · ${spec.effectDescCn}`,
  };
}
