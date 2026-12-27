// Unified Identity, Organization & Pokemon-Self UI Adaptation Layer (Card 14.5 All-Route Support)

export type RouteKind =
  | 'trainer'
  | 'league_official'
  | 'coordinator'
  | 'researcher'
  | 'breeder'
  | 'competitor'
  | 'officer'
  | 'org_member'
  | 'wild_pokemon'
  | 'owned_pokemon';

export type BadgeGalleryCategoryId =
  | 'gym'
  | 'contest'
  | 'champion'
  | 'tower'
  | 'career'
  | 'memorial';

export interface OrgThemeMeta {
  name: string;
  emblem: string;
  sigil: string;
  accentColor: string;
  bgTint: string;
  slogan: string;
}

export const ORG_THEME_CATALOG: Record<string, OrgThemeMeta> = {
  火箭队: {
    name: '火箭队',
    emblem: '🚀',
    sigil: 'R',
    accentColor: '#ef4444',
    bgTint: 'rgba(239, 68, 68, 0.14)',
    slogan: '为了世界与利益的暗影军团',
  },
  彩虹火箭队: {
    name: '彩虹火箭队',
    emblem: '🌈',
    sigil: 'RR',
    accentColor: '#a855f7',
    bgTint: 'rgba(168, 85, 247, 0.16)',
    slogan: '跨次元霸权联合组织',
  },
  海洋队: {
    name: '海洋队',
    emblem: '🌊',
    sigil: 'A',
    accentColor: '#0284c7',
    bgTint: 'rgba(2, 132, 199, 0.15)',
    slogan: '让丰缘回归无垠蔚蓝之海',
  },
  熔岩队: {
    name: '熔岩队',
    emblem: '🌋',
    sigil: 'M',
    accentColor: '#ea580c',
    bgTint: 'rgba(234, 88, 12, 0.15)',
    slogan: '开拓大地、铸就陆地新纪元',
  },
  银河队: {
    name: '银河队',
    emblem: '🌌',
    sigil: 'G',
    accentColor: '#06b6d4',
    bgTint: 'rgba(6, 182, 212, 0.15)',
    slogan: '重塑时空法则的星海教团',
  },
  等离子队: {
    name: '等离子队',
    emblem: '🛡️',
    sigil: 'P',
    accentColor: '#3b82f6',
    bgTint: 'rgba(59, 130, 246, 0.15)',
    slogan: '解放与冰封交织的王权骑士',
  },
  闪焰队: {
    name: '闪焰队',
    emblem: '🔥',
    sigil: 'F',
    accentColor: '#f97316',
    bgTint: 'rgba(249, 115, 22, 0.15)',
    slogan: '追求极致之美的赤红结社',
  },
  骷髅队: {
    name: '骷髅队',
    emblem: '💀',
    sigil: 'S',
    accentColor: '#ec4899',
    bgTint: 'rgba(236, 72, 153, 0.14)',
    slogan: '阿罗拉街头不羁的浪荡帮派',
  },
  以太基金会: {
    name: '以太基金会',
    emblem: '🏛️',
    sigil: 'Æ',
    accentColor: '#eab308',
    bgTint: 'rgba(234, 179, 8, 0.14)',
    slogan: '究极空间研究与宝可梦保护财团',
  },
  天星队: {
    name: '天星队',
    emblem: '⭐',
    sigil: '★',
    accentColor: '#f59e0b',
    bgTint: 'rgba(245, 158, 11, 0.15)',
    slogan: '帕底亚五大帮派的羁绊同盟',
  },
  探索者队: {
    name: '探索者队',
    emblem: '🧭',
    sigil: 'EX',
    accentColor: '#6366f1',
    bgTint: 'rgba(99, 102, 241, 0.15)',
    slogan: '追寻古代秘宝与莱库亚的神秘组织',
  },
  抢夺队: {
    name: '抢夺队',
    emblem: '⚡',
    sigil: 'SN',
    accentColor: '#64748b',
    bgTint: 'rgba(100, 116, 139, 0.16)',
    slogan: '奥雷地区的精密夺取部队',
  },
  呐喊团: {
    name: '呐喊团',
    emblem: '📣',
    sigil: 'Y',
    accentColor: '#f43f5e',
    bgTint: 'rgba(244, 63, 94, 0.15)',
    slogan: '尖钉镇最狂热的应援狂潮',
  },
  宝可梦巡护员: {
    name: '宝可梦巡护员',
    emblem: '🌿',
    sigil: 'PR',
    accentColor: '#16a34a',
    bgTint: 'rgba(22, 163, 74, 0.15)',
    slogan: '以捕猎游标守护自然与宝可梦',
  },
};

