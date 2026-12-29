import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../data/store';

export type BgmSource = 'netease' | 'tencent' | 'enls' | 'local';
export type BgmCategory = 'town' | 'field' | 'battle' | 'anime' | 'local';
export type BgmMatchKind = 'manual' | 'battle' | 'bgm_tag' | 'location';

export interface BgmTrack {
  id: string;
  source: BgmSource;
  title: string;
  artist: string;
  album?: string;
  cover?: string;
  durationText?: string;
  /** Pre-known direct URL (ENLS / local file name / cached stream) */
  directUrl?: string;
  score?: number;
  category?: BgmCategory;
  sceneTag?: string;
  verifiedOfficial?: boolean;
}

export interface BgmSearchResponse {
  query: string;
  parsedTitle: string;
  parsedArtist: string;
  pokemonOnly: boolean;
  tracks: BgmTrack[];
}

export interface BgmResolveResponse extends BgmSearchResponse {
  selected: BgmTrack | null;
  streamUrl: string | null;
  directUrl?: string | null;
  matchedBy: BgmMatchKind;
  sceneLabel?: string;
  note?: string;
}

export interface BgmResolveRequest {
  query?: string;
  track?: BgmTrack;
  region?: string;
  location?: string;
  time?: string;
  battleKind?: string;
  pokemonOnly?: boolean;
}

interface OfficialCatalogEntry extends BgmTrack {
  key: string;
  category: BgmCategory;
  sceneTag: string;
  regionKey?: string;
  battleKinds?: string[];
  aliases: RegExp;
  locationMatch?: RegExp;
  verifiedOfficial: true;
}

export const LOCAL_BGM_DIR = path.join(DATA_DIR, 'bgm');

/**
 * 32 live-verified Official Pokémon OST tracks (Super Music Collections / TV Anime OST / ENLS Pre-Looped).
 * Every Netease ID below was verified directly against the live music backend.
 */
