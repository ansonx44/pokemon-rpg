import type {
  AiProfilesMap,
  AiProviderConfig,
  AuraHook,
  AuraHookType,
  AuraRank,
  AuraSpec,
  BattleAiDifficulty,
  BattleAiMode,
  BattleKind,
  BattleStatKey,
  Chatu8ContextPreset,
  Chatu8TailMessagesConfig,
  Chatu8ToolCallConfig,
  DynamicFieldId,
  DynamicFieldSpec,
  JudgeAiConfig,
  NaiModelId,
  NaiNoiseScheduleId,
  NaiSamplerId,
  NaiStylePreset,
  PartnerTier,
  StatKey,
  StoryIllustrationConfig,
  SummaryAiConfig,
  UtahaPresetConfig,
} from './types';
import { SHOWDOWN_FORM_SPRITE_MAP } from './sprite-form-map';

export const DEFAULT_JUDGE_AI_CONFIG: JudgeAiConfig = {
  mode: 'disabled',
  useSeparateModel: false,
  provider: 'vertex',
  model: 'gemini-3-flash-preview',
  enableEnemyPhysics: false,
};

export const DEFAULT_SUMMARY_AI_CONFIG: SummaryAiConfig = {
  mode: 'follow_main',
  provider: 'vertex',
  model: 'gemini-3-flash-preview',
  customBaseUrl: '',
  customApiKey: '',
  batchTurns: 15,
};

/** Check whether an AiProviderConfig has valid credentials configured */
export function isAiProviderConfigured(ai?: Partial<AiProviderConfig> | null): boolean {
  if (!ai) return false;
  if (ai.provider === 'vertex') {
    if (ai.vertexAuthMode === 'serviceAccountJson') {
      return Boolean(ai.vertexServiceAccountJson && ai.vertexServiceAccountJson.trim().length > 20);
    }
    return Boolean(ai.apiKey && ai.apiKey.trim().length > 4);
  }
  return Boolean(ai.apiKey && ai.apiKey.trim().length > 4);
}

export const ALL_REGIONS_CITIES: Record<string, { cities: string[]; defaultField: DynamicFieldId }> = {
  关都地区: {
    defaultField: 'urban_street',
    cities: ['真新镇', '常青市', '深灰市', '华蓝市', '枯叶市', '紫苑镇', '玉虹市', '浅红市', '金黄市', '红莲镇', '石英高原', '七之岛'],
  },
  城都地区: {
    defaultField: 'dense_forest',
    cities: ['若叶镇', '吉花市', '桔梗市', '桧皮镇', '满金市', '缘朱市', '浅葱市', '湛蓝市', '卡吉镇', '烟墨市', '白银山'],
  },
  丰缘地区: {
    defaultField: 'flooded_cave',
    cities: ['未白镇', '古玫镇', '橙华市', '卡那兹市', '武斗镇', '凯那市', '紫堇市', '绿茵镇', '秋叶镇', '釜炎镇', '茵郁市', '水静市', '绿岭市', '琉璃市', '暮水镇', '彩悠市'],
  },
  神奥地区: {
    defaultField: 'ancient_ruins',
    cities: ['双叶镇', '真砂镇', '祝庆市', '黑金市', '花苑镇', '百代市', '家缘市', '随意镇', '帷幕市', '野原市', '神和镇', '水脉市', '雪峰市', '滨海市', '宝可梦联盟', '天冠山', '神都遗迹', '新月岛', '花之乐园'],
  },
  洗翠地区: {
    defaultField: 'ancient_ruins',
    cities: ['祝庆村', '黑曜原野', '红莲湿地', '群青海岸', '天冠山麓', '纯白冻土', '古昔隐居地', '神奥神殿'],
  },
  合众地区: {
    defaultField: 'urban_street',
    cities: ['鹿子镇', '唐草镇', '三曜市', '七宝市', '飞云市', '雷文市', '帆巴市', '吹寄市', '雪花市', '金轮镇', '双龙市', '笼目镇', '涟漪镇', '黑色市', '白森林', '桧扇市', '算木镇', '立涌市', '山路镇', '青海波市', '宝可梦联盟'],
  },
  卡洛斯地区: {
    defaultField: 'urban_street',
    cities: ['朝香镇', '名水镇', '白檀市', '古木镇', '遥香市', '石香镇', '古香镇', '娑罗市', '比翼市', '密阿雷市', '香薰市', '风絮镇', '百刻市', '连理镇', '映雪市', '奇楠市', '宝可梦联盟'],
  },
  阿罗拉地区: {
    defaultField: 'volcanic_crater',
    cities: ['利利小镇', '好奥乐市', '慷待市', '欧哈纳镇', '可霓可市', '魄镇', '卡璞村', '马利埃静市', '海洋居民之村', '以太乐园', '拉纳基拉山'],
  },
  伽勒尔地区: {
    defaultField: 'wind_valley',
    cities: ['化朗镇', '木杆镇', '机擎市', '草路镇', '水舟镇', '拳关市', '溯传镇', '舞姿镇', '战竞镇', '尖钉镇', '宫门市', '铠之孤岛', '王冠雪原'],
  },
  帕底亚地区: {
    defaultField: 'ancient_ruins',
    cities: ['小匙镇', '平碟镇', '桌台市', '圆模镇', '深钵镇', '酿光市', '渍沁镇', '玻瓶市', '锦汇镇', '穴扎镇', '焙固镇', '冰柜镇', '霜抹山', '宝可梦联盟', '北上乡', '蓝莓学园'],
  },
  橘子群岛: {
    defaultField: 'flooded_cave',
    cities: ['岱柑岛', '夏干岛', '奈普鲁岛', '柚子岛', '榴柑岛', '橘子联盟·胜利岛'],
  },
  欧雷地区: {
    defaultField: 'volcanic_crater',
    cities: ['黄铁镇', '玛瑙村', '绿洲镇', '港口城', '暗影实验室', '对战山'],
  },
  '菲欧雷/阿尔米亚/奥卜利比亚': {
    defaultField: 'dense_forest',
    cities: ['风来镇', '秋季城', '冬城', '夏城', '微风镇', '游侠联盟本部', '奥卜利比亚群岛'],
  },
  特殊剧场版地标: {
    defaultField: 'ancient_ruins',
    cities: ['水都奥多马雷', '欧鲁德朗城', '风来城', '对战开拓区'],
  },
};

export const CREATOR_ORGS = [
  '火箭队', '彩虹火箭队', '海洋队', '熔岩队', '银河队', '等离子队', '闪焰队',
  '骷髅队', '以太基金会', '天星队', '探索者队', '抢夺队', '呐喊团', '宝可梦巡护员',
];

export interface IdentityOption {
  key: string;
  brief: string;
  self?: boolean;
  extra?: { label: string; placeholder: string; options?: string[]; suffix?: string };
}

export const CREATOR_IDENTITY_GROUPS: { group: string; items: IdentityOption[] }[] = [
  {
    group: '竞技｜徽章',
    items: [
      { key: '训练家', brief: '巡回各地挑战道馆，集齐8枚徽章报名联盟大会。无论胜负，馆主都会指点本地机制道具的取得处。' },
      { key: '馆主', brief: '开局即持本地区8枚徽章，守擂时兼办联盟下派的本地事务。', extra: { label: '道馆属性', placeholder: '例如：岩石 / 水 / 超能力', suffix: '系馆主' } },
      { key: '天王', brief: '联盟本部四席之一，接受挑战并受联盟指派处置地区级难题。', extra: { label: '专长属性', placeholder: '例如：冰 / 幽灵 / 龙', suffix: '系天王' } },
      { key: '冠军', brief: '地区最强者，对外代表联盟处置神兽危机与跨地区交涉。', extra: { label: '所属地区', placeholder: '例如：关都 / 丰缘 / 神奥', suffix: '冠军' } },
    ],
  },
  {
    group: '演艺｜缎带',
    items: [
      { key: '协调家', brief: '带搭档巡回各城镇参加华丽大赛，集齐5枚缎带报名大型庆典。' },
      { key: '表演者', brief: '带宝可梦各地出外景拍摄特摄、舞台剧与广告，凭作品反响赢取缎带。' },
    ],
  },
  {
    group: '学术｜学徽',
    items: [
      { key: '研究员', brief: '受研究所委托赴野外记录宝可梦习性、地区形态与传说目击，发表成果获学徽。' },
      { key: '观察家', brief: '潜行追踪、记录族群演替与罕见行为，以观察层级换取学徽。' },
    ],
  },
  {
    group: '护育｜育成章',
    items: [
      { key: '培育家', brief: '各地旅行培育宝可梦、制作宝芬料理提升个体值与亲密度，凭实绩获育成章。' },
      { key: '乔伊', brief: '宝可梦中心轮值救治伤病，育成章5枚起兼任宝可梦监察官。' },
    ],
  },
  {
    group: '技艺｜奖章',
    items: [
      { key: '赛事选手', brief: '巡回参加陆地/冲浪/空中竞速与拉力赛，凭名次赢取奖章。' },
      { key: '寻宝家', brief: '跨地区寻回化石、机制遗物与珍贵委托品。' },
    ],
  },
  {
    group: '秩序｜勋章',
    items: [
      { key: '君莎', brief: '辖区警官，查办盗窃、非法交易、猎人陷阱与组织据点案件。' },
      { key: '搜查官', brief: '国际警察外勤，跨地区秘密卧底调查大型反派阴谋。' },
    ],
  },
  {
    group: '组织｜徽记',
    items: [
      { key: '组织成员', brief: '效力于某大型组织，完成上级行动晋升取徽记。', extra: { label: '所属组织', placeholder: '选择或自填组织名', options: CREATOR_ORGS } },
    ],
  },
  {
    group: '宝可梦｜护符',
    items: [
      { key: '野生宝可梦', self: true, brief: '玩家自身即是宝可梦（占队伍1号槽），走访族群通过试炼收集护符成为霸主！' },
      { key: '某人的宝可梦', self: true, brief: '玩家作为某位训练家的宝可梦（占队伍1号槽），随主人一同旅行与战斗。', extra: { label: '主人名字', placeholder: '例如：小茂 / 竹兰 / 莎莉娜', suffix: '的宝可梦' } },
    ],
  },
];

export const DEFAULT_AI_PROFILES: AiProfilesMap = {
  openai: {
    provider: 'openai',
    apiKey: '',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4.1',
    temperature: 1.0,
    topP: 1.0,
    maxTokens: 8192,
    stream: true,
    reasoningEffort: 'low',
    thinkingBudget: 2048,
    disableSafetyFilters: true,
    vertexProjectId: '',
    vertexLocation: 'global',
    vertexAuthMode: 'apiKey',
    vertexServiceAccountJson: '',
    vertexModelFamily: 'gemini',
    anthropicVersion: '2023-06-01',
    enablePromptCache: true,
    enablePrefill: false,
    customHeadersJson: '{}',
    enableToolCall: false,
  },
  google: {
    provider: 'google',
    apiKey: '',
    baseUrl: 'https://generativelanguage.googleapis.com',
    model: 'gemini-2.5-pro',
    temperature: 1.0,
    topP: 1.0,
    maxTokens: 8192,
    stream: true,
    reasoningEffort: 'low',
    thinkingBudget: 2048,
    disableSafetyFilters: true,
    vertexProjectId: '',
    vertexLocation: 'global',
    vertexAuthMode: 'apiKey',
    vertexServiceAccountJson: '',
    vertexModelFamily: 'gemini',
    anthropicVersion: '2023-06-01',
    enablePromptCache: true,
    enablePrefill: false,
    customHeadersJson: '{}',
  },
  vertex: {
    provider: 'vertex',
    apiKey: '',
    baseUrl: '',
    model: 'gemini-3-flash-preview',
    temperature: 1.0,
    topP: 1.0,
    maxTokens: 8192,
    stream: true,
    reasoningEffort: 'low',
    thinkingBudget: 2048,
    disableSafetyFilters: true,
    vertexProjectId: '',
    vertexLocation: 'global',
    vertexAuthMode: 'serviceAccountJson',
    vertexServiceAccountJson: '',
    vertexModelFamily: 'gemini',
    anthropicVersion: '2023-06-01',
    enablePromptCache: true,
    enablePrefill: false,
    customHeadersJson: '{}',
  },
  claude: {
    provider: 'claude',
    apiKey: '',
    baseUrl: 'https://api.anthropic.com',
    model: 'claude-sonnet-4-20250514',
    temperature: 1.0,
    topP: 1.0,
    maxTokens: 8192,
    stream: true,
    reasoningEffort: 'low',
    thinkingBudget: 2048,
    disableSafetyFilters: true,
    vertexProjectId: '',
    vertexLocation: 'global',
    vertexAuthMode: 'apiKey',
    vertexServiceAccountJson: '',
    vertexModelFamily: 'gemini',
    anthropicVersion: '2023-06-01',
    enablePromptCache: true,
    enablePrefill: false,
    customHeadersJson: '{}',
  },
};

export const TYPE_CN: Record<string, string> = {
  Normal: '一般', Fire: '火', Water: '水', Electric: '电', Grass: '草', Ice: '冰',
  Fighting: '格斗', Poison: '毒', Ground: '地面', Flying: '飞行', Psychic: '超能力',
  Bug: '虫', Rock: '岩石', Ghost: '幽灵', Dragon: '龙', Dark: '恶', Steel: '钢',
  Fairy: '妖精', Stellar: '星晶',
};

export const TYPE_COLORS: Record<string, string> = {
  Normal: '#9FA19F', Fire: '#E62829', Water: '#2980EF', Electric: '#FAC000',
  Grass: '#3FA129', Ice: '#3DCEF3', Fighting: '#FF8000', Poison: '#9141CB',
  Ground: '#915121', Flying: '#81B9EF', Psychic: '#EF4179', Bug: '#91A119',
  Rock: '#AFA981', Ghost: '#704170', Dragon: '#5060E1', Dark: '#624D4E',
  Steel: '#60A1B8', Fairy: '#EF70EF', Stellar: '#40B5A5',
};