export interface IdentityUiProfile {
  routeKind: RouteKind;
  isPokemonSelf: boolean;
  isWildPokemon: boolean;
  isOwnedPokemon: boolean;
  ownerName?: string;
  isOrgMember: boolean;
  orgMeta?: OrgThemeMeta;
  badgeEmblem: string;
  bannerLabel: string;
  bannerAccent: string;
  bannerBg: string;
  // Adaptive UI vocabulary so non-trainer / org / Pokemon-self routes feel completely native
  partyTabLabel: string;
  bagTabLabel: string;
  boxTitleLabel: string;
  boxShortLabel: string;
  phoneShortLabel: string;
  moneyLabel: string;
  hideMoneyInCompact?: boolean;
  commandLabel: string;
  approvalNoun: string;
  badgeCaseTitle: string;
  badgeCaseButtonLabel: string;
  defaultBadgeCategory: BadgeGalleryCategoryId;
  defaultCareerSubGroup?: 'academic' | 'care' | 'craft' | 'order' | 'org' | 'wild';
  rankHintFn: (approvalCount: number) => string;
}

export function detectOrgMeta(identity: string): OrgThemeMeta | undefined {
  const s = String(identity || '').trim();
  if (!s) return undefined;
  // Check longer names first (e.g. 彩虹火箭队 before 火箭队)
  const keys = Object.keys(ORG_THEME_CATALOG).sort((a, b) => b.length - a.length);
  for (const k of keys) {
    if (s.includes(k)) return ORG_THEME_CATALOG[k];
  }
  if (/组织|军团|帮派|团成员|队成员|干部|首领/.test(s) && !/联盟|道馆|搜查/.test(s)) {
    const cleanOrg = s.replace(/成员|下层|队长|干部|组织/g, '').trim() || '神秘组织';
    return {
      name: cleanOrg,
      emblem: '🏴',
      sigil: cleanOrg.slice(0, 1).toUpperCase(),
      accentColor: '#e11d48',
      bgTint: 'rgba(225, 29, 72, 0.14)',
      slogan: '隐秘阵营特别行动成员',
    };
  }
  return undefined;
}

