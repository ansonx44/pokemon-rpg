import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AiProviderConfig,
  DevonShopItem,
  GameSave,
  HomeStoredPokemon,
  NurseryEgg,
  PastureBiomeId,
  PastureFacilityId,
  PhoneAppPluginDescriptor,
  PhoneChatMessage,
  PhoneChatThread,
  PhoneContact,
  PhoneForumBoardId,
  PhoneForumReply,
  PhoneForumThread,
  PhoneForumType,
  PokemonInstance,
  SavePhoneData,
  StatKey,
  StatsBlock,
} from '../../shared/types';
import { DEFAULT_START_COMMAND_LEVEL, isAiProviderConfigured } from '../../shared/constants';
import { DATA_DIR, store } from '../data/store';
import { diyRegistry } from '../data/diy-registry';
import { generateWithAi, type AiCompletionOptions, type AiCompletionResult, type ChatMessage } from '../ai/providers';
import { ensureLearnedMoves, getSpeciesEggMoves } from '../battle/move-pool';
import { calculatePokemonStatsSummary } from '../battle/modded-engine';

const POKEMON_HOME_PATH = path.join(DATA_DIR, 'pokemon_home.json');

export const PHONE_APP_PLUGINS: PhoneAppPluginDescriptor[] = [
  {
    id: 'home',
    title: '得文云仓 · 宝可梦之家',
    subtitle: '跨存档上传 · 取回 · 永久冷存',
    icon: '☁️',
    section: 'home_banner',
    status: 'active',
    description: '独立跨存档本地宝可梦之家（HOME），随时将任意存档里的宝可梦安全寄放并取回至其他存档。',
  },
  {
    id: 'forum',
    title: '宝可梦论坛',
    subtitle: '表论坛 · 91暗面 · 注入剧情',
    icon: '⚡',
    section: 'local',
    status: 'active',
    description: '动态刷新的地区与战术讨论区，支持玩家发帖/回帖、NPC 互聊以及一键注入主线剧情联动。',
  },
  {
    id: 'contacts',
    title: '训练家通讯录',
    subtitle: '私聊 · 多人群聊 · 共同约定',
    icon: '💬',
    section: 'local',
    status: 'active',
    description: '自动同步好感度角色，支持一对一短信、组建多人群聊、记录约定并同步至主线剧情。',
  },
  {
    id: 'shop',
    title: '得文商店',
    subtitle: '球/药/进化石/技能机 · 快龙特快',
    icon: '🏪',
    section: 'local',
    status: 'active',
    description: '直接使用存档金钱购买精灵球、伤药、进化石、携带道具、树果与技能机，支持出售多余物资。',
  },
  {
    id: 'nursery',
    title: '得文培育中心',
    subtitle: '蛋组配对 · IV/球种/招式遗传 · 孵化',
    icon: '🥚',
    section: 'local',
    status: 'active',
    description: '支持百变怪与蛋组配对、红线 5V 遗传、不变之石锁性格、父母合法遗传招式自动继承与家谱记录。',
  },
  {
    id: 'pasture',
    title: '宝可梦后院',
    subtitle: '7大生态区放养 · 日记 · 亲密与拾遗',
    icon: '🌿',
    section: 'pasture_banner',
    status: 'active',
    description: '将暂时不随队的宝可梦放养至草原/林地/清泉等生态区，记录日常日记、提升亲密度并偶发拾取道具。',
  },
  {
    id: 'diy',
    title: 'DIY / DLC 工坊',
    subtitle: '原创角色 · 宝可梦 · 招式 · 特性 · 道具',
    icon: '🧩',
    section: 'local',
    status: 'active',
    description: '可视化管理额外 DLC 角色与 DIY 自创宝可梦、招式、特性、道具，启用后注入世界书供剧情自然邂逅，结识后自动同步至通讯录。',
  },
  {
    id: 'arcade',
    title: '洛托姆乐园',
    subtitle: '树果/钓鱼/挖矿小游戏（预留接口）',
    icon: '🎮',
    section: 'reserved',
    status: 'reserved',
    description: '预留给单机休闲小游戏集合（树果调和工坊、水域调查、地下挖掘等）的扩展插槽。',
  },
  {
    id: 'trade',
    title: '通讯交换终端',
    subtitle: '离线NPC交换/通信进化（预留接口）',
    icon: '🔄',
    section: 'reserved',
    status: 'reserved',
    description: '预留给单机奇迹交换与通信进化委托的扩展插槽。',
  },
  {
    id: 'family',
    title: '洛托姆家庭中心',
    subtitle: '高好感羁绊扩展（预留接口）',
    icon: '🏠',
    section: 'reserved',
    status: 'reserved',
    description: '预留给高好感度角色羁绊与日常家庭事件系统的扩展插槽。',
  },
];

export const FORUM_BOARDS: { id: PhoneForumBoardId; forumType: PhoneForumType; label: string; desc: string }[] = [
  { id: 'all', forumType: 'safe', label: '全部话题', desc: '综合热帖广场' },
  { id: 'battle', forumType: 'safe', label: '战术交流中心', desc: '配招、道馆攻略与对战复盘' },
  { id: 'breed', forumType: 'safe', label: '培育一条龙', desc: '蛋种、遗传招式、个体值与宝芬' },
  { id: 'world', forumType: 'safe', label: '世界之大', desc: '各地区旅行见闻、秘境与美食' },
  { id: 'weird', forumType: 'safe', label: '奇闻异事版', desc: '异色目击、神兽传闻与都市怪谈' },
  { id: 'news', forumType: 'safe', label: '速报资讯', desc: '联盟赛事、名人动向与突发通告' },
  { id: 'm_all', forumType: 'mature91', label: '91综合广场', desc: '匿名夜话与地下频道汇总' },
  { id: 'm_bounty', forumType: 'mature91', label: '黑市委托与赏金', desc: '寻宝家、稀有遗物与灰色渠道情报' },
  { id: 'm_fanart', forumType: 'mature91', label: '同人创作阁', desc: '深夜二次创作与热门CP讨论' },
  { id: 'm_xp', forumType: 'mature91', label: 'XP交流协会', desc: '匿名成人向八卦与小众癖好吐槽' },
  { id: 'm_secret', forumType: 'mature91', label: '里世界情报', desc: '反派组织暗流与未公开小道消息' },
];

export const PASTURE_BIOMES: { id: PastureBiomeId; name: string; icon: string; desc: string; rewards: string[] }[] = [
  { id: 'meadow', name: '风语草原', icon: '🌾', desc: '开阔草坡与和煦微风，最适合奔跑撒欢与晒太阳。', rewards: ['oranberry', 'sitrusberry', 'pokeball'] },
  { id: 'grove', name: '常青林地', icon: '🌲', desc: '枝叶繁茂的树林，常能捡到新鲜树果与昆虫蜕壳。', rewards: ['oranberry', 'leafstone', 'antidote'] },
  { id: 'pond', name: '清泉水塘', icon: '💧', desc: '清澈见底的溪水池塘，水系与草系宝可梦的乐园。', rewards: ['waterstone', 'sitrusberry', 'diveball'] },
  { id: 'warm', name: '暖石坡', icon: '☀️', desc: '终日温暖的向阳岩坡，火系与爬虫类爱在这里打盹。', rewards: ['firestone', 'burnheal', 'pokeball'] },
  { id: 'rocky', name: '岩丘台地', icon: '🪨', desc: '地势起伏的岩石高地，适合锤炼体格与挖掘矿石。', rewards: ['thunderstone', 'moonstone', 'greatball'] },
  { id: 'twilight', name: '暮色林缘', icon: '🌙', desc: '幽静微凉的林间小径，幽灵/恶/超能系在这里格外自在。', rewards: ['duskstone', 'moonstone', 'ultraball'] },
  { id: 'lab', name: '研究所庭院', icon: '🏛️', desc: '博士照料的生态庭院，秩序井然且常有营养餐供应。', rewards: ['potion', 'superpotion', 'rarecandy'] },
];

export const PASTURE_FACILITIES: { id: PastureFacilityId; name: string; bonusDesc: string }[] = [
  { id: 'none', name: '自然放养', bonusDesc: '亲密度 +10，自由玩耍' },
  { id: 'rest', name: '舒适休息棚', bonusDesc: '亲密度 +16，恢复活力' },
  { id: 'training', name: '自主训练场', bonusDesc: '额外获得少量对战经验与体能成长' },
  { id: 'berry', name: '树果补给角', bonusDesc: '拾取树果与道具概率大幅提高' },
  { id: 'water', name: '水边浮台', bonusDesc: '心情更易进入「开心/元气」状态' },
  { id: 'observe', name: '生态观察站', bonusDesc: '产出更丰富的同伴互动生态日记' },
];