export const NATURES_CN: Record<string, { cn: string; plus?: string; minus?: string }> = {
  Hardy: { cn: '勤奋' }, Lonely: { cn: '怕寂寞', plus: 'atk', minus: 'def' },
  Brave: { cn: '勇敢', plus: 'atk', minus: 'spe' }, Adamant: { cn: '固执', plus: 'atk', minus: 'spa' },
  Naughty: { cn: '顽皮', plus: 'atk', minus: 'spd' }, Bold: { cn: '大胆', plus: 'def', minus: 'atk' },
  Docile: { cn: '坦率' }, Relaxed: { cn: '悠闲', plus: 'def', minus: 'spe' },
  Impish: { cn: '淘气', plus: 'def', minus: 'spa' }, Lax: { cn: '乐天', plus: 'def', minus: 'spd' },
  Timid: { cn: '胆小', plus: 'spe', minus: 'atk' }, Hasty: { cn: '急躁', plus: 'spe', minus: 'def' },
  Serious: { cn: '认真' }, Jolly: { cn: '爽朗', plus: 'spe', minus: 'spa' },
  Naive: { cn: '天真', plus: 'spe', minus: 'spd' }, Modest: { cn: '内敛', plus: 'spa', minus: 'atk' },
  Mild: { cn: '慢吞吞', plus: 'spa', minus: 'def' }, Quiet: { cn: '冷静', plus: 'spa', minus: 'spe' },
  Bashful: { cn: '害羞' }, Rash: { cn: '马虎', plus: 'spa', minus: 'spd' },
  Calm: { cn: '温和', plus: 'spd', minus: 'atk' }, Gentle: { cn: '温顺', plus: 'spd', minus: 'def' },
  Sassy: { cn: '自大', plus: 'spd', minus: 'spe' }, Careful: { cn: '慎重', plus: 'spd', minus: 'spa' },
  Quirky: { cn: '浮躁' },
};

export const TYPE_CHART: Record<string, Record<string, number>> = {
  Normal: { Rock: 0.5, Steel: 0.5, Ghost: 0 },
  Fire: { Bug: 2, Grass: 2, Ice: 2, Steel: 2, Dragon: 0.5, Fire: 0.5, Rock: 0.5, Water: 0.5 },
  Water: { Fire: 2, Ground: 2, Rock: 2, Dragon: 0.5, Grass: 0.5, Water: 0.5 },
  Electric: { Flying: 2, Water: 2, Dragon: 0.5, Electric: 0.5, Grass: 0.5, Ground: 0 },
  Grass: { Ground: 2, Rock: 2, Water: 2, Bug: 0.5, Dragon: 0.5, Fire: 0.5, Flying: 0.5, Grass: 0.5, Poison: 0.5, Steel: 0.5 },
  Ice: { Dragon: 2, Flying: 2, Grass: 2, Ground: 2, Fire: 0.5, Ice: 0.5, Steel: 0.5, Water: 0.5 },
  Fighting: { Dark: 2, Ice: 2, Normal: 2, Rock: 2, Steel: 2, Bug: 0.5, Fairy: 0.5, Flying: 0.5, Poison: 0.5, Psychic: 0.5, Ghost: 0 },
  Poison: { Fairy: 2, Grass: 2, Ghost: 0.5, Ground: 0.5, Poison: 0.5, Rock: 0.5, Steel: 0 },
  Ground: { Electric: 2, Fire: 2, Poison: 2, Rock: 2, Steel: 2, Bug: 0.5, Grass: 0.5, Flying: 0 },
  Flying: { Bug: 2, Fighting: 2, Grass: 2, Electric: 0.5, Rock: 0.5, Steel: 0.5 },
  Psychic: { Fighting: 2, Poison: 2, Psychic: 0.5, Steel: 0.5, Dark: 0 },
  Bug: { Dark: 2, Grass: 2, Psychic: 2, Fairy: 0.5, Fighting: 0.5, Fire: 0.5, Flying: 0.5, Ghost: 0.5, Poison: 0.5, Steel: 0.5 },
  Rock: { Bug: 2, Fire: 2, Flying: 2, Ice: 2, Fighting: 0.5, Ground: 0.5, Steel: 0.5 },
  Ghost: { Ghost: 2, Psychic: 2, Dark: 0.5, Normal: 0 },
  Dragon: { Dragon: 2, Steel: 0.5, Fairy: 0 },
  Dark: { Ghost: 2, Psychic: 2, Dark: 0.5, Fairy: 0.5, Fighting: 0.5 },
  Steel: { Fairy: 2, Ice: 2, Rock: 2, Electric: 0.5, Fire: 0.5, Steel: 0.5, Water: 0.5 },
  Fairy: { Dark: 2, Dragon: 2, Fighting: 2, Fire: 0.5, Poison: 0.5, Steel: 0.5 },
};

export function getTypeEffectiveness(moveType: string, defTypes: string[]): number {
  const row = TYPE_CHART[moveType];
  if (!row) return 1;
  let mult = 1;
  for (const dt of defTypes) {
    if (dt in row) mult *= row[dt];
  }
  return mult;
}

export const DYNAMIC_FIELDS: Record<string, DynamicFieldSpec> = {
  standard: {
    id: 'standard',
    nameCn: '标准对战场地',
    icon: '🏟️',
    accentColor: '#64748b',
    description: '平整开阔的联盟标准对战场，无额外环境干扰。',
    rules: ['按标准 9 世代与特色规则结算'],
  },
  dense_forest: {
    id: 'dense_forest',
    nameCn: '幽深密林',
    icon: '🌲',
    accentColor: '#22c55e',
    description: '古木遮天、藤蔓垂落，草与虫属性宝可梦如鱼得水。',
    rules: ['草/虫属性招式威力 ×1.15', '草属性宝可梦每回合末回复 1/16 最大HP'],
    typeMultipliers: { Grass: 1.15, Bug: 1.15 },
  },
  wind_valley: {
    id: 'wind_valley',
    nameCn: '烈风峡谷',
    icon: '🌬️',
    accentColor: '#38bdf8',
    description: '峡谷狂风呼啸，气流剧烈扰动。',
    rules: ['飞行属性招式威力 ×1.2', '回合末体重轻的非飞行系有 20% 几率损失 1/16 HP'],
    typeMultipliers: { Flying: 1.2 },
  },
  ice_rink: {
    id: 'ice_rink',
    nameCn: '极寒冰面',
    icon: '❄️',
    accentColor: '#67e8f9',
    description: '光滑如镜的寒冰舞台，脚步稍有不慎便会打滑。',
    rules: ['冰属性招式威力 ×1.2'],
    typeMultipliers: { Ice: 1.2 },
  },
  flooded_cave: {
    id: 'flooded_cave',
    nameCn: '积水洞窟',
    icon: '💧',
    accentColor: '#0ea5e9',
    isCave: true,
    waterSurface: false,
    description: '阴暗洞窟的地面积有浅水，水雾弥漫（陆地对峙不自动视作水中，可用显式水域开关指定）。',
    rules: ['黑暗球 ×3.0（洞窟环境）', '水/电属性招式威力 ×1.2，火属性 ×0.85'],
    typeMultipliers: { Water: 1.2, Electric: 1.2, Fire: 0.85 },
  },
  volcanic_crater: {
    id: 'volcanic_crater',
    nameCn: '炽热火山口',
    icon: '🌋',
    accentColor: '#f97316',
    description: '灼热岩浆翻涌，空气滚烫刺鼻。',
    rules: ['火属性招式威力 ×1.25，水属性 ×0.8', '回合末非火/岩/钢/地面系损失 1/16 HP'],
    typeMultipliers: { Fire: 1.25, Water: 0.8 },
  },
  ancient_ruins: {
    id: 'ancient_ruins',
    nameCn: '古代神殿遗迹',
    icon: '🏛️',
    accentColor: '#a855f7',
    description: '镌刻古老图腾的遗迹，隐约回荡着超能力与龙之共鸣。',
    rules: ['超能力/龙属性招式威力 ×1.15'],
    typeMultipliers: { Psychic: 1.15, Dragon: 1.15 },
  },
  urban_street: {
    id: 'urban_street',
    nameCn: '城镇广场',
    icon: '🏙️',
    accentColor: '#94a3b8',
    description: '阳光明媚的城镇石板广场，四周有路灯与长椅掩体。',
    rules: ['一般/钢属性招式威力 ×1.1'],
    typeMultipliers: { Normal: 1.1, Steel: 1.1 },
  },
  rocky_cave: {
    id: 'rocky_cave',
    nameCn: '幽暗矿洞',
    icon: '⛏️',
    accentColor: '#a8a29e',
    isCave: true,
    waterSurface: false,
    description: '干燥漆黑的岩石矿洞与隧道，四周岩壁嶙峋（无积水，不触发潜水球/诱饵球）。',
    rules: ['黑暗球 ×3.0（洞窟环境）', '岩石 ×1.2、地面 ×1.15、电 ×0.9'],
    typeMultipliers: { Rock: 1.2, Ground: 1.15, Electric: 0.9 },
  },
  open_ocean: {
    id: 'open_ocean',
    nameCn: '苍茫海面',
    icon: '🌊',
    accentColor: '#0284c7',
    waterSurface: true,
    description: '辽阔无际的海浪与礁石水面，对手处于水中/水面上。',
    rules: ['潜水球 ×3.5 / 诱饵球 ×4.0（水域）', '水 ×1.25、电 ×1.15、火/地面 ×0.8'],
    typeMultipliers: { Water: 1.25, Electric: 1.15, Fire: 0.8, Ground: 0.8 },
  },
  lake_river: {
    id: 'lake_river',
    nameCn: '清澈湖畔',
    icon: '🏞️',
    accentColor: '#06b6d4',
    waterSurface: true,
    description: '水草丰美的湖泊与溪流浅滩，对手处于水中/水面上。',
    rules: ['潜水球 ×3.5 / 诱饵球 ×4.0（水域）', '水/草属性 ×1.15、火 ×0.85'],
    typeMultipliers: { Water: 1.15, Grass: 1.15, Fire: 0.85 },
  },
  scorching_desert: {
    id: 'scorching_desert',
    nameCn: '烈日荒漠',
    icon: '🏜️',
    accentColor: '#d97706',
    description: '黄沙漫卷的干燥沙漠，烈日炙烤着沙丘。',
    rules: ['地面/岩石 ×1.2、水 ×0.85', '回合末非地/岩/钢系受风沙磨蚀损失 1/16 HP'],
    typeMultipliers: { Ground: 1.2, Rock: 1.2, Water: 0.85 },
  },
  flower_meadow: {
    id: 'flower_meadow',
    nameCn: '缤纷花海',
    icon: '🌸',
    accentColor: '#f472b6',
    description: '芳香四溢的阳光花田，微风裹挟着花瓣轻舞。',
    rules: ['妖精 ×1.2、草 ×1.15', '妖精/草属性宝可梦每回合末回复 1/16 最大HP'],
    typeMultipliers: { Fairy: 1.2, Grass: 1.15 },
  },
  power_plant: {
    id: 'power_plant',
    nameCn: '雷鸣发电厂',
    icon: '⚡',
    accentColor: '#eab308',
    description: '高压线圈嗡鸣作响的工业电站，空气里游离着静电。',
    rules: ['电 ×1.25、钢 ×1.15、地面 ×0.9'],
    typeMultipliers: { Electric: 1.25, Steel: 1.15, Ground: 0.9 },
  },
  toxic_swamp: {
    id: 'toxic_swamp',
    nameCn: '毒雾沼泽',
    icon: '☠️',
    accentColor: '#84cc16',
    description: '气泡咕嘟作响的泥泞湿地，漂浮着淡淡紫绿毒雾。',
    rules: ['毒 ×1.2、水 ×1.15', '回合末非毒/钢/草系有 20% 几率受泥沼侵蚀损失 1/16 HP'],
    typeMultipliers: { Poison: 1.2, Water: 1.15 },
  },
  haunted_manor: {
    id: 'haunted_manor',
    nameCn: '幽影洋馆',
    icon: '👻',
    accentColor: '#8b5cf6',
    isCave: true,
    description: '阴森昏暗的废弃洋馆与陵园，烛火明灭不定。',
    rules: ['黑暗球 ×3.0（暗处环境）', '幽灵 ×1.25、恶 ×1.15、一般/格斗 ×0.85'],
    typeMultipliers: { Ghost: 1.25, Dark: 1.15, Normal: 0.85, Fighting: 0.85 },
  },
};

