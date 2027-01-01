import type {
  DevonShopItem,
  PokeMartBranchInfo,
  PokeMartInventorySnapshot,
  PokeMartStockTag,
  PokeMartTownBiome,
  ResolvedPokeMartItem,
} from './types';

export interface RegionCodeEntry {
  code: string;
  name: string;
  aliases: string[];
}

export interface TownCodeEntry {
  code: string;
  number: number;
  regionCode: string;
  regionName: string;
  name: string;
  aliases?: string[];
  biome: PokeMartTownBiome;
  isMetropolis?: boolean;
}

export const BIOME_LABELS: Record<PokeMartTownBiome, string> = {
  urban: '都市商圈',
  port: '海港水岸',
  cave: '山岭矿镇',
  forest: '森野花境',
  snow: '冰雪寒境',
  volcano: '火山温泉',
  desert: '沙海岩原',
  ancient: '遗迹古镇',
  standard: '旅途驿站',
};

export const REGION_CODE_TABLE: RegionCodeEntry[] = [
  { code: 'R01', name: '关都', aliases: ['关都地区', '关东', '七之岛', '橘子群岛'] },
  { code: 'R02', name: '城都', aliases: ['城都地区'] },
  { code: 'R03', name: '丰缘', aliases: ['丰缘地区', '芳缘'] },
  { code: 'R04', name: '神奥', aliases: ['神奥地区'] },
  { code: 'R05', name: '合众', aliases: ['合众地区'] },
  { code: 'R06', name: '卡洛斯', aliases: ['卡洛斯地区'] },
  { code: 'R07', name: '阿罗拉', aliases: ['阿罗拉地区', '美乐美乐岛', '阿卡拉岛', '乌拉乌拉岛', '波尼岛', '以太乐园'] },
  { code: 'R08', name: '伽勒尔', aliases: ['伽勒尔地区', '铠岛', '铠之孤岛', '王冠雪原', '冠之雪原'] },
  { code: 'R09', name: '帕底亚', aliases: ['帕底亚地区', '北上乡', '北上', '蓝莓学院', '蓝莓学园'] },
  { code: 'R10', name: '洗翠', aliases: ['洗翠地区', '古代神奥'] },
];

type RawTownSeed = [
  name: string,
  biome: PokeMartTownBiome,
  isMetropolis?: boolean,
  aliases?: string[],
];