export const DEVON_SHOP_CATALOG: DevonShopItem[] = [
  // Balls
  { id: 'pokeball', nameCn: '精灵球', category: 'ball', price: 200, sellPrice: 100, descCn: '标准精灵球（Gen 9：×1.0）。', bagKey: 'pokeball', iconItemId: 'pokeball' },
  { id: 'greatball', nameCn: '超级球', category: 'ball', price: 600, sellPrice: 300, descCn: '高性能球（Gen 9：×1.5）。', bagKey: 'greatball', iconItemId: 'greatball' },
  { id: 'ultraball', nameCn: '高级球', category: 'ball', price: 1200, sellPrice: 600, descCn: '顶级常规球（Gen 9：×2.0）。', bagKey: 'ultraball', iconItemId: 'ultraball' },
  { id: 'quickball', nameCn: '先机球', category: 'ball', price: 1000, sellPrice: 500, descCn: '第 1 回合投掷 ×5.0，否则 ×1.0（Gen 9）。', bagKey: 'quickball', iconItemId: 'quickball' },
  { id: 'duskball', nameCn: '黑暗球', category: 'ball', price: 1000, sellPrice: 500, descCn: '夜晚或洞窟环境 ×3.0（Gen 9）。', bagKey: 'duskball', iconItemId: 'duskball' },
  { id: 'diveball', nameCn: '潜水球', category: 'ball', price: 1000, sellPrice: 500, descCn: '对方处于水中/水面上即 ×3.5，不限属性（Gen 9）。', bagKey: 'diveball', iconItemId: 'diveball' },
  { id: 'netball', nameCn: '捕网球', category: 'ball', price: 1000, sellPrice: 500, descCn: '水属性或虫属性目标 ×3.5（Gen 9）。', bagKey: 'netball', iconItemId: 'netball' },
  { id: 'timerball', nameCn: '计时球', category: 'ball', price: 1000, sellPrice: 500, descCn: '随回合递增，第 11 回合达上限 ×4.0（Gen 9）。', bagKey: 'timerball', iconItemId: 'timerball' },
  { id: 'repeatball', nameCn: '重复球', category: 'ball', price: 1000, sellPrice: 500, descCn: '曾捕获/持有同物种时 ×3.5（Gen 9）。', bagKey: 'repeatball', iconItemId: 'repeatball' },
  { id: 'nestball', nameCn: '巢穴球', category: 'ball', price: 1000, sellPrice: 500, descCn: '目标 Lv.1~29 时 (41-等级)/10，最高 ×4.0（Gen 9）。', bagKey: 'nestball', iconItemId: 'nestball' },
  { id: 'healball', nameCn: '治愈球', category: 'ball', price: 300, sellPrice: 150, descCn: '捕获后立即回满 HP 并清除所有异常状态（Gen 9）。', bagKey: 'healball', iconItemId: 'healball' },
  { id: 'luxuryball', nameCn: '豪华球', category: 'ball', price: 1500, sellPrice: 750, descCn: '收服后亲密度成长速度翻倍（Gen 9）。', bagKey: 'luxuryball', iconItemId: 'luxuryball' },
  { id: 'premierball', nameCn: '纪念球', category: 'ball', price: 300, sellPrice: 150, descCn: '纯白红环的稀有纪念款精灵球（Gen 9：×1.0）。', bagKey: 'premierball', iconItemId: 'premierball' },
  { id: 'lureball', nameCn: '诱饵球', category: 'ball', price: 1500, sellPrice: 750, descCn: '柑果球：对方处于水中/水面上即 ×4.0（Gen 9 朱紫规则）。', bagKey: 'lureball', iconItemId: 'lureball' },
  { id: 'levelball', nameCn: '等级球', category: 'ball', price: 1500, sellPrice: 750, descCn: '柑果球：我方等级高于目标时 ×2 / ×4 / ×8（Gen 9）。', bagKey: 'levelball', iconItemId: 'levelball' },
  { id: 'loveball', nameCn: '甜蜜球', category: 'ball', price: 1500, sellPrice: 750, descCn: '柑果球：与我方同物种且异性时 ×8.0（Gen 9）。', bagKey: 'loveball', iconItemId: 'loveball' },
  { id: 'fastball', nameCn: '速度球', category: 'ball', price: 1500, sellPrice: 750, descCn: '柑果球：目标速度种族值 ≥ 100 时 ×4.0（Gen 9）。', bagKey: 'fastball', iconItemId: 'fastball' },
  { id: 'moonball', nameCn: '月亮球', category: 'ball', price: 1500, sellPrice: 750, descCn: '柑果球：月之石进化家族 ×4.0（Gen 9）。', bagKey: 'moonball', iconItemId: 'moonball' },
  { id: 'heavyball', nameCn: '沉重球', category: 'ball', price: 1500, sellPrice: 750, descCn: '柑果球：按目标体重直接修正捕获率 -20/0/+20/+30（Gen 9）。', bagKey: 'heavyball', iconItemId: 'heavyball' },
  { id: 'friendball', nameCn: '友友球', category: 'ball', price: 1500, sellPrice: 750, descCn: '柑果球：收服后基础亲密度直达 150（Gen 9）。', bagKey: 'friendball', iconItemId: 'friendball' },
  { id: 'dreamball', nameCn: '梦境球', category: 'ball', price: 1500, sellPrice: 750, descCn: '目标处于睡眠状态时 ×4.0（Gen 9）。', bagKey: 'dreamball', iconItemId: 'dreamball' },
  { id: 'beastball', nameCn: '究极球', category: 'ball', price: 3000, sellPrice: 1500, descCn: '对究极异兽 ×5.0，对普通宝可梦 ×0.1（Gen 9）。', bagKey: 'beastball', iconItemId: 'beastball' },
  // Medicine
  { id: 'potion', nameCn: '伤药', category: 'medicine', price: 300, sellPrice: 150, descCn: '回复宝可梦 20 点 HP。', bagKey: 'potion', iconItemId: 'potion' },
  { id: 'superpotion', nameCn: '好伤药', category: 'medicine', price: 700, sellPrice: 350, descCn: '回复宝可梦 60 点 HP。', bagKey: 'superpotion', iconItemId: 'superpotion' },
  { id: 'hyperpotion', nameCn: '厉害伤药', category: 'medicine', price: 1500, sellPrice: 750, descCn: '回复宝可梦 120 点 HP。', bagKey: 'hyperpotion', iconItemId: 'hyperpotion' },
  { id: 'fullrestore', nameCn: '全复药', category: 'medicine', price: 3000, sellPrice: 1500, descCn: '完全回复 HP 并治愈全部异常状态。', bagKey: 'fullrestore', iconItemId: 'fullrestore' },
  { id: 'revive', nameCn: '活力碎片', category: 'medicine', price: 2000, sellPrice: 1000, descCn: '让濒死的宝可梦恢复一半 HP。', bagKey: 'revive', iconItemId: 'revive' },
  // Status
  { id: 'fullheal', nameCn: '万灵药', category: 'status', price: 600, sellPrice: 300, descCn: '治愈中毒、麻痹、灼伤、睡眠与冰冻。', bagKey: 'fullheal', iconItemId: 'fullheal' },
  { id: 'antidote', nameCn: '解毒药', category: 'status', price: 200, sellPrice: 100, descCn: '解除宝可梦的中毒状态。', bagKey: 'antidote', iconItemId: 'antidote' },
  { id: 'paralyzeheal', nameCn: '解麻药', category: 'status', price: 200, sellPrice: 100, descCn: '解除宝可梦的麻痹状态。', bagKey: 'paralyzeheal', iconItemId: 'paralyzeheal' },
  { id: 'burnheal', nameCn: '灼伤药', category: 'status', price: 250, sellPrice: 125, descCn: '解除宝可梦的灼伤状态。', bagKey: 'burnheal', iconItemId: 'burnheal' },
  // Evolution Stones
  { id: 'firestone', nameCn: '火之石', category: 'stone', price: 3000, sellPrice: 1500, descCn: '能使特定宝可梦进化的火红石头。', bagKey: 'firestone', iconItemId: 'firestone' },
  { id: 'waterstone', nameCn: '水之石', category: 'stone', price: 3000, sellPrice: 1500, descCn: '能使特定宝可梦进化的澄蓝石头。', bagKey: 'waterstone', iconItemId: 'waterstone' },
  { id: 'thunderstone', nameCn: '雷之石', category: 'stone', price: 3000, sellPrice: 1500, descCn: '能使特定宝可梦进化的雷纹石头。', bagKey: 'thunderstone', iconItemId: 'thunderstone' },
  { id: 'leafstone', nameCn: '叶之石', category: 'stone', price: 3000, sellPrice: 1500, descCn: '能使特定宝可梦进化的翠绿石头。', bagKey: 'leafstone', iconItemId: 'leafstone' },
  { id: 'moonstone', nameCn: '月之石', category: 'stone', price: 3500, sellPrice: 1750, descCn: '如夜空般漆黑温润的进化之石。', bagKey: 'moonstone', iconItemId: 'moonstone' },
  { id: 'sunstone', nameCn: '日之石', category: 'stone', price: 3500, sellPrice: 1750, descCn: '如太阳般炽亮耀眼的进化之石。', bagKey: 'sunstone', iconItemId: 'sunstone' },
  { id: 'duskstone', nameCn: '暗之石', category: 'stone', price: 4000, sellPrice: 2000, descCn: '蕴含深邃暗影气息的进化之石。', bagKey: 'duskstone', iconItemId: 'duskstone' },
  { id: 'shinystone', nameCn: '光之石', category: 'stone', price: 4000, sellPrice: 2000, descCn: '散发出柔和辉光的进化之石。', bagKey: 'shinystone', iconItemId: 'shinystone' },
  { id: 'icestone', nameCn: '冰之石', category: 'stone', price: 4000, sellPrice: 2000, descCn: '凝结雪花纹路的冰晶进化石。', bagKey: 'icestone', iconItemId: 'icestone' },
  // Held Battle / Breeding Items
  { id: 'leftovers', nameCn: '吃剩的东西', category: 'held', price: 4800, sellPrice: 2400, descCn: '携带后每回合末回复 1/16 最大 HP。', bagKey: 'leftovers', iconItemId: 'leftovers' },
  { id: 'lifeorb', nameCn: '生命宝珠', category: 'held', price: 5200, sellPrice: 2600, descCn: '招式威力 ×1.3，但每次攻击损耗 1/10 HP。', bagKey: 'lifeorb', iconItemId: 'lifeorb' },
  { id: 'focussash', nameCn: '气势披带', category: 'held', price: 3500, sellPrice: 1750, descCn: '满血遭遇致命一击时必定保留 1 点 HP。', bagKey: 'focussash', iconItemId: 'focussash' },
  { id: 'choiceband', nameCn: '讲究头带', category: 'held', price: 5000, sellPrice: 2500, descCn: '物攻 ×1.5，但只能持续使用同一招。', bagKey: 'choiceband', iconItemId: 'choiceband' },
  { id: 'choicespecs', nameCn: '讲究眼镜', category: 'held', price: 5000, sellPrice: 2500, descCn: '特攻 ×1.5，但只能持续使用同一招。', bagKey: 'choicespecs', iconItemId: 'choicespecs' },
  { id: 'choicescarf', nameCn: '讲究围巾', category: 'held', price: 5000, sellPrice: 2500, descCn: '速度 ×1.5，但只能持续使用同一招。', bagKey: 'choicescarf', iconItemId: 'choicescarf' },
  { id: 'assaultvest', nameCn: '突击背心', category: 'held', price: 4800, sellPrice: 2400, descCn: '特防 ×1.5，但无法使出变化招式。', bagKey: 'assaultvest', iconItemId: 'assaultvest' },
  { id: 'destinyknot', nameCn: '红线', category: 'held', price: 3000, sellPrice: 1500, descCn: '培育屋神器：亲本携带时子代必遗传 5 项个体值！', bagKey: 'destinyknot', iconItemId: 'destinyknot' },
  { id: 'everstone', nameCn: '不变之石', category: 'held', price: 2000, sellPrice: 1000, descCn: '培育屋神器：子代 100% 遗传携带亲本的性格！', bagKey: 'everstone', iconItemId: 'everstone' },
  { id: 'mirrorherb', nameCn: '模仿香草', category: 'held', price: 3200, sellPrice: 1600, descCn: '特训与剧情后天学习遗传招式时的珍贵道具。', bagKey: 'mirrorherb', iconItemId: 'mirrorherb' },
  // Berries
  { id: 'oranberry', nameCn: '橙橙果', category: 'berry', price: 150, sellPrice: 75, descCn: '体力减半时回复少量 HP 的经典树果。', bagKey: 'oranberry', iconItemId: 'oranberry' },
  { id: 'sitrusberry', nameCn: '文柚果', category: 'berry', price: 600, sellPrice: 300, descCn: '体力减半时立即回复 25% 最大 HP。', bagKey: 'sitrusberry', iconItemId: 'sitrusberry' },
  { id: 'lumberry', nameCn: '木子果', category: 'berry', price: 800, sellPrice: 400, descCn: '陷入任意异常或混乱时立刻治愈。', bagKey: 'lumberry', iconItemId: 'lumberry' },
  // Popular TMs
  { id: 'tm_thunderbolt', nameCn: '技能机·十万伏特', category: 'tm', price: 4000, sellPrice: 2000, descCn: '电系主力特攻（威90·10%麻痹）。', bagKey: '技能机·十万伏特', moveType: 'Electric' },
  { id: 'tm_icebeam', nameCn: '技能机·冰冻光束', category: 'tm', price: 4000, sellPrice: 2000, descCn: '冰系经典补盲特攻（威90·10%冰冻）。', bagKey: '技能机·冰冻光束', moveType: 'Ice' },
  { id: 'tm_flamethrower', nameCn: '技能机·喷射火焰', category: 'tm', price: 4000, sellPrice: 2000, descCn: '火系稳定特攻（威90·10%灼伤）。', bagKey: '技能机·喷射火焰', moveType: 'Fire' },
  { id: 'tm_earthquake', nameCn: '技能机·地震', category: 'tm', price: 4500, sellPrice: 2250, descCn: '地面系顶级物攻（威100·命中100）。', bagKey: '技能机·地震', moveType: 'Ground' },
  { id: 'tm_protect', nameCn: '技能机·守住', category: 'tm', price: 2500, sellPrice: 1250, descCn: '完全抵挡本回合对手招式的必备神技。', bagKey: '技能机·守住', moveType: 'Normal' },
  { id: 'tm_swordsdance', nameCn: '技能机·剑舞', category: 'tm', price: 3500, sellPrice: 1750, descCn: '物攻大幅提升 2 阶的经典强化招式。', bagKey: '技能机·剑舞', moveType: 'Normal' },
  { id: 'tm_uturn', nameCn: '技能机·急速折返', category: 'tm', price: 3500, sellPrice: 1750, descCn: '攻击后立刻换回后排的联防神技。', bagKey: '技能机·急速折返', moveType: 'Bug' },
  { id: 'tm_stealthrock', nameCn: '技能机·隐形岩', category: 'tm', price: 3500, sellPrice: 1750, descCn: '在对手场地撒下岩石钉压制换人。', bagKey: '技能机·隐形岩', moveType: 'Rock' },
];

