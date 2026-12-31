import type { DiyCharacterEntry, GameSave, PokemonInstance, UserPersonaProfile } from '@shared/types';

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
  /** Cry prefix -> avatar (e.g. "皮卡" -> Pikachu, "洛托" -> Rotom) */
  cryMatches: Array<{ pattern: RegExp; avatar: ResolvedSpeakerAvatar }>;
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
  { slug: 'wally', title: '丰缘劲敌', color: '#22c55e', aliases: ['满充', '小光(丰缘)'] },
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
  { slug: 'lucas', title: '神奥训练家', color: '#2563eb', aliases: ['明辉', '小辉'] },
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
  { slug: 'clerk', title: '商店店员', color: '#0ea5e9', aliases: ['店员', '友好商店店员'] },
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
  { nameCn: '大岩蛇', speciesId: 'onix', num: 95 },
  { nameCn: '大钢蛇', speciesId: 'steelix', num: 208 },
  { nameCn: '波加曼', speciesId: 'piplup', num: 393, cry: /^波加/ },
  { nameCn: '草苗龟', speciesId: 'turtwig', num: 387, cry: /^草苗|嫩苗/ },
  { nameCn: '小火焰猴', speciesId: 'chimchar', num: 390, cry: /^恰[~！!]|小猴/ },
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
 * Build a speaker avatar registry for the current save, DIY roster, and official Pokémon cast.
 */
export function buildSpeakerRegistry(
  save: GameSave | null,
  boundPersona?: UserPersonaProfile | null,
  diyCharacters?: DiyCharacterEntry[],
): SpeakerRegistry {
  const byName = new Map<string, ResolvedSpeakerAvatar>();
  const cryMatches: Array<{ pattern: RegExp; avatar: ResolvedSpeakerAvatar }> = [];

  const register = (key: string, avatar: ResolvedSpeakerAvatar, overwrite = false) => {
    const clean = String(key || '').trim();
    if (!clean) return;
    if (!overwrite && byName.has(clean)) return;
    byName.set(clean, avatar);
  };

  // 1. Official Pokémon NPCs (baseline)
  for (const npc of OFFICIAL_NPC_LIST) {
    const primaryName = npc.aliases[0];
    const avatar: ResolvedSpeakerAvatar = {
      kind: 'trainer_sprite',
      name: primaryName,
      roleTag: npc.title,
      accentColor: npc.color || hashColor(primaryName),
      imageUrl: `${SHOWDOWN_TRAINER_BASE}/${npc.slug}.png`,
      monogram: pickMonogram(primaryName),
    };
    for (const alias of npc.aliases) {
      register(alias, { ...avatar, name: alias });
    }
  }

  // 2. Common Pokémon species baseline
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
      cryMatches.push({ pattern: pk.cry, avatar });
    }
  }

  // 3. DIY / DLC custom characters (override official if same name)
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

  // 4. Current save: relationships NPCs, party & box Pokémon, and player protagonist (highest priority)
  if (save?.state) {
    // Nearby wild Pokémon in current scene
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

    // Box Pokémon
    for (const mon of save.state.box || []) {
      const av = makePokemonAvatar(mon, `盒子 Lv.${mon.level}`);
      if (mon.nickname?.trim()) register(mon.nickname.trim(), av, true);
      if (mon.nameCn) register(mon.nameCn, { ...av, name: mon.nickname?.trim() || mon.nameCn }, false);
    }

    // Party Pokémon (highest Pokémon priority — custom nicknames + species)
    for (const mon of save.state.party || []) {
      const av = makePokemonAvatar(mon, `同行 Lv.${mon.level}`);
      if (mon.nickname?.trim()) register(mon.nickname.trim(), av, true);
      if (mon.nameCn) register(mon.nameCn, av, true);
    }

    // Known relationship NPCs (keep Showdown/DIY sprite if already registered, upgrade role tag with affinity)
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
        register(clean, {
          kind: 'monogram',
          name: clean,
          roleTag: rel?.note?.trim() ? rel.note.trim().slice(0, 12) : affTag,
          accentColor: hashColor(clean),
          monogram: pickMonogram(clean),
        });
      }
    }

    // Player protagonist
    const trainerName = (save.state.trainer?.name || boundPersona?.name || '').trim();
    if (trainerName) {
      const playerAvatar: ResolvedSpeakerAvatar = boundPersona?.avatarDataUrl
        ? {
            kind: 'custom_image',
            name: trainerName,
            roleTag: '主角',
            accentColor: '#dc2626',
            imageUrl: boundPersona.avatarDataUrl,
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
      if (boundPersona?.name && boundPersona.name.trim() !== trainerName) {
        register(boundPersona.name.trim(), playerAvatar, true);
      }
    }
  }

  const knownNames = Array.from(byName.keys()).sort((a, b) => b.length - a.length);
  return { knownNames, byName, cryMatches };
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

  // Try matching known name as suffix or substring (e.g. "神奥冠军竹兰" -> "竹兰", "一旁的小磁怪" -> "小磁怪")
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
  '(?:开口|说道|说着|笑道|笑着|轻笑|冷笑|苦笑|哼笑|低语|轻声|冷声|沉声|柔声|朗声|高声|大喊|喊道|叫道|唤道|问道|反问|追问|回答|回应|回道|笑道|提醒|叮嘱|警告|感叹|叹道|叹气|嘀咕|抱怨|欢呼|插嘴|打断|叫唤|鸣叫|低鸣|嘶鸣|欢叫|发声|传音|道|说|喊|叫|问|答|笑)';

