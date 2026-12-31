import type { NearbyPokemonEntry, PokedexSpecies, TrainerStateSnapshot } from '../../shared/types';
import { store } from './store';

export type BiomeId =
  | 'mine_cave'
  | 'forest'
  | 'meadow_route'
  | 'freshwater'
  | 'ocean_coast'
  | 'snow_ice'
  | 'volcano_desert'
  | 'ruins_ghost'
  | 'power_industrial'
  | 'mountain_cliff'
  | 'urban_town'
  | 'swamp_marsh'
  | 'jungle_tropical'
  | 'sky_peak';

export type RegionKey =
  | 'kanto'
  | 'johto'
  | 'hoenn'
  | 'sinnoh'
  | 'hisui'
  | 'unova'
  | 'kalos'
  | 'alola'
  | 'galar'
  | 'paldea'
  | 'orange'
  | 'orre'
  | 'special';

export interface LocationEncounterDef {
  /** Keywords matched against location string (longest/most specific wins) */
  match: string[];
  region?: RegionKey;
  biome: BiomeId;
  /** Optional label shown in prompt ecology hint */
  label: string;
  /** Core canon Pokémon from the original games/anime for this exact spot */
  core: string[];
  /** Cross-gen Pokémon whose natural habitat strongly matches this exact spot */
  crossGen: string[];
  /** Rare/uncommon highlights (lower pick weight) */
  rare?: string[];
  /** Optional override level range [min, max] when appropriate */
  levelRange?: [number, number];
}

const REGION_GEN_MAP: Record<RegionKey, number[]> = {
  kanto: [1],
  johto: [2, 1],
  hoenn: [3],
  sinnoh: [4],
  hisui: [4, 8],
  unova: [5],
  kalos: [6],
  alola: [7],
  galar: [8],
  paldea: [9],
  orange: [1, 2],
  orre: [2, 3],
  special: [1, 2, 3, 4],
};

function detectRegionKey(regionStr: string): RegionKey {
  const s = regionStr || '';
  if (/关都|關都|kanto/i.test(s)) return 'kanto';
  if (/城都|johto/i.test(s)) return 'johto';
  if (/丰缘|豐緣|hoenn/i.test(s)) return 'hoenn';
  if (/洗翠|hisui/i.test(s)) return 'hisui';
  if (/神奥|神奧|sinnoh/i.test(s)) return 'sinnoh';
  if (/合众|合眾|unova/i.test(s)) return 'unova';
  if (/卡洛斯|kalos/i.test(s)) return 'kalos';
  if (/阿罗拉|阿羅拉|alola/i.test(s)) return 'alola';
  if (/伽勒尔|伽勒爾|铠之孤岛|王冠雪原|galar/i.test(s)) return 'galar';
  if (/帕底亚|帕底亞|北上乡|蓝莓|paldea/i.test(s)) return 'paldea';
  if (/橘子/i.test(s)) return 'orange';
  if (/欧雷|歐雷|orre/i.test(s)) return 'orre';
  return 'special';
}

// Cave/underground flying species that ARE ecologically valid inside mines and caves
const CAVE_FLYING_ALLOW = new Set([
  'zubat', 'golbat', 'crobat',
  'woobat', 'swoobat',
  'noibat', 'noivern',
  'gligar', 'gliscor',
  'aerodactyl', 'archeops', 'archen',
  'minior',
]);

// Cold-climate non-Ice species that naturally inhabit snowy mountains
const SNOW_EXTRA_ALLOW = new Set([
  'sneasel', 'weavile', 'swinub', 'piloswine', 'mamoswine',
  'snover', 'abomasnow', 'stantler', 'teddiursa', 'ursaring',
  'machop', 'machoke', 'meditite', 'medicham', 'noctowl',
  'bronzor', 'bronzong', 'piplup', 'prinplup', 'empoleon',
  'spheal', 'sealeo', 'walrein', 'zorua', 'zoroark',
  'cetoddle', 'cetitan', 'kubfu', 'urshifu',
  'sneaselhisui', 'sneasler', 'zoruahisui', 'zoroarkhisui',
  'avalugghisui', 'braviaryhisui', 'wyrdeer',
]);

// Water-adjacent / coastal cave amphibians valid in flooded caves & gates
const CAVE_WATER_ALLOW = new Set([
  'psyduck', 'golduck', 'wooper', 'quagsire', 'clodsire',
  'barboach', 'whiscash', 'shellos', 'gastrodon', 'slowpoke',
  'marill', 'corphish', 'crawdaunt', 'binacle', 'barbaracle',
  'poliwag', 'poliwhirl', 'tentacool', 'magikarp', 'seel',
  'spheal', 'dewgong', 'tatsugiri', 'chewtle', 'drednaw',
  'basculinwhitestriped', 'basculegion', 'basculegionf', 'qwilfishhisui', 'overqwil',
]);

const BIOME_LORE_REGEX: Record<BiomeId, RegExp> = {
  mine_cave: /洞窟|矿山|礦山|矿坑|礦坑|炭坑|地底|地下|挖掘|岩石|煤炭|矿石|礦石|暗处|暗處|钟乳|鐘乳|隧洞/,
  forest: /森林|树林|樹林|丛林|叢林|树梢|樹梢|树洞|樹洞|树干|樹幹|落叶|落葉|林间|林間|蘑菇/,
  meadow_route: /草原|草丛|草叢|原野|田野|花田|牧场|牧場|道路|山坡|阳光|陽光/,
  freshwater: /湖|河|溪|池塘|泉|淡水|瀑布|湿地|濕地|泳/,
  ocean_coast: /海|洋|港|湾|灣|珊瑚|深海|沙滩|沙灘|潮汐|岛|島/,
  snow_ice: /雪|冰|极寒|極寒|寒冬|冻|凍|雪山|冰川|低温|低溫/,
  volcano_desert: /火山|熔岩|岩浆|岩漿|沙漠|沙暴|沙丘|酷热|酷熱|荒漠|炎热|炎熱/,
  ruins_ghost: /遗迹|遺跡|古墓|墓地|幽暗|废墟|廢墟|塔|洋馆|洋館|鬼|灵魂|靈魂|古代|诅咒|詛咒/,
  power_industrial: /发电|發電|电力|電力|工厂|工廠|钢铁|鋼鐵|机器|機器|铁屑|鐵屑|电磁|電磁|工业|工業|下水道/,
  mountain_cliff: /悬崖|懸崖|峭壁|山脉|山脈|山顶|山頂|岩石山|高山|峡谷|峽谷|岩壁/,
  urban_town: /城市|城镇|城鎮|屋顶|屋頂|街|公园|公園|建筑|建築|屋檐|角落|垃圾|电线|電線/,
  swamp_marsh: /沼泽|沼澤|湿地|濕地|泥|淤泥|芦苇|蘆葦|池|蚊/,
  jungle_tropical: /热带|熱帶|丛林|叢林|雨林|椰|南国|南國|树荫|樹蔭|湿度|濕度/,
  sky_peak: /天空|云|雲|高空|飞翔|飛翔|山巅|山巔|气球|氣球/,
};

const BIOME_BEHAVIORS: Record<BiomeId, string[]> = {
  mine_cave: ['沿岩壁敲打矿石', '倒挂在顶壁打盹', '在暗处警惕观察', '顺着碎石坡滚过', '挖掘岩层寻找矿物', '发出低沉回声'],
  forest: ['在树梢间穿梭', '扒拉树干寻找树果', '躲在灌木后探头', '围绕老树根休息', '在林荫下悠闲觅食'],
  meadow_route: ['在草丛间追逐嬉戏', '迎着微风晒太阳', '警惕地竖起耳朵', '结伴在路旁觅食', '打盹休息'],
  freshwater: ['在水面激起涟漪', '顺着水流缓缓游动', '在岸边水草间探头', '溅起水花嬉戏', '趴在鹅卵石上晾干'],
  ocean_coast: ['随海浪起伏漂浮', '在礁石缝隙穿梭', '跃出海面换气', '沿着沙滩横行觅食', '在浅水区巡游'],
  snow_ice: ['在雪地里留下浅浅脚印', '卷起细碎冰晶', '缩成一团抵御寒风', '在冰面上轻快滑行', '抖落身上的积雪'],
  volcano_desert: ['顶着热浪巡逻', '半埋在温热沙石下', '喷出零星火星', '在滚烫岩缝间攀爬', '顺着沙丘滑下'],
  ruins_ghost: ['从石柱后悄然飘过', '围绕古老纹路盘旋', '发出微弱的幽光', '在寂静走廊里徘徊', '静静凝视来访者'],
  power_industrial: ['吸附在金属管道上', '闪烁微弱的电火花', '沿旧电缆缓缓游走', '好奇地靠近机械声', '在废铁堆旁休眠'],
  mountain_cliff: ['稳稳攀附在峭壁上', '迎着山风展翅盘旋', '滚下几颗碎石', '站在高处俯瞰山道', '在岩棚下躲风'],
  urban_town: ['在屋檐与电线间跳跃', '蹲在长椅旁等投喂', '好奇地张望行人', '在公园草坪打闹', '贴着墙角悄悄溜过'],
  swamp_marsh: ['在泥滩里吐出气泡', '隐藏在芦苇丛中', '缓慢涉过浅水', '扑腾着泥水玩耍', '紧盯着水面动静'],
  jungle_tropical: ['在藤蔓间荡来荡去', '舔食大叶子上的露水', '躲在阔叶阴影里乘凉', '围绕奇异花朵飞舞'],
  sky_peak: ['迎着高空气流滑翔', '停在云端岩柱歇脚', '发出清亮的鸣叫', '盘旋巡视整座山峰'],
};

const BIOME_LABELS: Record<BiomeId, string> = {
  mine_cave: '矿坑/洞窟地下生态',
  forest: '森林/树林生态',
  meadow_route: '草原/道路生态',
  freshwater: '湖泊/河流淡水生态',
  ocean_coast: '海洋/海岸生态',
  snow_ice: '雪原/冰川寒带生态',
  volcano_desert: '火山/沙漠炎热生态',
  ruins_ghost: '遗迹/幽灵古迹生态',
  power_industrial: '发电厂/工业区生态',
  mountain_cliff: '高山/峡谷峭壁生态',
  urban_town: '城镇/街道社区生态',
  swamp_marsh: '沼泽/湿地生态',
  jungle_tropical: '热带雨林/丛林生态',
  sky_peak: '高空/山巅生态',
};

/**
 * Curated 9-Region + Special Areas Canon Encounter Database (150+ entries).
 * Combines core canon game/anime spawns with habitat-matched cross-gen species.
 */