export const BUILTIN_AURAS: AuraSpec[] = [
  {
    id: 'aura_rookie',
    ownerName: '默认旅人',
    rank: 'C',
    title: '新芽斗志',
    description: '① 常驻：全队招式最终伤害 ×1.15（初踏旅途的不屈斗志，无 ② 能力加成）。',
    statMultipliers: {},
    hooks: [{ type: 'damage_multiplier_all', label: '全招式伤害 ×1.15', value: 1.15 }],
  },
  {
    id: 'aura_swift_wind',
    ownerName: '默认旅人',
    rank: 'C',
    title: '疾风先驱',
    description: '① 登场首回合：我方宝可梦速度 ×2（抢攻先发制人，无 ② 能力加成）。',
    statMultipliers: {},
    hooks: [{ type: 'entry_speed_x2_first_turn', label: '登场首回合速度 ×2' }],
  },
  {
    id: 'aura_iron_heart',
    ownerName: '默认旅人',
    rank: 'C',
    title: '磐石守心',
    description: '① 受接触类招式攻击时：反弹所受伤害的 1/3 给攻击方（无 ② 能力加成）。',
    statMultipliers: {},
    hooks: [{ type: 'contact_recoil_third', label: '受接触招式反伤 1/3' }],
  },
  {
    id: 'aura_steady_healer',
    ownerName: '默认旅人',
    rank: 'C',
    title: '羁绊鼓舞',
    description: '① 回合末：我方在场宝可梦回复 8% 最大 HP（稳步续航节拍，无 ② 能力加成）。',
    statMultipliers: {},
    hooks: [{ type: 'end_turn_heal_8', label: '回合末回复 8% 最大HP', value: 0.08 }],
  },
  {
    id: 'aura_brock',
    ownerName: '小刚',
    rank: 'A',
    title: '磐石意志',
    description: '① 登场时在对手场地布下隐形岩；受接触类招式攻击时反弹 1/3 伤害 ② 防御×1.2',
    statMultipliers: { def: 1.2 },
    hooks: [
      { type: 'entry_stealth_rock', label: '登场自动布下隐形岩' },
      { type: 'contact_recoil_third', label: '受接触招式反伤 1/3' },
    ],
  },
  {
    id: 'aura_misty',
    ownerName: '小霞',
    rank: 'A',
    title: '激流连打',
    description: '① 宝可梦登场首回合速度×2；速度高于目标时追加水流追击（30%额外伤害） ② 速度×1.2',
    statMultipliers: { spe: 1.2 },
    hooks: [
      { type: 'entry_speed_x2_first_turn', label: '登场首回合速度×2' },
      { type: 'faster_bonus_hit_30', label: '高速水流追击 +30% 伤害', value: 0.3 },
    ],
  },
  {
    id: 'aura_koga',
    ownerName: '阿桔',
    rank: 'A',
    title: '忍法毒锁',
    description: '① 毒系招式命中 70% 追加剧毒，敌方剧毒时封锁换人 ② 防×1.2，特防×1.2',
    statMultipliers: { def: 1.2, spd: 1.2 },
    hooks: [{ type: 'poison_toxic_and_trap', label: '毒系70%剧毒且剧毒封锁换人' }],
  },
  {
    id: 'aura_bruno',
    ownerName: '希巴',
    rank: 'A',
    title: '刚猛连拳',
    description: '① 一回合连续追加第二击（×0.6伤害）且无视防御强化 ② 攻×1.2，速×1.2',
    statMultipliers: { atk: 1.2, spe: 1.2 },
    hooks: [{ type: 'double_strike_60_ignore_def', label: '刚猛二连击（无视防阶）', value: 0.6 }],
  },
  {
    id: 'aura_lorelei',
    ownerName: '科拿',
    rank: 'A',
    title: '绝对零度阵',
    description: '① 对手换人时 30% 冻结；对低速或冰冻目标冰系伤害×1.4 ② 特攻×1.2，特防×1.2',
    statMultipliers: { spa: 1.2, spd: 1.2 },
    hooks: [{ type: 'switch_freeze_30_and_ice_boost', label: '换人30%冰冻 + 冰系压制×1.4', value: 1.4 }],
  },
  {
    id: 'aura_lance',
    ownerName: '渡',
    rank: 'S',
    title: '御龙王威',
    description: '① 换上宝可梦自动龙之舞；免疫冰/妖精伤害并转攻+1；回合末龙息扣敌方1/8最大HP ② 全能力×1.2',
    statMultipliers: { atk: 1.2, def: 1.2, spa: 1.2, spd: 1.2, spe: 1.2 },
    hooks: [
      { type: 'entry_dragon_dance', label: '登场自动龙之舞' },
      { type: 'immune_ice_fairy_atk_up', label: '免疫冰/妖精并攻击+1' },
      { type: 'end_turn_dragon_breath_eighth', label: '回合末龙息 1/8 HP' },
    ],
  },
  {
    id: 'aura_cynthia',
    ownerName: '竹兰',
    rank: 'S',
    title: '神话霸权',
    description: '① 对手提升能力阶级时我方同步获得；受到绝佳伤害×0.7；压迫气势 ② 全能力×1.2',
    statMultipliers: { atk: 1.2, def: 1.2, spa: 1.2, spd: 1.2, spe: 1.2 },
    hooks: [
      { type: 'copy_foe_boosts_and_se_reduce_30', label: '同步强化 + 绝佳减伤30%' },
      { type: 'damage_multiplier_all', label: '冠军战术压制×1.15', value: 1.15 },
    ],
  },
  {
    id: 'aura_mewtwo',
    ownerName: '超梦',
    rank: 'S',
    title: '精神壁垒',
    description: '① 常驻精神护盾：单次受伤害不超过最大HP 30%；压倒性超能威压 ② 全能力×1.5',
    statMultipliers: { atk: 1.5, def: 1.5, spa: 1.5, spd: 1.5, spe: 1.5 },
    hooks: [
      { type: 'damage_cap_30_percent_shield', label: '单次受伤上限30%最大HP', value: 0.3 },
      { type: 'end_turn_dragon_breath_eighth', label: '精神波动余震 1/8 HP' },
    ],
  },
  {
    id: 'aura_dialga',
    ownerName: '帝牙卢卡',
    rank: 'S',
    title: '时光支配',
    description: '① 奇数回合先手压制；HP归零时时光倒流回复50%HP并清异常（限1次） ② 全能力×1.5',
    statMultipliers: { atk: 1.5, def: 1.5, spa: 1.5, spd: 1.5, spe: 1.5 },
    hooks: [
      { type: 'odd_turn_priority_even_stun', label: '时空脉动（奇偶回合压制）' },
      { type: 'revive_once_50_percent', label: '时光倒流复活 50% HP（限1次）' },
    ],
  },
  {
    id: 'aura_totem',
    ownerName: '霸主气场',
    rank: 'A',
    title: '族群号令',
    description: '① 回合末召唤同族援护，我方全队回复8%HP并降低敌方命中 ② 全能力×1.2',
    statMultipliers: { atk: 1.2, def: 1.2, spa: 1.2, spd: 1.2, spe: 1.2 },
    hooks: [{ type: 'end_turn_team_heal_8_acc_drop', label: '回合末族群援护回血8%' }],
  },
];

export type BagCatalogCategory = 'ball' | 'medicine' | 'status' | 'stone' | 'candy' | 'held' | 'key';

export interface BagCatalogEntry {
  nameCn: string;
  category: BagCatalogCategory;
  desc: string;
  price: number;
  ballRate?: number;
  healHp?: number;
  healPercent?: number;
  cureStatus?: boolean;
  cureStatuses?: string[];
  revive?: boolean;
  levelUp?: number;
  evoStone?: boolean;
  equippable?: boolean;
  evStat?: StatKey;
  evDelta?: number;
  happinessDelta?: number;
  aliasesCn?: string[];
}