const INVALID_SPEAKER_RE =
  /^(?:这|那|它|他|她|我|你|众人|大家|空气|风|雨|光|声音|四周|远处|前方|耳边|此时|突然|忽然|接着|随后|只见|不过|然而|但是|因为|所以|如果|虽然|其实|刚才|此刻|顿时|于是|随后|仿佛|像是|似乎|好像|什么|怎么|为什么|系统|提示|注意|说明|规则|结算|判定|检定)$/;

function isLikelySpokenQuote(inner: string): boolean {
  const s = inner.trim();
  if (s.length < 3) return false;
  // Single short noun/title without punctuation like “黑金炭坑” or “技能” is narration emphasis, not speech
  if (s.length <= 6 && !/[，。！？!?…—~～]/.test(s)) return false;
  return true;
}

function findKnownSpeakerInLead(leadText: string, registry: SpeakerRegistry): {
  avatar: ResolvedSpeakerAvatar;
  actionNote: string;
} | null {
  const trimmed = leadText.trim();
  if (!trimmed) return null;

  // Prefer the last-mentioned known character/Pokémon in the lead clause (closest to the quote)
  let bestPos = -1;
  let bestName = '';
  for (const kn of registry.knownNames) {
    // Require >= 2 chars unless exact "N"
    if (kn.length < 2 && kn !== 'N') continue;
    const pos = trimmed.lastIndexOf(kn);
    if (pos >= 0 && (pos > bestPos || (pos === bestPos && kn.length > bestName.length))) {
      bestPos = pos;
      bestName = kn;
    }
  }
  if (bestPos >= 0 && bestName) {
    // Make sure the matched character is within ~42 chars of the end of the lead clause
    if (trimmed.length - bestPos <= 48) {
      const avatar = registry.byName.get(bestName)!;
      return { avatar, actionNote: trimmed };
    }
  }
  return null;
}

/**
 * Splits a single prose line into ordered narration & extracted dialogue card segments.
 * Preserves all original wording without loss; only promotes genuine spoken lines to dialogue cards.
 */
