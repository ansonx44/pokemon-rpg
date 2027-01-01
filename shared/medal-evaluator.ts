import {
  ALL_HONOR_MEDALS,
  BADGE_REGION_GROUPS,
  canonicalHonorMedalLabel,
  normalizeRegionShortName,
  resolveBadgeCase,
  type HonorMedalDef,
  type MedalUnlockMode,
} from './badges';
import { resolveIdentityUiProfile } from './identity-ui';
import { NATIONAL_DEX_TOTAL, REGIONAL_DEX_NUMS } from './regional-dex-nums';
import { resolveSpeciesTypes } from './species-types-map';
import type { GameSave, PokemonInstance } from './types';

export interface MedalUnlockInfo {
  unlockMode: MedalUnlockMode;
  modeLabelCn: string;
  modeIcon: string;
  conditionCn: string;
}

export interface MedalProgressInfo {
  current: number;
  target: number;
  unit: string;
  percent: number;
  met: boolean;
  detailCn?: string;
}

export interface AutoUnlockedMedalNotice {
  id: string;
  nameCn: string;
  reason: string;
}

export const MEDAL_UNLOCK_MODE_META: Record<MedalUnlockMode, { labelCn: string; icon: string }> = {
  auto: { labelCn: '自动达成解锁', icon: '⚙️' },
  battle: { labelCn: '实战挑战解锁', icon: '⚔️' },
  story: { labelCn: '剧情/赛事解锁', icon: '📖' },
};

// Legendary & Mythical National Dex IDs (Gen 1 - Gen 9) for `mem_legend_witness` auto-check
const LEGENDARY_OR_MYTHICAL_NUMS = new Set<number>([
  144, 145, 146, 150, 151, // Gen 1
  243, 244, 245, 249, 250, 251, // Gen 2
  377, 378, 379, 380, 381, 382, 383, 384, 385, 386, // Gen 3
  480, 481, 482, 483, 484, 485, 486, 487, 488, 489, 490, 491, 492, 493, // Gen 4
  494, 638, 639, 640, 641, 642, 643, 644, 645, 646, 647, 648, 649, // Gen 5
  716, 717, 718, 719, 720, 721, // Gen 6
  785, 786, 787, 788, 789, 790, 791, 792, 800, 801, 802, 807, 808, 809, // Gen 7
  888, 889, 890, 891, 892, 893, 894, 895, 896, 897, 898, 905, // Gen 8
  1001, 1002, 1003, 1004, 1007, 1008, 1014, 1015, 1016, 1017, 1024, 1025, // Gen 9
]);

const SEEN_TIER_TARGETS: Record<string, number> = {
  ach_seen_15: 15,
  ach_seen_50: 50,
  ach_seen_100: 100,
  ach_seen_250: 250,
  ach_seen_500: 500,
  ach_seen_800: 800,
};

const CAUGHT_TIER_TARGETS: Record<string, number> = {
  ach_caught_10: 10,
  ach_caught_30: 30,
  ach_caught_80: 80,
  ach_caught_150: 150,
  ach_caught_300: 300,
  ach_caught_500: 500,
};

const REGIONAL_DEX_MEDAL_MAP: Record<string, string> = {
  dex_complete_kanto: '关都',
  dex_complete_johto: '城都',
  dex_complete_hoenn: '丰缘',
  dex_complete_sinnoh: '神奥',
  dex_complete_hisui: '洗翠',
  dex_complete_unova: '合众',
  dex_complete_kalos: '卡洛斯',
  dex_complete_alola: '阿罗拉',
  dex_complete_galar: '伽勒尔',
  dex_complete_paldea: '帕底亚',
};

const TYPE_MASTER_MEDAL_MAP: Record<string, { typeEn: string; typeCn: string }> = {
  type_master_normal: { typeEn: 'Normal', typeCn: '一般' },
  type_master_fire: { typeEn: 'Fire', typeCn: '火' },
  type_master_water: { typeEn: 'Water', typeCn: '水' },
  type_master_grass: { typeEn: 'Grass', typeCn: '草' },
  type_master_electric: { typeEn: 'Electric', typeCn: '电' },
  type_master_ice: { typeEn: 'Ice', typeCn: '冰' },
  type_master_fighting: { typeEn: 'Fighting', typeCn: '格斗' },
  type_master_poison: { typeEn: 'Poison', typeCn: '毒' },
  type_master_ground: { typeEn: 'Ground', typeCn: '地面' },
  type_master_flying: { typeEn: 'Flying', typeCn: '飞行' },
  type_master_psychic: { typeEn: 'Psychic', typeCn: '超能力' },
  type_master_bug: { typeEn: 'Bug', typeCn: '虫' },
  type_master_rock: { typeEn: 'Rock', typeCn: '岩石' },
  type_master_ghost: { typeEn: 'Ghost', typeCn: '幽灵' },
  type_master_dragon: { typeEn: 'Dragon', typeCn: '龙' },
  type_master_dark: { typeEn: 'Dark', typeCn: '恶' },
  type_master_steel: { typeEn: 'Steel', typeCn: '钢' },
  type_master_fairy: { typeEn: 'Fairy', typeCn: '妖精' },
};