export const BAG_ITEM_CATALOG: Record<string, BagCatalogEntry> = {
  // === Full 28 Official Poké Balls (Rules aligned to each ball's LAST mainline appearance: Gen 9 / Gen 4 Park Ball) ===
  pokeball: { nameCn: '精灵球', category: 'ball', desc: '标准精灵球（Gen 9：×1.0）', price: 200, ballRate: 1.0, aliasesCn: ['红白球', '普通精灵球'] },
  greatball: { nameCn: '超级球', category: 'ball', desc: '高性能球（Gen 9：×1.5）', price: 600, ballRate: 1.5 },
  ultraball: { nameCn: '高级球', category: 'ball', desc: '顶级常规球（Gen 9：×2.0）', price: 1200, ballRate: 2.0, aliasesCn: ['嗨球'] },
  masterball: { nameCn: '大师球', category: 'ball', desc: '必定捕获任何野生宝可梦（Gen 9：必中）', price: 0, ballRate: 255 },
  quickball: { nameCn: '先机球', category: 'ball', desc: '第 1 回合投掷 ×5.0，第 2 回合起 ×1.0（Gen 9）', price: 1000, ballRate: 5.0 },
  duskball: { nameCn: '黑暗球', category: 'ball', desc: '夜晚或洞窟环境 ×3.0，否则 ×1.0（Gen 9）', price: 1000, ballRate: 3.0 },
  diveball: { nameCn: '潜水球', category: 'ball', desc: '对方处于水中/水面上即 ×3.5，不限属性（Gen 9）', price: 1000, ballRate: 3.5 },
  lureball: { nameCn: '诱饵球', category: 'ball', desc: '对方处于水中/水面上即 ×4.0（Gen 9 朱紫规则）', price: 1500, ballRate: 4.0 },
  netball: { nameCn: '捕网球', category: 'ball', desc: '目标为水或虫属性时 ×3.5（Gen 9）', price: 1000, ballRate: 3.5 },
  repeatball: { nameCn: '重复球', category: 'ball', desc: '曾捕获/持有过同物种时 ×3.5（Gen 9）', price: 1000, ballRate: 3.5 },
  timerball: { nameCn: '计时球', category: 'ball', desc: '随回合递增 1 + (回合-1)×0.3，最高 ×4.0（Gen 9）', price: 1000, ballRate: 4.0 },
  nestball: { nameCn: '巢穴球', category: 'ball', desc: '目标 Lv.1~29 时 (41-等级)/10（最高 ×4.0），Lv.30+ 为 ×1.0（Gen 9）', price: 1000, ballRate: 4.0 },
  levelball: { nameCn: '等级球', category: 'ball', desc: '我方等级 > 目标 ×2.0｜≥2倍 ×4.0｜≥4倍 ×8.0（Gen 9）', price: 1500, ballRate: 8.0 },
  loveball: { nameCn: '甜蜜球', category: 'ball', desc: '与我方场上同物种且异性时 ×8.0（Gen 9）', price: 1500, ballRate: 8.0, aliasesCn: ['爱心球'] },
  fastball: { nameCn: '速度球', category: 'ball', desc: '目标速度种族值 ≥ 100 时 ×4.0（Gen 9）', price: 1500, ballRate: 4.0 },
  moonball: { nameCn: '月亮球', category: 'ball', desc: '月之石进化家族（尼多/皮皮/胖丁/向尾喵/食梦梦系）×4.0（Gen 9）', price: 1500, ballRate: 4.0 },
  heavyball: { nameCn: '沉重球', category: 'ball', desc: '按体重修正捕获率：<100kg -20｜100~200kg ±0｜200~300kg +20｜≥300kg +30（Gen 9）', price: 1500, ballRate: 1.0 },
  dreamball: { nameCn: '梦境球', category: 'ball', desc: '目标处于睡眠状态时 ×4.0（Gen 9）', price: 1500, ballRate: 4.0 },
  beastball: { nameCn: '究极球', category: 'ball', desc: '对究极异兽 ×5.0，对普通宝可梦 ×0.1（Gen 9）', price: 3000, ballRate: 5.0 },
  luxuryball: { nameCn: '豪华球', category: 'ball', desc: '捕获 ×1.0，收服后亲密度成长速度翻倍（Gen 9）', price: 1500, ballRate: 1.0 },
  friendball: { nameCn: '友友球', category: 'ball', desc: '捕获 ×1.0，收服后基础亲密度直达 150（Gen 9）', price: 1500, ballRate: 1.0 },
  healball: { nameCn: '治愈球', category: 'ball', desc: '捕获 ×1.0，收服后立即回满 HP 并清除所有异常状态（Gen 9）', price: 300, ballRate: 1.0 },
  premierball: { nameCn: '纪念球', category: 'ball', desc: '纯白红环纪念球（Gen 9：×1.0）', price: 300, ballRate: 1.0 },
  safariball: { nameCn: '狩猎球', category: 'ball', desc: '经典狩猎迷彩球（Gen 9 常规战：×1.0）', price: 1500, ballRate: 1.0 },
  sportball: { nameCn: '竞赛球', category: 'ball', desc: '捕虫大赛纪念球（Gen 9 常规战：×1.0）', price: 1500, ballRate: 1.0 },
  cherishball: { nameCn: '贵重球', category: 'ball', desc: '官方典藏绯红纪念球（Gen 9：×1.0）', price: 0, ballRate: 1.0 },
  parkball: { nameCn: '公园球', category: 'ball', desc: '伙伴公园特制球（最后出场 Gen 4：必定捕获）', price: 0, ballRate: 255 },
  strangeball: { nameCn: '奇异球', category: 'ball', desc: '跨时空传输特制球（Gen 9：×1.0）', price: 0, ballRate: 1.0 },

  // === Full 10 Hisuian Ancient Steam-Craft Poké Balls (Pokémon Legends: Arceus) ===
  hisuipokeball: {
    nameCn: '洗翠精灵球',
    category: 'ball',
    desc: '洗翠古法柑果与玉石打造的旧式精灵球，捕获时喷出怀旧蒸汽（洗翠古球：×1.0）',
    price: 250,
    ballRate: 1.0,
    aliasesCn: ['古式精灵球', '旧式精灵球', '精灵球(洗翠)', '精灵球（洗翠）', '精灵球(旧式)'],
  },
  hisuigreatball: {
    nameCn: '洗翠超级球',
    category: 'ball',
    desc: '镶嵌强化铜扣的洗翠旧式超级球（洗翠古球：×1.5）',
    price: 650,
    ballRate: 1.5,
    aliasesCn: ['古式超级球', '旧式超级球', '超级球(洗翠)', '超级球（洗翠）'],
  },
  hisuiultraball: {
    nameCn: '洗翠高级球',
    category: 'ball',
    desc: '黑漆金箍精工锻造的洗翠顶级常规古球（洗翠古球：×2.0）',
    price: 1300,
    ballRate: 2.0,
    aliasesCn: ['古式高级球', '旧式高级球', '高级球(洗翠)', '高级球（洗翠）'],
  },
  hisuiheavyball: {
    nameCn: '洗翠沉重球',
    category: 'ball',
    desc: '黑铁球壳古法重球：首回合突袭或目标体重 ≥100kg 时 ×2.5（≥200kg ×3.0），否则 ×1.25',
    price: 900,
    ballRate: 2.5,
    aliasesCn: ['古式沉重球', '旧式沉重球', '沉重球(洗翠)', '沉重球（洗翠）'],
  },
  leadenball: {
    nameCn: '巨重球',
    category: 'ball',
    desc: '洗翠沉重球的强化型：首回合突袭或目标体重 ≥100kg 时 ×3.25（≥250kg ×3.75），否则 ×1.75',
    price: 1400,
    ballRate: 3.5,
    aliasesCn: ['洗翠巨重球'],
  },
  gigatonball: {
    nameCn: '超重球',
    category: 'ball',
    desc: '洗翠重球最高杰作：首回合突袭或体重 ≥150kg 时 ×4.5（两者兼备 ×5.5），否则 ×2.25',
    price: 2200,
    ballRate: 5.0,
    aliasesCn: ['洗翠超重球'],
  },
  featherball: {
    nameCn: '飞羽球',
    category: 'ball',
    desc: '天青色破空古球：目标为飞行属性或速度种族值 ≥80 时 ×2.5，否则 ×1.25',
    price: 800,
    ballRate: 2.5,
    aliasesCn: ['洗翠飞羽球'],
  },
  wingball: {
    nameCn: '飞梭球',
    category: 'ball',
    desc: '飞羽球的改良强化型：目标为飞行属性或速度种族值 ≥90 时 ×3.5，否则 ×1.75',
    price: 1400,
    ballRate: 3.5,
    aliasesCn: ['洗翠飞梭球'],
  },
  jetball: {
    nameCn: '飞翼球',
    category: 'ball',
    desc: '飞羽球系最高杰作：目标为飞行属性或速度种族值 ≥100 时 ×4.75，否则 ×2.25',
    price: 2200,
    ballRate: 4.75,
    aliasesCn: ['洗翠飞翼球'],
  },
  originball: {
    nameCn: '起源球',
    category: 'ball',
    desc: '融合红色锁链与神奥神殿结晶的唯一古球：对时空传说神兽必定捕获，常规 ×4.0',
    price: 0,
    ballRate: 255,
    aliasesCn: ['洗翠起源球'],
  },

  // === Medicine & Recovery Drinks / Berries ===
  potion: { nameCn: '伤药', category: 'medicine', desc: '回复 30 点 HP', price: 200, healHp: 30, aliasesCn: ['普通伤药', '喷雾伤药'] },
  superpotion: { nameCn: '好伤药', category: 'medicine', desc: '回复 70 点 HP', price: 700, healHp: 70 },
  hyperpotion: { nameCn: '厉害伤药', category: 'medicine', desc: '回复 160 点 HP', price: 1500, healHp: 160, aliasesCn: ['高级伤药'] },
  maxpotion: { nameCn: '全满药', category: 'medicine', desc: '完全回复全部 HP', price: 2500, healPercent: 1, aliasesCn: ['秘传之药'] },
  fullrestore: { nameCn: '全复药', category: 'medicine', desc: '回满全部 HP 并解除所有异常状态', price: 3000, healPercent: 1, cureStatus: true },
  freshwater: { nameCn: '美味之水', category: 'medicine', desc: '清爽矿泉水，回复 30 点 HP', price: 200, healHp: 30, aliasesCn: ['美味水'] },
  sodapop: { nameCn: '劲爽汽水', category: 'medicine', desc: '气泡十足的汽水，回复 50 点 HP', price: 300, healHp: 50 },
  lemonade: { nameCn: '果汁牛奶', category: 'medicine', desc: '香甜柠檬饮，回复 70 点 HP', price: 350, healHp: 70 },
  moomoomilk: { nameCn: '哞哞鲜奶', category: 'medicine', desc: '营养丰富的鲜奶，回复 100 点 HP', price: 500, healHp: 100, aliasesCn: ['哞哞牛奶'] },
  revive: { nameCn: '活力碎片', category: 'medicine', desc: '让濒死的宝可梦复活并恢复 50% HP', price: 2000, revive: true, healPercent: 0.5, aliasesCn: ['元气碎片'] },
  maxrevive: { nameCn: '活力块', category: 'medicine', desc: '让濒死的宝可梦复活并回满全部 HP', price: 4000, revive: true, healPercent: 1, aliasesCn: ['元气块'] },
  fullheal: { nameCn: '万灵药', category: 'status', desc: '解除全部异常状态', price: 600, cureStatus: true },
  antidote: { nameCn: '解毒药', category: 'status', desc: '解除中毒 / 剧毒状态', price: 200, cureStatus: true, cureStatuses: ['psn', 'tox'] },
  paralyzeheal: { nameCn: '解麻药', category: 'status', desc: '解除麻痹状态', price: 200, cureStatus: true, cureStatuses: ['par'], aliasesCn: ['麻痹治好'] },
  burnheal: { nameCn: '灼伤药', category: 'status', desc: '解除灼伤状态', price: 250, cureStatus: true, cureStatuses: ['brn'], aliasesCn: ['烧伤药'] },
  iceheal: { nameCn: '解冻药', category: 'status', desc: '解除冰冻状态', price: 250, cureStatus: true, cureStatuses: ['frz'] },
  awakening: { nameCn: '解眠药', category: 'status', desc: '解除睡眠状态', price: 250, cureStatus: true, cureStatuses: ['slp'] },
  oranberry: { nameCn: '橙橙果', category: 'medicine', desc: '回复 25 点 HP（也可携带）', price: 50, healHp: 25, equippable: true },
  sitrusberry: { nameCn: '文柚果', category: 'medicine', desc: '回复 25% 最大 HP（也可携带）', price: 600, healPercent: 0.25, equippable: true },
  lumberry: { nameCn: '木子果', category: 'status', desc: '解除全部异常状态（也可携带）', price: 800, cureStatus: true, equippable: true },

  // === Growth Candy & EV Vitamins / Reducing Berries ===
  rarecandy: { nameCn: '神奇糖果', category: 'candy', desc: '充满能量的糖果，让 1 只宝可梦立即提升 1 级', price: 4800, levelUp: 1 },
  hpup: { nameCn: 'HP增强剂', category: 'medicine', desc: '营养饮料：提升 1 只宝可梦 HP 努力值 +10（单项上限 252，总和 510）', price: 2000, evStat: 'hp', evDelta: 10, aliasesCn: ['HP提升剂', '体力增强剂'] },
  protein: { nameCn: '攻击增强剂', category: 'medicine', desc: '营养饮料：提升 1 只宝可梦物攻努力值 +10（单项上限 252，总和 510）', price: 2000, evStat: 'atk', evDelta: 10, aliasesCn: ['攻击提升剂', '蛋白质'] },
  iron: { nameCn: '防御增强剂', category: 'medicine', desc: '营养饮料：提升 1 只宝可梦物防努力值 +10（单项上限 252，总和 510）', price: 2000, evStat: 'def', evDelta: 10, aliasesCn: ['防御提升剂', '落铁剂'] },
  calcium: { nameCn: '特攻增强剂', category: 'medicine', desc: '营养饮料：提升 1 只宝可梦特攻努力值 +10（单项上限 252，总和 510）', price: 2000, evStat: 'spa', evDelta: 10, aliasesCn: ['特攻提升剂', '钙片'] },
  zinc: { nameCn: '特防增强剂', category: 'medicine', desc: '营养饮料：提升 1 只宝可梦特防努力值 +10（单项上限 252，总和 510）', price: 2000, evStat: 'spd', evDelta: 10, aliasesCn: ['特防提升剂', '锌片'] },
  carbos: { nameCn: '速度增强剂', category: 'medicine', desc: '营养饮料：提升 1 只宝可梦速度努力值 +10（单项上限 252，总和 510）', price: 2000, evStat: 'spe', evDelta: 10, aliasesCn: ['速度提升剂', '碳水剂'] },
  pomegberry: { nameCn: '榴石果', category: 'medicine', desc: '亲密洗点树果：降低 HP 努力值 -10，同时提升亲密度 +5', price: 600, evStat: 'hp', evDelta: -10, happinessDelta: 5, equippable: true },
  kelpsyberry: { nameCn: '藻根果', category: 'medicine', desc: '亲密洗点树果：降低物攻努力值 -10，同时提升亲密度 +5', price: 600, evStat: 'atk', evDelta: -10, happinessDelta: 5, equippable: true },
  qualotberry: { nameCn: '比巴果', category: 'medicine', desc: '亲密洗点树果：降低物防努力值 -10，同时提升亲密度 +5', price: 600, evStat: 'def', evDelta: -10, happinessDelta: 5, equippable: true },
  hondewberry: { nameCn: '哈密果', category: 'medicine', desc: '亲密洗点树果：降低特攻努力值 -10，同时提升亲密度 +5', price: 600, evStat: 'spa', evDelta: -10, happinessDelta: 5, equippable: true },
  grepaberry: { nameCn: '萄葡果', category: 'medicine', desc: '亲密洗点树果：降低特防努力值 -10，同时提升亲密度 +5', price: 600, evStat: 'spd', evDelta: -10, happinessDelta: 5, equippable: true },
  tamatoberry: { nameCn: '茄番果', category: 'medicine', desc: '亲密洗点树果：降低速度努力值 -10，同时提升亲密度 +5', price: 600, evStat: 'spe', evDelta: -10, happinessDelta: 5, equippable: true },

  // === Evolution Stones & Linking Cord ===
  firestone: { nameCn: '火之石', category: 'stone', desc: '能使特定宝可梦进化的火红石头', price: 3000, evoStone: true },
  waterstone: { nameCn: '水之石', category: 'stone', desc: '能使特定宝可梦进化的澄蓝石头', price: 3000, evoStone: true },
  thunderstone: { nameCn: '雷之石', category: 'stone', desc: '能使特定宝可梦进化的雷纹石头', price: 3000, evoStone: true },
  leafstone: { nameCn: '叶之石', category: 'stone', desc: '能使特定宝可梦进化的翠绿石头', price: 3000, evoStone: true },
  moonstone: { nameCn: '月之石', category: 'stone', desc: '如夜空般漆黑温润的进化之石', price: 3500, evoStone: true },
  sunstone: { nameCn: '日之石', category: 'stone', desc: '如太阳般炽亮耀眼的进化之石', price: 3500, evoStone: true },
  shinystone: { nameCn: '光之石', category: 'stone', desc: '散发出柔和辉光的进化之石', price: 4000, evoStone: true },
  duskstone: { nameCn: '暗之石', category: 'stone', desc: '蕴含深邃暗影气息的进化之石', price: 4000, evoStone: true },
  dawnstone: { nameCn: '觉醒之石', category: 'stone', desc: '如晨曦眼眸般清澈的进化之石（奇鲁莉安♂/雪童子♀等）', price: 4000, evoStone: true, aliasesCn: ['觉醒石'] },
  icestone: { nameCn: '冰之石', category: 'stone', desc: '凝结雪花纹路的冰晶进化石', price: 4000, evoStone: true },
  ovalstone: { nameCn: '浑圆之石', category: 'stone', desc: '好运蛋携带/使用后可进化为吉利蛋', price: 2500, evoStone: true, equippable: true },
  blackaugurite: { nameCn: '黑奇石', category: 'stone', desc: '洗翠特产漆黑火山玻璃矿石，可使飞天螳螂进化为劈斧螳螂', price: 4200, evoStone: true, aliasesCn: ['黑色奇石'] },
  peatblock: { nameCn: '泥炭块', category: 'stone', desc: '红莲湿地沉积的古老泥炭块，可使圈圈熊在满月气息下进化为月月熊', price: 4200, evoStone: true },
  linkingcord: { nameCn: '连接绳', category: 'stone', desc: '散发奇妙连接能量的绳索，单机可直接触发通信进化宝可梦进化', price: 3500, evoStone: true, aliasesCn: ['联系绳', '通信连接绳'] },

  // === Battle & Breeding Held Items ===
  leftovers: { nameCn: '吃剩的东西', category: 'held', desc: '携带后每回合末回复 1/16 最大 HP', price: 4800, equippable: true, aliasesCn: ['剩饭'] },
  lifeorb: { nameCn: '生命宝珠', category: 'held', desc: '携带后招式威力 ×1.3，每次攻击损耗 1/10 HP', price: 5200, equippable: true, aliasesCn: ['命玉'] },
  focussash: { nameCn: '气势披带', category: 'held', desc: '携带后满血遭遇致命一击时必定保留 1 点 HP', price: 3500, equippable: true, aliasesCn: ['气息腰带'] },
  choiceband: { nameCn: '讲究头带', category: 'held', desc: '携带后物攻 ×1.5，但只能使用同一招式', price: 5000, equippable: true, aliasesCn: ['专爱头带'] },
  choicespecs: { nameCn: '讲究眼镜', category: 'held', desc: '携带后特攻 ×1.5，但只能使用同一招式', price: 5000, equippable: true, aliasesCn: ['专爱眼镜'] },
  choicescarf: { nameCn: '讲究围巾', category: 'held', desc: '携带后速度 ×1.5，但只能使用同一招式', price: 5000, equippable: true, aliasesCn: ['专爱围巾'] },
  assaultvest: { nameCn: '突击背心', category: 'held', desc: '携带后特防 ×1.5，但无法使出变化招式', price: 4800, equippable: true },
  expertbelt: { nameCn: '达人带', category: 'held', desc: '携带后效果绝佳招式威力 ×1.2', price: 4000, equippable: true },
  rockyhelmet: { nameCn: '凸凸头盔', category: 'held', desc: '携带后受到接触类攻击时反弹对手 1/6 最大 HP', price: 4500, equippable: true },
  eviolite: { nameCn: '进化奇石', category: 'held', desc: '尚未进化至最终形态的宝可梦携带后物防与特防 ×1.5', price: 4800, equippable: true, aliasesCn: ['辉石'] },
  weaknesspolicy: { nameCn: '弱点保险', category: 'held', desc: '受到效果绝佳攻击时物攻与特攻大幅提升 +2 阶', price: 4000, equippable: true },
  heavyboots: { nameCn: '厚底靴', category: 'held', desc: '携带后不受隐形岩、撒菱、黏黏网等入场钉影响', price: 4200, equippable: true },
  luckyegg: { nameCn: '幸运蛋', category: 'held', desc: '携带后战斗获得的经验值 ×1.5', price: 4500, equippable: true },
  soothebell: { nameCn: '安抚之铃', category: 'held', desc: '携带后获得的亲密度成长翻倍', price: 2500, equippable: true },
  machobrace: { nameCn: '强制锻炼器', category: 'held', desc: '携带后战斗获得的全部努力值翻倍（×2）', price: 3000, equippable: true },
  powerweight: { nameCn: '力量负重', category: 'held', desc: '携带后战斗击败对手额外获得 HP 努力值 +8', price: 3000, equippable: true },
  powerbracer: { nameCn: '力量护腕', category: 'held', desc: '携带后战斗击败对手额外获得物攻努力值 +8', price: 3000, equippable: true },
  powerbelt: { nameCn: '力量腰带', category: 'held', desc: '携带后战斗击败对手额外获得物防努力值 +8', price: 3000, equippable: true },
  powerlens: { nameCn: '力量镜', category: 'held', desc: '携带后战斗击败对手额外获得特攻努力值 +8', price: 3000, equippable: true },
  powerband: { nameCn: '力量束带', category: 'held', desc: '携带后战斗击败对手额外获得特防努力值 +8', price: 3000, equippable: true },
  poweranklet: { nameCn: '力量护踝', category: 'held', desc: '携带后战斗击败对手额外获得速度努力值 +8', price: 3000, equippable: true },
  destinyknot: { nameCn: '红线', category: 'held', desc: '培育屋亲本携带时子代必遗传 5 项个体值', price: 3000, equippable: true },
  everstone: { nameCn: '不变之石', category: 'held', desc: '携带期间抑制自动升级进化；培育屋 100% 遗传性格', price: 2000, equippable: true },
  mirrorherb: { nameCn: '模仿香草', category: 'held', desc: '复制对手能力提升；可用于后天特训领悟遗传招式', price: 3200, equippable: true },
  charcoal: { nameCn: '木炭', category: 'held', desc: '携带后火属性招式威力 ×1.2', price: 2000, equippable: true },
  mysticwater: { nameCn: '神秘水滴', category: 'held', desc: '携带后水属性招式威力 ×1.2', price: 2000, equippable: true },
  miracleseed: { nameCn: '奇迹种子', category: 'held', desc: '携带后草属性招式威力 ×1.2', price: 2000, equippable: true },
  magnet: { nameCn: '磁铁', category: 'held', desc: '携带后电属性招式威力 ×1.2', price: 2000, equippable: true },
  nevermeltice: { nameCn: '不融冰', category: 'held', desc: '携带后冰属性招式威力 ×1.2', price: 2000, equippable: true },
  blackbelt: { nameCn: '黑带', category: 'held', desc: '携带后格斗属性招式威力 ×1.2', price: 2000, equippable: true },
  poisonbarb: { nameCn: '毒针', category: 'held', desc: '携带后毒属性招式威力 ×1.2', price: 2000, equippable: true },
  softsand: { nameCn: '柔软沙子', category: 'held', desc: '携带后地面属性招式威力 ×1.2', price: 2000, equippable: true },
  sharpbeak: { nameCn: '锐利鸟嘴', category: 'held', desc: '携带后飞行属性招式威力 ×1.2', price: 2000, equippable: true },
  twistedspoon: { nameCn: '弯曲的汤匙', category: 'held', desc: '携带后超能力属性招式威力 ×1.2', price: 2000, equippable: true },
  silverpowder: { nameCn: '银粉', category: 'held', desc: '携带后虫属性招式威力 ×1.2', price: 2000, equippable: true },
  hardstone: { nameCn: '硬石头', category: 'held', desc: '携带后岩石属性招式威力 ×1.2', price: 2000, equippable: true },
  spelltag: { nameCn: '诅咒之符', category: 'held', desc: '携带后幽灵属性招式威力 ×1.2', price: 2000, equippable: true },
  dragonfang: { nameCn: '龙之牙', category: 'held', desc: '携带后龙属性招式威力 ×1.2', price: 2000, equippable: true },
  blackglasses: { nameCn: '黑色眼镜', category: 'held', desc: '携带后恶属性招式威力 ×1.2', price: 2000, equippable: true },
  metalcoat: { nameCn: '金属膜', category: 'held', desc: '携带后钢属性招式威力 ×1.2；也可用于飞天螳螂/大岩蛇进化', price: 2500, equippable: true, evoStone: true },
  silkscarf: { nameCn: '丝绸围巾', category: 'held', desc: '携带后一般属性招式威力 ×1.2', price: 2000, equippable: true },
  kingsrock: { nameCn: '王者之证', category: 'held', desc: '携带攻击偶发畏缩；也可用于蚊香君/呆呆兽进化', price: 3000, equippable: true, evoStone: true },
  dragonscale: { nameCn: '龙之鳞片', category: 'held', desc: '海刺龙进化为刺龙王所需的稀有鳞片', price: 3000, equippable: true, evoStone: true },
  electirizer: { nameCn: '电力增幅器', category: 'held', desc: '电击兽进化为电击魔兽所需的增幅装置', price: 3000, equippable: true, evoStone: true },
  magmarizer: { nameCn: '熔岩增幅器', category: 'held', desc: '鸭嘴火兽进化为鸭嘴炎兽所需的增幅装置', price: 3000, equippable: true, evoStone: true },
  protector: { nameCn: '护具', category: 'held', desc: '钻角犀兽进化为超甲狂犀所需的坚固护具', price: 3000, equippable: true, evoStone: true },
  reapercloth: { nameCn: '灵界之布', category: 'held', desc: '彷徨夜灵进化为黑夜魔灵所需的古老布匹', price: 3000, equippable: true, evoStone: true },
  razorfang: { nameCn: '锐利之牙', category: 'held', desc: '天蝎夜晚进化为天蝎王所需的利齿', price: 3000, equippable: true, evoStone: true },
  razorclaw: { nameCn: '锐利之爪', category: 'held', desc: '狃拉进化为玛狃拉所需的利爪；携带提高要害率', price: 3000, equippable: true, evoStone: true },
  prismscale: { nameCn: '美丽鳞片', category: 'held', desc: '丑丑鱼进化为美纳斯所需的虹彩鳞片', price: 3000, equippable: true, evoStone: true },

  // === Key Devices & Battle Mechanic Gear ===
  phone: { nameCn: '手机', category: 'key', desc: '内置正辉宝可梦寄放系统与全地区地图', price: 0 },
  pokedex_device: { nameCn: '宝可梦图鉴', category: 'key', desc: '记录全国各地宝可梦生态与招式资料', price: 0 },
  megaring: { nameCn: 'Mega手镯', category: 'key', desc: '蕴含钥石，可在战斗中触发超级进化', price: 0, aliasesCn: ['超级手环', '钥石', 'Mega手环'] },
  zpowerring: { nameCn: 'Z强力手环', category: 'key', desc: '可释放威力惊人的 Z 招式', price: 0, aliasesCn: ['Z手环'] },
  dynamaxband: { nameCn: '极巨腕带', category: 'key', desc: '凝聚伽勒尔粒子，让宝可梦极巨化 3 回合', price: 0, aliasesCn: ['极巨手环'] },
  teraorb: { nameCn: '太晶珠', category: 'key', desc: '将宝可梦转化为任意指定太晶属性', price: 0 },
};

