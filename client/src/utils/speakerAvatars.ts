import type { DiyCharacterEntry, GameSave, PokemonInstance, UserPersonaProfile } from '@shared/types';
import { NPC_PORTRAIT_ALIASES, NPC_PORTRAIT_FILES, resolveCanonNpcPortraitUrls } from '@shared/npc-portraits-map';
import { SPECIES_CN_TO_BASIC } from '@shared/species-types-map';

export interface ResolvedSpeakerAvatar {
  kind: 'pokemon' | 'trainer_sprite' | 'custom_image' | 'monogram';
  name: string;
  roleTag: string;
  accentColor: string;
  // For kind === 'pokemon'
  speciesId?: string;
  speciesNum?: number;
  shiny?: boolean;
  // For kind === 'trainer_sprite' | 'custom_image'
  imageUrl?: string;
  fallbackUrls?: string[];
  /** True when imageUrl is a full/half-body anime character illustration that should auto-crop onto the head */
  isTallPortrait?: boolean;
  /** Whether this avatar came from user's uploaded custom_avatars library */
  isUserUploaded?: boolean;
  // Fallback initials
  monogram: string;
}

export interface DialogueSegment {
  kind: 'narration' | 'dialogue';
  text: string;
  /** When kind === 'dialogue' */
  speaker?: ResolvedSpeakerAvatar;
  /** Optional short action beat immediately preceding or following the spoken quote */
  actionNote?: string;
  /** The inner spoken quote (without outer quotes) */
  speech?: string;
  /** Original outer quote pair preserved for readability */
  quoteOpen?: string;
  quoteClose?: string;
}

export interface SpeakerRegistry {
  /** Ordered longest-name-first so "大木博士" matches before "大木" */
  knownNames: string[];
  byName: Map<string, ResolvedSpeakerAvatar>;
  /** Cry prefix -> avatar (party/box Pokémon take priority over generic species) */
  cryMatches: Array<{ pattern: RegExp; avatar: ResolvedSpeakerAvatar; shortCryOnly?: boolean }>;
  /** Protagonist avatar & name for first-person self-introduction resolution */
  protagonistAvatar?: ResolvedSpeakerAvatar | null;
  protagonistName?: string;
  /** Party nicknames & species names (for matching "我怀里这孩子叫皮卡丘" -> protagonist) */
  partyCallNames: string[];
}

const SHOWDOWN_TRAINER_BASE = 'https://play.pokemonshowdown.com/sprites/trainers';

interface OfficialNpcMeta {
  slug: string;
  title: string;
  color?: string;
  aliases: string[];
}

/**
 * 120+ Official Pokémon NPCs (Gen 1–9, Hisui, Anime & Generic roles) mapped to Pokémon Showdown trainer sprites.
 * Any sprite failing to load gracefully falls back to a styled monogram avatar.
 */