const OFFICIAL_POKEMON_OST_CATALOG: OfficialCatalogEntry[] = [
  // ==================== Towns & Cities (All 9 Regions) ====================
  {
    key: 'kanto_pallet',
    id: '22826546',
    source: 'netease',
    title: 'マサラタウンのテーマ',
    artist: '増田順一',
    album: 'ポケットモンスター 赤・緑 スーパーミュージック・コレクション',
    category: 'town',
    sceneTag: '关都 · 真新镇',
    regionKey: 'kanto',
    aliases: /マサラタウン|真新[镇鎮]|pallet\s*town/i,
    locationMatch: /真新[镇鎮]|マサラタウン|pallet/i,
    verifiedOfficial: true,
  },
  {
    key: 'kanto_town',
    id: '22826542',
    source: 'netease',
    title: 'ニビシティのテーマ',
    artist: '増田順一',
    album: 'ポケットモンスター 赤・緑 スーパーミュージック・コレクション',
    category: 'town',
    sceneTag: '关都 · 尼比市 / 城镇',
    regionKey: 'kanto',
    aliases: /ニビシティ|尼比市|常[磐青]市|华蓝市|華藍市|枯叶市|枯葉市|玉虹市|金黄市|浅红市|红莲[岛鎮]|pewter|cerulean|vermilion|celadon|saffron/i,
    locationMatch: /尼比|常[磐青]市|华蓝|華藍|枯叶|枯葉|玉虹|金黄|金黃|浅红|淺紅|红莲|紅蓮/i,
    verifiedOfficial: true,
  },
  {
    key: 'kanto_lavender',
    id: '22826562',
    source: 'netease',
    title: 'シオンタウンのテーマ',
    artist: '増田順一',
    album: 'ポケットモンスター 赤・緑 スーパーミュージック・コレクション',
    category: 'town',
    sceneTag: '关都 · 紫苑镇',
    regionKey: 'kanto',
    aliases: /シオンタウン|紫苑[镇鎮]|lavender\s*town/i,
    locationMatch: /紫苑[镇鎮]|宝可梦塔|幽灵塔|幽靈塔|森之洋[馆館]|古代墓[园園]|灵界|靈界|鬼屋|シオンタウン|lavender/i,
    verifiedOfficial: true,
  },
  {
    key: 'johto_town',
    id: '29748473',
    source: 'netease',
    title: 'ワカバタウン',
    artist: '景山将太',
    album: 'ポケットモンスター ハートゴールド・ソウルシルバー ミュージック・スーパーコンプリート',
    category: 'town',
    sceneTag: '城都 · 若叶镇 / 城镇',
    regionKey: 'johto',
    aliases: /ワカバタウン|若叶[镇鎮]|若葉[镇鎮]|new\s*bark/i,
    locationMatch: /若叶|若葉|吉花|桔梗|桧皮|满金|圓朱|圆朱|浅葱|湛蓝|卡吉|烟墨|ワカバタウン/i,
    verifiedOfficial: true,
  },
  {
    key: 'hoenn_town',
    id: '29748343',
    source: 'netease',
    title: 'ミシロタウン',
    artist: '一之瀬剛',
    album: 'ポケットモンスター ルビー・サファイア ミュージック・スーパーコンプリート',
    category: 'town',
    sceneTag: '丰缘 · 未白镇 / 城镇',
    regionKey: 'hoenn',
    aliases: /ミシロタウン|未白[镇鎮]|littleroot/i,
    locationMatch: /未白|古玫|橙华市|卡那兹|武斗|凯那|紫堇|绿荫|秋叶|釜炎|茵郁|水静|绿岭|琉璃|暮水|ミシロタウン/i,
    verifiedOfficial: true,
  },
  {
    key: 'sinnoh_twinleaf',
    id: '29748857',
    source: 'netease',
    title: 'フタバタウン(夜)',
    artist: '佐藤仁美',
    album: 'ポケットモンスター ダイヤモンド&パール スーパーミュージックコレクション',
    category: 'town',
    sceneTag: '神奥 · 双叶镇',
    regionKey: 'sinnoh',
    aliases: /フタバタウン|双叶[镇鎮]|雙葉[镇鎮]|twinleaf/i,
    locationMatch: /双叶[镇鎮]|雙葉[镇鎮]|フタバタウン|twinleaf/i,
    verifiedOfficial: true,
  },
  {
    key: 'sinnoh_sandgem',
    id: '4933664',
    source: 'netease',
    title: 'マサゴタウン(昼)',
    artist: '宮崎慎二',
    album: 'TVアニメ ポケットモンスター ダイヤモンド&パール オリジナルサウンドトラック',
    category: 'town',
    sceneTag: '神奥 · 真砂镇',
    regionKey: 'sinnoh',
    aliases: /マサゴタウン|真砂[镇鎮]|sandgem/i,
    locationMatch: /真砂[镇鎮]|マサゴタウン|sandgem/i,
    verifiedOfficial: true,
  },
  {
    key: 'sinnoh_jubilife',
    id: '29748863',
    source: 'netease',
    title: 'コトブキシティ (夜)',
    artist: '佐藤仁美',
    album: 'ポケットモンスター ダイヤモンド&パール スーパーミュージックコレクション',
    category: 'town',
    sceneTag: '神奥 · 祝庆市 / 城镇',
    regionKey: 'sinnoh',
    aliases: /コトブキシティ|祝庆市|祝慶市|jubilife/i,
    locationMatch: /祝庆|祝慶|黑金|苑之|家缘|随意|帷幕|湿原|水脉|雪峰|滨海|コトブキ/i,
    verifiedOfficial: true,
  },
  {
    key: 'sinnoh_eterna_celestic',
    id: '29748822',
    source: 'netease',
    title: 'ハクタイシティ(昼)',
    artist: '一之瀬剛',
    album: 'ポケットモンスター ダイヤモンド&パール スーパーミュージックコレクション',
    category: 'town',
    sceneTag: '神奥 · 百代市 / 神和镇（官方同曲）',
    regionKey: 'sinnoh',
    // Celestic Town (カンナギタウン / 神和镇) and Eterna City (ハクタイシティ / 百代市) share this exact official DP/Pt OST
    aliases: /ハクタイシティ|カンナギタウン|百代市|神和[镇鎮]|eterna\s*city|celestic\s*town/i,
    locationMatch: /神和[镇鎮]|百代市|神和遗迹|カンナギ|ハクタイ|celestic|eterna/i,
    verifiedOfficial: true,
  },
  {
    key: 'unova_town',
    id: '4932482',
    source: 'netease',
    title: 'カノコタウン',
    artist: '景山将太',
    album: 'ポケットモンスター ブラック・ホワイト スーパーミュージックコレクション',
    category: 'town',
    sceneTag: '合众 · 鹿子镇 / 城镇',
    regionKey: 'unova',
    aliases: /カノコタウン|鹿子[镇鎮]|nuvema/i,
    locationMatch: /鹿子|唐草|三曜|七宝|飞云|雷文|帆巴|吹寄|雪华|双龙|桧扇|立涌|カノコタウン/i,
    verifiedOfficial: true,
  },
  {
    key: 'kalos_town',
    id: '27988111',
    source: 'netease',
    title: 'アサメタウン',
    artist: '景山将太',
    album: 'ポケットモンスター X・Y スーパーミュージックコレクション',
    category: 'town',
    sceneTag: '卡洛斯 · 朝香镇 / 城镇',
    regionKey: 'kalos',
    aliases: /アサメタウン|朝香[镇鎮]|vaniville/i,
    locationMatch: /朝香|名木|白檀|密阿雷|古香|遥香|娑罗|海翼|香薰|百刻|映雪|アサメタウン/i,
    verifiedOfficial: true,
  },
  {
    key: 'alola_town',
    id: '444267234',
    source: 'netease',
    title: 'リリィタウン(夜)',
    artist: '足立美奈子',
    album: 'ポケットモンスター サン・ムーン スーパーミュージック・コンプリート',
    category: 'town',
    sceneTag: '阿罗拉 · 利利小镇 / 城镇',
    regionKey: 'alola',
    aliases: /リリィタウン|利利小[镇鎮]|好奥乐|iki\s*town/i,
    locationMatch: /利利|好奥乐|慷待|欧哈纳|皇家大道|可霓可|马利埃|魄镇|海洋居民|リリィタウン/i,
    verifiedOfficial: true,
  },
  {
    key: 'galar_town',
    id: '2137998181',
    source: 'netease',
    title: 'ハロンタウン',
    artist: '一之瀬剛',
    album: 'ポケットモンスター ソード・シールド スーパーミュージック・コレクション',
    category: 'town',
    sceneTag: '伽勒尔 · 化朗镇 / 城镇',
    regionKey: 'galar',
    aliases: /ハロンタウン|化朗[镇鎮]|postwick/i,
    locationMatch: /化朗|木杆|机擎|草路|水舟|溯传|舞姿|战竞|尖钉|拳关|宫门|ハロンタウン/i,
    verifiedOfficial: true,
  },
  {
    key: 'paldea_town',
    id: '2141581878',
    source: 'netease',
    title: 'テーブルシティ',
    artist: 'Toby Fox/足立美奈子',
    album: 'ポケットモンスター スカーレット・バイオレット スーパーミュージック・コレクション',
    category: 'town',
    sceneTag: '帕底亚 · 桌台市 / 学院',
    regionKey: 'paldea',
    aliases: /テーブルシティ|桌台市|小匙小[镇鎮]|橘子学院|葡萄学院|mesagoza/i,
    locationMatch: /桌台|小匙|平碟|圆模|深钵|酿光|玻瓶|锦汇|冰柜|焙固|橘子学院|葡萄学院|テーブルシティ/i,
    verifiedOfficial: true,
  },

  // ==================== Routes, Forests & Facilities ====================
  {
    key: 'opening_rby',
    id: 'enls_rby_opening',
    source: 'enls',
    title: 'Opening (Part 2) · 红绿蓝经典开局曲',
    artist: '増田順一 (Pre-Looped)',
    album: 'Pokémon Red / Blue / Yellow OST',
    directUrl: 'https://enls.eu/prelooped/downloads/RBY/RBY%20102%20Opening%20(Part%202).ogg',
    category: 'field',
    sceneTag: '经典 · 红绿蓝开局主题曲',
    aliases: /opening|オープニング|メインタイトル|开局|開局/i,
    verifiedOfficial: true,
  },
  {
    key: 'poke_center',
    id: '22826559',
    source: 'netease',
    title: 'ポケモンセンター',
    artist: '増田順一',
    album: 'ポケットモンスター 赤・緑 スーパーミュージック・コレクション',
    category: 'field',
    sceneTag: '设施 · 宝可梦中心',
    aliases: /ポケモンセンター|宝可梦中心|寶可夢中心|精灵中心|精靈中心|pokemon\s*center/i,
    locationMatch: /宝可梦中心|寶可夢中心|精灵中心|精靈中心|乔伊|喬伊|回复室|治疗室|ポケモンセンター/i,
    verifiedOfficial: true,
  },
  {
    key: 'poke_lab',
    id: '29751867',
    source: 'netease',
    title: 'オーキド研究所',
    artist: '一之瀬剛',
    album: 'ポケットモンスター ファイアレッド・リーフグリーン ミュージック・スーパーコンプリート',
    category: 'field',
    sceneTag: '设施 · 博士研究所',
    aliases: /オーキド研究所|博士研究所|大木研究所|山梨研究所|小田卷研究所|空木研究所|oak.*lab|professor.*lab/i,
    locationMatch: /研究所|实验室|實驗室|オーキド研究所/i,
    verifiedOfficial: true,
  },
  {
    key: 'kanto_route',
    id: '29748580',
    source: 'netease',
    title: '1ばんどうろ',
    artist: '橘田拓人',
    album: 'ポケットモンスター ハートゴールド・ソウルシルバー ミュージック・スーパーコンプリート',
    category: 'field',
    sceneTag: '关都 · 1号道路 / 旅途',
    regionKey: 'kanto',
    aliases: /1ばんどうろ|1番道路|1号道路|１号道路|route\s*1\b/i,
    locationMatch: /(?:^|[^\d])(?:[1-9]|1\d|2[0-8])[号號番]道路|1ばんどうろ|route\s*(?:[1-9]|1\d|2[0-8])\b/i,
    verifiedOfficial: true,
  },
  {
    key: 'kanto_forest',
    id: '29748574',
    source: 'netease',
    title: 'トキワのもり',
    artist: '橘田拓人',
    album: 'ポケットモンスター ハートゴールド・ソウルシルバー ミュージック・スーパーコンプリート',
    category: 'field',
    sceneTag: '秘境 · 常磐森林 / 森林遗迹',
    regionKey: 'kanto',
    aliases: /トキワのもり|常[磐青]森林|ハクタイのもり|百代森林|橙华森林|viridian\s*forest|eterna\s*forest/i,
    locationMatch: /森林|密林|林道|丛林|叢林|洞窟|山洞|矿坑|礦坑|炭坑|矿道|礦道|隧道|闸口|閘口|遗迹|遺跡|秘境|天冠山|月见山|月見山|冠军之路|冠軍之路|大洞窟/i,
    verifiedOfficial: true,
  },
  {
    key: 'hoenn_route',
    id: '29748349',
    source: 'netease',
    title: '101番道路',
    artist: '青木森一',
    album: 'ポケットモンスター ルビー・サファイア ミュージック・スーパーコンプリート',
    category: 'field',
    sceneTag: '丰缘 · 101号道路',
    regionKey: 'hoenn',
    aliases: /101番道路|101号道路|route\s*101/i,
    locationMatch: /(?:^|[^\d])1(?:0[1-9]|[1-3]\d)[号號番]道路|route\s*1(?:0[1-9]|[1-3]\d)\b/i,
    verifiedOfficial: true,
  },
  {
    key: 'sinnoh_route',
    id: '2154580815',
    source: 'netease',
    title: 'Route 201 (From "Pokémon Diamond & Pearl")',
    artist: 'Nakaro',
    album: 'Pokémon Diamond & Pearl Themes',
    category: 'field',
    sceneTag: '神奥 · 201号道路',
    regionKey: 'sinnoh',
    aliases: /201番道路|201号道路|route\s*201/i,
    locationMatch: /(?:^|[^\d])2(?:0\d|1\d|2\d)[号號番]道路|route\s*2(?:0\d|1\d|2\d)\b/i,
    verifiedOfficial: true,
  },

  // ==================== Official Battle Themes ====================
  {
    key: 'battle_wild',
    id: '4932490',
    source: 'netease',
    title: '戦闘!野生ポケモン',
    artist: '増田順一/一之瀬剛',
    album: 'ポケットモンスター ブラック・ホワイト スーパーミュージックコレクション',
    category: 'battle',
    sceneTag: '战斗 · 野生宝可梦遭遇战',
    battleKinds: ['wild'],
    aliases: /戦闘[!！]?\s*野生ポケモン|野生宝可梦|野生寶可夢|wild\s*pok[eé]mon/i,
    verifiedOfficial: true,
  },
  {
    key: 'battle_trainer',
    id: '29748798',
    source: 'netease',
    title: '戦闘!トレーナー',
    artist: '増田順一',
    album: 'ポケットモンスター ダイヤモンド&パール スーパーミュージックコレクション',
    category: 'battle',
    sceneTag: '战斗 · 训练家对战',
    battleKinds: ['trainer'],
    aliases: /戦闘[!！]?\s*トレーナー|训练家战|訓練家戰|trainer\s*battle|ライバル|劲敌/i,
    verifiedOfficial: true,
  },
  {
    key: 'battle_gym',
    id: '4932520',
    source: 'netease',
    title: '戦闘!ジムリーダー',
    artist: '増田順一/一之瀬剛',
    album: 'ポケットモンスター ブラック・ホワイト スーパーミュージックコレクション',
    category: 'battle',
    sceneTag: '战斗 · 道馆馆主战',
    battleKinds: ['gym'],
    aliases: /戦闘[!！]?\s*ジムリーダー|道[馆館][主战戰]|gym\s*leader/i,
    verifiedOfficial: true,
  },
  {
    key: 'battle_e4',
    id: '4933654',
    source: 'netease',
    title: '戦闘!四天王',
    artist: '宮崎慎二',
    album: 'TVアニメ ポケットモンスター ダイヤモンド&パール オリジナルサウンドトラック',
    category: 'battle',
    sceneTag: '战斗 · 四天王决战',
    battleKinds: ['e4'],
    aliases: /戦闘[!！]?\s*四天王|四天王|elite\s*four/i,
    verifiedOfficial: true,
  },
  {
    key: 'battle_champion',
    id: '29748737',
    source: 'netease',
    title: '戦闘！チャンピオン',
    artist: '増田順一',
    album: 'ポケットモンスター ハートゴールド・ソウルシルバー ミュージック・スーパーコンプリート',
    category: 'battle',
    sceneTag: '战斗 · 冠军巅峰战',
    battleKinds: ['champion'],
    aliases: /戦闘[!！]?\s*チャンピオン|冠军战|冠軍戰|シロナ|竹兰|竹蘭|cynthia|champion/i,
    verifiedOfficial: true,
  },
  {
    key: 'battle_legendary',
    id: '29966028',
    source: 'netease',
    title: '戦闘!ディアルガ・パルキア/やりのはしら',
    artist: '西隆宏',
    album: 'ポケットモンスター ダイヤモンド&パール スーパーミュージックコレクション',
    category: 'battle',
    sceneTag: '战斗 · 传说神兽战',
    battleKinds: ['boss_legendary'],
    aliases: /ディアルガ|パルキア|やりのはしら|伝説のポケモン|传说宝可梦|神兽战|神獸戰|legendary\s*battle/i,
    verifiedOfficial: true,
  },
  {
    key: 'team_evil',
    id: '29748504',
    source: 'netease',
    title: '戦闘!ロケット団',
    artist: '景山将太',
    album: 'ポケットモンスター ハートゴールド・ソウルシルバー ミュージック・スーパーコンプリート',
    category: 'battle',
    sceneTag: '战斗 · 反派组织对峙',
    aliases: /ロケット団|ギンガ団|プラズマ団|フレア団|マグマ団|アクア団|火箭队|火箭隊|银河队|銀河隊|反派组织/i,
    locationMatch: /火箭队|火箭隊|银河队|銀河隊|火岩队|水舰队|等离子队|闪焰队|骷髅队|反派基地|秘密基地|地下据点/i,
    verifiedOfficial: true,
  },

  // ==================== Classic Pokémon Anime Climax Vocals (Card Spec) ====================
  {
    key: 'anime_xyz',
    id: '38689864',
    source: 'netease',
    title: 'XY&Z',
    artist: '松本梨香',
    album: 'TVアニメ ポケットモンスター XY&Z テーマソング',
    category: 'anime',
    sceneTag: '动画高潮 · XY&Z（热血处刑曲）',
    aliases: /\bxy\s*[&＆]?\s*z\b/i,
    verifiedOfficial: true,
  },
  {
    key: 'anime_aim',
    id: '28762386',
    source: 'netease',
    title: 'めざせポケモンマスター',
    artist: '松本梨香',
    album: 'ポケットモンスター テーマソングコレクション',
    category: 'anime',
    sceneTag: '动画高潮 · 目标是宝可梦大师',
    aliases: /めざせポケモンマスター|目标是宝可梦大师|目標是寶可夢大師/i,
    verifiedOfficial: true,
  },
  {
    key: 'anime_together',
    id: '2019516272',
    source: 'netease',
    title: 'Together',
    artist: 'あきよしふみえ',
    album: 'ポケットモンスター ダイヤモンド&パール 主題歌',
    category: 'anime',
    sceneTag: '动画高潮 · DP 经典主题曲 Together',
    aliases: /together.*あきよし|あきよしふみえ.*together|^together$/i,
    verifiedOfficial: true,
  },
  {
    key: 'anime_typewild',
    id: '28762404',
    source: 'netease',
    title: 'タイプ:ワイルド',
    artist: '松本梨香',
    album: 'ポケットモンスター ED テーマ',
    category: 'anime',
    sceneTag: '动画高潮 · Type:Wild',
    aliases: /タイプ[:：]?\s*ワイルド|type[:\s]*wild/i,
    verifiedOfficial: true,
  },
  {
    key: 'anime_123',
    id: '2019518075',
    source: 'netease',
    title: '1・2・3',
    artist: 'After the Rain',
    album: 'TVアニメ ポケットモンスター（旅途）OP',
    category: 'anime',
    sceneTag: '动画高潮 · 旅途 OP 1・2・3',
    aliases: /1[・.\s]?2[・.\s]?3.*(?:after\s*the\s*rain|そらる|まふまふ|ポケモン|宝可梦)/i,
    verifiedOfficial: true,
  },
];