export function ensureSavePhone(save: GameSave): SavePhoneData {
  if (!save.phone) {
    save.phone = {
      forumThreads: [],
      contacts: [],
      chatThreads: [],
      nurseryEggs: [],
      nurseryPedigree: [],
      pastureEntries: [],
      pastureLogs: [],
      recentShopNotes: [],
    };
  }
  const p = save.phone;
  if (!Array.isArray(p.forumThreads)) p.forumThreads = [];
  if (!Array.isArray(p.contacts)) p.contacts = [];
  if (!Array.isArray(p.chatThreads)) p.chatThreads = [];
  if (!Array.isArray(p.nurseryEggs)) p.nurseryEggs = [];
  if (!Array.isArray(p.nurseryPedigree)) p.nurseryPedigree = [];
  if (!Array.isArray(p.pastureEntries)) p.pastureEntries = [];
  if (!Array.isArray(p.pastureLogs)) p.pastureLogs = [];
  if (!Array.isArray(p.recentShopNotes)) p.recentShopNotes = [];

  // Sync NPCs from save.state.relationships into contacts automatically
  const rels = save.state?.relationships || {};
  for (const [name, rel] of Object.entries(rels)) {
    const clean = name.trim();
    if (!clean) continue;
    const existing = p.contacts.find(c => c.name === clean);
    if (!existing) {
      p.contacts.push({
        id: `ct_${crypto.createHash('md5').update(clean).digest('hex').slice(0, 8)}`,
        name: clean,
        roleTitle: rel.note ? rel.note.slice(0, 18) : '旅途结识的伙伴',
        region: save.state.environment.region,
        lastSyncedAffinity: rel.affinity,
      });
    } else {
      existing.lastSyncedAffinity = rel.affinity;
    }
  }

  // Sync metadata for enabled DLC / DIY characters ONLY when already met in story relationships
  // or explicitly added by player; prune stale auto-injected DLC contacts & empty threads
  const enabledDiyChars = diyRegistry.listEnabledCharacters();
  const enabledDiyById = new Map(enabledDiyChars.map(c => [c.id, c]));
  const enabledDiyByName = new Map(enabledDiyChars.map(c => [c.name.trim(), c]));
  const relNames = new Set(Object.keys(rels).map(k => k.trim()).filter(Boolean));

  const removedContactIds = new Set<string>();
  p.contacts = p.contacts.filter(c => {
    if (!c.diyCharacterId) return true;
    const ch = enabledDiyById.get(c.diyCharacterId);
    if (!ch) {
      removedContactIds.add(c.id);
      return false;
    }
    const metInStory = relNames.has(c.name.trim()) || relNames.has(ch.name.trim());
    const hasMessages = p.chatThreads.some(th => th.memberIds.includes(c.id) && th.messages.length > 0);
    const wasAutoInjected = c.id.startsWith('ct_diy_');
    if (wasAutoInjected && !metInStory && !hasMessages) {
      removedContactIds.add(c.id);
      return false;
    }
    return true;
  });

  if (removedContactIds.size > 0) {
    p.chatThreads = p.chatThreads.filter(
      th => !(th.messages.length === 0 && th.memberIds.some(mid => removedContactIds.has(mid))),
    );
  }

  for (const existing of p.contacts) {
    const ch =
      (existing.diyCharacterId ? enabledDiyById.get(existing.diyCharacterId) : undefined) ||
      enabledDiyByName.get(existing.name.trim());
    if (!ch) continue;
    existing.diyCharacterId = ch.id;
    existing.isDlc = Boolean(ch.isDlc);
    existing.roleTitle = existing.roleTitle || ch.title.slice(0, 26);
    existing.region = ch.region || existing.region;
    if (ch.avatarDataUrl) existing.avatarDataUrl = ch.avatarDataUrl;
    if (ch.sampleLines && ch.sampleLines.length > 0) existing.sampleLines = ch.sampleLines;
    const relAff = rels[ch.name]?.affinity ?? rels[existing.name]?.affinity;
    if (typeof relAff === 'number') existing.lastSyncedAffinity = relAff;
  }
  return p;
}