export const CANON_LOCATION_ENCOUNTERS: LocationEncounterDef[] = [
  // ==================== SINNOH (神奥) ====================
  {
    match: ['黑金炭坑', '黑金煤坑', '黑金矿坑'],
    region: 'sinnoh',
    biome: 'mine_cave',
    label: '黑金炭坑（地下煤炭矿道）',
    core: ['geodude', 'zubat', 'onix', 'graveler', 'golbat'],
    crossGen: ['roggenrola', 'rolycoly', 'carkol', 'aron', 'woobat', 'drilbur', 'nacli', 'sableye', 'diglett', 'nosepass', 'rhyhorn', 'timburr'],
    rare: ['cranidos', 'shieldon', 'beldum', 'carbink', 'larvitar'],
  },
  {
    match: ['黑金闸口'],
    region: 'sinnoh',
    biome: 'mine_cave',
    label: '黑金闸口（地下岩洞通道）',
    core: ['zubat', 'psyduck', 'geodude', 'onix', 'machop'],
    crossGen: ['woobat', 'makuhita', 'roggenrola', 'diglett', 'timburr', 'wooper', 'aron'],
    rare: ['golbat', 'graveler', 'carbink'],
  },
  {
    match: ['黑金市', '黑金炭坑博物馆'],
    region: 'sinnoh',
    biome: 'mountain_cliff',
    label: '黑金市（矿业山城周边）',
    core: ['geodude', 'machop', 'onix', 'ponyta', 'kricketot', 'shinx', 'bidoof'],
    crossGen: ['rolycoly', 'timburr', 'aron', 'rockruff', 'roggenrola', 'diglett'],
    rare: ['cranidos', 'shieldon', 'riolu'],
  },
  {
    match: ['双叶镇', '真砂镇', '心齐湖'],
    region: 'sinnoh',
    biome: 'freshwater',
    label: '双叶/真砂·心齐湖畔',
    core: ['starly', 'bidoof', 'magikarp', 'psyduck', 'kricketot', 'shinx', 'budew'],
    crossGen: ['surskit', 'lotad', 'wooper', 'wingull', 'chewtle', 'fletchling'],
    rare: ['feebas', 'eevee'],
  },
  {
    match: ['祝庆市', '祝庆电视台', '宝可表公司'],
    region: 'sinnoh',
    biome: 'urban_town',
    label: '祝庆市（都市与郊外）',
    core: ['shinx', 'starly', 'bidoof', 'abra', 'zubat', 'buneary', 'glameow'],
    crossGen: ['meowth', 'magnemite', 'porygon', 'rotom', 'yamper', 'tandemaus', 'fidough'],
    rare: ['eevee', 'ditto'],
  },
  {
    match: ['花苑镇', '花苑花田'],
    region: 'sinnoh',
    biome: 'meadow_route',
    label: '花苑花田（蜂蜜与花海）',
    core: ['combee', 'buizel', 'pachirisu', 'shellos', 'budew', 'cherubi', 'burmy', 'wurmple'],
    crossGen: ['flabebe', 'cutiefly', 'petilil', 'gossifleur', 'smoliv', 'applin'],
    rare: ['vespiquen', 'heracross', 'munchlax'],
  },
  {
    match: ['山谷发电厂'],
    region: 'sinnoh',
    biome: 'power_industrial',
    label: '山谷发电厂',
    core: ['buizel', 'shellos', 'pachirisu', 'mareep', 'elekid', 'magnemite', 'voltorb'],
    crossGen: ['shinx', 'joltik', 'helioptile', 'charjabug', 'toxel', 'tadbulb', 'pawmi'],
    rare: ['drifloon', 'rotom', 'pikachu'],
  },
  {
    match: ['百代森林', '迷幻之森', '毒粉蛾花田'],
    region: 'sinnoh',
    biome: 'forest',
    label: '百代森林（深幽古林）',
    core: ['wurmple', 'silcoon', 'cascoon', 'beautifly', 'dustox', 'buneary', 'budew', 'murkrow', 'misdreavus', 'kricketot', 'scizor'],
    crossGen: ['caterpie', 'weedle', 'shroomish', 'foongus', 'phantump', 'morelull', 'impidimp', 'tarountula'],
    rare: ['heracross', 'scyther', 'pinsir'],
  },
  {
    match: ['森之洋馆'],
    region: 'sinnoh',
    biome: 'ruins_ghost',
    label: '森之洋馆（幽灵古宅）',
    core: ['gastly', 'haunter', 'misdreavus', 'rotom'],
    crossGen: ['litwick', 'shuppet', 'duskull', 'phantump', 'polteageist', 'greavard', 'mimikyu'],
    rare: ['gengar', 'spiritomb'],
  },
  {
    match: ['百代市', '百代历史博物馆', '银河百代大楼'],
    region: 'sinnoh',
    biome: 'urban_town',
    label: '百代市（古镇与林缘）',
    core: ['budew', 'buneary', 'ponyta', 'machop', 'stunky', 'chingling', 'staravia'],
    crossGen: ['roserade', 'growlithe', 'meowth', 'rockruff', 'nickit'],
    rare: ['riolu', 'eevee'],
  },
  {
    match: ['迷幻洞窟', '荒芜小道'],
    region: 'sinnoh',
    biome: 'mine_cave',
    label: '迷幻洞窟（地下隐秘岩洞）',
    core: ['zubat', 'geodude', 'bronzor', 'gible', 'onix'],
    crossGen: ['woobat', 'roggenrola', 'drilbur', 'bagon', 'deino', 'axew', 'carbink'],
    rare: ['gabite', 'larvitar', 'beldum'],
  },
  {
    match: ['天冠山', '枪之柱', '山之遗迹', '暗影山'],
    region: 'sinnoh',
    biome: 'mountain_cliff',
    label: '天冠山（神奥脊梁雪峰）',
    core: ['geodude', 'graveler', 'machop', 'machoke', 'meditite', 'clefairy', 'bronzor', 'chingling', 'snover', 'abomasnow', 'absol', 'feebas'],
    crossGen: ['aron', 'lairon', 'roggenrola', 'carbink', 'noibat', 'jangmoo', 'cetoddle'],
    rare: ['gible', 'larvitar', 'beldum'],
  },
  {
    match: ['家缘市', '自豪的后院', '互动广场', '华丽大赛会场'],
    region: 'sinnoh',
    biome: 'urban_town',
    label: '家缘市（广场与后院）',
    core: ['staravia', 'roselia', 'kricketune', 'pichu', 'pikachu', 'cleffa', 'igglybuff', 'happiny', 'eevee', 'bonsly', 'mimejr'],
    crossGen: ['skitty', 'buneary', 'minccino', 'milcery', 'fidough', 'smoliv'],
    rare: ['riolu', 'ralts'],
  },
  {
    match: ['迷失塔', '灵魂之塔', '送行之泉'],
    region: 'sinnoh',
    biome: 'ruins_ghost',
    label: '迷失塔/送行之泉',
    core: ['gastly', 'zubat', 'duskull', 'misdreavus', 'murkrow', 'haunter', 'dusclops'],
    crossGen: ['shuppet', 'litwick', 'yamask', 'phantump', 'sandygast', 'greavard'],
    rare: ['spiritomb', 'dreepy'],
  },
  {
    match: ['随意镇', '随意遗迹', '神和镇', '神和镇历史研究所', '米季纳'],
    region: 'sinnoh',
    biome: 'ruins_ghost',
    label: '随意/神和古代遗迹',
    core: ['unown', 'geodude', 'zubat', 'bronzor', 'hippopotas', 'gastrodon', 'psyduck', 'swablu', 'bibarel'],
    crossGen: ['baltoy', 'sigilyph', 'yamask', 'golett', 'elgyem', 'stonjourner'],
    rare: ['riolu', 'ralts', 'zorua'],
  },
  {
    match: ['帷幕市', '银河帷幕大楼', '天然鸟之森'],
    region: 'sinnoh',
    biome: 'urban_town',
    label: '帷幕市（崖边商圈）',
    core: ['machop', 'machoke', 'houndour', 'staravia', 'ponyta', 'kadabra', 'girafarig', 'kricketune'],
    crossGen: ['makuhita', 'meditite', 'mankey', 'riolu', 'scraggy', 'pawniard'],
    rare: ['porygon', 'eevee'],
  },
  {
    match: ['野原市', '大湿地', '可达鸭之湖', '隐泉之路'],
    region: 'sinnoh',
    biome: 'swamp_marsh',
    label: '野原市·大湿地',
    core: ['wooper', 'quagsire', 'croagunk', 'carnivine', 'skorupi', 'yanma', 'barboach', 'marill', 'tangela', 'tropius', 'bibarel', 'staravia'],
    crossGen: ['lotad', 'mudkip', 'goomy', 'tympole', 'stunfisk', 'clodsire', 'wattrel'],
    rare: ['kangaskhan', 'drapion', 'yanmega'],
  },
  {
    match: ['水脉市', '水脉图书馆', '多多罗钢铁厂'],
    region: 'sinnoh',
    biome: 'power_industrial',
    label: '水脉市（海港与钢铁厂）',
    core: ['magnemite', 'magneton', 'shellos', 'gastrodon', 'wingull', 'pelipper', 'tentacool', 'finneon', 'buizel', 'electabuzz'],
    crossGen: ['klink', 'aron', 'beldum', 'tinkatink', 'varoom', 'corphish'],
    rare: ['rotom', 'scizor'],
  },
  {
    match: ['钢铁岛'],
    region: 'sinnoh',
    biome: 'mine_cave',
    label: '钢铁岛（废弃钢矿）',
    core: ['onix', 'steelix', 'graveler', 'golbat', 'riolu', 'aron', 'lairon', 'mawile', 'sableye'],
    crossGen: ['klink', 'ferroseed', 'roggenrola', 'durant', 'cufant', 'orthworm', 'tinkatink', 'beldum'],
    rare: ['lucario', 'metang', 'scizor'],
  },
  {
    match: ['雪峰市', '雪峰神殿', '睿智湖'],
    region: 'sinnoh',
    biome: 'snow_ice',
    label: '雪峰市（冰原与神殿）',
    core: ['snover', 'abomasnow', 'sneasel', 'snorunt', 'swinub', 'piloswine', 'meditite', 'medicham', 'machoke', 'noctowl', 'glalie'],
    crossGen: ['cubchoo', 'vanillite', 'bergmite', 'snom', 'cetoddle', 'spheal', 'cryogonal', 'vulpix'],
    rare: ['froslass', 'mamoswine', 'weavile'],
  },
  {
    match: ['滨海市', '滨海塔', '导航灯塔', '立志湖'],
    region: 'sinnoh',
    biome: 'ocean_coast',
    label: '滨海市（晴朗海岸灯塔）',
    core: ['luxio', 'floatzel', 'pelipper', 'tentacruel', 'mantyke', 'remoraid', 'electabuzz', 'pikachu', 'chatot'],
    crossGen: ['wattrel', 'kilowattrel', 'chinchou', 'lapras', 'spheal', 'dhelmise', 'sandygast'],
    rare: ['ampharos', 'dragonair'],
  },
  {
    match: ['严酷山', '严酷山火口'],
    region: 'sinnoh',
    biome: 'volcano_desert',
    label: '严酷山（活火山洞窟）',
    core: ['slugma', 'magcargo', 'magmar', 'numel', 'camerupt', 'torkoal', 'rhyhorn', 'rhydon', 'graveler', 'golbat', 'weezing', 'skarmory'],
    crossGen: ['salandit', 'rolycoly', 'turtonator', 'charcadet', 'darumaka', 'heatmor'],
    rare: ['larvesta', 'beldum', 'larvitar'],
  },
  {
    match: ['战斗区', '生存区', '名胜区', '铃兰岛', '冠军之路'],
    region: 'sinnoh',
    biome: 'mountain_cliff',
    label: '神奥北部群岛/冠军之路',
    core: ['graveler', 'onix', 'steelix', 'golbat', 'rhydon', 'gabite', 'medicham', 'machoke', 'floatzel', 'roselia', 'raticate', 'banette', 'cacturne'],
    crossGen: ['tyranitar', 'aggron', 'hydreigon', 'noivern', 'kommoo', 'baxcalibur'],
    rare: ['garchomp', 'metagross', 'dragonite'],
  },
  {
    match: ['归途洞窟', '满月岛', '新月岛'],
    region: 'sinnoh',
    biome: 'ruins_ghost',
    label: '归途洞窟/满月新月岛',
    core: ['golbat', 'graveler', 'bronzong', 'golduck', 'haunter', 'duskull', 'misdreavus', 'clefairy'],
    crossGen: ['zoroark', 'chandelure', 'trevenant', 'mimikyu', 'ceruledge', 'gengar'],
    rare: ['spiritomb', 'dreepy'],
  },
  {
    match: ['巨金怪之山', '琥珀之城', '路卡利欧'],
    region: 'sinnoh',
    biome: 'mountain_cliff',
    label: '神奥秘境山峰',
    core: ['beldum', 'metang', 'riolu', 'lucario', 'aron', 'onix', 'bronzor', 'meditite'],
    crossGen: ['jangmoo', 'tinkatink', 'rockruff', 'noibat'],
    rare: ['metagross', 'absol'],
  },
  {
    match: ['白杨镇', '时空之塔', '花之乐园'],
    region: 'sinnoh',
    biome: 'meadow_route',
    label: '白杨镇/花园丘陵',
    core: ['budew', 'roselia', 'combee', 'pachirisu', 'buneary', 'staravia', 'lickitung', 'cherrim'],
    crossGen: ['flabebe', 'cutiefly', 'sylveon', 'gossifleur'],
    rare: ['shaymin', 'eevee'],
  },

  // ==================== KANTO (关都) ====================
  {
    match: ['真新镇', '大木研究所'],
    region: 'kanto',
    biome: 'meadow_route',
    label: '真新镇（1号道路草原）',
    core: ['pidgey', 'rattata', 'caterpie', 'spearow', 'oddish', 'bellsprout'],
    crossGen: ['zigzagoon', 'starly', 'bidoof', 'wooloo', 'lechonk', 'fletchling'],
    rare: ['bulbasaur', 'charmander', 'squirtle', 'pikachu'],
  },
  {
    match: ['常青市', '常青森林'],
    region: 'kanto',
    biome: 'forest',
    label: '常青森林（虫系林海）',
    core: ['caterpie', 'metapod', 'weedle', 'kakuna', 'pikachu', 'pidgey', 'oddish', 'bulbasaur'],
    crossGen: ['wurmple', 'sewaddle', 'grubbin', 'blipbug', 'tarountula', 'shroomish'],
    rare: ['butterfree', 'beedrill', 'scyther', 'pinsir'],
  },
  {
    match: ['深灰市', '深灰科学博物馆'],
    region: 'kanto',
    biome: 'mountain_cliff',
    label: '深灰市（岩石山城）',
    core: ['geodude', 'onix', 'sandshrew', 'nidoranm', 'nidoranf', 'spearow', 'mankey'],
    crossGen: ['roggenrola', 'aron', 'rockruff', 'nacli', 'timburr'],
    rare: ['aerodactyl', 'kabuto', 'omanyte'],
  },
  {
    match: ['地鼠洞穴'],
    region: 'kanto',
    biome: 'mine_cave',
    label: '地鼠洞穴（地下隧道）',
    core: ['diglett', 'dugtrio'],
    crossGen: ['drilbur', 'excadrill', 'sandshrew', 'trapinch', 'wiglett', 'geodude'],
    rare: ['alolan-diglett', 'onix'],
  },
  {
    match: ['月见山', '月见山广场'],
    region: 'kanto',
    biome: 'mine_cave',
    label: '月见山（月之石洞窟）',
    core: ['zubat', 'geodude', 'paras', 'clefairy', 'jigglypuff', 'sandshrew', 'onix'],
    crossGen: ['woobat', 'munna', 'minior', 'carbink', 'lunatone', 'solrock', 'roggenrola'],
    rare: ['clefable', 'kabuto', 'omanyte'],
  },
  {
    match: ['华蓝洞窟'],
    region: 'kanto',
    biome: 'mine_cave',
    label: '华蓝洞窟（深层秘洞）',
    core: ['golbat', 'golduck', 'magneton', 'kadabra', 'sandslash', 'graveler', 'parasect', 'venomoth', 'chansey', 'ditto', 'rhydon', 'machoke'],
    crossGen: ['gabite', 'metang', 'lucario', 'noivern', 'excadrill', 'gengar'],
    rare: ['snorlax', 'dragonite'],
  },
  {
    match: ['华蓝市', '正辉', '黄金桥', '白色海岬'],
    region: 'kanto',
    biome: 'freshwater',
    label: '华蓝市（水系溪谷海岸）',
    core: ['psyduck', 'poliwag', 'goldeen', 'staryu', 'magikarp', 'krabby', 'horsea', 'abra', 'bellsprout', 'oddish', 'squirtle'],
    crossGen: ['lotad', 'buizel', 'marill', 'wingull', 'arrokuda', 'chewtle'],
    rare: ['lapras', 'dratini', 'slowpoke'],
  },
  {
    match: ['枯叶市', '枯叶港', '圣特安努号', '枯叶森林'],
    region: 'kanto',
    biome: 'ocean_coast',
    label: '枯叶市（港口与电系街区）',
    core: ['voltorb', 'magnemite', 'pikachu', 'drowzee', 'ekans', 'spearow', 'tentacool', 'magikarp', 'shellder', 'krabby'],
    crossGen: ['wingull', 'wattrel', 'mareep', 'elekid', 'yamper', 'corphish'],
    rare: ['raichu', 'farfetchd'],
  },
  {
    match: ['岩山隧道'],
    region: 'kanto',
    biome: 'mine_cave',
    label: '岩山隧道（漆黑岩洞）',
    core: ['zubat', 'geodude', 'machop', 'onix', 'cubone', 'rhyhorn', 'charmander'],
    crossGen: ['roggenrola', 'aron', 'woobat', 'drilbur', 'makuhita', 'sableye', 'rolycoly'],
    rare: ['kangaskhan', 'marowak', 'hitmonchan'],
  },
  {
    match: ['无人发电厂', '潮汐发电厂'],
    region: 'kanto',
    biome: 'power_industrial',
    label: '无人发电厂',
    core: ['pikachu', 'voltorb', 'electrode', 'magnemite', 'magneton', 'electabuzz', 'grimer', 'koffing'],
    crossGen: ['elekid', 'joltik', 'klink', 'charjabug', 'toxel', 'rotom', 'pawmi', 'varoom'],
    rare: ['raichu', 'magnezone'],
  },
  {
    match: ['紫苑镇', '宝可梦塔', '灵魂之家'],
    region: 'kanto',
    biome: 'ruins_ghost',
    label: '紫苑镇·宝可梦塔',
    core: ['gastly', 'haunter', 'cubone', 'marowak', 'vulpix', 'growlithe', 'meowth'],
    crossGen: ['misdreavus', 'shuppet', 'litwick', 'phantump', 'greavard', 'mimikyu'],
    rare: ['gengar', 'duskull'],
  },
  {
    match: ['玉虹市', '金黄市', '西尔佛', '格斗道场', '玉虹大学'],
    region: 'kanto',
    biome: 'urban_town',
    label: '玉虹/金黄都市圈',
    core: ['meowth', 'abra', 'kadabra', 'pidgeotto', 'vulpix', 'growlithe', 'eevee', 'grimer', 'mankey', 'machop', 'porygon'],
    crossGen: ['glameow', 'minccino', 'yamper', 'tandemaus', 'fidough', 'rotom'],
    rare: ['snorlax', 'chansey', 'hitmonlee'],
  },
  {
    match: ['浅红市', '狩猎地带', '宝可梦保护区'],
    region: 'kanto',
    biome: 'swamp_marsh',
    label: '浅红市·狩猎地带',
    core: ['nidorino', 'nidorina', 'exeggcute', 'rhyhorn', 'tauros', 'kangaskhan', 'scyther', 'pinsir', 'tangela', 'venonat', 'paras', 'dratini', 'psyduck', 'chansey'],
    crossGen: ['hippopotas', 'skiddo', 'bouffalant', 'mudbray', 'doduo', 'girafarig'],
    rare: ['dragonair', 'lapras'],
  },
  {
    match: ['双子岛'],
    region: 'kanto',
    biome: 'snow_ice',
    label: '双子岛（冰海洞窟）',
    core: ['seel', 'dewgong', 'shellder', 'cloyster', 'slowpoke', 'slowbro', 'golbat', 'krabby', 'staryu', 'jynx', 'psyduck'],
    crossGen: ['spheal', 'snorunt', 'bergmite', 'cetoddle', 'swinub', 'sneasel'],
    rare: ['lapras', 'articuno'],
  },
  {
    match: ['红莲镇', '红莲火山', '宝可梦屋'],
    region: 'kanto',
    biome: 'volcano_desert',
    label: '红莲镇·火山与古宅',
    core: ['growlithe', 'vulpix', 'ponyta', 'magmar', 'grimer', 'muk', 'koffing', 'weezing', 'rattata', 'raticate', 'tentacool'],
    crossGen: ['slugma', 'numel', 'torkoal', 'salandit', 'rolycoly', 'charcadet'],
    rare: ['ditto', 'arcanine', 'ninetales'],
  },
  {
    match: ['石英高原', '冠军之路', '白银山'],
    region: 'kanto',
    biome: 'mountain_cliff',
    label: '石英/冠军之路/白银山',
    core: ['onix', 'machoke', 'graveler', 'golbat', 'marowak', 'venomoth', 'arbok', 'sandslash', 'rhydon', 'golduck', 'ursaring', 'donphan', 'sneasel', 'pupitar'],
    crossGen: ['aggron', 'gabite', 'hydreigon', 'noivern', 'kommoo', 'baxcalibur'],
    rare: ['tyranitar', 'dragonite', 'larvitar'],
  },
  {
    match: ['欧鲁德朗', '世界初始之树'],
    region: 'kanto',
    biome: 'forest',
    label: '世界初始之树（古代生态）',
    core: ['riolu', 'lucario', 'mew', 'pidgeot', 'butterfree', 'aron', 'onix', 'cradily', 'armaldo'],
    crossGen: ['kabutops', 'omastar', 'aerodactyl', 'tropius', 'swablu', 'feebas'],
    rare: ['lucario', 'fossil'],
  },

  // ==================== JOHTO (城都) ====================
  {
    match: ['若叶镇', '吉花市'],
    region: 'johto',
    biome: 'meadow_route',
    label: '若叶/吉花镇郊外',
    core: ['sentret', 'pidgey', 'hoothoot', 'ledyba', 'spinarak', 'rattata', 'hoppip', 'poliwag'],
    crossGen: ['zigzagoon', 'starly', 'bunnelby', 'skwovet', 'lechonk'],
    rare: ['chikorita', 'cyndaquil', 'totodile'],
  },
  {
    match: ['桔梗市', '喇叭芽之塔'],
    region: 'johto',
    biome: 'ruins_ghost',
    label: '桔梗市·喇叭芽之塔',
    core: ['bellsprout', 'weepinbell', 'gastly', 'rattata', 'hoothoot', 'pidgey', 'geodude', 'mareep', 'wooper'],
    crossGen: ['misdreavus', 'shuppet', 'phantump', 'fletchling', 'hoppip'],
    rare: ['togepi', 'onix'],
  },
  {
    match: ['阿露福遗迹'],
    region: 'johto',
    biome: 'ruins_ghost',
    label: '阿露福遗迹（未知图腾石室）',
    core: ['unown', 'natu', 'xatu', 'smeargle', 'wooper', 'quagsire'],
    crossGen: ['baltoy', 'sigilyph', 'bronzor', 'yamask', 'elgyem', 'stonjourner'],
    rare: ['omanyte', 'kabuto'],
  },
  {
    match: ['黑暗洞穴'],
    region: 'johto',
    biome: 'mine_cave',
    label: '黑暗洞穴（暗系岩洞）',
    core: ['geodude', 'zubat', 'dunsparce', 'teddiursa', 'wobbuffet', 'graveler', 'golbat'],
    crossGen: ['roggenrola', 'woobat', 'sableye', 'mawile', 'drilbur', 'nacli'],
    rare: ['larvitar', 'wynaut'],
  },
  {
    match: ['桧皮镇', '呆呆兽之井', '栎树林', '互连洞'],
    region: 'johto',
    biome: 'forest',
    label: '桧皮镇·栎树林与古井',
    core: ['slowpoke', 'zubat', 'caterpie', 'weedle', 'oddish', 'paras', 'farfetchd', 'pineco', 'heracross', 'spearow', 'ekans', 'wooper'],
    crossGen: ['shroomish', 'phantump', 'tarountula', 'applin', 'woobat'],
    rare: ['scyther', 'slowbro', 'pinsir'],
  },
  {
    match: ['满金市', '自然公园', '哞哞牧场'],
    region: 'johto',
    biome: 'meadow_route',
    label: '满金市·自然公园与牧场',
    core: ['caterpie', 'weedle', 'sunkern', 'miltank', 'tauros', 'snubbull', 'drowzee', 'abra', 'nidoranm', 'nidoranf', 'scyther', 'pinsir', 'ditto'],
    crossGen: ['mareep', 'wooloo', 'skiddo', 'mudbray', 'fidough', 'smoliv'],
    rare: ['eevee', 'heracross', 'chansey'],
  },
  {
    match: ['缘朱市', '烧焦塔', '铃铛塔'],
    region: 'johto',
    biome: 'ruins_ghost',
    label: '缘朱市·烧焦塔/铃铛塔',
    core: ['koffing', 'rattata', 'zubat', 'magmar', 'gastly', 'misdreavus', 'stantler', 'growlithe', 'vulpix', 'hoothoot'],
    crossGen: ['litwick', 'shuppet', 'duskull', 'yamask', 'ninetales', 'zorua'],
    rare: ['espeon', 'umbreon', 'larvesta'],
  },
  {
    match: ['浅葱市', '湛蓝市', '漩涡岛', '浅葱灯塔'],
    region: 'johto',
    biome: 'ocean_coast',
    label: '浅葱/湛蓝海岸与漩涡岛',
    core: ['tentacool', 'krabby', 'kingler', 'shuckle', 'mantine', 'chinchou', 'corsola', 'staryu', 'shellder', 'seel', 'horsea', 'magikarp'],
    crossGen: ['wingull', 'frillish', 'mareanie', 'finizen', 'dhelmise', 'sandygast'],
    rare: ['lapras', 'steelix'],
  },
  {
    match: ['卡吉镇', '愤怒之湖', '擂钵山'],
    region: 'johto',
    biome: 'freshwater',
    label: '卡吉镇·愤怒之湖',
    core: ['magikarp', 'gyarados', 'girafarig', 'mareep', 'venonat', 'flaaffy', 'tyrogue', 'machop', 'geodude', 'zubat', 'marill'],
    crossGen: ['buizel', 'lotad', 'wooper', 'feebas', 'tatsugiri'],
    rare: ['gyarados', 'tyrogue'],
  },
  {
    match: ['冰雪通路'],
    region: 'johto',
    biome: 'snow_ice',
    label: '冰雪通路（冰晶隧洞）',
    core: ['swinub', 'delibird', 'sneasel', 'jynx', 'golbat', 'zubat'],
    crossGen: ['snorunt', 'spheal', 'bergmite', 'snom', 'cubchoo', 'cetoddle', 'vanillite'],
    rare: ['piloswine', 'weavile'],
  },
  {
    match: ['烟墨市', '龙穴', '龙之圣域', '喷火龙山谷'],
    region: 'johto',
    biome: 'mountain_cliff',
    label: '烟墨市·龙穴与圣域',
    core: ['dratini', 'dragonair', 'magikarp', 'horsea', 'gligar', 'teddiursa', 'skarmory', 'graveler', 'donphan'],
    crossGen: ['bagon', 'axew', 'deino', 'goomy', 'jangmoo', 'dreepy', 'frigibax', 'charizard'],
    rare: ['dragonite', 'larvitar', 'skarmory'],
  },
  {
    match: ['奥多马雷'],
    region: 'johto',
    biome: 'ocean_coast',
    label: '水都奥多马雷（水巷之城）',
    core: ['corsola', 'wingull', 'lapras', 'staryu', 'marill', 'chinchou', 'smeargle', 'mantine'],
    crossGen: ['popplio', 'brionne', 'finizen', 'tatsugiri', 'wattrel'],
    rare: ['espeon', 'milotic'],
  },

  // ==================== HOENN (丰缘) ====================
  {
    match: ['未白镇', '古玫镇', '橙华市'],
    region: 'hoenn',
    biome: 'meadow_route',
    label: '未白/橙华草地',
    core: ['poochyena', 'zigzagoon', 'wurmple', 'taillow', 'seedot', 'lotad', 'ralts', 'slakoth', 'wingull'],
    crossGen: ['starly', 'shinx', 'fletchling', 'wooloo', 'lechonk'],
    rare: ['ralts', 'mudkip', 'treecko', 'torchic'],
  },
  {
    match: ['橙华森林'],
    region: 'hoenn',
    biome: 'forest',
    label: '橙华森林（树果虫林）',
    core: ['wurmple', 'silcoon', 'cascoon', 'shroomish', 'slakoth', 'taillow', 'poochyena', 'nincada'],
    crossGen: ['caterpie', 'weedle', 'sewaddle', 'tarountula', 'phantump', 'applin'],
    rare: ['breloom', 'vigoroth', 'ninjask'],
  },
  {
    match: ['卡那兹市', '卡绿隧道', '绿茵镇'],
    region: 'hoenn',
    biome: 'mine_cave',
    label: '卡那兹/卡绿隧道',
    core: ['whismur', 'loudred', 'geodude', 'nincada', 'skitty', 'abra', 'taillow'],
    crossGen: ['woobat', 'noibat', 'roggenrola', 'aron', 'diglett', 'timburr'],
    rare: ['exploud', 'nosepass'],
  },
  {
    match: ['石之洞窟', '武斗镇'],
    region: 'hoenn',
    biome: 'mine_cave',
    label: '石之洞窟（海岛矿洞）',
    core: ['zubat', 'makuhita', 'geodude', 'aron', 'sableye', 'mawile', 'nosepass', 'abra'],
    crossGen: ['roggenrola', 'woobat', 'carbink', 'nacli', 'drilbur', 'rolycoly'],
    rare: ['hariyama', 'lairon', 'beldum'],
  },
  {
    match: ['凯那市', '海紫堇'],
    region: 'hoenn',
    biome: 'ocean_coast',
    label: '凯那市（海洋港口）',
    core: ['wingull', 'pelipper', 'tentacool', 'carvanha', 'wailmer', 'electrike', 'plusle', 'minun', 'magikarp'],
    crossGen: ['frillish', 'mareanie', 'finizen', 'wattrel', 'sandygast'],
    rare: ['sharpedo', 'wailord', 'milotic'],
  },
  {
    match: ['紫堇市', '新紫堇'],
    region: 'hoenn',
    biome: 'power_industrial',
    label: '紫堇市·新紫堇发电区',
    core: ['magnemite', 'magneton', 'voltorb', 'electrode', 'electrike', 'plusle', 'minun', 'gulpin', 'illumise', 'volbeat'],
    crossGen: ['shinx', 'joltik', 'klink', 'charjabug', 'toxel', 'tadbulb', 'pawmi'],
    rare: ['manectric', 'magnezone', 'rotom'],
  },
  {
    match: ['秋叶镇', '流星瀑布'],
    region: 'hoenn',
    biome: 'mine_cave',
    label: '流星瀑布（星陨洞窟）',
    core: ['zubat', 'golbat', 'lunatone', 'solrock', 'bagon', 'shelgon', 'spinda', 'swablu', 'zangoose', 'seviper'],
    crossGen: ['minior', 'clefairy', 'noibat', 'deino', 'gible', 'carbink'],
    rare: ['salamence', 'altaria', 'metang'],
  },
  {
    match: ['烟囱山', '凹凸山道', '烈焰小径', '釜炎镇'],
    region: 'hoenn',
    biome: 'volcano_desert',
    label: '烟囱山·烈焰小径火山带',
    core: ['numel', 'torkoal', 'slugma', 'koffing', 'grimer', 'machop', 'spoink', 'cacnea', 'trapinch'],
    crossGen: ['salandit', 'rolycoly', 'charcadet', 'darumaka', 'turtonator', 'sandile'],
    rare: ['camerupt', 'flygon', 'magmar'],
  },
  {
    match: ['茵郁市'],
    region: 'hoenn',
    biome: 'jungle_tropical',
    label: '茵郁市（树屋与湿地林）',
    core: ['tropius', 'kecleon', 'linoone', 'oddish', 'gloom', 'marill', 'wingull', 'swablu', 'castform'],
    crossGen: ['bounsweet', 'fomantis', 'rowlet', 'komala', 'passimian'],
    rare: ['absol', 'altaria', 'milotic'],
  },
  {
    match: ['送神山'],
    region: 'hoenn',
    biome: 'ruins_ghost',
    label: '送神山（墓园与雾山）',
    core: ['shuppet', 'duskull', 'vulpix', 'meditite', 'chimecho', 'wingull', 'banette', 'dusclops'],
    crossGen: ['gastly', 'misdreavus', 'litwick', 'phantump', 'mimikyu', 'greavard'],
    rare: ['absol', 'chimecho'],
  },
  {
    match: ['水静市', '狩猎地带'],
    region: 'hoenn',
    biome: 'swamp_marsh',
    label: '水静市·丰缘狩猎地带',
    core: ['girafarig', 'phanpy', 'doduo', 'natu', 'rhyhorn', 'heracross', 'pinsir', 'psyduck', 'marill', 'oddish', 'pikachu'],
    crossGen: ['croagunk', 'mudbray', 'skiddo', 'bouffalant', 'goomy'],
    rare: ['heracross', 'donphan', 'milotic'],
  },
  {
    match: ['浅滩洞穴', '绿岭市'],
    region: 'hoenn',
    biome: 'snow_ice',
    label: '绿岭/浅滩洞穴（潮汐冰窟）',
    core: ['spheal', 'sealeo', 'snorunt', 'zubat', 'golbat', 'tentacool', 'wailmer', 'wingull', 'corphish'],
    crossGen: ['bergmite', 'cetoddle', 'swinub', 'sneasel', 'snom'],
    rare: ['glalie', 'walrein', 'metang'],
  },
  {
    match: ['琉璃市', '起源洞窟', '觉醒神殿', '暮水镇', '彩幽市'],
    region: 'hoenn',
    biome: 'ocean_coast',
    label: '琉璃/暮水海域',
    core: ['magikarp', 'tentacruel', 'wailmer', 'clamperl', 'chinchou', 'relicanth', 'corsola', 'luvdisc', 'sharpedo', 'horsea'],
    crossGen: ['dhelmise', 'mareanie', 'finizen', 'dragalge', 'alomomola'],
    rare: ['feebas', 'milotic', 'lapras'],
  },
  {
    match: ['天空之柱'],
    region: 'hoenn',
    biome: 'sky_peak',
    label: '天空之柱',
    core: ['golbat', 'claydol', 'banette', 'sableye', 'altaria', 'swablu', 'ariados'],
    crossGen: ['noivern', 'skarmory', 'corviknight', 'braviary', 'kilowattrel'],
    rare: ['salamence', 'dragonite'],
  },

  // ==================== UNOVA (合众) ====================
  {
    match: ['鹿子镇', '唐草镇', '三曜市', '梦的遗址'],
    region: 'unova',
    biome: 'meadow_route',
    label: '合众南端草原与梦的遗址',
    core: ['patrat', 'lillipup', 'purrloin', 'pidove', 'munna', 'audino', 'woobat', 'pansage', 'pansear', 'panpour'],
    crossGen: ['starly', 'zigzagoon', 'wooloo', 'eevee', 'fidough'],
    rare: ['musharna', 'zorua'],
  },
  {
    match: ['七宝市', '矢车森林'],
    region: 'unova',
    biome: 'forest',
    label: '七宝市·矢车森林',
    core: ['sewaddle', 'venipede', 'cottonee', 'petilil', 'timburr', 'sawk', 'throh', 'pidove', 'tympole', 'pansage'],
    crossGen: ['caterpie', 'shroomish', 'phantump', 'tarountula', 'applin'],
    rare: ['whirlipede', 'heracross', 'scolipede'],
  },
  {
    match: ['飞云市', '飞云下水道'],
    region: 'unova',
    biome: 'power_industrial',
    label: '飞云市·地下下水道',
    core: ['rattata', 'zubat', 'grimer', 'trubbish', 'minccino', 'eevee', 'pidgey', 'pidove', 'koffing'],
    crossGen: ['varoom', 'croagunk', 'nickit', 'tandemaus', 'impidimp'],
    rare: ['eevee', 'garbodor'],
  },
  {
    match: ['荒野名胜区', '古代城'],
    region: 'unova',
    biome: 'volcano_desert',
    label: '荒野名胜区·古代城沙漠',
    core: ['sandile', 'darumaka', 'dwebble', 'scraggy', 'maractus', 'sigilyph', 'yamask', 'krokorok', 'trapinch'],
    crossGen: ['hippopotas', 'silicobra', 'bramblin', 'rellor', 'baltoy', 'cacnea'],
    rare: ['larvesta', 'volcarona', 'cofagrigus'],
  },
  {
    match: ['雷文市', '圆筒桥'],
    region: 'unova',
    biome: 'urban_town',
    label: '雷文市（电光都会）',
    core: ['blitzle', 'emolga', 'minccino', 'trubbish', 'gothita', 'solosis', 'scraggy', 'liepard', 'zebstrika'],
    crossGen: ['pikachu', 'shinx', 'dedenne', 'pawmi', 'toxel', 'yamper'],
    rare: ['rotom', 'zorua'],
  },
  {
    match: ['帆巴市', '电气石洞穴'],
    region: 'unova',
    biome: 'mine_cave',
    label: '电气石洞穴（带电矿洞）',
    core: ['joltik', 'ferroseed', 'klink', 'boldore', 'drilbur', 'tynamo', 'roggenrola', 'woobat'],
    crossGen: ['magnemite', 'aron', 'grubbin', 'charjabug', 'rolycoly', 'tadbulb', 'carbink'],
    rare: ['galvantula', 'excadrill', 'eelektrik'],
  },
  {
    match: ['吹寄市', '吹寄洞穴', '天堂之塔'],
    region: 'unova',
    biome: 'mountain_cliff',
    label: '吹寄洞穴与山脊',
    core: ['boldore', 'woobat', 'axew', 'aron', 'drilbur', 'elgyem', 'litwick', 'tranquill', 'swanna'],
    crossGen: ['noibat', 'roggenrola', 'gible', 'deino', 'corvisquire'],
    rare: ['fraxure', 'chandelure'],
  },
  {
    match: ['雪花市', '雪花湿地', '龙螺旋之塔', '罗斯山'],
    region: 'unova',
    biome: 'snow_ice',
    label: '雪花湿地与罗斯山',
    core: ['cubchoo', 'vanillite', 'cryogonal', 'sneasel', 'beartic', 'stunfisk', 'palpitoad', 'druddigon', 'golett', 'mienfoo'],
    crossGen: ['snover', 'swinub', 'bergmite', 'snom', 'cetoddle', 'goomy'],
    rare: ['golurk', 'dragonair', 'lapras'],
  },
  {
    match: ['双龙市', '巨人洞窟'],
    region: 'unova',
    biome: 'mine_cave',
    label: '巨人洞窟（冰霜秘洞）',
    core: ['sneasel', 'swinub', 'piloswine', 'clefairy', 'metang', 'golbat', 'solrock', 'lunatone', 'delibird', 'deino', 'axew'],
    crossGen: ['frigibax', 'snorunt', 'bergmite', 'noibat', 'carbink', 'beldum'],
    rare: ['metagross', 'hydreigon', 'absol'],
  },
  {
    match: ['涟漪湾', '青海波市', '海边洞穴'],
    region: 'unova',
    biome: 'ocean_coast',
    label: '涟漪湾/青海波海岸',
    core: ['frillish', 'mantyke', 'spheal', 'wailmer', 'alomomola', 'wingull', 'basculin', 'corsola', 'crustle'],
    crossGen: ['mareanie', 'finizen', 'tatsugiri', 'wattrel', 'clobbopus'],
    rare: ['lapras', 'jellicent'],
  },
  {
    match: ['桧扇市', '算木牧场', '立涌市', '立涌联合工业区'],
    region: 'unova',
    biome: 'meadow_route',
    label: '算木牧场/立涌工业港',
    core: ['riolu', 'mareep', 'lillipup', 'pidove', 'azurill', 'psyduck', 'magnemite', 'growlithe', 'koffing', 'elekid', 'magby'],
    crossGen: ['wooloo', 'mudbray', 'fidough', 'klink', 'varoom'],
    rare: ['riolu', 'eevee'],
  },

  // ==================== KALOS (卡洛斯) ====================
  {
    match: ['朝香镇', '名水镇', '白檀市', '白檀森林'],
    region: 'kalos',
    biome: 'forest',
    label: '白檀森林（林荫蝶谷）',
    core: ['scatterbug', 'fletchling', 'bunnelby', 'pidgey', 'caterpie', 'weedle', 'pikachu', 'pansage', 'pansear', 'panpour', 'zigzagoon'],
    crossGen: ['wurmple', 'cutiefly', 'flabebe', 'tarountula', 'shroomish'],
    rare: ['vivillon', 'pikachu'],
  },
  {
    match: ['密阿雷市'],
    region: 'kalos',
    biome: 'urban_town',
    label: '密阿雷市（光之都）',
    core: ['furfrou', 'flabebe', 'fletchling', 'espurr', 'pancham', 'litleo', 'skiddo', 'dedenne', 'swirlix', 'spritzee'],
    crossGen: ['meowth', 'eevee', 'fidough', 'smeargle', 'rotom'],
    rare: ['ralts', 'eevee', 'honedge'],
  },
  {
    match: ['遥香市', '闪耀洞窟', '石香镇', '镜穴'],
    region: 'kalos',
    biome: 'mine_cave',
    label: '闪耀洞窟/镜穴（水晶岩洞）',
    core: ['zubat', 'roggenrola', 'carbink', 'sableye', 'mawile', 'woobat', 'ferroseed', 'rhyhorn', 'machop', 'cubone', 'lunatone', 'solrock'],
    crossGen: ['aron', 'drilbur', 'nacli', 'rolycoly', 'geodude', 'noibat'],
    rare: ['tyrunt', 'amaura', 'carbink'],
  },
  {
    match: ['娑罗市', '精练之塔', '比翼市', '蔚蓝湾'],
    region: 'kalos',
    biome: 'ocean_coast',
    label: '蔚蓝湾与沿海断崖',
    core: ['wingull', 'tentacool', 'mantyke', 'inkay', 'skrelp', 'clauncher', 'slowpoke', 'chinchou', 'lapras', 'dwebble'],
    crossGen: ['wattrel', 'mareanie', 'finizen', 'sandygast', 'wailmer'],
    rare: ['lapras', 'dragonair'],
  },
  {
    match: ['香薰市', '湿地带', '精灵球工厂', '荒废旅馆'],
    region: 'kalos',
    biome: 'swamp_marsh',
    label: '卡洛斯湿地带/香薰郊外',
    core: ['goomy', 'stunfisk', 'quagsire', 'shellos', 'skorupi', 'weepinbell', 'carnivine', 'karrablast', 'shelmet', 'litwick', 'klefki', 'honedge'],
    crossGen: ['wooper', 'croagunk', 'clodsire', 'mimikyu', 'phantump'],
    rare: ['sliggoo', 'aegislash'],
  },
  {
    match: ['风絮镇', '冰结洞窟', '映雪市', '百刻市'],
    region: 'kalos',
    biome: 'snow_ice',
    label: '冰结洞窟/映雪森林',
    core: ['bergmite', 'cubchoo', 'sneasel', 'swinub', 'vanillite', 'jynx', 'cryogonal', 'delibird', 'snover', 'abomasnow', 'zorua'],
    crossGen: ['snorunt', 'snom', 'cetoddle', 'spheal', 'frigibax'],
    rare: ['avalugg', 'noivern', 'zoroark'],
  },
  {
    match: ['宝可梦村', '终结洞窟', '无名洞窟'],
    region: 'kalos',
    biome: 'forest',
    label: '宝可梦村（秘境溪谷）',
    core: ['zorua', 'zoroark', 'ditto', 'noctowl', 'jigglypuff', 'lombre', 'gothorita', 'amoonguss', 'noibat', 'ariados', 'durant'],
    crossGen: ['eevee', 'riolu', 'shroomish', 'phantump', 'absol'],
    rare: ['ditto', 'hydreigon', 'noivern'],
  },

  // ==================== ALOLA (阿罗拉) ====================
  {
    match: ['利利小镇', '好奥乐市', '葱郁洞窟', '十克拉山丘'],
    region: 'alola',
    biome: 'jungle_tropical',
    label: '美乐美乐岛（热带海滨与洞窟）',
    core: ['pikipek', 'yungoos', 'grubbin', 'caterpie', 'ledyba', 'wingull', 'cutiefly', 'rockruff', 'crabrawler', 'diglett', 'zubat', 'carbink', 'roggenrola', 'mankey'],
    crossGen: ['fletchling', 'wattrel', 'mareep', 'bounsweet', 'flamigo'],
    rare: ['bagon', 'pichu', 'munchlax'],
  },
  {
    match: ['慷待市', '欧哈纳', '潺潺之丘', '树荫丛林', '可霓可市'],
    region: 'alola',
    biome: 'jungle_tropical',
    label: '阿卡拉岛（牧场与雨林）',
    core: ['mudbray', 'lillipup', 'eevee', 'miltank', 'tauros', 'wishiwashi', 'dewpider', 'fomantis', 'morelull', 'bounsweet', 'comfey', 'passimian', 'oranguru', 'stufful'],
    crossGen: ['skiddo', 'wooloo', 'tropius', 'shroomish', 'flamigo'],
    rare: ['mimikyu', 'feebas'],
  },
  {
    match: ['维拉火山'],
    region: 'alola',
    biome: 'volcano_desert',
    label: '维拉火山公园',
    core: ['salandit', 'magby', 'cubone', 'fletchinder', 'torkoal', 'turtonator', 'larvesta'],
    crossGen: ['numel', 'slugma', 'rolycoly', 'charcadet', 'rhyhorn'],
    rare: ['salazzle', 'marowak'],
  },
  {
    match: ['马利埃静市', '魄镇', '拉纳基拉山', '以太乐园'],
    region: 'alola',
    biome: 'snow_ice',
    label: '乌拉乌拉岛·拉纳基拉雪山',
    core: ['snorunt', 'sneasel', 'absol', 'vanillish', 'drampa', 'gumshoos', 'togedemaru', 'mimikyu', 'sandygast', 'vulpix', 'sandshrew'],
    crossGen: ['snom', 'cetoddle', 'bergmite', 'cubchoo', 'greavard'],
    rare: ['mimikyu', 'dhelmise', 'jangmoo'],
  },

  // ==================== GALAR (伽勒尔) ====================
  {
    match: ['化朗镇', '微寐森林', '木杆镇'],
    region: 'galar',
    biome: 'forest',
    label: '化朗/微寐森林（迷雾古林）',
    core: ['skwovet', 'rookidee', 'blipbug', 'wooloo', 'nickit', 'chewtle', 'yamper', 'grubbin', 'hoothoot', 'morelull', 'impidimp', 'ponyta'],
    crossGen: ['shroomish', 'phantump', 'fletchling', 'applin', 'tarountula'],
    rare: ['indeedee', 'hatenna'],
  },
  {
    match: ['伽勒尔矿山', '第二矿山'],
    region: 'galar',
    biome: 'mine_cave',
    label: '伽勒尔矿山（蒸汽炭矿）',
    core: ['rolycoly', 'roggenrola', 'diglett', 'timburr', 'woobat', 'drilbur', 'carkol', 'binacle', 'wimpod', 'shellos', 'chewtle', 'stunfisk'],
    crossGen: ['geodude', 'onix', 'zubat', 'aron', 'nacli', 'sableye'],
    rare: ['coalossal', 'drednaw', 'carbink'],
  },
  {
    match: ['机擎市', '机擎河岸', '草路镇', '桥间空地'],
    region: 'galar',
    biome: 'meadow_route',
    label: '机擎河岸/草路草原',
    core: ['wooloo', 'gossifleur', 'yamper', 'zigzagoon', 'vulpix', 'growlithe', 'sizzlipede', 'electrike', 'mudbray', 'bunnelby', 'skwovet', 'chewtle'],
    crossGen: ['mareep', 'fidough', 'smoliv', 'lechonk', 'pawmi'],
    rare: ['milcery', 'applin'],
  },
  {
    match: ['舞姿镇', '迷光森林', '沐光森林'],
    region: 'galar',
    biome: 'forest',
    label: '迷光森林（荧光蘑菇林）',
    core: ['morelull', 'shiinotic', 'impidimp', 'morgrem', 'ponyta', 'hattrem', 'sinistea', 'phantump', 'passimian', 'oranguru', 'indeedee'],
    crossGen: ['misdreavus', 'shroomish', 'foongus', 'cutiefly', 'mimikyu'],
    rare: ['polteageist', 'grimmsnarl'],
  },
  {
    match: ['水舟镇', '美纳斯湖', '牙牙湖', '逆鳞湖'],
    region: 'galar',
    biome: 'freshwater',
    label: '美纳斯湖/逆鳞湖畔',
    core: ['magikarp', 'gyarados', 'arrokuda', 'chewtle', 'wooper', 'shellos', 'wingull', 'frillish', 'qwilfish', 'goomy', 'axew', 'deino', 'dreepy'],
    crossGen: ['buizel', 'feebas', 'dratini', 'lapras', 'drednaw'],
    rare: ['milotic', 'drakloak', 'sliggoo'],
  },
  {
    match: ['拳关市', '拳关丘陵', '沙尘洼地', '巨石原野', '战竞镇', '溯传镇'],
    region: 'galar',
    biome: 'mountain_cliff',
    label: '拳关/巨石原野与砂尘洼地',
    core: ['cufant', 'duraludon', 'silicobra', 'sandaconda', 'trapinch', 'hippopotas', 'stonjourner', 'eiscue', 'falinks', 'rhyhorn', 'larvitar', 'yamask'],
    crossGen: ['aron', 'roggenrola', 'nacli', 'tinkatink', 'orthworm', 'klawf'],
    rare: ['tyranitar', 'corviknight', 'duraludon'],
  },
  {
    match: ['王冠雪原', '冻凝村', '远古墓地', '雪中溪谷', '巨人睡榻'],
    region: 'galar',
    biome: 'snow_ice',
    label: '王冠雪原（极寒古迹）',
    core: ['snom', 'frosmoth', 'swinub', 'piloswine', 'sneasel', 'snorunt', 'spheal', 'bergmite', 'cubchoo', 'vanillite', 'cryogonal', 'gible', 'bagon', 'beldum', 'spiritomb', 'dreepy'],
    crossGen: ['cetoddle', 'frigibax', 'snover', 'abomasnow', 'greavard'],
    rare: ['metagross', 'garchomp', 'dragapult'],
  },
  {
    match: ['铠之孤岛', '专注森林', '热身洞穴'],
    region: 'galar',
    biome: 'ocean_coast',
    label: '铠之孤岛（海岛修行地）',
    core: ['zorua', 'larvesta', 'shinx', 'fletchling', 'sandygast', 'staryu', 'clobbopus', 'horsea', 'scizor', 'mankey', 'kubfu', 'tangela'],
    crossGen: ['rockruff', 'riolu', 'carvanha', 'wingull', 'slowpoke'],
    rare: ['zoroark', 'volcarona', 'kingdra'],
  },

  // ==================== PALDEA (帕底亚) ====================
  {
    match: ['小匙镇', '小匙小径', '平碟镇', '桌台市', '圆模镇', '深钵镇'],
    region: 'paldea',
    biome: 'meadow_route',
    label: '帕底亚南部草原与花田',
    core: ['lechonk', 'tarountula', 'nymble', 'pawmi', 'smoliv', 'fidough', 'tandemaus', 'fletchling', 'shinx', 'rockruff', 'azurill', 'scatterbug', 'maschiff'],
    crossGen: ['wooloo', 'mareep', 'eevee', 'starly', 'buizel'],
    rare: ['charcadet', 'tinkatink', 'ralts'],
  },
  {
    match: ['酿光市', '东第', '锦汇镇', '穴扎镇'],
    region: 'paldea',
    biome: 'urban_town',
    label: '酿光/锦汇周边',
    core: ['wattrel', 'tadbulb', 'magnemite', 'voltorb', 'pawmi', 'cyclizar', 'varoom', 'shroodle', 'nacli', 'charcadet', 'orthworm'],
    crossGen: ['pikachu', 'shinx', 'yamper', 'rotom', 'duraludon'],
    rare: ['tinkatink', 'gimmighoul', 'cyclizar'],
  },
  {
    match: ['烘烘沙漠', '焙固镇', '烘固空洞', '渍沁镇'],
    region: 'paldea',
    biome: 'volcano_desert',
    label: '烘烘沙漠/烘固空洞',
    core: ['bramblin', 'rellor', 'silicobra', 'sandile', 'hippopotas', 'cacnea', 'orthworm', 'klawf', 'nacli', 'capsakid', 'flittle', 'glimmet'],
    crossGen: ['trapinch', 'larvesta', 'gible', 'numel', 'torkoal', 'rolycoly'],
    rare: ['larvesta', 'gible', 'tinkatuff'],
  },
  {
    match: ['霜抹山', '冰柜镇', '冻裂之祠'],
    region: 'paldea',
    biome: 'snow_ice',
    label: '霜抹山（极寒雪岭）',
    core: ['cetoddle', 'cetitan', 'snom', 'frosmoth', 'snover', 'abomasnow', 'sneasel', 'snorunt', 'cubchoo', 'bergmite', 'cryogonal', 'greavard', 'frigibax'],
    crossGen: ['swinub', 'piloswine', 'spheal', 'vanillite', 'absol'],
    rare: ['arctibax', 'weavile', 'frosmoth'],
  },
  {
    match: ['大锅湖', '玻瓶市', '锅巴林道'],
    region: 'paldea',
    biome: 'freshwater',
    label: '大锅湖（水龙湖畔）',
    core: ['dondozo', 'tatsugiri', 'dratini', 'dragonair', 'flamigo', 'wiglett', 'finizen', 'veluza', 'magikarp', 'gyarados', 'slowpoke', 'marill', 'goomy'],
    crossGen: ['buizel', 'feebas', 'lapras', 'wooper', 'chewtle'],
    rare: ['dragonite', 'palafin', 'sliggoo'],
  },
  {
    match: ['印记树林', '永久森林', '北上乡', '翠绿镇', '鬼山', '竹林'],
    region: 'paldea',
    biome: 'forest',
    label: '印记树林/北上乡森林',
    core: ['shroodle', 'grafaiai', 'applin', 'phantump', 'poltchageist', 'poochyena', 'spinarak', 'hoothoot', 'yanma', 'vulpix', 'snorlax', 'mankey', 'kricketot', 'dipplin'],
    crossGen: ['shroomish', 'foongus', 'zorua', 'riolu', 'mimikyu'],
    rare: ['zorua', 'feebas', 'milotic'],
  },
  {
    match: ['帕底亚巨坑', '第零区', '零区研究所'],
    region: 'paldea',
    biome: 'mine_cave',
    label: '第零区（帕底亚巨坑生态）',
    core: ['glimmet', 'glimmora', 'garganacl', 'pawmot', 'noivern', 'gabite', 'corviknight', 'lycanroc', 'sableye', 'espeon', 'umbreon', 'cyclizar', 'venomoth'],
    crossGen: ['gible', 'larvitar', 'bagon', 'deino', 'beldum', 'carbink', 'roaringmoon', 'ironvaliant'],
    rare: ['glimmora', 'garchomp', 'salamence'],
  },
  {
    match: ['蓝莓学园', '生态巨蛋'],
    region: 'paldea',
    biome: 'jungle_tropical',
    label: '蓝莓学园生态巨蛋',
    core: ['bulbasaur', 'charmander', 'squirtle', 'chikorita', 'cyndaquil', 'totodile', 'treecko', 'torchic', 'mudkip', 'turtwig', 'chimchar', 'piplup', 'snivy', 'tepig', 'oshawott', 'chespin', 'fennekin', 'froakie', 'rowlet', 'litten', 'popplio', 'grookey', 'scorbunny', 'sobble'],
    crossGen: ['pikachu', 'eevee', 'duraludon', 'applin', 'exeggcute', 'rhyhorn', 'lapras'],
    rare: ['metang', 'beldum', 'riolu'],
  },

  // ==================== ORANGE ISLANDS / ORRE / SPECIAL ====================
  {
    match: ['凸橙岛'],
    region: 'orange',
    biome: 'mine_cave',
    label: '凸橙岛（水晶大岩蛇洞窟）',
    core: ['onix', 'geodude', 'zubat', 'rhyhorn', 'cubone'],
    crossGen: ['carbink', 'roggenrola', 'sableye', 'aron', 'nacli'],
    rare: ['onix', 'steelix'],
  },
  {
    match: ['哈撒岛'],
    region: 'orange',
    biome: 'ocean_coast',
    label: '哈撒岛（乘龙群海湾）',
    core: ['lapras', 'seel', 'tentacool', 'magikarp', 'staryu', 'shellder', 'corsola'],
    crossGen: ['wingull', 'mantine', 'spheal', 'finizen'],
    rare: ['lapras'],
  },
  {
    match: ['橘子群岛', '岱柑岛', '夏干岛', '奈普鲁岛', '柚子岛', '柑橘岛', '平柑岛'],
    region: 'orange',
    biome: 'ocean_coast',
    label: '橘子群岛（南国海岛群）',
    core: ['tentacool', 'horsea', 'staryu', 'corsola', 'wingull', 'exeggutor', 'bellsprout', 'oddish', 'vileplume', 'onix', 'poliwhirl', 'magikarp', 'lapras'],
    crossGen: ['finizen', 'mareanie', 'sandygast', 'wailmer', 'tropius', 'bounsweet'],
    rare: ['dragonite', 'scyther'],
  },
  {
    match: ['欧雷', '黄铁镇', '玛瑙村', '绿洲镇', '港口城', '对战山'],
    region: 'orre',
    biome: 'volcano_desert',
    label: '欧雷地区（荒漠与峡谷）',
    core: ['sandshrew', 'cubone', 'houndour', 'poochyena', 'trapinch', 'cacnea', 'numel', 'skarmory', 'gligar', 'baltoy', 'larvitar', 'makuhita'],
    crossGen: ['sandile', 'silicobra', 'bramblin', 'nacli', 'rolycoly', 'rockruff'],
    rare: ['tyranitar', 'flygon', 'absol'],
  },
  {
    match: ['风来城'],
    region: 'special',
    biome: 'meadow_route',
    label: '风来城（风节港城）',
    core: ['eevee', 'sudowoodo', 'smoochum', 'totodile', 'pidgey', 'hoppip', 'wingull', 'drifloon', 'chikorita'],
    crossGen: ['wattrel', 'fletchling', 'wooloo', 'skiddo', 'emolga'],
    rare: ['eevee', 'pikachu'],
  },

  // ==================== HISUI & SPECIAL ANCIENT RUINS (洗翠地区与神都遗迹) ====================
  {
    match: ['祝庆村', '黑曜原野', '鹿角高岗', '巨木战场'],
    region: 'hisui',
    biome: 'meadow_route',
    label: '洗翠·黑曜原野（古代神奥开阔林原）',
    core: ['bidoof', 'starly', 'shinx', 'buizel', 'ponyta', 'stantler', 'scyther', 'wurmple', 'kricketot'],
    crossGen: ['eevee', 'pichu', 'munchlax', 'mimejr', 'combee', 'zubat', 'geodude'],
    rare: ['wyrdeer', 'kleavor', 'pikachu', 'chimchar'],
  },
  {
    match: ['红莲湿地', '深红沼泽', '云雾遗迹', '试炼沙洲'],
    region: 'hisui',
    biome: 'swamp_marsh',
    label: '洗翠·红莲湿地（古代泥炭沼泽与遗迹）',
    core: ['teddiursa', 'ursaring', 'petilil', 'goomy', 'sliggoohisui', 'psyduck', 'croagunk', 'barboach', 'hippopotas', 'yanma'],
    crossGen: ['basculinwhitestriped', 'gastly', 'stunky', 'carnivine', 'budew', 'turtwig'],
    rare: ['ursaluna', 'lilliganthisui', 'goodrahisui', 'porygon'],
  },
  {
    match: ['群青海岸', '迎风林', '吹火岛', '海滩海角'],
    region: 'hisui',
    biome: 'ocean_coast',
    label: '洗翠·群青海岸（古代火山海湾与海峡）',
    core: ['growlithehisui', 'qwilfishhisui', 'basculinwhitestriped', 'spheal', 'sealeo', 'shellos', 'finneon', 'tentacool', 'magmar'],
    crossGen: ['vulpix', 'chatot', 'murkrow', 'skorupi', 'machop', 'piplup'],
    rare: ['arcaninehisui', 'overqwil', 'basculegion', 'basculegionf', 'ninetales'],
  },
  {
    match: ['天冠山麓', '神阖寺院', '太古洞穴', '迷幻洞窟', '时空歪曲', '时空裂缝'],
    region: 'hisui',
    biome: 'mountain_cliff',
    label: '洗翠·天冠山麓与时空歪曲带',
    core: ['voltorbhisui', 'sneaselhisui', 'gligar', 'nosepass', 'bronzor', 'chingling', 'clefairy', 'gabite', 'machoke'],
    crossGen: ['rotom', 'misdreavus', 'cranidos', 'shieldon', 'magnemite', 'porygon'],
    rare: ['electrodehisui', 'sneasler', 'rowlet', 'cyndaquil', 'oshawott', 'gible'],
  },
  {
    match: ['纯白冻土', '酷寒荒地', '睿智湖', '冰岩块', '雪崩坡'],
    region: 'hisui',
    biome: 'snow_ice',
    label: '洗翠·纯白冻土（极寒冰川与幽谷）',
    core: ['zoruahisui', 'bergmite', 'snorunt', 'glalie', 'swinub', 'piloswine', 'snover', 'rufflet', 'sneaselhisui'],
    crossGen: ['spheal', 'riolu', 'gardevoir', 'gallade', 'bronzong'],
    rare: ['zoroarkhisui', 'avalugghisui', 'braviaryhisui', 'froslass', 'lucario'],
  },
  {
    match: ['古昔隐居地', '神奥神殿'],
    region: 'hisui',
    biome: 'ruins_ghost',
    label: '洗翠·古昔隐居地与神奥神殿遗迹',
    core: ['bronzor', 'bronzong', 'chingling', 'chimecho', 'zoruahisui', 'meditite', 'absol'],
    crossGen: ['togetic', 'spiritomb', 'rotom', 'clefable'],
    rare: ['wyrdeer', 'zoroarkhisui', 'lucario'],
  },
  {
    match: ['神都遗迹'],
    region: 'johto',
    biome: 'ruins_ghost',
    label: '神都遗迹（城都与神奥交界极寒古代神殿）',
    core: ['unown', 'bronzor', 'bronzong', 'chingling', 'snorunt', 'swinub', 'meditite'],
    crossGen: ['sneaselhisui', 'zoruahisui', 'absol', 'naturo', 'xatu', 'sigilyph'].filter(id => id !== 'naturo').concat(['natu']),
    rare: ['spiritomb', 'togetic', 'beldum', 'porygon'],
  },
  {
    match: ['永久森林', '晶光池', '鬼角峡谷', '北上乡'],
    region: 'paldea',
    biome: 'forest',
    label: '北上乡·永久森林与晶光池秘境',
    core: ['poltchageist', 'dipplin', 'applin', 'phantump', 'litwick', 'lotad', 'seedot', 'yanma', 'corphish'],
    crossGen: ['basculinwhitestriped', 'growlithehisui', 'vulpix', 'hoothoot', 'ariados', 'morpeko'],
    rare: ['ursalunabloodmoon', 'basculegion', 'feebas', 'milotic'],
  },
];