const REGION_TOWNS_SEED: Record<string, RawTownSeed[]> = {
  // R01 关都
  R01: [
    ['真新镇', 'standard', false, ['大木研究所']],
    ['常青市', 'forest', false, ['常磐市', '常青道馆', '常青森林']],
    ['深灰市', 'cave', false, ['尼比市', '深灰道馆', '月见山']],
    ['华蓝市', 'port', false, ['华蓝道馆', '华蓝洞窟', '正辉灯塔']],
    ['枯叶市', 'port', false, ['枯叶港', '枯叶道馆', '圣特安努号']],
    ['紫苑镇', 'ancient', false, ['宝可梦塔']],
    ['玉虹市', 'urban', true, ['彩虹市', '玉虹百货', '玉虹道馆']],
    ['浅红市', 'forest', false, ['浅红道馆', '野生原野区']],
    ['金黄市', 'urban', true, ['黄金市', '金黄道馆', '西尔佛公司']],
    ['红莲镇', 'volcano', false, ['红莲岛', '红莲道馆']],
    ['石英高原', 'cave', false, ['关都联盟', '冠军之路']],
    ['霓虹镇', 'urban', false],
    ['蓝普尔其', 'port', false],
    ['第一岛', 'volcano', false, ['一岛', '第1岛', '灯火温泉']],
    ['第二岛', 'port', false, ['二岛', '第2岛']],
    ['第三岛', 'forest', false, ['三岛', '第3岛']],
    ['第四岛', 'snow', false, ['四岛', '第4岛', '冰之洞窟']],
    ['第五岛', 'port', false, ['五岛', '第5岛']],
    ['第六岛', 'ancient', false, ['六岛', '第6岛']],
    ['第七岛', 'ancient', false, ['七岛', '第7岛']],
    ['岱柑岛', 'port', false],
    ['夏干岛', 'port', false],
    ['奈普鲁岛', 'snow', false],
    ['柚子岛', 'forest', false],
    ['柑橘岛', 'port', false],
  ],
  // R02 城都
  R02: [
    ['若叶镇', 'standard', false, ['若叶村', '空木研究所', '空木宝可梦研究所']],
    ['吉花市', 'port', false, ['吉花镇']],
    ['桔梗市', 'ancient', false, ['桔梗道馆', '喇叭芽之塔', '阿露福遗迹']],
    ['桧皮镇', 'forest', false, ['桧皮道馆', '呆呆兽之井', '钢铁先生']],
    ['满金市', 'urban', true, ['小金市', '满金道馆', '满金百货']],
    ['缘朱市', 'ancient', false, ['圆朱市', '圆珠市', '缘朱道馆', '圆朱道馆', '圆珠道馆', '铃铛塔', '烧焦塔']],
    ['浅葱市', 'port', false, ['浅黄市', '浅葱道馆', '浅葱港', '浅葱灯塔']],
    ['湛蓝市', 'port', false, ['湛蓝道馆', '湛蓝药局']],
    ['卡吉镇', 'snow', false, ['卡吉道馆', '愤怒之湖', '冰之洞窟']],
    ['烟墨市', 'cave', false, ['烟墨道馆', '龙穴']],
    ['白银镇', 'cave', false, ['白银山', '白银大会会场']],
    ['奥多马雷', 'port', false, ['水都', '水都奥多马雷']],
  ],
  // R03 丰缘
  R03: [
    ['未白镇', 'standard', false, ['小田卷研究所']],
    ['古玫镇', 'standard', false],
    ['橙华市', 'forest', false, ['橙华道馆', '橙华森林']],
    ['卡那兹市', 'urban', false, ['卡那兹道馆', '得文公司']],
    ['武斗镇', 'port', false, ['武斗道馆', '石之洞窟']],
    ['凯那市', 'port', true, ['海洋博物馆']],
    ['紫堇市', 'urban', true, ['紫堇道馆']],
    ['绿茵镇', 'forest', false],
    ['秋叶镇', 'volcano', false, ['流星瀑布']],
    ['釜炎镇', 'volcano', false, ['釜炎道馆', '烟囱山']],
    ['茵郁市', 'forest', false, ['茵郁道馆']],
    ['水静市', 'urban', true, ['水静百货']],
    ['绿岭市', 'port', false, ['绿岭道馆', '绿岭宇宙中心']],
    ['琉璃市', 'port', false, ['琉璃道馆', '觉醒神殿']],
    ['暮水镇', 'port', false],
    ['彩悠市', 'port', false, ['丰缘联盟', '对战开拓区']],
  ],
  // R04 神奥
  R04: [
    ['双叶镇', 'standard', false, ['双叶村', '真心湖']],
    ['真砂镇', 'port', false, ['真砂村', '山梨博士研究所']],
    ['祝庆市', 'urban', true, ['长寿市', '宝可表公司', '祝庆电视台']],
    ['黑金市', 'cave', false, ['钢铁市', '黑金道馆', '钢铁道馆', '黑金炭坑']],
    ['花苑镇', 'forest', false, ['苑之镇', '索诺镇', '花苑花田']],
    ['百代市', 'forest', false, ['白岱市', '百代道馆', '白岱道馆', '百代森林']],
    ['家缘市', 'urban', false, ['缘之市', '缘市', '家缘道馆']],
    ['随意镇', 'ancient', false, ['律诗镇', '水镇', '随意遗迹']],
    ['帷幕市', 'urban', true, ['户张市', '帷幕道馆', '户张道馆', '帷幕百货']],
    ['野原市', 'forest', false, ['湿原市', '野原道馆', '湿原道馆', '大湿地']],
    ['神和镇', 'ancient', false, ['神凪镇', '神和遗迹']],
    ['水脉市', 'port', false, ['美央市', '水脉道馆', '美央道馆', '水脉图书馆', '钢铁岛']],
    ['雪峰市', 'snow', false, ['切锋市', '金岬市', '雪峰道馆', '切锋道馆', '雪峰神殿', '睿智湖']],
    ['滨海市', 'port', false, ['渚市', '滨海道馆', '渚道馆', '滨海灯塔']],
    ['宝可梦联盟', 'cave', false, ['神奥联盟', '神奥宝可梦联盟', '铃兰岛']],
    ['战斗区', 'port', false, ['战斗区域', '斗争区']],
    ['生存区', 'volcano', false, ['生存区域', '严酷山']],
    ['名胜区', 'forest', false, ['度假区', '休养区']],
    ['白杨镇', 'ancient', false, ['阿拉莫斯镇']],
    ['米季纳', 'ancient', false, ['米季纳镇', '米季纳遗迹']],
  ],
  // R05 合众
  R05: [
    ['鹿子镇', 'standard', false, ['红豆杉研究所']],
    ['唐草镇', 'standard', false],
    ['三曜市', 'standard', false, ['三曜道馆']],
    ['七宝市', 'ancient', false, ['七宝道馆', '七宝博物馆']],
    ['飞云市', 'urban', true, ['飞云道馆', '飞云港']],
    ['雷文市', 'urban', true, ['雷文道馆', '对战地铁']],
    ['帆巴市', 'cave', false, ['帆巴道馆', '帆巴市场']],
    ['吹寄市', 'standard', false, ['吹寄道馆', '吹寄洞穴']],
    ['雪花市', 'snow', false, ['雪花道馆', '龙螺旋之塔']],
    ['双龙市', 'ancient', false, ['双龙道馆']],
    ['桧扇市', 'port', false, ['桧扇道馆']],
    ['算木镇', 'forest', false, ['算木牧场']],
    ['立涌市', 'port', false, ['立涌道馆']],
    ['涟漪镇', 'port', false],
    ['笼目镇', 'ancient', false],
    ['青海波市', 'port', false, ['青海波道馆']],
    ['黑色市', 'urban', true, ['白森林']],
    ['金轮镇', 'standard', false],
    ['山路镇', 'volcano', false, ['反转山']],
    ['桧垣市', 'urban', false, ['合众联盟']],
  ],
  // R06 卡洛斯
  R06: [
    ['朝香镇', 'standard', false],
    ['名水镇', 'standard', false, ['美川镇']],
    ['白檀市', 'forest', false, ['白檀道馆', '白檀森林']],
    ['古木镇', 'ancient', false],
    ['密阿雷市', 'urban', true, ['棱镜塔', '中央广场', '翡绿区', '浦蓝区', '蓉粉区', '榴红区', '琼黄区']],
    ['古香镇', 'port', false],
    ['遥香市', 'cave', false, ['遥香道馆', '闪亮洞穴']],
    ['石香镇', 'ancient', false, ['石林镇']],
    ['娑罗市', 'port', false, ['娑罗道馆', '精通塔']],
    ['比翼市', 'port', false, ['海翼市', '比翼道馆', '海翼道馆']],
    ['香薰市', 'forest', false, ['香薰道馆', '精灵球工厂']],
    ['风絮镇', 'snow', false, ['雪风镇', '冰霜洞窟']],
    ['百刻市', 'ancient', false, ['百刻道馆', '映照洞窟']],
    ['连理镇', 'forest', false, ['水涟镇']],
    ['映雪市', 'snow', false, ['映雪道馆', '迷幻森林']],
    ['奇楠市', 'urban', false, ['奇南市', '对战屋']],
    ['卡洛斯联盟', 'ancient', false],
  ],
  // R07 阿罗拉
  R07: [
    ['利利小镇', 'standard', false, ['美乐美乐岛']],
    ['好奥乐市', 'urban', true, ['宝可梦学校']],
    ['慷待市', 'port', false, ['阿卡拉岛', '空间研究所']],
    ['欧哈纳镇', 'forest', false, ['欧哈纳牧场']],
    ['皇家大道', 'urban', false, ['皇家巨蛋']],
    ['可霓可市', 'port', true, ['宝石店']],
    ['豪诺豪诺度假地', 'port', false],
    ['马利埃静市', 'port', false, ['乌拉乌拉岛', '马利埃庭园']],
    ['卡璞村', 'desert', false, ['辉克拉尼山']],
    ['魄镇', 'ancient', false, ['可疑宅邸']],
    ['海洋居民之村', 'port', false, ['波尼岛', '波尼大峡谷']],
    ['以太乐园', 'urban', true, ['以太基金会']],
    ['拉纳基拉山', 'snow', false, ['阿罗拉联盟']],
  ],
  // R08 伽勒尔
  R08: [
    ['化朗镇', 'standard', false, ['微寐森林']],
    ['木杆镇', 'standard', false],
    ['机擎市', 'urban', true, ['机擎道馆']],
    ['草路镇', 'forest', false, ['草路道馆']],
    ['水舟镇', 'port', false, ['水舟道馆']],
    ['溯传镇', 'desert', false, ['溯传道馆']],
    ['舞姿镇', 'forest', false, ['舞姿道馆', '迷光森林']],
    ['战竞镇', 'snow', false, ['战竞道馆']],
    ['尖钉镇', 'urban', false, ['尖钉道馆']],
    ['拳关市', 'ancient', true, ['拳关道馆']],
    ['宫门市', 'urban', true, ['对战塔', '冠军杯']],
    ['铠岛武馆', 'port', false, ['马师傅武馆', '铠岛', '铠之孤岛']],
    ['冻凝村', 'snow', false, ['王冠雪原', '冠之雪原']],
  ],
  // R09 帕底亚
  R09: [
    ['小匙镇', 'standard', false],
    ['平碟镇', 'standard', false],
    ['桌台市', 'urban', true, ['橘子学院', '葡萄学院']],
    ['圆模镇', 'forest', false],
    ['深钵镇', 'forest', false],
    ['酿光市', 'urban', true],
    ['玻瓶市', 'port', false],
    ['渍沁镇', 'port', false, ['拍卖市场']],
    ['锦汇镇', 'standard', false, ['宝食堂']],
    ['穴扎镇', 'cave', false],
    ['焙固镇', 'ancient', false],
    ['冰柜镇', 'snow', false, ['霜抹山']],
    ['翠绿镇', 'forest', false, ['北上乡', '北上中心']],
    ['蓝莓学园', 'urban', true, ['蓝莓学院', '生态巨蛋']],
  ],
  // R10 洗翠
  R10: [
    ['祝庆村', 'ancient', true, ['银河队总部', '古法工坊']],
    ['黑曜原野', 'forest', false, ['原野基地', '高岗基地', '巨木战场']],
    ['红莲湿地', 'forest', false, ['湿地基地', '荒地基地', '金刚聚落']],
    ['群青海岸', 'port', false, ['海滩基地', '海岸基地', '火夏岛']],
    ['天冠山麓', 'cave', false, ['山麓基地', '山顶基地', '古代采石场']],
    ['纯白冻土', 'snow', false, ['雪原基地', '冰山基地', '珍珠聚落']],
    ['古昔隐居地', 'ancient', false, ['古代隐居村', '神奥神殿']],
  ],
};