const BAG_CN_TO_ID_LOOKUP: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const [id, meta] of Object.entries(BAG_ITEM_CATALOG)) {
    map[id.toLowerCase()] = id;
    map[meta.nameCn] = id;
    for (const al of meta.aliasesCn || []) {
      map[al] = id;
      map[al.toLowerCase()] = id;
    }
  }
  return map;
})();

/**
 * Normalize any bag item key (English slug, Chinese name from AI `<state_patch>`, or alias)
 * to its canonical `BAG_ITEM_CATALOG` ID when recognized, so story items & battle bag stay 100% unified!
 */
export function normalizeBagItemKey(rawKey: string): string {
  const trimmed = String(rawKey || '').trim();
  if (!trimmed) return '';
  if (BAG_ITEM_CATALOG[trimmed]) return trimmed;
  const low = trimmed.toLowerCase().replace(/[\s_-]+/g, '');
  if (BAG_ITEM_CATALOG[low]) return low;
  if (BAG_CN_TO_ID_LOOKUP[trimmed]) return BAG_CN_TO_ID_LOOKUP[trimmed];
  if (BAG_CN_TO_ID_LOOKUP[low]) return BAG_CN_TO_ID_LOOKUP[low];
  return trimmed;
}

/**
 * Merge duplicate English/Chinese keys inside a bag record (e.g. `{"伤药": 2, "potion": 3}` -> `{"potion": 5}`)
 * while dropping zero/negative entries cleanly.
 */
export function consolidateBagRecord(bag: Record<string, number> | undefined | null): Record<string, number> {
  const out: Record<string, number> = {};
  if (!bag || typeof bag !== 'object') return out;
  for (const [rawKey, rawVal] of Object.entries(bag)) {
    const count = Math.floor(Number(rawVal) || 0);
    if (count <= 0) continue;
    const key = normalizeBagItemKey(rawKey);
    if (!key) continue;
    out[key] = (out[key] || 0) + count;
  }
  return out;
}

/**
 * Determine which of the 4 battle mechanics (Mega / Z-Move / Dynamax / Tera)
 * are unlocked based on the player's actual bag items (supports both EN IDs and CN names from AI <state_patch>).
 */
export function getUnlockedMechanicsFromBag(bag: Record<string, number> | undefined | null) {
  const entries = Object.entries(bag || {}).filter(([, count]) => Number(count) > 0);
  const hasAny = (matcher: RegExp) => entries.some(([k]) => matcher.test(k.trim()));
  return {
    mega: hasAny(/^(?:megaring|megabracelet|keystone)$/i) || hasAny(/mega手|超级手环|钥石/i),
    zmove: hasAny(/^(?:zpowerring|zring)$/i) || hasAny(/z强力手环|z手环/i),
    dynamax: hasAny(/^(?:dynamaxband)$/i) || hasAny(/极巨腕带|极巨手环/),
    tera: hasAny(/^(?:teraorb)$/i) || hasAny(/太晶珠/),
  };
}

export const DEFAULT_AI_CONFIG: AiProviderConfig = {
  provider: 'openai',
  apiKey: '',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4.1',
  temperature: 1.0,
  topP: 1.0,
  maxTokens: 8192,
  stream: true,
  reasoningEffort: 'low',
  thinkingBudget: 2048,
  disableSafetyFilters: true,
  vertexProjectId: '',
  vertexLocation: 'global',
  vertexAuthMode: 'apiKey',
  vertexServiceAccountJson: '',
  vertexModelFamily: 'gemini',
  anthropicVersion: '2023-06-01',
  enablePromptCache: true,
  enablePrefill: false,
  customHeadersJson: '{}',
  enableToolCall: false,
};

export const DEFAULT_UTAHA_PRESET: UtahaPresetConfig = {
  writingStyle: 'pokemon_anime',
  perspective: 'second',
  pokemonTrpgCore: true,
  pokemonAnimeCanon: true,
  writingGuidance: true,
  banWords: true,
  antiOmniscience: true,
  antiGodmode: true,
  antiStereotype: true,
  characterMotivation: true,
  antiStealAgency: true,
  naturalDialogue: true,
  newSummary: true,
  summaryWindowTurns: 10,
  specialStatusFemale: false,
  tlPatchProofread: true,
  selfReviewPatch: true,
  nsfwMode: 'gentle',
  utahaPersona: false,
  bgmTagEnabled: true,
  minWords: 1200,
  cotLanguage: 'zh',
  customSystemAppend: '',
};

export function toShowdownSpriteId(speciesId: string): string {
  const raw = (speciesId || 'pikachu').toLowerCase().replace(/[^a-z0-9-]/g, '');
  const compact = raw.replace(/-/g, '');
  if (SHOWDOWN_FORM_SPRITE_MAP[compact]) return SHOWDOWN_FORM_SPRITE_MAP[compact];
  if (raw.includes('-')) return raw;
  const suffixes = ['megax', 'megay', 'mega', 'gmax', 'alola', 'galar', 'hisui', 'paldea', 'primal', 'origin', 'therian', 'crowned', 'ultra', 'ash'];
  for (const suf of suffixes) {
    if (raw.length > suf.length + 2 && raw.endsWith(suf)) {
      return `${raw.slice(0, -suf.length)}-${suf}`;
    }
  }
  return raw;
}

/** Return the base species Showdown sprite ID without alternate form suffix (for resilient fallback) */
export function getShowdownBaseSpriteId(speciesId: string): string {
  const mapped = toShowdownSpriteId(speciesId);
  const dash = mapped.indexOf('-');
  return dash > 0 ? mapped.slice(0, dash) : mapped;
}

/** Helper to resolve PokeAPI / Showdown sprite URL with reliable fallback */
export function getPokemonSpriteUrl(speciesId: string, num: number, opts?: { back?: boolean; shiny?: boolean; pixel?: boolean }): string {
  const id = toShowdownSpriteId(speciesId);
  if (opts?.pixel) {
    // Authentic Gen 5 pixel sprites via Showdown (supports all forms & Mega!)
    if (opts.back) {
      return opts.shiny
        ? `https://play.pokemonshowdown.com/sprites/gen5-back-shiny/${id}.png`
        : `https://play.pokemonshowdown.com/sprites/gen5-back/${id}.png`;
    }
    return opts.shiny
      ? `https://play.pokemonshowdown.com/sprites/gen5-shiny/${id}.png`
      : `https://play.pokemonshowdown.com/sprites/gen5/${id}.png`;
  }
  // Modern animated sprites via Showdown
  if (opts?.back) {
    return opts.shiny
      ? `https://play.pokemonshowdown.com/sprites/ani-back-shiny/${id}.gif`
      : `https://play.pokemonshowdown.com/sprites/ani-back/${id}.gif`;
  }
  return opts?.shiny
    ? `https://play.pokemonshowdown.com/sprites/ani-shiny/${id}.gif`
    : `https://play.pokemonshowdown.com/sprites/ani/${id}.gif`;
}

export function getPokemonSpriteCandidates(
  speciesId: string,
  num: number,
  opts?: { back?: boolean; shiny?: boolean; pixel?: boolean },
): string[] {
  const id = toShowdownSpriteId(speciesId);
  const baseId = getShowdownBaseSpriteId(speciesId);
  const shiny = Boolean(opts?.shiny);
  const back = Boolean(opts?.back);
  const pixel = Boolean(opts?.pixel);

  const list: string[] = [
    getPokemonSpriteUrl(speciesId, num, { back, shiny, pixel }),
  ];

  // If animated modern sprite or back sprite 404s, try static Gen5 front/back on the same form ID
  if (!pixel) {
    list.push(getPokemonSpriteUrl(speciesId, num, { back, shiny, pixel: true }));
  }
  if (back) {
    list.push(getPokemonSpriteUrl(speciesId, num, { back: false, shiny, pixel }));
    list.push(getPokemonSpriteUrl(speciesId, num, { back: false, shiny, pixel: true }));
  }

  // If alternate form sprite 404s, fall back to base species on Showdown (fast & same domain)
  if (baseId !== id) {
    list.push(
      shiny
        ? `https://play.pokemonshowdown.com/sprites/gen5-shiny/${baseId}.png`
        : `https://play.pokemonshowdown.com/sprites/gen5/${baseId}.png`,
    );
  }

  // Showdown high-res dex artwork + PokeAPI official artwork as final fallbacks
  list.push(
    shiny
      ? `https://play.pokemonshowdown.com/sprites/dex-shiny/${baseId}.png`
      : `https://play.pokemonshowdown.com/sprites/dex/${baseId}.png`,
  );
  list.push(getPokemonFallbackSpriteUrl(num, shiny));

  return Array.from(new Set(list));
}

export function getPokemonFallbackSpriteUrl(num: number, shiny?: boolean): string {
  const safeNum = num && num > 0 ? num : 25;
  return shiny
    ? `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/other/official-artwork/shiny/${safeNum}.png`
    : `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/other/official-artwork/${safeNum}.png`;
}

export const DEFAULT_START_COMMAND_LEVEL = 15;

/**
 * Card official command-level progression rules (initial = 15 so first gym Lv.12~15 is covered, cap = 100):
 * - Earning 1 approval (徽章/缎带/学徽/育成章/奖章/勋章/徽记/护符):
 *     <30 -> +10 | 30~49 -> +7 | 50~69 -> +4 | >=70 -> +2
 * - League placement: top8 -> +3 | top4 -> +5 | champion -> +8
 * - Deed/Aura rank up: ->A +5 | ->S +8 | A/S same-tier swap +1
 */
export function calcCard145CommandGainOnApproval(currentCmd: number): number {
  const c = Math.max(0, Math.min(100, Math.floor(currentCmd || 0)));
  if (c < 30) return 10;
  if (c < 50) return 7;
  if (c < 70) return 4;
  return 2;
}

export function applyCard145Approvals(currentCmd: number, approvalCount: number): number {
  let cmd = Math.max(0, Math.min(100, Math.floor(currentCmd ?? DEFAULT_START_COMMAND_LEVEL)));
  for (let i = 0; i < Math.max(0, Math.floor(approvalCount)); i++) {
    cmd = Math.min(100, cmd + calcCard145CommandGainOnApproval(cmd));
  }
  return cmd;
}

export function applyCard145LeagueBonus(currentCmd: number, rank: 'top8' | 'top4' | 'champion'): number {
  const gain = rank === 'champion' ? 8 : rank === 'top4' ? 5 : 3;
  return Math.min(100, Math.max(0, Math.floor(currentCmd ?? DEFAULT_START_COMMAND_LEVEL)) + gain);
}