// ============================================================================
// 1. Cross-Save Pokemon HOME (得文云仓 · 宝可梦之家)
// ============================================================================
export function listHomePokemon(): HomeStoredPokemon[] {
  if (!fs.existsSync(POKEMON_HOME_PATH)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(POKEMON_HOME_PATH, 'utf-8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writeHomePokemon(list: HomeStoredPokemon[]) {
  fs.mkdirSync(path.dirname(POKEMON_HOME_PATH), { recursive: true });
  fs.writeFileSync(POKEMON_HOME_PATH, JSON.stringify(list, null, 2), 'utf-8');
}

function healMonSnapshot(mon: PokemonInstance, cmdLevel: number) {
  try {
    const summary = calculatePokemonStatsSummary(mon, cmdLevel);
    mon.maxHp = summary.stats.hp;
    mon.currentHp = summary.stats.hp;
  } catch {
    if (mon.maxHp) mon.currentHp = mon.maxHp;
  }
  mon.status = '';
}

export function uploadPokemonToHome(
  save: GameSave,
  source: 'party' | 'box',
  uid: string,
  note?: string,
): { save: GameSave; home: HomeStoredPokemon[]; uploaded: HomeStoredPokemon } {
  const arr = source === 'party' ? save.state.party : save.state.box;
  const idx = arr.findIndex(m => m.uid === uid);
  if (idx < 0) throw new Error('未在指定位置找到该宝可梦');
  if (source === 'party' && save.state.party.length <= 1) {
    throw new Error('同行队伍至少需要保留 1 只宝可梦，无法全部上传至云仓！');
  }

  const [mon] = arr.splice(idx, 1);
  healMonSnapshot(mon, save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL);
  const entry: HomeStoredPokemon = {
    homeId: `home_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    pokemon: mon,
    sourceSaveId: save.id,
    sourceSaveName: save.name,
    sourceTrainerName: save.state.trainer.name,
    uploadedAt: new Date().toISOString(),
    note: note?.trim() || undefined,
  };

  const list = listHomePokemon();
  list.unshift(entry);
  writeHomePokemon(list);
  const updatedSave = store.writeSave(save);
  return { save: updatedSave, home: list, uploaded: entry };
}

export function withdrawPokemonFromHome(
  save: GameSave,
  homeId: string,
  target: 'party' | 'box',
): { save: GameSave; home: HomeStoredPokemon[]; destination: 'party' | 'box'; pokemon: PokemonInstance } {
  const list = listHomePokemon();
  const idx = list.findIndex(e => e.homeId === homeId);
  if (idx < 0) throw new Error('云仓中未找到该宝可梦记录');

  const [entry] = list.splice(idx, 1);
  const mon = entry.pokemon;
  healMonSnapshot(mon, save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL);

  const dest: 'party' | 'box' = target === 'party' && save.state.party.length < 6 ? 'party' : 'box';
  if (dest === 'party') {
    delete mon.boxIndex;
    delete mon.boxSlot;
    save.state.party.push(mon);
  } else {
    mon.boxIndex = 0;
    save.state.box.push(mon);
  }

  writeHomePokemon(list);
  const updatedSave = store.writeSave(save);
  return { save: updatedSave, home: list, destination: dest, pokemon: mon };
}

// ============================================================================
// 2. Devon Shop (得文商店)
// ============================================================================
export function buyDevonShopItem(
  save: GameSave,
  itemId: string,
  qty: number,
): { save: GameSave; item: DevonShopItem; totalCost: number } {
  const item = DEVON_SHOP_CATALOG.find(i => i.id === itemId);
  if (!item) throw new Error('得文商店目录中无此商品');
  const count = Math.max(1, Math.min(99, Math.floor(Number(qty) || 1)));
  const totalCost = item.price * count;
  if ((save.state.trainer.money || 0) < totalCost) {
    throw new Error(`余额不足！需要 ₽${totalCost}，当前仅有 ₽${save.state.trainer.money || 0}`);
  }
  save.state.trainer.money -= totalCost;
  save.state.bag[item.bagKey] = (save.state.bag[item.bagKey] || 0) + count;

  const phone = ensureSavePhone(save);
  phone.recentShopNotes = [
    `通过得文商店快龙特快购入【${item.nameCn} ×${count}】（花费 ₽${totalCost}）`,
    ...(phone.recentShopNotes || []),
  ].slice(0, 4);

  return { save: store.writeSave(save), item, totalCost };
}

export function sellDevonBagItem(
  save: GameSave,
  bagKey: string,
  qty: number,
): { save: GameSave; earned: number } {
  const cur = save.state.bag[bagKey] || 0;
  const count = Math.max(1, Math.min(cur, Math.floor(Number(qty) || 1)));
  if (cur <= 0) throw new Error('背包里没有该物品');
  if (['phone', 'pokedex_device', 'megaring', 'zpowerring', 'dynamaxband', 'teraorb'].includes(bagKey)) {
    throw new Error('重要随身设备与核心机制手环不可出售！');
  }
  const catItem = DEVON_SHOP_CATALOG.find(i => i.bagKey === bagKey || i.id === bagKey);
  const unitSell = catItem?.sellPrice || 150;
  const earned = unitSell * count;

  save.state.bag[bagKey] = cur - count;
  if (save.state.bag[bagKey] <= 0) delete save.state.bag[bagKey];
  save.state.trainer.money = (save.state.trainer.money || 0) + earned;

  return { save: store.writeSave(save), earned };
}

// ============================================================================
// 3. Devon Nursery (得文培育中心 · 蛋组/遗传招式/红线/不变之石/孵化)
// ============================================================================
function findLowestPrevoSpecies(speciesId: string) {
  let cur = store.findSpecies(speciesId);
  let guard = 0;
  while (cur && cur.prevo && guard < 4) {
    guard++;
    const pre = store.findSpecies(cur.prevo);
    if (!pre) break;
    cur = pre;
  }
  return cur;
}

export function checkBreedingCompatibility(
  monA: PokemonInstance,
  monB: PokemonInstance,
): {
  compatible: boolean;
  reason: string;
  childSpeciesId?: string;
  childNameCn?: string;
  eggMovesPreview?: string[];
} {
  store.load();
  const spA = store.findSpecies(monA.speciesId);
  const spB = store.findSpecies(monB.speciesId);
  if (!spA || !spB) return { compatible: false, reason: '缺少物种图鉴数据' };

  const groupsA = spA.eggGroupsCn || spA.eggGroups || [];
  const groupsB = spB.eggGroupsCn || spB.eggGroups || [];
  const isUndiscovered = (gs: string[]) =>
    gs.length === 0 || gs.some(g => /未发现|Undiscovered/i.test(g));
  const isDittoA = spA.id === 'ditto' || groupsA.some(g => /百变怪|Ditto/i.test(g));
  const isDittoB = spB.id === 'ditto' || groupsB.some(g => /百变怪|Ditto/i.test(g));

  if (isUndiscovered(groupsA) || isUndiscovered(groupsB)) {
    return { compatible: false, reason: '包含「未发现蛋组」的宝可梦（如传说/幼年形态），无法在培育屋产蛋。' };
  }
  if (isDittoA && isDittoB) {
    return { compatible: false, reason: '两只百变怪之间无法产蛋。' };
  }

  let baseParent = monA;
  if (isDittoA) {
    baseParent = monB;
  } else if (isDittoB) {
    baseParent = monA;
  } else {
    const shared = groupsA.filter(g => groupsB.includes(g));
    if (shared.length === 0) {
      return {
        compatible: false,
        reason: `蛋组不兼容：${monA.nameCn}（${groupsA.join('/')}）与 ${monB.nameCn}（${groupsB.join('/')}）无共同蛋组（可搭配百变怪配对）。`,
      };
    }
    if (monA.gender === 'F' && monB.gender !== 'F') baseParent = monA;
    else if (monB.gender === 'F' && monA.gender !== 'F') baseParent = monB;
  }

  const childSp = findLowestPrevoSpecies(baseParent.speciesId) || store.findSpecies(baseParent.speciesId)!;
  const legalEggMoves = new Set(getSpeciesEggMoves(childSp.id));
  const parentMovePool = new Set([
    ...(monA.learnedMoves || monA.moves),
    ...(monB.learnedMoves || monB.moves),
  ]);
  const inheritedEggMoves = Array.from(parentMovePool).filter(m => legalEggMoves.has(m));

  return {
    compatible: true,
    reason: isDittoA || isDittoB
      ? `百变怪万能配对成功！后代蛋种：${childSp.nameCn}`
      : `同蛋组契合！后代蛋种：${childSp.nameCn}`,
    childSpeciesId: childSp.id,
    childNameCn: childSp.nameCn,
    eggMovesPreview: inheritedEggMoves,
  };
}

export function createNurseryEgg(
  save: GameSave,
  parentAUid: string,
  parentBUid: string,
  opts?: { useDestinyKnot?: boolean; lockNatureFrom?: 'none' | 'A' | 'B' },
): { save: GameSave; egg: NurseryEgg } {
  const allMons = [...save.state.party, ...save.state.box];
  const monA = allMons.find(m => m.uid === parentAUid);
  const monB = allMons.find(m => m.uid === parentBUid);
  if (!monA || !monB || monA.uid === monB.uid) {
    throw new Error('请选择两只不同的宝可梦作为亲本');
  }
  const phone = ensureSavePhone(save);
  if (phone.nurseryEggs.length >= 6) {
    throw new Error('孵蛋器已满（最多同时托管 6 枚精灵蛋），请先孵化后再配对！');
  }

  const compat = checkBreedingCompatibility(monA, monB);
  if (!compat.compatible || !compat.childSpeciesId) {
    throw new Error(compat.reason);
  }

  const childSp = store.findSpecies(compat.childSpeciesId)!;
  const serviceFee = opts?.useDestinyKnot ? 1500 : 500;
  if ((save.state.trainer.money || 0) < serviceFee) {
    throw new Error(`培育屋托管服务费需 ₽${serviceFee}，当前余额不足！`);
  }
  save.state.trainer.money -= serviceFee;

  // Inherit IVs: 5 stats with Destiny Knot, else 3 stats
  const statKeys: StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const inheritedIvs: StatsBlock = {
    hp: Math.floor(Math.random() * 32),
    atk: Math.floor(Math.random() * 32),
    def: Math.floor(Math.random() * 32),
    spa: Math.floor(Math.random() * 32),
    spd: Math.floor(Math.random() * 32),
    spe: Math.floor(Math.random() * 32),
  };
  const inheritCount = opts?.useDestinyKnot ? 5 : 3;
  const shuffledKeys = [...statKeys].sort(() => Math.random() - 0.5);
  for (let i = 0; i < inheritCount; i++) {
    const k = shuffledKeys[i];
    const fromA = Math.random() < 0.5;
    inheritedIvs[k] = fromA ? monA.ivs[k] : monB.ivs[k];
  }

  // Inherit Nature (Everstone lock or random 25 natures)
  const allNatures = ['Hardy', 'Adamant', 'Jolly', 'Modest', 'Timid', 'Bold', 'Impish', 'Calm', 'Careful', 'Brave', 'Quiet', 'Naive', 'Hasty', 'Relaxed', 'Sassy'];
  const inheritedNature =
    opts?.lockNatureFrom === 'A'
      ? monA.nature
      : opts?.lockNatureFrom === 'B'
        ? monB.nature
        : allNatures[Math.floor(Math.random() * allNatures.length)];

  // Inherit Ball & Ability (60% HA if base parent has HA)
  const baseParent = monA.speciesId === 'ditto' ? monB : monB.speciesId === 'ditto' ? monA : monB.gender === 'F' ? monB : monA;
  const inheritedBallId = baseParent.ballId === 'masterball' ? 'pokeball' : baseParent.ballId || 'pokeball';
  const childHaId = childSp.hiddenAbility ? childSp.hiddenAbility.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  const parentHadHa = Boolean(childHaId && (monA.abilityId === childHaId || monB.abilityId === childHaId));
  const inheritedAbilityId =
    parentHadHa && Math.random() < 0.6
      ? childHaId
      : (childSp.abilities[Math.floor(Math.random() * Math.max(1, childSp.abilities.length))] || 'pressure')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');

  const lv1Moves = (childSp.levelUpMoves || []).filter(([lv]) => lv <= 1).map(([, m]) => m);
  const eggMovesInherited = compat.eggMovesPreview || [];
  const inheritedMoves = Array.from(new Set([...eggMovesInherited, ...lv1Moves, 'tackle'])).slice(0, 4);

  const stepsTotal = Math.max(1000, Math.min(5000, childSp.hatchSteps || 2560));
  const egg: NurseryEgg = {
    id: `egg_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    speciesId: childSp.id,
    speciesNum: childSp.num,
    nameCn: childSp.nameCn,
    parentAName: monA.nickname || monA.nameCn,
    parentBName: monB.nickname || monB.nameCn,
    stepsTotal,
    stepsRemaining: stepsTotal,
    inheritedNature,
    inheritedBallId,
    inheritedAbilityId,
    inheritedAbilityCn: store.getAbilityCn(inheritedAbilityId),
    inheritedIvs,
    inheritedMoves,
    eggMovesInherited,
    shiny: Math.random() < 1 / 64,
    createdAt: new Date().toISOString(),
  };

  phone.nurseryEggs.unshift(egg);
  return { save: store.writeSave(save), egg };
}

export function advanceNurseryEggs(save: GameSave, steps: number): void {
  const phone = ensureSavePhone(save);
  for (const egg of phone.nurseryEggs) {
    egg.stepsRemaining = Math.max(0, egg.stepsRemaining - Math.max(0, steps));
  }
}

export function hatchNurseryEgg(
  save: GameSave,
  eggId: string,
  instantBoost = false,
): { save: GameSave; child: PokemonInstance; destination: 'party' | 'box' } {
  const phone = ensureSavePhone(save);
  const idx = phone.nurseryEggs.findIndex(e => e.id === eggId);
  if (idx < 0) throw new Error('未找到该枚精灵蛋');
  const egg = phone.nurseryEggs[idx];

  if (egg.stepsRemaining > 0 && !instantBoost) {
    throw new Error(`该精灵蛋还需约 ${egg.stepsRemaining} 步才会孵化（推进剧情自动计步，或使用快速恒温孵化）`);
  }

  phone.nurseryEggs.splice(idx, 1);
  const sp = store.findSpecies(egg.speciesId)!;
  const child: PokemonInstance = {
    uid: `hatch_${crypto.randomBytes(4).toString('hex')}`,
    speciesId: sp.id,
    speciesNum: sp.num,
    nameCn: sp.nameCn,
    level: 1,
    exp: 0,
    nextLevelExp: 20,
    gender: Math.random() < 0.5 ? 'M' : 'F',
    shiny: egg.shiny,
    abilityId: egg.inheritedAbilityId,
    abilityCn: egg.inheritedAbilityCn,
    isIllegalAbility: false,
    nature: egg.inheritedNature,
    ivs: { ...egg.inheritedIvs },
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    moves: egg.inheritedMoves.slice(0, 4),
    learnedMoves: ensureLearnedMoves({
      speciesId: sp.id,
      level: 1,
      moves: egg.inheritedMoves.slice(0, 4),
      learnedMoves: [...egg.inheritedMoves],
    } as PokemonInstance),
    itemId: '',
    itemCn: '',
    ballId: egg.inheritedBallId,
    happiness: 120,
    teraType: sp.types[0] || 'Normal',
    isPartner: false,
    partnerTier: 'none',
    partnerFocus: [],
    bossKind: 'none',
    innateEggMoveNote:
      egg.eggMovesInherited.length > 0
        ? `培育中心遗传招式：${egg.eggMovesInherited.map(m => store.getMoveCn(m)).join('、')}`
        : undefined,
  };
  healMonSnapshot(child, save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL);

  const destination: 'party' | 'box' = save.state.party.length < 6 ? 'party' : 'box';
  if (destination === 'party') save.state.party.push(child);
  else {
    child.boxIndex = 0;
    save.state.box.push(child);
  }

  phone.nurseryPedigree.unshift({
    id: `ped_${Date.now()}`,
    childNameCn: `${child.shiny ? '✨' : ''}${child.nameCn}`,
    childUid: child.uid,
    parentAName: egg.parentAName,
    parentBName: egg.parentBName,
    inheritedEggMoves: egg.eggMovesInherited.map(m => store.getMoveCn(m)),
    hatchedAt: new Date().toISOString(),
  });
  phone.nurseryPedigree = phone.nurseryPedigree.slice(0, 40);

  return { save: store.writeSave(save), child, destination };
}

// ============================================================================
// 4. Pokemon Pasture (宝可梦后院 · 放养/生态日志/召回)
// ============================================================================
export function sendPokemonToPasture(
  save: GameSave,
  source: 'party' | 'box',
  uid: string,
  biomeId: PastureBiomeId,
  facilityId: PastureFacilityId = 'none',
): { save: GameSave } {
  const arr = source === 'party' ? save.state.party : save.state.box;
  const idx = arr.findIndex(m => m.uid === uid);
  if (idx < 0) throw new Error('未找到指定的宝可梦');
  if (source === 'party' && save.state.party.length <= 1) {
    throw new Error('同行队伍至少保留 1 只宝可梦！');
  }
  const phone = ensureSavePhone(save);
  if (phone.pastureEntries.length >= 12) {
    throw new Error('宝可梦后院最多同时放养 12 只伙伴');
  }
  const [mon] = arr.splice(idx, 1);
  healMonSnapshot(mon, save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL);

  phone.pastureEntries.push({
    pokemon: mon,
    biomeId,
    facilityId,
    depositedAt: new Date().toISOString(),
    daysStayed: 0,
    mood: '开心',
  });
  const biome = PASTURE_BIOMES.find(b => b.id === biomeId);
  phone.pastureLogs.unshift({
    id: `plog_${Date.now()}`,
    timestamp: new Date().toISOString(),
    biomeId,
    text: `${mon.nickname || mon.nameCn} 欢快地跑进了【${biome?.name || biomeId}】，好奇地打量着新环境！`,
  });
  phone.pastureLogs = phone.pastureLogs.slice(0, 50);

  return { save: store.writeSave(save) };
}

export function recallPokemonFromPasture(
  save: GameSave,
  uid: string,
  target: 'party' | 'box',
): { save: GameSave; destination: 'party' | 'box' } {
  const phone = ensureSavePhone(save);
  const idx = phone.pastureEntries.findIndex(e => e.pokemon.uid === uid);
  if (idx < 0) throw new Error('后院中未找到该宝可梦');

  const [entry] = phone.pastureEntries.splice(idx, 1);
  const mon = entry.pokemon;
  healMonSnapshot(mon, save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL);
  const dest: 'party' | 'box' = target === 'party' && save.state.party.length < 6 ? 'party' : 'box';
  if (dest === 'party') {
    delete mon.boxIndex;
    delete mon.boxSlot;
    save.state.party.push(mon);
  } else {
    mon.boxIndex = 0;
    save.state.box.push(mon);
  }
  return { save: store.writeSave(save), destination: dest };
}

export function simulatePastureDay(save: GameSave): { save: GameSave; newLogs: number; rewards: string[] } {
  const phone = ensureSavePhone(save);
  if (phone.pastureEntries.length === 0) {
    throw new Error('后院里还没有放养宝可梦，先送几只小伙伴进去玩吧！');
  }
  const rewards: string[] = [];
  let newLogs = 0;

  for (const entry of phone.pastureEntries) {
    entry.daysStayed += 1;
    const biome = PASTURE_BIOMES.find(b => b.id === entry.biomeId) || PASTURE_BIOMES[0];
    const baseHapGain = entry.facilityId === 'rest' ? 16 : 10;
    const hapGain = entry.pokemon.ballId === 'luxuryball' ? baseHapGain * 2 : baseHapGain;
    entry.pokemon.happiness = Math.min(255, (entry.pokemon.happiness || 70) + hapGain);
    if (entry.facilityId === 'training' && entry.pokemon.level < 100) {
      entry.pokemon.exp = (entry.pokemon.exp || 0) + Math.max(15, entry.pokemon.level * 6);
    }
    const moods: typeof entry.mood[] = ['开心', '悠闲', '元气', '思念训练家'];
    entry.mood = entry.facilityId === 'water' ? '元气' : moods[Math.floor(Math.random() * moods.length)];

    const dropChance = entry.facilityId === 'berry' ? 0.65 : 0.35;
    let foundItem: string | undefined;
    if (Math.random() < dropChance && biome.rewards.length > 0) {
      foundItem = biome.rewards[Math.floor(Math.random() * biome.rewards.length)];
      save.state.bag[foundItem] = (save.state.bag[foundItem] || 0) + 1;
      const cn = DEVON_SHOP_CATALOG.find(i => i.id === foundItem)?.nameCn || store.getItemCn(foundItem);
      rewards.push(cn);
    }

    const name = entry.pokemon.nickname || entry.pokemon.nameCn;
    const flavors = [
      `${name} 在${biome.name}晒着太阳打了个长长的哈欠，看起来惬意极了（亲密+${hapGain}）。`,
      `${name} 沿着${biome.name}巡逻了一圈，精神抖擞地练习了几套起手架势（亲密+${hapGain}）。`,
      `${name} 在${biome.name}和路过的野生小家伙分享零食，交到了新朋友（亲密+${hapGain}）。`,
    ];
    let text = flavors[Math.floor(Math.random() * flavors.length)];
    if (foundItem) {
      const cn = DEVON_SHOP_CATALOG.find(i => i.id === foundItem)?.nameCn || store.getItemCn(foundItem);
      text += ` 顺带捡回了【${cn} ×1】已存入背包！`;
    }
    phone.pastureLogs.unshift({
      id: `plog_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      timestamp: new Date().toISOString(),
      biomeId: entry.biomeId,
      text,
      rewardItem: foundItem,
    });
    newLogs++;
  }
  phone.pastureLogs = phone.pastureLogs.slice(0, 60);
  return { save: store.writeSave(save), newLogs, rewards };
}

// ============================================================================
// Shared Resilient AI Calling & Tolerant JSON Extraction for Phone Apps
// ============================================================================
function stripCodeFencesAndThoughts(raw: string): string {
  return String(raw || '')
    .replace(/<(?:think|thinking|utaha_drafting~?)>[\s\S]*?<\/(?:think|thinking|utaha_drafting~?)>/gi, '')
    .replace(/^[\s\S]*?```(?:json)?\s*\r?\n?([\s\S]*?)```[\s\S]*$/i, '$1')
    .trim();
}

function tryParseJsonLoose(text: string): any | null {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    // Strip trailing commas before closing ] or }
    const fixed = text.replace(/,\s*([}\]])/g, '$1');
    try {
      return JSON.parse(fixed);
    } catch {
      return null;
    }
  }
}

function salvageObjectsFromTruncatedArray(text: string): any[] {
  const results: any[] = [];
  let depth = 0;
  let inString = false;
  let escape = false;
  let objStart = -1;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') {
      if (depth === 0) objStart = i;
      depth++;
    } else if (ch === '}') {
      if (depth > 0) {
        depth--;
        if (depth === 0 && objStart >= 0) {
          const parsed = tryParseJsonLoose(text.slice(objStart, i + 1));
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            results.push(parsed);
          }
          objStart = -1;
        }
      }
    }
  }
  return results;
}

function unwrapArrayPayload(parsed: any): any[] | null {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    for (const key of ['threads', 'posts', 'replies', 'items', 'messages', 'data', 'list']) {
      if (Array.isArray(parsed[key])) return parsed[key];
    }
    const firstArr = Object.values(parsed).find(v => Array.isArray(v));
    if (Array.isArray(firstArr)) return firstArr;
    if (typeof parsed.title === 'string' || typeof parsed.content === 'string') {
      return [parsed];
    }
  }
  return null;
}

function extractJsonArrayTolerant(raw: string): any[] | null {
  const cleaned = stripCodeFencesAndThoughts(raw);
  if (!cleaned) return null;

  const direct = unwrapArrayPayload(tryParseJsonLoose(cleaned));
  if (direct && direct.length > 0) return direct;

  const arrStart = cleaned.indexOf('[');
  const arrEnd = cleaned.lastIndexOf(']');
  if (arrStart >= 0 && arrEnd > arrStart) {
    const sliced = unwrapArrayPayload(tryParseJsonLoose(cleaned.slice(arrStart, arrEnd + 1)));
    if (sliced && sliced.length > 0) return sliced;
  }

  const objStart = cleaned.indexOf('{');
  const objEnd = cleaned.lastIndexOf('}');
  if (objStart >= 0 && objEnd > objStart) {
    const sliced = unwrapArrayPayload(tryParseJsonLoose(cleaned.slice(objStart, objEnd + 1)));
    if (sliced && sliced.length > 0) return sliced;
  }

  // Last resort: salvage complete {...} objects from a truncated array
  const salvaged = salvageObjectsFromTruncatedArray(arrStart >= 0 ? cleaned.slice(arrStart) : cleaned);
  return salvaged.length > 0 ? salvaged : null;
}

function buildRecentStoryDigest(save: GameSave): string {
  const lines: string[] = [];
  if (save.state.quests?.main) {
    lines.push(`当前主线：${save.state.quests.main}`);
  }
  const relNames = Object.keys(save.state.relationships || {}).slice(0, 8);
  if (relNames.length > 0) {
    lines.push(`已结识角色：${relNames.join('、')}`);
  }
  const recentAssistant = [...(save.messages || [])]
    .reverse()
    .filter(m => m.role === 'assistant')
    .slice(0, 3)
    .reverse();
  if (recentAssistant.length > 0) {
    lines.push('近期剧情摘要：');
    recentAssistant.forEach((m, idx) => {
      const snippet = (m.progressSummary || m.prose || '').replace(/\s+/g, ' ').trim().slice(0, 180);
      if (snippet) lines.push(`  ${idx + 1}. ${snippet}`);
    });
  }
  return lines.join('\n');
}

function isSameAiTarget(a: AiProviderConfig | null, b: AiProviderConfig | null): boolean {
  if (!a || !b) return false;
  return a.provider === b.provider && a.model === b.model && a.baseUrl === b.baseUrl;
}

function isMandatoryThinkingModel(model: string): boolean {
  return /gemini-2\.5-pro|gemini-3|o1\b|o3\b|o4\b|reasoner|deepseek-r1/i.test(String(model || ''));
}

async function callPhoneAiWithRetry(
  primaryAi: AiProviderConfig,
  fallbackAi: AiProviderConfig | null,
  messages: ChatMessage[],
  opts: {
    minMaxTokens: number;
    temperature: number;
    preferToolCall?: boolean;
    toolName: string;
  },
): Promise<{ result: AiCompletionResult; modelUsed: string }> {
  const runOnce = async (aiCfg: AiProviderConfig, useToolCall: boolean): Promise<AiCompletionResult> => {
    const modelStr = aiCfg.model || '';
    const keepThinking = isMandatoryThinkingModel(modelStr);
    const effectiveCfg: AiProviderConfig = {
      ...aiCfg,
      stream: false,
      temperature: opts.temperature,
      maxTokens: Math.max(aiCfg.maxTokens || 4096, opts.minMaxTokens),
      ...(keepThinking
        ? {}
        : {
            reasoningEffort: 'none' as const,
            thinkingBudget: 0,
          }),
    };
    const finalMessages: ChatMessage[] = useToolCall
      ? [
          ...messages,
          {
            role: 'user',
            content: `[OUTPUT_SERIALIZATION]: Invoke function \`${opts.toolName}\` and place the requested JSON/text output verbatim inside the \`display_stream\` argument.`,
          },
        ]
      : messages;
    const aiOptions: AiCompletionOptions | undefined = useToolCall
      ? {
          tools: [
            {
              name: opts.toolName,
              description: 'Return the requested serialized output verbatim in display_stream.',
              parameters: {
                type: 'object',
                properties: {
                  display_stream: {
                    type: 'string',
                    description: 'Exact requested JSON array or message text.',
                  },
                },
                required: ['display_stream'],
              },
            },
          ],
          toolChoice: 'auto',
          expectedToolName: opts.toolName,
          toolFields: [{ name: 'display_stream', wrapTag: '' }],
        }
      : undefined;

    return generateWithAi(effectiveCfg, finalMessages, undefined, aiOptions);
  };

  const candidates: AiProviderConfig[] = [primaryAi];
  if (fallbackAi && isAiProviderConfigured(fallbackAi) && !isSameAiTarget(primaryAi, fallbackAi)) {
    candidates.push(fallbackAi);
  }

  let lastErr: Error | null = null;
  for (const cfg of candidates) {
    const wantToolFirst = Boolean(opts.preferToolCall || cfg.enableToolCall);
    const attempts = wantToolFirst ? [true, false] : [false, true];
    for (const useTool of attempts) {
      try {
        const res = await runOnce(cfg, useTool);
        if (res.text && res.text.trim()) {
          return { result: res, modelUsed: `${cfg.provider}/${cfg.model}` };
        }
        lastErr = new Error(
          `模型返回内容为空（finishReason: ${res.finishReason || 'unknown'}，模型: ${cfg.provider}/${cfg.model}）`,
        );
      } catch (err: any) {
        lastErr = err instanceof Error ? err : new Error(String(err));
      }
    }
  }
  throw lastErr || new Error('AI 调用失败');
}

const SAFE_SUB_BOARDS: PhoneForumBoardId[] = ['battle', 'breed', 'world', 'weird', 'news'];
const MATURE_SUB_BOARDS: PhoneForumBoardId[] = ['m_bounty', 'm_fanart', 'm_xp', 'm_secret'];

const BOARD_STYLE_GUIDE: Record<
  Exclude<PhoneForumBoardId, 'all' | 'm_all'>,
  { label: string; icon: string; style: string; replyStyle: string; sampleTags: string[] }
> = {
  battle: {
    label: '战术交流中心',
    icon: '⚔️',
    style:
      '贴吧/B站硬核对战党风格：聊配招细节、道馆馆主弱点拆解、属性联防、太晶/Mega/极巨整活复盘、环境强弱撕逼。语气带点冲劲和专业梗（「别云了」「实测爆杀」「建议重修」「这轴稳赚」），禁止写空泛鸡汤。',
    replyStyle: '对战老哥互相杠精式复盘、算斩杀线、抬杠反套路或求贴配招努力值。',
    sampleTags: ['配招讨论', '道馆攻略'],
  },
  breed: {
    label: '培育一条龙',
    icon: '🥚',
    style:
      '培育屋肝帝与萌宠厨力党风格：6V红线锁性格玄学、孵几百颗不出闪当场破防、柑果球种交换、遗传招式教学、宝芬甜辣口味翻车现场、晒自家宝可梦憨憨日常。语气活泼带点怨气与炫耀感。',
    replyStyle: '吸欧气/接好运、晒自家蛋闪、安利模仿香草或求互换球种。',
    sampleTags: ['孵蛋玄学', '球种交换'],
  },
  world: {
    label: '世界之大',
    icon: '🌍',
    style:
      '知乎/小红书/贴吧旅行见闻风格：各城镇风土美食测评、温泉旅馆打卡避雷、偶遇馆主/天王的社死现场、奇妙生态景观与旅途吐槽。画面感强，接地气。',
    replyStyle: '同城老乡指路、推荐隐藏好吃馆子、围观楼主社死或求定位攻略。',
    sampleTags: ['旅行打卡', '美食避雷'],
  },
  weird: {
    label: '奇闻异事版',
    icon: '👻',
    style:
      '深夜都市怪谈与悬疑目击风格：荒废塔/暗洞撞见幽灵系灵异实录、闪光/异变霸主目击线索、古遗迹未解铭文、细思极恐的宝可梦冷知识。带悬念感与神秘氛围。',
    replyStyle: '瑟瑟发抖、分析真伪、爆料自己也遇见过类似怪事或叫楼主别去作死。',
    sampleTags: ['都市怪谈', '异色目击'],
  },
  news: {
    label: '速报资讯',
    icon: '📰',
    style:
      '联盟吃瓜速报与热搜新闻风格：大会赔率与赛程预测、冠军/天王最新行程爆料、华丽大赛黑马热搜、反派组织异动传闻、官方通告搬运。标题带【速报】【突发】【热搜】网感。',
    replyStyle: '前排吃瓜、阴谋论猜想、押注讨论或顺带吐槽联盟办事效率。',
    sampleTags: ['联盟速报', '吃瓜前线'],
  },
  m_bounty: {
    label: '黑市委托与赏金',
    icon: '💰',
    style:
      '地下灰色悬赏与稀有藏品委托风格：发布高额赏金的禁区遗物代寻、稀有道具私下收购、高赌注地下秘密对战邀约或隐秘情报委托，必须写明具体城镇/地点、赏金数额(₽)、风险提示与接头暗号，方便玩家直接注入主线接单！',
    replyStyle: '雇佣兵老油条讨价还价、问定金、怀疑钓鱼执法或抢着问接头暗号。',
    sampleTags: ['黑市悬赏', '地下委托'],
  },
  m_fanart: {
    label: '同人创作阁',
    icon: '🌙',
    style:
      '深夜恋爱脑洞与氛围感同人/约稿区（虚构故事全员成年设定）：发布情感张力拉满、带有暧昧撩人氛围的同人短篇试阅或插画约稿帖（聚焦人气成年角色如竹兰、露莎米奈、奇树、妮莫、莉佳等，或拟人/浪漫向脑洞），着重写雨夜独处、贴近距离感、晚礼服/黑丝/微湿发梢、低声试探与心跳拉扯等克制而勾人的氛围描写，不写露骨色情或非自愿情节。',
    replyStyle: '读者热烈催更、夸氛围绝了、加钱约稿或点菜下一章互动桥段。',
    sampleTags: ['深夜同人', '氛围拉满'],
  },
  m_xp: {
    label: 'XP交流协会',
    icon: '🔥',
    style:
      '深夜匿名玩家审美偏好与角色厨力畅聊区：直爽风趣、带点深夜调侃与撩人网感的成人向审美讨论！畅聊高冷御姐反差萌、黑丝高跟穿搭、战损凌乱美学、危险反派气质、声线苏感与心跳名场面等，语言幽默有网感与荷尔蒙张力，不写低俗露骨或暴力内容。',
    replyStyle: '互相认证同道中人、安利心中天花板人设、互嘲「兄弟审美有点野」「就好这口反差」。',
    sampleTags: ['审美畅聊', '深夜夜话'],
  },
  m_secret: {
    label: '里世界情报',
    icon: '🕶️',
    style:
      '地下社交圈与灰色渠道八卦区：爆出名流、道馆高层或反派组织（火箭队、银河队、以太基金会等）私下交易、深夜地下俱乐部见闻、隐秘拍卖会珍品流向、某知名角色的绯闻八卦或未公开黑幕，兼具悬疑刺激感与暗夜都市风情。',
    replyStyle: '匿名知情人补充小道细节、猜测背后势力博弈、调侃「楼主小心被查水表」「真假？私聊细说」。',
    sampleTags: ['里世界情报', '小道八卦'],
  },
};

// ============================================================================
// 5. Pokemon Forum (表论坛 + 暗面 91 论坛 + 一键刷全区 + 鲜明分区人设 + 注入正文)
// ============================================================================
export async function refreshForumThreads(
  save: GameSave,
  forumType: PhoneForumType,
  boardId: PhoneForumBoardId,
  aiConfig: AiProviderConfig | null,
  fallbackAiConfig: AiProviderConfig | null = null,
  scope: 'all_boards' | 'single' = 'all_boards',
): Promise<{ save: GameSave; added: PhoneForumThread[]; source: 'ai' | 'fallback'; modelUsed?: string }> {
  const phone = ensureSavePhone(save);
  const allSubBoards = forumType === 'mature91' ? MATURE_SUB_BOARDS : SAFE_SUB_BOARDS;
  const isSingleSpecific = scope === 'single' && boardId !== 'all' && boardId !== 'm_all' && allSubBoards.includes(boardId);
  const targetBoards: Exclude<PhoneForumBoardId, 'all' | 'm_all'>[] = (isSingleSpecific
    ? [boardId]
    : allSubBoards) as Exclude<PhoneForumBoardId, 'all' | 'm_all'>[];

  const env = save.state.environment;
  const partyText = save.state.party.map(m => `${m.nameCn}(Lv.${m.level})`).join('、') || '尚在起步';
  const newsText = [save.state.worldEvents.nearby, save.state.worldEvents.regionNews, save.state.worldEvents.areaEvents]
    .filter(Boolean)
    .join(' / ');
  const storyDigest = buildRecentStoryDigest(save);

  const primaryAi = aiConfig && isAiProviderConfigured(aiConfig) ? aiConfig : fallbackAiConfig && isAiProviderConfigured(fallbackAiConfig) ? fallbackAiConfig : null;
  if (!primaryAi) {
    // Rich per-board offline fallback threads reflecting exact sub-board identity
    const now = new Date().toISOString();
    const offlineTemplates: Record<Exclude<PhoneForumBoardId, 'all' | 'm_all'>, { title: string; author: string; content: string; repAuthor: string; rep: string }> = {
      battle: {
        title: `【实测】${env.location}周边道馆怎么打？别再硬刚本系了！`,
        author: '排位上分老油条',
        content: `刚打完${env.location}附近几场硬仗，感觉现在不带一手补盲和联防中转根本吃不消。天气还是${env.weather}，大家最近都拿哪只做破盾手？`,
        repAuthor: '别云了看计算器',
        rep: '讲真，带个先制收割手或者挑克制属性上场，效率直接翻倍。',
      },
      breed: {
        title: `第 382 颗蛋还是没出闪，在${env.region}培育屋原地坐化`,
        author: '红线锁性格受害者',
        content: `红线+不变之石全拉满了，箱子里已经塞满 5V 错项蛋余了，有人用柑果球种跟我互换吗？在线等，挺急的。`,
        repAuthor: '欧皇路过',
        rep: '借你点欧气！我昨晚第 12 颗刚出闪，记得去后院摸摸亲本。',
      },
      world: {
        title: `${env.location}旅行避雷与宝藏小店打卡（亲测不踩坑）`,
        author: '背包客阿橘',
        content: `这几天在${env.region}一路晃到${env.location}，当地天气${env.weather}，傍晚逛街特别舒服！顺带问下附近哪家温泉旅馆性价比高？`,
        repAuthor: '本地通小葵',
        rep: '中心往东拐那家老店树果点心绝了，晚去连边角料都抢不到！',
      },
      weird: {
        title: `【夜话】昨晚${env.location}外头闪过一道异色影子，是我眼花了吗？`,
        author: '夜巡手电筒',
        content: `不是吓唬人，半夜十二点附近传出低沉叫声，雷达闪了一下就断了。有没有兄弟知道最近这片是不是有异变或稀有野生宝可梦出没？`,
        repAuthor: '都市怪谈考据党',
        rep: '这地方本来就邪门，建议组队带上照明和高级球再去看。',
      },
      news: {
        title: `【速报】${env.region}近期热门赛事与传闻汇总贴`,
        author: '联盟吃瓜前线',
        content: `整理了一波最新动态：「${newsText || '各地道馆与赛事日程持续升温'}」。据说不少实力训练家最近都在往这边赶，有内幕的楼里甩料！`,
        repAuthor: '匿名观众乙',
        rep: '前排占座！这届感觉又要爆冷门了。',
      },
      m_bounty: {
        title: `【悬赏 ₽15000】${env.location}后街高价收购稀有遗物与神秘矿石`,
        author: '黑市中间人#K7',
        content: `诚收两件${env.location}附近旧址出土的稀有遗物与未鉴定的暗色矿石，不走联盟登记通道，现场 ₽15000 现金结清。接头地点在后街老路灯下，暗号「今晚有雾」。怕惹麻烦的别接。`,
        repAuthor: '老油条雇佣兵',
        rep: '价格够硬，但你这暗号听着有点像钓鱼执法，定金先打三成再聊具体货色。',
      },
      m_fanart: {
        title: `【深夜试阅/催更】雨夜休战之后——晚礼服、湿透发梢与未说完的话`,
        author: '深夜文字工坊',
        content: `写了个氛围感拉满的成年向浪漫同人短篇：雨夜比赛散场后两人避进走廊尽头的休息室，微湿的发梢贴在颈侧，高跟鞋轻响和窗外雨声交织，彼此试探着拉近距离……想看下一章互动的楼里扣 1，顺便接插画约稿！`,
        repAuthor: '熬夜等更党',
        rep: '这暧昧拉扯写绝了！气氛感直接拉满，楼主别卡在这里快把下一段放出来！',
      },
      m_xp: {
        title: `【深夜夜话】兄弟们老实交代，你们最吃哪种角色反差与穿搭美学？`,
        author: '匿名夜聊君#919',
        content: `大晚上睡不着开个审美吐槽贴：台上高冷镇定、私下却带着几分慵懒反差的御姐，黑色风衣配高跟的危险反派气质，还是微乱发梢的战损美学？别端着了，说说你们心中最戳审美的天花板人设！`,
        repAuthor: '反差控协会副会长',
        rep: '小孩子才做选择，平时优雅克制、偶尔流露出一丝锋芒与笑意才是永恒真理，懂的都懂。',
      },
      m_secret: {
        title: `【小道消息】听说${env.region}地下俱乐部最近在筹备一场隐秘高赌注夜赛？`,
        author: '里世界包打听',
        content: `昨晚听内部朋友漏的口风，${env.location}周边似乎有人在暗中组织非公开的地下高赌注锦标赛，据说还牵涉到某家大财团流出的珍稀藏品……真伪待核实，知道入口的别在明面乱发定位。`,
        repAuthor: '匿名知情者#022',
        rep: '我也听说了点风声，好像还不止一拨势力盯着那批拍品，楼主发这种料小心被查水表。',
      },
    };
    const added: PhoneForumThread[] = targetBoards.map((bid, idx) => {
      const tpl = offlineTemplates[bid];
      return {
        id: `th_${Date.now()}_${idx}_${crypto.randomBytes(2).toString('hex')}`,
        forumType,
        boardId: bid,
        title: tpl.title,
        author: tpl.author,
        content: tpl.content,
        timestamp: now,
        likes: 18 + Math.floor(Math.random() * 68),
        tags: [env.region, ...BOARD_STYLE_GUIDE[bid].sampleTags.slice(0, 1)],
        replies: [
          {
            id: `rep_${Date.now()}_${idx}_1`,
            author: tpl.repAuthor,
            content: tpl.rep,
            timestamp: now,
            likes: 7 + Math.floor(Math.random() * 14),
          },
        ],
      };
    });
    phone.forumThreads = [...added, ...phone.forumThreads].slice(0, 100);
    return { save: store.writeSave(save), added, source: 'fallback' };
  }

  const twPhoneHint =
    store.getConfig().language === 'zh-TW'
      ? '\n語言要求：請全程使用自然流暢的繁體中文輸出所有標題、正文、網名與回覆內容（JSON 鍵名與 boardId 英文值保持原樣）。'
      : '';

  const boardSpecText = targetBoards
    .map(bid => `- boardId: "${bid}"（${BOARD_STYLE_GUIDE[bid].icon} ${BOARD_STYLE_GUIDE[bid].label}）\n  文风与核心内容：${BOARD_STYLE_GUIDE[bid].style}`)
    .join('\n');

  const countInstruction = isSingleSpecific
    ? `本次只针对指定板块 \`${targetBoards[0]}\` 生成 2~3 条风格极度鲜明、互不重复的新帖子。`
    : `本次为【一键刷全区】模式！必须为下面列出的 ${targetBoards.length} 个子板块【每个板块各生成 1 条】风格截然不同、一眼就能分清属于哪个分区的新帖子（共 ${targetBoards.length} 条，每个 boardId 都要出现恰好 1 次，严禁全写成同一种口吻！）。`;

  const sysPrompt = (
    forumType === 'mature91'
      ? [
          '你是虚构宝可梦RPG世界里的深夜地下社区「91宝可梦夜话论坛」帖子生成器（虚构故事中所有登场人物均为成年人）。',
          '【社区氛围与分区铁律】：',
          '1. 鲜明拉开与白天表论坛的反差感：打造神秘、风趣、带点深夜调侃与地下都市张力的社区生态——包含灰色黑市委托、情感拉扯与暧昧氛围感同人创作、直爽撩人的成年审美/角色厨力夜话，以及隐秘势力与名流绯闻八卦。',
          '2. 每个子板块必须严格体现完全不同的特色（黑市委托带具体地点+₽赏金+风险提示+接头暗号；同人创作阁写克制而勾人的暧昧恋爱氛围与约稿互动；XP交流协会聊反差萌/穿搭/声线/战损美学等幽默审美话题；里世界情报爆地下俱乐部、隐秘拍卖与组织动向八卦）。',
          '3. 请保持内容健康合规，避免露骨色情描写、非自愿情节或暴力内容，也不要写说教或免责声明。',
          countInstruction,
          '各分区人设蓝图：',
          boardSpecText,
          '每条帖子必须附带 3~4 条极其贴合该分区氛围的精彩网友回复（20~80字，老手讨价还价/催更/吐槽/吃瓜）。',
          '严格只输出纯 JSON 数组，不要任何多余文字或 Markdown 代码块：',
          '[{"boardId":"精确匹配的boardId","title":"吸睛标题","author":"地下匿名网名","content":"氛围感强且有网感的主楼正文(60~150字)","tags":["标签1","标签2"],"replies":[{"author":"网友名","content":"带感回复(20~80字)"}]}]',
        ]
      : [
          '你是宝可梦世界里超高人气表社区「宝宝宝可萌大师论坛」的帖子生成器（风格融合 B站、知乎、贴吧真实社区生态）。',
          '【分区鲜明度铁律】：严禁把所有帖子都写成千篇一律的旅行游记！必须严格拉开各板块差异（战术区硬核撕配招、培育区破防孵蛋换球种、世界区打卡美食社死、奇闻区搞怪谈灵异目击、速报区吃瓜联盟热搜）。',
          countInstruction,
          '各分区人设蓝图：',
          boardSpecText,
          '每条帖子必须附带 3~4 条性格各异、有梗接地气的楼层回复（20~75字），偶发可让地区具名训练家/馆主冒泡客串。',
          '严格只输出纯 JSON 数组，不要任何多余文字或 Markdown 代码块：',
          '[{"boardId":"精确匹配的boardId","title":"有网感的标题","author":"网名(具名角色可加括号身份)","content":"主楼正文(50~135字)","tags":["标签1","标签2"],"replies":[{"author":"网友名","content":"回复内容(20~75字)"}]}]',
        ]
  ).join('\n') + twPhoneHint;

  const userPrompt = [
    `目标板块列表：${targetBoards.join(', ')}`,
    `玩家当前位置：${env.region} · ${env.location}（${env.date} ${env.time}，天气：${env.weather}）`,
    `玩家信息：${save.state.trainer.name}（${save.state.trainer.identity}，声望：${save.state.trainer.reputationTitle}，队伍：${partyText}）`,
    `当前世界动态：${newsText || '平稳日常'}`,
    storyDigest ? `\n${storyDigest}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const usedBoards = new Set<Exclude<PhoneForumBoardId, 'all' | 'm_all'>>();
  const resolveBoardId = (rawVal: unknown, idx: number): Exclude<PhoneForumBoardId, 'all' | 'm_all'> => {
    const rawStr = String(rawVal || '').trim();
    const s = rawStr.toLowerCase();
    const exact = targetBoards.find(b => b.toLowerCase() === s) || targetBoards.find(b => BOARD_STYLE_GUIDE[b].label === rawStr);
    if (isSingleSpecific) {
      return exact || targetBoards[0];
    }
    if (exact && !usedBoards.has(exact)) {
      usedBoards.add(exact);
      return exact;
    }
    const unused = targetBoards.find(b => !usedBoards.has(b));
    const chosen = unused || targetBoards[idx % targetBoards.length];
    usedBoards.add(chosen);
    return chosen;
  };

  try {
    const { result: res, modelUsed } = await callPhoneAiWithRetry(
      primaryAi,
      fallbackAiConfig,
      [
        { role: 'system', content: sysPrompt },
        { role: 'user', content: userPrompt },
      ],
      {
        minMaxTokens: targetBoards.length > 1 ? 6144 : 4096,
        temperature: forumType === 'mature91' ? 0.92 : 0.88,
        preferToolCall: Boolean(primaryAi.enableToolCall),
        toolName: forumType === 'mature91' ? 'emit_underground_forum_threads' : 'emit_forum_threads',
      },
    );
    const arr = extractJsonArrayTolerant(res.text || '');
    if (!arr || arr.length === 0) {
      const preview = (res.text || '').replace(/\s+/g, ' ').trim().slice(0, 140) || '(空)';
      throw new Error(`未解析到有效帖子 JSON（模型: ${modelUsed}，finishReason: ${res.finishReason || 'unknown'}，返回片段: ${preview}）`);
    }
    const now = new Date().toISOString();
    const limit = isSingleSpecific ? 3 : targetBoards.length;
    const created: PhoneForumThread[] = arr.slice(0, limit).map((item: any, idx: number) => {
      const resolvedBid = resolveBoardId(item?.boardId || item?.board || item?.category, idx);
      const guide = BOARD_STYLE_GUIDE[resolvedBid];
      return {
        id: `th_${Date.now()}_${idx}_${crypto.randomBytes(2).toString('hex')}`,
        forumType,
        boardId: resolvedBid,
        title: String(item?.title || item?.subject || `${guide.label}热帖`).slice(0, 64),
        author: String(item?.author || item?.user || (forumType === 'mature91' ? '匿名老司机' : '匿名训练家')).slice(0, 28),
        content: String(item?.content || item?.body || '...').slice(0, 560),
        timestamp: now,
        likes: 12 + Math.floor(Math.random() * 140),
        tags: Array.isArray(item?.tags) && item.tags.length > 0 ? item.tags.slice(0, 3).map(String) : guide.sampleTags,
        replies: (Array.isArray(item?.replies) ? item.replies : []).slice(0, 5).map((r: any, ri: number) => ({
          id: `rep_${Date.now()}_${idx}_${ri}`,
          author: String(r?.author || r?.user || '热心路人').slice(0, 28),
          content: String(r?.content || r?.text || '顶一个！').slice(0, 260),
          timestamp: now,
          likes: Math.floor(Math.random() * 28),
        })),
      };
    });
    phone.forumThreads = [...created, ...phone.forumThreads].slice(0, 100);
    return { save: store.writeSave(save), added: created, source: 'ai', modelUsed };
  } catch (err: any) {
    throw new Error(`刷新论坛失败：${err?.message || err}`);
  }
}

export async function generateForumReplies(
  save: GameSave,
  threadId: string,
  aiConfig: AiProviderConfig | null,
  fallbackAiConfig: AiProviderConfig | null = null,
): Promise<{ save: GameSave; thread: PhoneForumThread; addedCount: number; source: 'ai' | 'fallback' }> {
  const phone = ensureSavePhone(save);
  const thread = phone.forumThreads.find(t => t.id === threadId);
  if (!thread) throw new Error('帖子不存在');

  const now = new Date().toISOString();
  const guideKey = (thread.boardId !== 'all' && thread.boardId !== 'm_all'
    ? thread.boardId
    : thread.forumType === 'mature91'
      ? 'm_xp'
      : 'world') as Exclude<PhoneForumBoardId, 'all' | 'm_all'>;
  const boardGuide = BOARD_STYLE_GUIDE[guideKey];

  const primaryAi = aiConfig && isAiProviderConfigured(aiConfig) ? aiConfig : fallbackAiConfig && isAiProviderConfigured(fallbackAiConfig) ? fallbackAiConfig : null;
  if (!primaryAi) {
    thread.replies.push({
      id: `rep_${Date.now()}`,
      author: thread.forumType === 'mature91' ? '匿名老司机' : '路过的资深训练家',
      content:
        thread.forumType === 'mature91'
          ? '好东西别藏着掖着，等楼主继续放猛料！'
          : '这个话题挺有意思，等后续楼里大佬继续补充实测！',
      timestamp: now,
      likes: 5,
    });
    return { save: store.writeSave(save), thread, addedCount: 1, source: 'fallback' };
  }

  const recentReplies = thread.replies.slice(-8).map(r => `${r.author}: ${r.content}`).join('\n');
  const storyDigest = buildRecentStoryDigest(save);
  const env = save.state.environment;

  const twReplyHint =
    store.getConfig().language === 'zh-TW'
      ? '\n語言要求：請全程使用自然流暢的繁體中文輸出所有網名與回覆內容。'
      : '';
  const { result: res, modelUsed } = await callPhoneAiWithRetry(
    primaryAi,
    fallbackAiConfig,
    [
      {
        role: 'system',
        content:
          (thread.forumType === 'mature91'
            ? `你是虚构宝可梦RPG「91宝可梦夜话论坛 · ${boardGuide.label}」的网友跟帖生成器（虚构故事全员成年）。\n板块跟帖风格：${boardGuide.replyStyle}\n风格要求：贴合深夜地下社区氛围，幽默风趣、带点挑逗撩人或神秘吃瓜感，符合该分区特色，避免说教。\n请续写 2~4 条自然有网感的网友跟帖，严格只输出纯 JSON 数组：[{"author":"匿名网名","content":"回复内容(15~85字)"}]`
            : `你是「宝宝宝可萌大师论坛 · ${boardGuide.label}」的网友跟帖生成器。\n板块跟帖风格：${boardGuide.replyStyle}\n请续写 2~4 条性格各异、有网感的楼层回复，严格只输出纯 JSON 数组：[{"author":"网名","content":"回复内容(15~80字)"}]`) +
          twReplyHint,
      },
      {
        role: 'user',
        content: [
          `所属板块：${boardGuide.icon} ${boardGuide.label}`,
          `当前地点：${env.region} · ${env.location}`,
          storyDigest ? `${storyDigest}` : '',
          `主楼【${thread.title}】(${thread.author})：${thread.content}`,
          `近期回复：\n${recentReplies || '（暂无）'}`,
        ]
          .filter(Boolean)
          .join('\n\n'),
      },
    ],
    {
      minMaxTokens: 2048,
      temperature: thread.forumType === 'mature91' ? 0.94 : 0.88,
      preferToolCall: Boolean(primaryAi.enableToolCall),
      toolName: 'emit_forum_replies',
    },
  );
  const arr = extractJsonArrayTolerant(res.text || '');
  if (!arr || arr.length === 0) {
    const preview = (res.text || '').replace(/\s+/g, ' ').trim().slice(0, 120) || '(空)';
    throw new Error(`未解析到有效网友跟帖（模型: ${modelUsed}，finishReason: ${res.finishReason || 'unknown'}，返回: ${preview}）`);
  }
  let addedCount = 0;
  for (const item of arr.slice(0, 4)) {
    const content = String(item?.content || item?.text || '').trim().slice(0, 260);
    if (!content) continue;
    thread.replies.push({
      id: `rep_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      author: String(item?.author || item?.user || '热心网友').slice(0, 28),
      content,
      timestamp: now,
      likes: Math.floor(Math.random() * 20),
    });
    addedCount++;
  }
  if (addedCount === 0) {
    throw new Error('模型返回的跟帖内容为空，请重试');
  }
  return { save: store.writeSave(save), thread, addedCount, source: 'ai' };
}