export function extractDialogueSegmentsFromLine(
  line: string,
  registry: SpeakerRegistry,
): DialogueSegment[] {
  const trimmed = line.trim();
  if (!trimmed) return [];

  // Fast exit if no Chinese/curly quotes present
  if (!/[“「『]/.test(trimmed)) {
    return [{ kind: 'narration', text: trimmed }];
  }

  // Case 1: Explicit colon-prefixed speaker line:  `竹兰：“台词”` / `【瓢太】：「台词」` / `**乔伊小姐**：“台词”`
  const explicitMatch = trimmed.match(
    /^(?:\*{1,2})?(?:【([^】]{1,16})】|([^\s，。！？：:“”「」『』]{1,14}))(?:\*{1,2})?\s*[:：]\s*([“「『])([^”」』]+)([”」』])\s*(.*)$/,
  );
  if (explicitMatch) {
    const rawName = (explicitMatch[1] || explicitMatch[2] || '').trim();
    const quoteOpen = explicitMatch[3];
    const speech = explicitMatch[4].trim();
    const quoteClose = explicitMatch[5];
    const tail = explicitMatch[6].trim();
    if (rawName && !INVALID_SPEAKER_RE.test(rawName) && speech.length >= 2) {
      const segments: DialogueSegment[] = [
        {
          kind: 'dialogue',
          text: `${rawName}：${quoteOpen}${speech}${quoteClose}`,
          speaker: resolveSpeakerAvatar(rawName, registry),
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

  // Case 2: Single-line standalone quote (possibly with attribution before or after)
  // Find all quote pairs on this line: “...” or 「...」 or 『...』
  const quoteRegex = /([“「『])([^”」』]+)([”」』])/g;
  const matches: Array<{
    start: number;
    end: number;
    open: string;
    inner: string;
    close: string;
  }> = [];
  let m: RegExpExecArray | null;
  while ((m = quoteRegex.exec(trimmed)) !== null) {
    if (isLikelySpokenQuote(m[2])) {
      matches.push({
        start: m.index,
        end: m.index + m[0].length,
        open: m[1],
        inner: m[2].trim(),
        close: m[3],
      });
    }
  }

  if (matches.length === 0) {
    return [{ kind: 'narration', text: trimmed }];
  }

  // Extract each spoken quote when we can confidently attribute a speaker (or Pokémon cry)
  const out: DialogueSegment[] = [];
  let cursor = 0;

  for (let i = 0; i < matches.length; i++) {
    const q = matches[i];
    const before = trimmed.slice(cursor, q.start);
    const nextStart = i + 1 < matches.length ? matches[i + 1].start : trimmed.length;
    const after = trimmed.slice(q.end, nextStart);

    let speaker: ResolvedSpeakerAvatar | null = null;
    let consumedBefore = false;
    let actionNote: string | undefined;

    // 2a. Check known speaker in the text immediately before the quote
    const beforeClause = before.split(/[。！？]/).pop() || before;
    const hasSpeechIntro =
      new RegExp(`${SPEECH_VERBS}[^。！？]{0,10}[：:，,]?$`).test(beforeClause.trim()) ||
      /[：:]\s*$/.test(beforeClause.trim());

    if (beforeClause.trim()) {
      const knownLead = findKnownSpeakerInLead(beforeClause, registry);
      if (knownLead && (hasSpeechIntro || beforeClause.trim().length <= 30)) {
        speaker = knownLead.avatar;
        // If entire `before` is a short action beat (<= 44 chars), fold it nicely into the card's actionNote
        if (before.trim().length <= 44 && !before.trim().includes('。')) {
          consumedBefore = true;
          actionNote = before.trim().replace(/[：:,，]\s*$/, '');
        }
      } else if (hasSpeechIntro) {
        // Try extracting a generic NPC name right before the speech verb (e.g. "矿工队长笑着说道：")
        const nameRe = new RegExp(
          `(?:^|[，,、；;\\s])([\\u4e00-\\u9fff]{2,6})(?:[^，。！？]{0,14}?)${SPEECH_VERBS}[^。！？]{0,8}[：:，,]?$`,
        );
        const nm = beforeClause.trim().match(nameRe);
        if (nm && nm[1] && !INVALID_SPEAKER_RE.test(nm[1])) {
          speaker = resolveSpeakerAvatar(nm[1], registry);
          if (before.trim().length <= 44 && !before.trim().includes('。')) {
            consumedBefore = true;
            actionNote = before.trim().replace(/[：:,，]\s*$/, '');
          }
        }
      }
    }

    // 2b. Check speaker attributed right AFTER the quote (e.g. “准备好了吗？”竹兰回过头问道。)
    if (!speaker && after.trim()) {
      const afterFirstClause = after.trim().split(/[。！？]/)[0] || '';
      const afterHasVerb = new RegExp(SPEECH_VERBS).test(afterFirstClause);
      const knownAfter = findKnownSpeakerInLead(afterFirstClause, registry);
      if (knownAfter && (afterHasVerb || afterFirstClause.length <= 24)) {
        speaker = knownAfter.avatar;
      } else if (afterHasVerb) {
        const afterNameRe = new RegExp(`^(?:——|--)?\\s*([\\u4e00-\\u9fff]{2,6})[^，。！？]{0,12}${SPEECH_VERBS}`);
        const anm = afterFirstClause.match(afterNameRe);
        if (anm && anm[1] && !INVALID_SPEAKER_RE.test(anm[1])) {
          speaker = resolveSpeakerAvatar(anm[1], registry);
        }
      }
    }

    // 2c. Standalone Pokémon cry detection (e.g. “皮卡——丘！” or “洛托！...”)
    if (!speaker) {
      for (const cm of registry.cryMatches) {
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
      cursor = q.end;
    }
  }

  // Remaining tail narration
  if (cursor < trimmed.length) {
    const rest = trimmed.slice(cursor).trim();
    if (rest) {
      // If we extracted nothing at all, return whole line as narration
      if (out.length === 0) {
        return [{ kind: 'narration', text: trimmed }];
      }
      out.push({ kind: 'narration', text: rest });
    }
  }

  return out.length > 0 ? out : [{ kind: 'narration', text: trimmed }];
}
