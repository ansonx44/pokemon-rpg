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
      const dexSet = new Set<number>(save.seenSpecies || []);
      for (const m of allMons) {
        if (m.speciesNum && m.speciesNum > 0) dexSet.add(m.speciesNum);
      }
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
    default:
      return null;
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
      const champMedal = ALL_HONOR_MEDALS.find(m => m.category === 'champion' && m.originCn.includes(regionGroup.region));
      if (champMedal && !resolved.ownedHonorIds.has(champMedal.id)) {
        lines.push(`- 已集齐${regionGroup.regionFull}全部道馆徽章！击败本地区四天王与冠军后可颁发：「${champMedal.nameCn}」。`);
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