const OFFICIAL_NPC_LIST: OfficialNpcMeta[] = [
  // Professors & Iconic Companions
  { slug: 'oak', title: '宝可梦博士', color: '#8b5cf6', aliases: ['大木博士', '大木雪成', '大木'] },
  { slug: 'elm', title: '宝可梦博士', color: '#10b981', aliases: ['空木博士', '空木'] },
  { slug: 'birch', title: '宝可梦博士', color: '#22c55e', aliases: ['小田卷博士', '小田卷'] },
  { slug: 'rowan', title: '神奥博士', color: '#3b82f6', aliases: ['山梨博士', '山梨'] },
  { slug: 'juniper', title: '合众博士', color: '#14b8a6', aliases: ['红豆杉博士', '红豆杉'] },
  { slug: 'sycamore', title: '卡洛斯博士', color: '#6366f1', aliases: ['布拉塔诺博士', '布拉塔诺'] },
  { slug: 'kukui', title: '阿罗拉博士', color: '#f59e0b', aliases: ['库库伊博士', '库库伊'] },
  { slug: 'sonia', title: '伽勒尔博士', color: '#f97316', aliases: ['索妮亚', '索妮亚博士'] },
  { slug: 'laventon', title: '银河队博士', color: '#eab308', aliases: ['拉苯博士', '拉苯'] },
  { slug: 'sada', title: '帕底亚博士', color: '#ef4444', aliases: ['奥琳博士', '奥琳'] },
  { slug: 'turo', title: '帕底亚博士', color: '#8b5cf6', aliases: ['弗图博士', '弗图'] },

  // Kanto
  { slug: 'red', title: '传奇冠军', color: '#dc2626', aliases: ['赤红', '小智', '智爷'] },
  { slug: 'blue', title: '关都劲敌', color: '#2563eb', aliases: ['青绿', '小茂'] },
  { slug: 'leaf-gen3', title: '关都训练家', color: '#16a34a', aliases: ['叶子', '碧蓝', '小蓝'] },
  { slug: 'brock', title: '尼比馆主', color: '#b45309', aliases: ['小刚'] },
  { slug: 'misty', title: '华蓝馆主', color: '#0284c7', aliases: ['小霞'] },
  { slug: 'ltsurge', title: '枯叶馆主', color: '#eab308', aliases: ['马志士'] },
  { slug: 'erika', title: '玉虹馆主', color: '#16a34a', aliases: ['莉佳'] },
  { slug: 'koga', title: '浅红馆主', color: '#7e22ce', aliases: ['阿桔'] },
  { slug: 'sabrina', title: '金黄馆主', color: '#c026d3', aliases: ['娜姿'] },
  { slug: 'blaine', title: '红莲馆主', color: '#ea580c', aliases: ['夏伯'] },
  { slug: 'giovanni', title: '火箭队老大', color: '#991b1b', aliases: ['坂木', '坂木老大'] },
  { slug: 'lorelei-lgpe', title: '关都四天王', color: '#0ea5e9', aliases: ['科拿'] },
  { slug: 'bruno', title: '关都四天王', color: '#b91c1c', aliases: ['希巴'] },
  { slug: 'agatha-lgpe', title: '关都四天王', color: '#6b21a8', aliases: ['菊子'] },
  { slug: 'lance', title: '龙之冠军', color: '#dc2626', aliases: ['渡', '阿渡'] },
  { slug: 'jessie', title: '火箭队', color: '#e11d48', aliases: ['武藏'] },
  { slug: 'james', title: '火箭队', color: '#6366f1', aliases: ['小次郎'] },

  // Johto
  { slug: 'ethan', title: '城都训练家', color: '#ef4444', aliases: ['阿响', '小金'] },
  { slug: 'lyra', title: '城都训练家', color: '#f43f5e', aliases: ['琴音', '克丽丝'] },
  { slug: 'silver', title: '城都劲敌', color: '#b91c1c', aliases: ['小银'] },
  { slug: 'falkner', title: '桔梗馆主', color: '#38bdf8', aliases: ['阿速'] },
  { slug: 'bugsy', title: '桧皮馆主', color: '#65a30d', aliases: ['阿笔'] },
  { slug: 'whitney', title: '满金馆主', color: '#ec4899', aliases: ['小茜'] },
  { slug: 'morty', title: '缘朱馆主', color: '#7c3aed', aliases: ['松叶'] },
  { slug: 'chuck', title: '湛蓝馆主', color: '#c2410c', aliases: ['阿四'] },
  { slug: 'jasmine', title: '浅葱馆主', color: '#64748b', aliases: ['阿蜜'] },
  { slug: 'pryce', title: '卡吉馆主', color: '#0284c7', aliases: ['柳伯'] },
  { slug: 'clair', title: '烟墨馆主', color: '#2563eb', aliases: ['小椿'] },
  { slug: 'will', title: '城都四天王', color: '#a855f7', aliases: ['一树'] },
  { slug: 'karen', title: '城都四天王', color: '#475569', aliases: ['梨花'] },

  // Hoenn
  { slug: 'brendan', title: '丰缘训练家', color: '#ef4444', aliases: ['佑树', '小悠'] },
  { slug: 'may', title: '协调训练家', color: '#f43f5e', aliases: ['小遥'] },
  { slug: 'wally', title: '丰缘劲敌', color: '#22c55e', aliases: ['满充'] },
  { slug: 'roxanne', title: '卡那兹馆主', color: '#a16207', aliases: ['杜娟'] },
  { slug: 'brawly', title: '武斗馆主', color: '#0284c7', aliases: ['藤树'] },
  { slug: 'wattson', title: '紫堇馆主', color: '#eab308', aliases: ['铁旋'] },
  { slug: 'flannery', title: '釜炎馆主', color: '#ea580c', aliases: ['亚莎'] },
  { slug: 'norman', title: '橙华馆主', color: '#64748b', aliases: ['千里'] },
  { slug: 'winona', title: '茵郁馆主', color: '#38bdf8', aliases: ['娜琪'] },
  { slug: 'tate', title: '绿岭馆主', color: '#a855f7', aliases: ['小枫', '枫'] },
  { slug: 'liza', title: '绿岭馆主', color: '#ec4899', aliases: ['小南', '南'] },
  { slug: 'wallace', title: '丰缘冠军', color: '#06b6d4', aliases: ['米可利'] },
  { slug: 'juan', title: '琉璃馆主', color: '#0284c7', aliases: ['亚当'] },
  { slug: 'steven', title: '丰缘冠军', color: '#475569', aliases: ['大吾', '兹伏奇大吾'] },
  { slug: 'zinnia', title: '流星之民', color: '#dc2626', aliases: ['希嘉娜'] },
  { slug: 'maxie-gen6', title: '熔岩队老大', color: '#b91c1c', aliases: ['赤焰松'] },
  { slug: 'archie-gen6', title: '海洋队老大', color: '#1d4ed8', aliases: ['水梧桐'] },
  { slug: 'courtney', title: '熔岩队干部', color: '#db2777', aliases: ['篝火'] },
  { slug: 'shelly', title: '海洋队干部', color: '#0284c7', aliases: ['泉'] },

  // Sinnoh
  { slug: 'lucas', title: '神奥训练家', color: '#2563eb', aliases: ['明辉'] },
  { slug: 'dawn', title: '神奥协调家', color: '#ec4899', aliases: ['小光'] },
  { slug: 'barry', title: '神奥劲敌', color: '#f59e0b', aliases: ['阿驯', '纯'] },
  { slug: 'roark', title: '黑金馆主', color: '#b45309', aliases: ['瓢太', '瓢太馆主'] },
  { slug: 'gardenia', title: '百代馆主', color: '#16a34a', aliases: ['菜种', '菜种馆主'] },
  { slug: 'maylene', title: '帷幕馆主', color: '#e11d48', aliases: ['阿李', '阿李馆主'] },
  { slug: 'crasherwake', title: '湿原馆主', color: '#0284c7', aliases: ['吉宪', '吉宪馆主'] },
  { slug: 'fantina', title: '家缘馆主', color: '#9333ea', aliases: ['梅丽莎', '梅丽莎馆主'] },
  { slug: 'byron', title: '水脉馆主', color: '#64748b', aliases: ['东瓜', '东瓜馆主'] },
  { slug: 'candice', title: '切锋馆主', color: '#38bdf8', aliases: ['小菘', '小菘馆主'] },
  { slug: 'volkner', title: '滨海馆主', color: '#eab308', aliases: ['电磁', '电磁馆主'] },
  { slug: 'aaron', title: '神奥四天王', color: '#65a30d', aliases: ['阿柳'] },
  { slug: 'bertha', title: '神奥四天王', color: '#a16207', aliases: ['菊野'] },
  { slug: 'flint', title: '神奥四天王', color: '#ea580c', aliases: ['大叶'] },
  { slug: 'lucian', title: '神奥四天王', color: '#8b5cf6', aliases: ['悟松'] },
  { slug: 'cynthia', title: '神奥冠军', color: '#ca8a04', aliases: ['竹兰', '希罗娜', '竹兰冠军'] },
  { slug: 'cyrus', title: '银河队老大', color: '#4f46e5', aliases: ['赤日'] },
  { slug: 'mars', title: '银河队干部', color: '#dc2626', aliases: ['伙星'] },
  { slug: 'jupiter', title: '银河队干部', color: '#7e22ce', aliases: ['岁星'] },
  { slug: 'saturn', title: '银河队干部', color: '#0ea5e9', aliases: ['镇星'] },
  { slug: 'riley', title: '波导使者', color: '#2563eb', aliases: ['亚玄'] },
  { slug: 'cheryl', title: '神奥旅伴', color: '#16a34a', aliases: ['芽米'] },
  { slug: 'marley', title: '神奥旅伴', color: '#475569', aliases: ['米依'] },
  { slug: 'buck', title: '神奥旅伴', color: '#ea580c', aliases: ['麦可'] },
  { slug: 'mira', title: '神奥旅伴', color: '#ec4899', aliases: ['米茹'] },
  { slug: 'palmer', title: '对战塔大君', color: '#16a34a', aliases: ['桄榔'] },
  { slug: 'looker', title: '国际警察', color: '#92400e', aliases: ['帅哥'] },

  // Unova
  { slug: 'hilbert', title: '合众训练家', color: '#2563eb', aliases: ['透也'] },
  { slug: 'hilda', title: '合众训练家', color: '#ec4899', aliases: ['透子'] },
  { slug: 'nate', title: '合众训练家', color: '#0284c7', aliases: ['共平'] },
  { slug: 'rosa', title: '合众训练家', color: '#f43f5e', aliases: ['鸣依'] },
  { slug: 'cheren', title: '合众馆主', color: '#3b82f6', aliases: ['黑连'] },
  { slug: 'bianca', title: '博士助手', color: '#16a34a', aliases: ['白露'] },
  { slug: 'hugh', title: '合众劲敌', color: '#2563eb', aliases: ['阿修'] },
  { slug: 'cilan', title: '三曜馆主', color: '#22c55e', aliases: ['天桐'] },
  { slug: 'elesaa', title: '雷文馆主', color: '#eab308', aliases: ['小菊儿'] },
  { slug: 'skyla', title: '吹寄馆主', color: '#38bdf8', aliases: ['风露'] },
  { slug: 'roxie', title: '立涌馆主', color: '#9333ea', aliases: ['霍米加'] },
  { slug: 'iris-gen5bw2', title: '合众冠军', color: '#db2777', aliases: ['艾莉丝'] },
  { slug: 'caitlin', title: '合众四天王', color: '#c084fc', aliases: ['嘉德丽雅'] },
  { slug: 'grimsley', title: '合众四天王', color: '#475569', aliases: ['越橘'] },
  { slug: 'shauntal', title: '合众四天王', color: '#7c3aed', aliases: ['婉龙'] },
  { slug: 'alder', title: '前合众冠军', color: '#ea580c', aliases: ['阿戴克'] },
  { slug: 'n', title: '等离子队之王', color: '#10b981', aliases: ['N', '自然和谐'] },
  { slug: 'ghetsis', title: '等离子队', color: '#6b21a8', aliases: ['魁奇思'] },
  { slug: 'colress', title: '研究员', color: '#0284c7', aliases: ['阿克罗玛'] },

  // Kalos
  { slug: 'calem', title: '卡洛斯训练家', color: '#2563eb', aliases: ['卡勒姆'] },
  { slug: 'serena', title: '卡洛斯表演家', color: '#f43f5e', aliases: ['莎莉娜', '瑟蕾娜'] },
  { slug: 'viola', title: '白檀馆主', color: '#84cc16', aliases: ['紫罗兰'] },
  { slug: 'korrina', title: '娑罗馆主', color: '#f59e0b', aliases: ['可尔妮'] },
  { slug: 'clemont', title: '密阿雷馆主', color: '#eab308', aliases: ['希特隆'] },
  { slug: 'valerie', title: '香薰馆主', color: '#ec4899', aliases: ['玛绣'] },
  { slug: 'diantha', title: '卡洛斯冠军', color: '#e11d48', aliases: ['卡露妮'] },
  { slug: 'lysandre', title: '闪焰队老大', color: '#dc2626', aliases: ['弗拉达利'] },

  // Alola
  { slug: 'lillie', title: '阿罗拉旅伴', color: '#38bdf8', aliases: ['莉莉艾'] },
  { slug: 'gladion', title: '阿罗拉劲敌', color: '#475569', aliases: ['格拉吉欧'] },
  { slug: 'hau', title: '阿罗拉劲敌', color: '#10b981', aliases: ['哈乌'] },
  { slug: 'mallow', title: '草之队长', color: '#22c55e', aliases: ['玛奥'] },
  { slug: 'lana', title: '水之队长', color: '#0284c7', aliases: ['水莲'] },
  { slug: 'kiawe', title: '火之队长', color: '#ea580c', aliases: ['卡奇'] },
  { slug: 'acerola', title: '幽灵四天王', color: '#9333ea', aliases: ['阿塞萝拉'] },
  { slug: 'lusamine', title: '以太理事长', color: '#eab308', aliases: ['露莎米奈'] },
  { slug: 'guzma', title: '骷髅队老大', color: '#64748b', aliases: ['古兹马'] },

  // Galar
  { slug: 'gloria', title: '伽勒尔训练家', color: '#e11d48', aliases: ['小优'] },
  { slug: 'victor', title: '伽勒尔训练家', color: '#2563eb', aliases: ['小胜'] },
  { slug: 'hop', title: '伽勒尔劲敌', color: '#6366f1', aliases: ['赫普'] },
  { slug: 'marnie', title: '尖钉镇偶像', color: '#db2777', aliases: ['玛俐'] },
  { slug: 'bede', title: '妖精馆主', color: '#c084fc', aliases: ['彼特'] },
  { slug: 'nessa', title: '水舟馆主', color: '#0284c7', aliases: ['露璃娜'] },
  { slug: 'bea', title: '溯传馆主', color: '#ea580c', aliases: ['彩豆'] },
  { slug: 'allister', title: '幽灵馆主', color: '#7c3aed', aliases: ['欧尼奥'] },
  { slug: 'piers', title: '尖钉馆主', color: '#475569', aliases: ['聂梓'] },
  { slug: 'raihan', title: '拳关馆主', color: '#f97316', aliases: ['奇巴纳'] },
  { slug: 'leon', title: '伽勒尔冠军', color: '#7c3aed', aliases: ['丹帝'] },

  // Hisui
  { slug: 'akari', title: '银河队调查员', color: '#e11d48', aliases: ['照'] },
  { slug: 'rei', title: '银河队调查员', color: '#2563eb', aliases: ['明耀'] },
  { slug: 'volo', title: '银杏商会', color: '#eab308', aliases: ['望罗'] },
  { slug: 'irida', title: '珍珠队首领', color: '#ec4899', aliases: ['珠贝'] },
  { slug: 'adaman', title: '金刚队首领', color: '#0284c7', aliases: ['刚石'] },
  { slug: 'cogita', title: '古隐士', color: '#475569', aliases: ['吾思'] },
  { slug: 'cyllene', title: '调查组队长', color: '#4f46e5', aliases: ['星月'] },
  { slug: 'kamado', title: '银河队团长', color: '#991b1b', aliases: ['马加木'] },

  // Paldea
  { slug: 'nemona', title: '冠军级劲敌', color: '#16a34a', aliases: ['妮莫'] },
  { slug: 'arven', title: '帕底亚前辈', color: '#f59e0b', aliases: ['派帕'] },
  { slug: 'penny', title: '天星队真老大', color: '#3b82f6', aliases: ['牡丹'] },
  { slug: 'iono', title: '酿光馆主', color: '#ec4899', aliases: ['奇树'] },
  { slug: 'larry', title: '锦汇馆主', color: '#64748b', aliases: ['青木'] },
  { slug: 'grusha', title: '霜抹馆主', color: '#38bdf8', aliases: ['古鲁夏'] },
  { slug: 'rika', title: '帕底亚四天王', color: '#a16207', aliases: ['辛俐'] },
  { slug: 'geeta', title: '首席冠军', color: '#4f46e5', aliases: ['也慈'] },
  { slug: 'carmine', title: '北上乡学姐', color: '#dc2626', aliases: ['丹瑜'] },
  { slug: 'kieran', title: '蓝莓冠军', color: '#7c3aed', aliases: ['乌栗'] },

  // Recurring Town & Trainer NPCs
  { slug: 'nurse', title: '宝可梦中心', color: '#ec4899', aliases: ['乔伊小姐', '乔伊', '乔伊护士'] },
  { slug: 'policeman', title: '地区警官', color: '#0284c7', aliases: ['君莎小姐', '君莎', '君莎警官'] },
  { slug: 'hiker', title: '登山男', color: '#92400e', aliases: ['登山男', '登山家'] },
  { slug: 'youngster', title: '短裤小子', color: '#3b82f6', aliases: ['短裤小子'] },
  { slug: 'lass', title: '迷你裙', color: '#ec4899', aliases: ['迷你裙'] },
  { slug: 'bugcatcher', title: '捕虫少年', color: '#65a30d', aliases: ['捕虫少年'] },
  { slug: 'rocketgrunt', title: '火箭队手下', color: '#334155', aliases: ['火箭队手下', '火箭队队员'] },
  { slug: 'galacticgrunt', title: '银河队手下', color: '#0ea5e9', aliases: ['银河队手下', '银河队队员'] },
  { slug: 'clerk', title: '商店店员', color: '#0ea5e9', aliases: ['店员', '友好商店店员', '自行车店店长', '店长'] },
];

