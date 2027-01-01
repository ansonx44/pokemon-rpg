import React, { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { api } from '../api';
import {
  ALL_POKEDEX_ITEMS_META,
  CN_TO_POKEDEX_ITEM_ID,
  PHONE_MODULE_BY_ITEM_CN,
} from '../../../shared/items-extra-meta';

const CDN_BASE = 'https://cdn.jsdelivr.net/gh/xianjiu0926/Pokemon@main/';
const RAW_BASE = 'https://raw.githubusercontent.com/xianjiu0926/Pokemon/main/';

/** Special Key / Mechanic Device icons directly from Card HUD repo */
const SPECIAL_ITEM_UI_PATH: Record<string, string> = {
  'Mega手镯': 'UI/ui/Mega手镯.png',
  'mega手镯': 'UI/ui/Mega手镯.png',
  '超级手环': 'UI/ui/Mega手镯.png',
  'Z强力手环': 'UI/ui/Z强力手环.png',
  'Z手环': 'UI/ui/Z手环.png',
  '阿尔宙斯手机': 'UI/ui/阿尔宙斯手机.png',
  '洛托姆手机': 'phone-cases/手机.webp',
  '手机': 'phone-cases/手机.webp',
  '太晶珠': 'UI/ui/太晶珠.png',
  '钥石': 'UI/ui/钥石.png',
  '极巨腕带': 'UI/ui/极巨腕带.png',
  '宝可梦图鉴': 'UI/ui/图鉴.png',
  '图鉴': 'UI/ui/图鉴.png',
};

/** Immediate synchronous fallback CN -> Serebii/PokeAPI slug map for core bag & battle items */
const CORE_CN_TO_SLUG: Record<string, string> = {
  '精灵球': 'pokeball',
  '超级球': 'greatball',
  '高级球': 'ultraball',
  '大师球': 'masterball',
  '先机球': 'quickball',
  '计时球': 'timerball',
  '黑暗球': 'duskball',
  '豪华球': 'luxuryball',
  '治愈球': 'healball',
  '捕网球': 'netball',
  '潜水球': 'diveball',
  '巢穴球': 'nestball',
  '重复球': 'repeatball',
  '纪念球': 'premierball',
  '贵重球': 'cherishball',
  '狩猎球': 'safariball',
  '竞赛球': 'sportball',
  '友友球': 'friendball',
  '等级球': 'levelball',
  '诱饵球': 'lureball',
  '月亮球': 'moonball',
  '沉重球': 'heavyball',
  '甜蜜球': 'loveball',
  '速度球': 'fastball',
  '公园球': 'parkball',
  '奇异球': 'strangeball',
  '究极球': 'beastball',
  '梦境球': 'dreamball',
  '伤药': 'potion',
  '好伤药': 'superpotion',
  '厉害伤药': 'hyperpotion',
  '全满药': 'maxpotion',
  '全复药': 'fullrestore',
  '活力碎片': 'revive',
  '活力块': 'maxrevive',
  '万灵药': 'fullheal',
  '解毒药': 'antidote',
  '灼伤药': 'burnheal',
  '解冻药': 'iceheal',
  '解眠药': 'awakening',
  '解麻药': 'paralyzeheal',
  '美味之水': 'freshwater',
  '劲爽汽水': 'sodapop',
  '果汁牛奶': 'lemonade',
  '哞哞鲜奶': 'moomoomilk',
  '圣灰': 'sacredash',
  '神奇糖果': 'rarecandy',
  '离洞绳': 'escaperope',
  '除虫喷雾': 'repel',
  '白银喷雾': 'superrepel',
  '黄金喷雾': 'maxrepel',
  '橙橙果': 'oranberry',
  '文柚果': 'sitrusberry',
  '木子果': 'lumberry',
  '苹野果': 'leppaberry',
  '吃剩的东西': 'leftovers',
  '生命宝珠': 'lifeorb',
  '气势披带': 'focussash',
  '讲究头带': 'choiceband',
  '讲究眼镜': 'choicespecs',
  '讲究围巾': 'choicescarf',
  '突击背心': 'assaultvest',
  '厚底靴': 'heavydutyboots',
  '凸凸头盔': 'rockyhelmet',
  '进化奇石': 'eviolite',
  '安抚之铃': 'soothebell',
  '学习装置': 'expshare',
  '模仿香草': 'mirrorherb',
  '火之石': 'firestone',
  '水之石': 'waterstone',
  '雷之石': 'thunderstone',
  '叶之石': 'leafstone',
  '月之石': 'moonstone',
  '日之石': 'sunstone',
  '冰之石': 'icestone',
  '光之石': 'shinystone',
  '暗之石': 'duskstone',
  '觉醒之石': 'dawnstone',
  '王者之证': 'kingsrock',
  '金属膜': 'metalcoat',
  '连接绳': 'linkingcord',
  '联系绳': 'linkingcord',
  '不变之石': 'everstone',
  '红线': 'destinyknot',
  '幸运蛋': 'luckyegg',
  '强力香草': 'powerherb',
  '白色香草': 'whiteherb',
  '心灵香草': 'mentalherb',
  '弱点保险': 'weaknesspolicy',
  '气球': 'airballoon',
  '火焰宝珠': 'flameorb',
  '剧毒宝珠': 'toxicorb',
  '光之黏土': 'lightclay',
  '达人带': 'expertbelt',
  '护具': 'protector',
  '电力增幅器': 'electirizer',
  '熔岩增幅器': 'magmarizer',
  '灵界之布': 'reapercloth',
  '美丽鳞片': 'prismscale',
  '锐利之爪': 'razorclaw',
  '锐利之牙': 'razorfang',
  '洗翠精灵球': 'hisuipokeball',
  '洗翠超级球': 'hisuigreatball',
  '洗翠高级球': 'hisuiultraball',
  '洗翠沉重球': 'hisuiheavyball',
  '巨重球': 'leadenball',
  '超重球': 'gigatonball',
  '飞羽球': 'featherball',
  '飞梭球': 'wingball',
  '飞翼球': 'jetball',
  '起源球': 'originball',
  '黑奇石': 'blackaugurite',
  '泥炭块': 'peatblock',
};

function encodeSvgDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}`;
}

function buildHisuiBallSvg(opts: {
  topA: string;
  topB: string;
  botA: string;
  botB: string;
  band: string;
  clasp: string;
  accentSvg?: string;
}): string {
  const { topA, topB, botA, botB, band, clasp, accentSvg = '' } = opts;
  return encodeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
      <defs>
        <linearGradient id="t" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${topA}"/>
          <stop offset="100%" stop-color="${topB}"/>
        </linearGradient>
        <linearGradient id="b" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${botA}"/>
          <stop offset="100%" stop-color="${botB}"/>
        </linearGradient>
      </defs>
      <ellipse cx="16" cy="4.2" rx="3.4" ry="1.5" fill="${clasp}" stroke="#1e1b18" stroke-width="1"/>
      <path d="M4 16 A12 12 0 0 1 28 16 Z" fill="url(#t)" stroke="#1e1b18" stroke-width="1.6"/>
      <path d="M4 16 A12 12 0 0 0 28 16 Z" fill="url(#b)" stroke="#1e1b18" stroke-width="1.6"/>
      ${accentSvg}
      <path d="M8.5 9.5 A8.5 8.5 0 0 1 14.5 6.8" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.5" stroke-linecap="round"/>
      <rect x="3.6" y="14.5" width="24.8" height="3" rx="1.2" fill="${band}" stroke="#1e1b18" stroke-width="1"/>
      <rect x="13.2" y="12.2" width="5.6" height="7.6" rx="1.6" fill="${clasp}" stroke="#1e1b18" stroke-width="1.1"/>
      <circle cx="16" cy="16" r="1.5" fill="#fff7ed" stroke="#1e1b18" stroke-width="0.8"/>
    </svg>
  `);
}