export function applyCard145DeedBonus(currentCmd: number, upgrade: 'A' | 'S' | 'AS_swap'): number {
  const gain = upgrade === 'S' ? 8 : upgrade === 'A' ? 5 : 1;
  return Math.min(100, Math.max(0, Math.floor(currentCmd ?? DEFAULT_START_COMMAND_LEVEL)) + gain);
}

/**
 * Card partner BST tier derived from trainer's commandLevel:
 * <=28 -> iv31 (满IV) | 29~43 -> elite (510) | 44~54 -> gym (540) | 55~69 -> e4 (570) | 70~100 -> champion (600)
 */
export function getPartnerTierByCommandLevel(commandLevel: number): PartnerTier {
  const c = Math.max(0, Math.floor(commandLevel || 0));
  if (c >= 70) return 'champion';
  if (c >= 55) return 'e4';
  if (c >= 44) return 'gym';
  if (c >= 29) return 'elite';
  return 'iv31';
}

export function getPartnerTierLabelCn(tier: PartnerTier): string {
  switch (tier) {
    case 'champion': return '冠军档(600+40)';
    case 'e4': return '天王档(570+30)';
    case 'gym': return '馆主档(540+20)';
    case 'elite': return '精英档(510+10)';
    case 'iv31': return '满IV档';
    default: return '普通';
  }
}

export function getRainbowRocketPhaseByCmd(commandLevel: number): string {
  const c = Math.max(0, Math.floor(commandLevel || 0));
  if (c >= 70) return 'P2 宣战降临期';
  if (c >= 60) return 'P1 显影异动期';
  return 'P0 暗中潜伏期';
}

/**
 * Determine starting commandLevel based on Card opening identity tier:
 * - 冠军 -> 90 (Champion tier 600+40, holds 8 regional badges)
 * - 天王 -> 75 (Elite Four tier Lv.75, holds 8 regional badges)
 * - 馆主 -> 65 (Gym Leader full-power Lv.65, holds 8 regional badges)
 * - All standard starter identities (训练家/协调家/研究员/培育家/etc.) -> 15 (covers 0-badge first gym Lv.12~15)
 */
export function getStartingCommandLevelByIdentity(identityKey: string, customIdentity?: string): number {
  const full = `${identityKey || ''} ${customIdentity || ''}`.trim();
  if (/冠军/.test(full)) return 90;
  if (/天王/.test(full)) return 75;
  if (/馆主/.test(full)) return 65;
  return DEFAULT_START_COMMAND_LEVEL;
}

/** Expected rank when AI auto-generates an opening aura (standard starters strictly start at C-rank per ) */
export function getDefaultAiAuraRankByIdentity(identityKey: string, customIdentity?: string): 'C' | 'B' | 'A' | 'S' {
  const full = `${identityKey || ''} ${customIdentity || ''}`.trim();
  if (/冠军/.test(full)) return 'S';
  if (/天王|馆主/.test(full)) return 'A';
  return 'C';
}

export interface AuraRankRuleSpec {
  rank: AuraRank;
  titleCn: string;
  maxHooks: number;
  maxStatCount: number;
  maxStatMult: number;
  defaultPowerMult: number;
  maxPowerMult: number;
  effect1Rule: string;
  effect2Rule: string;
  deedScope: string;
}

/** Card Official <Pokemon_Aura> Tier Specification */
export const AURA_RANK_SPECS: Record<AuraRank, AuraRankRuleSpec> = {
  C: {
    rank: 'C',
    titleCn: 'C级 · 新星/委托',
    maxHooks: 1,
    maxStatCount: 0,
    maxStatMult: 1.0,
    defaultPowerMult: 1.2,
    maxPowerMult: 1.25,
    effect1Rule: '仅限 ① 单效果（禁止复合），强度对标 ≈ ×1.2 或单项特色触发机制',
    effect2Rule: '无 ② 能力加成（严格禁止附带常驻能力倍率）',
    deedScope: '影响少数人（Lv<35 路人/新手初始/小委托）',
  },
  B: {
    rank: 'B',
    titleCn: 'B级 · 精英/区域',
    maxHooks: 1,
    maxStatCount: 1,
    maxStatMult: 1.2,
    defaultPowerMult: 1.35,
    maxPowerMult: 1.4,
    effect1Rule: '① 单效果（禁止复合），强度对标 ≈ ×1.4',
    effect2Rule: '② 单项能力 ×1.2（或同等削弱敌方）',
    deedScope: '影响城市或区域（击败道馆、地方赛事优胜、Lv≥35 精英）',
  },
  A: {
    rank: 'A',
    titleCn: 'A级 · 馆主/天王/地区',
    maxHooks: 2,
    maxStatCount: 2,
    maxStatMult: 1.2,
    defaultPowerMult: 1.4,
    maxPowerMult: 1.45,
    effect1Rule: '① 双效果复合，强度对标 ≈ ×1.4',
    effect2Rule: '② 馆主/玩家A事迹单项 ×1.2；天王/干部两项各 ×1.2',
    deedScope: '影响整个地区（击败天王、联盟大会夺冠、粉碎反派核心）',
  },
  S: {
    rank: 'S',
    titleCn: 'S级 · 冠军/神兽/世界',
    maxHooks: 3,
    maxStatCount: 5,
    maxStatMult: 1.5,
    defaultPowerMult: 1.5,
    maxPowerMult: 1.5,
    effect1Rule: '① 三效果复合，强度对标 ≈ ×1.5',
    effect2Rule: '② 冠军/玩家S事迹全能力 ×1.2；传说神兽全能力 ×1.5',
    deedScope: '跨区域改变世界格局（击败冠军、平息神兽灾变）',
  },
};

export interface AuraHookCatalogItem {
  type: AuraHookType;
  label: string;
  trigger: string;
  effectText: string;
  defaultValue?: number;
  minRank?: AuraRank;
}

export const AURA_HOOK_CATALOG: AuraHookCatalogItem[] = [
  { type: 'contact_power_boost', label: '近身强攻增幅', trigger: '使用接触/近身攻击招式时', effectText: '威力 ×1.2（B级起可至 ×1.35）', defaultValue: 1.2 },
  { type: 'stab_power_boost', label: '本系共鸣增幅', trigger: '使用本系一致招式时', effectText: '威力 ×1.2（B级起可至 ×1.3）', defaultValue: 1.2 },
  { type: 'low_hp_power_boost', label: '逆境背水爆发', trigger: '自身 HP ≤ 50% 时', effectText: '全攻击招式威力 ×1.25（B级起可至 ×1.4）', defaultValue: 1.25 },
  { type: 'damage_multiplier_all', label: '常驻全招式增伤', trigger: '常驻全队生效', effectText: '全攻击招式伤害 ×1.15~1.2', defaultValue: 1.15 },
  { type: 'damage_reduction_flat', label: '坚韧减伤壁垒', trigger: '常驻受击时', effectText: '所受直接伤害减免 15%（×0.85）', defaultValue: 0.15 },
  { type: 'entry_atk_or_spa_up', label: '登场战意鼓舞', trigger: '宝可梦登场时', effectText: '依据较高输出项自动令物攻或特攻 +1 阶' },
  { type: 'entry_speed_x2_first_turn', label: '登场首回合极速', trigger: '宝可梦登场首回合', effectText: '该回合速度 ×2' },
  { type: 'first_hit_auto_dodge', label: '首次受击必闪', trigger: '每只宝可梦首次受攻击时', effectText: '必定落空闪避（限 1 次/只）' },
  { type: 'contact_recoil_third', label: '受接触反伤 1/3', trigger: '受到接触类招式攻击时', effectText: '反弹所受伤害的 1/3 给攻击方' },
  { type: 'end_turn_heal_8', label: '回合末续航回血', trigger: '每回合结束时', effectText: '回复 8% 最大 HP', defaultValue: 0.08 },
  { type: 'entry_sticky_web', label: '登场铺设黏黏网', trigger: '首只宝可梦登场时', effectText: '在对手场地铺设黏黏网（降换入速度）' },
  { type: 'entry_stealth_rock', label: '登场布下隐形岩', trigger: '首只宝可梦登场时', effectText: '在对手场地布下隐形岩' },
  { type: 'entry_toxic_random', label: '登场剧毒侵蚀', trigger: '宝可梦登场时', effectText: '令敌方在场宝可梦陷入剧毒', minRank: 'B' },
  { type: 'faster_bonus_hit_30', label: '高速追击 +30%', trigger: '我方速度高于对手且攻击命中时', effectText: '追加该招最终伤害 30% 的追击', defaultValue: 0.3, minRank: 'B' },
  { type: 'end_turn_team_heal_8_acc_drop', label: '族群援护回血降命中', trigger: '每回合结束时', effectText: '回复 8% HP 并令对手命中 -1 阶', minRank: 'A' },
  { type: 'entry_dragon_dance', label: '登场自动龙之舞', trigger: '宝可梦登场时', effectText: '自动提升物攻 +1 阶、速度 +1 阶', minRank: 'A' },
  { type: 'poison_toxic_and_trap', label: '毒锁封换人', trigger: '毒系攻击 / 对手剧毒时', effectText: '70% 追加剧毒，且对手剧毒时禁止换人', minRank: 'A' },
  { type: 'double_strike_60_ignore_def', label: '刚猛连击破防', trigger: '攻击命中时', effectText: '追加二连击并无视防御强化', defaultValue: 0.6, minRank: 'A' },
  { type: 'switch_freeze_30_and_ice_boost', label: '霜冻换人压制', trigger: '对手换人 / 冰系进攻时', effectText: '换入 30% 冰冻，对冰冻或低速目标冰系 ×1.4', defaultValue: 1.4, minRank: 'A' },
  { type: 'end_turn_dragon_breath_eighth', label: '回合末龙息 1/8 HP', trigger: '每回合结束时', effectText: '对敌方造成最大 HP 1/8 的压迫伤害', minRank: 'A' },
  { type: 'copy_foe_boosts_and_se_reduce_30', label: '同步强化 + 绝佳减伤', trigger: '对手强化 / 受绝佳攻击时', effectText: '复制对手能力提升，受绝佳伤害 ×0.7', minRank: 'S' },
  { type: 'damage_cap_30_percent_shield', label: '精神护盾 30% 锁伤', trigger: '单次受击时', effectText: '单次受伤不超过最大 HP 30%', defaultValue: 0.3, minRank: 'S' },
  { type: 'revive_once_50_percent', label: '时光倒流复苏', trigger: 'HP 首次归零时', effectText: '回复 50% HP 并解除异常（限 1 次）', minRank: 'S' },
  { type: 'odd_turn_priority_even_stun', label: '时空掌控奇偶律', trigger: '奇数/偶数回合', effectText: '奇数回合极速先手，偶数回合压制敌方行动', minRank: 'S' },
];

const STAT_CN_MAP: Record<BattleStatKey, string> = {
  atk: '物攻',
  def: '物防',
  spa: '特攻',
  spd: '特防',
  spe: '速度',
};

/** Infer a concrete, battle-engine-executable hook when an AI-generated aura lacks explicit hooks */
export function inferAuraHookFromText(title: string, description: string, rank: AuraRank): AuraHook {
  const txt = `${title || ''} ${description || ''}`;
  const spec = AURA_RANK_SPECS[rank] || AURA_RANK_SPECS.C;

  if (/隐形岩|撒菱|岩钉/.test(txt)) {
    return { type: 'entry_stealth_rock', label: '登场在敌场布下隐形岩' };
  }
  if (/黏黏网|粘粘网|蛛网|捕虫/.test(txt)) {
    return { type: 'entry_sticky_web', label: '登场在敌场铺下黏黏网' };
  }
  if (/闪避|落空|虚影|幽灵|幻影|鬼斯|首次被攻/.test(txt)) {
    return { type: 'first_hit_auto_dodge', label: '首次受击必定落空闪避' };
  }
  if (/反伤|反弹|荆棘|磐石|坚硬|反震/.test(txt)) {
    return { type: 'contact_recoil_third', label: '受接触招式攻击反弹 1/3 伤害' };
  }
  if (/首回合.*速|先发|疾风|迅捷|快攻|高速|极速/.test(txt)) {
    return { type: 'entry_speed_x2_first_turn', label: '登场首回合速度 ×2' };
  }
  if (/残血|逆境|绝境|背水|不屈|濒死|低血|跌破/.test(txt)) {
    const v = rank === 'C' ? 1.25 : Math.min(spec.maxPowerMult, 1.35);
    return { type: 'low_hp_power_boost', label: `HP ≤ 50% 时招式威力 ×${v}`, value: v };
  }
  if (/回复|治疗|续航|治愈|生机|鼓舞|恢复.*HP/.test(txt)) {
    return { type: 'end_turn_heal_8', label: '回合末回复 8% 最大HP', value: 0.08 };
  }
  if (/减伤|减半|护盾|壁垒|铁壁|守护|防御|耐打|韧性/.test(txt)) {
    const pct = rank === 'C' ? 0.15 : 0.2;
    return { type: 'damage_reduction_flat', label: `常驻所受直接伤害 -${Math.round(pct * 100)}%`, value: pct };
  }
  if (/直接攻击|接触|近身|强攻|冲劲|冲锋|莽撞|拳|踢|撞|突进|破阵|突破/.test(txt)) {
    const v = rank === 'C' ? 1.2 : Math.min(spec.maxPowerMult, 1.35);
    return { type: 'contact_power_boost', label: `直接/接触攻击招式威力 ×${v}`, value: v };
  }
  if (/本系|属性一致|属性共鸣|专精/.test(txt)) {
    const v = rank === 'C' ? 1.2 : Math.min(spec.maxPowerMult, 1.3);
    return { type: 'stab_power_boost', label: `本系招式威力 ×${v}`, value: v };
  }
  if (/登场.*(?:攻|特攻|斗志|气势|咆哮|威慑)|物攻\+1|特攻\+1/.test(txt)) {
    return { type: 'entry_atk_or_spa_up', label: '登场物攻/特攻（取较高项）+1阶' };
  }
  if (/剧毒|中毒|毒雾/.test(txt) && rank !== 'C') {
    return { type: 'entry_toxic_random', label: '登场令敌方陷入剧毒' };
  }
  const mult = rank === 'C' ? 1.15 : Math.min(spec.maxPowerMult, spec.defaultPowerMult);
  return { type: 'damage_multiplier_all', label: `全招式伤害 ×${mult}`, value: mult };
}

/**
 * Normalize any AuraSpec strictly to Card <Pokemon_Aura> rules:
 * - C-rank: strictly 1 hook, NO ② statMultipliers, multiplier clamped <= 1.25
 * - B-rank: 1 hook, at most 1 stat x1.2
 * - A-rank: up to 2 hooks, up to 2 stats x1.2
 * - S-rank: up to 3 hooks, up to 5 stats (1.2 or 1.5 for legendaries)
 * - Auto-infers a concrete battle hook if AI omitted structured hooks so no aura is an empty flavor text!
 */