/** Popular Pokémon species index for quick avatar resolution even when not in party/box */
const COMMON_POKEMON_SPEAKERS: Array<{ nameCn: string; speciesId: string; num: number; cry?: RegExp }> = [
  { nameCn: '皮卡丘', speciesId: 'pikachu', num: 25, cry: /^(?:皮卡|比卡|皮丘)/ },
  { nameCn: '伊布', speciesId: 'eevee', num: 133, cry: /^(?:布伊|伊布)/ },
  { nameCn: '喵喵', speciesId: 'meowth', num: 52, cry: /^(?:喵[~！!…—]|喵喵)/ },
  { nameCn: '可达鸭', speciesId: 'psyduck', num: 54, cry: /^嘎[~？?！!]/ },
  { nameCn: '胖丁', speciesId: 'jigglypuff', num: 39, cry: /^胖丁/ },
  { nameCn: '喷火龙', speciesId: 'charizard', num: 6 },
  { nameCn: '妙蛙种子', speciesId: 'bulbasaur', num: 1, cry: /^种子/ },
  { nameCn: '杰尼龟', speciesId: 'squirtle', num: 7, cry: /^杰尼/ },
  { nameCn: '耿鬼', speciesId: 'gengar', num: 94, cry: /^桀桀|耿鬼/ },
  { nameCn: '卡比兽', speciesId: 'snorlax', num: 143 },
  { nameCn: '快龙', speciesId: 'dragonite', num: 149 },
  { nameCn: '超梦', speciesId: 'mewtwo', num: 150 },
  { nameCn: '梦幻', speciesId: 'mew', num: 151, cry: /^谬[~！!]/ },
  { nameCn: '波克比', speciesId: 'togepi', num: 175, cry: /^恰叽|波克/ },
  { nameCn: '果然翁', speciesId: 'wobbuffet', num: 202, cry: /^索[~！!]|果然/ },
  { nameCn: '沙奈朵', speciesId: 'gardevoir', num: 282 },
  { nameCn: '拉鲁拉丝', speciesId: 'ralts', num: 280, cry: /^拉鲁/ },
  { nameCn: '奇鲁莉安', speciesId: 'kirlia', num: 281 },
  { nameCn: '小磁怪', speciesId: 'magnemite', num: 81, cry: /^磁[~！!…—]|哔[~！!]/ },
  { nameCn: '三合一磁怪', speciesId: 'magneton', num: 82 },
  { nameCn: '自爆磁怪', speciesId: 'magnezone', num: 462 },
  { nameCn: '大岩蛇', speciesId: 'onix', num: 95, cry: /^(?:大岩|吼[~！!…—]|嘎吼)/ },
  { nameCn: '大钢蛇', speciesId: 'steelix', num: 208 },
  { nameCn: '可可多拉', speciesId: 'aron', num: 304, cry: /^(?:可多|可可|多拉)/ },
  { nameCn: '波加曼', speciesId: 'piplup', num: 393, cry: /^(?:波加|波洽)/ },
  { nameCn: '草苗龟', speciesId: 'turtwig', num: 387, cry: /^(?:草苗|嫩苗)/ },
  { nameCn: '小火焰猴', speciesId: 'chimchar', num: 390, cry: /^(?:恰[~！!]|小猴)/ },
  { nameCn: '魅力喵', speciesId: 'glameow', num: 431, cry: /^(?:波洽喵|喵呜|喵[~！!…—])/ },
  { nameCn: '无壳海兔', speciesId: 'shellos', num: 422, cry: /^(?:慕呜|呜慕|姆呜|呜姆|海兔)/ },
  { nameCn: '烈咬陆鲨', speciesId: 'garchomp', num: 445 },
  { nameCn: '圆陆鲨', speciesId: 'gible', num: 443 },
  { nameCn: '路卡利欧', speciesId: 'lucario', num: 448 },
  { nameCn: '利欧路', speciesId: 'riolu', num: 447 },
  { nameCn: '洛托姆', speciesId: 'rotom', num: 479, cry: /洛托[！!。？?~]|^洛托/ },
  { nameCn: '手机洛托姆', speciesId: 'rotom', num: 479, cry: /洛托[！!。？?~]/ },
  { nameCn: '索罗亚', speciesId: 'zorua', num: 570 },
  { nameCn: '索罗亚克', speciesId: 'zoroark', num: 571 },
  { nameCn: '甲贺忍蛙', speciesId: 'greninja', num: 658, cry: /^口桀|忍蛙/ },
  { nameCn: '仙子伊布', speciesId: 'sylveon', num: 700 },
  { nameCn: '月亮伊布', speciesId: 'umbreon', num: 197 },
  { nameCn: '太阳伊布', speciesId: 'espeon', num: 196 },
  { nameCn: '冰伊布', speciesId: 'glaceon', num: 471 },
  { nameCn: '谜拟丘', speciesId: 'mimikyu', num: 778 },
  { nameCn: '美纳斯', speciesId: 'milotic', num: 350 },
  { nameCn: '巨金怪', speciesId: 'metagross', num: 376 },
  { nameCn: '暴飞龙', speciesId: 'salamence', num: 373 },
  { nameCn: '班基拉斯', speciesId: 'tyranitar', num: 248 },
  { nameCn: '帕奇利兹', speciesId: 'pachirisu', num: 417 },
  { nameCn: '姆克儿', speciesId: 'starly', num: 396 },
  { nameCn: '小猫怪', speciesId: 'shinx', num: 403 },
  { nameCn: '伦琴猫', speciesId: 'luxray', num: 405 },
  { nameCn: '长耳兔', speciesId: 'lopunny', num: 428 },
  { nameCn: '魔幻假面喵', speciesId: 'meowscarada', num: 908 },
  { nameCn: '新叶喵', speciesId: 'sprigatito', num: 906 },
  { nameCn: '苍炎刃鬼', speciesId: 'ceruledge', num: 937 },
  { nameCn: '红莲铠骑', speciesId: 'armarouge', num: 936 },
  { nameCn: '巨锻匠', speciesId: 'tinkaton', num: 959 },
  { nameCn: '故勒顿', speciesId: 'koraidon', num: 1007 },
  { nameCn: '密勒顿', speciesId: 'miraidon', num: 1008 },
  { nameCn: '厄诡椪', speciesId: 'ogerpon', num: 1017 },
  { nameCn: '阿尔宙斯', speciesId: 'arceus', num: 493 },
];

const ACCENT_PALETTE = [
  '#dc2626',
  '#2563eb',
  '#16a34a',
  '#9333ea',
  '#ea580c',
  '#0284c7',
  '#db2777',
  '#0d9488',
  '#ca8a04',
  '#4f46e5',
];

function hashColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) | 0;
  }
  return ACCENT_PALETTE[Math.abs(h) % ACCENT_PALETTE.length];
}

function pickMonogram(name: string): string {
  const clean = String(name || '').replace(/[^\u4e00-\u9fffa-zA-Z0-9]/g, '');
  if (!clean) return '?';
  if (/^[a-zA-Z0-9]+$/.test(clean)) return clean.slice(0, 2).toUpperCase();
  return clean.slice(0, 1);
}

export interface AvatarCropOptions {
  /** Zoom factor >= 1.0 (auto-computed for tall portraits when omitted) */
  zoom?: number;
  /** Horizontal center ratio 0..1 (default 0.5) */
  focusX?: number;
  /** Vertical focus ratio 0..1 (default auto: ~0.18 for tall portraits, ~0.35 for squares) */
  focusY?: number;
  maxDim?: number;
}

/**
 * Compute default head/bust focus crop parameters from natural image aspect ratio.
 * Tall full-body anime portraits (e.g. 832x1216) automatically zoom in on the head & shoulders!
 */