export const TOWN_DIRECTORY: TownCodeEntry[] = (() => {
  const list: TownCodeEntry[] = [];
  for (const reg of REGION_CODE_TABLE) {
    const seeds = REGION_TOWNS_SEED[reg.code] || [];
    seeds.forEach(([name, biome, isMetropolis, aliases], idx) => {
      const num = idx + 1;
      const code = `${reg.code}-${String(num).padStart(2, '0')}`;
      list.push({
        code,
        number: num,
        regionCode: reg.code,
        regionName: reg.name,
        name,
        aliases,
        biome,
        isMetropolis: Boolean(isMetropolis),
      });
    });
  }
  return list;
})();

/** Deterministic 32-bit FNV-1a hash */
export function fnv1aHash(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic PRNG seeded by 32-bit integer */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle<T>(arr: T[], seedStr: string): T[] {
  const out = [...arr];
  const rand = mulberry32(fnv1aHash(seedStr));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function inferBiomeFromText(text: string): PokeMartTownBiome {
  if (/雪|冰|冻|寒|霜|极/.test(text)) return 'snow';
  if (/火山|熔岩|烟囱|温泉|灼|炎/.test(text)) return 'volcano';
  if (/海|港|滩|岛|湾|湖|水|河|溪|渡|码头|游轮/.test(text)) return 'port';
  if (/洞|坑|矿|隧道|山|岩|谷|崖|峰/.test(text)) return 'cave';
  if (/沙漠|沙海|荒漠|戈壁|沙地/.test(text)) return 'desert';
  if (/森林|树林|丛林|花田|花园|湿地|草原|牧场|公园|林/.test(text)) return 'forest';
  if (/遗迹|神殿|古|塔|祠|祭坛|神社|废墟|庙/.test(text)) return 'ancient';
  if (/百货|广场|大厦|市中心|商业街|学院|学园|都会|都市|大道/.test(text)) return 'urban';
  return 'standard';
}

export function normalizeCanonicalRegionName(regionRaw?: string, locationRaw?: string): RegionCodeEntry {
  const combined = `${regionRaw || ''} ${locationRaw || ''}`.trim();
  // Prioritize 洗翠 before 神奥 (since 洗翠 alias mentions 古代神奥)
  const ordered = [
    REGION_CODE_TABLE.find(r => r.code === 'R10')!,
    ...REGION_CODE_TABLE.filter(r => r.code !== 'R10'),
  ];
  for (const reg of ordered) {
    if (regionRaw && (regionRaw.includes(reg.name) || reg.aliases.some(a => regionRaw.includes(a)))) {
      return reg;
    }
  }
  // Check location string against known towns first
  if (locationRaw) {
    const matchedTown = findBestTownMatch(locationRaw);
    if (matchedTown) {
      const reg = REGION_CODE_TABLE.find(r => r.code === matchedTown.regionCode);
      if (reg) return reg;
    }
  }
  for (const reg of ordered) {
    if (combined.includes(reg.name) || reg.aliases.some(a => combined.includes(a))) {
      return reg;
    }
  }
  return { code: 'R00', name: (regionRaw || '').replace(/地区$/, '').trim() || '未知', aliases: [] };
}

function findBestTownMatch(locationRaw: string, preferRegionCode?: string): TownCodeEntry | null {
  const text = (locationRaw || '').trim();
  if (!text) return null;
  const pool = preferRegionCode
    ? TOWN_DIRECTORY.filter(t => t.regionCode === preferRegionCode)
    : TOWN_DIRECTORY;

  let best: { entry: TownCodeEntry; score: number } | null = null;
  for (const entry of pool) {
    const keys = [entry.name, ...(entry.aliases || [])];
    for (const key of keys) {
      if (!key) continue;
      if (text === key) {
        return entry;
      }
      if (text.includes(key)) {
        const score = key.length * 10 + (key === entry.name ? 5 : 0);
        if (!best || score > best.score) {
          best = { entry, score };
        }
      }
    }
  }
  return best ? best.entry : null;
}

/**
 * Resolve a stable (regionCode, townCode) for any save's current environment.
 * - Matches canonical towns -> RXX-01..NN (e.g. "神和镇自宅" -> R04-11 神和镇)
 * - Unlisted roads / custom villages -> deterministic hash RXX-51..99 so stock stays
 *   consistent within the same area and refreshes immediately when traveling elsewhere.
 */
export function resolveRegionTownCode(regionRaw?: string, locationRaw?: string): PokeMartBranchInfo {
  const cleanLoc = (locationRaw || '').trim();
  const region = normalizeCanonicalRegionName(regionRaw, cleanLoc);
  const matched =
    findBestTownMatch(cleanLoc, region.code !== 'R00' ? region.code : undefined) ||
    findBestTownMatch(cleanLoc);

  if (matched) {
    return {
      regionCode: matched.regionCode,
      regionName: matched.regionName,
      townCode: matched.code,
      townNumber: matched.number,
      townName: matched.name,
      rawLocation: cleanLoc || matched.name,
      biome: matched.biome,
      biomeLabel: matched.isMetropolis ? '大都市百货' : BIOME_LABELS[matched.biome],
      isMetropolis: Boolean(matched.isMetropolis),
      isDynamicWildCode: false,
    };
  }

  // Strip prefix like "神奥地区 · " or "神奥-"
  const strippedLoc = cleanLoc
    .replace(/^[^·\-—\s]+地区\s*[·\-—\s]*/g, '')
    .replace(/\s+/g, '')
    .trim();

  if (!strippedLoc) {
    // Fallback to the region's starter town (01)
    const fallbackTown = TOWN_DIRECTORY.find(t => t.regionCode === region.code);
    if (fallbackTown) {
      return {
        regionCode: fallbackTown.regionCode,
        regionName: fallbackTown.regionName,
        townCode: fallbackTown.code,
        townNumber: fallbackTown.number,
        townName: fallbackTown.name,
        rawLocation: fallbackTown.name,
        biome: fallbackTown.biome,
        biomeLabel: fallbackTown.isMetropolis ? '大都市百货' : BIOME_LABELS[fallbackTown.biome],
        isMetropolis: Boolean(fallbackTown.isMetropolis),
        isDynamicWildCode: false,
      };
    }
  }

  const hashNum = 51 + (fnv1aHash(`${region.code}:${strippedLoc || 'default'}`) % 49); // 51..99
  const biome = inferBiomeFromText(strippedLoc || cleanLoc);
  return {
    regionCode: region.code,
    regionName: region.name,
    townCode: `${region.code}-${String(hashNum).padStart(2, '0')}`,
    townNumber: hashNum,
    townName: strippedLoc || `${region.name}驿站`,
    rawLocation: cleanLoc || strippedLoc || `${region.name}驿站`,
    biome,
    biomeLabel: `${BIOME_LABELS[biome]}·流动补给点`,
    isMetropolis: false,
    isDynamicWildCode: true,
  };
}

function itemMatchesRegion(item: DevonShopItem, branch: PokeMartBranchInfo): boolean {
  if (!Array.isArray(item.regions) || item.regions.length === 0) return true;
  if (branch.regionCode === 'R00') {
    // Unknown/cross-region fallback: allow Kanto/Sinnoh generic pool only for TMs, block strict regional items
    return item.category === 'tm' && item.regions.includes('关都');
  }
  return item.regions.some(r => r === branch.regionName || branch.regionName.includes(r));
}

function pickRotatingIds(
  pool: DevonShopItem[],
  count: number,
  seedStr: string,
  branch: PokeMartBranchInfo,
): Set<string> {
  const chosen = new Set<string>();
  if (pool.length === 0 || count <= 0) return chosen;

  // Light biome flavor (at most 1 item gets natural terrain affinity; rest purely driven by region/townCode + random seed)
  const rand = mulberry32(fnv1aHash(`${seedStr}:biochance`));
  if (rand() < 0.65) {
    const biomeMatches = deterministicShuffle(
      pool.filter(it => it.biomes?.includes(branch.biome)),
      `${seedStr}:biome`,
    );
    if (biomeMatches[0]) {
      chosen.add(biomeMatches[0].id);
    }
  }

  const rest = deterministicShuffle(
    pool.filter(it => !chosen.has(it.id)),
    `${seedStr}:fill`,
  );
  for (const it of rest) {
    if (chosen.size >= count) break;
    chosen.add(it.id);
  }
  return chosen;
}

function pickTieredRotatingIds(
  pool: DevonShopItem[],
  quotas: { low: number; mid: number; high: number },
  seedStr: string,
  branch: PokeMartBranchInfo,
): Set<string> {
  const starterPool = pool.filter(i => (i.minCommandLevel ?? 15) <= 15);
  const lowPool = pool.filter(i => (i.minCommandLevel ?? 15) <= 25);
  const midPool = pool.filter(i => {
    const lv = i.minCommandLevel ?? 15;
    return lv > 25 && lv <= 45;
  });
  const highPool = pool.filter(i => (i.minCommandLevel ?? 15) > 45);

  const chosen = new Set<string>();
  const addFrom = (sub: DevonShopItem[], q: number, suffix: string) => {
    const picked = pickRotatingIds(sub, q, `${seedStr}:${suffix}`, branch);
    picked.forEach(id => chosen.add(id));
  };
  if (quotas.low > 0 && starterPool.length > 0) {
    const starterQuota = Math.min(starterPool.length, quotas.low >= 3 ? 2 : 1);
    addFrom(starterPool, starterQuota, 'starter');
    const remLow = quotas.low - chosen.size;
    if (remLow > 0) {
      addFrom(
        lowPool.filter(i => !chosen.has(i.id)),
        remLow,
        'low',
      );
    }
  } else {
    addFrom(lowPool, quotas.low, 'low');
  }
  addFrom(midPool, quotas.mid, 'mid');
  addFrom(highPool, quotas.high, 'high');

  const totalQuota = quotas.low + quotas.mid + quotas.high;
  if (chosen.size < totalQuota) {
    const remaining = deterministicShuffle(
      pool.filter(i => !chosen.has(i.id)),
      `${seedStr}:spill`,
    );
    for (const it of remaining) {
      if (chosen.size >= totalQuota) break;
      chosen.add(it.id);
    }
  }
  return chosen;
}

/**
 * Dynamic Poké Mart catalog resolver driven by `(regionCode + townCode + dateKey + random rollSeed)`:
 * - Works everywhere including wilderness roads, forests, caves, and towns (NOT locked to towns!).
 * - Changing region/town/wild code, advancing the in-game date, or clicking "Refresh Roll" generates a fresh catalog.
 * - Core stock is mostly native to the current region, plus rare low-probability cross-region imports!
 */
export function resolvePokeMartInventory(
  catalog: DevonShopItem[],
  opts: {
    region?: string;
    location?: string;
    commandLevel?: number;
    cheatMode?: boolean;
    rollSeed?: number;
    dateKey?: string;
  },
): PokeMartInventorySnapshot {
  const branch = resolveRegionTownCode(opts.region, opts.location);
  const curCmd = Math.max(0, Math.floor(opts.commandLevel ?? 15));
  const cheatMode = Boolean(opts.cheatMode);
  const rollSeed = Number.isFinite(opts.rollSeed) ? Math.abs(Math.floor(opts.rollSeed as number)) : 1001;
  const dateKey = String(opts.dateKey || 'D1').trim() || 'D1';

  // Composite RNG seed: Region Code + Town/Area Code + Date + Random Roll Seed
  const seedBase = `${branch.regionCode}|${branch.townCode}|${dateKey}|${rollSeed}`;
  const masterRand = mulberry32(fnv1aHash(`${seedBase}:master`));

  const inRegionPool = catalog.filter(it => itemMatchesRegion(it, branch));
  const otherRegionPool = catalog.filter(
    it => Array.isArray(it.regions) && it.regions.length > 0 && !itemMatchesRegion(it, branch),
  );

  const stockedIds = new Set<string>();
  const crossRegionRareIds = new Set<string>();

  // 1. Core Staples always available (still gated by commandLevel)
  for (const it of inRegionPool) {
    if (it.stockMode === 'staple') {
      stockedIds.add(it.id);
    }
  }

  // 2. Native Region Specialties (1~2 rolled from current region)
  const specialtyPool = inRegionPool.filter(it => it.category === 'specialty');
  const specCount = Math.min(specialtyPool.length, specialtyPool.length >= 2 ? (masterRand() < 0.5 ? 2 : 1) : 1);
  pickRotatingIds(specialtyPool, specCount, `${seedBase}:specialty`, branch).forEach(id => stockedIds.add(id));

  // 3. Poké Balls (Native regional balls + generic special balls, works identically in towns & wilderness)
  const regionalBalls = inRegionPool.filter(
    it => it.category === 'ball' && it.stockMode !== 'staple' && Array.isArray(it.regions) && it.regions.length > 0,
  );
  const genericRotateBalls = inRegionPool.filter(
    it => it.category === 'ball' && it.stockMode !== 'staple' && (!it.regions || it.regions.length === 0),
  );
  if (regionalBalls.length > 0) {
    const regBallCount = Math.min(regionalBalls.length, 3 + (masterRand() < 0.45 ? 1 : 0));
    pickTieredRotatingIds(
      regionalBalls,
      {
        low: Math.max(1, Math.ceil(regBallCount * 0.35)),
        mid: Math.max(1, Math.ceil(regBallCount * 0.4)),
        high: Math.max(1, regBallCount - Math.ceil(regBallCount * 0.75)),
      },
      `${seedBase}:regballs`,
      branch,
    ).forEach(id => stockedIds.add(id));
  }
  pickTieredRotatingIds(
    genericRotateBalls,
    { low: 2, mid: 2 + (masterRand() < 0.4 ? 1 : 0), high: 1 },
    `${seedBase}:genballs`,
    branch,
  ).forEach(id => stockedIds.add(id));

  // 4. Native Region TMs (6~7 TMs rolled from current region's TM pool)
  const regionTms = inRegionPool.filter(it => it.category === 'tm');
  pickTieredRotatingIds(
    regionTms,
    { low: 2, mid: 2 + (masterRand() < 0.5 ? 1 : 0), high: 2 },
    `${seedBase}:tm`,
    branch,
  ).forEach(id => stockedIds.add(id));

  // 5. Evolution Stones & Evolution Items (5 rolled)
  const stonesPool = inRegionPool.filter(it => it.category === 'stone' && it.stockMode !== 'staple');
  pickTieredRotatingIds(stonesPool, { low: 2, mid: 2, high: 1 }, `${seedBase}:stone`, branch).forEach(id =>
    stockedIds.add(id),
  );

  // 6. Rotating Medicine / Vitamins / Nature Mints / Hyper Training
  const rotMedPool = inRegionPool.filter(it => it.category === 'medicine' && it.stockMode !== 'staple');
  const vitaminPool = rotMedPool.filter(it => ['hpup', 'protein', 'iron', 'calcium', 'zinc', 'carbos'].includes(it.id));
  const mintPool = rotMedPool.filter(it => it.id.endsWith('mint'));
  const otherMedPool = rotMedPool.filter(it => !vitaminPool.includes(it) && !mintPool.includes(it));
  pickRotatingIds(vitaminPool, 3 + (masterRand() < 0.4 ? 1 : 0), `${seedBase}:vit`, branch).forEach(id =>
    stockedIds.add(id),
  );
  pickRotatingIds(mintPool, 3 + (masterRand() < 0.4 ? 1 : 0), `${seedBase}:mint`, branch).forEach(id =>
    stockedIds.add(id),
  );
  pickTieredRotatingIds(otherMedPool, { low: 1, mid: 1, high: 2 }, `${seedBase}:othermed`, branch).forEach(id =>
    stockedIds.add(id),
  );

  // 7. Rotating Status Cures
  const rotStatusPool = inRegionPool.filter(it => it.category === 'status' && it.stockMode !== 'staple');
  pickRotatingIds(rotStatusPool, 1 + (masterRand() < 0.35 ? 1 : 0), `${seedBase}:status`, branch).forEach(id =>
    stockedIds.add(id),
  );

  // 8. Held Items (Native Region Cartridges + Type Boosters + Breeding + Competitive)
  const regionCartridges = inRegionPool.filter(
    it => it.category === 'held' && Array.isArray(it.regions) && it.regions.length > 0,
  );
  const genericHeld = inRegionPool.filter(
    it => it.category === 'held' && it.stockMode !== 'staple' && (!it.regions || it.regions.length === 0),
  );
  if (regionCartridges.length > 0) {
    pickRotatingIds(regionCartridges, Math.min(regionCartridges.length, 2), `${seedBase}:cart`, branch).forEach(id =>
      stockedIds.add(id),
    );
  }
  pickTieredRotatingIds(
    genericHeld,
    { low: 2, mid: 3 + (masterRand() < 0.45 ? 1 : 0), high: 2 },
    `${seedBase}:held`,
    branch,
  ).forEach(id => stockedIds.add(id));

  // 9. Rotating Berries
  const rotBerryPool = inRegionPool.filter(it => it.category === 'berry' && it.stockMode !== 'staple');
  pickTieredRotatingIds(rotBerryPool, { low: 1, mid: 3, high: 0 }, `${seedBase}:berry`, branch).forEach(id =>
    stockedIds.add(id),
  );

  // 10. RARE CROSS-REGION IMPORTS (稀有刷出其他地区的特产 / 技能机 / 特种球 / 奇物!)
  if (otherRegionPool.length > 0) {
    const rareRand = mulberry32(fnv1aHash(`${seedBase}:cross_rare`));

    // (a) 68% chance: 1 rare cross-region specialty treat
    const otherSpecialties = deterministicShuffle(
      otherRegionPool.filter(it => it.category === 'specialty'),
      `${seedBase}:rare_spec`,
    );
    if (otherSpecialties.length > 0 && rareRand() < 0.68) {
      const picked = otherSpecialties[0];
      stockedIds.add(picked.id);
      crossRegionRareIds.add(picked.id);
    }

    // (b) 85% chance: 1 rare cross-region TM (+28% chance for a 2nd one)
    // Prefer at least one within reachable commandLevel when possible so players can actually buy the surprise!
    const otherTmsAll = otherRegionPool.filter(it => it.category === 'tm');
    const otherTmsReachable = otherTmsAll.filter(it => (it.minCommandLevel ?? 15) <= Math.max(25, curCmd));
    const tmCandidates = deterministicShuffle(
      otherTmsReachable.length > 0 ? otherTmsReachable : otherTmsAll,
      `${seedBase}:rare_tm1`,
    );
    if (tmCandidates.length > 0 && rareRand() < 0.85) {
      stockedIds.add(tmCandidates[0].id);
      crossRegionRareIds.add(tmCandidates[0].id);
    }
    const tmCandidates2 = deterministicShuffle(
      otherTmsAll.filter(it => !crossRegionRareIds.has(it.id)),
      `${seedBase}:rare_tm2`,
    );
    if (tmCandidates2.length > 0 && rareRand() < 0.28) {
      stockedIds.add(tmCandidates2[0].id);
      crossRegionRareIds.add(tmCandidates2[0].id);
    }

    // (c) 55% chance: 1 rare cross-region specialty ball / evolution relic / portable cartridge
    const otherExotics = deterministicShuffle(
      otherRegionPool.filter(it => it.category === 'ball' || it.category === 'stone' || it.category === 'held'),
      `${seedBase}:rare_exotic`,
    );
    if (otherExotics.length > 0 && rareRand() < 0.55) {
      const picked = otherExotics[0];
      stockedIds.add(picked.id);
      crossRegionRareIds.add(picked.id);
    }

    // Guarantee at least 1 cross-region rare surprise on every roll if pool exists
    if (crossRegionRareIds.size === 0) {
      const fallbackRare = deterministicShuffle(otherRegionPool, `${seedBase}:rare_fallback`)[0];
      if (fallbackRare) {
        stockedIds.add(fallbackRare.id);
        crossRegionRareIds.add(fallbackRare.id);
      }
    }
  }

  // Assemble resolved list
  const items: ResolvedPokeMartItem[] = catalog.map(item => {
    const inRegion = itemMatchesRegion(item, branch);
    const isCrossRegionRare = crossRegionRareIds.has(item.id);
    const inTownStock = stockedIds.has(item.id);
    const reqCmd = item.minCommandLevel ?? 15;
    const levelMet = curCmd >= reqCmd;
    const originRegionLabel =
      isCrossRegionRare && item.regions && item.regions.length > 0
        ? `来自${item.regions[0]}`
        : undefined;

    let stockTag: PokeMartStockTag = '本区随机';
    if (isCrossRegionRare) {
      stockTag = '跨区稀有';
    } else if (item.stockMode === 'staple') {
      stockTag = '常备';
    } else if (item.category === 'specialty') {
      stockTag = '地区特产';
    } else if (item.category === 'tm') {
      stockTag = '地区技能机';
    } else if (Array.isArray(item.regions) && item.regions.length > 0) {
      stockTag = '地区特产';
    }

    if (cheatMode) {
      return {
        item,
        unlocked: true,
        inRegion,
        inTownStock,
        levelMet,
        stockTag,
        isCrossRegionRare,
        originRegionLabel,
      };
    }

    // If rolled into current shelf (either native OR rare cross-region import!), only commandLevel gates purchase!
    if (inTownStock) {
      if (!levelMet) {
        return {
          item,
          unlocked: false,
          inRegion,
          inTownStock: true,
          levelMet: false,
          stockTag,
          isCrossRegionRare,
          originRegionLabel,
          lockReason: `需可命令等级 Lv.${reqCmd}（当前 Lv.${curCmd}）`,
        };
      }
      return {
        item,
        unlocked: true,
        inRegion,
        inTownStock: true,
        levelMet: true,
        stockTag,
        isCrossRegionRare,
        originRegionLabel,
      };
    }

    // Not rolled in this batch
    if (!inRegion) {
      return {
        item,
        unlocked: false,
        inRegion: false,
        inTownStock: false,
        levelMet,
        stockTag,
        isCrossRegionRare: false,
        lockReason: `主产 ${item.regions?.join('/')}（可切换地区或刷新稀有偶遇）`,
      };
    }
    return {
      item,
      unlocked: false,
      inRegion: true,
      inTownStock: false,
      levelMet,
      stockTag,
      isCrossRegionRare: false,
      lockReason: `本批未刷出（点击刷新货架或移动区域重试）`,
    };
  });

  const inStockCount = items.filter(x => x.inTownStock).length;
  const unlockedCount = items.filter(x => x.unlocked).length;

  return {
    branch,
    commandLevel: curCmd,
    cheatMode,
    rollSeed,
    dateKey,
    rareCrossRegionCount: crossRegionRareIds.size,
    items,
    inStockCount,
    unlockedCount,
    totalCatalogCount: catalog.length,
  };
}