function inferBiomeFromText(location: string, region: string, fieldId: string): BiomeId {
  const txt = `${location} ${region}`;
  if (/炭坑|矿坑|矿山|礦山|矿洞|採石|采石|洞窟|洞穴|地洞|隧道|闸口|闸門|地底|岩窟|井/.test(txt)) return 'mine_cave';
  if (/雪峰|雪原|冰结|冰冻|冰川|冰雪|极寒|冻凝|霜抹|冰柜/.test(txt)) return 'snow_ice';
  if (/发电|發電|钢铁厂|鋼鐵廠|工业|工業|下水道|工厂|工廠/.test(txt)) return 'power_industrial';
  if (/火山|火口|熔岩|烈焰|烟囱|沙漠|沙尘|沙尖|荒漠|烘烘|烘固/.test(txt)) return 'volcano_desert';
  if (/遗迹|遺跡|墓地|鬼|灵|靈|塔|洋馆|洋館|神殿|神社|旅馆|荒废|空洞|之祠/.test(txt)) return 'ruins_ghost';
  if (/大湿地|沼泽|沼澤|湿地|濕地|狩猎地带/.test(txt)) return 'swamp_marsh';
  if (/海|湾|灣|港|岛|島|滩|灘|码头|礁/.test(txt)) return 'ocean_coast';
  if (/湖|河|溪|泉|瀑布|池|水路|水脉|水舟/.test(txt)) return 'freshwater';
  if (/丛林|叢林|热带|熱帶|雨林|树荫|生态巨蛋/.test(txt)) return 'jungle_tropical';
  if (/森|林|木|竹林|树屋|栎树|果园/.test(txt)) return 'forest';
  if (/山|崖|峰|谷|高原|峡谷|原野|丘/.test(txt)) return 'mountain_cliff';
  if (/市|镇|鎮|村|广场|百货|大学|学校|学院/.test(txt)) return 'urban_town';

  switch (fieldId) {
    case 'flooded_cave':
    case 'rocky_cave': return 'mine_cave';
    case 'volcanic_crater':
    case 'scorching_desert': return 'volcano_desert';
    case 'ice_rink': return 'snow_ice';
    case 'dense_forest': return 'forest';
    case 'flower_meadow': return 'meadow_route';
    case 'ancient_ruins':
    case 'haunted_manor': return 'ruins_ghost';
    case 'wind_valley': return 'mountain_cliff';
    case 'urban_street': return 'urban_town';
    case 'open_ocean': return 'ocean_coast';
    case 'lake_river': return 'freshwater';
    case 'power_plant': return 'power_industrial';
    case 'toxic_swamp': return 'swamp_marsh';
    default: return 'meadow_route';
  }
}