export function getAutoHeadCropDefaults(width: number, height: number): {
  zoom: number;
  focusX: number;
  focusY: number;
} {
  const ratio = width > 0 ? height / width : 1;
  if (ratio >= 1.55) {
    // Full-body tall portrait: zoom into head & upper shoulders
    return { zoom: 1.7, focusX: 0.5, focusY: 0.17 };
  }
  if (ratio >= 1.2) {
    // Half-body / knee-up portrait (e.g. 832x1216)
    return { zoom: 1.4, focusX: 0.5, focusY: 0.2 };
  }
  if (ratio <= 0.78) {
    // Wide landscape illustration: gently zoom slightly toward upper-center face
    return { zoom: 1.15, focusX: 0.5, focusY: 0.28 };
  }
  // Square headshot
  return { zoom: 1.0, focusX: 0.5, focusY: 0.35 };
}

/**
 * Crop and compress an image DataURL into a crisp square avatar focused on the character's head.
 */
export function cropAvatarDataUrl(rawUrl: string, opts?: AvatarCropOptions): Promise<string> {
  return new Promise(resolve => {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      resolve(rawUrl);
      return;
    }
    const img = new Image();
    img.onerror = () => resolve(rawUrl);
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const auto = getAutoHeadCropDefaults(w, h);
        const zoom = Math.max(1, Math.min(3.5, opts?.zoom ?? auto.zoom));
        const focusX = Math.max(0, Math.min(1, opts?.focusX ?? auto.focusX));
        const focusY = Math.max(0, Math.min(1, opts?.focusY ?? auto.focusY));

        const baseSide = Math.min(w, h);
        const cropSide = Math.max(32, baseSide / zoom);
        const cx = w * focusX;
        const cy = h * focusY;
        const sx = Math.max(0, Math.min(w - cropSide, cx - cropSide / 2));
        const sy = Math.max(0, Math.min(h - cropSide, cy - cropSide / 2));

        const target = Math.min(opts?.maxDim || 256, Math.max(128, Math.round(cropSide)));
        const canvas = document.createElement('canvas');
        canvas.width = target;
        canvas.height = target;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, target, target);
        let out = canvas.toDataURL('image/webp', 0.88);
        if (!out.startsWith('data:image/webp')) {
          out = canvas.toDataURL('image/jpeg', 0.88);
        }
        resolve(out);
      } catch {
        resolve(rawUrl);
      }
    };
    img.src = rawUrl;
  });
}

/** Read a File to raw DataURL + natural dimensions for interactive head-crop preview. */
export function readAvatarFileForCrop(file: File): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('未选择图片文件'));
    if (file.size > 15 * 1024 * 1024) {
      return reject(new Error('原始图片不能超过 15MB'));
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片文件失败'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (typeof Image === 'undefined') {
        resolve({ dataUrl, width: 256, height: 256 });
        return;
      }
      const img = new Image();
      img.onerror = () => resolve({ dataUrl, width: 256, height: 256 });
      img.onload = () => resolve({ dataUrl, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height });
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Client-side avatar image auto-head-crop & compression helper (keeps custom NPC avatars crisp and <60KB).
 */
export async function compressAvatarImageFile(file: File, maxDim = 256): Promise<string> {
  const { dataUrl } = await readAvatarFileForCrop(file);
  return cropAvatarDataUrl(dataUrl, { maxDim });
}

function makePokemonAvatar(mon: PokemonInstance, roleTag: string): ResolvedSpeakerAvatar {
  const displayName = mon.nickname?.trim() || mon.nameCn;
  return {
    kind: 'pokemon',
    name: displayName,
    roleTag,
    accentColor: '#0ea5e9',
    speciesId: mon.speciesId,
    speciesNum: mon.speciesNum,
    shiny: mon.shiny,
    monogram: pickMonogram(displayName),
  };
}

/**
 * Build a speaker avatar registry for the current save, DIY roster, official Pokémon cast,
 * and user-uploaded custom avatars (which take top priority for any NPC/Pokémon/protagonist).
 */
/** Pre-sorted all-Pokédex Chinese species names (longest first, >=2 chars) for zero-I/O scene Pokémon avatar lookup */
const ALL_POKEDEX_CN_NAMES_SORTED: string[] = Object.keys(SPECIES_CN_TO_BASIC)
  .filter(n => n.length >= 2)
  .sort((a, b) => b.length - a.length);

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Build a safe cry-matching RegExp from a Pokémon's Chinese species name (e.g. "可可多拉" -> "可多|可可|多拉"). */
function deriveAutoCryPattern(nameCn: string): RegExp | null {
  const clean = String(nameCn || '').replace(/^(?:小|大|超|巨|洗翠|阿罗拉|伽勒尔|帕底亚|Mega|超级)/, '').trim();
  const tokens = new Set<string>();
  if (clean.length >= 2) tokens.add(clean.slice(0, 2));
  if (clean.length >= 3) {
    tokens.add(clean.slice(1, 3));
    if (clean[0] === clean[1]) tokens.add(clean.slice(1, 3)); // e.g. 可可多拉 -> 可多
  }
  if (nameCn.length >= 3 && nameCn.slice(0, 2) !== clean.slice(0, 2)) {
    tokens.add(nameCn.slice(0, 2));
  }
  const filtered = Array.from(tokens).filter(
    t => t.length >= 2 && !/^(?:什么|怎么|可以|这个|那个|没有|不是|已经|知道|现在|这里|那里|一下|大家|我们|你们|他们|她们)$/.test(t),
  );
  if (filtered.length === 0) return null;
  return new RegExp(`^(?:${filtered.map(escapeRegExp).join('|')})`);
}