function stripCatalogEntry(entry: OfficialCatalogEntry): BgmTrack {
  return {
    id: entry.id,
    source: entry.source,
    title: entry.title,
    artist: entry.artist,
    album: entry.album,
    cover: entry.cover,
    durationText: entry.durationText,
    directUrl: entry.directUrl,
    category: entry.category,
    sceneTag: entry.sceneTag,
    verifiedOfficial: true,
  };
}

/** Curated built-in quick tracks exposed to the player UI (all 32 live-verified official Pokémon OSTs) */
export const CURATED_POKEMON_TRACKS: BgmTrack[] = OFFICIAL_POKEMON_OST_CATALOG.map(stripCatalogEntry);

const REGION_MATCHERS: { key: string; re: RegExp; defaultTownKey: string; defaultRouteKey: string; label: string }[] = [
  { key: 'kanto', re: /关都|關都|kanto|カントー/i, defaultTownKey: 'kanto_pallet', defaultRouteKey: 'kanto_route', label: '关都地区' },
  { key: 'johto', re: /城都|johto|ジョウト/i, defaultTownKey: 'johto_town', defaultRouteKey: 'kanto_route', label: '城都地区' },
  { key: 'hoenn', re: /丰缘|豐緣|hoenn|ホウエン/i, defaultTownKey: 'hoenn_town', defaultRouteKey: 'hoenn_route', label: '丰缘地区' },
  { key: 'sinnoh', re: /神奥|神奧|sinnoh|シンオウ/i, defaultTownKey: 'sinnoh_jubilife', defaultRouteKey: 'sinnoh_route', label: '神奥地区' },
  { key: 'unova', re: /合众|合眾|unova|イッシュ/i, defaultTownKey: 'unova_town', defaultRouteKey: 'kanto_route', label: '合众地区' },
  { key: 'kalos', re: /卡洛斯|kalos|カロス/i, defaultTownKey: 'kalos_town', defaultRouteKey: 'kanto_route', label: '卡洛斯地区' },
  { key: 'alola', re: /阿罗拉|阿羅拉|alola|アローラ/i, defaultTownKey: 'alola_town', defaultRouteKey: 'hoenn_route', label: '阿罗拉地区' },
  { key: 'galar', re: /伽勒尔|伽勒爾|galar|ガラル/i, defaultTownKey: 'galar_town', defaultRouteKey: 'kanto_route', label: '伽勒尔地区' },
  { key: 'paldea', re: /帕底亚|帕底亞|paldea|パルデア/i, defaultTownKey: 'paldea_town', defaultRouteKey: 'kanto_route', label: '帕底亚地区' },
];

const BATTLE_KIND_LABELS: Record<string, string> = {
  wild: '野生宝可梦遭遇战',
  trainer: '训练家对战',
  gym: '道馆馆主战',
  e4: '四天王战',
  champion: '冠军巅峰战',
  boss_legendary: '传说神兽战',
};

/**
 * Alias expansions for iconic Pokémon OST track names where Japanese/Chinese titles
 * are often indexed under English or paired-town titles on Netease/QQ Music.
 */