const AUTO_MEDAL_RULES: Record<string, { conditionCn: string }> = {
  contest_star: {
    conditionCn: '集齐帅气、美丽、可爱、聪明、强壮全部 5 枚大师级华丽缎带后自动解锁。',
  },
  champ_hall_of_fame: {
    conditionCn: '在任一地区集齐全部 8 枚官方道馆徽章，或获得任意一枚地区联盟冠军奖章后自动解锁。',
  },
  mem_partner_bond: {
    conditionCn: '同行队伍或盒子中任意一只宝可梦的亲密度达到满值（255）后自动解锁。',
  },
  mem_effort: {
    conditionCn: '同行队伍或盒子中任意一只宝可梦的努力值总和修炼至 ≥ 508（满额 510）后自动解锁。',
  },
  mem_footprint: {
    conditionCn: '同行队伍或盒子中任意一只宝可梦达到 Lv.30 以上且亲密度 ≥ 180 后自动解锁。',
  },
  mem_shiny_hunter: {
    conditionCn: '在队伍或盒子中收服并拥有至少 1 只异色闪光宝可梦后自动解锁。',
  },
  mem_legend_witness: {
    conditionCn: '收服至少 1 只传说/幻之宝可梦后自动解锁（也可在剧情中平息神兽事件由 AI 颁发）。',
  },
  mem_hundred_wins: {
    conditionCn: '在真实对战引擎中累计获得 20 场战斗胜利后自动解锁。',
  },
  mem_dex_master: {
    conditionCn: '图鉴累计邂逅或收服达到 50 种不同宝可梦后自动解锁。',
  },
  mem_traveler: {
    conditionCn: '足迹跨越至少 2 个不同大地区（旅途前往或获得跨区徽章）后自动解锁。',
  },
  // Seen Dex tiers
  ...Object.fromEntries(
    Object.entries(SEEN_TIER_TARGETS).map(([id, n]) => [
      id,
      { conditionCn: `在野外遭遇、对战或收服中累计在图鉴点亮「已见过」${n} 种不同宝可梦后自动解锁。` },
    ]),
  ),
  // Caught Dex tiers
  ...Object.fromEntries(
    Object.entries(CAUGHT_TIER_TARGETS).map(([id, n]) => [
      id,
      { conditionCn: `累计捕捉/进化/孵化获得 ${n} 种不同宝可梦后自动解锁（存入云仓不倒退）。` },
    ]),
  ),
  // Regional & National Dex completion diplomas
  ...Object.fromEntries(
    Object.entries(REGIONAL_DEX_MEDAL_MAP).map(([id, reg]) => [
      id,
      {
        conditionCn: `累计捕捉集齐「${reg}地区图鉴」全部 ${REGIONAL_DEX_NUMS[reg]?.length || 150} 种宝可梦后自动颁发。`,
      },
    ]),
  ),
  dex_complete_national: {
    conditionCn: `累计捕捉集齐全国图鉴全部 ${NATIONAL_DEX_TOTAL} 种宝可梦后自动颁发无上荣耀证书。`,
  },
  // Breeding & Growth achievements
  breed_full_party: { conditionCn: '随身同行队伍编满 6 只宝可梦后自动解锁。' },
  breed_lv50: { conditionCn: '队伍或盒子中任意一只宝可梦培育至 Lv.50 以上后自动解锁。' },
  breed_lv100: { conditionCn: '队伍或盒子中任意一只宝可梦培育至 Lv.100 满级后自动解锁。' },
  breed_six_lv100: { conditionCn: '随身同行 6 只宝可梦全部培育至 Lv.100 满级后自动解锁。' },
  breed_ev_starter: { conditionCn: '任意一只宝可梦通过实战击败对手或服用营养增强剂使努力值总和 ≥ 100 后自动解锁。' },
  breed_ev_three: { conditionCn: '累计至少 3 只不同宝可梦的努力值总和均修炼至满额（≥ 508）后自动解锁。' },
  breed_bond_three: { conditionCn: '累计至少 3 只不同宝可梦的亲密度均达到满值（255）后自动解锁。' },
  breed_egg_hatch: { conditionCn: '通过洛托姆小手机培育屋成功孵化至少 1 枚宝可梦蛋后自动解锁。' },
  breed_evo_master: { conditionCn: '累计完成 5 次宝可梦进化（含升级/进化石/通信连接绳/剧情进化）后自动解锁。' },
  breed_shiny_trio: { conditionCn: '在队伍或盒子中累计拥有至少 3 只异色闪光宝可梦后自动解锁。' },
  breed_wins_50: { conditionCn: '在真实对战引擎中累计赢得 50 场胜利后自动解锁。' },
  breed_wins_100: { conditionCn: '在真实对战引擎中累计赢得 100 场胜利后自动解锁。' },
  breed_millionaire: { conditionCn: '当前所持资金达到 ₽100,000 后自动解锁。' },
  breed_world_walker: { conditionCn: '冒险足迹跨越至少 5 个不同大地区后自动解锁。' },
  // 18-Type Specialist Medals (Strictly requires 6 distinct Lv.50+ species of that type!)
  ...Object.fromEntries(
    Object.entries(TYPE_MASTER_MEDAL_MAP).map(([id, meta]) => [
      id,
      {
        conditionCn: `在队伍或盒子中培育出至少 6 种不同且等级均达到 Lv.50+ 的【${meta.typeCn}】属性宝可梦（未满 Lv.50 不计入进度）后自动解锁。`,
      },
    ]),
  ),
};