export function matchLocationEncounter(state: TrainerStateSnapshot): {
  def: LocationEncounterDef | null;
  biome: BiomeId;
  regionKey: RegionKey;
  label: string;
} {
  const regionStr = state.environment?.region || '';
  const locStr = state.environment?.location || '';
  const fieldId = state.environment?.fieldId || 'standard';
  const regionKey = detectRegionKey(regionStr);

  // Pick the most specific (longest matching keyword) canon entry
  let bestDef: LocationEncounterDef | null = null;
  let bestLen = 0;
  for (const def of CANON_LOCATION_ENCOUNTERS) {
    for (const kw of def.match) {
      if (locStr.includes(kw) && kw.length > bestLen) {
        bestDef = def;
        bestLen = kw.length;
      }
    }
  }

  if (bestDef) {
    return {
      def: bestDef,
      biome: bestDef.biome,
      regionKey: bestDef.region || regionKey,
      label: bestDef.label,
    };
  }

  const biome = inferBiomeFromText(locStr, regionStr, fieldId);
  return {
    def: null,
    biome,
    regionKey,
    label: `${locStr || regionStr || '未知区域'}（${BIOME_LABELS[biome]}）`,
  };
}

function isRoutineWildSpeciesValid(sp: PokedexSpecies, avgLv: number, biome: BiomeId): boolean {
  if (!sp || sp.num <= 0 || sp.num > 1025) return false;
  if (sp.isLegendary || sp.isMythical || sp.isMega || sp.isPrimal) return false;
  if (sp.forme && /mega|gmax|totem|primal|crowned|origin|therian|ultra|eternamax|complete|blade|sky|busted|cosplay|rockstar|belle|popstar|phd|libre|cap|starter|world|partner|dada|ash|spiky/i.test(sp.forme)) return false;
  if (sp.id.startsWith('pikachu') && sp.id !== 'pikachu') return false;
  const bst = sp.bst || (sp.baseStats.hp + sp.baseStats.atk + sp.baseStats.def + sp.baseStats.spa + sp.baseStats.spd + sp.baseStats.spe);
  if (bst > 560 || bst < 175) return false;
  // Level-gated evolution sanity
  if (avgLv < 18 && bst > 435 && Boolean(sp.prevo)) return false;
  if (avgLv < 30 && bst > 520 && Boolean(sp.prevo) && sp.evos.length === 0) return false;

  // STRICT biome exclusions (prevents Spearow in coal mines, fish in deserts, etc.)
  const types = sp.types || [];
  if (biome === 'mine_cave') {
    if (types.includes('Flying') && !CAVE_FLYING_ALLOW.has(sp.id)) return false;
    if (types.includes('Grass') && !/paras|foongus|amoonguss|morelull|shiinotic|ferroseed|ferrothorn/.test(sp.id)) return false;
    if (types.includes('Water') && !CAVE_WATER_ALLOW.has(sp.id)) return false;
  } else if (biome === 'snow_ice') {
    if (types.includes('Fire') && !/darumaka|darmanitan|vulpix|ninetales/.test(sp.id)) return false;
    if (types.includes('Bug') && !/snom|frosmoth/.test(sp.id)) return false;
    if (types.includes('Grass') && !/snover|abomasnow/.test(sp.id)) return false;
  } else if (biome === 'volcano_desert') {
    if (types.includes('Ice')) return false;
    if (types.includes('Water') && !/lotad|corphish|barboach|tatsugiri/.test(sp.id)) return false;
  } else if (biome === 'ocean_coast' || biome === 'freshwater') {
    if (types.includes('Fire')) return false;
  } else if (biome === 'sky_peak') {
    if (!types.includes('Flying') && !types.includes('Dragon') && !/float|levitate/i.test((sp.abilities || []).join(' '))) return false;
  }
  return true;
}