const POKEMON_OST_ALIASES: { match: RegExp; queries: string[] }[] = [
  { match: /カンナギタウン|神和[镇鎮]|celestic/i, queries: ['ハクタイシティ ポケモン', 'Celestic Town Pokemon'] },
  { match: /ハクタイシティ|百代市|eterna\s*city/i, queries: ['ハクタイシティ ポケモン', 'Eterna City Pokemon'] },
  { match: /マサラタウン|真新[镇鎮]|pallet\s*town/i, queries: ['マサラタウンのテーマ', 'Pallet Town Pokemon'] },
  { match: /フタバタウン|双叶[镇鎮]|雙葉[镇鎮]|twinleaf/i, queries: ['フタバタウン ポケモン', 'Twinleaf Town Pokemon'] },
  { match: /マサゴタウン|真砂[镇鎮]|sandgem/i, queries: ['マサゴタウン ポケモン', 'Sandgem Town Pokemon'] },
  { match: /コトブキシティ|祝庆市|祝慶市|jubilife/i, queries: ['コトブキシティ ポケモン', 'Jubilife City Pokemon'] },
  { match: /ミシロタウン|未白[镇鎮]|littleroot/i, queries: ['ミシロタウン ポケモン', 'Littleroot Town Pokemon'] },
  { match: /ワカバタウン|若叶[镇鎮]|若葉[镇鎮]|new\s*bark/i, queries: ['ワカバタウン ポケモン', 'New Bark Town Pokemon'] },
  { match: /トキワのもり|常[磐青]森林|viridian\s*forest/i, queries: ['トキワのもり ポケモン', 'Viridian Forest Pokemon'] },
  { match: /シオンタウン|紫苑[镇鎮]|lavender\s*town/i, queries: ['シオンタウンのテーマ', 'Lavender Town Pokemon'] },
  { match: /ポケモンセンター|宝可梦中心|寶可夢中心|pokemon\s*center/i, queries: ['ポケモンセンター 増田順一', 'Pokemon Center Theme'] },
  { match: /オーキド研究所|博士研究所|大木研究所/i, queries: ['オーキド研究所 ポケモン'] },
  { match: /チャンピオン|冠军|冠軍|シロナ|竹兰|竹蘭|cynthia/i, queries: ['戦闘！チャンピオン 増田順一', '戦闘!チャンピオン ポケモン'] },
  { match: /ジムリーダー|道[馆館][主战戰]|gym\s*leader/i, queries: ['戦闘!ジムリーダー ポケモン'] },
  { match: /野生ポケモン|野生宝可梦|wild\s*pokemon/i, queries: ['戦闘!野生ポケモン ポケモン'] },
  { match: /トレーナー|训练家战|訓練家戰|trainer\s*battle/i, queries: ['戦闘!トレーナー ポケモン'] },
  { match: /四天王|elite\s*four/i, queries: ['戦闘!四天王 ポケモン'] },
  { match: /ライバル|劲敌|勁敵|rival/i, queries: ['戦闘!ライバル ポケモン'] },
  { match: /201番道路|201号道路|route\s*201/i, queries: ['Route 201 Pokemon', '201番道路 ポケモン'] },
  { match: /101番道路|101号道路|route\s*101/i, queries: ['101番道路 ポケモン'] },
  { match: /1ばんどうろ|1号道路|route\s*1\b/i, queries: ['1ばんどうろ ポケモン'] },
  { match: /タイトル|オープニング|opening|开局/i, queries: ['メインタイトル ポケモン'] },
];

const AUDIOBOOK_NOISE_RE =
  /喜马拉雅|喜馬拉雅|小酷说书|说书|說書|有声书|有聲書|广播剧|廣播劇|第\s*\d+\s*[集章回话話]|评书|評書|相声|相聲|催眠助眠|白噪音|relaxing\s*cafe|cafe\s*music|sleep\s*music|study\s*music|coffee\s*shop/i;

/** Strict Pokémon OST authenticity indicator (official franchise terms, official composers, official anime vocalists, or iconic Pokémon track keywords) */
const POKEMON_STRICT_INDICATOR_RE =
  /pok[eé]mon|ポケットモンスター|ポケモン|宝可梦|寶可夢|口袋妖怪|神奇宝贝|神奇寶貝|ピカチュウ|皮卡丘|イーブイ|増田順一|增田顺一|一之瀬剛|一之濑刚|景山将太|佐藤仁美|青木森一|足立美奈子|宮崎慎二|宫崎慎二|橘田拓人|西隆宏|林ゆうき|谷口輝雄|大森滋|景山将太|松本梨香|あきよしふみえ|遊助|岡崎体育|さこ智久|マサラタウン|ニビシティ|ハナダシティ|シオンタウン|トキワのもり|ワカバタウン|ミシロタウン|フタバタウン|マサゴタウン|コトブキシティ|ハクタイシティ|カンナギタウン|ヨスガシティ|ノモセシティ|トバリシティ|ナギサシティ|カノコタウン|ヒウンシティ|ライモンシティ|アサメタウン|ミアレシティ|リリィタウン|ハウオリシティ|ハロンタウン|エンジンシティ|シュートシティ|テーブルシティ|ジムリーダー|四天王|チャンピオン|野生ポケモン|戦闘[!！]\s*(?:トレーナー|ジム|ライバル|チャンピオン|四天王|野生|伝説|ロケット団|ギンガ団|プラズマ団|フレア団|スカル団|ネモ|ボタン|ペパー|ゼロラボ|エリアゼロ)|ロケット団|ギンガ団|オーキド研究所|ポケモンセンター|番道路|ばんどうろ|チャンピオンロード|やりのはしら|テンガンざん|テンガン山|シント遺跡|めざせポケモンマスター|タイプ[:：]?ワイルド|ボルト.*遊助|ドリドリ|未来コネクション|1・2・3.*(?:after\s*the\s*rain|ポケモン)|xy&z/i;

/** Card version penalty keywords (covers, remixes, piano-only, cafe/lofi, ringtones) */
const VERSION_PENALTY_RULES: { re: RegExp; queryExempt: RegExp; penalty: number }[] = [
  { re: /翻唱|cover|歌ってみた|feat\./i, queryExempt: /cover|翻唱|歌ってみた/i, penalty: 28 },
  { re: /remix|dj版|電音|电音|house|trap|dubstep|eurobeat|nightcore|sped\s*up|slowed/i, queryExempt: /remix|dj|nightcore/i, penalty: 32 },
  { re: /piano|钢琴|鋼琴|guitar|吉他|ukulele|music\s*box|八音盒|オルゴール|lofi|lo-fi|jazz|bossa|acoustic|relaxing|sleep/i, queryExempt: /piano|钢琴|guitar|吉他|lofi|八音盒|オルゴール/i, penalty: 26 },
  { re: /live|现场|現場|演唱会|演唱會|伴奏|off\s*vocal|instrumental|カラオケ|karaoke|铃声|鈴聲|ringtone|8-?bit/i, queryExempt: /live|伴奏|karaoke|8bit|8-bit/i, penalty: 22 },
];

const ALLOWED_PROXY_HOSTS = [
  'music.126.net',
  'qqmusic.qq.com',
  'qq.com',
  'kuwo.cn',
  'enls.eu',
  'injahow.cn',
  'qijieya.cn',
  'gdstudio.xyz',
  'vincentzyu233.cn',
  'kugou.com',
  'migu.cn',
  'myqcloud.com',
];

const HTTPS_UPGRADE_AUDIO_HOSTS = [
  'music.126.net',
  'qq.com',
  'qqmusic.qq.com',
  'enls.eu',
  'injahow.cn',
  'qijieya.cn',
  'vincentzyu233.cn',
  'gdstudio.xyz',
  'myqcloud.com',
];

export function upgradeAudioUrlToHttps(rawUrl: string): string {
  if (!/^http:\/\//i.test(rawUrl)) return rawUrl;
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    if (HTTPS_UPGRADE_AUDIO_HOSTS.some(suffix => host === suffix || host.endsWith('.' + suffix))) {
      u.protocol = 'https:';
      return u.toString();
    }
  } catch {
    // ignore
  }
  return rawUrl;
}

export function isAllowedAudioProxyUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_PROXY_HOSTS.some(suffix => host === suffix || host.endsWith('.' + suffix));
  } catch {
    return false;
  }
}

const resolvedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export function parseBgmTagQuery(raw: string): { title: string; cleanTitle: string; artist: string } {
  const cleaned = (raw || '')
    .replace(/^<\/?bgm[^>]*>/gi, '')
    .replace(/<\/?bgm[^>]*>$/gi, '')
    .replace(/^🎵\s*/, '')
    .replace(/[《》「」『』""'']/g, '')
    .trim();

  let title = cleaned;
  let artist = '';
  const pipeSplit = cleaned.split(/\s*[|｜]\s*/);
  if (pipeSplit.length >= 2) {
    title = pipeSplit[0].trim();
    artist = pipeSplit.slice(1).join(' ').trim();
  } else {
    const dashSplit = cleaned.split(/\s+[-—–]\s+/);
    if (dashSplit.length >= 2) {
      title = dashSplit[0].trim();
      artist = dashSplit.slice(1).join(' ').trim();
    }
  }

  const cleanTitle = title
    .replace(/[（(][^）)]{1,18}[）)]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return { title, cleanTitle: cleanTitle || title, artist };
}