export function buildSpeakerRegistry(
  save: GameSave | null,
  boundPersona?: UserPersonaProfile | null,
  diyCharacters?: DiyCharacterEntry[],
  customAvatars?: Record<string, string>,
): SpeakerRegistry {
  const byName = new Map<string, ResolvedSpeakerAvatar>();
  const priorityCryMatches: Array<{ pattern: RegExp; avatar: ResolvedSpeakerAvatar; shortCryOnly?: boolean }> = [];
  const baseCryMatches: Array<{ pattern: RegExp; avatar: ResolvedSpeakerAvatar; shortCryOnly?: boolean }> = [];
  const partyCallNames: string[] = [];
  let protagonistAvatar: ResolvedSpeakerAvatar | null = null;
  let protagonistName = '';

  const register = (key: string, avatar: ResolvedSpeakerAvatar, overwrite = false) => {
    const clean = String(key || '').trim();
    if (!clean) return;
    if (!overwrite && byName.has(clean)) return;
    byName.set(clean, avatar);
  };

  // 1a. All 462 High-Res Anime Character Portraits across all regions (auto-cropped to head/bust!)
  for (const canonicalName of Object.keys(NPC_PORTRAIT_FILES)) {
    const urls = resolveCanonNpcPortraitUrls(canonicalName);
    if (!urls) continue;
    register(canonicalName, {
      kind: 'custom_image',
      name: canonicalName,
      roleTag: '登场人物',
      accentColor: hashColor(canonicalName),
      imageUrl: urls[0],
      fallbackUrls: urls.slice(1),
      isTallPortrait: true,
      monogram: pickMonogram(canonicalName),
    });
  }
  for (const [alias, canonical] of Object.entries(NPC_PORTRAIT_ALIASES)) {
    const targetAv = byName.get(canonical);
    if (targetAv) {
      register(alias, { ...targetAv, name: alias });
    }
  }

  // 1b. Official Pokémon NPC metadata (enriches roleTag & accentColor; keeps high-res anime portrait first and Showdown sprite as offline fallback!)
  for (const npc of OFFICIAL_NPC_LIST) {
    const primaryName = npc.aliases[0];
    const showdownUrl = `${SHOWDOWN_TRAINER_BASE}/${npc.slug}.png`;
    const portraitUrls =
      npc.aliases.map(a => resolveCanonNpcPortraitUrls(a)).find((u): u is [string, string] => Boolean(u)) || null;
    const avatar: ResolvedSpeakerAvatar = portraitUrls
      ? {
          kind: 'custom_image',
          name: primaryName,
          roleTag: npc.title,
          accentColor: npc.color || hashColor(primaryName),
          imageUrl: portraitUrls[0],
          fallbackUrls: [...portraitUrls.slice(1), showdownUrl],
          isTallPortrait: true,
          monogram: pickMonogram(primaryName),
        }
      : {
          kind: 'trainer_sprite',
          name: primaryName,
          roleTag: npc.title,
          accentColor: npc.color || hashColor(primaryName),
          imageUrl: showdownUrl,
          monogram: pickMonogram(primaryName),
        };
    for (const alias of npc.aliases) {
      register(alias, { ...avatar, name: alias }, true);
    }
  }

  // 2. Common Pokémon species baseline
  const commonCryBySpeciesId = new Map<string, RegExp>();
  for (const pk of COMMON_POKEMON_SPEAKERS) {
    const avatar: ResolvedSpeakerAvatar = {
      kind: 'pokemon',
      name: pk.nameCn,
      roleTag: '宝可梦',
      accentColor: '#0284c7',
      speciesId: pk.speciesId,
      speciesNum: pk.num,
      monogram: pickMonogram(pk.nameCn),
    };
    register(pk.nameCn, avatar);
    if (pk.cry) {
      commonCryBySpeciesId.set(pk.speciesId.toLowerCase(), pk.cry);
      baseCryMatches.push({ pattern: pk.cry, avatar });
    }
  }

  // 3. DIY / DLC custom characters
  if (Array.isArray(diyCharacters)) {
    for (const ch of diyCharacters) {
      if (!ch || !ch.name) continue;
      const avatar: ResolvedSpeakerAvatar = ch.avatarDataUrl
        ? {
            kind: 'custom_image',
            name: ch.name,
            roleTag: ch.title || (ch.isDlc ? 'DLC角色' : 'DIY角色'),
            accentColor: hashColor(ch.name),
            imageUrl: ch.avatarDataUrl,
            monogram: pickMonogram(ch.name),
          }
        : {
            kind: 'monogram',
            name: ch.name,
            roleTag: ch.title || (ch.isDlc ? 'DLC角色' : 'DIY角色'),
            accentColor: hashColor(ch.name),
            monogram: pickMonogram(ch.name),
          };
      register(ch.name, avatar, true);
      for (const alias of ch.aliases || []) {
        register(alias, { ...avatar, name: alias }, true);
      }
    }
  }

  // 4. Current save: nearby wilds, box, party, relationships NPCs, and protagonist
  if (save?.state) {
    for (const nb of save.state.nearbyPokemon || []) {
      if (!nb?.nameCn) continue;
      register(
        nb.nameCn,
        {
          kind: 'pokemon',
          name: nb.nameCn,
          roleTag: `野生 Lv.${nb.level}`,
          accentColor: '#16a34a',
          speciesId: nb.speciesId,
          speciesNum: nb.speciesNum,
          monogram: pickMonogram(nb.nameCn),
        },
        false,
      );
    }

    for (const mon of save.state.box || []) {
      const av = makePokemonAvatar(mon, `盒子 Lv.${mon.level}`);
      if (mon.nickname?.trim()) register(mon.nickname.trim(), av, true);
      if (mon.nameCn) register(mon.nameCn, { ...av, name: mon.nickname?.trim() || mon.nameCn }, false);
    }

    for (const mon of save.state.party || []) {
      const av = makePokemonAvatar(mon, `同行 Lv.${mon.level}`);
      if (mon.nickname?.trim()) {
        const nick = mon.nickname.trim();
        register(nick, av, true);
        partyCallNames.push(nick);
      }
      if (mon.nameCn) {
        register(mon.nameCn, av, true);
        partyCallNames.push(mon.nameCn);
      }
      // Bind priority cry match using the player's actual party Pokémon (preserves nickname, shiny & level tag!)
      const knownCry = commonCryBySpeciesId.get(String(mon.speciesId || '').toLowerCase());
      if (knownCry) {
        priorityCryMatches.push({ pattern: knownCry, avatar: av });
      }
      const autoCry = deriveAutoCryPattern(mon.nameCn);
      if (autoCry) {
        priorityCryMatches.push({ pattern: autoCry, avatar: av, shortCryOnly: true });
      }
    }

    for (const [npcName, rel] of Object.entries(save.state.relationships || {})) {
      const clean = npcName.trim();
      if (!clean) continue;
      const existing = byName.get(clean);
      const affTag = typeof rel?.affinity === 'number' ? `好感 ${rel.affinity}` : '登场角色';
      if (existing) {
        byName.set(clean, {
          ...existing,
          roleTag: existing.roleTag ? `${existing.roleTag} · ${affTag}` : affTag,
        });
      } else {
        const dynUrls = resolveCanonNpcPortraitUrls(clean);
        if (dynUrls) {
          register(clean, {
            kind: 'custom_image',
            name: clean,
            roleTag: rel?.note?.trim() ? rel.note.trim().slice(0, 14) : affTag,
            accentColor: hashColor(clean),
            imageUrl: dynUrls[0],
            fallbackUrls: dynUrls.slice(1),
            isTallPortrait: true,
            monogram: pickMonogram(clean),
          });
        } else {
          register(clean, {
            kind: 'monogram',
            name: clean,
            roleTag: rel?.note?.trim() ? rel.note.trim().slice(0, 14) : affTag,
            accentColor: hashColor(clean),
            monogram: pickMonogram(clean),
          });
        }
      }
    }

    const trainerName = (save.state.trainer?.name || boundPersona?.name || '').trim();
    if (trainerName) {
      const playerAvatar: ResolvedSpeakerAvatar = boundPersona?.avatarDataUrl
        ? {
            kind: 'custom_image',
            name: trainerName,
            roleTag: '主角',
            accentColor: '#dc2626',
            imageUrl: boundPersona.avatarDataUrl,
            isUserUploaded: true,
            monogram: pickMonogram(trainerName),
          }
        : {
            kind: 'monogram',
            name: trainerName,
            roleTag: save.state.trainer?.identity || '主角',
            accentColor: '#dc2626',
            monogram: pickMonogram(trainerName),
          };
      register(trainerName, playerAvatar, true);
      protagonistAvatar = playerAvatar;
      protagonistName = trainerName;
      if (boundPersona?.name && boundPersona.name.trim() !== trainerName) {
        register(boundPersona.name.trim(), playerAvatar, true);
      }
    }
  }

  // 5. User-uploaded Custom Avatars (HIGHEST priority — overrides Showdown/Monogram/Pokemon for any matched name)
  if (customAvatars && typeof customAvatars === 'object') {
    for (const [rawName, dataUrl] of Object.entries(customAvatars)) {
      const name = String(rawName || '').trim();
      const url = String(dataUrl || '').trim();
      if (!name || !url) continue;
      const prev = byName.get(name);
      const customAv: ResolvedSpeakerAvatar = {
        kind: 'custom_image',
        name,
        roleTag: prev?.roleTag || '自定义头像',
        accentColor: prev?.accentColor || hashColor(name),
        imageUrl: url,
        isUserUploaded: true,
        monogram: pickMonogram(name),
      };
      byName.set(name, customAv);
      if (protagonistName && name === protagonistName) {
        protagonistAvatar = customAv;
      }
    }
  }

  const knownNames = Array.from(byName.keys()).sort((a, b) => b.length - a.length);
  return {
    knownNames,
    byName,
    cryMatches: [...priorityCryMatches, ...baseCryMatches],
    protagonistAvatar,
    protagonistName,
    partyCallNames: Array.from(new Set(partyCallNames)),
  };
}

/** Resolve any speaker label to an avatar (fallback to monogram badge for brand-new NPCs). */
export function resolveSpeakerAvatar(rawName: string, registry: SpeakerRegistry): ResolvedSpeakerAvatar {
  const clean = rawName
    .trim()
    .replace(/^\*{1,2}|\*{1,2}$/g, '')
    .replace(/^[【\[\(（]|[】\]\)）]$/g, '')
    .trim();

  const direct = registry.byName.get(clean);
  if (direct) return direct;

  // Check full 1,025 Pokédex Chinese species names
  const dexBasic = SPECIES_CN_TO_BASIC[clean];
  if (dexBasic) {
    return {
      kind: 'pokemon',
      name: clean,
      roleTag: '宝可梦',
      accentColor: '#0284c7',
      speciesId: dexBasic[0],
      speciesNum: dexBasic[1],
      monogram: pickMonogram(clean),
    };
  }

  for (const kn of registry.knownNames) {
    if (kn.length >= 2 && clean.includes(kn)) {
      const found = registry.byName.get(kn)!;
      return { ...found, name: clean.length <= 8 ? clean : found.name };
    }
  }

  return {
    kind: 'monogram',
    name: clean || '登场角色',
    roleTag: '角色对话',
    accentColor: hashColor(clean || 'npc'),
    monogram: pickMonogram(clean || '话'),
  };
}

const SPEECH_VERBS =
  '(?:开口|说道|说着|笑道|笑着|轻笑|冷笑|苦笑|哼笑|低语|轻声|冷声|沉声|柔声|朗声|高声|大喊|喊道|叫道|唤道|问道|反问|追问|回答|回应|回道|提醒|叮嘱|警告|感叹|叹道|叹气|嘀咕|抱怨|欢呼|惊呼|插嘴|打断|叫唤|鸣叫|低鸣|嘶鸣|欢叫|发声|传音|问道|答道|笑道|解释道|补充道|抱怨道|喃喃道|自言自语|传了过来|传来|响起|道|说|喊|叫|问|答)';

const INVALID_SPEAKER_RE =
  /^(?:这|那|它|他|她|我|你|众人|大家|空气|风|雨|光|声音|四周|远处|前方|耳边|此时|突然|忽然|接着|随后|只见|不过|然而|但是|因为|所以|如果|虽然|其实|刚才|此刻|顿时|于是|仿佛|像是|似乎|好像|什么|怎么|为什么|系统|提示|注意|说明|规则|结算|判定|检定|目标|主线|任务|道路|地方|这里|那里)$/;

/** Preceding words that almost always introduce a quoted NOUN / TITLE / PLACE rather than dialogue */
const NOUN_INTRO_BEFORE_QUOTE_RE =
  /(?:的|之|名为|叫做|称作|叫作|写着|印着|标着|刻着|挂着|贴着|所谓|称为|穿越|来到|前往|进入|离开|位于|指向|名为|写有|取名|起名|号称|俗称|使用|使出|发动|触发|施展|学会|领悟)\s*$/u;

/** Following characters that indicate the quote is an inline NOUN inside an ongoing sentence (e.g. 「206号自行车道」前往天冠山) */
const NOUN_CONTINUE_AFTER_QUOTE_RE =
  /^(?:的|之|中|内|里|上|下|前|后|旁|边|与|和|及|或|等|前往|通往|方向|区域|路线|地点|招式|技能|特性|气场|徽章|道具|状态|模式|效果|系统|文字|招牌|牌子|名字|称号|一词|二字|三字|四字)/u;

interface QuoteSpan {
  start: number;
  end: number;
  open: string;
  inner: string;
  close: string;
}

/**
 * Find all properly paired quote spans in a line, supporting:
 * - Chinese curly quotes: “...”
 * - Corner brackets: 「...」 and 『...』
 * - Straight ASCII double quotes: "..."
 */