function getBiomeFallbackPool(biome: BiomeId, regionKey: RegionKey, avgLv: number): PokedexSpecies[] {
  const nativeGens = REGION_GEN_MAP[regionKey] || [1, 2, 3, 4];
  const loreRe = BIOME_LORE_REGEX[biome];
  const scored: { sp: PokedexSpecies; score: number }[] = [];

  for (const sp of store.speciesList) {
    if (!isRoutineWildSpeciesValid(sp, avgLv, biome)) continue;
    const types = sp.types || [];
    let score = 0;

    // Biome type & lore fit
    if (biome === 'mine_cave') {
      if (types.some(t => t === 'Rock' || t === 'Ground' || t === 'Steel')) score += 4;
      if (CAVE_FLYING_ALLOW.has(sp.id)) score += 4;
      if (types.includes('Dark') || types.includes('Ghost') || types.includes('Fighting')) score += 1;
    } else if (biome === 'forest') {
      if (types.some(t => t === 'Bug' || t === 'Grass')) score += 4;
      if (types.some(t => t === 'Poison' || t === 'Fairy' || t === 'Normal' || t === 'Flying')) score += 2;
    } else if (biome === 'meadow_route') {
      if (types.some(t => t === 'Normal' || t === 'Flying' || t === 'Grass' || t === 'Bug')) score += 3;
    } else if (biome === 'freshwater' || biome === 'ocean_coast') {
      if (types.includes('Water')) score += 5;
      if (biome === 'ocean_coast' && /wingull|pelipper|wattrel|kilowattrel|sandygast|palossand|dhelmise|staryu|corsola/.test(sp.id)) score += 4;
    } else if (biome === 'snow_ice') {
      if (types.includes('Ice')) score += 6;
      if (SNOW_EXTRA_ALLOW.has(sp.id)) score += 4;
    } else if (biome === 'volcano_desert') {
      if (types.some(t => t === 'Fire' || t === 'Ground' || t === 'Rock')) score += 4;
    } else if (biome === 'ruins_ghost') {
      if (types.some(t => t === 'Ghost' || t === 'Psychic')) score += 5;
      if (types.some(t => t === 'Rock' || t === 'Steel' || t === 'Dark')) score += 2;
    } else if (biome === 'power_industrial') {
      if (types.some(t => t === 'Electric' || t === 'Steel' || t === 'Poison')) score += 4;
    } else if (biome === 'mountain_cliff') {
      if (types.some(t => t === 'Rock' || t === 'Ground' || t === 'Fighting' || t === 'Steel')) score += 3;
      if (types.includes('Flying') || types.includes('Dragon')) score += 2;
    } else if (biome === 'urban_town') {
      if (types.some(t => t === 'Normal' || t === 'Fairy' || t === 'Electric' || t === 'Psychic' || t === 'Dark')) score += 2;
    } else if (biome === 'swamp_marsh') {
      if (types.some(t => t === 'Water' || t === 'Poison' || t === 'Ground' || t === 'Bug' || t === 'Grass')) score += 3;
    } else if (biome === 'jungle_tropical') {
      if (types.some(t => t === 'Grass' || t === 'Bug' || t === 'Flying' || t === 'Fairy')) score += 3;
    } else if (biome === 'sky_peak') {
      if (types.includes('Flying')) score += 5;
    }

    if (sp.flavorCn && loreRe.test(sp.flavorCn)) score += 4;
    if (nativeGens.includes(sp.gen)) score += 2;
    if (avgLv < 18 && !sp.prevo) score += 2;
    if (avgLv >= 28 && sp.prevo) score += 2;

    if (score >= 4) scored.push({ sp, score });
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, 80).map(x => x.sp);
}