const EXPLICIT_MEDAL_RULES: Record<string, { unlockMode: MedalUnlockMode; conditionCn: string }> = {
  // Contest & Performance
  contest_cool: { unlockMode: 'story', conditionCn: '参加华丽大赛「帅气组」并在大师级演出与审查中夺冠。' },
  contest_beauty: { unlockMode: 'story', conditionCn: '参加华丽大赛「美丽组」并在大师级演出与审查中夺冠。' },
  contest_cute: { unlockMode: 'story', conditionCn: '参加华丽大赛「可爱组」并在大师级演出与审查中夺冠。' },
  contest_clever: { unlockMode: 'story', conditionCn: '参加华丽大赛「聪明组」并在大师级演出与审查中夺冠。' },
  contest_tough: { unlockMode: 'story', conditionCn: '参加华丽大赛「强壮组」并在大师级演出与审查中夺冠。' },
  contest_kanto: { unlockMode: 'story', conditionCn: '在关都地区举办的华丽大赛正赛中赢得优胜缎带。' },
  contest_johto: { unlockMode: 'story', conditionCn: '在城都地区举办的华丽大赛正赛中赢得优胜缎带。' },
  contest_hoenn: { unlockMode: 'story', conditionCn: '在丰缘地区举办的华丽大赛正赛中赢得优胜缎带。' },
  contest_sinnoh: { unlockMode: 'story', conditionCn: '在神奥地区举办的华丽大赛正赛中赢得优胜缎带。' },
  contest_kalos_key: { unlockMode: 'story', conditionCn: '在卡洛斯三冠卫星赛新手级演出中拔得头筹，获赠公主钥匙。' },
  contest_grand_festival: { unlockMode: 'story', conditionCn: '携 5 枚地区缎带出战华丽大型庆典并夺得总冠军（顶级协调训练家）。' },
  movie_indie: { unlockMode: 'story', conditionCn: '前往合众「宝可梦好莱坞」完成首部影片拍摄并获得好评。' },
  movie_star: { unlockMode: 'story', conditionCn: '在宝可梦好莱坞主演多部热门题材电影，达成明星级票房与口碑。' },
  movie_blockbuster: { unlockMode: 'story', conditionCn: '在宝可梦好莱坞拍出隐藏圆满结局，创下百亿级票房纪录。' },
  movie_superstar: { unlockMode: 'story', conditionCn: '在宝可梦好莱坞登顶超级巨星殿堂，赢得全地区影迷赞誉。' },

  // Champions & Tournaments
  champ_kanto: { unlockMode: 'battle', conditionCn: '集齐关都 8 徽章后，于石英高原击败关都四天王与冠军（渡/青绿/赤红）。' },
  champ_johto: { unlockMode: 'battle', conditionCn: '集齐城都 8 徽章后，于石英高原/白银山击败冠军渡或传说训练家赤红。' },
  champ_hoenn: { unlockMode: 'battle', conditionCn: '集齐丰缘 8 徽章后，于彩幽市击败丰缘四天王与冠军（大吾/米可利）。' },
  champ_sinnoh: { unlockMode: 'battle', conditionCn: '集齐神奥 8 徽章后，于宝可梦联盟击败神奥四天王与冠军竹兰。' },
  champ_unova: { unlockMode: 'battle', conditionCn: '集齐合众 8 徽章后，于合众联盟击败四天王与冠军（艾莉丝/阿戴克）。' },
  champ_kalos: { unlockMode: 'battle', conditionCn: '集齐卡洛斯 8 徽章后，于卡洛斯联盟击败四天王与冠军卡露乃。' },
  champ_alola: { unlockMode: 'battle', conditionCn: '完成阿罗拉诸岛巡礼，于拉纳基拉山登顶成为初代阿罗拉冠军。' },
  champ_galar: { unlockMode: 'battle', conditionCn: '集齐伽勒尔 8 徽章并在宫门竞技场淘汰赛中击败无败冠军丹帝。' },
  champ_paldea: { unlockMode: 'battle', conditionCn: '通过帕底亚 8 道馆考验与冠军测试，击败首席冠军也慈。' },
  champ_league_cup: { unlockMode: 'battle', conditionCn: '在任一地区年度联盟大会淘汰赛中连克劲敌夺得大会优胜奖杯。' },
  champ_masters_eight: { unlockMode: 'battle', conditionCn: '在世界锦标赛大师球级淘汰赛击败八大师席位强敌，登顶世界之巅。' },
  champ_hisui: { unlockMode: 'story', conditionCn: '在洗翠时空异变或古代遗址剧情中完成银河队/金刚队/珍珠队高阶委托。' },
  champ_p6_tourney: { unlockMode: 'battle', conditionCn: '在官方邀请赛、合众 PWT 锦标赛或冠军联盟特别赛中夺冠。' },
  league_top32: { unlockMode: 'battle', conditionCn: '在任一地区年度联盟大会预赛突围晋级 32 强后颁发。' },
  league_top16: { unlockMode: 'battle', conditionCn: '在任一地区年度联盟大会淘汰赛晋级 16 强后颁发。' },
  league_top8: { unlockMode: 'battle', conditionCn: '在任一地区年度联盟大会晋级 8 强（进入 6v6 全面对战舞台）后颁发。' },
  league_top4: { unlockMode: 'battle', conditionCn: '在任一地区年度联盟大会晋级 4 强半决赛后颁发。' },
  league_third: { unlockMode: 'battle', conditionCn: '在任一地区年度联盟大会赢得季军（第 3 名）后颁发。' },
  league_runnerup: { unlockMode: 'battle', conditionCn: '在任一地区年度联盟大会杀入总决赛并荣获亚军（第 2 名）后颁发。' },

  // Frontier & Battle Facilities
  mem_orange_star: { unlockMode: 'battle', conditionCn: '前往橘子群岛，击败南十字星四馆主并在柑橘岛战胜首席训练家勇次。' },
  mem_rainbow_end: { unlockMode: 'battle', conditionCn: '在主线终章中迎战并彻底击溃跨次元彩虹火箭队与异世界坂木。' },
  mem_gourmet: { unlockMode: 'story', conditionCn: '在旅途中制作极品宝芬/宝可梦三明治并在美食评审或伙伴试吃中大获成功。' },
  mem_festival: { unlockMode: 'story', conditionCn: '参与任一城镇的烟火大会、祭典或庆典活动并留下难忘回忆。' },
};