const CUSTOM_LOCAL_ITEM_ICONS: Record<string, string> = {
  hisuipokeball: buildHisuiBallSvg({
    topA: '#ef5944',
    topB: '#a82919',
    botA: '#c98a4e',
    botB: '#855023',
    band: '#3f2e21',
    clasp: '#d4a359',
  }),
  hisuigreatball: buildHisuiBallSvg({
    topA: '#3b82f6',
    topB: '#1d4ed8',
    botA: '#c98a4e',
    botB: '#855023',
    band: '#334155',
    clasp: '#e2b76d',
    accentSvg: '<path d="M7 13 L11.5 7.5 M25 13 L20.5 7.5" stroke="#ef4444" stroke-width="2.3" stroke-linecap="round"/>',
  }),
  hisuiultraball: buildHisuiBallSvg({
    topA: '#475569',
    topB: '#0f172a',
    botA: '#c98a4e',
    botB: '#7c481e',
    band: '#1e293b',
    clasp: '#f59e0b',
    accentSvg: '<path d="M8 14.5 C8 8.5, 12 7, 12 14.5 M24 14.5 C24 8.5, 20 7, 20 14.5" fill="none" stroke="#fbbf24" stroke-width="2.1" stroke-linecap="round"/>',
  }),
  hisuiheavyball: buildHisuiBallSvg({
    topA: '#64748b',
    topB: '#334155',
    botA: '#475569',
    botB: '#1e293b',
    band: '#0f172a',
    clasp: '#94a3b8',
    accentSvg: '<circle cx="9.5" cy="11.5" r="1.4" fill="#cbd5e1"/><circle cx="22.5" cy="11.5" r="1.4" fill="#cbd5e1"/>',
  }),
  leadenball: buildHisuiBallSvg({
    topA: '#475569',
    topB: '#1e293b',
    botA: '#334155',
    botB: '#0f172a',
    band: '#090d16',
    clasp: '#cbd5e1',
    accentSvg: '<circle cx="8.8" cy="11.5" r="1.5" fill="#e2e8f0"/><circle cx="23.2" cy="11.5" r="1.5" fill="#e2e8f0"/><circle cx="10" cy="21" r="1.2" fill="#94a3b8"/><circle cx="22" cy="21" r="1.2" fill="#94a3b8"/>',
  }),
  gigatonball: buildHisuiBallSvg({
    topA: '#1e293b',
    topB: '#090d16',
    botA: '#334155',
    botB: '#0f172a',
    band: '#78350f',
    clasp: '#f59e0b',
    accentSvg: '<path d="M7.5 13 L11 8.5 M24.5 13 L21 8.5" stroke="#f59e0b" stroke-width="2.2" stroke-linecap="round"/><circle cx="10" cy="21.2" r="1.4" fill="#fbbf24"/><circle cx="22" cy="21.2" r="1.4" fill="#fbbf24"/>',
  }),
  featherball: buildHisuiBallSvg({
    topA: '#bae6fd',
    topB: '#0284c7',
    botA: '#f8fafc',
    botB: '#cbd5e1',
    band: '#0369a1',
    clasp: '#e0f2fe',
    accentSvg: '<path d="M10 12.5 Q16 7.5 22 12.5" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>',
  }),
  wingball: buildHisuiBallSvg({
    topA: '#38bdf8',
    topB: '#0369a1',
    botA: '#f8fafc',
    botB: '#cbd5e1',
    band: '#1e3a8a',
    clasp: '#fbbf24',
    accentSvg: '<path d="M7.5 13 Q12 8 15 11 M24.5 13 Q20 8 17 11" fill="none" stroke="#fef08a" stroke-width="2" stroke-linecap="round"/>',
  }),
  jetball: buildHisuiBallSvg({
    topA: '#0ea5e9',
    topB: '#1e3a8a',
    botA: '#ffffff',
    botB: '#dbeafe',
    band: '#0f172a',
    clasp: '#f59e0b',
    accentSvg: '<path d="M7 13.2 L12.5 7.8 L14 11 M25 13.2 L19.5 7.8 L18 11" fill="none" stroke="#fbbf24" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
  }),
  originball: buildHisuiBallSvg({
    topA: '#f43f5e',
    topB: '#881337',
    botA: '#be123c',
    botB: '#4c0519',
    band: '#d97706',
    clasp: '#fde047',
    accentSvg: '<circle cx="16" cy="16" r="8.2" fill="none" stroke="#fde047" stroke-width="1.3" stroke-dasharray="3 2"/>',
  }),
  blackaugurite: encodeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
      <polygon points="16,3 26,10 24,24 14,29 6,21 8,9" fill="#1e1b2e" stroke="#0f172a" stroke-width="1.6"/>
      <polygon points="16,3 22,11 16,18 10,10" fill="#4c1d95" opacity="0.72"/>
      <polygon points="16,18 24,24 14,29 9,20" fill="#312e81" opacity="0.65"/>
      <polyline points="16,4 16,18 24,24" fill="none" stroke="#c4b5fd" stroke-width="1.3" stroke-linecap="round"/>
      <line x1="11" y1="10" x2="15" y2="7" stroke="#e9d5ff" stroke-width="1.4" stroke-linecap="round"/>
    </svg>
  `),
  peatblock: encodeSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
      <polygon points="5,13 16,7 27,13 27,22 16,28 5,22" fill="#452719" stroke="#1c110a" stroke-width="1.6" stroke-linejoin="round"/>
      <polygon points="5,13 16,7 27,13 16,19" fill="#6b3e26"/>
      <polygon points="16,19 27,13 27,22 16,28" fill="#361d12"/>
      <circle cx="15" cy="12.5" r="2.1" fill="#fde68a" opacity="0.85"/>
      <circle cx="20" cy="14.5" r="1" fill="#fcd34d" opacity="0.75"/>
      <path d="M8 18 L14 21 M19 23 L24 20" stroke="#8c5335" stroke-width="1.3" stroke-linecap="round"/>
    </svg>
  `),
};