function findQuoteSpans(text: string): QuoteSpan[] {
  const spans: QuoteSpan[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    let closeCh = '';
    if (ch === '“') closeCh = '”';
    else if (ch === '「') closeCh = '」';
    else if (ch === '『') closeCh = '』';
    else if (ch === '"') closeCh = '"';

    if (!closeCh) {
      i++;
      continue;
    }

    // Avoid treating HTML/code attribute quotes like attr="val" as speech
    if (ch === '"' && i > 0 && text[i - 1] === '=') {
      i++;
      continue;
    }

    const endIdx = text.indexOf(closeCh, i + 1);
    if (endIdx > i + 1) {
      const inner = text.slice(i + 1, endIdx).trim();
      spans.push({
        start: i,
        end: endIdx + 1,
        open: ch,
        inner,
        close: closeCh,
      });
      i = endIdx + 1;
      continue;
    }
    i++;
  }
  return spans;
}

/**
 * Strict spoken-dialogue heuristic:
 * Rejects inline nouns/places/moves like 「206号自行车道」 or “十万伏特” while accepting real character speech.
 */
function isSpokenQuoteStrict(
  span: QuoteSpan,
  before: string,
  after: string,
  isStandaloneWholeLine: boolean,
): boolean {
  const inner = span.inner.trim();
  if (inner.length < 2) return false;

  const beforeTrim = before.trim();
  const afterTrim = after.trim();

  // Rule 1: Inline noun introducer before quote (e.g. "南边的「206号自行车道」", "写着「欢迎光临」")
  if (!isStandaloneWholeLine && NOUN_INTRO_BEFORE_QUOTE_RE.test(beforeTrim)) {
    return false;
  }

  // Rule 2: Quote acts as grammatical noun/object continuing directly into next clause without speech verb
  if (!isStandaloneWholeLine && afterTrim) {
    if (NOUN_CONTINUE_AFTER_QUOTE_RE.test(afterTrim)) {
      return false;
    }
    // If quote is followed immediately by non-punctuation Chinese text that has NO speech verb in its first clause,
    // e.g. `「206号自行车道」沿着海边延伸`, it's almost certainly an embedded noun, not speech.
    const firstAfterChar = afterTrim[0];
    const startsWithCjk = /[\u4e00-\u9fff]/.test(firstAfterChar);
    if (startsWithCjk) {
      const firstClause = afterTrim.split(/[，。！？；\n]/)[0] || '';
      const hasAfterSpeechVerb = new RegExp(SPEECH_VERBS).test(firstClause);
      if (!hasAfterSpeechVerb) {
        return false;
      }
    }
  }

  // Rule 3: Short unpunctuated phrases (<= 14 chars, no dialogue punctuation like ，。！？!?…—~～)
  // are almost always proper nouns/moves/locations unless standalone explicit speech line.
  const hasSpeechPunct = /[，。！？!?…—~～、]/.test(inner);
  if (!hasSpeechPunct && inner.length <= 14) {
    // Allow short explicit dialogue ONLY if introduced with an explicit colon right before the quote (e.g. 竹兰：“走吧”)
    const hasExplicitColonIntro = /[：:]\s*$/.test(beforeTrim);
    if (!hasExplicitColonIntro && !isStandaloneWholeLine) {
      return false;
    }
    // Even on standalone line, reject pure title/location/label like 「206号自行车道」 without speech punctuation
    if (!hasSpeechPunct && /^(?:[0-9一二三四五六七八九十]+号)?[\u4e00-\u9fffA-Za-z0-9·\s]{2,12}(?:道|市|镇|村|岛|山|洞|馆|店|区|馆|塔|港|湾|湖|河|林|森|路|街|桥|中心|遗迹|大道|车道|广场|学院|球)$/.test(inner)) {
      return false;
    }
  }

  return true;
}

function findKnownSpeakerInClause(
  clause: string,
  registry: SpeakerRegistry,
  excludedNames?: Set<string>,
): ResolvedSpeakerAvatar | null {
  // Always strip quoted text `“...”` / `"..."` / `「...」` / `『...』` before scanning for speaker names!
  const trimmed = stripAllQuotedSpans(clause).trim();
  if (!trimmed) return null;

  const mentions = collectEntityMentions(trimmed, registry, 'any', excludedNames);
  if (mentions.length === 0) return null;
  const subjects = mentions.filter(m => !m.isObjectPosition);
  const pool = subjects.length > 0 ? subjects : mentions;
  // Prefer the grammatical actor closest to the speech verb / end of lead-in clause among non-object subjects
  pool.sort((a, b) => b.pos - a.pos);
  return pool[0].avatar;
}

/**
 * Replace all quoted spans (`“...”`, `"..."`, `「...」`, `『...』`) with spaces so automatic
 * speaker extraction NEVER mistakenly picks a name mentioned inside quotation marks!
 */
export function stripAllQuotedSpans(text: string): string {
  if (!text) return '';
  const spans = findQuoteSpans(text);
  if (spans.length === 0) return text;
  let out = '';
  let last = 0;
  for (const sp of spans) {
    out += text.slice(last, sp.start) + ' ';
    last = sp.end;
  }
  out += text.slice(last);
  return out;
}

/**
 * Infer a dramatic speaker from a colon-ending lead-in narration paragraph, e.g.:
 * "沙奈朵站在明辉身侧，轻轻抬起手臂指向前方的森林：" -> "沙奈朵"
 */
function inferPendingSpeakerFromColonLine(
  line: string,
  registry: SpeakerRegistry,
): ResolvedSpeakerAvatar | null {
  const trimmed = stripAllQuotedSpans(line).trim();
  if (!/[：:]\s*$/.test(trimmed)) return null;

  // 1. Prefer grammatical subject across the colon-ending paragraph (handles multi-sentence paragraphs where sentence 2 uses "她/它")
  const subj = inferSubjectSpeakerFromNarration(trimmed, registry, {
    preferKind: 'any',
    direction: 'prev',
  });
  if (subj) return subj;

  // 2. Fallback to descriptive character role right before speech/sound clue
  const lastSentence = trimmed.split(/[。！？]/).filter(Boolean).pop() || trimmed;
  const roleMatches = lastSentence.match(
    /(少女|女孩|女生|女子|女性|小姐|大小姐|少年|男孩|男生|青年|男子|大叔|老人|老者|老爷爷|老奶奶|店长|老板|店员|服务员|护士|警官|研究员|博士|矿工|登山男|训练家|黑衣人|声音)/g,
  );
  if (roleMatches && roleMatches.length > 0) {
    const roleLabel = roleMatches[roleMatches.length - 1];
    return resolveSpeakerAvatar(roleLabel, registry);
  }
  return null;
}

export interface DialogueParseContext {
  pendingSpeaker?: ResolvedSpeakerAvatar | null;
  lastSpeaker?: ResolvedSpeakerAvatar | null;
  /** Previous non-empty narration line in the same story floor (for anime storyboard lookbehind) */
  prevNarrationLine?: string;
  /** Next non-empty narration line in the same story floor (for anime storyboard lookahead) */
  nextNarrationLine?: string;
}

const HUMAN_SPEECH_CUE_RE = /(?:我|你|他|她|我们|你们|大家|什么|怎么|为什么|可以|好的|谢谢|请|不是|没有|知道|小姐|先生|博士|馆主|训练家|地区|城市|名字|你好|再见|欢迎|抱歉|对不起|不过|因为|所以|但是|其实|刚才)/;

/** Detect short onomatopoeic Pokémon vocalizations like "可多！可多——！！" or "慕呜~？" */
function looksLikePokemonCry(speech: string): boolean {
  const clean = speech.replace(/[，。！？!?…—~～、\s·\-]/g, '');
  if (!clean || clean.length > 10) return false;
  if (HUMAN_SPEECH_CUE_RE.test(clean)) return false;
  // Require cry punctuation, repetition, or very short length <= 5
  const hasCryPunct = /[！？!?~～—…]/.test(speech);
  return hasCryPunct || clean.length <= 5;
}

/** Check if a speech quote self-identifies its speaker (e.g. "你好，乔伊小姐，我叫赤红……") */
function inferSpeakerFromSpeechContent(
  speech: string,
  registry: SpeakerRegistry,
): ResolvedSpeakerAvatar | null {
  const introMatch = speech.match(/(?:我叫|我是|在下叫?|本人叫?|鄙人叫?)([\u4e00-\u9fffA-Za-z0-9]{1,6})/);
  if (introMatch && introMatch[1]) {
    const rawCandidate = introMatch[1].replace(/(?:啦|呀|哦|啊|呢|的|吧|嘛)$/, '');
    if (rawCandidate) {
      const direct = registry.byName.get(rawCandidate);
      if (direct) return direct;
      for (const kn of registry.knownNames) {
        if (kn.length >= 2 && (rawCandidate === kn || rawCandidate.startsWith(kn))) {
          return registry.byName.get(kn)!;
        }
      }
      if (registry.protagonistName && (rawCandidate === registry.protagonistName || rawCandidate.startsWith(registry.protagonistName))) {
        return registry.protagonistAvatar || null;
      }
    }
  }
  // Protagonist introducing their own party Pokémon ("我怀里这孩子叫皮卡丘 / 初始搭档小火龙 / 我的...")
  if (
    registry.protagonistAvatar &&
    /(?:我怀里|我肩上|右肩上|左肩上|初始搭档|我的(?:搭档|伙伴|队伍)|我这(?:只|孩子))/.test(speech) &&
    registry.partyCallNames.some(nm => nm.length >= 2 && speech.includes(nm))
  ) {
    return registry.protagonistAvatar;
  }
  return null;
}

/**
 * Ignore/exclude all character names mentioned INSIDE quotation marks (`"..."` / `“...”` / `『...』`)
 * so that an addressee or third party named inside speech (e.g. `"等一下……明辉，..."` or `"大木博士刚才提到的..."`)
 * is NEVER misidentified as the speaker of that quote!
 */