export function normalizeAuraSpec(aura: AuraSpec): AuraSpec {
  const rank: AuraRank = aura.rank === 'C' || aura.rank === 'B' || aura.rank === 'A' || aura.rank === 'S' ? aura.rank : 'C';
  const spec = AURA_RANK_SPECS[rank];

  const cleanStats: Partial<Record<BattleStatKey, number>> = {};
  if (spec.maxStatCount > 0 && aura.statMultipliers) {
    const entries = Object.entries(aura.statMultipliers)
      .filter(([k, v]) => (['atk', 'def', 'spa', 'spd', 'spe'] as string[]).includes(k) && typeof v === 'number' && v > 1.0)
      .slice(0, spec.maxStatCount);
    for (const [k, v] of entries) {
      cleanStats[k as BattleStatKey] = Math.min(spec.maxStatMult, Math.max(1.05, Number((v as number).toFixed(2))));
    }
  }

  let hooks: AuraHook[] = Array.isArray(aura.hooks) && aura.hooks.length > 0 ? aura.hooks.map(h => ({ ...h })) : [];
  if (hooks.length === 0) {
    hooks = [inferAuraHookFromText(aura.title, aura.description, rank)];
  }
  hooks = hooks.slice(0, spec.maxHooks).map(h => {
    const cat = AURA_HOOK_CATALOG.find(c => c.type === h.type);
    const out: AuraHook = {
      type: h.type,
      label: (h.label || '').trim() || cat?.label || h.type,
      value: h.value,
    };
    if (
      h.type === 'damage_multiplier_all' ||
      h.type === 'contact_power_boost' ||
      h.type === 'low_hp_power_boost' ||
      h.type === 'stab_power_boost'
    ) {
      const rawV = typeof h.value === 'number' && h.value > 1 ? h.value : cat?.defaultValue || spec.defaultPowerMult;
      out.value = Number(Math.min(spec.maxPowerMult, Math.max(1.05, rawV)).toFixed(2));
      if (!/[×x\d]/.test(out.label)) {
        out.label = `${out.label} ×${out.value}`;
      }
    } else if (h.type === 'damage_reduction_flat') {
      const rawV = typeof h.value === 'number' && h.value > 0 && h.value < 0.5 ? h.value : rank === 'C' ? 0.15 : 0.2;
      out.value = Number(Math.min(rank === 'C' ? 0.18 : 0.3, Math.max(0.05, rawV)).toFixed(2));
    }
    return out;
  });

  return {
    ...aura,
    rank,
    title: (aura.title || '未命名气场').trim(),
    description: (aura.description || '').trim() || `① ${hooks.map(h => h.label).join('；')}`,
    statMultipliers: cleanStats,
    hooks,
  };
}

export function formatAuraBreakdown(rawAura: AuraSpec): {
  normalized: AuraSpec;
  rankMeta: AuraRankRuleSpec;
  effect1Tags: string[];
  effect2Text: string;
  hasExplicitNumbersInDesc: boolean;
} {
  const normalized = normalizeAuraSpec(rawAura);
  const rankMeta = AURA_RANK_SPECS[normalized.rank];
  const effect1Tags = normalized.hooks.map(h => {
    const cat = AURA_HOOK_CATALOG.find(c => c.type === h.type);
    if (h.type === 'contact_power_boost') return `接触/直攻招式威力 ×${h.value || 1.2}`;
    if (h.type === 'stab_power_boost') return `本系招式威力 ×${h.value || 1.2}`;
    if (h.type === 'low_hp_power_boost') return `HP≤50% 招式威力 ×${h.value || 1.25}`;
    if (h.type === 'damage_multiplier_all') return `全招式伤害 ×${h.value || 1.15}`;
    if (h.type === 'damage_reduction_flat') return `常驻减伤 ${Math.round((h.value || 0.15) * 100)}%`;
    return h.label || cat?.label || h.type;
  });

  const statEntries = Object.entries(normalized.statMultipliers || {}).filter(([, v]) => typeof v === 'number' && v > 1);
  let effect2Text = '无（C 级严格仅含 ① 单项效果）';
  if (statEntries.length === 5 && statEntries.every(([, v]) => v === statEntries[0][1])) {
    effect2Text = `全能力 ×${statEntries[0][1]}`;
  } else if (statEntries.length > 0) {
    effect2Text = statEntries.map(([k, v]) => `${STAT_CN_MAP[k as BattleStatKey] || k} ×${v}`).join('、');
  } else if (normalized.rank !== 'C') {
    effect2Text = '未配置 ② 能力加成（可编辑补充）';
  }

  const hasExplicitNumbersInDesc = /[×xX*]\s*\d|\d+\s*%|[+-]\s*\d|1\/\d|必定|免疫|封锁|铺下|布下|黏黏网|隐形岩/.test(
    normalized.description || '',
  );
  return { normalized, rankMeta, effect1Tags, effect2Text, hasExplicitNumbersInDesc };
}

/** Resolve unlocked aura list & currently active aura for a trainer (backwards-compatible + auto-normalized to spec) */
export function resolveTrainerAuras(trainer: {
  auraId?: string;
  customAura?: AuraSpec | null;
  auras?: AuraSpec[];
  activeAuraId?: string;
}): { list: AuraSpec[]; active: AuraSpec | null } {
  const list: AuraSpec[] = [];
  const seen = new Set<string>();
  const pushUnique = (a: AuraSpec | null | undefined) => {
    if (!a || !a.id) return;
    if (seen.has(a.id)) return;
    seen.add(a.id);
    list.push(normalizeAuraSpec(a));
  };
  if (Array.isArray(trainer.auras)) {
    for (const a of trainer.auras) pushUnique(a);
  }
  if (trainer.customAura) pushUnique(trainer.customAura);
  if (trainer.auraId) {
    const builtin = BUILTIN_AURAS.find(a => a.id === trainer.auraId);
    if (builtin) pushUnique(builtin);
  }
  const activeId = trainer.activeAuraId || trainer.customAura?.id || trainer.auraId || '';
  const active = list.find(a => a.id === activeId) || list[0] || null;
  return { list, active };
}

export const BOX_SLOTS_PER_PAGE = 30;

export const DEFAULT_BOX_NAMES: string[] = [
  '1号箱 · 宝可梦中心',
  '2号箱 · 研究所后院',
  '3号箱 · 生态保护区',
  '4号箱 · 预备主力',
  '5号箱 · 培育与蛋种',
  '6号箱 · 收藏与闪光',
  '7号箱',
  '8号箱',
];

export interface BattleAiDifficultySpec {
  id: BattleAiDifficulty;
  tier: number;
  label: string;
  shortLabel: string;
  color: string;
  summary: string;
}

export const BATTLE_AI_DIFFICULTY_ORDER: BattleAiDifficulty[] = [
  'wild',
  'casual',
  'tactical',
  'gym',
  'e4',
  'champion',
];

export const BATTLE_AI_DIFFICULTY_META: Record<BattleAiDifficulty, BattleAiDifficultySpec> = {
  wild: {
    id: 'wild',
    tier: 1,
    label: 'Lv.1 野生本能',
    shortLabel: 'Lv.1 野生',
    color: '#22c55e',
    summary: '凭直觉选招，偶有本能克制倾向；不主动换人、不开高级机制、不玩变化技套路。',
  },
  casual: {
    id: 'casual',
    tier: 2,
    label: 'Lv.2 新手训练家',
    shortLabel: 'Lv.2 新手',
    color: '#38bdf8',
    summary: '懂基础克制与输出，但易贪大威力、偶有失误；极少换人与强化，机制随缘触发。',
  },
  tactical: {
    id: 'tactical',
    tier: 3,
    label: 'Lv.3 精英战术',
    shortLabel: 'Lv.3 精英',
    color: '#a855f7',
    summary: '精确计算攻防真伤与特性免疫，会抓斩杀线、用异常/回复/强化，重度劣势会联防换人。',
  },
  gym: {
    id: 'gym',
    tier: 4,
    label: 'Lv.4 道馆主',
    shortLabel: 'Lv.4 馆主',
    color: '#f59e0b',
    summary: '真伤+速度线+联防评估，能针对性开启 Mega / 防守太晶 / 斩杀 Z 招式与极巨化，懂控场撒钉。',
  },
  e4: {
    id: 'e4',
    tier: 5,
    label: 'Lv.5 四天王',
    shortLabel: 'Lv.5 天王',
    color: '#f97316',
    summary: '启用 2 层 Expectiminimax 对抗推演：会预判我方最高伤反击，精准保核联防、反制强化与抢节奏。',
  },
  champion: {
    id: 'champion',
    tier: 6,
    label: 'Lv.6 冠军 / 神兽大师',
    shortLabel: 'Lv.6 冠军',
    color: '#ef4444',
    summary: '全深度 2 层博弈搜索 + 极低失误率 + 气场/护盾/多机制协同调度，全面计算斩杀与读换反制。',
  },
};

export function resolveBattleAiDifficulty(
  kind: BattleKind,
  globalMode?: BattleAiMode | null,
  explicit?: BattleAiDifficulty | null,
): BattleAiDifficulty {
  if (explicit && BATTLE_AI_DIFFICULTY_META[explicit]) return explicit;
  if (globalMode && globalMode !== 'auto' && BATTLE_AI_DIFFICULTY_META[globalMode]) return globalMode;
  switch (kind) {
    case 'wild':
      return 'wild';
    case 'trainer':
      return 'casual';
    case 'gym':
      return 'gym';
    case 'e4':
      return 'e4';
    case 'champion':
    case 'boss_legendary':
      return 'champion';
    default:
      return 'tactical';
  }
}

export const MOVE_TARGET_CN: Record<string, string> = {
  normal: '单体目标',
  any: '场上任意单体',
  self: '自身',
  adjacentAlly: '相邻队友',
  adjacentAllyOrSelf: '自身或队友',
  adjacentFoe: '相邻单体敌方',
  allAdjacentFoes: '敌方全体',
  allAdjacent: '周围全部宝可梦',
  all: '全场全部',
  allySide: '我方场地',
  allyTeam: '我方全队',
  foeSide: '敌方场地',
  allies: '我方场上全体',
  randomNormal: '随机敌方单体',
  scripted: '反击攻击者',
};

export const NAI_MODEL_OPTIONS: { id: NaiModelId; label: string; hint: string }[] = [
  { id: 'nai-diffusion-5-full', label: 'NAI Diffusion V5 Full', hint: '最新 V5 全量模型，构图、光影与自然语言理解最强' },
  { id: 'nai-diffusion-5-curated', label: 'NAI Diffusion V5 Curated', hint: 'V5 精选模型，画风干净清爽' },
  { id: 'nai-diffusion-4-5-full', label: 'NAI Diffusion V4.5 Full', hint: '成熟稳定的 V4.5 全量二次元模型，宝可梦角色还原极佳' },
  { id: 'nai-diffusion-4-5-curated', label: 'NAI Diffusion V4.5 Curated', hint: 'V4.5 精选模型，色彩明亮通透' },
  { id: 'nai-diffusion-4-full', label: 'NAI Diffusion V4 Full', hint: '经典 V4 全量模型' },
  { id: 'nai-diffusion-4-curated-preview', label: 'NAI Diffusion V4 Curated', hint: '经典 V4 精选模型' },
  { id: 'nai-diffusion-3', label: 'NAI Diffusion V3 (Anime)', hint: '经典 V3 动漫模型（支持 SMEA / DYN）' },
];

export const NAI_SAMPLER_OPTIONS: { id: NaiSamplerId; label: string }[] = [
  { id: 'k_euler_ancestral', label: 'Euler Ancestral (推荐)' },
  { id: 'k_dpmpp_2s_ancestral', label: 'DPM++ 2S Ancestral' },
  { id: 'k_dpmpp_2m_sde', label: 'DPM++ 2M SDE' },
  { id: 'k_dpmpp_2m', label: 'DPM++ 2M' },
  { id: 'k_euler', label: 'Euler' },
  { id: 'k_dpmpp_sde', label: 'DPM++ SDE' },
  { id: 'ddim_v3', label: 'DDIM v3' },
];

export const NAI_NOISE_SCHEDULE_OPTIONS: { id: NaiNoiseScheduleId; label: string }[] = [
  { id: 'karras', label: 'Karras (推荐)' },
  { id: 'native', label: 'Native' },
  { id: 'exponential', label: 'Exponential' },
  { id: 'polyexponential', label: 'Polyexponential' },
];

export const NAI_SIZE_PRESETS: { label: string; width: number; height: number }[] = [
  { label: '横屏电影插画 1216×832', width: 1216, height: 832 },
  { label: '竖屏角色立绘 832×1216', width: 832, height: 1216 },
  { label: '方形插图 1024×1024', width: 1024, height: 1024 },
  { label: '高清宽屏 1536×1024', width: 1536, height: 1024 },
  { label: '高清竖屏 1024×1536', width: 1024, height: 1536 },
  { label: '轻量横图 768×512', width: 768, height: 512 },
];