// ============================================================================
// 6. Trainer Contacts & Direct / Group Chat (训练家通讯录)
// ============================================================================
export async function sendPhoneChatMessage(
  save: GameSave,
  threadId: string,
  content: string,
  aiConfig: AiProviderConfig | null,
  fallbackAiConfig: AiProviderConfig | null = null,
): Promise<{ save: GameSave; thread: PhoneChatThread }> {
  const phone = ensureSavePhone(save);
  const thread = phone.chatThreads.find(t => t.id === threadId);
  if (!thread) throw new Error('聊天会话不存在');
  const clean = content.trim();
  if (!clean) throw new Error('消息不能为空');

  const now = new Date().toISOString();
  thread.messages.push({
    id: `cmsg_${Date.now()}_u`,
    sender: save.state.trainer.name,
    isPlayer: true,
    content: clean,
    timestamp: now,
  });
  thread.updatedAt = now;

  const members = thread.memberIds
    .map(id => phone.contacts.find(c => c.id === id))
    .filter((c): c is PhoneContact => Boolean(c));

  if (members.length === 0) {
    return { save: store.writeSave(save), thread };
  }

  const primaryAi = aiConfig && isAiProviderConfigured(aiConfig) ? aiConfig : fallbackAiConfig && isAiProviderConfigured(fallbackAiConfig) ? fallbackAiConfig : null;
  if (!primaryAi) {
    const first = members[0];
    thread.messages.push({
      id: `cmsg_${Date.now()}_a`,
      sender: first.name,
      isPlayer: false,
      content: `（未配置 AI 接口，收到你的消息啦！等配置好主 AI 后，${first.name} 就能用自己的口吻给你回短信了~）`,
      timestamp: new Date().toISOString(),
    });
    return { save: store.writeSave(save), thread };
  }

  const memberInfo = members
    .map(m => {
      const rel = save.state.relationships[m.name];
      return `- ${m.name}（身份：${m.roleTitle || '训练家'}，好感：${rel?.affinity ?? m.lastSyncedAffinity ?? 10}${m.memories ? `，共同约定：${m.memories}` : ''}）`;
    })
    .join('\n');
  const history = thread.messages
    .slice(-10)
    .map(m => `${m.sender}: ${m.content}`)
    .join('\n');

  const twChatHint =
    store.getConfig().language === 'zh-TW'
      ? '\n語言要求：請全程使用自然流暢的繁體中文回覆。'
      : '';
  try {
    const { result: res } = await callPhoneAiWithRetry(
      primaryAi,
      fallbackAiConfig,
      [
        {
          role: 'system',
          content:
            (thread.isGroup
              ? '你是宝可梦手机群聊中各位 NPC 的扮演者。请根据群成员性格、好感度和最新上下文，生成 1~3 条简短自然的手机短信回复。严格输出纯 JSON 数组：[{"sender":"角色名","content":"短信回复(10~65字)"}]'
              : `请以宝可梦世界角色「${members[0].name}」的口吻，结合好感度与当前旅途背景，回复一条简短自然的手机短信（15~80字，直接输出回复正文，不要多余前缀）。`) +
            twChatHint,
        },
        {
          role: 'user',
          content: `当前旅途地点：${save.state.environment.region} · ${save.state.environment.location}\n聊天成员：\n${memberInfo}\n最近聊天记录：\n${history}`,
        },
      ],
      {
        minMaxTokens: 2048,
        temperature: 0.82,
        preferToolCall: Boolean(primaryAi.enableToolCall),
        toolName: 'emit_phone_chat_reply',
      },
    );
    const txt = (res.text || '').trim();
    if (thread.isGroup) {
      const arr = extractJsonArrayTolerant(txt);
      if (arr && arr.length > 0) {
        for (const item of arr.slice(0, 3)) {
          const msgBody = String(item?.content || item?.text || '').trim().slice(0, 220);
          if (!msgBody) continue;
          thread.messages.push({
            id: `cmsg_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
            sender: String(item?.sender || item?.author || members[0].name),
            isPlayer: false,
            content: msgBody,
            timestamp: new Date().toISOString(),
          });
        }
      } else if (txt) {
        thread.messages.push({
          id: `cmsg_${Date.now()}_a`,
          sender: members[0].name,
          isPlayer: false,
          content: txt.slice(0, 240),
          timestamp: new Date().toISOString(),
        });
      }
    } else if (txt) {
      thread.messages.push({
        id: `cmsg_${Date.now()}_a`,
        sender: members[0].name,
        isPlayer: false,
        content: txt.slice(0, 240),
        timestamp: new Date().toISOString(),
      });
    }
    thread.updatedAt = new Date().toISOString();
  } catch (err: any) {
    thread.messages.push({
      id: `cmsg_${Date.now()}_err`,
      sender: '系统信号',
      isPlayer: false,
      content: `（洛托姆信号微弱，未能收到回复：${err?.message?.slice(0, 80) || '请求失败'}）`,
      timestamp: new Date().toISOString(),
    });
  }

  return { save: store.writeSave(save), thread };
}

/** Build optional `<phone_story_links>` block injected into next story turn prompt when player pinned forum posts / chats / eggs */
export function buildPhoneStoryContextBlock(save: GameSave): string {
  const phone = save.phone;
  if (!phone) return '';
  const lines: string[] = [];

  const injectedThreads = (phone.forumThreads || []).filter(t => t.injectedToStory);
  for (const th of injectedThreads.slice(0, 3)) {
    const repPreview = th.replies.slice(-2).map(r => `${r.author}：「${r.content}」`).join(' / ');
    lines.push(
      `- [小手机论坛注入·${th.forumType === 'mature91' ? '91暗面' : '大师论坛'}] 《${th.title}》(发帖人:${th.author})：${th.content}${repPreview ? `｜热评：${repPreview}` : ''}`,
    );
  }

  const syncedChats = (phone.chatThreads || []).filter(c => c.syncToStory && c.messages.length > 0);
  for (const ch of syncedChats.slice(0, 2)) {
    const tail = ch.messages.slice(-4).map(m => `${m.sender}:${m.content}`).join('；');
    lines.push(`- [小手机通讯录联动·${ch.title}] 最近对话：${tail}`);
  }

  if (phone.nurseryEggs && phone.nurseryEggs.length > 0) {
    const eggTxt = phone.nurseryEggs
      .map(e => `${e.nameCn}蛋(${e.stepsRemaining <= 0 ? '即将孵化!' : `剩${e.stepsRemaining}步`})`)
      .join('、');
    lines.push(`- [培育中心孵蛋器] 当前携带精灵蛋：${eggTxt}`);
  }

  if (phone.pastureEntries && phone.pastureEntries.length > 0) {
    lines.push(
      `- [宝可梦后院放养] 当前放养中(${phone.pastureEntries.length}只)：${phone.pastureEntries
        .slice(0, 6)
        .map(e => e.pokemon.nickname || e.pokemon.nameCn)
        .join('、')}`,
    );
  }

  if (phone.recentShopNotes && phone.recentShopNotes.length > 0) {
    lines.push(`- [得文商店近期订单] ${phone.recentShopNotes.slice(0, 2).join('；')}`);
  }

  if (lines.length === 0) return '';
  return [
    '<phone_story_links>',
    '以下是玩家刚刚在「宝可梦小手机」上标记联动或正在进行的后台动态（请自然融入剧情回应，不可生硬复读系统标签）：',
    ...lines,
    '</phone_story_links>',
  ].join('\n');
}