export function getMedalUnlockInfo(medal: HonorMedalDef): MedalUnlockInfo {
  if (AUTO_MEDAL_RULES[medal.id]) {
    return {
      unlockMode: 'auto',
      modeLabelCn: MEDAL_UNLOCK_MODE_META.auto.labelCn,
      modeIcon: MEDAL_UNLOCK_MODE_META.auto.icon,
      conditionCn: medal.conditionCn || AUTO_MEDAL_RULES[medal.id].conditionCn,
    };
  }
  if (medal.unlockMode && medal.conditionCn) {
    const meta = MEDAL_UNLOCK_MODE_META[medal.unlockMode];
    return {
      unlockMode: medal.unlockMode,
      modeLabelCn: meta.labelCn,
      modeIcon: meta.icon,
      conditionCn: medal.conditionCn,
    };
  }
  if (EXPLICIT_MEDAL_RULES[medal.id]) {
    const r = EXPLICIT_MEDAL_RULES[medal.id];
    const meta = MEDAL_UNLOCK_MODE_META[r.unlockMode];
    return {
      unlockMode: r.unlockMode,
      modeLabelCn: meta.labelCn,
      modeIcon: meta.icon,
      conditionCn: r.conditionCn,
    };
  }
  if (medal.category === 'tower') {
    const meta = MEDAL_UNLOCK_MODE_META.battle;
    return {
      unlockMode: 'battle',
      modeLabelCn: meta.labelCn,
      modeIcon: meta.icon,
      conditionCn: `前往${medal.originCn}，在实战对战中击败「${medal.giverCn}」赢得认证。`,
    };
  }
  if (medal.category === 'career') {
    const isBattleHeavy = medal.careerSubGroup === 'order' || medal.careerSubGroup === 'org' || medal.careerSubGroup === 'wild';
    const mode: MedalUnlockMode = isBattleHeavy ? 'battle' : 'story';
    const meta = MEDAL_UNLOCK_MODE_META[mode];
    return {
      unlockMode: mode,
      modeLabelCn: meta.labelCn,
      modeIcon: meta.icon,
      conditionCn: `推进「${medal.originCn}」专属剧情或考核，获得「${medal.giverCn}」认可后颁发。`,
    };
  }
  const fallbackMode: MedalUnlockMode = medal.category === 'champion' ? 'battle' : 'story';
  const meta = MEDAL_UNLOCK_MODE_META[fallbackMode];
  return {
    unlockMode: fallbackMode,
    modeLabelCn: meta.labelCn,
    modeIcon: meta.icon,
    conditionCn: `${medal.originCn}（由「${medal.giverCn}」在剧情或赛事完成后颁发）。`,
  };
}

function getAllOwnedPokemon(save: GameSave): PokemonInstance[] {
  return [...(save.state.party || []), ...(save.state.box || [])];
}

function collectCaughtSpeciesSet(save: GameSave): Set<number> {
  const caught = new Set<number>();
  for (const n of save.caughtSpecies || []) {
    if (Number.isFinite(n) && n > 0) caught.add(n);
  }
  for (const m of getAllOwnedPokemon(save)) {
    if (m.speciesNum && m.speciesNum > 0) caught.add(m.speciesNum);
  }
  return caught;
}

function collectSeenSpeciesSet(save: GameSave): Set<number> {
  const seen = collectCaughtSpeciesSet(save);
  for (const n of save.seenSpecies || []) {
    if (Number.isFinite(n) && n > 0) seen.add(n);
  }
  return seen;
}

function sumEvs(mon: PokemonInstance): number {
  const e = mon.evs;
  if (!e) return 0;
  return (e.hp || 0) + (e.atk || 0) + (e.def || 0) + (e.spa || 0) + (e.spd || 0) + (e.spe || 0);
}

function collectVisitedRegionSet(save: GameSave): Set<string> {
  const regions = new Set<string>();
  const addRegion = (raw?: string) => {
    const norm = normalizeRegionShortName(raw);
    if (norm) regions.add(norm);
    else if (raw && raw.trim()) {
      const cleaned = raw.trim().replace(/地区$/, '');
      if (cleaned.length >= 2 && cleaned.length <= 6) regions.add(cleaned);
    }
  };
  addRegion(save.state.environment?.region);
  for (const r of save.visitedRegions || []) addRegion(r);
  const resolved = resolveBadgeCase(save.state.trainer?.badges || [], save.state.environment?.region);
  for (const [region, st] of Object.entries(resolved.byRegionCounts)) {
    if (st.owned > 0) addRegion(region);
  }
  return regions;
}