function getPartyAvgLevel(state: TrainerStateSnapshot): number {
  const levels = (state.party || []).map(p => p.level || 5).filter(n => n > 0).sort((a, b) => a - b);
  if (levels.length === 0) return Math.max(5, Math.min(35, state.trainer?.commandLevel || 10));
  if (levels.length >= 3) {
    const trimmed = levels.slice(1, -1);
    return trimmed.reduce((s, n) => s + n, 0) / trimmed.length;
  }
  return levels.reduce((s, n) => s + n, 0) / levels.length;
}

function resolveSpeciesIdSafe(idOrName: string): PokedexSpecies | undefined {
  const clean = idOrName.toLowerCase().replace(/[^a-z0-9]/g, '');
  return store.speciesList.find(s => s.id === clean) || store.findSpecies(idOrName);
}

/**
 * Ecology-accurate nearby wild Pokémon scanner.
 * Prioritizes canon location core spawns (~65-75%), habitat-matched cross-gen species (~25-35%),
 * rare highlights, and strictly blocks ecologically impossible spawns (e.g., Spearow inside coal mines).
 */
export function scanEcologyNearbyPokemon(state: TrainerStateSnapshot): NearbyPokemonEntry[] {
  store.load();
  const { def, biome, regionKey } = matchLocationEncounter(state);
  const avgLv = getPartyAvgLevel(state);

  const pickValidFromIds = (ids: string[] | undefined): PokedexSpecies[] => {
    if (!ids || ids.length === 0) return [];
    const res: PokedexSpecies[] = [];
    for (const id of ids) {
      const sp = resolveSpeciesIdSafe(id);
      if (!sp) continue;
      // Trust explicit canon core list slightly more for evo-stage, while still checking legendaries & level sanity
      if (sp.isLegendary || sp.isMythical || sp.isMega || sp.isPrimal) continue;
      if (avgLv < 15 && sp.prevo && (sp.bst || 0) > 460) continue;
      res.push(sp);
    }
    return res;
  };

  const corePool = pickValidFromIds(def?.core);
  const crossGenPool = pickValidFromIds(def?.crossGen);
  const rarePool = pickValidFromIds(def?.rare);
  const fallbackPool = getBiomeFallbackPool(biome, regionKey, avgLv);

  const targetCount = 4 + Math.floor(Math.random() * 2); // 4~5 distinct species
  const pickedIds = new Set<string>();
  const pickedFamilies = new Set<string>();
  const out: NearbyPokemonEntry[] = [];
  const behaviors = BIOME_BEHAVIORS[biome] || BIOME_BEHAVIORS.meadow_route;

  const getFamilyKey = (sp: PokedexSpecies): string =>
    (sp.prevo || sp.baseSpecies || sp.id).toLowerCase().replace(/[^a-z0-9]/g, '');

  const tryPick = (pool: PokedexSpecies[]): PokedexSpecies | null => {
    const avail = pool.filter(sp => !pickedIds.has(sp.id) && !pickedFamilies.has(getFamilyKey(sp)));
    if (avail.length === 0) return null;
    const sp = avail[Math.floor(Math.random() * avail.length)];
    pickedIds.add(sp.id);
    pickedFamilies.add(getFamilyKey(sp));
    return sp;
  };

  // 1. Always guarantee canon local core Pokémon first (up to 3 slots) when location matched
  if (corePool.length > 0) {
    const coreWanted = Math.min(corePool.length, 2 + (Math.random() < 0.7 ? 1 : 0));
    for (let i = 0; i < coreWanted && out.length < targetCount; i++) {
      const sp = tryPick(corePool);
      if (sp) out.push(buildEntry(sp, out.length + 1, avgLv, biome, behaviors, def?.levelRange));
    }
  }

  // 2. Mix in habitat-matched cross-gen species (authentic cross-region ecology)
  if (crossGenPool.length > 0 && out.length < targetCount) {
    const crossWanted = Math.min(crossGenPool.length, corePool.length > 0 ? 1 + (Math.random() < 0.6 ? 1 : 0) : 2);
    for (let i = 0; i < crossWanted && out.length < targetCount; i++) {
      const sp = tryPick(crossGenPool);
      if (sp) out.push(buildEntry(sp, out.length + 1, avgLv, biome, behaviors, def?.levelRange));
    }
  }

  // 3. Occasional rare local highlight (20% chance)
  if (rarePool.length > 0 && out.length < targetCount && Math.random() < 0.22) {
    const sp = tryPick(rarePool);
    if (sp) out.push(buildEntry(sp, out.length + 1, avgLv, biome, behaviors, def?.levelRange, true));
  }

  // 4. Fill remaining slots strictly from biome-filtered & lore-scored Pokedex fallback pool
  let guard = 0;
  while (out.length < targetCount && guard < 40) {
    guard++;
    const sp = tryPick(fallbackPool);
    if (!sp) break;
    out.push(buildEntry(sp, out.length + 1, avgLv, biome, behaviors, def?.levelRange));
  }

  return out;
}