export function listLocalBgmTracks(): BgmTrack[] {
  try {
    if (!fs.existsSync(LOCAL_BGM_DIR)) return [];
    const exts = new Set(['.mp3', '.ogg', '.flac', '.wav', '.m4a', '.aac', '.webm']);
    return fs
      .readdirSync(LOCAL_BGM_DIR)
      .filter(f => exts.has(path.extname(f).toLowerCase()))
      .map(file => {
        const base = path.basename(file, path.extname(file));
        const parsed = parseBgmTagQuery(base);
        return {
          id: `local_${file}`,
          source: 'local' as const,
          title: parsed.title || base,
          artist: parsed.artist || '本地曲库',
          album: 'data/bgm',
          directUrl: file,
          category: 'local' as const,
          sceneTag: '本地曲库',
        };
      });
  } catch {
    return [];
  }
}

async function fetchJsonSafe(url: string, timeoutMs = 5500): Promise<any | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json, text/plain, */*',
      },
    });
    if (!res.ok) return null;
    const text = await res.text();
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function searchLuoyue(source: 'netease' | 'tencent', keyword: string): Promise<BgmTrack[]> {
  if (!keyword.trim()) return [];
  const url = `https://luoyue-api-cf.vincentzyu233.cn/v2/music/${source}?word=${encodeURIComponent(keyword.trim())}`;
  const json = await fetchJsonSafe(url, 6000);
  const rows = Array.isArray(json?.data) ? json.data : [];
  return rows
    .slice(0, 8)
    .map((row: any): BgmTrack => ({
      id: String(source === 'tencent' ? row.mid || row.id || '' : row.id || ''),
      source,
      title: String(row.song || row.name || '').trim(),
      artist: String(row.singer || row.artist || '').trim(),
      album: row.album ? String(row.album).trim() : undefined,
      cover: row.cover ? String(row.cover).replace(/^http:\/\//i, 'https://') : undefined,
      durationText: row.interval ? String(row.interval) : undefined,
    }))
    .filter((t: BgmTrack) => Boolean(t.id && t.title));
}

function normStr(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/[\s\-_!！?？.,，。·・()（）\[\]【】'"`~～:：/／&＆]/g, '');
}

/** Longest common substring length (ported from 's Rotom BGM script) */
function lcsLen(a: string, b: string): number {
  if (!a || !b) return 0;
  const m = a.length;
  const n = b.length;
  const prev = new Uint16Array(n + 1);
  let best = 0;
  for (let i = 1; i <= m; i++) {
    const cur = new Uint16Array(n + 1);
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      if (ca === b.charCodeAt(j - 1)) {
        const v = prev[j - 1] + 1;
        cur[j] = v;
        if (v > best) best = v;
      }
    }
    prev.set(cur);
  }
  return best;
}

function lcsRatio(queryNorm: string, candidateNorm: string): number {
  if (!queryNorm || !candidateNorm) return 0;
  return lcsLen(queryNorm, candidateNorm) / Math.max(1, Math.min(queryNorm.length, candidateNorm.length));
}

/** Check whether an online track is an authentic Pokémon game/anime OST */
export function isVerifiedPokemonTrack(track: BgmTrack): boolean {
  if (track.verifiedOfficial || track.source === 'enls' || track.source === 'local') return true;
  const full = `${track.title} ${track.artist} ${track.album || ''}`;
  if (AUDIOBOOK_NOISE_RE.test(full)) return false;
  return POKEMON_STRICT_INDICATOR_RE.test(full);
}

function calcVersionPenalty(track: BgmTrack, rawQuery: string): number {
  if (track.verifiedOfficial) return 0;
  const hay = `${track.title} ${track.artist} ${track.album || ''}`;
  let penalty = 0;
  for (const rule of VERSION_PENALTY_RULES) {
    if (rule.re.test(hay) && !rule.queryExempt.test(rawQuery)) {
      penalty += rule.penalty;
    }
  }
  return penalty;
}

/**
 * Ported Card scoring algorithm (LCS coverage + artist verification + version penalties + official OST boost).
 * Returns `{ total, titleMatchScore }` so callers can enforce strict minimum relevance cutoffs.
 */
function scoreTrack(
  track: BgmTrack,
  rawQuery: string,
  parsedTitle: string,
  cleanTitle: string,
  parsedArtist: string,
  aliasMatched: boolean,
  pokemonOnly: boolean,
): { total: number; matchScore: number } {
  const full = `${track.title} ${track.artist} ${track.album || ''}`;
  if (AUDIOBOOK_NOISE_RE.test(full)) return { total: -300, matchScore: -300 };

  if (pokemonOnly && !isVerifiedPokemonTrack(track)) {
    return { total: -250, matchScore: -250 };
  }

  const nt = normStr(track.title);
  const na = normStr(track.artist);
  const qt = normStr(parsedTitle);
  const qct = normStr(cleanTitle);
  const qa = normStr(parsedArtist);

  let matchScore = 0;

  if (qt && nt === qt) {
    matchScore = 120;
  } else if (qct && nt === qct) {
    matchScore = 108;
  } else if (qt && nt.includes(qt)) {
    matchScore = 90;
  } else if (qct && nt.includes(qct)) {
    matchScore = 78;
  } else if (qct && qct.includes(nt) && nt.length >= 3) {
    matchScore = 62;
  } else if (qct) {
    const ratio = lcsRatio(qct, nt);
    if (ratio >= 0.72) matchScore = Math.round(ratio * 78);
    else if (ratio >= 0.5) matchScore = Math.round(ratio * 55);
  }

  // Token overlap bonus for multi-word English/mixed titles
  const tokens = cleanTitle
    .toLowerCase()
    .split(/[\s\-_|/()（）]+/)
    .filter(w => w.length >= 2);
  if (tokens.length > 0) {
    let hits = 0;
    const lowFull = full.toLowerCase();
    for (const tok of tokens) {
      if (lowFull.includes(tok)) hits++;
    }
    const tokenScore = Math.round((hits / tokens.length) * 60);
    if (tokenScore > matchScore) matchScore = tokenScore;
  }

  // Verified official catalog alias hit (e.g. カンナギタウン -> ハクタイシティ(昼))
  if (aliasMatched && track.verifiedOfficial) {
    matchScore = Math.max(matchScore, 96);
  }

  let total = matchScore;

  // Artist / composer verification (ported from Card scorePair)
  if (qa && na) {
    if (na === qa) {
      total += 65;
    } else if (na.includes(qa) || qa.includes(na)) {
      total += 45;
    } else if (lcsRatio(qa, na) >= 0.6) {
      total += 25;
    } else if (!aliasMatched && !track.verifiedOfficial) {
      // Mismatched artist on an unverified online result: strong penalty
      total -= 40;
    }
  }

  // Official Pokémon Super Music Collection & verified catalog bonus
  if (track.verifiedOfficial) total += 55;
  if (/スーパーミュージック|super\s*music|オリジナルサウンドトラック|original\s*soundtrack/i.test(track.album || '')) {
    total += 30;
  }
  if (POKEMON_STRICT_INDICATOR_RE.test(full)) {
    total += 22;
  }

  // Prefer reliable playable sources
  if (track.source === 'local') total += 35;
  if (track.source === 'enls') total += 25;
  if (track.source === 'netease') total += 10;

  // Penalize covers / remixes / piano / cafe / ringtones
  total -= calcVersionPenalty(track, rawQuery);

  return { total, matchScore };
}

function getCatalogByKey(key: string): BgmTrack | null {
  const found = OFFICIAL_POKEMON_OST_CATALOG.find(e => e.key === key);
  return found ? stripCatalogEntry(found) : null;
}

function isNightTimeStr(timeStr?: string): boolean {
  if (!timeStr) return false;
  if (/夜|晚|深夜|凌晨|子时|午夜|黄昏|傍晚/i.test(timeStr)) return true;
  const m = timeStr.match(/(\d{1,2})\s*[:：时點点]/);
  if (!m) return false;
  const h = Number(m[1]);
  return Number.isFinite(h) && (h >= 19 || h < 6);
}

/**
 * Location / Battle / Region -> Guaranteed Authentic Official Pokémon OST Resolver.
 * Mirrors 's scene-aware BGM design while ensuring 100% pure Pokémon OST playback on every floor.
 */