export function evaluateMedalProgress(save: GameSave, medalId: string): MedalProgressInfo | null {
  const resolved = resolveBadgeCase(save.state.trainer?.badges || [], save.state.environment?.region);
  const ownedMedals = resolved.ownedHonorIds;
  const allMons = getAllOwnedPokemon(save);

  switch (medalId) {
    case 'contest_star': {
      const fiveIds = ['contest_cool', 'contest_beauty', 'contest_cute', 'contest_clever', 'contest_tough'];
      const cur = fiveIds.filter(id => ownedMedals.has(id)).length;
      return {
        current: cur,
        target: 5,
        unit: '枚属性缎带',
        percent: Math.min(100, Math.round((cur / 5) * 100)),
        met: cur >= 5,
      };
    }
    case 'champ_hall_of_fame': {
      const hasAnyChamp = ALL_HONOR_MEDALS.some(
        m => m.category === 'champion' && m.id !== 'champ_hall_of_fame' && ownedMedals.has(m.id),
      );
      if (hasAnyChamp) {
        return {
          current: 1,
          target: 1,
          unit: '座冠军殿堂',
          percent: 100,
          met: true,
          detailCn: '已获地区冠军奖章',
        };
      }
      const bestRegionCount = Math.max(0, ...Object.values(resolved.byRegionCounts).map(r => r.owned));
      return {
        current: Math.min(8, bestRegionCount),
        target: 8,
        unit: '枚单区道馆徽章',
        percent: Math.min(100, Math.round((Math.min(8, bestRegionCount) / 8) * 100)),
        met: bestRegionCount >= 8,
      };
    }
    case 'mem_partner_bond': {
      const maxHap = allMons.reduce((mx, m) => Math.max(mx, Number(m.happiness) || 0), 0);
      return {
        current: Math.min(255, maxHap),
        target: 255,
        unit: '最高亲密度',
        percent: Math.min(100, Math.round((Math.min(255, maxHap) / 255) * 100)),
        met: maxHap >= 255,
      };
    }
    case 'mem_effort': {
      const maxEv = allMons.reduce((mx, m) => Math.max(mx, sumEvs(m)), 0);
      return {
        current: Math.min(508, maxEv),
        target: 508,
        unit: '努力值总和',
        percent: Math.min(100, Math.round((Math.min(508, maxEv) / 508) * 100)),
        met: maxEv >= 508,
      };
    }
    case 'mem_footprint': {
      const qualified = allMons.filter(m => (m.level || 0) >= 30 && (m.happiness || 0) >= 180);
      const bestMon = allMons.reduce<PokemonInstance | null>((best, cur) => {
        if (!best) return cur;
        const bScore = Math.min(1, (best.level || 0) / 30) + Math.min(1, (best.happiness || 0) / 180);
        const cScore = Math.min(1, (cur.level || 0) / 30) + Math.min(1, (cur.happiness || 0) / 180);
        return cScore > bScore ? cur : best;
      }, null);
      const pct = bestMon
        ? Math.min(
            100,
            Math.round(
              ((Math.min(1, (bestMon.level || 0) / 30) + Math.min(1, (bestMon.happiness || 0) / 180)) / 2) * 100,
            ),
          )
        : 0;
      return {
        current: qualified.length > 0 ? 1 : 0,
        target: 1,
        unit: '只达标伙伴',
        percent: qualified.length > 0 ? 100 : pct,
        met: qualified.length > 0,
        detailCn: bestMon ? `最佳：${bestMon.nickname || bestMon.nameCn} Lv.${bestMon.level} / 亲密 ${bestMon.happiness}` : undefined,
      };
    }
    case 'mem_shiny_hunter': {
      const shinies = allMons.filter(m => Boolean(m.shiny)).length;
      return {
        current: Math.min(1, shinies),
        target: 1,
        unit: '只闪光宝可梦',
        percent: shinies >= 1 ? 100 : 0,
        met: shinies >= 1,
      };
    }
    case 'mem_legend_witness': {
      const legends = allMons.filter(m => LEGENDARY_OR_MYTHICAL_NUMS.has(Number(m.speciesNum) || 0)).length;
      return {
        current: Math.min(1, legends),
        target: 1,
        unit: '只传说/幻之宝可梦',
        percent: legends >= 1 ? 100 : 0,
        met: legends >= 1,
      };
    }
    case 'mem_hundred_wins': {
      const wins = Math.max(0, Number(save.battleWins) || 0);
      return {
        current: Math.min(20, wins),
        target: 20,
        unit: '场对战胜利',
        percent: Math.min(100, Math.round((Math.min(20, wins) / 20) * 100)),
        met: wins >= 20,
      };
    }
    case 'mem_dex_master': {
      const dexSet = collectSeenSpeciesSet(save);
      const cur = dexSet.size;
      return {
        current: Math.min(50, cur),
        target: 50,
        unit: '种图鉴记录',
        percent: Math.min(100, Math.round((Math.min(50, cur) / 50) * 100)),
        met: cur >= 50,
      };
    }
    case 'mem_traveler': {
      const regions = collectVisitedRegionSet(save);
      const cur = regions.size;
      return {
        current: Math.min(2, cur),
        target: 2,
        unit: '个大地区足迹',
        percent: Math.min(100, Math.round((Math.min(2, cur) / 2) * 100)),
        met: cur >= 2,
        detailCn: regions.size > 0 ? `已踏足：${Array.from(regions).join('、')}` : undefined,
      };
    }
    case 'dex_complete_national': {
      const caught = collectCaughtSpeciesSet(save);
      const cur = Math.min(NATIONAL_DEX_TOTAL, caught.size);
      return {
        current: cur,
        target: NATIONAL_DEX_TOTAL,
        unit: '种全国图鉴已捕捉',
        percent: Math.min(100, Math.round((cur / NATIONAL_DEX_TOTAL) * 100)),
        met: cur >= NATIONAL_DEX_TOTAL,
      };
    }
    case 'breed_full_party': {
      const cur = (save.state.party || []).length;
      return {
        current: Math.min(6, cur),
        target: 6,
        unit: '只同行伙伴',
        percent: Math.min(100, Math.round((Math.min(6, cur) / 6) * 100)),
        met: cur >= 6,
      };
    }
    case 'breed_lv50': {
      const maxLv = allMons.reduce((mx, m) => Math.max(mx, Number(m.level) || 0), 0);
      return {
        current: Math.min(50, maxLv),
        target: 50,
        unit: '最高等级',
        percent: Math.min(100, Math.round((Math.min(50, maxLv) / 50) * 100)),
        met: maxLv >= 50,
      };
    }
    case 'breed_lv100': {
      const maxLv = allMons.reduce((mx, m) => Math.max(mx, Number(m.level) || 0), 0);
      return {
        current: Math.min(100, maxLv),
        target: 100,
        unit: '最高等级',
        percent: Math.min(100, Math.round((Math.min(100, maxLv) / 100) * 100)),
        met: maxLv >= 100,
      };
    }
    case 'breed_six_lv100': {
      const party = save.state.party || [];
      const cur = party.filter(m => (Number(m.level) || 0) >= 100).length;
      return {
        current: Math.min(6, cur),
        target: 6,
        unit: '只满级随行伙伴',
        percent: Math.min(100, Math.round((Math.min(6, cur) / 6) * 100)),
        met: party.length >= 6 && cur >= 6,
      };
    }
    case 'breed_ev_starter': {
      const maxEv = allMons.reduce((mx, m) => Math.max(mx, sumEvs(m)), 0);
      return {
        current: Math.min(100, maxEv),
        target: 100,
        unit: '最高努力值总和',
        percent: Math.min(100, Math.round((Math.min(100, maxEv) / 100) * 100)),
        met: maxEv >= 100,
      };
    }
    case 'breed_ev_three': {
      const cur = allMons.filter(m => sumEvs(m) >= 508).length;
      return {
        current: Math.min(3, cur),
        target: 3,
        unit: '只满努力宝可梦',
        percent: Math.min(100, Math.round((Math.min(3, cur) / 3) * 100)),
        met: cur >= 3,
      };
    }
    case 'breed_bond_three': {
      const cur = allMons.filter(m => (Number(m.happiness) || 0) >= 255).length;
      return {
        current: Math.min(3, cur),
        target: 3,
        unit: '只满亲密伙伴',
        percent: Math.min(100, Math.round((Math.min(3, cur) / 3) * 100)),
        met: cur >= 3,
      };
    }
    case 'breed_egg_hatch': {
      const cur = Math.max(0, Number(save.eggsHatched) || 0);
      return {
        current: Math.min(1, cur),
        target: 1,
        unit: '枚孵化宝可梦蛋',
        percent: cur >= 1 ? 100 : 0,
        met: cur >= 1,
      };
    }
    case 'breed_evo_master': {
      const cur = Math.max(0, Number(save.evolutionsCount) || 0);
      return {
        current: Math.min(5, cur),
        target: 5,
        unit: '次宝可梦进化',
        percent: Math.min(100, Math.round((Math.min(5, cur) / 5) * 100)),
        met: cur >= 5,
      };
    }
    case 'breed_shiny_trio': {
      const cur = allMons.filter(m => Boolean(m.shiny)).length;
      return {
        current: Math.min(3, cur),
        target: 3,
        unit: '只闪光宝可梦',
        percent: Math.min(100, Math.round((Math.min(3, cur) / 3) * 100)),
        met: cur >= 3,
      };
    }
    case 'breed_wins_50': {
      const cur = Math.max(0, Number(save.battleWins) || 0);
      return {
        current: Math.min(50, cur),
        target: 50,
        unit: '场实战胜利',
        percent: Math.min(100, Math.round((Math.min(50, cur) / 50) * 100)),
        met: cur >= 50,
      };
    }
    case 'breed_wins_100': {
      const cur = Math.max(0, Number(save.battleWins) || 0);
      return {
        current: Math.min(100, cur),
        target: 100,
        unit: '场实战胜利',
        percent: Math.min(100, Math.round((Math.min(100, cur) / 100) * 100)),
        met: cur >= 100,
      };
    }
    case 'breed_millionaire': {
      const money = Math.max(0, Number(save.state.trainer?.money) || 0);
      return {
        current: Math.min(100000, money),
        target: 100000,
        unit: '₽ 资金',
        percent: Math.min(100, Math.round((Math.min(100000, money) / 100000) * 100)),
        met: money >= 100000,
      };
    }
    case 'breed_world_walker': {
      const regions = collectVisitedRegionSet(save);
      const cur = regions.size;
      return {
        current: Math.min(5, cur),
        target: 5,
        unit: '个大地区足迹',
        percent: Math.min(100, Math.round((Math.min(5, cur) / 5) * 100)),
        met: cur >= 5,
        detailCn: regions.size > 0 ? `已踏足：${Array.from(regions).join('、')}` : undefined,
      };
    }
    default: {
      // Dynamic tables: Seen tiers, Caught tiers, 10 Regional Dex Diplomas, 18 Type Masters
      if (SEEN_TIER_TARGETS[medalId]) {
        const target = SEEN_TIER_TARGETS[medalId];
        const cur = collectSeenSpeciesSet(save).size;
        return {
          current: Math.min(target, cur),
          target,
          unit: '种已见过',
          percent: Math.min(100, Math.round((Math.min(target, cur) / target) * 100)),
          met: cur >= target,
        };
      }
      if (CAUGHT_TIER_TARGETS[medalId]) {
        const target = CAUGHT_TIER_TARGETS[medalId];
        const cur = collectCaughtSpeciesSet(save).size;
        return {
          current: Math.min(target, cur),
          target,
          unit: '种已捕捉',
          percent: Math.min(100, Math.round((Math.min(target, cur) / target) * 100)),
          met: cur >= target,
        };
      }
      if (REGIONAL_DEX_MEDAL_MAP[medalId]) {
        const regName = REGIONAL_DEX_MEDAL_MAP[medalId];
        const reqList = REGIONAL_DEX_NUMS[regName] || [];
        const caught = collectCaughtSpeciesSet(save);
        let cur = 0;
        for (const n of reqList) {
          if (caught.has(n)) cur++;
        }
        const target = reqList.length || 150;
        return {
          current: cur,
          target,
          unit: `种${regName}图鉴已捕捉`,
          percent: Math.min(100, Math.round((cur / target) * 100)),
          met: cur >= target && target > 0,
        };
      }
      if (TYPE_MASTER_MEDAL_MAP[medalId]) {
        const meta = TYPE_MASTER_MEDAL_MAP[medalId];
        // STRICT RULE: Only count Pokémon that have ALREADY reached Lv.50+!
        const allOfType = allMons.filter(m => {
          const types = resolveSpeciesTypes(m.speciesId, m.speciesNum);
          return types.some(t => t.toLowerCase() === meta.typeEn.toLowerCase());
        });
        const qualifiedLv50 = allOfType.filter(m => (Number(m.level) || 0) >= 50);
        const distinctSpecies = new Set(qualifiedLv50.map(m => m.speciesNum || m.speciesId)).size;
        const maxLv = allOfType.reduce((mx, m) => Math.max(mx, Number(m.level) || 0), 0);
        const target = 6;
        const met = distinctSpecies >= target;
        const pct = met ? 100 : Math.min(99, Math.round((Math.min(target, distinctSpecies) / target) * 100));
        return {
          current: Math.min(target, distinctSpecies),
          target,
          unit: `种 Lv.50+ ${meta.typeCn}系满编阵容`,
          percent: pct,
          met,
          detailCn:
            qualifiedLv50.length > 0
              ? `已达 Lv.50+：${distinctSpecies}/6 种（最高 Lv.${maxLv}）`
              : allOfType.length > 0
                ? `现有 ${allOfType.length} 只${meta.typeCn}系均未满 Lv.50（最高 Lv.${maxLv}，需 Lv.50+ 才计入）`
                : `尚未拥有${meta.typeCn}属性宝可梦`,
        };
      }
      return null;
    }
  }
}

