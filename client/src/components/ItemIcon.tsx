import React, { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { api } from '../api';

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
  if (SPECIAL_ITEM_UI_PATH[n]) return '重要物品';
  if (itemId) {
    const id = itemId.toLowerCase();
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
    if (id.endsWith('stone') && id !== 'everstone' && id !== 'hardstone' || id === 'linkingcord') return '道具';
    if (
      id === 'leftovers' ||
      id === 'lifeorb' ||
      id === 'focussash' ||
      id.startsWith('choice') ||
      id === 'assaultvest' ||
      id === 'heavydutyboots' ||
      id === 'rockyhelmet' ||
      id === 'eviolite' ||
      id === 'weaknesspolicy' ||
      id === 'airballoon' ||
      id === 'flameorb' ||
      id === 'toxicorb' ||
      id === 'expertbelt' ||
      id === 'lightclay' ||
      id.endsWith('herb')
    ) {
      return '战斗道具';
    }
    if (id.includes('megaring') || id.includes('zring') || id.includes('dynamax') || id.includes('teraorb')) return '重要物品';
  }
  if (cachedMeta?.categories?.[n]) return cachedMeta.categories[n];
  if (n.endsWith('球') && n !== '气球' && n !== '电气球' && n !== '黑色铁球') return '精灵球';
  if (n.endsWith('果')) return '树果';
  if (/伤药|药|活力|牛奶|汽水|之水|神奇糖果/.test(n)) return '回复';
  if (/手环|手镯|腕带|太晶珠|钥石|手机|图鉴|徽章|钥匙/.test(n)) return '重要物品';
  return '道具';
}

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

  // 2. TM / TR Discs colored by Move Type (e.g. 技能机·铁尾 -> tm-steel.png; no HM items)
  const tmMatch = n.match(/(?:技能机|招式学习器|招式记录|TM|TR)\s*[·・:：\-_\s]+(.+)$/i);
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

  // 3. Resolve canonical slug from explicit itemId or Chinese name mapping
  const rawSlug =
    (itemId || '').trim() ||
    CORE_CN_TO_SLUG[n] ||
    meta?.cnToSlug?.[n] ||
    '';

  const cleanSlug = rawSlug.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!cleanSlug) return urls;

  const kebabSlug =
    CORE_KEBAB_OVERRIDES[cleanSlug] ||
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