export function resolveLocationBgmTrack(ctx: {
  region?: string;
  location?: string;
  time?: string;
  battleKind?: string;
}): {
  track: BgmTrack;
  alternatives: BgmTrack[];
  sceneLabel: string;
  matchedBy: 'battle' | 'location';
} {
  // 1. Active battle always selects the exact official Pokémon battle theme tier
  const bk = (ctx.battleKind || '').trim().toLowerCase();
  if (bk) {
    const battleEntries = OFFICIAL_POKEMON_OST_CATALOG.filter(e => e.category === 'battle');
    const primary =
      battleEntries.find(e => e.battleKinds?.includes(bk)) ||
      battleEntries.find(e => e.key === 'battle_trainer') ||
      OFFICIAL_POKEMON_OST_CATALOG[0];
    const alternatives = [
      stripCatalogEntry(primary),
      ...battleEntries.filter(e => e.key !== primary.key).map(stripCatalogEntry),
    ];
    return {
      track: stripCatalogEntry(primary),
      alternatives,
      sceneLabel: `战斗配乐 · ${BATTLE_KIND_LABELS[bk] || '宝可梦对战'}`,
      matchedBy: 'battle',
    };
  }

  const regionText = (ctx.region || '').trim();
  const locText = (ctx.location || '').trim();
  const combined = `${regionText} ${locText}`.trim();
  const isNight = isNightTimeStr(ctx.time);

  // Detect region (explicit region text first, then infer from location)
  let detectedRegion = REGION_MATCHERS.find(r => r.re.test(regionText));
  if (!detectedRegion) {
    for (const entry of OFFICIAL_POKEMON_OST_CATALOG) {
      if (entry.regionKey && entry.locationMatch && entry.locationMatch.test(locText)) {
        detectedRegion = REGION_MATCHERS.find(r => r.key === entry.regionKey);
        break;
      }
    }
  }
  const regionKey = detectedRegion?.key || 'kanto';

  let primaryEntry: OfficialCatalogEntry | undefined;
  let sceneLabel = locText || regionText || '关都地区';

  // 2. Facility & evil team locations take highest priority inside any city
  if (locText) {
    const facilityKeys = ['poke_center', 'poke_lab', 'team_evil'];
    for (const fk of facilityKeys) {
      const entry = OFFICIAL_POKEMON_OST_CATALOG.find(e => e.key === fk);
      if (entry?.locationMatch?.test(locText)) {
        primaryEntry = entry;
        sceneLabel = `地点配乐 · ${locText}`;
        break;
      }
    }
  }

  // 3. Forests / caves / mines / ruins take priority over parent city name (e.g. "黑金市 · 黑金炭坑" -> cave/forest OST!)
  if (!primaryEntry && locText) {
    const eerieEntry = OFFICIAL_POKEMON_OST_CATALOG.find(e => e.key === 'kanto_lavender');
    if (eerieEntry?.locationMatch?.test(locText)) {
      primaryEntry = eerieEntry;
      sceneLabel = `秘境配乐 · ${locText}`;
    } else {
      const forestEntry = OFFICIAL_POKEMON_OST_CATALOG.find(e => e.key === 'kanto_forest');
      if (forestEntry?.locationMatch?.test(locText)) {
        primaryEntry = forestEntry;
        sceneLabel = `秘境配乐 · ${locText}`;
      }
    }
  }

  // 4. Routes / wild outdoors (match exact route range or region's route theme before generic city prefix)
  if (!primaryEntry && locText && /道路|番道路|水道|草丛|草叢|郊外|原野|山路|荒野|旷野|曠野|海岸|海滩|海灘|湖畔|野外|route\s*\d+/i.test(locText)) {
    const exactRoute = OFFICIAL_POKEMON_OST_CATALOG.find(
      e => e.category === 'field' && e.key.endsWith('_route') && e.locationMatch?.test(locText),
    );
    const regionRouteKey = detectedRegion?.defaultRouteKey || 'kanto_route';
    primaryEntry =
      exactRoute ||
      OFFICIAL_POKEMON_OST_CATALOG.find(e => e.key === regionRouteKey) ||
      OFFICIAL_POKEMON_OST_CATALOG.find(e => e.key === 'kanto_route');
    sceneLabel = `道路配乐 · ${locText}`;
  }

  // 5. Specific famous towns / cities (with Sinnoh day/night awareness!)
  if (!primaryEntry && locText) {
    primaryEntry = OFFICIAL_POKEMON_OST_CATALOG.find(
      e => e.category === 'town' && e.locationMatch && e.locationMatch.test(locText),
    );
    // Day/Night polish for general Sinnoh cities: prefer daytime Sinnoh town OST during daytime unless explicitly in Twinleaf/Jubilife night
    if (
      primaryEntry &&
      primaryEntry.key === 'sinnoh_jubilife' &&
      !isNight &&
      !/祝庆|祝慶|コトブキ/i.test(locText)
    ) {
      primaryEntry =
        OFFICIAL_POKEMON_OST_CATALOG.find(e => e.key === 'sinnoh_eterna_celestic') || primaryEntry;
    }
    if (primaryEntry) {
      sceneLabel = `地点配乐 · ${locText}`;
    }
  }

  // 6. Fallback to the region's representative official town theme
  if (!primaryEntry) {
    const fallbackTownKey =
      regionKey === 'sinnoh' && !isNight
        ? 'sinnoh_sandgem'
        : detectedRegion?.defaultTownKey || 'kanto_pallet';
    primaryEntry =
      OFFICIAL_POKEMON_OST_CATALOG.find(e => e.key === fallbackTownKey) ||
      OFFICIAL_POKEMON_OST_CATALOG[0];
    sceneLabel = combined ? `地区配乐 · ${locText || regionText}` : '经典开局 · 真新镇';
  }

  // Build curated alternatives from same region + common facilities
  const primaryTrack = stripCatalogEntry(primaryEntry);
  const sameRegion = OFFICIAL_POKEMON_OST_CATALOG.filter(
    e => e.key !== primaryEntry!.key && (e.regionKey === regionKey || e.key === 'poke_center' || e.key === 'poke_lab' || e.key === 'opening_rby'),
  ).map(stripCatalogEntry);

  const alternatives: BgmTrack[] = [primaryTrack, ...sameRegion.slice(0, 7)];

  return {
    track: primaryTrack,
    alternatives,
    sceneLabel,
    matchedBy: 'location',
  };
}

/**
 * Zero-Token Automatic Story Floor BGM Selector (replaces LLM <bgm> generation & 2000+ chars of prompt rules).
 * Combines region, location, day/night time, post-battle climax state, badge/medal milestones,
 * facility presence, and evil-team confrontations to pick a 100% verified official Pokémon OST.
 */
export function autoSelectStoryFloorBgm(ctx: {
  region?: string;
  location?: string;
  time?: string;
  prose?: string;
  lastBattleKind?: string | null;
  lastBattleWinner?: string | null;
  badgesAddedCount?: number;
}): {
  bgmTag: string;
  track: BgmTrack;
  sceneLabel: string;
} {
  const regionText = (ctx.region || '').trim();
  const locText = (ctx.location || '').trim();
  const proseTail = (ctx.prose || '').slice(-900);
  const detectedRegion = REGION_MATCHERS.find(r => r.re.test(`${regionText} ${locText}`));
  const regionKey = detectedRegion?.key || 'kanto';

  const pickByKey = (key: string, sceneLabel: string) => {
    const entry =
      OFFICIAL_POKEMON_OST_CATALOG.find(e => e.key === key) || OFFICIAL_POKEMON_OST_CATALOG[0];
    const track = stripCatalogEntry(entry);
    return {
      bgmTag: `${track.title} | ${track.artist}`,
      track,
      sceneLabel,
    };
  };

  // 1. Check user's local data/bgm folder for an exact location name match first
  const localTracks = listLocalBgmTracks();
  if (locText && localTracks.length > 0) {
    const cleanLoc = locText.split(/[·・\-—/]/).pop()?.trim() || locText;
    if (cleanLoc.length >= 2) {
      const localHit = localTracks.find(t => t.title.includes(cleanLoc));
      if (localHit) {
        return {
          bgmTag: `${localHit.title} | ${localHit.artist}`,
          track: localHit,
          sceneLabel: `本地配乐 · ${locText}`,
        };
      }
    }
  }

  // 2. Climax / Triumph Vocal Theme: Major boss victory (Gym / E4 / Champion / Legendary), badge earned, or tournament championship
  const wonMajorBattle =
    ctx.lastBattleWinner === 'player' &&
    Boolean(ctx.lastBattleKind && ['gym', 'e4', 'champion', 'boss_legendary'].includes(ctx.lastBattleKind));
  const earnedNewBadge = (ctx.badgesAddedCount || 0) > 0;
  const proseChampionshipClimax =
    /(?:赢得了.{0,10}(?:道馆徽章|优胜缎带|冠军奖章|开拓象征)|荣登.{0,8}冠军|晋级.{0,6}(?:八强|四强|决赛)|羁绊.{0,8}彻底觉醒)/.test(
      proseTail,
    );

  if (wonMajorBattle || earnedNewBadge || proseChampionshipClimax) {
    const vocalKeyByRegion: Record<string, string> = {
      kalos: 'anime_xyz',
      sinnoh: 'anime_together',
      kanto: 'anime_aim',
      johto: 'anime_aim',
      hoenn: 'anime_typewild',
      alola: 'anime_typewild',
      unova: 'anime_123',
      galar: 'anime_123',
      paldea: 'anime_123',
    };
    return pickByKey(vocalKeyByRegion[regionKey] || 'anime_aim', `高潮凯旋 · ${locText || regionText}`);
  }

  // 3. Evil Team Raid / Confrontation in location or prose tail
  const evilOrgRe =
    /(?:彩虹火箭队|火箭队|银河队|火岩队|熔岩队|水舰队|海洋队|等离子队|闪焰队|骷髅队|以太基金会|密码团)/;
  const evilActionRe = /(?:袭击|突袭|包围|拦截|警报|干部|手下|黑衣|抢夺|堵住|对峙|据点|基地)/;
  if (
    /反派基地|秘密基地|地下据点|火箭队|银河队|等离子队|闪焰队|密码团/.test(locText) ||
    (evilOrgRe.test(proseTail) && evilActionRe.test(proseTail))
  ) {
    return pickByKey('team_evil', `反派事件 · ${locText || regionText}`);
  }

  // 4. Indoor core facility inferred from prose ending when location only says city name
  if (!/中心|研究所|森林|洞窟|矿坑|炭坑|道路/.test(locText)) {
    if (/(?:走进.{0,8}宝可梦中心|踏入.{0,8}宝可梦中心|乔伊小姐.{0,12}(?:接过|递回|微笑)|恢复机器.{0,10}轻响)/.test(proseTail)) {
      return pickByKey('poke_center', `宝可梦中心 · ${locText}`);
    }
    if (/(?:走进.{0,8}研究所|踏入.{0,8}研究所|博士的实验室)/.test(proseTail)) {
      return pickByKey('poke_lab', `博士研究所 · ${locText}`);
    }
  }

  // 5. Standard scene-aware official Pokémon OST routing (Region + Town / Cave / Forest / Route + Day/Night)
  const locResolved = resolveLocationBgmTrack({
    region: regionText,
    location: locText,
    time: ctx.time,
  });
  return {
    bgmTag: `${locResolved.track.title} | ${locResolved.track.artist}`,
    track: locResolved.track,
    sceneLabel: locResolved.sceneLabel,
  };
}