/**
 * Evaluates all auto-unlockable milestones against the live GameSave,
 * mutates `save.state.trainer.badges` and `save.visitedRegions` in-place when new milestones are reached,
 * and returns a list of newly unlocked medals for UI celebration toasts.
 */
export function applyAutoMedalUnlocks(save: GameSave): {
  changed: boolean;
  newlyUnlocked: AutoUnlockedMedalNotice[];
} {
  let changed = false;
  const newlyUnlocked: AutoUnlockedMedalNotice[] = [];

  // Keep visitedRegions synced whenever region changes
  const curRegion = normalizeRegionShortName(save.state.environment?.region) || (save.state.environment?.region || '').replace(/地区$/, '').trim();
  if (curRegion) {
    const prev = Array.isArray(save.visitedRegions) ? save.visitedRegions : [];
    if (!prev.includes(curRegion)) {
      save.visitedRegions = [...prev, curRegion];
      changed = true;
    }
  }

  // Keep caughtSpecies & seenSpecies monotonically synced from current party + box
  const caughtSet = collectCaughtSpeciesSet(save);
  const prevCaught = Array.isArray(save.caughtSpecies) ? save.caughtSpecies : [];
  if (caughtSet.size > prevCaught.length) {
    save.caughtSpecies = Array.from(caughtSet);
    changed = true;
  }
  const seenSet = collectSeenSpeciesSet(save);
  const prevSeen = Array.isArray(save.seenSpecies) ? save.seenSpecies : [];
  if (seenSet.size > prevSeen.length) {
    save.seenSpecies = Array.from(seenSet);
    changed = true;
  }

  if (!Array.isArray(save.state.trainer.badges)) {
    save.state.trainer.badges = [];
  }

  const resolved = resolveBadgeCase(save.state.trainer.badges, save.state.environment?.region);
  for (const medalId of Object.keys(AUTO_MEDAL_RULES)) {
    if (resolved.ownedHonorIds.has(medalId)) continue;
    const progress = evaluateMedalProgress(save, medalId);
    if (!progress || !progress.met) continue;
    const def = ALL_HONOR_MEDALS.find(m => m.id === medalId);
    if (!def) continue;
    const label = canonicalHonorMedalLabel(def);
    if (!save.state.trainer.badges.includes(label)) {
      save.state.trainer.badges.push(label);
      changed = true;
      newlyUnlocked.push({
        id: def.id,
        nameCn: def.nameCn,
        reason: `${progress.current}/${progress.target} ${progress.unit}`,
      });
    }
  }

  return { changed, newlyUnlocked };
}