const CORE_KEBAB_OVERRIDES: Record<string, string> = {
  pokeball: 'poke-ball',
  greatball: 'great-ball',
  ultraball: 'ultra-ball',
  masterball: 'master-ball',
  quickball: 'quick-ball',
  timerball: 'timer-ball',
  duskball: 'dusk-ball',
  luxuryball: 'luxury-ball',
  healball: 'heal-ball',
  netball: 'net-ball',
  diveball: 'dive-ball',
  nestball: 'nest-ball',
  repeatball: 'repeat-ball',
  premierball: 'premier-ball',
  cherishball: 'cherish-ball',
  safariball: 'safari-ball',
  beastball: 'beast-ball',
  dreamball: 'dream-ball',
  superpotion: 'super-potion',
  hyperpotion: 'hyper-potion',
  maxpotion: 'max-potion',
  fullrestore: 'full-restore',
  fullheal: 'full-heal',
  maxrevive: 'max-revive',
  oranberry: 'oran-berry',
  sitrusberry: 'sitrus-berry',
  lumberry: 'lum-berry',
  leppaberry: 'leppa-berry',
  lifeorb: 'life-orb',
  focussash: 'focus-sash',
  choiceband: 'choice-band',
  choicespecs: 'choice-specs',
  choicescarf: 'choice-scarf',
  assaultvest: 'assault-vest',
  heavydutyboots: 'heavy-duty-boots',
  rockyhelmet: 'rocky-helmet',
  rarecandy: 'rare-candy',
  linkingcord: 'linking-cord',
  luckyegg: 'lucky-egg',
  soothebell: 'soothe-bell',
  destinyknot: 'destiny-knot',
  powerherb: 'power-herb',
  whiteherb: 'white-herb',
  mentalherb: 'mental-herb',
  weaknesspolicy: 'weakness-policy',
  airballoon: 'air-balloon',
  flameorb: 'flame-orb',
  toxicorb: 'toxic-orb',
  lightclay: 'light-clay',
  expertbelt: 'expert-belt',
  kingsrock: 'kings-rock',
  metalcoat: 'metal-coat',
  reapercloth: 'reaper-cloth',
  prismscale: 'prism-scale',
  razorclaw: 'razor-claw',
  razorfang: 'razor-fang',
  firestone: 'fire-stone',
  waterstone: 'water-stone',
  thunderstone: 'thunder-stone',
  leafstone: 'leaf-stone',
  moonstone: 'moon-stone',
  sunstone: 'sun-stone',
  icestone: 'ice-stone',
  shinystone: 'shiny-stone',
  duskstone: 'dusk-stone',
  dawnstone: 'dawn-stone',
  ovalstone: 'oval-stone',
  megaring: 'mega-ring',
  zring: 'z-ring',
  dynamaxband: 'dynamax-band',
  teraorb: 'tera-orb',
};