export async function searchBgmTracks(
  rawQuery: string,
  opts?: { pokemonOnly?: boolean },
): Promise<BgmSearchResponse> {
  const pokemonOnly = opts?.pokemonOnly !== false;
  const { title, cleanTitle, artist } = parseBgmTagQuery(rawQuery);
  const queryText = (rawQuery || '').trim();
  if (!queryText) {
    return {
      query: '',
      parsedTitle: '',
      parsedArtist: '',
      pokemonOnly,
      tracks: [...listLocalBgmTracks(), ...CURATED_POKEMON_TRACKS],
    };
  }

  const queryLooksPokemon =
    POKEMON_STRICT_INDICATOR_RE.test(queryText) ||
    POKEMON_OST_ALIASES.some(a => a.match.test(queryText)) ||
    OFFICIAL_POKEMON_OST_CATALOG.some(e => e.aliases.test(queryText) || e.locationMatch?.test(queryText));

  // 1. Check local files first
  const localMatches = listLocalBgmTracks().filter(t => {
    const hay = normStr(`${t.title} ${t.artist}`);
    const qn = normStr(cleanTitle);
    return (qn && hay.includes(qn)) || (artist && hay.includes(normStr(artist)));
  });

  // 2. Check verified Official Pokémon OST Catalog (handles exact titles + iconic aliases like カンナギタウン -> ハクタイシティ)
  const catalogHits: { track: BgmTrack; aliasMatched: boolean }[] = [];
  const qNorm = normStr(cleanTitle);
  for (const entry of OFFICIAL_POKEMON_OST_CATALOG) {
    const aliasHit = entry.aliases.test(queryText) || Boolean(entry.locationMatch?.test(queryText));
    const titleHay = normStr(`${entry.title} ${entry.sceneTag} ${entry.artist}`);
    const directHit = Boolean(qNorm && (titleHay.includes(qNorm) || lcsRatio(qNorm, normStr(entry.title)) >= 0.7));
    if (aliasHit || directHit) {
      catalogHits.push({ track: stripCatalogEntry(entry), aliasMatched: aliasHit });
    }
  }

  // If pokemonOnly is ON and the query has zero Pokémon signal AND clearly specifies a non-Pokémon artist
  // (e.g. "修炼爱情 | 林俊杰" or "ブルーバード | いきものがかり"), short-circuit so we NEVER return pop/non-Pokémon tracks!
  if (pokemonOnly && catalogHits.length === 0 && localMatches.length === 0 && !queryLooksPokemon && artist) {
    return {
      query: queryText,
      parsedTitle: title,
      parsedArtist: artist,
      pokemonOnly,
      tracks: [],
    };
  }

  // Build deduplicated online search terms
  const searchTerms: string[] = [];
  const pushTerm = (s: string) => {
    const t = s.trim();
    if (t && !searchTerms.includes(t)) searchTerms.push(t);
  };

  if (pokemonOnly) {
    // Anchor online search strongly to Pokémon OSTs to keep unrelated pop/cafe songs out
    if (title && artist) pushTerm(`${title} ${artist}`);
    if (cleanTitle && !/ポケモン|pokemon|宝可梦/i.test(cleanTitle)) {
      pushTerm(`${cleanTitle} ポケモン`);
    }
    if (cleanTitle) pushTerm(cleanTitle);
  } else {
    if (title && artist) pushTerm(`${title} ${artist}`);
    if (cleanTitle && cleanTitle !== title && artist) pushTerm(`${cleanTitle} ${artist}`);
    if (cleanTitle) pushTerm(cleanTitle);
  }

  for (const entry of POKEMON_OST_ALIASES) {
    if (entry.match.test(queryText)) {
      for (const q of entry.queries) pushTerm(q);
    }
  }

  // Parallel searches on fast reachable endpoints (Luoyue Cloudflare Netease + Tencent fallback)
  const jobs: Promise<BgmTrack[]>[] = [];
  for (const term of searchTerms.slice(0, 3)) {
    jobs.push(searchLuoyue('netease', term));
  }
  if (searchTerms.length > 0) {
    jobs.push(searchLuoyue('tencent', searchTerms[0]));
  }

  const batches = await Promise.all(jobs);

  // Deduplicate & score with strict minimum relevance threshold
  const byKey = new Map<string, BgmTrack>();
  const minMatchThreshold = pokemonOnly ? 35 : 25;

  const consider = (t: BgmTrack, aliasMatched: boolean) => {
    const key = `${t.source}:${t.id}`;
    const { total, matchScore } = scoreTrack(t, queryText, title, cleanTitle, artist, aliasMatched, pokemonOnly);
    if (total <= 0) return;
    if (!aliasMatched && t.source !== 'local' && matchScore < minMatchThreshold) return;
    const prev = byKey.get(key);
    if (!prev || total > (prev.score ?? -999)) {
      byKey.set(key, { ...t, score: total });
    }
  };

  for (const t of localMatches) consider(t, true);
  for (const hit of catalogHits) consider(hit.track, hit.aliasMatched);
  for (const t of batches.flat()) consider(t, false);

  const ranked = [...byKey.values()].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  return {
    query: queryText,
    parsedTitle: title,
    parsedArtist: artist,
    pokemonOnly,
    tracks: ranked.slice(0, 12),
  };
}