export const BUILTIN_NAI_STYLE_PRESETS: NaiStylePreset[] = [
  {
    id: 'pokemon_anime_modern',
    name: '🎬 宝可梦剧场版动画风',
    description: '高通透赛璐璐动画质感 + 剧场版丁达尔光影，最贴合宝可梦动画旅途氛围',
    positivePrefix: 'anime style, pokemon (anime), cel shading, vibrant colors, cinematic lighting, anime screenshot',
    positiveSuffix: 'best quality, very aesthetic, absurdres, detailed background, clean lineart, depth of field',
    negativePrompt: 'lowres, {bad}, error, fewer, extra, missing, worst quality, jpeg artifacts, bad quality, watermark, unfinished, displeasing, chromatic aberration, signature, extra digits, artistic error, username, scan, [abstract], blurry, bad anatomy, 3d, photorealistic',
    isBuiltin: true,
  },
  {
    id: 'sugimori_watercolor',
    name: '🎨 杉森建经典水彩手绘风',
    description: '致敬初代～三世代官方美术集的复古水彩渲染与温润手绘线条',
    positivePrefix: 'ken sugimori (style), watercolor (medium), retro artstyle, 1990s (style), soft shading, hand-drawn lineart',
    positiveSuffix: 'masterpiece, best quality, very aesthetic, warm lighting, textured paper, clean composition',
    negativePrompt: 'lowres, worst quality, bad quality, jpeg artifacts, watermark, signature, 3d render, glossy, neon, oversaturated, blurry, bad anatomy, text',
    isBuiltin: true,
  },
  {
    id: 'galgame_cinematic',
    name: '✨ 日系精绘厚涂 CG 风',
    description: '精细人物五官、柔和光晕与高完成度二次元 CG 插画质感',
    positivePrefix: 'painterly anime illustration, semi-impasto, luminous lighting, rich colors, detailed eyes, expressive face',
    positiveSuffix: 'masterpiece, best quality, amazing quality, very aesthetic, absurdres, intricate details, atmospheric perspective',
    negativePrompt: 'lowres, worst quality, bad quality, jpeg artifacts, watermark, signature, username, bad anatomy, bad hands, extra digits, fewer digits, cropped, blurry, sketch, unfinished',
    isBuiltin: true,
  },
  {
    id: 'retro_90s_cel',
    name: '📼 90 年代经典赛璐璐胶片风',
    description: '怀旧宝可梦无印/城都篇胶片颗粒、柔和暖光与手绘背景画',
    positivePrefix: '1990s (style), retro anime, cel animation, painted background, soft film grain, nostalgic atmosphere',
    positiveSuffix: 'best quality, very aesthetic, warm sunlight, classic anime composition',
    negativePrompt: 'lowres, worst quality, bad quality, 3d, cgi, modern glossy shading, watermark, signature, text, blurry, bad anatomy',
    isBuiltin: true,
  },
  {
    id: 'watercolor_storybook',
    name: '🌿 治愈绘本淡彩冒险风',
    description: '清新柔和的童话水彩绘本色调，适合日常城镇与野外生态互动',
    positivePrefix: 'storybook illustration, gentle watercolor, pastel palette, soft sunlight, whimsical atmosphere, cozy adventure',
    positiveSuffix: 'best quality, very aesthetic, detailed scenery, charming expressions, clean composition',
    negativePrompt: 'lowres, worst quality, bad quality, harsh shadows, dark horror, 3d, photorealistic, watermark, text, signature, blurry',
    isBuiltin: true,
  },
  {
    id: 'custom_blank',
    name: '📝 自由白板（粘贴自用画师串）',
    description: '清空预设画风串，方便直接粘贴你自己在 NovelAI / Chatu8 常用的画师串与负面词',
    positivePrefix: '',
    positiveSuffix: 'best quality, very aesthetic, absurdres',
    negativePrompt: 'lowres, worst quality, bad quality, jpeg artifacts, watermark, signature, bad anatomy, extra digits',
    isBuiltin: true,
  },
];

export const DEFAULT_MAIN_LLM_ILLUSTRATION_INSTRUCTION = [
  '<story_illustration_protocol>',
  '【可选剧情插图（主模型顺手生词模式已开启）】',
  '- 写完正文与常规结构块后，从本回合正文的不同段落中均匀挑选最具画面感的瞬间（共 {{最大张数}} 张），在末尾输出独立标签（严禁混入正文），并用 anchor 或 <regex> 标注对应正文句子以便精准插画排版：',
  '  单角色/简洁写法：<image_prompt caption="8~16字中文场景标题" anchor="对应正文里的一句原话" size="1216x832">英文 Danbooru 标签</image_prompt>',
  '  多角色 NAI V4/V5 进阶写法（推荐）：',
  '  <images><image><regex>对应正文里的一句原话</regex><title_styled>场景标题</title_styled><size>1216x832</size><prompts><scene_composition>人数,场景,光影,构图</scene_composition><character_1><prompt>角色1特征与动作</prompt><centers>C3</centers><uc>background characters</uc></character_1></prompts></image></images>',
  '- 提示词只写主体人物、宝可梦英文名（加 pokemon (creature)）、服装、动作、表情、景别构图与光影；不要重复写画师串或质量词（系统自动叠加用户画风预设）。',
  '</story_illustration_protocol>',
].join('\n');

export const BUILTIN_CHATU8_CONTEXT_PRESETS: Chatu8ContextPreset[] = [
  {
    id: 'pokemon_director_standard',
    name: '🎬 宝可梦多角色分镜标准预设（NAI V4/V5）',
    description: '开源内置原创模板：输出标准 <images> 多角色分镜与 5×5 网格坐标；如需自定义规则可自行编辑或在本地导入外部预设 JSON',
    isBuiltin: true,
    entries: [
      {
        id: 'std_role',
        name: '🎬 角色定位与绘图规则',
        role: 'system',
        enabled: true,
        triggerMode: 'always',
        content: [
          '{@setvar::生图数量::{{最大张数}}@}',
          '你是专精于《宝可梦》RPG 剧情插画的 NovelAI (Danbooru) 视觉导演。',
          '你的任务是阅读最新剧情正文，挑选最具画面张力的定格瞬间（共 {@getvar::生图数量@} 张），转译为精准、具象的英文 Danbooru 标签。',
          '核心规则：',
          '1. 仅输出规定 XML 标签，绝不复述原文或续写故事。',
          '2. 出镜宝可梦必须写准确官方英文名并附加 `pokemon (creature)`，补充招式特效或姿态。',
          '3. 使用 NovelAI V4/V5 权重语法 `1.2::核心元素::`（禁止使用 SD 括号权重）；不要重复堆砌画师名或质量词（系统会自动叠加用户独立选择的画风预设）。',
          '4. 尺寸推荐写入 `<size>`：单人全身竖屏 `832x1216`；双人互动/对战/大场景 `1216x832`；头像特写 `1024x1024`。',
          '5. 多角色分离：`<scene_composition>` 写通用人数/环境/天气/光影/镜头构图；`<character_1..4>` 写各角色独立外貌服装姿态、5×5 网格坐标 `<centers>`（A~E 左到右，1~5 上到下）与独立 `<uc>`（如 `background characters, fused bodies`）。',
        ].join('\n'),
      },
      {
        id: 'std_format',
        name: '📋 标准 <images> 输出模板',
        role: 'user',
        enabled: true,
        triggerMode: 'always',
        content: [
          '请严格按以下 XML 结构输出（确保所有标签完整闭合，每张图必须提供与原文逐字一致的 <regex> 挂载句用于行内插图定位）：',
          '<images>',
          '  <image>',
          '    <regex>正文中对应画面段落的一句原话</regex>',
          '    <title_styled>8~16字中文场景标题</title_styled>',
          '    <Tag_think>40~80字中文定格画面速写（角色、姿态、光影与构图）</Tag_think>',
          '    <size>1216x832</size>',
          '    <prompts>',
          '      <scene_composition>人数, 场景背景, 天气光影, 视角构图</scene_composition>',
          '      <character_1>',
          '        <prompt>角色1外貌, 服装, 动作姿势, 表情视线</prompt>',
          '        <centers>C3</centers>',
          '        <uc>background characters</uc>',
          '      </character_1>',
          '    </prompts>',
          '  </image>',
          '</images>',
        ].join('\n'),
      },
      {
        id: 'std_context',
        name: '📚 场景上下文与最新剧情正文',
        role: 'user',
        enabled: true,
        triggerMode: 'always',
        content: [
          '【当前场景与人物/宝可梦档案】',
          '{{世界书触发}}',
          '',
          '【玩家自定义外观映射】',
          '{{角色启用列表}}',
          '',
          '【前文历史参考】',
          '{{上下文}}',
          '',
          '【本层最新剧情正文】',
          '{{正文}}',
          '',
          '{{用户需求}}',
          '请严格输出完整闭合的 `<images>...</images>`（共 {@getvar::生图数量@} 张）。',
        ].join('\n'),
      },
    ],
  },
  {
    id: 'chatu8_light_json',
    name: '⚡ 轻量单图 JSON 预设（极省 Token）',
    description: '开源内置极简模板：输出单条 JSON 提示词，消耗 Token 最低、响应最快',
    isBuiltin: true,
    entries: [
      {
        id: 'lite_sys',
        name: '轻量宝可梦导演指令',
        role: 'system',
        enabled: true,
        triggerMode: 'always',
        content: [
          '你是专精于《宝可梦》RPG 剧情插画的 NovelAI (Danbooru) 提示词导演。',
          '请从最新剧情正文中挑选最具画面感的 1 个瞬间，严格只输出一个合法 JSON 对象：',
          '{"caption":"8~18字中文场景标题","orientation":"landscape|portrait|square","prompt":"纯英文逗号分隔 Danbooru tags"}',
          'prompt 必须写明人数、人物外貌服装、宝可梦英文名（带 pokemon (creature)）、动作表情、镜头景别与环境光影，不要重复加画风或质量词。',
        ].join('\n'),
      },
      {
        id: 'lite_user',
        name: '场景与正文输入',
        role: 'user',
        enabled: true,
        triggerMode: 'always',
        content: [
          '【场景元数据】',
          '{{世界书触发}}',
          '{{角色启用列表}}',
          '',
          '【前文参考】',
          '{{上下文}}',
          '',
          '【本层最新剧情正文】',
          '{{正文}}',
          '{{用户需求}}',
        ].join('\n'),
      },
    ],
  },
];

export const DEFAULT_ILLUSTRATION_PROMPT_SYSTEM = [
  '你是专精于《宝可梦》RPG 剧情插画的 NovelAI (Danbooru) 提示词导演。',
  '你的任务是阅读刚刚生成的宝可梦故事正文，挑出最具画面感、情感张力或视觉奇观的 1 个瞬间，转化为高质量英文 NovelAI 提示词。',
  '规则：',
  '1. 只输出一个合法 JSON 对象：{"caption":"8~18字中文场景标题","orientation":"landscape|portrait|square","prompt":"纯英文逗号分隔 Danbooru tags"}，不要输出任何额外解释或 Markdown 废话。',
  '2. prompt 必须准确包含：人数（如 1girl, 1boy, 2girls, no humans 等）、出镜人物的准确原作英文名/外貌发色瞳色与当前服装、出镜宝可梦的准确英文名（并带上 pokemon (creature) 标签提升还原度）、具体动作姿态、情绪表情、镜头景别（如 cowboy shot, wide shot, close-up, dynamic angle）以及当前地点背景、时间天气和光影。',
  '3. 禁止在 prompt 中堆砌画师名、画风词或 masterpiece/best quality 等质量词（系统会自动叠加用户独立选择的画风预设）。',
  '4. 若有角色外观映射表，请严格保持主角与主要角色的外貌一致。',
].join('\n');

export const DEFAULT_CHATU8_TOOL_CALL_CONFIG: Chatu8ToolCallConfig = {
  enabled: false,
  nameMode: 'dynamic',
  fixedName: '',
  prefix: 'emit_scene_',
  desc: '结构化视觉分镜与绘图标签输出工具：请通过本工具参数返回思考摘要与完整的 <images> 绘图标签内容。',
  fields: [
    {
      name: 'thought_and_context',
      description: '包含构思摘要与完整的 <images>...</images> 绘图提示词标签。',
      required: true,
      wrapTag: '',
    },
    {
      name: 'user_requirements',
      description: '简短记录当前场景生图需求摘要。',
      required: false,
      wrapTag: '',
    },
  ],
};

export const DEFAULT_CHATU8_TAIL_MESSAGES_CONFIG: Chatu8TailMessagesConfig = {
  enabled: false,
  messages: [],
};

export const DEFAULT_ILLUSTRATION_CONFIG: StoryIllustrationConfig = {
  enabled: false,
  autoGenerate: true,
  promptMode: 'separate_llm',
  maxImagesPerTurn: 2,
  placementMode: 'inline',
  mainLlmInstruction: DEFAULT_MAIN_LLM_ILLUSTRATION_INSTRUCTION,
  separateLlmMode: 'follow_main',
  separateProvider: 'openai',
  separateModel: '',
  separateBaseUrl: 'https://api.openai.com/v1',
  separateApiKey: '',
  historyDepth: 2,
  mergeAdjacentRoles: true,
  useRecommendedSize: true,
  useAiCoords: true,
  inheritMainPresetJailbreak: false,
  toolCallConfig: DEFAULT_CHATU8_TOOL_CALL_CONFIG,
  tailMessagesConfig: DEFAULT_CHATU8_TAIL_MESSAGES_CONFIG,
  promptSystemInstruction: DEFAULT_ILLUSTRATION_PROMPT_SYSTEM,
  activeContextPresetId: 'pokemon_director_standard',
  contextPresets: BUILTIN_CHATU8_CONTEXT_PRESETS,
  naiApiKey: '',
  naiBaseUrl: 'https://image.novelai.net',
  model: 'nai-diffusion-4-5-full',
  sampler: 'k_euler_ancestral',
  noiseSchedule: 'karras',
  width: 1216,
  height: 832,
  steps: 28,
  scale: 5.5,
  cfgRescale: 0,
  varietyPlus: false,
  sm: false,
  smDyn: false,
  decrisp: false,
  ucPreset: 0,
  qualityToggle: true,
  activeStyleId: 'pokemon_anime_modern',
  styles: BUILTIN_NAI_STYLE_PRESETS,
  promptReplacements: '',
};

export interface IvPotentialGrade {
  vCount: number;
  total: number;
  maxTotal: number;
  label: string;
  shortLabel: string;
  color: string;
}

/** Evaluate a Pokémon's rolled IV potential (0V~6V + total IVs) */
export function evaluateIvPotential(ivs?: {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
} | null): IvPotentialGrade {
  const vals = ivs
    ? [ivs.hp, ivs.atk, ivs.def, ivs.spa, ivs.spd, ivs.spe].map(v => Math.max(0, Math.round(Number(v) || 0)))
    : [15, 15, 15, 15, 15, 15];
  const vCount = vals.filter(v => v >= 31).length;
  const total = vals.reduce((a, b) => a + b, 0);
  if (vCount >= 6) {
    return { vCount, total, maxTotal: 186, label: '6V · 满潜天选', shortLabel: '6V 满潜', color: '#f59e0b' };
  }
  if (vCount === 5) {
    return { vCount, total, maxTotal: 186, label: '5V · 万里挑一', shortLabel: '5V 万里挑一', color: '#ec4899' };
  }
  if (vCount === 4) {
    return { vCount, total, maxTotal: 186, label: '4V · 罕见天才', shortLabel: '4V 天才', color: '#a855f7' };
  }
  if (vCount === 3 || total >= 145) {
    return { vCount, total, maxTotal: 186, label: `${vCount}V · 杰出潜力`, shortLabel: `${vCount}V 杰出`, color: '#38bdf8' };
  }
  if (vCount === 2 || total >= 115) {
    return { vCount, total, maxTotal: 186, label: `${vCount}V · 优良潜力`, shortLabel: `${vCount}V 优良`, color: '#22c55e' };
  }
  if (vCount === 1 || total >= 85) {
    return { vCount, total, maxTotal: 186, label: `${vCount}V · 崭露头角`, shortLabel: `${vCount}V 尚可`, color: '#84cc16' };
  }
  return { vCount, total, maxTotal: 186, label: '0V · 平凡潜力', shortLabel: '0V 平凡', color: '#94a3b8' };
}