function extractExcludedNamesFromSpeech(
  speech: string,
  registry: SpeakerRegistry,
  selfIntroAvatar: ResolvedSpeakerAvatar | null,
  isShortCry: boolean,
): Set<string> {
  const out = new Set<string>();
  if (!speech || isShortCry) return out;

  const head = speech.slice(0, 18);
  const greetMatch = head.match(/^(?:你好|您好|嗨|喂|早安|晚安|请问|谢谢|抱歉|对不起)[，,、\s]+([\u4e00-\u9fffA-Za-z]{2,6})/);
  if (greetMatch && greetMatch[1]) {
    const addr = greetMatch[1].replace(/(?:小姐|先生|同学|前辈|大人|馆主|博士|冠军|老师)$/, '');
    out.add(greetMatch[1]);
    if (addr.length >= 2) out.add(addr);
  }

  // Scan the ENTIRE spoken text inside quotes: any character name mentioned inside `"..."`
  // that is NOT an explicit self-introduction (`我叫XX` / `我是XX`) is an addressee/listener/third-party, NOT the speaker!
  for (const kn of registry.knownNames) {
    if (kn.length < 2) continue;
    if (!speech.includes(kn)) continue;
    const av = registry.byName.get(kn);
    if (selfIntroAvatar && (av?.name === selfIntroAvatar.name || kn === selfIntroAvatar.name)) {
      continue;
    }
    const selfClaimRe = new RegExp(`(?:我叫|我是|本人|本小姐|本大爷|吾乃)${escapeRegExp(kn)}`);
    if (selfClaimRe.test(speech)) continue;
    out.add(kn);
    if (av?.name) out.add(av.name);
  }

  return out;
}

const OBJECT_PREPOSITION_RE =
  /(?:被|把|将|让|令|使|冲着|朝着|对着|向着|向|对|给|跟|和|与|听见|听到|听懂了?|听了|看着|望着|盯着|瞄向|看向|问|叫|喊|拍了拍|摸了摸|抚摸|抱起|抱住|抱着|搂住|搂着|抓着|抓住|握住|握着|扣住|扶着|扶住|埋在|埋进|贴在|贴着|靠在|靠着|骑在|坐在|趴在|压在|撞在|顶在|抵在|插进|顶进|捅进|射进|灌进|涌入|打湿了?|顺着|沿着|面对)\s*$/;

interface CandidateMention {
  avatar: ResolvedSpeakerAvatar;
  pos: number;
  isObjectPosition: boolean;
}

/** Scan a clause for all known speakers AND all 1,025 Pokédex species names, tagging object positions. */
function collectEntityMentions(
  clause: string,
  registry: SpeakerRegistry,
  kindFilter: 'pokemon' | 'human' | 'any',
  excludedNames?: Set<string>,
): CandidateMention[] {
  const trimmed = stripAllQuotedSpans(clause).trim();
  if (!trimmed) return [];
  const mentions: CandidateMention[] = [];
  const seenSpan = new Set<string>();

  const tryRecord = (name: string, av: ResolvedSpeakerAvatar) => {
    if (kindFilter === 'pokemon' && av.kind !== 'pokemon') return;
    if (kindFilter === 'human' && av.kind === 'pokemon') return;
    if (excludedNames && excludedNames.size > 0) {
      for (const ex of excludedNames) {
        if (ex && (av.name === ex || name === ex || av.name.includes(ex) || ex.includes(av.name))) {
          return;
        }
      }
    }
    let idx = trimmed.indexOf(name);
    while (idx >= 0) {
      const spanKey = `${idx}:${idx + name.length}`;
      if (!seenSpan.has(spanKey)) {
        seenSpan.add(spanKey);
        const prefix = trimmed.slice(Math.max(0, idx - 6), idx);
        const isObj = OBJECT_PREPOSITION_RE.test(prefix);
        mentions.push({ avatar: av, pos: idx, isObjectPosition: isObj });
      }
      idx = trimmed.indexOf(name, idx + name.length);
    }
  };

  for (const kn of registry.knownNames) {
    if (kn.length < 2 && kn !== 'N') continue;
    const av = registry.byName.get(kn)!;
    tryRecord(kn, av);
  }

  // Also check full 1,025 Pokédex Chinese species names when looking for Pokémon speakers
  if (kindFilter !== 'human') {
    for (const spName of ALL_POKEDEX_CN_NAMES_SORTED) {
      if (!trimmed.includes(spName)) continue;
      if (registry.byName.has(spName)) continue;
      const basic = SPECIES_CN_TO_BASIC[spName];
      if (!basic) continue;
      tryRecord(spName, {
        kind: 'pokemon',
        name: spName,
        roleTag: '宝可梦',
        accentColor: '#0284c7',
        speciesId: basic[0],
        speciesNum: basic[1],
        monogram: pickMonogram(spName),
      });
    }
  }

  return mentions;
}

/** Pick the strongest grammatical subject in a preceding/following narration paragraph. */
function inferSubjectSpeakerFromNarration(
  narration: string | undefined,
  registry: SpeakerRegistry,
  opts: {
    preferKind: 'pokemon' | 'human' | 'any';
    direction: 'prev' | 'next';
    excludedNames?: Set<string>;
  },
): ResolvedSpeakerAvatar | null {
  const raw = stripAllQuotedSpans(String(narration || '')).trim();
  if (!raw) return null;
  // Skip pure quoted dialogue lines
  if (/^[“「『"]/.test(String(narration || '').trim()) && /[”」』"]$/.test(String(narration || '').trim())) return null;

  const sentences = raw.split(/[。！？!?]+/).map(s => s.trim()).filter(Boolean);
  if (sentences.length === 0) return null;

  // For prev narration: inspect the last sentence first (fallback to whole para if last sentence uses pronouns like "这只小家伙")
  // For next narration: inspect ONLY the first sentence, and skip explicit listener reactions ("一听见...的话") unless it's a Pokémon cry beat!
  const firstSentence = sentences[0];
  if (
    opts.direction === 'next' &&
    opts.preferKind !== 'pokemon' &&
    /^(?:一?听(?:见|到|完|了|懂)|闻言|话音(?:刚落|未落)|听到这)/.test(firstSentence)
  ) {
    return null;
  }

  const pickBest = (text: string, filter: 'pokemon' | 'human' | 'any'): ResolvedSpeakerAvatar | null => {
    const ms = collectEntityMentions(text, registry, filter, opts.excludedNames);
    if (ms.length === 0) return null;
    const subjects = ms.filter(m => !m.isObjectPosition);
    const pool = subjects.length > 0 ? subjects : ms;
    // For next paragraph: earliest subject in sentence 1 is the grammatical actor ("趴在...的粉红色无壳海兔也听懂了...")
    // For prev paragraph: prefer the earliest subject in the focused sentence (the grammatical actor of that beat), or last subject if multiple clauses
    pool.sort((a, b) => (opts.direction === 'next' ? a.pos - b.pos : a.pos - b.pos));
    return pool[0].avatar;
  };

  if (opts.direction === 'prev') {
    const lastSent = sentences[sentences.length - 1];
    // Try preferred kind on last sentence, then full prev paragraph (handles "大木博士放下碗。小火龙打喷嚏。" -> human speech picks 大木博士!)
    const hitLast = pickBest(lastSent, opts.preferKind);
    if (hitLast) return hitLast;
    if (sentences.length > 1) {
      const hitFull = pickBest(raw, opts.preferKind);
      if (hitFull) return hitFull;
    }
    return null;
  } else {
    return pickBest(firstSentence, opts.preferKind);
  }
}

/**
 * Splits a single prose line into ordered narration & extracted dialogue card segments,
 * optionally using cross-paragraph context (e.g. a colon-ending lead-in paragraph before a standalone quote).
 */