export function resolveIdentityUiProfile(identityRaw?: string, _originRaw?: string): IdentityUiProfile {
  const id = String(identityRaw || '新人训练家').trim();

  // 1. Wild Pokemon self-play
  if (id.includes('野生宝可梦') || id === '宝可梦' || /^野生/.test(id)) {
    return {
      routeKind: 'wild_pokemon',
      isPokemonSelf: true,
      isWildPokemon: true,
      isOwnedPokemon: false,
      isOrgMember: false,
      badgeEmblem: '🐾',
      bannerLabel: '荒野宝可梦视角 · 自身占 1 号位',
      bannerAccent: '#10b981',
      bannerBg: 'rgba(16, 185, 129, 0.14)',
      partyTabLabel: '同伴族群',
      bagTabLabel: '藏物树果',
      boxTitleLabel: '🌲 族群巢穴（超出 6 只自动回归巢穴休养）',
      boxShortLabel: '巢穴',
      phoneShortLabel: '论坛/目击',
      moneyLabel: '交换物',
      hideMoneyInCompact: true,
      commandLabel: '族群威望',
      approvalNoun: '护符',
      badgeCaseTitle: '🌿 族群护符 & 荒野荣誉盒',
      badgeCaseButtonLabel: '护符盒',
      defaultBadgeCategory: 'career',
      defaultCareerSubGroup: 'wild',
      rankHintFn: n =>
        n >= 5 ? '👑 荒野霸主（HP×2 · 可统御族群）' : n >= 3 ? '⚡ 威名远扬（人类论坛已现目击帖）' : '🌱 立足荒野（通过族群试炼收集护符）',
    };
  }

  // 2. Owned Pokemon self-play ("某人的宝可梦" / "竹兰的宝可梦" / "某人的宝可梦（竹兰的宝可梦）")
  const parenOwnerMatch = id.match(/某人的宝可梦[（(]\s*(.+?)(?:的宝可梦)?\s*[）)]/);
  const ownedMatch = id.match(/^(.+?)的宝可梦$/);
  if (parenOwnerMatch || ownedMatch || id.includes('某人的宝可梦')) {
    const rawOwner = parenOwnerMatch?.[1] || (ownedMatch && ownedMatch[1] !== '某人' ? ownedMatch[1] : undefined);
    const ownerName = rawOwner ? rawOwner.trim() : undefined;
    return {
      routeKind: 'owned_pokemon',
      isPokemonSelf: true,
      isWildPokemon: false,
      isOwnedPokemon: true,
      ownerName,
      isOrgMember: false,
      badgeEmblem: '💞',
      bannerLabel: ownerName ? `宝可梦视角 · 所属主人：${ownerName}` : '宝可梦视角 · 随主人同行（自身占 1 号位）',
      bannerAccent: '#ec4899',
      bannerBg: 'rgba(236, 72, 153, 0.14)',
      partyTabLabel: '同行伙伴',
      bagTabLabel: '随身物资',
      boxTitleLabel: ownerName ? `📦 ${ownerName} 的寄放电脑盒子` : '📦 主人的寄放盒子',
      boxShortLabel: '寄放箱',
      phoneShortLabel: '小手机',
      moneyLabel: '旅费',
      commandLabel: '主人默契',
      approvalNoun: '认可',
      badgeCaseTitle: ownerName ? `💞 ${ownerName} 的荣誉勋章盒` : '💞 主人荣誉勋章盒',
      badgeCaseButtonLabel: '荣誉盒',
      defaultBadgeCategory: 'gym',
      rankHintFn: n => (n >= 8 ? '⭐ 联盟大会主力搭档' : `💞 与主人并肩累积 ${n} 项荣誉`),
    };
  }

  // 3. Organization / Faction member (Rocket, Galactic, Aqua, Magma, Team Star, Explorers, Ranger, etc.)
  const orgMeta = detectOrgMeta(id);
  if (orgMeta) {
    return {
      routeKind: 'org_member',
      isPokemonSelf: false,
      isWildPokemon: false,
      isOwnedPokemon: false,
      isOrgMember: true,
      orgMeta,
      badgeEmblem: orgMeta.emblem,
      bannerLabel: `${orgMeta.name} · ${orgMeta.slogan}`,
      bannerAccent: orgMeta.accentColor,
      bannerBg: orgMeta.bgTint,
      partyTabLabel: '战备队伍',
      bagTabLabel: '行动装备',
      boxTitleLabel: `${orgMeta.emblem} ${orgMeta.name} 战备仓库`,
      boxShortLabel: '战备仓',
      phoneShortLabel: '组织终端',
      moneyLabel: '行动经费',
      commandLabel: '指挥权限',
      approvalNoun: '徽记',
      badgeCaseTitle: `${orgMeta.emblem} ${orgMeta.name} 徽记 & 荣誉盒`,
      badgeCaseButtonLabel: '徽记盒',
      defaultBadgeCategory: 'career',
      defaultCareerSubGroup: 'org',
      rankHintFn: n =>
        n >= 5
          ? '👑 核心干部（直属首领 · 掌握组织核心机密）'
          : n >= 4
            ? '🎖️ 干部候补（配属据点与行动预算）'
            : n >= 2
              ? '⚔️ 行动队长（可独立带队）'
              : '🏴 组织成员（完成行动晋升取徽记）',
    };
  }

  // 4. Coordinator / Performer (华丽大赛 & 演艺缎带)
  if (/协调家|表演者|华丽大赛|演员/.test(id)) {
    return {
      routeKind: 'coordinator',
      isPokemonSelf: false,
      isWildPokemon: false,
      isOwnedPokemon: false,
      isOrgMember: false,
      badgeEmblem: '🎀',
      bannerLabel: id.includes('表演者') ? '宝可梦好莱坞 · 银幕演艺路线' : '华丽大赛 · 协调家缎带路线',
      bannerAccent: '#d946ef',
      bannerBg: 'rgba(217, 70, 239, 0.14)',
      partyTabLabel: '登台伙伴',
      bagTabLabel: '道具衣装',
      boxTitleLabel: '🎀 后台宝可梦盒子',
      boxShortLabel: '盒子',
      phoneShortLabel: '小手机',
      moneyLabel: '资金',
      commandLabel: '可命令',
      approvalNoun: '缎带',
      badgeCaseTitle: '🎀 华丽大赛缎带 & 全荣誉盒',
      badgeCaseButtonLabel: '缎带盒',
      defaultBadgeCategory: 'contest',
      rankHintFn: n => (n >= 5 ? '✨ 具备大型庆典参赛资格！' : `🎀 距大型庆典还差 ${Math.max(0, 5 - n)} 枚缎带`),
    };
  }

  // 5. Researcher / Observer (学术 · 学徽)
  if (/研究员|观察家|博士|学者/.test(id)) {
    return {
      routeKind: 'researcher',
      isPokemonSelf: false,
      isWildPokemon: false,
      isOwnedPokemon: false,
      isOrgMember: false,
      badgeEmblem: '🔬',
      bannerLabel: '生态考察 · 研究所学术路线',
      bannerAccent: '#0ea5e9',
      bannerBg: 'rgba(14, 165, 233, 0.14)',
      partyTabLabel: '考察队伍',
      bagTabLabel: '器材背包',
      boxTitleLabel: '🔬 研究所寄放系统',
      boxShortLabel: '研究所',
      phoneShortLabel: '小手机',
      moneyLabel: '科研经费',
      commandLabel: '可命令',
      approvalNoun: '学徽',
      badgeCaseTitle: '🔬 学术学徽 & 全荣誉盒',
      badgeCaseButtonLabel: '学徽盒',
      defaultBadgeCategory: 'career',
      defaultCareerSubGroup: 'academic',
      rankHintFn: n =>
        n >= 7
          ? '🌌 课题：究极之洞残留与神兽目击'
          : n >= 5
            ? '⚡ 课题：野生机制个体（Mega/极巨/太晶）'
            : n >= 4
              ? '✨ 课题：地区形态与闪光个体'
              : n >= 2
                ? '🌍 课题：全世代混居生态变化'
                : '🔍 课题：单族野外习性考察',
    };
  }

  // 6. Breeder / Nurse Joy (护育 · 育成章)
  if (/培育家|乔伊|医生|饲育/.test(id)) {
    return {
      routeKind: 'breeder',
      isPokemonSelf: false,
      isWildPokemon: false,
      isOwnedPokemon: false,
      isOrgMember: false,
      badgeEmblem: '🥚',
      bannerLabel: id.includes('乔伊') ? '宝可梦中心 · 乔伊轮转研修路线' : '宝可梦培育家 · 宝芬育成路线',
      bannerAccent: '#22c55e',
      bannerBg: 'rgba(34, 197, 94, 0.14)',
      partyTabLabel: '照料队伍',
      bagTabLabel: '树果物资',
      boxTitleLabel: '🥚 培育屋寄放箱',
      boxShortLabel: '培育箱',
      phoneShortLabel: '小手机',
      moneyLabel: '资金',
      commandLabel: '可命令',
      approvalNoun: '育成章',
      badgeCaseTitle: '🥚 护育育成章 & 全荣誉盒',
      badgeCaseButtonLabel: '育成盒',
      defaultBadgeCategory: 'career',
      defaultCareerSubGroup: 'care',
      rankHintFn: n => (n >= 5 ? '🏅 资深育成专家 / 兼任宝可梦监察官' : `🌱 累计获得 ${n} 枚育成章`),
    };
  }

  // 7. Officer Jenny / International Police (秩序 · 勋章)
  if (/君莎|搜查官|国际警察|警官/.test(id)) {
    return {
      routeKind: 'officer',
      isPokemonSelf: false,
      isWildPokemon: false,
      isOwnedPokemon: false,
      isOrgMember: false,
      badgeEmblem: '🚓',
      bannerLabel: id.includes('搜查官') ? '国际警察外勤 · 秘密搜查路线' : '辖区君莎警官 · 治安侦查路线',
      bannerAccent: '#2563eb',
      bannerBg: 'rgba(37, 99, 235, 0.14)',
      partyTabLabel: '警务搭档',
      bagTabLabel: '警务装备',
      boxTitleLabel: '🚓 警署宝可梦备勤箱',
      boxShortLabel: '备勤箱',
      phoneShortLabel: '警务终端',
      moneyLabel: '办案经费',
      commandLabel: '可命令',
      approvalNoun: '勋章',
      badgeCaseTitle: '🚓 秩序勋章 & 全荣誉盒',
      badgeCaseButtonLabel: '勋章盒',
      defaultBadgeCategory: 'career',
      defaultCareerSubGroup: 'order',
      rankHintFn: n =>
        n >= 5 ? '⭐ 联合专案组（直指跨区反派主谋）' : n >= 4 ? '🎖️ 专案组指挥' : n >= 2 ? '🛡️ 辖区主管（可带部下）' : '🚓 一线外勤巡警',
    };
  }

  // 8. Racer / Treasure Hunter (技艺 · 奖章)
  if (/赛事选手|寻宝家|竞速|猎人/.test(id)) {
    return {
      routeKind: 'competitor',
      isPokemonSelf: false,
      isWildPokemon: false,
      isOwnedPokemon: false,
      isOrgMember: false,
      badgeEmblem: '🏆',
      bannerLabel: id.includes('寻宝家') ? '黑市秘境 · 跨区寻宝委托路线' : '巡回竞速 · 全地形赛事路线',
      bannerAccent: '#f59e0b',
      bannerBg: 'rgba(245, 158, 11, 0.14)',
      partyTabLabel: '主力队伍',
      bagTabLabel: '装备背包',
      boxTitleLabel: '📦 电脑盒子',
      boxShortLabel: '盒子',
      phoneShortLabel: '小手机',
      moneyLabel: '资金',
      commandLabel: '可命令',
      approvalNoun: '奖章',
      badgeCaseTitle: '🏆 技艺奖章 & 全荣誉盒',
      badgeCaseButtonLabel: '奖章盒',
      defaultBadgeCategory: 'career',
      defaultCareerSubGroup: 'craft',
      rankHintFn: n => (n >= 6 ? '🌟 传说遗迹与跨区顶级赛事档位' : n >= 4 ? '🔥 跨地区高阶委托档位' : `🏆 累计斩获 ${n} 枚奖章`),
    };
  }

  // 9. League Officials (Gym Leader / E4 / Champion)
  if (/冠军|天王|馆主/.test(id)) {
    const isChamp = id.includes('冠军');
    return {
      routeKind: 'league_official',
      isPokemonSelf: false,
      isWildPokemon: false,
      isOwnedPokemon: false,
      isOrgMember: false,
      badgeEmblem: isChamp ? '👑' : '🏛️',
      bannerLabel: isChamp ? '地区冠军 · 联盟最高战力' : id.includes('天王') ? '联盟四天王 · 本部核心席位' : '官方道馆馆主 · 守擂与城镇事务',
      bannerAccent: '#eab308',
      bannerBg: 'rgba(234, 179, 8, 0.14)',
      partyTabLabel: '队伍',
      bagTabLabel: '背包',
      boxTitleLabel: '📦 宝可梦盒子',
      boxShortLabel: '盒子',
      phoneShortLabel: '小手机',
      moneyLabel: '资金',
      commandLabel: '可命令',
      approvalNoun: '徽章',
      badgeCaseTitle: isChamp ? '👑 冠军荣耀 & 全地区徽章盒' : '🏅 全地区徽章 & 荣誉盒',
      badgeCaseButtonLabel: '勋章盒',
      defaultBadgeCategory: isChamp ? 'champion' : 'gym',
      rankHintFn: () => (isChamp ? '👑 地区最强代表' : '🏛️ 联盟正式执委'),
    };
  }

  // 10. Classic Trainer
  return {
    routeKind: 'trainer',
    isPokemonSelf: false,
    isWildPokemon: false,
    isOwnedPokemon: false,
    isOrgMember: false,
    badgeEmblem: '🧢',
    bannerLabel: '联盟挑战者 · 道馆巡礼路线',
    bannerAccent: 'var(--accent)',
    bannerBg: 'var(--bg-subtle)',
    partyTabLabel: '队伍',
    bagTabLabel: '背包',
    boxTitleLabel: '📦 宝可梦盒子',
    boxShortLabel: '盒子',
    phoneShortLabel: '小手机',
    moneyLabel: '资金',
    commandLabel: '可命令',
    approvalNoun: '徽章',
    badgeCaseTitle: '🏅 全地区徽章 & 荣誉勋章盒',
    badgeCaseButtonLabel: '徽章盒',
    defaultBadgeCategory: 'gym',
    rankHintFn: n => (n >= 8 ? '🏆 已满足联盟大会参赛门槛！' : `🏅 距 8 枚大会门槛还差 ${Math.max(0, 8 - n)} 枚`),
  };
}