function buildEntry(
  sp: PokedexSpecies,
  seq: number,
  avgLv: number,
  biome: BiomeId,
  behaviors: string[],
  levelRange?: [number, number],
  isRareSpot = false,
): NearbyPokemonEntry {
  const shiny = Math.random() < 0.035;
  const lvSpread = Math.floor(Math.random() * 6) - 3;
  let level = Math.max(2, Math.min(100, Math.round(avgLv + lvSpread)));
  if (levelRange) {
    level = Math.max(levelRange[0], Math.min(levelRange[1], level));
  }
  const count = !isRareSpot && Math.random() < 0.28 ? 2 + Math.floor(Math.random() * 2) : 1;
  const behavior = shiny
    ? '✨稀有闪光现身'
    : isRareSpot
      ? '稀有目击'
      : count >= 2
        ? '群居活动'
        : behaviors[Math.floor(Math.random() * behaviors.length)];

  return {
    id: `scan_${Date.now().toString(36)}_${seq}_${sp.id}`,
    speciesId: sp.id,
    speciesNum: sp.num,
    nameCn: sp.nameCn,
    nameEn: sp.name.toLowerCase(),
    count,
    shiny,
    status: behavior,
    level,
    note: isRareSpot ? '罕见栖息个体' : biome === 'mine_cave' ? '地下生态' : undefined,
  };
}