interface ItemMetaData {
  categories: Record<string, string>;
  cnToSlug: Record<string, string>;
  moveTypeByCn: Record<string, string>;
}

let cachedMeta: ItemMetaData | null = null;
let metaPromise: Promise<ItemMetaData> | null = null;

export function ensureItemMeta(): Promise<ItemMetaData> {
  if (cachedMeta) return Promise.resolve(cachedMeta);
  if (!metaPromise) {
    metaPromise = api
      .getItemMeta()
      .then(res => {
        cachedMeta = res;
        return res;
      })
      .catch(() => ({ categories: {}, cnToSlug: {}, moveTypeByCn: {} }));
  }
  return metaPromise;
}

export function getItemCategoryCn(nameCn: string, itemId?: string): string {
  const n = (nameCn || '').trim();
  if (/技能机|招式学习器|招式记录|^TM|^TR/i.test(n)) return '招式学习器';
  if (SPECIAL_ITEM_UI_PATH[n] || PHONE_MODULE_BY_ITEM_CN[n]) return '重要物品';
  const resolvedId =
    (itemId && /^[a-z0-9_-]+$/i.test(itemId.trim()) ? itemId.trim().toLowerCase().replace(/[^a-z0-9]/g, '') : '') ||
    CN_TO_POKEDEX_ITEM_ID[n] ||
    CORE_CN_TO_SLUG[n] ||
    '';
  const dexMeta = resolvedId ? ALL_POKEDEX_ITEMS_META[resolvedId] : undefined;
  if (dexMeta) {
    if (dexMeta.cat === '精灵球') return '精灵球';
    if (dexMeta.cat === '树果') return '树果';
    if (dexMeta.cat === '重要物品') return '重要物品';
    if (dexMeta.cat === '战斗道具') return '战斗道具';
    if (dexMeta.cat === '育成与特训') return '育成与特训';
    if (dexMeta.cat === '进化与石板') return '进化与石板';
  }
  if (resolvedId) {
    const id = resolvedId;
    if (id.endsWith('ball') && id !== 'lightball' && id !== 'ironball' && id !== 'airballoon') return '精灵球';
    if (
      id.includes('potion') ||
      id.includes('restore') ||
      id.includes('revive') ||
      id.includes('heal') ||
      id === 'antidote' ||
      id === 'awakening' ||
      id === 'freshwater' ||
      id === 'sodapop' ||
      id === 'lemonade' ||
      id === 'moomoomilk' ||
      id === 'rarecandy'
    ) {
      return '回复';
    }
    if (id.endsWith('berry')) return '树果';
    if (
      (id.endsWith('stone') && id !== 'everstone' && id !== 'hardstone') ||
      id === 'linkingcord' ||
      id === 'blackaugurite' ||
      id === 'peatblock' ||
      id.endsWith('plate')
    ) {
      return '进化与石板';
    }
    if (
      id === 'bottlecap' ||
      id === 'goldbottlecap' ||
      id === 'abilitycapsule' ||
      id === 'abilitypatch' ||
      id.endsWith('mint') ||
      id === 'expshare' ||
      id === 'hpup' ||
      id === 'protein' ||
      id === 'iron' ||
      id === 'calcium' ||
      id === 'zinc' ||
      id === 'carbos'
    ) {
      return '育成与特训';
    }
    if (id.includes('megaring') || id.includes('zring') || id.includes('dynamax') || id.includes('teraorb')) {
      return '重要物品';
    }
  }
  if (cachedMeta?.categories?.[n]) return cachedMeta.categories[n];
  if (n.endsWith('球') && n !== '气球' && n !== '电气球' && n !== '黑色铁球' && n !== '胆怯球') return '精灵球';
  if (n.endsWith('果')) return '树果';
  if (/伤药|药|活力|牛奶|汽水|之水|神奇糖果/.test(n) && !/膏药/.test(n)) return '回复';
  if (/增强剂|之羽|王冠|皇冠|薄荷|胶囊|膏药|学习装置|狗圈|护腕|腰带|镜|束带|脚踝|锻炼器/.test(n)) return '育成与特训';
  if (/之石|石板|化石|连接绳|黑奇石|泥炭块|茶壶|之铠/.test(n)) return '进化与石板';
  if (/手环|手镯|腕带|太晶珠|钥石|手机|图鉴|徽章|钥匙|探险|模块|应用|广播卡|回访卡/.test(n)) return '重要物品';
  return '道具';
}