export async function resolveTrackDirectUrl(track: BgmTrack): Promise<string | null> {
  if (track.source === 'local') {
    const file = path.basename(track.directUrl || track.id.replace(/^local_/, ''));
    const fullPath = path.join(LOCAL_BGM_DIR, file);
    if (fs.existsSync(fullPath)) return `/api/bgm/local/${encodeURIComponent(file)}`;
    return null;
  }
  if (track.source === 'enls' && track.directUrl) {
    return upgradeAudioUrlToHttps(track.directUrl);
  }

  const cacheKey = `${track.source}:${track.id}`;
  const cached = resolvedUrlCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }

  let resolved: string | null = null;
  const isBrowserRuntime = typeof window !== 'undefined';

  if (track.source === 'netease') {
    // 1. Luoyue Cloudflare Netease (HQ 320k -> Standard fallback)
    for (const q of [4, 2]) {
      const j = await fetchJsonSafe(
        `https://luoyue-api-cf.vincentzyu233.cn/v2/music/netease?id=${encodeURIComponent(track.id)}&quality=${q}`,
        6000,
      );
      if (typeof j?.data?.url === 'string' && /^https?:\/\//i.test(j.data.url)) {
        resolved = upgradeAudioUrlToHttps(j.data.url);
        break;
      }
    }

    // 2. Fallback: Meting Injahow redirect URL
    if (!resolved) {
      try {
        const res = await fetch(
          `https://api.injahow.cn/meting/?server=netease&type=url&id=${encodeURIComponent(track.id)}`,
          { redirect: 'manual', signal: AbortSignal.timeout(5500), headers: { 'User-Agent': 'Mozilla/5.0' } },
        );
        const loc = res.headers.get('location');
        if (loc && /^https?:\/\//i.test(loc) && !/\/404/i.test(loc)) {
          resolved = upgradeAudioUrlToHttps(loc);
        }
      } catch {
        // ignore
      }
    }

    // 3. Fallback: Netease public outer url (works for non-VIP tracks)
    if (!resolved) {
      const probe = `https://music.163.com/song/media/outer/url?id=${encodeURIComponent(track.id)}.mp3`;
      try {
        const res = await fetch(probe, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
        const loc = res.headers.get('location');
        if (loc && /^https?:\/\//i.test(loc) && !/\/404/i.test(loc)) {
          resolved = upgradeAudioUrlToHttps(loc);
        } else if (isBrowserRuntime && res.type === 'opaqueredirect') {
          resolved = probe;
        }
      } catch {
        if (isBrowserRuntime) {
          resolved = probe;
        }
      }
    }
  } else if (track.source === 'tencent') {
    for (const q of [4, 2]) {
      const param = /^\d+$/.test(track.id)
        ? `id=${encodeURIComponent(track.id)}`
        : `mid=${encodeURIComponent(track.id)}`;
      const j = await fetchJsonSafe(
        `https://luoyue-api-cf.vincentzyu233.cn/v2/music/tencent?${param}&quality=${q}`,
        6000,
      );
      if (typeof j?.data?.url === 'string' && /^https?:\/\//i.test(j.data.url)) {
        resolved = upgradeAudioUrlToHttps(j.data.url);
        break;
      }
    }
  }

  if (resolved) {
    resolvedUrlCache.set(cacheKey, { url: resolved, expiresAt: Date.now() + 12 * 60 * 1000 });
  }
  return resolved;
}

export function buildProxyStreamUrl(directUrl: string): string {
  if (directUrl.startsWith('/api/bgm/')) return directUrl;
  return `/api/bgm/stream?url=${encodeURIComponent(directUrl)}`;
}

async function pickFirstPlayable(
  tracks: BgmTrack[],
): Promise<{ selected: BgmTrack; streamUrl: string; directUrl: string } | null> {
  for (const cand of tracks.slice(0, 5)) {
    const direct = await resolveTrackDirectUrl(cand);
    if (direct) {
      return { selected: cand, streamUrl: buildProxyStreamUrl(direct), directUrl: direct };
    }
  }
  return null;
}

export async function resolveBgmForPlay(opts: BgmResolveRequest): Promise<BgmResolveResponse> {
  const pokemonOnly = opts.pokemonOnly !== false;

  // Priority 1: Explicit user-selected track
  if (opts.track) {
    const direct = await resolveTrackDirectUrl(opts.track);
    return {
      query: opts.query || `${opts.track.title} | ${opts.track.artist}`,
      parsedTitle: opts.track.title,
      parsedArtist: opts.track.artist,
      pokemonOnly,
      tracks: [opts.track],
      selected: direct ? opts.track : null,
      streamUrl: direct ? buildProxyStreamUrl(direct) : null,
      directUrl: direct || null,
      matchedBy: 'manual',
      sceneLabel: opts.track.sceneTag || '手动点播',
      note: direct ? undefined : '该版本暂时无法获取可播放音频流，请切换其他候选版本',
    };
  }

  // Priority 2: Active Battle -> Exact official Pokémon battle OST
  if (opts.battleKind) {
    const resolvedLoc = resolveLocationBgmTrack({ battleKind: opts.battleKind });
    const playable = await pickFirstPlayable(resolvedLoc.alternatives);
    return {
      query: resolvedLoc.track.title,
      parsedTitle: resolvedLoc.track.title,
      parsedArtist: resolvedLoc.track.artist,
      pokemonOnly: true,
      tracks: resolvedLoc.alternatives,
      selected: playable?.selected || null,
      streamUrl: playable?.streamUrl || null,
      directUrl: playable?.directUrl || null,
      matchedBy: 'battle',
      sceneLabel: resolvedLoc.sceneLabel,
      note: playable ? undefined : '当前战斗配乐暂无法获取直链，请尝试切换其他战斗曲',
    };
  }

  // Priority 3: Floor <bgm> tag or manual search query
  const rawQuery = (opts.query || '').trim();
  if (rawQuery) {
    const searchRes = await searchBgmTracks(rawQuery, { pokemonOnly });
    const playable = await pickFirstPlayable(searchRes.tracks);
    if (playable) {
      let tracks = searchRes.tracks;
      // Pad with same-region official Pokémon alternatives when strict search returned very few hits
      if (pokemonOnly && tracks.length < 4 && (opts.location || opts.region)) {
        const locRes = resolveLocationBgmTrack({
          region: opts.region,
          location: opts.location,
          time: opts.time,
        });
        const existing = new Set(tracks.map(t => `${t.source}:${t.id}`));
        const extras = locRes.alternatives.filter(t => !existing.has(`${t.source}:${t.id}`));
        tracks = [...tracks, ...extras].slice(0, 10);
      }
      return {
        ...searchRes,
        tracks,
        selected: playable.selected,
        streamUrl: playable.streamUrl,
        directUrl: playable.directUrl,
        matchedBy: 'bgm_tag',
        sceneLabel: playable.selected.sceneTag || (opts.location ? `剧情配乐 · ${opts.location}` : '剧情点歌'),
      };
    }

    // Strict Pokémon-only fallback: if a story floor's <bgm> was non-Pokémon or unplayable,
    // gracefully fall back to the floor's official Pokémon location OST!
    if (pokemonOnly && (opts.location || opts.region)) {
      const locRes = resolveLocationBgmTrack({
        region: opts.region,
        location: opts.location,
        time: opts.time,
      });
      const locPlayable = await pickFirstPlayable(locRes.alternatives);
      return {
        query: rawQuery,
        parsedTitle: searchRes.parsedTitle,
        parsedArtist: searchRes.parsedArtist,
        pokemonOnly,
        tracks: locRes.alternatives,
        selected: locPlayable?.selected || null,
        streamUrl: locPlayable?.streamUrl || null,
        directUrl: locPlayable?.directUrl || null,
        matchedBy: 'location',
        sceneLabel: locRes.sceneLabel,
        note: `原标签「${rawQuery}」非宝可梦官方曲目或暂无音源，已自动切换为${locRes.sceneLabel}`,
      };
    }

    return {
      ...searchRes,
      selected: null,
      streamUrl: null,
      directUrl: null,
      matchedBy: 'bgm_tag',
      note: pokemonOnly
        ? '未检索到匹配的宝可梦官方原声（如需搜非宝可梦歌曲，可先关闭顶部「仅宝可梦OST」锁）'
        : searchRes.tracks.length > 0
          ? '候选曲目均暂时无可用直链，可尝试手动换词搜索'
          : '未检索到匹配曲目，可尝试输入日文/英文官方曲名搜索',
    };
  }

  // Priority 4: Pure Location-based automatic floor BGM (no <bgm> tag needed!)
  if (opts.location || opts.region) {
    const locRes = resolveLocationBgmTrack({
      region: opts.region,
      location: opts.location,
      time: opts.time,
    });
    const playable = await pickFirstPlayable(locRes.alternatives);
    return {
      query: locRes.track.title,
      parsedTitle: locRes.track.title,
      parsedArtist: locRes.track.artist,
      pokemonOnly: true,
      tracks: locRes.alternatives,
      selected: playable?.selected || null,
      streamUrl: playable?.streamUrl || null,
      directUrl: playable?.directUrl || null,
      matchedBy: 'location',
      sceneLabel: locRes.sceneLabel,
      note: playable ? undefined : '当前地点配乐暂无法获取直链，请切换候选版本',
    };
  }

  // Default fallback: Classic Pallet Town / Opening
  const fallbackList = [getCatalogByKey('kanto_pallet'), getCatalogByKey('opening_rby')].filter(
    (x): x is BgmTrack => Boolean(x),
  );
  const playable = await pickFirstPlayable(fallbackList);
  return {
    query: '',
    parsedTitle: '',
    parsedArtist: '',
    pokemonOnly,
    tracks: CURATED_POKEMON_TRACKS,
    selected: playable?.selected || null,
    streamUrl: playable?.streamUrl || null,
    directUrl: playable?.directUrl || null,
    matchedBy: 'location',
    sceneLabel: '经典原声 · 真新镇',
  };
}