/**
 * Concise ecology guide injected into the story AI's <current_game_state> prompt
 * so AI-generated `nearbyPokemon` also stays strictly faithful to local habitats.
 */
export function getNearbyEcologyHintForPrompt(state: TrainerStateSnapshot): string {
  store.load();
  const { def, biome, label } = matchLocationEncounter(state);
  const sampleNames: string[] = [];
  if (def) {
    for (const id of [...def.core.slice(0, 5), ...def.crossGen.slice(0, 4)]) {
      const sp = resolveSpeciesIdSafe(id);
      if (sp && !sampleNames.includes(sp.nameCn)) sampleNames.push(sp.nameCn);
    }
  }
  const banHint =
    biome === 'mine_cave'
      ? '禁刷户外鸟类(如烈雀/波波/姆克儿)与非洞穴草/水系！'
      : biome === 'snow_ice'
        ? '禁刷普通火/虫/热带草系！'
        : biome === 'volcano_desert'
          ? '禁刷冰系与常规海鱼！'
          : biome === 'ocean_coast' || biome === 'freshwater'
            ? '禁刷火系！'
            : '';
  return `当前生态参考[${label}·${BIOME_LABELS[biome]}]${sampleNames.length > 0 ? `：推荐 ${sampleNames.join('、')} 等同生态全世代宝可梦` : ''}${banHint ? `（${banHint}）` : ''}`;
}