function buildPhoneModuleSvgDataUri(accent = '#3b82f6', badge = 'APP'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="4" y="3" width="24" height="26" rx="5" fill="#1e293b" stroke="${accent}" stroke-width="2"/><rect x="7" y="6" width="18" height="13" rx="2" fill="${accent}" fill-opacity="0.24"/><text x="16" y="15.5" text-anchor="middle" font-family="monospace" font-weight="bold" font-size="7.5" fill="#f8fafc">${badge}</text><circle cx="11" cy="24" r="1.6" fill="${accent}"/><rect x="15" y="22.8" width="9" height="2.4" rx="1.2" fill="#94a3b8"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const PHONE_MODULE_ICONS: Record<string, string> = {
  pokegearradio: buildPhoneModuleSvgDataUri('#f59e0b', 'FM'),
  pokegearphone: buildPhoneModuleSvgDataUri('#10b981', 'TEL'),
  pokenavdexnav: buildPhoneModuleSvgDataUri('#ef4444', 'NAV'),
  pokenavcondition: buildPhoneModuleSvgDataUri('#ec4899', 'RIB'),
  poketchfriendship: buildPhoneModuleSvgDataUri('#f43f5e', 'LUV'),
  poketchdowsing: buildPhoneModuleSvgDataUri('#14b8a6', 'RAD'),
  poketchdaycare: buildPhoneModuleSvgDataUri('#eab308', 'EGG'),
  poketchtypechart: buildPhoneModuleSvgDataUri('#6366f1', 'TYP'),
  unovaxtransceiver: buildPhoneModuleSvgDataUri('#06b6d4', 'CAM'),
  kalosholocaster: buildPhoneModuleSvgDataUri('#8b5cf6', '3D'),
  raidenergybeacon: buildPhoneModuleSvgDataUri('#d946ef', 'MAX'),
};

function buildItemCandidateUrls(itemId?: string, nameCn?: string, meta?: ItemMetaData | null): string[] {
  const n = (nameCn || '').trim();
  const urls: string[] = [];

  // 1. Key / Mechanic Devices exact UI sprites
  const specialPath =
    SPECIAL_ITEM_UI_PATH[n] ||
    (itemId === 'megaring'
      ? 'UI/ui/Mega手镯.png'
      : itemId === 'zring' || itemId === 'zpowerring'
        ? 'UI/ui/Z强力手环.png'
        : itemId === 'dynamaxband'
          ? 'UI/ui/极巨腕带.png'
          : itemId === 'teraorb'
            ? 'UI/ui/太晶珠.png'
            : itemId === 'phone'
              ? 'phone-cases/手机.webp'
              : itemId === 'pokedex_device'
                ? 'UI/ui/图鉴.png'
                : undefined);
  if (specialPath) {
    const enc = encodeURI(specialPath);
    urls.push(`${CDN_BASE}${enc}`, `${RAW_BASE}${enc}`);
    return urls;
  }

  // 2. TM / TR Discs colored by Move Type (e.g. 技能机·铁尾 / 永久技能机·冲浪 -> tm-water.png)
  const tmMatch = n.match(/(?:永久技能机|技能机|招式学习器|招式记录碟?|TM|TR)\s*[·・:：\-_\s]+(.+)$/i);
  if (tmMatch || /^tm\d+/i.test(itemId || '')) {
    const moveName = tmMatch ? tmMatch[1].trim() : '';
    const moveType = (moveName && meta?.moveTypeByCn?.[moveName]) || 'normal';
    urls.push(
      `${CDN_BASE}item-sprites/tm-${moveType}.png`,
      `${RAW_BASE}item-sprites/tm-${moveType}.png`,
      `${CDN_BASE}item-sprites/tm-normal.png`,
    );
    return urls;
  }

  // 3. Resolve canonical ASCII slug (FIX: never let non-ASCII Chinese itemId bypass CN lookup!)
  const explicitAsciiId =
    itemId && /^[a-z0-9_-]+$/i.test(itemId.trim()) ? itemId.trim() : '';
  const cnLookupTarget = n || (itemId || '').trim();
  const rawSlug =
    explicitAsciiId ||
    CN_TO_POKEDEX_ITEM_ID[cnLookupTarget] ||
    CORE_CN_TO_SLUG[cnLookupTarget] ||
    meta?.cnToSlug?.[cnLookupTarget] ||
    '';

  const cleanSlug = rawSlug.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!cleanSlug) return urls;

  if (PHONE_MODULE_ICONS[cleanSlug]) {
    urls.push(PHONE_MODULE_ICONS[cleanSlug]);
    return urls;
  }

  if (CUSTOM_LOCAL_ITEM_ICONS[cleanSlug]) {
    urls.push(CUSTOM_LOCAL_ITEM_ICONS[cleanSlug]);
    return urls;
  }

  const dexMeta = ALL_POKEDEX_ITEMS_META[cleanSlug];
  const kebabSlug =
    CORE_KEBAB_OVERRIDES[cleanSlug] ||
    dexMeta?.kebab ||
    rawSlug
      .toLowerCase()
      .replace(/é/g, 'e')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

  urls.push(`${CDN_BASE}item-sprites/${cleanSlug}.png`);
  if (kebabSlug) {
    urls.push(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${kebabSlug}.png`);
  }
  urls.push(`${RAW_BASE}item-sprites/${cleanSlug}.png`);
  return urls;
}

interface ItemIconProps {
  itemId?: string;
  nameCn?: string;
  size?: number;
  className?: string;
}

export const ItemIcon: React.FC<ItemIconProps> = ({ itemId, nameCn, size = 24, className }) => {
  const [meta, setMeta] = useState<ItemMetaData | null>(cachedMeta);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (!cachedMeta) {
      let alive = true;
      ensureItemMeta().then(m => {
        if (alive) setMeta(m);
      });
      return () => {
        alive = false;
      };
    }
  }, []);

  const candidates = buildItemCandidateUrls(itemId, nameCn, meta);

  useEffect(() => {
    setIdx(0);
  }, [itemId, nameCn, meta]);

  const src = candidates[idx];

  if (!src) {
    return (
      <span
        className={className}
        style={{
          width: size,
          height: size,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 6,
          background: 'rgba(148, 163, 184, 0.16)',
          color: 'var(--text-muted)',
          flexShrink: 0,
        }}
      >
        <Package size={Math.max(12, Math.round(size * 0.62))} />
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={nameCn || itemId || 'item'}
      width={size}
      height={size}
      className={className}
      loading="lazy"
      decoding="async"
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        flexShrink: 0,
        imageRendering: 'pixelated',
      }}
      onError={() => setIdx(i => i + 1)}
    />
  );
};