/**
 * Generates a compact, route- and location-aware `<award_reference>` block for the Story LLM,
 * listing unowned canonical badge/medal names and strict award rules for the player's current context.
 */
export function buildAwardReferencePromptBlock(save: GameSave): string {
  const trainer = save.state.trainer;
  const env = save.state.environment;
  const resolved = resolveBadgeCase(trainer.badges || [], env?.region);
  const idProfile = resolveIdentityUiProfile(trainer.identity, trainer.origin);
  const regionShort = normalizeRegionShortName(env?.region) || '';
  const locText = `${env?.region || ''} ${env?.location || ''}`;

  const lines: string[] = [];

  // 1. Current region unowned gym badges (if trainer-like or visiting standard region)
  const regionGroup = BADGE_REGION_GROUPS.find(g => g.region === regionShort);
  if (regionGroup) {
    const unownedGyms = regionGroup.badges.filter(b => !resolved.ownedBadgeIds.has(b.id));
    if (unownedGyms.length > 0) {
      lines.push(
        `- 当前地区(${regionGroup.regionFull})未持有官方道馆徽章：${unownedGyms.map(b => `${b.nameCn}(${b.cityCn}·${b.giverCn})`).join('、')}。仅在正式道馆/试炼胜利后经 <state_patch> badgesAdd 颁发对应规范名。`,
      );
    } else {
      const regionConfs = ALL_HONOR_MEDALS.filter(
        m => m.category === 'champion' && m.regionTag === regionGroup.region && m.id.startsWith('conf_') && !resolved.ownedHonorIds.has(m.id),
      );
      const regionHqs = ALL_HONOR_MEDALS.filter(
        m => m.category === 'champion' && m.regionTag === regionGroup.region && (m.id.startsWith('e4_') || m.id.startsWith('champ_')) && !resolved.ownedHonorIds.has(m.id),
      );
      if (regionConfs.length > 0) {
        lines.push(
          `- 已集齐${regionGroup.regionFull} 8 徽章！【第一阶段 · 年度地区联盟大会】名次与优胜奖章（依实际淘汰赛/决赛最终名次颁发）：${regionConfs.map(m => m.nameCn).join('、')}。`,
        );
      }
      if (regionHqs.length > 0) {
        lines.push(
          `- 【第二阶段 · 联盟本部四天王与总冠军挑战】（仅在夺得本地区大会优胜金杯后解锁挑战资格！大会优胜≠联盟总冠军）：${regionHqs.map(m => m.nameCn).join(' → ')}。`,
        );
      }
    }
  }

  // 2. Identity-specific non-auto medals (Coordinator / Career / Wild / Org)
  if (idProfile.defaultBadgeCategory === 'contest') {
    const unownedContest = ALL_HONOR_MEDALS.filter(
      m => m.category === 'contest' && !AUTO_MEDAL_RULES[m.id] && !resolved.ownedHonorIds.has(m.id),
    ).slice(0, 6);
    if (unownedContest.length > 0) {
      lines.push(`- 协调家/演艺路线规范缎带：${unownedContest.map(m => m.nameCn).join('、')}（仅在华丽大赛/三冠卫星赛/好莱坞拍摄夺冠后颁发）。`);
    }
  } else if (idProfile.defaultBadgeCategory === 'career' && idProfile.defaultCareerSubGroup) {
    const careerList = ALL_HONOR_MEDALS.filter(
      m => m.category === 'career' && m.careerSubGroup === idProfile.defaultCareerSubGroup && !resolved.ownedHonorIds.has(m.id),
    );
    if (careerList.length > 0) {
      lines.push(`- 当前路线(${idProfile.bannerLabel})下阶段可获规范信物/认证：${careerList.map(m => m.nameCn).join(' → ')}（须完成对应阶段试炼/考核后按序颁发）。`);
    }
  }

  // 3. Special movie / Frontier / spin-off location medals when nearby
  const specialChecks: { test: RegExp; medalId: string }[] = [
    { test: /水都|奥多马雷/, medalId: 'mem_alto_mare' },
    { test: /欧鲁德朗|世界初始之树/, medalId: 'mem_orudoran' },
    { test: /风来城|风节/, medalId: 'mem_fula_wind' },
    { test: /欧雷|暗影|密码团|阿盖特/, medalId: 'mem_orre_purify' },
    { test: /橘子群岛|南十字星|柑橘岛/, medalId: 'mem_orange_star' },
  ];
  for (const sc of specialChecks) {
    if (sc.test.test(locText) && !resolved.ownedHonorIds.has(sc.medalId)) {
      const def = ALL_HONOR_MEDALS.find(m => m.id === sc.medalId);
      if (def) {
        const info = getMedalUnlockInfo(def);
        lines.push(`- 当前特殊舞台限定纪念章：「${def.nameCn}」——获得条件：${info.conditionCn}`);
      }
    }
  }
  if (/开拓区|对战塔|对战工厂|对战宫殿|对战巨蛋|对战金字塔|对战水管|对战舞台|对战城堡|对战轮盘/.test(locText)) {
    const unownedTower = ALL_HONOR_MEDALS.filter(
      m => m.category === 'tower' && !resolved.ownedHonorIds.has(m.id),
    ).slice(0, 6);
    if (unownedTower.length > 0) {
      lines.push(`- 对战设施/开拓区规范象征：${unownedTower.map(m => m.nameCn).join('、')}（仅在击败对应开拓首脑/设施大师后颁发）。`);
    }
  }

  if (lines.length === 0) return '';
  return [
    '<award_reference>',
    '【规范徽章与奖章核发指引（严禁无故白送，达标时请在 <state_patch> badgesAdd 写入下述规范全称）】',
    ...lines,
    '</award_reference>',
  ].join('\n');
}