export function extractDialogueSegmentsFromLine(
  line: string,
  registry: SpeakerRegistry,
  ctx?: DialogueParseContext,
): DialogueSegment[] {
  const trimmed = line.trim();
  if (!trimmed) return [];

  const spans = findQuoteSpans(trimmed);
  if (spans.length === 0) {
    // Check if this narration line ends with a colon introducing the speaker of the next paragraph!
    if (ctx) {
      const nextPending = inferPendingSpeakerFromColonLine(trimmed, registry);
      if (nextPending) {
        ctx.pendingSpeaker = nextPending;
      } else if (/[。！？]$/.test(trimmed)) {
        // Check if narration mentions a known character as subject, gently clearing stale pendingSpeaker
        ctx.pendingSpeaker = null;
      }
    }
    return [{ kind: 'narration', text: trimmed }];
  }

  // Case 1: Fixed / Explicit speaker format:
  // `【沙奈朵】：“台词”` / `【沙奈朵｜轻轻歪头】：“台词”` / `【沙奈朵】：『心灵感应』` / `[竹兰]：「台词」` / `赤红："台词"`
  const explicitMatch = trimmed.match(
    /^(?:\*{1,2})?(?:【([^】]{1,32})】|\[([^\]]{1,32})\]|([^\s，。！？：:“”「」『』"\[\]【】]{1,14}))(?:\*{1,2})?\s*[:：]\s*([“「『"])([^”」』"]+)([”」』"])\s*(.*)$/,
  );
  if (explicitMatch) {
    const bracketRaw = (explicitMatch[1] || explicitMatch[2] || explicitMatch[3] || '').trim();
    const [namePart, notePart] = bracketRaw.split(/[｜|]/).map(s => s.trim());
    const rawName = namePart || '';
    const inlineActionNote = notePart || undefined;
    const quoteOpen = explicitMatch[4];
    const speech = explicitMatch[5].trim();
    const quoteClose = explicitMatch[6];
    const tail = explicitMatch[7].trim();
    if (rawName && !INVALID_SPEAKER_RE.test(rawName) && speech.length >= 1) {
      const spk = resolveSpeakerAvatar(rawName, registry);
      if (ctx) {
        ctx.pendingSpeaker = null;
        ctx.lastSpeaker = spk;
      }
      const segments: DialogueSegment[] = [
        {
          kind: 'dialogue',
          text: `${rawName}：${quoteOpen}${speech}${quoteClose}`,
          speaker: spk,
          actionNote: inlineActionNote,
          speech,
          quoteOpen,
          quoteClose,
        },
      ];
      if (tail) {
        segments.push({ kind: 'narration', text: tail });
      }
      return segments;
    }
  }

  // Case 2: Whole-line standalone spoken quote (e.g. `"哇啊——等、等一下喵呀！..."` or `“皮卡——丘！”`)
  const isSingleWholeLineQuote =
    spans.length === 1 && spans[0].start === 0 && spans[0].end === trimmed.length;
  if (isSingleWholeLineQuote) {
    const q = spans[0];
    if (!isSpokenQuoteStrict(q, '', '', true)) {
      return [{ kind: 'narration', text: trimmed }];
    }

    let speaker: ResolvedSpeakerAvatar | null = null;
    const isShortCry = looksLikePokemonCry(q.inner);
    const isTelepathyQuote = q.open === '『';

    // 2a. Explicit self-identification inside speech ("你好，乔伊小姐，我叫赤红……")
    const selfIntro = inferSpeakerFromSpeechContent(q.inner, registry);
    speaker = selfIntro;

    // Strict rule: ignore/exclude ALL non-self names mentioned inside quotation marks `""`!
    const excludedNames = extractExcludedNamesFromSpeech(q.inner, registry, selfIntro, isShortCry);
    const isExcludedSpeaker = (cand: ResolvedSpeakerAvatar | null | undefined): boolean => {
      if (!cand || excludedNames.size === 0) return false;
      for (const ex of excludedNames) {
        if (ex && (cand.name === ex || cand.name.includes(ex) || ex.includes(cand.name))) {
          return true;
        }
      }
      return false;
    };

    // 2b. Check Pokémon cry (party/box Pokémon take priority over generic species!)
    if (!speaker) {
      for (const cm of registry.cryMatches) {
        if (cm.shortCryOnly && !isShortCry) continue;
        if (cm.pattern.test(q.inner) && !isExcludedSpeaker(cm.avatar)) {
          speaker = cm.avatar;
          break;
        }
      }
    }

    // 2c. Use pending speaker introduced by the previous colon-ending paragraph (ONLY if not contradicted by `""` exclusions!)
    if (!speaker && ctx?.pendingSpeaker) {
      const pending = ctx.pendingSpeaker;
      ctx.pendingSpeaker = null;
      if (!isExcludedSpeaker(pending)) {
        speaker = pending;
      }
    }

    // 2d. Anime-storyboard bidirectional context resolution (humans AND Pokémon treated equally; strictly excluding names inside `""`!):
    if (!speaker && ctx) {
      if (isShortCry || isTelepathyQuote) {
        speaker =
          inferSubjectSpeakerFromNarration(ctx.prevNarrationLine, registry, {
            preferKind: 'pokemon',
            direction: 'prev',
            excludedNames,
          }) ||
          inferSubjectSpeakerFromNarration(ctx.nextNarrationLine, registry, {
            preferKind: 'pokemon',
            direction: 'next',
            excludedNames,
          });
      }
      if (!speaker) {
        speaker =
          inferSubjectSpeakerFromNarration(ctx.prevNarrationLine, registry, {
            preferKind: 'any',
            direction: 'prev',
            excludedNames,
          }) ||
          inferSubjectSpeakerFromNarration(ctx.nextNarrationLine, registry, {
            preferKind: 'any',
            direction: 'next',
            excludedNames,
          });
      }
    }

    // 2e. Continuity fallback: if surrounding beat omits subject pronoun ("她/它") and lastSpeaker is NOT excluded by `""`, keep lastSpeaker
    if (!speaker && ctx?.lastSpeaker && ctx.lastSpeaker.name !== '角色台词' && !isExcludedSpeaker(ctx.lastSpeaker)) {
      speaker = ctx.lastSpeaker;
    }

    // 2f. Standalone full-line spoken sentence with clear speech punctuation -> fallback dialogue card
    if (!speaker && /[，。！？!?…—~～]/.test(q.inner) && q.inner.length >= 4) {
      speaker = {
        kind: 'monogram',
        name: '角色台词',
        roleTag: '点头像可自定义',
        accentColor: '#6366f1',
        monogram: '话',
      };
    }

    if (speaker) {
      if (ctx) ctx.lastSpeaker = speaker;
      return [
        {
          kind: 'dialogue',
          text: trimmed,
          speaker,
          speech: q.inner,
          quoteOpen: q.open,
          quoteClose: q.close,
        },
      ];
    }
    return [{ kind: 'narration', text: trimmed }];
  }

  // Case 3: Mixed narration + dialogue on the same line (strictly requires explicit speech attribution!)
  const out: DialogueSegment[] = [];
  let cursor = 0;

  for (let i = 0; i < spans.length; i++) {
    const q = spans[i];
    const before = trimmed.slice(cursor, q.start);
    const nextStart = i + 1 < spans.length ? spans[i + 1].start : trimmed.length;
    const after = trimmed.slice(q.end, nextStart);

    if (!isSpokenQuoteStrict(q, before, after, false)) {
      continue;
    }

    let speaker: ResolvedSpeakerAvatar | null = null;
    let consumedBefore = false;
    let actionNote: string | undefined;

    // 3a. Leading explicit speech introducer (MUST end with speech verb or colon — no blind <=30 char guessing!)
    const beforeClause = before.split(/[。！？]/).pop() || before;
    const beforeClauseTrim = beforeClause.trim();
    const hasSpeechIntro =
      new RegExp(`${SPEECH_VERBS}[^。！？]{0,10}[：:，,]?$`).test(beforeClauseTrim) ||
      /[：:]\s*$/.test(beforeClauseTrim);

    const selfIntroInline = inferSpeakerFromSpeechContent(q.inner, registry);
    const inlineExcluded = extractExcludedNamesFromSpeech(q.inner, registry, selfIntroInline, looksLikePokemonCry(q.inner));

    if (beforeClauseTrim && hasSpeechIntro) {
      const knownLead = findKnownSpeakerInClause(beforeClauseTrim, registry, inlineExcluded);
      if (knownLead) {
        speaker = knownLead;
        if (before.trim().length <= 44 && !before.trim().includes('。')) {
          consumedBefore = true;
          actionNote = before.trim().replace(/[：:,，]\s*$/, '');
        }
      } else {
        const nameRe = new RegExp(
          `(?:^|[，,、；;\\s])([\\u4e00-\\u9fff]{2,6})(?:[^，。！？]{0,14}?)${SPEECH_VERBS}[^。！？]{0,8}[：:，,]?$`,
        );
        const nm = beforeClauseTrim.match(nameRe);
        if (nm && nm[1] && !INVALID_SPEAKER_RE.test(nm[1])) {
          speaker = resolveSpeakerAvatar(nm[1], registry);
          if (before.trim().length <= 44 && !before.trim().includes('。')) {
            consumedBefore = true;
            actionNote = before.trim().replace(/[：:,，]\s*$/, '');
          }
        }
      }
    }

    // 3b. Trailing speech attribution right AFTER the quote (e.g. “准备好了吗？”竹兰回过头问道。)
    if (!speaker && after.trim()) {
      const afterFirstClause = after.trim().split(/[。！？]/)[0] || '';
      const afterHasVerb = new RegExp(SPEECH_VERBS).test(afterFirstClause);
      if (afterHasVerb) {
        const knownAfter = findKnownSpeakerInClause(afterFirstClause, registry, inlineExcluded);
        if (knownAfter) {
          speaker = knownAfter;
        } else {
          const afterNameRe = new RegExp(`^(?:——|--)?\\s*([\\u4e00-\\u9fff]{2,6})[^，。！？]{0,12}${SPEECH_VERBS}`);
          const anm = afterFirstClause.match(afterNameRe);
          if (anm && anm[1] && !INVALID_SPEAKER_RE.test(anm[1])) {
            speaker = resolveSpeakerAvatar(anm[1], registry);
          }
        }
      }
    }

    // 3c. Standalone Pokémon cry inside mixed line
    if (!speaker) {
      const isShort = looksLikePokemonCry(q.inner);
      for (const cm of registry.cryMatches) {
        if (cm.shortCryOnly && !isShort) continue;
        if (cm.pattern.test(q.inner)) {
          speaker = cm.avatar;
          break;
        }
      }
    }

    if (speaker) {
      if (!consumedBefore && before.trim()) {
        out.push({ kind: 'narration', text: before.trim() });
      }
      out.push({
        kind: 'dialogue',
        text: `${q.open}${q.inner}${q.close}`,
        speaker,
        actionNote,
        speech: q.inner,
        quoteOpen: q.open,
        quoteClose: q.close,
      });
      if (ctx) {
        ctx.pendingSpeaker = null;
        ctx.lastSpeaker = speaker;
      }
      cursor = q.end;
    }
  }

  if (cursor < trimmed.length) {
    const rest = trimmed.slice(cursor).trim();
    if (rest) {
      if (out.length === 0) {
        if (ctx) {
          const nextPending = inferPendingSpeakerFromColonLine(trimmed, registry);
          if (nextPending) ctx.pendingSpeaker = nextPending;
        }
        return [{ kind: 'narration', text: trimmed }];
      }
      out.push({ kind: 'narration', text: rest });
    }
  }

  return out.length > 0 ? out : [{ kind: 'narration', text: trimmed }];
}
