import type {
  CustomUiConfig,
  PokemonSpriteStyle,
  UiFontPreset,
  UiStyleFamily,
  UiTheme,
  UiThemeEra,
  UiThemeMode,
} from './types';

export type UiFramePattern =
  | 'none'
  | 'gb_lcd'
  | 'gb_sgb'
  | 'gbc_gear'
  | 'gba_gem'
  | 'gba_fr_warm'
  | 'gba_lg_cool'
  | 'nds_poketch'
  | 'nds_hgss'
  | 'unova_cgear'
  | '3ds_pss'
  | '3ds_alola'
  | 'switch_lgpe'
  | 'galar_stadium'
  | 'hisui_washi'
  | 'paldea_tera';

export interface ThemePalette {
  bgApp: string;
  bgPanel: string;
  bgPanelSolid: string;
  bgCard: string;
  bgCardHover: string;
  bgInput: string;
  bgSubtle: string;
  topbarBg: string;
  topbarText: string;
  topbarBorder: string;
  topbarInset: string;
  navText: string;
  navHoverBg: string;
  navActiveBg: string;
  navActiveText: string;
  borderColor: string;
  borderStrong: string;
  frameInner: string;
  shadowColor: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentStrong: string;
  accentText: string;
  secondary: string;
  gold: string;
  danger: string;
  success: string;
  purple: string;
  pokeballTop: string;
  cursorColor: string;
  tagBg: string;
  tagText: string;
  userBubbleBg: string;
  aiBubbleBg: string;
  stageBg: string;
  stagePadBg: string;
  stagePadBorder: string;
}

export interface PokemonUiThemeDef {
  id: UiTheme;
  gen: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  nameCn: string;
  shortCn: string;
  nameEn: string;
  regionCn: string;
  era: UiThemeEra;
  hardwareLabel: string;
  pattern: UiFramePattern;
  styleFamily: UiStyleFamily;
  styleFamilyLabel: string;
  architectureNote: string;
  /** Version-specific UI craft details (e.g. FireRed vs LeafGreen frame trim, cursor, tint) */
  signatureFeature: string;
  swatches: [string, string, string];
  day: ThemePalette;
  night: ThemePalette;
}

export interface UiStyleFamilyInfo {
  family: UiStyleFamily;
  label: string;
  architectureNote: string;
}

export const UI_STYLE_FAMILY_OPTIONS: { family: UiStyleFamily; label: string; genLabel: string; summary: string }[] = [
  { family: 'gb_rby', label: 'G1 红/绿/蓝/黄 · 开放式 L 框', genLabel: 'Gen 1', summary: '无封闭阴影、开放式 L 型粗黑战斗支架 + 单色像素块血条 + 四角点双黑框' },
  { family: 'gbc_gsc', label: 'G2 金/银/水晶 · 彩槽 + EXP底条', genLabel: 'Gen 2', summary: '开放式 L 型支架升级为彩色三色血条 + 贴底蓝色 EXP 槽 + 彩边双黑框' },
  { family: 'gba_rse', label: 'G3 红/蓝/绿宝石 · 丰缘双边窗', genLabel: 'Gen 3', summary: '暖米白尖尾 HUD + 嵌入式圆胶囊血槽 + 深青灰底砖红粗双边框对话窗' },
  { family: 'gba_frlg', label: 'G3 火红/叶绿 · 立体双色粗边框', genLabel: 'Gen 3', summary: '方正紧凑双细边 HUD + 双色立体斜切粗边框对话窗 + 纯白金属按钮框' },
  { family: 'nds_dp', label: 'G4 钻石/珍珠 · 浅米白斜底板', genLabel: 'Gen 4', summary: '浅米白斜切金属底座 HUD（底边深铁灰基座）+ 左右淡灰立柱白框 + 触控大按键' },
  { family: 'nds_pt', label: 'G4 白金 · 炭灰褐斜条 + 平面斜角键', genLabel: 'Gen 4', summary: '1:1 复刻白金实机：深橄榄炭灰双细边白字 HUD + 深褐铜 45° 斜切血条托底 + 左右灰褐渐变立柱白框 + 平面高光斜面 3D 触控块' },
  { family: 'nds_hgss', label: 'G4 心金/魂银 · 城都圆角大触控', genLabel: 'Gen 4', summary: '亮白斜底金属 HUD + 饱满大圆角高光掌心触控键 + 内嵌金银细线和风框' },
  { family: 'nds_bw', label: 'G5 黑/白 · 暗色磨砂窗 + 光泽键', genLabel: 'Gen 5', summary: '首次采用深炭黑半透磨砂对话窗（顶底亮灰细线）+ 金属切角 HUD + 光泽圆角键' },
  { family: 'nds_bw2', label: 'G5 黑2/白2 · 平行四边形斜切', genLabel: 'Gen 5', summary: '黑2暗金属/白2亮银斜切 HUD + 锐利斜切平行四边形导航与血槽 + 切角卡片' },
  { family: '3ds_xy', label: 'G6 X/Y · 银环镜面大椭圆玻璃', genLabel: 'Gen 6', summary: '实机银灰金属外环 + 晶莹镜面高光大椭圆/胶囊按钮 + 轻盈毛玻璃窗格' },
  { family: '3ds_oras', label: 'G6 Ω红/α蓝 · 粗黑波点拟物卡', genLabel: 'Gen 6', summary: '实机粗黑重描边 + 波点质感 + 白色外圈粗黑边饱满彩色圆弧大按键' },
  { family: '3ds_sm', label: 'G7 太阳/月亮 · 热带圆弧白边块', genLabel: 'Gen 7', summary: '明快圆弧大色块 + 粗白描边 + 活力错位波普影与圆头粗血槽' },
  { family: '3ds_usum', label: 'G7 究极日月 · 锐利钻石多边形', genLabel: 'Gen 7', summary: '区别于原版日月！改用锋利五角/六角钻石切角多边形 + 发光亮白粗描边' },
  { family: 'switch_lgpe', label: 'G7 Let\'s Go · 柔和白绿渐层贴纸', genLabel: 'Gen 7', summary: '纯白圆角对话窗向右柔和过渡淡彩柔光 + 极简无黑边圆润药丸贴纸键' },
  { family: 'switch_swsh', label: 'G8 剑/盾 · 左斜切纯白广播条', genLabel: 'Gen 8', summary: '左端 25° 斜切纯白体育转播 HUD + 底紧贴纤细亮血条 + 右上斜切撞色角标' },
  { family: 'switch_bdsp', label: 'G8 晶灿钻/明亮珠 · 高清玻璃复刻', genLabel: 'Gen 8', summary: 'ILCA 高清复刻：保留 Gen 4 圆角双边框并升级为 Switch 柔和镜面玻璃质感' },
  { family: 'switch_pla', label: 'G8 传说阿尔宙斯 · 洗翠墨韵和纸', genLabel: 'Gen 8', summary: '半透蓝黑弧形托底极简 HUD + 衬线宋体和纸宣纸金线八角卷轴 + 朱砂印章高亮' },
  { family: 'switch_sv', label: 'G9 朱/紫 · 开放世界无框浮空', genLabel: 'Gen 9', summary: '彻底去框的极简浮空半透 HUD + 6px 无描边矢量血条 + 学院双细线 + 太晶菱形' },
];

export const UI_PATTERN_OPTIONS: { value: UiFramePattern; label: string }[] = [
  { value: 'none', label: '纯净无底纹' },
  { value: 'gb_lcd', label: 'G1 DMG 液晶像素网点' },
  { value: 'gb_sgb', label: 'G1/SGB 横向复古扫线' },
  { value: 'gbc_gear', label: 'G2 GBC 细斜格纹' },
  { value: 'gba_gem', label: 'G3 丰缘横竖微织纹' },
  { value: 'gba_fr_warm', label: 'G3 火红暖橙菱格' },
  { value: 'gba_lg_cool', label: 'G3 叶绿青翠菱格' },
  { value: 'nds_poketch', label: 'G4 宝可表/白金斜细纹' },
  { value: 'nds_hgss', label: 'G4 心金魂银和风点纹' },
  { value: 'unova_cgear', label: 'G5 合众 C-Gear 蜂窝' },
  { value: '3ds_pss', label: 'G6 3DS 柔和玻璃光' },
  { value: '3ds_alola', label: 'G7 阿罗拉明朗渐变' },
  { value: 'switch_lgpe', label: 'G7 LGPE 轻柔奶油渐变' },
  { value: 'galar_stadium', label: 'G8 伽勒尔竞技场斜带' },
  { value: 'hisui_washi', label: 'G8 洗翠和纸纤维点纹' },
  { value: 'paldea_tera', label: 'G9 帕底亚太晶棱面暗纹' },
];

export const UI_STYLE_FAMILY_MAP: Record<UiTheme, UiStyleFamilyInfo> = {
  // Gen 1: Structurally identical Game Boy UI (open L-bracket battle HUD, monochrome solid bar, corner dot frames)
  g1_red: { family: 'gb_rby', label: 'GB 初代开放式 L 框', architectureNote: '初代四版实机 UI 结构完全一致：开放式 L 型粗黑战斗支架 + 单色像素块血条 + 四角点双黑框（本版为 SGB 暖红染色）。' },
  g1_green: { family: 'gb_rby', label: 'GB 初代开放式 L 框', architectureNote: '初代四版实机 UI 结构完全一致：开放式 L 型粗黑战斗支架 + 单色像素块血条 + 四角点双黑框（本版还原日版 DMG 豆绿液晶屏）。' },
  g1_blue: { family: 'gb_rby', label: 'GB 初代开放式 L 框', architectureNote: '初代四版实机 UI 结构完全一致：开放式 L 型粗黑战斗支架 + 单色像素块血条 + 四角点双黑框（本版为 SGB 海蓝染色）。' },
  g1_yellow: { family: 'gb_rby', label: 'GB 初代开放式 L 框', architectureNote: '初代四版实机 UI 结构完全一致：开放式 L 型粗黑战斗支架 + 单色像素块血条 + 四角点双黑框（本版为皮卡丘 GBC 强化暖黄染色）。' },
  // Gen 2: Open L-bracket upgraded with colored HP & blue bottom EXP bar
  g2_gold: { family: 'gbc_gsc', label: 'GBC 彩槽 L 框 + EXP底条', architectureNote: '实机保留开放式 L 型黑框，首次升级为彩色三色 HP 槽与紧贴底缘的蓝色 EXP 经验条，搭配彩边双黑框。' },
  g2_silver: { family: 'gbc_gsc', label: 'GBC 彩槽 L 框 + EXP底条', architectureNote: '开放式 L 型支架 + 彩色三色 HP 槽 + 紧贴底缘蓝色 EXP 细条；冷月银双黑框与城都昼夜色温层次。' },
  g2_crystal: { family: 'gbc_gsc', label: 'GBC 水晶冰蓝彩框', architectureNote: '水晶版专属冰晶蓝青双黑框 + 彩色 HP 槽与底部青蓝 EXP 槽，较金银更通透细腻。' },
  // Gen 3 RSE vs FRLG: Authentic screenshots show huge differences!
  g3_ruby: { family: 'gba_rse', label: 'GBA 丰缘双边对话窗', architectureNote: '实机还原丰缘：暖米白尖尾 HUD + 深灰圆胶囊血槽 + 经典深青灰底/砖红双层粗边框战斗对话窗。' },
  g3_sapphire: { family: 'gba_rse', label: 'GBA 丰缘双边对话窗', architectureNote: '丰缘暖米白尖尾 HUD + 深灰圆胶囊血槽 + 深海蓝白 PokéNav 圆角金属窗格。' },
  g3_emerald: { family: 'gba_rse', label: 'GBA 绿宝石开拓区窗格', architectureNote: '沿用丰缘尖尾胶囊 HUD 与圆角双边对话窗，融合开拓区翠绿边框与更清晰字距。' },
  g3_firered: { family: 'gba_frlg', label: 'GBA FRLG 立体双色边框', architectureNote: '实机区别于 RSE！紧凑方正双细边米黄 HUD + 双色立体斜切粗边框对话窗 + 纯白圆角金属指令框（火红暖赤红系）。' },
  g3_leafgreen: { family: 'gba_frlg', label: 'GBA FRLG 立体双色边框', architectureNote: '紧凑方正双细边米黄 HUD + 双色立体斜切粗边框对话窗 + 纯白圆角金属指令框（叶绿清翠绿系）。' },
  // Gen 4 DP vs Platinum (1:1 user screenshot!) vs HGSS
  g4_diamond: { family: 'nds_dp', label: 'NDS 珍钻浅米白斜底板', architectureNote: '实机珍钻风格：浅米白斜切金属 HUD（底边深铁灰斜基座）+ 左右淡灰竖边白对话窗 + 下屏圆角触控大按键。' },
  g4_pearl: { family: 'nds_dp', label: 'NDS 珍钻浅米白斜底板', architectureNote: '浅米白斜切金属 HUD（底边深铁灰斜基座）+ 珍珠粉紫宝可表边框 + 下屏圆角触控大按键。' },
  g4_platinum: { family: 'nds_pt', label: 'NDS 白金炭灰褐斜条', architectureNote: '1:1 复刻白金真机截图：深橄榄炭灰双细边白字 HUD + 招牌深褐铜 45° 斜切血条托底 + 左右灰褐渐变立柱白框 + 平面高光斜面 3D 四色触控块！' },
  g4_heartgold: { family: 'nds_hgss', label: 'NDS 心金魂银大触控', architectureNote: '弃用宝可表改为全触控和风大按钮！亮白斜底金属 HUD + 饱满大圆角高光掌心触控键 + 金丝细框。' },
  g4_soulsilver: { family: 'nds_hgss', label: 'NDS 心金魂银大触控', architectureNote: '全触控饱满圆角高光大按键 + 亮白斜底金属 HUD + 冷银双线内框。' },
  // Gen 5 BW vs BW2
  g5_black: { family: 'nds_bw', label: 'NDS 黑白暗色磨砂窗', architectureNote: '实机首次采用深炭黑磨砂半透对话窗（顶底亮灰细高光线）+ 金属切角 HUD + 光泽圆角玻璃按键。' },
  g5_white: { family: 'nds_bw', label: 'NDS 黑白暗色磨砂窗', architectureNote: '深炭磨砂半透战斗对话窗与清白瓷面卡片混搭 + 光泽圆角金属键 + C-Gear 蜂窝底纹。' },
  g5_black2: { family: 'nds_bw2', label: 'NDS 黑2/白2 平行斜切', architectureNote: 'BW2 几何大改！全站采用平行四边形斜切导航/血槽 + 暗黑金属冰电赛博切线。' },
  g5_white2: { family: 'nds_bw2', label: 'NDS 黑2/白2 平行斜切', architectureNote: 'BW2 平行四边形斜切导航/血槽 + 圣洁亮银金属与炽焰绯红切线。' },
  // Gen 6 XY vs ORAS (Real screenshots!)
  g6_x: { family: '3ds_xy', label: '3DS XY 银环镜面椭圆', architectureNote: '实机 XY 风格：银灰金属环包裹的晶莹镜面高光大椭圆/胶囊按钮 + 轻薄毛玻璃圆角窗格与纤细血槽。' },
  g6_y: { family: '3ds_xy', label: '3DS XY 银环镜面椭圆', architectureNote: '银灰金属环镜面大椭圆玻璃胶囊按钮 + 细腻绯红毛玻璃窗格与清爽留白。' },
  g6_omegaruby: { family: '3ds_oras', label: '3DS ORAS 粗黑波点卡', architectureNote: '实机彻底区别于 XY！粗黑重描边 + 波点动感纹理 + 白色外圈粗黑边饱满彩色圆弧大按键。' },
  g6_alphasapphire: { family: '3ds_oras', label: '3DS ORAS 粗黑波点卡', architectureNote: '粗黑重描边波点冒险风 + 白色外圈粗黑边饱满圆弧海洋蓝大按键。' },
  // Gen 7 SM vs USUM (Real screenshots show rounded arcs vs sharp polygons!) vs LGPE
  g7_sun: { family: '3ds_sm', label: '3DS 日月圆弧白边块', architectureNote: '实机日月风格：明快热带圆弧大色块 + 醒目纯白描边 + 活力错位波普投影与圆头粗血槽。' },
  g7_moon: { family: '3ds_sm', label: '3DS 日月圆弧白边块', architectureNote: '星月明快圆弧大色块 + 纯白描边 + 活力波普错位投影与圆头粗血槽。' },
  g7_ultrasun: { family: '3ds_usum', label: '3DS 究极锐利多边形', architectureNote: '实机区别于原版日月！把圆弧块改造成锋利五角/六角钻石切角多边形 + 发光亮白粗边框 + 炽金虹彩！' },
  g7_ultramoon: { family: '3ds_usum', label: '3DS 究极锐利多边形', architectureNote: '实机区别于原版月亮！锋利五角/六角钻石切角多边形 + 发光亮白粗边框 + 深空霓虹紫青撞色！' },
  g7_lgp: { family: 'switch_lgpe', label: 'NS LGPE 柔光渐层贴纸', architectureNote: '实机 Let\'s Go 风格：纯白圆角对话窗向右柔和过渡淡彩柔光 + 无黑边软萌大圆角药丸贴纸按键。' },
  g7_lge: { family: 'switch_lgpe', label: 'NS LGPE 柔光渐层贴纸', architectureNote: '纯白圆角窗向右柔和过渡暖焦糖柔光 + 极简无黑边圆润药丸贴纸按键。' },
  // Gen 8 SwSh vs BDSP vs Legends Arceus (Real screenshots!)
  g8_sword: { family: 'switch_swsh', label: 'NS 剑盾斜切广播条', architectureNote: '实机剑盾：左端 25° 斜切纯白电视转播式浮动 HUD + 底紧贴鲜亮细血条 + 右上斜切撞色角标与左侧推进招式条。' },
  g8_shield: { family: 'switch_swsh', label: 'NS 剑盾斜切广播条', architectureNote: '左端 25° 斜切纯白体育广播 HUD + 底紧贴鲜亮细血条 + 极巨品红/青蓝斜切角标。' },
  g8_bd: { family: 'switch_bdsp', label: 'NS BDSP 高清玻璃复刻', architectureNote: 'ILCA 高清复刻：保留 Gen 4 圆角双边框并升级为 Switch 柔和通透镜面玻璃质感。' },
  g8_sp: { family: 'switch_bdsp', label: 'NS BDSP 高清玻璃复刻', architectureNote: '高清复刻 Gen 4 圆角双边框，搭配樱珠通透镜面玻璃柔光。' },
  g8_pla: { family: 'switch_pla', label: 'NS 洗翠墨韵和纸', architectureNote: '实机阿尔宙斯：半透明蓝黑弧形托底极简 HUD + 典雅衬线宋体和纸八角金线卷轴 + 朱砂红印高亮！' },
  // Gen 9 SV (Real screenshot!)
  g9_scarlet: { family: 'switch_sv', label: 'NS 朱紫无框浮空太晶', architectureNote: '实机朱紫：彻底去框的开放世界浮空半透 HUD + 6px 无描边矢量血条 + 橘子学院双细线 + 悬停太晶菱形 ◆。' },
  g9_violet: { family: 'switch_sv', label: 'NS 朱紫无框浮空太晶', architectureNote: '实机朱紫：彻底去框的开放世界浮空半透 HUD + 6px 无描边矢量血条 + 葡萄学院双细线 + 悬停太晶菱形 ◆。' },
};

export interface GenerationMeta {
  gen: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  title: string;
  subtitle: string;
  hardware: string;
}

export const GENERATION_META: GenerationMeta[] = [
  { gen: 1, title: '第一世代 · 关都', subtitle: '红 / 绿 / 蓝 / 黄', hardware: 'Game Boy / Super Game Boy' },
  { gen: 2, title: '第二世代 · 城都', subtitle: '金 / 银 / 水晶', hardware: 'Game Boy Color 宝可梦齿轮' },
  { gen: 3, title: '第三世代 · 丰缘 & 关都复刻', subtitle: '红宝石 / 蓝宝石 / 绿宝石 / 火红 / 叶绿', hardware: 'Game Boy Advance 16-bit 双线窗格' },
  { gen: 4, title: '第四世代 · 神奥 & 城都复刻', subtitle: '钻石 / 珍珠 / 白金 / 心金 / 魂银', hardware: 'Nintendo DS 宝可表 / 双屏触控' },
  { gen: 5, title: '第五世代 · 合众', subtitle: '黑 / 白 / 黑2 / 白2', hardware: 'Nintendo DS C-Gear 斜切科技' },
  { gen: 6, title: '第六世代 · 卡洛斯 & 丰缘复刻', subtitle: 'X / Y / 欧米伽红宝石 / 阿尔法蓝宝石', hardware: 'Nintendo 3DS PSS 优雅玻璃圆角' },
  { gen: 7, title: '第七世代 · 阿罗拉 & LGPE', subtitle: '太阳 / 月亮 / 究极之日 / 究极之月 / Let\'s Go', hardware: '3DS 洛托姆图鉴 / Switch 轻萌贴纸' },
  { gen: 8, title: '第八世代 · 伽勒尔 & 洗翠', subtitle: '剑 / 盾 / 晶灿钻石 / 明亮珍珠 / 传说 阿尔宙斯', hardware: 'Switch 竞技场撞色 / 洗翠和纸墨韵' },
  { gen: 9, title: '第九世代 · 帕底亚', subtitle: '朱 / 紫', hardware: 'Switch 学院徽章 × 太晶棱镜' },
];

interface PaletteSeed {
  // Day palette core
  dayBgApp: string;
  dayPanel: string;
  dayCard: string;
  dayCardHover: string;
  dayInput?: string;
  daySubtle?: string;
  dayTopbarBg: string;
  dayTopbarText?: string;
  dayTopbarInset: string;
  dayNavText?: string;
  dayNavActiveBg?: string;
  dayNavActiveText?: string;
  dayBorder: string;
  dayBorderStrong: string;
  dayFrameInner: string;
  dayShadow: string;
  dayText: string;
  dayTextSub: string;
  dayTextMuted: string;
  dayAccent: string;
  dayAccentStrong: string;
  dayAccentText?: string;
  daySecondary: string;
  dayTagBg: string;
  dayTagText?: string;
  dayUserBubble: string;
  dayAiBubble?: string;
  dayStageSkyTop: string;
  dayStageSkyBot: string;
  dayStageGroundTop: string;
  dayStageGroundBot: string;
  dayPadBg: string;
  dayPadBorder: string;
  pokeballTop: string;
  dayCursor?: string;

  // Night palette core
  nightBgApp: string;
  nightPanel: string;
  nightPanelSolid: string;
  nightCard: string;
  nightCardHover: string;
  nightInput?: string;
  nightSubtle?: string;
  nightTopbarBg: string;
  nightTopbarText?: string;
  nightTopbarInset: string;
  nightNavText?: string;
  nightNavActiveBg?: string;
  nightNavActiveText?: string;
  nightBorder: string;
  nightBorderStrong: string;
  nightFrameInner: string;
  nightShadow: string;
  nightText?: string;
  nightTextSub?: string;
  nightTextMuted?: string;
  nightAccent: string;
  nightAccentStrong: string;
  nightAccentText?: string;
  nightSecondary: string;
  nightTagBg: string;
  nightTagText?: string;
  nightUserBubble: string;
  nightAiBubble?: string;
  nightStageSkyTop: string;
  nightStageSkyBot: string;
  nightStageGroundTop: string;
  nightStageGroundBot: string;
  nightPadBg: string;
  nightPadBorder: string;
  nightCursor?: string;
}

function makeDualPalettes(era: UiThemeEra, s: PaletteSeed): { day: ThemePalette; night: ThemePalette } {
  const retro = isRetroEra(era);
  const dayStageBg = retro
    ? `linear-gradient(180deg, ${s.dayStageSkyTop} 0%, ${s.dayStageSkyBot} 45%, ${s.dayStageGroundTop} 45%, ${s.dayStageGroundBot} 100%)`
    : `linear-gradient(180deg, ${s.dayStageSkyTop} 0%, ${s.dayStageSkyBot} 48%, ${s.dayStageGroundTop} 52%, ${s.dayStageGroundBot} 100%)`;
  const nightStageBg = retro
    ? `linear-gradient(180deg, ${s.nightStageSkyTop} 0%, ${s.nightStageSkyBot} 45%, ${s.nightStageGroundTop} 45%, ${s.nightStageGroundBot} 100%)`
    : `linear-gradient(180deg, ${s.nightStageSkyTop} 0%, ${s.nightStageSkyBot} 48%, ${s.nightStageGroundTop} 52%, ${s.nightStageGroundBot} 100%)`;

  const day: ThemePalette = {
    bgApp: s.dayBgApp,
    bgPanel: s.dayPanel,
    bgPanelSolid: s.dayPanel,
    bgCard: s.dayCard,
    bgCardHover: s.dayCardHover,
    bgInput: s.dayInput || '#ffffff',
    bgSubtle: s.daySubtle || s.dayCardHover,
    topbarBg: s.dayTopbarBg,
    topbarText: s.dayTopbarText || '#ffffff',
    topbarBorder: s.dayBorderStrong,
    topbarInset: s.dayTopbarInset,
    navText: s.dayNavText || 'rgba(255,255,255,0.88)',
    navHoverBg: s.dayTopbarText && s.dayTopbarText !== '#ffffff' ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.18)',
    navActiveBg: s.dayNavActiveBg || s.dayCard,
    navActiveText: s.dayNavActiveText || s.dayText,
    borderColor: s.dayBorder,
    borderStrong: s.dayBorderStrong,
    frameInner: s.dayFrameInner,
    shadowColor: s.dayShadow,
    textPrimary: s.dayText,
    textSecondary: s.dayTextSub,
    textMuted: s.dayTextMuted,
    accent: s.dayAccent,
    accentStrong: s.dayAccentStrong,
    accentText: s.dayAccentText || '#ffffff',
    secondary: s.daySecondary,
    gold: '#d98a00',
    danger: '#dc2626',
    success: '#16a34a',
    purple: '#7c3aed',
    pokeballTop: s.pokeballTop,
    cursorColor: s.dayCursor || s.dayAccent,
    tagBg: s.dayTagBg,
    tagText: s.dayTagText || s.dayText,
    userBubbleBg: s.dayUserBubble,
    aiBubbleBg: s.dayAiBubble || s.dayCard,
    stageBg: dayStageBg,
    stagePadBg: s.dayPadBg,
    stagePadBorder: s.dayPadBorder,
  };

  const night: ThemePalette = {
    bgApp: s.nightBgApp,
    bgPanel: s.nightPanel,
    bgPanelSolid: s.nightPanelSolid,
    bgCard: s.nightCard,
    bgCardHover: s.nightCardHover,
    bgInput: s.nightInput || s.nightPanelSolid,
    bgSubtle: s.nightSubtle || s.nightCardHover,
    topbarBg: s.nightTopbarBg,
    topbarText: s.nightTopbarText || '#f8fafc',
    topbarBorder: s.nightBorderStrong,
    topbarInset: s.nightTopbarInset,
    navText: s.nightNavText || '#cbd5e1',
    navHoverBg: 'rgba(255,255,255,0.1)',
    navActiveBg: s.nightNavActiveBg || s.nightCardHover,
    navActiveText: s.nightNavActiveText || s.nightAccent,
    borderColor: s.nightBorder,
    borderStrong: s.nightBorderStrong,
    frameInner: s.nightFrameInner,
    shadowColor: s.nightShadow,
    textPrimary: s.nightText || '#f1f5f9',
    textSecondary: s.nightTextSub || '#a6b4c8',
    textMuted: s.nightTextMuted || '#73839b',
    accent: s.nightAccent,
    accentStrong: s.nightAccentStrong,
    accentText: s.nightAccentText || '#06111c',
    secondary: s.nightSecondary,
    gold: '#fbbf24',
    danger: '#fb7185',
    success: '#34d399',
    purple: '#c084fc',
    pokeballTop: s.pokeballTop,
    cursorColor: s.nightCursor || s.nightAccent,
    tagBg: s.nightTagBg,
    tagText: s.nightTagText || s.nightAccent,
    userBubbleBg: s.nightUserBubble,
    aiBubbleBg: s.nightAiBubble || s.nightCard,
    stageBg: nightStageBg,
    stagePadBg: s.nightPadBg,
    stagePadBorder: s.nightPadBorder,
  };

  return { day, night };
}

export function isRetroEra(era: UiThemeEra): boolean {
  return era === 'gb' || era === 'gbc' || era === 'gba' || era === 'nds';
}

const RAW_POKEMON_UI_THEMES: Omit<PokemonUiThemeDef, 'styleFamily' | 'styleFamilyLabel' | 'architectureNote'>[] = [
  // =========================================================================
  // GEN 1 · 关都（Game Boy / Super Game Boy 点阵时代）
  // =========================================================================
  {
    id: 'g1_red',
    gen: 1,
    nameCn: '宝可梦 红',
    shortCn: '红',
    nameEn: 'Pokémon Red',
    regionCn: '关都',
    era: 'gb',
    hardwareLabel: 'GB / SGB',
    pattern: 'gb_sgb',
    signatureFeature: 'Super Game Boy 赤红染色框 · 暖灰点阵纸底 · 喷火龙赤红顶栏与经典黑边',
    swatches: ['#c83228', '#f4ece4', '#261818'],
    ...makeDualPalettes('gb', {
      dayBgApp: '#3c2626',
      dayPanel: '#f2e8df',
      dayCard: '#fcf7f1',
      dayCardHover: '#f5dfd8',
      dayTopbarBg: '#c83228',
      dayTopbarInset: '#8d1e17',
      dayBorder: '#3a2220',
      dayBorderStrong: '#1a0e0d',
      dayFrameInner: '#e4b7ae',
      dayShadow: '#1a0e0d',
      dayText: '#231312',
      dayTextSub: '#5a3d3a',
      dayTextMuted: '#7f625e',
      dayAccent: '#c83228',
      dayAccentStrong: '#961f18',
      daySecondary: '#e87a30',
      dayTagBg: '#f3d5ce',
      dayUserBubble: '#fde2d8',
      dayStageSkyTop: '#f5d2c4',
      dayStageSkyBot: '#fae9e0',
      dayStageGroundTop: '#d7a189',
      dayStageGroundBot: '#b67d66',
      dayPadBg: '#c58b73',
      dayPadBorder: '#5d3224',
      pokeballTop: '#d93829',
      nightBgApp: '#160d0e',
      nightPanel: '#221517',
      nightPanelSolid: '#221517',
      nightCard: '#2d1b1e',
      nightCardHover: '#3d2428',
      nightTopbarBg: '#5e1a18',
      nightTopbarInset: '#390d0c',
      nightBorder: '#6e3838',
      nightBorderStrong: '#e05b52',
      nightFrameInner: '#4c2629',
      nightShadow: '#090405',
      nightAccent: '#ff7066',
      nightAccentStrong: '#dc3d34',
      nightSecondary: '#fb923c',
      nightTagBg: '#462225',
      nightUserBubble: '#472125',
      nightStageSkyTop: '#241016',
      nightStageSkyBot: '#3d1c22',
      nightStageGroundTop: '#4a2926',
      nightStageGroundBot: '#2f1816',
      nightPadBg: '#5e322e',
      nightPadBorder: '#a84a42',
    }),
  },
  {
    id: 'g1_green',
    gen: 1,
    nameCn: '宝可梦 绿',
    shortCn: '绿',
    nameEn: 'Pokémon Green (JP)',
    regionCn: '关都',
    era: 'gb',
    hardwareLabel: 'DMG 经典绿屏',
    pattern: 'gb_lcd',
    signatureFeature: '初代 DMG 经典豆绿液晶屏底色 · 深橄榄像素墨字 · 妙蛙花苔绿复古框',
    swatches: ['#3b6e38', '#cadc9f', '#0f380f'],
    ...makeDualPalettes('gb', {
      dayBgApp: '#304426',
      dayPanel: '#c7d99b',
      dayCard: '#d9e8b5',
      dayCardHover: '#b8ce86',
      dayInput: '#e5f0c8',
      dayTopbarBg: '#306230',
      dayTopbarInset: '#1e421e',
      dayBorder: '#2a4d24',
      dayBorderStrong: '#0f380f',
      dayFrameInner: '#9bbc0f',
      dayShadow: '#0f380f',
      dayText: '#0f380f',
      dayTextSub: '#2c5425',
      dayTextMuted: '#4c7042',
      dayAccent: '#2b6b2b',
      dayAccentStrong: '#1c4d1c',
      daySecondary: '#6b9b2d',
      dayTagBg: '#b3c980',
      dayUserBubble: '#c0d891',
      dayStageSkyTop: '#d7e8a8',
      dayStageSkyBot: '#c1d98c',
      dayStageGroundTop: '#8bac0f',
      dayStageGroundBot: '#5e7e18',
      dayPadBg: '#7a9d1b',
      dayPadBorder: '#1f4419',
      pokeballTop: '#3e8a42',
      nightBgApp: '#0c160d',
      nightPanel: '#132315',
      nightPanelSolid: '#132315',
      nightCard: '#192e1c',
      nightCardHover: '#233f27',
      nightTopbarBg: '#1e4422',
      nightTopbarInset: '#0f2712',
      nightBorder: '#3b6d3c',
      nightBorderStrong: '#84cc16',
      nightFrameInner: '#284a2a',
      nightShadow: '#050b06',
      nightText: '#d9f2b8',
      nightTextSub: '#9ec488',
      nightTextMuted: '#6d8f61',
      nightAccent: '#9ae63d',
      nightAccentStrong: '#65a30d',
      nightSecondary: '#4ade80',
      nightTagBg: '#234224',
      nightUserBubble: '#223e24',
      nightStageSkyTop: '#0d1e12',
      nightStageSkyBot: '#18331e',
      nightStageGroundTop: '#244a26',
      nightStageGroundBot: '#152d17',
      nightPadBg: '#2f612f',
      nightPadBorder: '#65a30d',
    }),
  },
  {
    id: 'g1_blue',
    gen: 1,
    nameCn: '宝可梦 蓝',
    shortCn: '蓝',
    nameEn: 'Pokémon Blue',
    regionCn: '关都',
    era: 'gb',
    hardwareLabel: 'GB / SGB',
    pattern: 'gb_sgb',
    signatureFeature: 'Super Game Boy 海蓝染色框 · 清爽微青纸面 · 水箭龟湛蓝顶栏',
    swatches: ['#2563b8', '#e6eff8', '#142038'],
    ...makeDualPalettes('gb', {
      dayBgApp: '#1f2e45',
      dayPanel: '#e5eef7',
      dayCard: '#f4f8fc',
      dayCardHover: '#d7e6f6',
      dayTopbarBg: '#2563b8',
      dayTopbarInset: '#18417c',
      dayBorder: '#243a59',
      dayBorderStrong: '#101d30',
      dayFrameInner: '#adc8e8',
      dayShadow: '#101d30',
      dayText: '#111e33',
      dayTextSub: '#3a5170',
      dayTextMuted: '#5f7696',
      dayAccent: '#2563b8',
      dayAccentStrong: '#1a498a',
      daySecondary: '#0ea5e9',
      dayTagBg: '#d2e4f8',
      dayUserBubble: '#d6e9ff',
      dayStageSkyTop: '#bcd9f8',
      dayStageSkyBot: '#e3f0fd',
      dayStageGroundTop: '#7cb19f',
      dayStageGroundBot: '#598d7c',
      dayPadBg: '#6ba392',
      dayPadBorder: '#244b43',
      pokeballTop: '#2b73d2',
      nightBgApp: '#0b1220',
      nightPanel: '#121d31',
      nightPanelSolid: '#121d31',
      nightCard: '#192740',
      nightCardHover: '#223456',
      nightTopbarBg: '#193b70',
      nightTopbarInset: '#0f2447',
      nightBorder: '#345385',
      nightBorderStrong: '#60a5fa',
      nightFrameInner: '#243a61',
      nightShadow: '#050810',
      nightAccent: '#60a5fa',
      nightAccentStrong: '#2563eb',
      nightSecondary: '#38bdf8',
      nightTagBg: '#1e3559',
      nightUserBubble: '#1b355e',
      nightStageSkyTop: '#0b1830',
      nightStageSkyBot: '#172e54',
      nightStageGroundTop: '#1d3c47',
      nightStageGroundBot: '#12262e',
      nightPadBg: '#255261',
      nightPadBorder: '#60a5fa',
    }),
  },
  {
    id: 'g1_yellow',
    gen: 1,
    nameCn: '宝可梦 皮卡丘（黄）',
    shortCn: '黄',
    nameEn: 'Pokémon Yellow',
    regionCn: '关都',
    era: 'gb',
    hardwareLabel: 'GBC 强化染色',
    pattern: 'gb_sgb',
    signatureFeature: '皮卡丘电击金黄顶栏 · 暖奶油画布 · 脸颊朱红点缀与高饱和电气光标',
    swatches: ['#e6b400', '#fff8d6', '#d6332c'],
    ...makeDualPalettes('gb', {
      dayBgApp: '#3b331b',
      dayPanel: '#faf1cc',
      dayCard: '#fffbeb',
      dayCardHover: '#faeaad',
      dayTopbarBg: '#e0ab00',
      dayTopbarText: '#1c1504',
      dayTopbarInset: '#a87d00',
      dayNavText: '#332506',
      dayNavActiveBg: '#1c1504',
      dayNavActiveText: '#ffe047',
      dayBorder: '#473812',
      dayBorderStrong: '#1c1504',
      dayFrameInner: '#f0cf62',
      dayShadow: '#1c1504',
      dayText: '#221906',
      dayTextSub: '#59481d',
      dayTextMuted: '#806d3d',
      dayAccent: '#d6332c',
      dayAccentStrong: '#a6201a',
      daySecondary: '#eab308',
      dayTagBg: '#fae598',
      dayUserBubble: '#fff0ad',
      dayStageSkyTop: '#bce6ff',
      dayStageSkyBot: '#fff5c2',
      dayStageGroundTop: '#9bd159',
      dayStageGroundBot: '#6fa836',
      dayPadBg: '#83bf44',
      dayPadBorder: '#3c6118',
      pokeballTop: '#eab308',
      dayCursor: '#d6332c',
      nightBgApp: '#17140a',
      nightPanel: '#221d0f',
      nightPanelSolid: '#221d0f',
      nightCard: '#2e2714',
      nightCardHover: '#3f351b',
      nightTopbarBg: '#5c4608',
      nightTopbarInset: '#3a2b04',
      nightBorder: '#6e561d',
      nightBorderStrong: '#facc15',
      nightFrameInner: '#4b3b14',
      nightShadow: '#080602',
      nightAccent: '#fde047',
      nightAccentStrong: '#ca8a04',
      nightSecondary: '#f87171',
      nightTagBg: '#473912',
      nightUserBubble: '#473811',
      nightStageSkyTop: '#1c1a0e',
      nightStageSkyBot: '#362e14',
      nightStageGroundTop: '#2c3d1e',
      nightStageGroundBot: '#1b2612',
      nightPadBg: '#3e5428',
      nightPadBorder: '#facc15',
    }),
  },

  // =========================================================================
  // GEN 2 · 城都（Game Boy Color 昼夜系统鼻祖）
  // =========================================================================
  {
    id: 'g2_gold',
    gen: 2,
    nameCn: '宝可梦 金',
    shortCn: '金',
    nameEn: 'Pokémon Gold',
    regionCn: '城都',
    era: 'gbc',
    hardwareLabel: 'GBC 宝可梦齿轮',
    pattern: 'gbc_gear',
    signatureFeature: '凤王鎏金顶栏 · 城都暖象牙窗格 · 朱砂红印与铃铛塔黄昏色温',
    swatches: ['#c88a1e', '#f7f1de', '#b83227'],
    ...makeDualPalettes('gbc', {
      dayBgApp: '#382c1d',
      dayPanel: '#f5eed8',
      dayCard: '#fffbf0',
      dayCardHover: '#f2e3bc',
      dayTopbarBg: '#b87d14',
      dayTopbarInset: '#7d5208',
      dayBorder: '#47361d',
      dayBorderStrong: '#1c150c',
      dayFrameInner: '#e3c47d',
      dayShadow: '#1c150c',
      dayText: '#21180b',
      dayTextSub: '#57462c',
      dayTextMuted: '#7d6c51',
      dayAccent: '#b87d14',
      dayAccentStrong: '#8c5d0b',
      daySecondary: '#c83e2b',
      dayTagBg: '#efe0b7',
      dayUserBubble: '#fae8bf',
      dayStageSkyTop: '#f5c77e',
      dayStageSkyBot: '#fce7bd',
      dayStageGroundTop: '#8fc267',
      dayStageGroundBot: '#619140',
      dayPadBg: '#78ad52',
      dayPadBorder: '#35571e',
      pokeballTop: '#d4951e',
      nightBgApp: '#14110b',
      nightPanel: '#1f1a11',
      nightPanelSolid: '#1f1a11',
      nightCard: '#2a2216',
      nightCardHover: '#3a2f1f',
      nightTopbarBg: '#573b0a',
      nightTopbarInset: '#362304',
      nightBorder: '#695027',
      nightBorderStrong: '#f59e0b',
      nightFrameInner: '#47361a',
      nightShadow: '#070502',
      nightAccent: '#fbbf24',
      nightAccentStrong: '#d97706',
      nightSecondary: '#f87171',
      nightTagBg: '#423217',
      nightUserBubble: '#423114',
      nightStageSkyTop: '#151428',
      nightStageSkyBot: '#292440',
      nightStageGroundTop: '#2b3626',
      nightStageGroundBot: '#182115',
      nightPadBg: '#3c4a32',
      nightPadBorder: '#d97706',
    }),
  },
  {
    id: 'g2_silver',
    gen: 2,
    nameCn: '宝可梦 银',
    shortCn: '银',
    nameEn: 'Pokémon Silver',
    regionCn: '城都',
    era: 'gbc',
    hardwareLabel: 'GBC 宝可梦齿轮',
    pattern: 'gbc_gear',
    signatureFeature: '洛奇亚冷月银顶栏 · 银雾灰窗格 · 漩涡列岛深海钴蓝点缀',
    swatches: ['#647a96', '#edf2f7', '#2658a6'],
    ...makeDualPalettes('gbc', {
      dayBgApp: '#252e3a',
      dayPanel: '#e6ecf2',
      dayCard: '#f6f9fc',
      dayCardHover: '#d8e3ee',
      dayTopbarBg: '#5a6f8a',
      dayTopbarInset: '#3a4a5e',
      dayBorder: '#314052',
      dayBorderStrong: '#131b24',
      dayFrameInner: '#b6c6d9',
      dayShadow: '#131b24',
      dayText: '#141e29',
      dayTextSub: '#435366',
      dayTextMuted: '#68798d',
      dayAccent: '#2c60ad',
      dayAccentStrong: '#1e4682',
      daySecondary: '#647a96',
      dayTagBg: '#d8e3f0',
      dayUserBubble: '#dce9f9',
      dayStageSkyTop: '#a6ccf0',
      dayStageSkyBot: '#dcecf8',
      dayStageGroundTop: '#7cb58e',
      dayStageGroundBot: '#538a66',
      dayPadBg: '#68a17c',
      dayPadBorder: '#285239',
      pokeballTop: '#647a96',
      nightBgApp: '#0c1118',
      nightPanel: '#141c26',
      nightPanelSolid: '#141c26',
      nightCard: '#1c2735',
      nightCardHover: '#263547',
      nightTopbarBg: '#27384d',
      nightTopbarInset: '#182433',
      nightBorder: '#3d526b',
      nightBorderStrong: '#93c5fd',
      nightFrameInner: '#2a3a4f',
      nightShadow: '#05080d',
      nightAccent: '#93c5fd',
      nightAccentStrong: '#3b82f6',
      nightSecondary: '#cbd5e1',
      nightTagBg: '#23344a',
      nightUserBubble: '#1f334d',
      nightStageSkyTop: '#0b1429',
      nightStageSkyBot: '#18294a',
      nightStageGroundTop: '#1d363b',
      nightStageGroundBot: '#112226',
      nightPadBg: '#274952',
      nightPadBorder: '#93c5fd',
    }),
  },
  {
    id: 'g2_crystal',
    gen: 2,
    nameCn: '宝可梦 水晶',
    shortCn: '水晶',
    nameEn: 'Pokémon Crystal',
    regionCn: '城都',
    era: 'gbc',
    hardwareLabel: 'GBC 专属动画版',
    pattern: 'gbc_gear',
    signatureFeature: '水君冰晶青蓝顶栏 · 霜白微蓝面板 · 晶透青色内框与清爽高光',
    swatches: ['#1d94b8', '#e5f6fb', '#7c5ce6'],
    ...makeDualPalettes('gbc', {
      dayBgApp: '#1b313d',
      dayPanel: '#dff3f8',
      dayCard: '#f2fbfe',
      dayCardHover: '#cae9f4',
      dayTopbarBg: '#198aad',
      dayTopbarInset: '#0f5e78',
      dayBorder: '#1f4959',
      dayBorderStrong: '#0d222b',
      dayFrameInner: '#90d5eb',
      dayShadow: '#0d222b',
      dayText: '#0e242e',
      dayTextSub: '#335869',
      dayTextMuted: '#587c8c',
      dayAccent: '#1382a6',
      dayAccentStrong: '#0c5e7a',
      daySecondary: '#7c5ce6',
      dayTagBg: '#c5e9f5',
      dayUserBubble: '#cfeffb',
      dayStageSkyTop: '#96e0f7',
      dayStageSkyBot: '#dcf6ff',
      dayStageGroundTop: '#6ec49e',
      dayStageGroundBot: '#469674',
      dayPadBg: '#5eb590',
      dayPadBorder: '#1e5e46',
      pokeballTop: '#22a6cc',
      nightBgApp: '#08151d',
      nightPanel: '#0e212d',
      nightPanelSolid: '#0e212d',
      nightCard: '#142d3d',
      nightCardHover: '#1c3e54',
      nightTopbarBg: '#104963',
      nightTopbarInset: '#092e40',
      nightBorder: '#27607d',
      nightBorderStrong: '#38bdf8',
      nightFrameInner: '#1b475e',
      nightShadow: '#030a0e',
      nightAccent: '#38bdf8',
      nightAccentStrong: '#0284c7',
      nightSecondary: '#a78bfa',
      nightTagBg: '#163c52',
      nightUserBubble: '#153b54',
      nightStageSkyTop: '#071c2e',
      nightStageSkyBot: '#103552',
      nightStageGroundTop: '#163f3d',
      nightStageGroundBot: '#0d2928',
      nightPadBg: '#1f5954',
      nightPadBorder: '#38bdf8',
    }),
  },

  // =========================================================================
  // GEN 3 · 丰缘 & 关都复刻（GBA 16-bit 经典双线对话框时代）
  // =========================================================================
  {
    id: 'g3_ruby',
    gen: 3,
    nameCn: '宝可梦 红宝石',
    shortCn: '红宝石',
    nameEn: 'Pokémon Ruby',
    regionCn: '丰缘',
    era: 'gba',
    hardwareLabel: 'GBA 丰缘红框',
    pattern: 'gba_gem',
    signatureFeature: '固拉多深红宝石顶栏 · GBA 暖米白双线框 · 熔岩绯红强调与丰缘绿野',
    swatches: ['#b82330', '#f7f1e6', '#e06324'],
    ...makeDualPalettes('gba', {
      dayBgApp: '#332024',
      dayPanel: '#f4eee2',
      dayCard: '#fffbf2',
      dayCardHover: '#f5e1df',
      dayTopbarBg: '#b5222f',
      dayTopbarInset: '#7d131d',
      dayBorder: '#3d2428',
      dayBorderStrong: '#1c1012',
      dayFrameInner: '#e3a6ad',
      dayShadow: '#1c1012',
      dayText: '#211316',
      dayTextSub: '#573c41',
      dayTextMuted: '#7d6267',
      dayAccent: '#b5222f',
      dayAccentStrong: '#8a1721',
      daySecondary: '#e06324',
      dayTagBg: '#f2d5d8',
      dayUserBubble: '#fce0e2',
      dayStageSkyTop: '#96d7ff',
      dayStageSkyBot: '#dff3ff',
      dayStageGroundTop: '#94cc62',
      dayStageGroundBot: '#619938',
      dayPadBg: '#7cb54c',
      dayPadBorder: '#345e1b',
      pokeballTop: '#c42735',
      nightBgApp: '#150c0f',
      nightPanel: '#211418',
      nightPanelSolid: '#211418',
      nightCard: '#2c1a20',
      nightCardHover: '#3d242c',
      nightTopbarBg: '#5e1420',
      nightTopbarInset: '#3b0b13',
      nightBorder: '#6e313e',
      nightBorderStrong: '#fb7185',
      nightFrameInner: '#4c212b',
      nightShadow: '#080405',
      nightAccent: '#fb7185',
      nightAccentStrong: '#e11d48',
      nightSecondary: '#fb923c',
      nightTagBg: '#451d26',
      nightUserBubble: '#471d28',
      nightStageSkyTop: '#1c1124',
      nightStageSkyBot: '#331c36',
      nightStageGroundTop: '#333b27',
      nightStageGroundBot: '#1f2617',
      nightPadBg: '#465434',
      nightPadBorder: '#fb7185',
    }),
  },
  {
    id: 'g3_sapphire',
    gen: 3,
    nameCn: '宝可梦 蓝宝石',
    shortCn: '蓝宝石',
    nameEn: 'Pokémon Sapphire',
    regionCn: '丰缘',
    era: 'gba',
    hardwareLabel: 'GBA 丰缘蓝框',
    pattern: 'gba_gem',
    signatureFeature: '盖欧卡深海蓝宝石顶栏 · 澄明海蓝双线窗格 · 潮汐青光标与深海浪纹',
    swatches: ['#1c52b5', '#eaf2fa', '#0ea5e9'],
    ...makeDualPalettes('gba', {
      dayBgApp: '#1d2b40',
      dayPanel: '#e6eff8',
      dayCard: '#f5f9fe',
      dayCardHover: '#d5e6f8',
      dayTopbarBg: '#1c52b5',
      dayTopbarInset: '#12367a',
      dayBorder: '#223859',
      dayBorderStrong: '#101b2e',
      dayFrameInner: '#9fc0eb',
      dayShadow: '#101b2e',
      dayText: '#111d30',
      dayTextSub: '#3a5070',
      dayTextMuted: '#607696',
      dayAccent: '#1c52b5',
      dayAccentStrong: '#143c87',
      daySecondary: '#0ea5e9',
      dayTagBg: '#d2e4fa',
      dayUserBubble: '#d8ebff',
      dayStageSkyTop: '#7ec8fa',
      dayStageSkyBot: '#cdeeff',
      dayStageGroundTop: '#6ec492',
      dayStageGroundBot: '#439469',
      dayPadBg: '#5ab382',
      dayPadBorder: '#22593e',
      pokeballTop: '#2460cc',
      nightBgApp: '#09111f',
      nightPanel: '#101c30',
      nightPanelSolid: '#101c30',
      nightCard: '#172742',
      nightCardHover: '#203659',
      nightTopbarBg: '#14346e',
      nightTopbarInset: '#0c2045',
      nightBorder: '#2e4e85',
      nightBorderStrong: '#38bdf8',
      nightFrameInner: '#1f3966',
      nightShadow: '#04080f',
      nightAccent: '#38bdf8',
      nightAccentStrong: '#0284c7',
      nightSecondary: '#818cf8',
      nightTagBg: '#1a325c',
      nightUserBubble: '#193561',
      nightStageSkyTop: '#081833',
      nightStageSkyBot: '#133059',
      nightStageGroundTop: '#1a3b42',
      nightStageGroundBot: '#0f262b',
      nightPadBg: '#23535c',
      nightPadBorder: '#38bdf8',
    }),
  },
  {
    id: 'g3_emerald',
    gen: 3,
    nameCn: '宝可梦 绿宝石',
    shortCn: '绿宝石',
    nameEn: 'Pokémon Emerald',
    regionCn: '丰缘',
    era: 'gba',
    hardwareLabel: 'GBA 开拓区翠框',
    pattern: 'gba_gem',
    signatureFeature: '烈空坐翠玉顶栏 · 经典开拓区翠绿青边双线窗格 · 金星徽章强调',
    swatches: ['#158c55', '#ecf6ee', '#eab308'],
    ...makeDualPalettes('gba', {
      dayBgApp: '#1c3329',
      dayPanel: '#ebf5ec',
      dayCard: '#f7fcf7',
      dayCardHover: '#d4eedb',
      dayTopbarBg: '#148752',
      dayTopbarInset: '#0c5c36',
      dayBorder: '#214534',
      dayBorderStrong: '#0e2419',
      dayFrameInner: '#8cd4ae',
      dayShadow: '#0e2419',
      dayText: '#11261b',
      dayTextSub: '#375c49',
      dayTextMuted: '#5b806d',
      dayAccent: '#148752',
      dayAccentStrong: '#0e633c',
      daySecondary: '#d99a00',
      dayTagBg: '#d1eedb',
      dayUserBubble: '#d6f2e2',
      dayStageSkyTop: '#8ad4ff',
      dayStageSkyBot: '#d6f2ff',
      dayStageGroundTop: '#7fd16b',
      dayStageGroundBot: '#4c963d',
      dayPadBg: '#62b550',
      dayPadBorder: '#265c1f',
      pokeballTop: '#1aa362',
      nightBgApp: '#081711',
      nightPanel: '#0f241c',
      nightPanelSolid: '#0f241c',
      nightCard: '#153126',
      nightCardHover: '#1d4234',
      nightTopbarBg: '#0e4f34',
      nightTopbarInset: '#07301f',
      nightBorder: '#27664b',
      nightBorderStrong: '#34d399',
      nightFrameInner: '#1b4a36',
      nightShadow: '#030a07',
      nightAccent: '#34d399',
      nightAccentStrong: '#059669',
      nightSecondary: '#fbbf24',
      nightTagBg: '#163d2d',
      nightUserBubble: '#153e2f',
      nightStageSkyTop: '#091f24',
      nightStageSkyBot: '#12383b',
      nightStageGroundTop: '#193f2a',
      nightStageGroundBot: '#0f2619',
      nightPadBg: '#23593a',
      nightPadBorder: '#34d399',
    }),
  },
  {
    id: 'g3_firered',
    gen: 3,
    nameCn: '宝可梦 火红',
    shortCn: '火红',
    nameEn: 'Pokémon FireRed',
    regionCn: '关都复刻',
    era: 'gba',
    hardwareLabel: 'GBA 火红专属框',
    pattern: 'gba_fr_warm',
    signatureFeature: '火红实机细节：烈焰赤橙顶栏 + 暖琥珀内镶双框 + 朱红指示箭头 ▶ + 暖褐格纹底 + 暖阳草坡',
    swatches: ['#dc4422', '#fff7ea', '#f59e0b'],
    ...makeDualPalettes('gba', {
      dayBgApp: '#38251e',
      dayPanel: '#f7efe1',
      dayCard: '#fffaf0',
      dayCardHover: '#fae6cf',
      dayTopbarBg: '#d93f1e',
      dayTopbarInset: '#f59e0b', // Distinct FireRed fiery gold lower stripe!
      dayBorder: '#472a1f',
      dayBorderStrong: '#1f110b',
      dayFrameInner: '#f0b17a', // Warm amber-orange inner frame trim (vs LeafGreen mint trim!)
      dayShadow: '#1f110b',
      dayText: '#26140c',
      dayTextSub: '#614132',
      dayTextMuted: '#876858',
      dayAccent: '#d93f1e',
      dayAccentStrong: '#a62c12',
      daySecondary: '#eab308',
      dayTagBg: '#f9dfca',
      dayUserBubble: '#fde6d2',
      dayStageSkyTop: '#9ed8ff',
      dayStageSkyBot: '#fff0cc', // Warm sunlit Kanto sky
      dayStageGroundTop: '#a2cf5b',
      dayStageGroundBot: '#739e38',
      dayPadBg: '#8dbd4b',
      dayPadBorder: '#47691b',
      pokeballTop: '#e84a27',
      dayCursor: '#d93f1e',
      nightBgApp: '#170f0b',
      nightPanel: '#241712',
      nightPanelSolid: '#241712',
      nightCard: '#301f18',
      nightCardHover: '#422a20',
      nightTopbarBg: '#6e2211',
      nightTopbarInset: '#b45309',
      nightBorder: '#7a3f28',
      nightBorderStrong: '#fb923c',
      nightFrameInner: '#592c1b',
      nightShadow: '#080403',
      nightAccent: '#fb923c',
      nightAccentStrong: '#ea580c',
      nightSecondary: '#facc15',
      nightTagBg: '#4d2618',
      nightUserBubble: '#4a2516',
      nightStageSkyTop: '#241218',
      nightStageSkyBot: '#422021',
      nightStageGroundTop: '#3d3820',
      nightStageGroundBot: '#242112',
      nightPadBg: '#594f28',
      nightPadBorder: '#fb923c',
      nightCursor: '#fb923c',
    }),
  },
  {
    id: 'g3_leafgreen',
    gen: 3,
    nameCn: '宝可梦 叶绿',
    shortCn: '叶绿',
    nameEn: 'Pokémon LeafGreen',
    regionCn: '关都复刻',
    era: 'gba',
    hardwareLabel: 'GBA 叶绿专属框',
    pattern: 'gba_lg_cool',
    signatureFeature: '叶绿实机细节：森翠叶绿顶栏 + 清薄荷青内镶双框 + 翠绿指示箭头 ▶ + 青翠格纹底 + 森荫绿野',
    swatches: ['#2b9948', '#f0faf2', '#7ad455'],
    ...makeDualPalettes('gba', {
      dayBgApp: '#1e3326',
      dayPanel: '#e6f5e9',
      dayCard: '#f4fcf5',
      dayCardHover: '#d2f0d9',
      dayTopbarBg: '#279144',
      dayTopbarInset: '#82d95b', // Distinct LeafGreen lime-leaf lower stripe!
      dayBorder: '#234730',
      dayBorderStrong: '#0e2115',
      dayFrameInner: '#8cdca6', // Cool mint-leaf inner frame trim (vs FireRed amber trim!)
      dayShadow: '#0e2115',
      dayText: '#0f2417',
      dayTextSub: '#365c45',
      dayTextMuted: '#5c806a',
      dayAccent: '#238a3f',
      dayAccentStrong: '#17662d',
      daySecondary: '#10b981',
      dayTagBg: '#ccefd6',
      dayUserBubble: '#d4f5df',
      dayStageSkyTop: '#8cd6f5',
      dayStageSkyBot: '#d9f7ed', // Cool forest-breeze Kanto sky
      dayStageGroundTop: '#6cc76e',
      dayStageGroundBot: '#409149',
      dayPadBg: '#55b35c',
      dayPadBorder: '#1f5929',
      pokeballTop: '#2ea850',
      dayCursor: '#238a3f',
      nightBgApp: '#0a1610',
      nightPanel: '#11241a',
      nightPanelSolid: '#11241a',
      nightCard: '#173023',
      nightCardHover: '#204230',
      nightTopbarBg: '#144d28',
      nightTopbarInset: '#4d7c0f',
      nightBorder: '#2b6642',
      nightBorderStrong: '#4ade80',
      nightFrameInner: '#1e4a31',
      nightShadow: '#040a07',
      nightAccent: '#4ade80',
      nightAccentStrong: '#16a34a',
      nightSecondary: '#2dd4bf',
      nightTagBg: '#183d27',
      nightUserBubble: '#173d28',
      nightStageSkyTop: '#0a1f21',
      nightStageSkyBot: '#133633',
      nightStageGroundTop: '#1a3d28',
      nightStageGroundBot: '#0f2618',
      nightPadBg: '#255939',
      nightPadBorder: '#4ade80',
      nightCursor: '#4ade80',
    }),
  },

  // =========================================================================
  // GEN 4 · 神奥 & 城都复刻（NDS 宝可表 / 双屏触控时代）
  // =========================================================================
  {
    id: 'g4_diamond',
    gen: 4,
    nameCn: '宝可梦 钻石',
    shortCn: '钻石',
    nameEn: 'Pokémon Diamond',
    regionCn: '神奥',
    era: 'nds',
    hardwareLabel: 'NDS 宝可表冷钻',
    pattern: 'nds_poketch',
    signatureFeature: '帝牙卢卡冷钻钢蓝顶栏 · NDS 精细斜线微纹 · 时空冰蓝宝可表刻度',
    swatches: ['#3b6fc2', '#ebf1f9', '#67b8f0'],
    ...makeDualPalettes('nds', {
      dayBgApp: '#232e42',
      dayPanel: '#e8eff7',
      dayCard: '#f6f9fe',
      dayCardHover: '#d9e7f7',
      dayTopbarBg: '#3767b8',
      dayTopbarInset: '#234580',
      dayBorder: '#3b5173',
      dayBorderStrong: '#182438',
      dayFrameInner: '#aec6e8',
      dayShadow: 'rgba(18, 30, 50, 0.35)',
      dayText: '#142033',
      dayTextSub: '#435875',
      dayTextMuted: '#6a7f9c',
      dayAccent: '#3767b8',
      dayAccentStrong: '#274d8f',
      daySecondary: '#38bdf8',
      dayTagBg: '#d8e6f8',
      dayUserBubble: '#dceafd',
      dayStageSkyTop: '#8cc9f5',
      dayStageSkyBot: '#dceeff',
      dayStageGroundTop: '#7ac47e',
      dayStageGroundBot: '#519459',
      dayPadBg: '#66b06d',
      dayPadBorder: '#2c5933',
      pokeballTop: '#477cd6',
      nightBgApp: '#0b111e',
      nightPanel: '#131d30',
      nightPanelSolid: '#131d30',
      nightCard: '#1a2740',
      nightCardHover: '#233554',
      nightTopbarBg: '#1e396b',
      nightTopbarInset: '#122447',
      nightBorder: '#35507d',
      nightBorderStrong: '#60a5fa',
      nightFrameInner: '#253b61',
      nightShadow: 'rgba(4, 8, 16, 0.65)',
      nightAccent: '#7dd3fc',
      nightAccentStrong: '#3b82f6',
      nightSecondary: '#93c5fd',
      nightTagBg: '#1c3257',
      nightUserBubble: '#1b3259',
      nightStageSkyTop: '#0a162b',
      nightStageSkyBot: '#162b4d',
      nightStageGroundTop: '#1d383c',
      nightStageGroundBot: '#112428',
      nightPadBg: '#274c52',
      nightPadBorder: '#7dd3fc',
    }),
  },
  {
    id: 'g4_pearl',
    gen: 4,
    nameCn: '宝可梦 珍珠',
    shortCn: '珍珠',
    nameEn: 'Pokémon Pearl',
    regionCn: '神奥',
    era: 'nds',
    hardwareLabel: 'NDS 宝可表真珠',
    pattern: 'nds_poketch',
    signatureFeature: '帕路奇亚真珠玫粉顶栏 · 温暖珍珠母贝底色 · 空间幻紫高亮线',
    swatches: ['#c24b8a', '#faf0f6', '#a855f7'],
    ...makeDualPalettes('nds', {
      dayBgApp: '#382432',
      dayPanel: '#f6ebf2',
      dayCard: '#fff7fc',
      dayCardHover: '#f3dceb',
      dayTopbarBg: '#b84281',
      dayTopbarInset: '#7d2655',
      dayBorder: '#5e384f',
      dayBorderStrong: '#291421',
      dayFrameInner: '#e6b5d1',
      dayShadow: 'rgba(41, 20, 33, 0.32)',
      dayText: '#26131f',
      dayTextSub: '#614155',
      dayTextMuted: '#87677b',
      dayAccent: '#b84281',
      dayAccentStrong: '#8f2c61',
      daySecondary: '#9333ea',
      dayTagBg: '#f2d8e8',
      dayUserBubble: '#fae0f0',
      dayStageSkyTop: '#e3bdf5',
      dayStageSkyBot: '#fce8f8',
      dayStageGroundTop: '#8cc47d',
      dayStageGroundBot: '#5f9454',
      dayPadBg: '#77b06a',
      dayPadBorder: '#35592e',
      pokeballTop: '#d45096',
      nightBgApp: '#170d16',
      nightPanel: '#231421',
      nightPanelSolid: '#231421',
      nightCard: '#2e1b2d',
      nightCardHover: '#3f253d',
      nightTopbarBg: '#5e1d44',
      nightTopbarInset: '#3b102a',
      nightBorder: '#6e3759',
      nightBorderStrong: '#f472b6',
      nightFrameInner: '#4c243d',
      nightShadow: 'rgba(10, 4, 9, 0.65)',
      nightAccent: '#f472b6',
      nightAccentStrong: '#db2777',
      nightSecondary: '#c084fc',
      nightTagBg: '#452038',
      nightUserBubble: '#472139',
      nightStageSkyTop: '#1d1029',
      nightStageSkyBot: '#361b47',
      nightStageGroundTop: '#2e3336',
      nightStageGroundBot: '#1b1f22',
      nightPadBg: '#41464d',
      nightPadBorder: '#f472b6',
    }),
  },
  {
    id: 'g4_platinum',
    gen: 4,
    nameCn: '宝可梦 白金',
    shortCn: '白金',
    nameEn: 'Pokémon Platinum',
    regionCn: '神奥',
    era: 'nds',
    hardwareLabel: 'NDS 白金强化版',
    pattern: 'nds_poketch',
    signatureFeature: '骑拉帝纳冷灰铂金外壳 · 毁坏的世界猩红 × 暗金双点缀 · 更锐利金属感',
    swatches: ['#4b5563', '#eceff2', '#dc2626'],
    ...makeDualPalettes('nds', {
      dayBgApp: '#23262e',
      dayPanel: '#e7eaee',
      dayCard: '#f6f7f9',
      dayCardHover: '#dce0e6',
      dayTopbarBg: '#374151',
      dayTopbarInset: '#dc2626', // Signature Giratina crimson accent stripe!
      dayBorder: '#3f4754',
      dayBorderStrong: '#16191f',
      dayFrameInner: '#b5bdc9',
      dayShadow: 'rgba(18, 20, 26, 0.38)',
      dayText: '#14171c',
      dayTextSub: '#464f5c',
      dayTextMuted: '#6d7785',
      dayAccent: '#c82834',
      dayAccentStrong: '#961a24',
      daySecondary: '#d99a00',
      dayTagBg: '#dde1e8',
      dayUserBubble: '#e6e9f0',
      dayStageSkyTop: '#9cb5cc',
      dayStageSkyBot: '#dce6f0',
      dayStageGroundTop: '#7ea882',
      dayStageGroundBot: '#537a57',
      dayPadBg: '#6b946f',
      dayPadBorder: '#2e4731',
      pokeballTop: '#b91c1c',
      nightBgApp: '#0d0e12',
      nightPanel: '#16181f',
      nightPanelSolid: '#16181f',
      nightCard: '#1f222b',
      nightCardHover: '#2b2f3b',
      nightTopbarBg: '#242730',
      nightTopbarInset: '#b91c1c',
      nightBorder: '#434857',
      nightBorderStrong: '#f59e0b',
      nightFrameInner: '#303442',
      nightShadow: 'rgba(3, 4, 6, 0.72)',
      nightAccent: '#f87171',
      nightAccentStrong: '#dc2626',
      nightSecondary: '#fbbf24',
      nightTagBg: '#2c2933',
      nightUserBubble: '#30252b',
      nightStageSkyTop: '#161221',
      nightStageSkyBot: '#291e33',
      nightStageGroundTop: '#2c2f36',
      nightStageGroundBot: '#181a1f',
      nightPadBg: '#3d414a',
      nightPadBorder: '#f59e0b',
    }),
  },
  {
    id: 'g4_heartgold',
    gen: 4,
    nameCn: '宝可梦 心金',
    shortCn: '心金',
    nameEn: 'Pokémon HeartGold',
    regionCn: '城都复刻',
    era: 'nds',
    hardwareLabel: 'NDS 和风触控',
    pattern: 'nds_hgss',
    signatureFeature: '铃铛塔朱红鎏金漆器顶栏 · HGSS 温润大触控卡片 · 秋枫暖琥珀描边',
    swatches: ['#c77d16', '#faf2e1', '#c43627'],
    ...makeDualPalettes('nds', {
      dayBgApp: '#36271b',
      dayPanel: '#f6eddb',
      dayCard: '#fffbf2',
      dayCardHover: '#f5e2c1',
      dayTopbarBg: '#b83c24',
      dayTopbarInset: '#e09e19', // Vermilion lacquer + gold trim
      dayBorder: '#4f3822',
      dayBorderStrong: '#21150b',
      dayFrameInner: '#e6c281',
      dayShadow: 'rgba(33, 21, 11, 0.34)',
      dayText: '#24170c',
      dayTextSub: '#5e4730',
      dayTextMuted: '#856c52',
      dayAccent: '#c47914',
      dayAccentStrong: '#965909',
      daySecondary: '#c43627',
      dayTagBg: '#f2dfb8',
      dayUserBubble: '#fae8c5',
      dayStageSkyTop: '#f5bd78',
      dayStageSkyBot: '#fce5be',
      dayStageGroundTop: '#96c263',
      dayStageGroundBot: '#67913d',
      dayPadBg: '#80ad50',
      dayPadBorder: '#3a591e',
      pokeballTop: '#d48817',
      nightBgApp: '#16100a',
      nightPanel: '#221810',
      nightPanelSolid: '#221810',
      nightCard: '#2e2116',
      nightCardHover: '#3f2e1f',
      nightTopbarBg: '#5e2114',
      nightTopbarInset: '#b45309',
      nightBorder: '#73502b',
      nightBorderStrong: '#fbbf24',
      nightFrameInner: '#4d351c',
      nightShadow: 'rgba(8, 5, 2, 0.68)',
      nightAccent: '#fbbf24',
      nightAccentStrong: '#d97706',
      nightSecondary: '#fb7185',
      nightTagBg: '#453019',
      nightUserBubble: '#472f17',
      nightStageSkyTop: '#1b1429',
      nightStageSkyBot: '#332238',
      nightStageGroundTop: '#333622',
      nightStageGroundBot: '#1f2113',
      nightPadBg: '#474c2f',
      nightPadBorder: '#fbbf24',
    }),
  },
  {
    id: 'g4_soulsilver',
    gen: 4,
    nameCn: '宝可梦 魂银',
    shortCn: '魂银',
    nameEn: 'Pokémon SoulSilver',
    regionCn: '城都复刻',
    era: 'nds',
    hardwareLabel: 'NDS 月银触控',
    pattern: 'nds_hgss',
    signatureFeature: '漩涡列岛冷银月蓝漆器顶栏 · 银蓝微光触控窗格 · 清澈海风氛围',
    swatches: ['#4a74b8', '#ecf2f8', '#94a3b8'],
    ...makeDualPalettes('nds', {
      dayBgApp: '#1f2b3b',
      dayPanel: '#e8eff7',
      dayCard: '#f7fafd',
      dayCardHover: '#d9e6f4',
      dayTopbarBg: '#3c5d8f',
      dayTopbarInset: '#93c5fd', // Silver-moonlight bottom rim
      dayBorder: '#354966',
      dayBorderStrong: '#131d2b',
      dayFrameInner: '#b5cae3',
      dayShadow: 'rgba(19, 29, 43, 0.34)',
      dayText: '#131f2e',
      dayTextSub: '#435770',
      dayTextMuted: '#697e96',
      dayAccent: '#3664ad',
      dayAccentStrong: '#244985',
      daySecondary: '#64748b',
      dayTagBg: '#d8e5f5',
      dayUserBubble: '#dceafd',
      dayStageSkyTop: '#96c9f2',
      dayStageSkyBot: '#dcf0fc',
      dayStageGroundTop: '#76bf9a',
      dayStageGroundBot: '#4c916f',
      dayPadBg: '#62ad87',
      dayPadBorder: '#24573e',
      pokeballTop: '#567eb8',
      nightBgApp: '#0b1019',
      nightPanel: '#131b29',
      nightPanelSolid: '#131b29',
      nightCard: '#1b2638',
      nightCardHover: '#25344d',
      nightTopbarBg: '#1e3252',
      nightTopbarInset: '#60a5fa',
      nightBorder: '#3a5073',
      nightBorderStrong: '#bae6fd',
      nightFrameInner: '#273854',
      nightShadow: 'rgba(4, 7, 13, 0.68)',
      nightAccent: '#bae6fd',
      nightAccentStrong: '#38bdf8',
      nightSecondary: '#94a3b8',
      nightTagBg: '#1f314d',
      nightUserBubble: '#1e3352',
      nightStageSkyTop: '#0a1429',
      nightStageSkyBot: '#182b4d',
      nightStageGroundTop: '#1c363b',
      nightStageGroundBot: '#102124',
      nightPadBg: '#274c52',
      nightPadBorder: '#bae6fd',
    }),
  },

  // =========================================================================
  // GEN 5 · 合众（NDS 巅峰 C-Gear 科技与黑白美学）
  // =========================================================================
  {
    id: 'g5_black',
    gen: 5,
    nameCn: '宝可梦 黑',
    shortCn: '黑',
    nameEn: 'Pokémon Black',
    regionCn: '合众',
    era: 'nds',
    hardwareLabel: 'NDS C-Gear 摩登黑',
    pattern: 'unova_cgear',
    signatureFeature: '捷克罗姆曜石黑顶栏 · 黑城摩登金属极简反差 · C-Gear 蜂窝底纹 × 电光青蓝',
    swatches: ['#181c24', '#f1f5f9', '#0ea5e9'],
    ...makeDualPalettes('nds', {
      dayBgApp: '#1b1f27',
      dayPanel: '#ebeff4',
      dayCard: '#fafbfd',
      dayCardHover: '#dde5ef',
      dayTopbarBg: '#161a22',
      dayTopbarInset: '#0ea5e9',
      dayBorder: '#323a47',
      dayBorderStrong: '#0f131a',
      dayFrameInner: '#bac5d4',
      dayShadow: 'rgba(15, 19, 26, 0.36)',
      dayText: '#11151c',
      dayTextSub: '#475263',
      dayTextMuted: '#6f7b8c',
      dayAccent: '#0284c7',
      dayAccentStrong: '#0369a1',
      daySecondary: '#1e293b',
      dayTagBg: '#dce6f2',
      dayUserBubble: '#dff0fc',
      dayStageSkyTop: '#8cc7f0',
      dayStageSkyBot: '#dceefb',
      dayStageGroundTop: '#81b87d',
      dayStageGroundBot: '#568a55',
      dayPadBg: '#6ba368',
      dayPadBorder: '#2c4d2d',
      pokeballTop: '#1e293b',
      nightBgApp: '#07090d',
      nightPanel: '#10141c',
      nightPanelSolid: '#10141c',
      nightCard: '#171c26',
      nightCardHover: '#212836',
      nightTopbarBg: '#0b0e14',
      nightTopbarInset: '#38bdf8',
      nightBorder: '#2f384a',
      nightBorderStrong: '#38bdf8',
      nightFrameInner: '#212838',
      nightShadow: 'rgba(0, 0, 0, 0.78)',
      nightAccent: '#38bdf8',
      nightAccentStrong: '#0284c7',
      nightSecondary: '#e2e8f0',
      nightTagBg: '#1c2638',
      nightUserBubble: '#182b42',
      nightStageSkyTop: '#08101f',
      nightStageSkyBot: '#13223b',
      nightStageGroundTop: '#1d2b30',
      nightStageGroundBot: '#111a1e',
      nightPadBg: '#273c42',
      nightPadBorder: '#38bdf8',
    }),
  },
  {
    id: 'g5_white',
    gen: 5,
    nameCn: '宝可梦 白',
    shortCn: '白',
    nameEn: 'Pokémon White',
    regionCn: '合众',
    era: 'nds',
    hardwareLabel: 'NDS C-Gear 圣白',
    pattern: 'unova_cgear',
    signatureFeature: '莱希拉姆纯白顶栏 · 白色森林温润象牙质感 · 炽焰赤橙真实高光',
    swatches: ['#f8fafc', '#292524', '#ea580c'],
    ...makeDualPalettes('nds', {
      dayBgApp: '#36322e',
      dayPanel: '#f5f3ef',
      dayCard: '#ffffff',
      dayCardHover: '#f2eae2',
      dayTopbarBg: '#faf8f5',
      dayTopbarText: '#1c1917',
      dayTopbarInset: '#ea580c',
      dayNavText: '#44403c',
      dayNavActiveBg: '#1c1917',
      dayNavActiveText: '#ffffff',
      dayBorder: '#57534e',
      dayBorderStrong: '#1c1917',
      dayFrameInner: '#e2d8ce',
      dayShadow: 'rgba(28, 25, 23, 0.28)',
      dayText: '#1c1917',
      dayTextSub: '#57534e',
      dayTextMuted: '#78716c',
      dayAccent: '#dc4c14',
      dayAccentStrong: '#b0380a',
      daySecondary: '#eab308',
      dayTagBg: '#f5e4d7',
      dayUserBubble: '#fce9db',
      dayStageSkyTop: '#a6daf5',
      dayStageSkyBot: '#f0f7fa',
      dayStageGroundTop: '#92c973',
      dayStageGroundBot: '#649949',
      dayPadBg: '#7db560',
      dayPadBorder: '#365926',
      pokeballTop: '#ea580c',
      nightBgApp: '#141210',
      nightPanel: '#1f1c19',
      nightPanelSolid: '#1f1c19',
      nightCard: '#292521',
      nightCardHover: '#38322c',
      nightTopbarBg: '#2e2924',
      nightTopbarInset: '#fb923c',
      nightBorder: '#574f47',
      nightBorderStrong: '#fdba74',
      nightFrameInner: '#3d3731',
      nightShadow: 'rgba(5, 4, 3, 0.72)',
      nightAccent: '#fb923c',
      nightAccentStrong: '#ea580c',
      nightSecondary: '#fef3c7',
      nightTagBg: '#3d2c20',
      nightUserBubble: '#422d1e',
      nightStageSkyTop: '#1a1521',
      nightStageSkyBot: '#2e2333',
      nightStageGroundTop: '#2f3629',
      nightStageGroundBot: '#1c2118',
      nightPadBg: '#414d38',
      nightPadBorder: '#fb923c',
    }),
  },
  {
    id: 'g5_black2',
    gen: 5,
    nameCn: '宝可梦 黑 2',
    shortCn: '黑2',
    nameEn: 'Pokémon Black 2',
    regionCn: '合众',
    era: 'nds',
    hardwareLabel: 'NDS 冰电赛博',
    pattern: 'unova_cgear',
    signatureFeature: '暗黑酋雷姆深炭黑 + 冰电霓虹蓝青双光条 · 比黑1更锐利赛博的 BW2 界面',
    swatches: ['#101828', '#06b6d4', '#3b82f6'],
    ...makeDualPalettes('nds', {
      dayBgApp: '#121d2b',
      dayPanel: '#e4f0f6',
      dayCard: '#f2f9fc',
      dayCardHover: '#d0e8f5',
      dayTopbarBg: '#0f1b2e',
      dayTopbarInset: '#06b6d4',
      dayBorder: '#24445c',
      dayBorderStrong: '#0b1826',
      dayFrameInner: '#8bd3e8',
      dayShadow: 'rgba(11, 24, 38, 0.4)',
      dayText: '#0c1c29',
      dayTextSub: '#35546b',
      dayTextMuted: '#5b7b91',
      dayAccent: '#0284c7',
      dayAccentStrong: '#0369a1',
      daySecondary: '#06b6d4',
      dayTagBg: '#cbeaf7',
      dayUserBubble: '#d4f1fc',
      dayStageSkyTop: '#7ccdf2',
      dayStageSkyBot: '#d1f2ff',
      dayStageGroundTop: '#6ec4a8',
      dayStageGroundBot: '#43947b',
      dayPadBg: '#5bb396',
      dayPadBorder: '#1f5747',
      pokeballTop: '#06b6d4',
      nightBgApp: '#050b14',
      nightPanel: '#0b1524',
      nightPanelSolid: '#0b1524',
      nightCard: '#112036',
      nightCardHover: '#192e4d',
      nightTopbarBg: '#091426',
      nightTopbarInset: '#22d3ee',
      nightBorder: '#1f4466',
      nightBorderStrong: '#22d3ee',
      nightFrameInner: '#15314d',
      nightShadow: 'rgba(0, 4, 10, 0.8)',
      nightAccent: '#22d3ee',
      nightAccentStrong: '#0891b2',
      nightSecondary: '#60a5fa',
      nightTagBg: '#12314a',
      nightUserBubble: '#10314d',
      nightStageSkyTop: '#061429',
      nightStageSkyBot: '#0e2a4a',
      nightStageGroundTop: '#14333d',
      nightStageGroundBot: '#0b2026',
      nightPadBg: '#1d4957',
      nightPadBorder: '#22d3ee',
    }),
  },
  {
    id: 'g5_white2',
    gen: 5,
    nameCn: '宝可梦 白 2',
    shortCn: '白2',
    nameEn: 'Pokémon White 2',
    regionCn: '合众',
    era: 'nds',
    hardwareLabel: 'NDS 炽焰熔金',
    pattern: 'unova_cgear',
    signatureFeature: '焰白酋雷姆圣银白 + 灼热熔岩红橙双光条 · 炽烈高能的 BW2 对比视觉',
    swatches: ['#f1f5f9', '#ef4444', '#f97316'],
    ...makeDualPalettes('nds', {
      dayBgApp: '#332220',
      dayPanel: '#f6eeeb',
      dayCard: '#fffafa',
      dayCardHover: '#f7dfd9',
      dayTopbarBg: '#fcf7f5',
      dayTopbarText: '#241311',
      dayTopbarInset: '#ef4444',
      dayNavText: '#573632',
      dayNavActiveBg: '#dc2626',
      dayNavActiveText: '#ffffff',
      dayBorder: '#5e3934',
      dayBorderStrong: '#261210',
      dayFrameInner: '#f0b8ac',
      dayShadow: 'rgba(38, 18, 16, 0.3)',
      dayText: '#241210',
      dayTextSub: '#5e3d38',
      dayTextMuted: '#85645e',
      dayAccent: '#e11d48',
      dayAccentStrong: '#be123c',
      daySecondary: '#f97316',
      dayTagBg: '#f7d8d2',
      dayUserBubble: '#fce2dc',
      dayStageSkyTop: '#f5be9a',
      dayStageSkyBot: '#fce6d4',
      dayStageGroundTop: '#8cc474',
      dayStageGroundBot: '#5c9149',
      dayPadBg: '#77b060',
      dayPadBorder: '#315725',
      pokeballTop: '#ef4444',
      nightBgApp: '#170c0c',
      nightPanel: '#241313',
      nightPanelSolid: '#241313',
      nightCard: '#301a1a',
      nightCardHover: '#422424',
      nightTopbarBg: '#361618',
      nightTopbarInset: '#f97316',
      nightBorder: '#6e3434',
      nightBorderStrong: '#fb7185',
      nightFrameInner: '#4f2323',
      nightShadow: 'rgba(8, 3, 3, 0.74)',
      nightAccent: '#fb7185',
      nightAccentStrong: '#e11d48',
      nightSecondary: '#fb923c',
      nightTagBg: '#472022',
      nightUserBubble: '#4a1f23',
      nightStageSkyTop: '#21101c',
      nightStageSkyBot: '#3d1c28',
      nightStageGroundTop: '#362e24',
      nightStageGroundBot: '#211c16',
      nightPadBg: '#4d4132',
      nightPadBorder: '#fb923c',
    }),
  },

  // =========================================================================
  // GEN 6 · 卡洛斯 & 丰缘复刻（3DS PSS 玻璃圆角时代）
  // =========================================================================
  {
    id: 'g6_x',
    gen: 6,
    nameCn: '宝可梦 X',
    shortCn: 'X',
    nameEn: 'Pokémon X',
    regionCn: '卡洛斯',
    era: '3ds',
    hardwareLabel: '3DS PSS 生命蓝',
    pattern: '3ds_pss',
    signatureFeature: '哲尔尼亚斯宝蓝玻璃圆角 · 法式清爽象牙底 · Mega 棱彩天蓝光晕',
    swatches: ['#1d6fe0', '#f4f8ff', '#38bdf8'],
    ...makeDualPalettes('3ds', {
      dayBgApp: 'linear-gradient(135deg, #dbeafe 0%, #eff6ff 55%, #e0f2fe 100%)',
      dayPanel: 'rgba(255, 255, 255, 0.86)',
      dayCard: '#ffffff',
      dayCardHover: '#eef6ff',
      dayTopbarBg: 'linear-gradient(90deg, #1558c4 0%, #2575e6 100%)',
      dayTopbarInset: '#38bdf8',
      dayBorder: 'rgba(37, 99, 235, 0.22)',
      dayBorderStrong: 'rgba(29, 78, 216, 0.5)',
      dayFrameInner: '#bfdbfe',
      dayShadow: 'rgba(29, 78, 216, 0.12)',
      dayText: '#0f1d36',
      dayTextSub: '#475e80',
      dayTextMuted: '#7389a8',
      dayAccent: '#1d6fe0',
      dayAccentStrong: '#1552ad',
      daySecondary: '#06b6d4',
      dayTagBg: '#dbeafe',
      dayTagText: '#1e40af',
      dayUserBubble: '#dbeeff',
      dayStageSkyTop: '#7dc5fa',
      dayStageSkyBot: '#d9f0ff',
      dayStageGroundTop: '#7cc78a',
      dayStageGroundBot: '#4d9660',
      dayPadBg: 'rgba(37, 99, 235, 0.24)',
      dayPadBorder: '#3b82f6',
      pokeballTop: '#2563eb',
      nightBgApp: 'radial-gradient(circle at 15% 12%, #12264d 0%, #091124 55%, #050914 100%)',
      nightPanel: 'rgba(15, 26, 48, 0.82)',
      nightPanelSolid: '#0f1a30',
      nightCard: 'rgba(24, 40, 74, 0.72)',
      nightCardHover: 'rgba(35, 58, 102, 0.85)',
      nightTopbarBg: 'linear-gradient(90deg, #102a5c 0%, #193e82 100%)',
      nightTopbarInset: '#38bdf8',
      nightBorder: 'rgba(56, 189, 248, 0.24)',
      nightBorderStrong: 'rgba(96, 165, 250, 0.58)',
      nightFrameInner: '#1e3a6e',
      nightShadow: 'rgba(0, 6, 18, 0.48)',
      nightAccent: '#60a5fa',
      nightAccentStrong: '#2563eb',
      nightSecondary: '#22d3ee',
      nightTagBg: 'rgba(56, 189, 248, 0.16)',
      nightUserBubble: 'rgba(37, 99, 235, 0.24)',
      nightStageSkyTop: '#0b1c3d',
      nightStageSkyBot: '#18376b',
      nightStageGroundTop: '#1b4240',
      nightStageGroundBot: '#0f2629',
      nightPadBg: 'rgba(56, 189, 248, 0.2)',
      nightPadBorder: '#60a5fa',
    }),
  },
  {
    id: 'g6_y',
    gen: 6,
    nameCn: '宝可梦 Y',
    shortCn: 'Y',
    nameEn: 'Pokémon Y',
    regionCn: '卡洛斯',
    era: '3ds',
    hardwareLabel: '3DS PSS 绯翼红',
    pattern: '3ds_pss',
    signatureFeature: '伊裴尔塔尔深绯红顶栏 · 暖珍珠灰圆角卡片 · 暗红羽翼光晕',
    swatches: ['#be1e3c', '#fdf4f6', '#fb7185'],
    ...makeDualPalettes('3ds', {
      dayBgApp: 'linear-gradient(135deg, #fce7ec 0%, #fff5f7 55%, #f5e9f0 100%)',
      dayPanel: 'rgba(255, 252, 253, 0.88)',
      dayCard: '#ffffff',
      dayCardHover: '#fdf0f3',
      dayTopbarBg: 'linear-gradient(90deg, #9c1632 0%, #cc2446 100%)',
      dayTopbarInset: '#fda4af',
      dayBorder: 'rgba(190, 30, 60, 0.22)',
      dayBorderStrong: 'rgba(190, 30, 60, 0.5)',
      dayFrameInner: '#fecdd3',
      dayShadow: 'rgba(159, 18, 57, 0.12)',
      dayText: '#2b1019',
      dayTextSub: '#6b4350',
      dayTextMuted: '#946e7a',
      dayAccent: '#be1e3c',
      dayAccentStrong: '#94142c',
      daySecondary: '#a855f7',
      dayTagBg: '#ffe4ea',
      dayTagText: '#9f1239',
      dayUserBubble: '#ffe4ea',
      dayStageSkyTop: '#f5b8c8',
      dayStageSkyBot: '#ffebf0',
      dayStageGroundTop: '#8cc480',
      dayStageGroundBot: '#5b8f54',
      dayPadBg: 'rgba(190, 30, 60, 0.2)',
      dayPadBorder: '#e11d48',
      pokeballTop: '#be1e3c',
      nightBgApp: 'radial-gradient(circle at 15% 12%, #3b1020 0%, #170810 55%, #0c0408 100%)',
      nightPanel: 'rgba(33, 14, 23, 0.84)',
      nightPanelSolid: '#210e17',
      nightCard: 'rgba(54, 22, 36, 0.72)',
      nightCardHover: 'rgba(74, 30, 49, 0.85)',
      nightTopbarBg: 'linear-gradient(90deg, #591127 0%, #821837 100%)',
      nightTopbarInset: '#fb7185',
      nightBorder: 'rgba(251, 113, 133, 0.24)',
      nightBorderStrong: 'rgba(251, 113, 133, 0.56)',
      nightFrameInner: '#5e2136',
      nightShadow: 'rgba(12, 2, 7, 0.52)',
      nightAccent: '#fb7185',
      nightAccentStrong: '#e11d48',
      nightSecondary: '#c084fc',
      nightTagBg: 'rgba(251, 113, 133, 0.16)',
      nightUserBubble: 'rgba(225, 29, 72, 0.22)',
      nightStageSkyTop: '#2b0d1e',
      nightStageSkyBot: '#4a1830',
      nightStageGroundTop: '#332f33',
      nightStageGroundBot: '#1d1a1f',
      nightPadBg: 'rgba(251, 113, 133, 0.2)',
      nightPadBorder: '#fb7185',
    }),
  },
  {
    id: 'g6_omegaruby',
    gen: 6,
    nameCn: '欧米伽红宝石',
    shortCn: 'Ω红宝石',
    nameEn: 'Omega Ruby',
    regionCn: '丰缘 3DS',
    era: '3ds',
    hardwareLabel: '3DS 领航员 Plus',
    pattern: '3ds_pss',
    signatureFeature: '原始固拉多熔岩炽红 + 领航员 Plus 科技橙金光泽 · 现代圆角质感',
    swatches: ['#d63120', '#fff6f0', '#f97316'],
    ...makeDualPalettes('3ds', {
      dayBgApp: 'linear-gradient(135deg, #fee2d5 0%, #fff7f2 55%, #ffedd5 100%)',
      dayPanel: 'rgba(255, 251, 248, 0.88)',
      dayCard: '#ffffff',
      dayCardHover: '#fff0e6',
      dayTopbarBg: 'linear-gradient(90deg, #b82114 0%, #e64622 100%)',
      dayTopbarInset: '#fbbf24',
      dayBorder: 'rgba(214, 49, 32, 0.22)',
      dayBorderStrong: 'rgba(214, 49, 32, 0.52)',
      dayFrameInner: '#fed7aa',
      dayShadow: 'rgba(180, 40, 20, 0.12)',
      dayText: '#29130d',
      dayTextSub: '#694438',
      dayTextMuted: '#916e63',
      dayAccent: '#d63120',
      dayAccentStrong: '#a62114',
      daySecondary: '#f59e0b',
      dayTagBg: '#ffedd5',
      dayTagText: '#9a3412',
      dayUserBubble: '#ffe8d6',
      dayStageSkyTop: '#ffbe8a',
      dayStageSkyBot: '#fff0db',
      dayStageGroundTop: '#8cc468',
      dayStageGroundBot: '#5b913d',
      dayPadBg: 'rgba(234, 88, 12, 0.22)',
      dayPadBorder: '#f97316',
      pokeballTop: '#dc3522',
      nightBgApp: 'radial-gradient(circle at 15% 12%, #42170e 0%, #1a0a08 55%, #0d0504 100%)',
      nightPanel: 'rgba(36, 17, 13, 0.84)',
      nightPanelSolid: '#24110d',
      nightCard: 'rgba(56, 26, 19, 0.72)',
      nightCardHover: 'rgba(77, 36, 26, 0.86)',
      nightTopbarBg: 'linear-gradient(90deg, #69190e 0%, #992a14 100%)',
      nightTopbarInset: '#fbbf24',
      nightBorder: 'rgba(251, 146, 60, 0.26)',
      nightBorderStrong: 'rgba(251, 146, 60, 0.58)',
      nightFrameInner: '#632a19',
      nightShadow: 'rgba(14, 4, 2, 0.54)',
      nightAccent: '#fb923c',
      nightAccentStrong: '#ea580c',
      nightSecondary: '#fde047',
      nightTagBg: 'rgba(251, 146, 60, 0.16)',
      nightUserBubble: 'rgba(234, 88, 12, 0.24)',
      nightStageSkyTop: '#2e110f',
      nightStageSkyBot: '#4d1f18',
      nightStageGroundTop: '#3b3322',
      nightStageGroundBot: '#211c13',
      nightPadBg: 'rgba(251, 146, 60, 0.2)',
      nightPadBorder: '#fb923c',
    }),
  },
  {
    id: 'g6_alphasapphire',
    gen: 6,
    nameCn: '阿尔法蓝宝石',
    shortCn: 'α蓝宝石',
    nameEn: 'Alpha Sapphire',
    regionCn: '丰缘 3DS',
    era: '3ds',
    hardwareLabel: '3DS 领航员 Plus',
    pattern: '3ds_pss',
    signatureFeature: '原始盖欧卡深海蔚蓝 + 海洋荧光青能量纹 · 清澈通透水波面板',
    swatches: ['#0369a1', '#eff9ff', '#06b6d4'],
    ...makeDualPalettes('3ds', {
      dayBgApp: 'linear-gradient(135deg, #cffafe 0%, #f0f9ff 55%, #dbeafe 100%)',
      dayPanel: 'rgba(248, 253, 255, 0.88)',
      dayCard: '#ffffff',
      dayCardHover: '#e6f7ff',
      dayTopbarBg: 'linear-gradient(90deg, #075985 0%, #0284c7 100%)',
      dayTopbarInset: '#22d3ee',
      dayBorder: 'rgba(2, 132, 199, 0.22)',
      dayBorderStrong: 'rgba(2, 132, 199, 0.52)',
      dayFrameInner: '#a5f3fc',
      dayShadow: 'rgba(7, 89, 133, 0.12)',
      dayText: '#0b2233',
      dayTextSub: '#3d6178',
      dayTextMuted: '#68899e',
      dayAccent: '#0284c7',
      dayAccentStrong: '#0369a1',
      daySecondary: '#06b6d4',
      dayTagBg: '#cffafe',
      dayTagText: '#155e75',
      dayUserBubble: '#d6f4ff',
      dayStageSkyTop: '#67d4fa',
      dayStageSkyBot: '#cff5ff',
      dayStageGroundTop: '#5fc4a5',
      dayStageGroundBot: '#369478',
      dayPadBg: 'rgba(6, 182, 212, 0.24)',
      dayPadBorder: '#06b6d4',
      pokeballTop: '#0284c7',
      nightBgApp: 'radial-gradient(circle at 15% 12%, #0c2f4d 0%, #071626 55%, #040b14 100%)',
      nightPanel: 'rgba(10, 27, 46, 0.84)',
      nightPanelSolid: '#0a1b2e',
      nightCard: 'rgba(16, 42, 69, 0.72)',
      nightCardHover: 'rgba(23, 59, 94, 0.86)',
      nightTopbarBg: 'linear-gradient(90deg, #083354 0%, #0c5280 100%)',
      nightTopbarInset: '#22d3ee',
      nightBorder: 'rgba(34, 211, 238, 0.24)',
      nightBorderStrong: 'rgba(34, 211, 238, 0.58)',
      nightFrameInner: '#154769',
      nightShadow: 'rgba(2, 8, 16, 0.54)',
      nightAccent: '#22d3ee',
      nightAccentStrong: '#0891b2',
      nightSecondary: '#38bdf8',
      nightTagBg: 'rgba(34, 211, 238, 0.16)',
      nightUserBubble: 'rgba(6, 182, 212, 0.22)',
      nightStageSkyTop: '#061d36',
      nightStageSkyBot: '#0f3961',
      nightStageGroundTop: '#133d42',
      nightStageGroundBot: '#0a2429',
      nightPadBg: 'rgba(34, 211, 238, 0.2)',
      nightPadBorder: '#22d3ee',
    }),
  },

  // =========================================================================
  // GEN 7 · 阿罗拉 & Let's Go（洛托姆图鉴活彩 / Switch 贴纸圆润时代）
  // =========================================================================
  {
    id: 'g7_sun',
    gen: 7,
    nameCn: '宝可梦 太阳',
    shortCn: '太阳',
    nameEn: 'Pokémon Sun',
    regionCn: '阿罗拉',
    era: '3ds',
    hardwareLabel: '3DS 洛托姆阳彩',
    pattern: '3ds_alola',
    signatureFeature: '索尔迦雷欧炽阳金橙 · 热带暖白面板 · 洛托姆橘红活力强调',
    swatches: ['#ea7215', '#fff8ec', '#f59e0b'],
    ...makeDualPalettes('3ds', {
      dayBgApp: 'linear-gradient(135deg, #fef3c7 0%, #fffbeb 55%, #ffedd5 100%)',
      dayPanel: 'rgba(255, 252, 245, 0.88)',
      dayCard: '#ffffff',
      dayCardHover: '#fef3d6',
      dayTopbarBg: 'linear-gradient(90deg, #d9610b 0%, #f59e0b 100%)',
      dayTopbarInset: '#fde047',
      dayBorder: 'rgba(217, 119, 6, 0.24)',
      dayBorderStrong: 'rgba(217, 119, 6, 0.54)',
      dayFrameInner: '#fde68a',
      dayShadow: 'rgba(180, 83, 9, 0.12)',
      dayText: '#291a08',
      dayTextSub: '#6b4f2b',
      dayTextMuted: '#947855',
      dayAccent: '#d96b0b',
      dayAccentStrong: '#b04e05',
      daySecondary: '#ef4444',
      dayTagBg: '#fef3c7',
      dayTagText: '#92400e',
      dayUserBubble: '#ffefc2',
      dayStageSkyTop: '#7dd3fc',
      dayStageSkyBot: '#fef3c7',
      dayStageGroundTop: '#86d470',
      dayStageGroundBot: '#4da348',
      dayPadBg: 'rgba(245, 158, 11, 0.24)',
      dayPadBorder: '#f59e0b',
      pokeballTop: '#ea7215',
      nightBgApp: 'radial-gradient(circle at 15% 12%, #3d240c 0%, #171008 55%, #0c0804 100%)',
      nightPanel: 'rgba(33, 22, 11, 0.84)',
      nightPanelSolid: '#21160b',
      nightCard: 'rgba(51, 34, 17, 0.72)',
      nightCardHover: 'rgba(71, 48, 24, 0.86)',
      nightTopbarBg: 'linear-gradient(90deg, #6b3508 0%, #99520b 100%)',
      nightTopbarInset: '#facc15',
      nightBorder: 'rgba(251, 191, 36, 0.25)',
      nightBorderStrong: 'rgba(251, 191, 36, 0.56)',
      nightFrameInner: '#5e3c16',
      nightShadow: 'rgba(12, 7, 2, 0.52)',
      nightAccent: '#fbbf24',
      nightAccentStrong: '#d97706',
      nightSecondary: '#fb923c',
      nightTagBg: 'rgba(251, 191, 36, 0.16)',
      nightUserBubble: 'rgba(217, 119, 6, 0.24)',
      nightStageSkyTop: '#1f1629',
      nightStageSkyBot: '#3d2838',
      nightStageGroundTop: '#333b24',
      nightStageGroundBot: '#1c2414',
      nightPadBg: 'rgba(251, 191, 36, 0.2)',
      nightPadBorder: '#fbbf24',
    }),
  },
  {
    id: 'g7_moon',
    gen: 7,
    nameCn: '宝可梦 月亮',
    shortCn: '月亮',
    nameEn: 'Pokémon Moon',
    regionCn: '阿罗拉',
    era: '3ds',
    hardwareLabel: '3DS 洛托姆星月',
    pattern: '3ds_alola',
    signatureFeature: '露奈雅拉星月靛紫 · 柔和月影淡紫面板 · 星辉银蓝点缀',
    swatches: ['#5b47c9', '#f4f2ff', '#38bdf8'],
    ...makeDualPalettes('3ds', {
      dayBgApp: 'linear-gradient(135deg, #e0e7ff 0%, #f5f3ff 55%, #ede9fe 100%)',
      dayPanel: 'rgba(252, 250, 255, 0.88)',
      dayCard: '#ffffff',
      dayCardHover: '#f0ecff',
      dayTopbarBg: 'linear-gradient(90deg, #4332a6 0%, #6d55e0 100%)',
      dayTopbarInset: '#93c5fd',
      dayBorder: 'rgba(91, 71, 201, 0.22)',
      dayBorderStrong: 'rgba(91, 71, 201, 0.52)',
      dayFrameInner: '#ddd6fe',
      dayShadow: 'rgba(67, 50, 166, 0.12)',
      dayText: '#191436',
      dayTextSub: '#51497a',
      dayTextMuted: '#7a73a1',
      dayAccent: '#5b47c9',
      dayAccentStrong: '#4332a6',
      daySecondary: '#38bdf8',
      dayTagBg: '#ede9fe',
      dayTagText: '#4c1d95',
      dayUserBubble: '#e8e4ff',
      dayStageSkyTop: '#96b6fa',
      dayStageSkyBot: '#e3e8ff',
      dayStageGroundTop: '#7cc496',
      dayStageGroundBot: '#4d916b',
      dayPadBg: 'rgba(99, 102, 241, 0.22)',
      dayPadBorder: '#6366f1',
      pokeballTop: '#6366f1',
      nightBgApp: 'radial-gradient(circle at 15% 12%, #241954 0%, #0e0b24 55%, #070514 100%)',
      nightPanel: 'rgba(20, 16, 46, 0.84)',
      nightPanelSolid: '#14102e',
      nightCard: 'rgba(32, 26, 71, 0.72)',
      nightCardHover: 'rgba(46, 37, 97, 0.86)',
      nightTopbarBg: 'linear-gradient(90deg, #271b66 0%, #3d2c91 100%)',
      nightTopbarInset: '#93c5fd',
      nightBorder: 'rgba(167, 139, 250, 0.26)',
      nightBorderStrong: 'rgba(167, 139, 250, 0.58)',
      nightFrameInner: '#362973',
      nightShadow: 'rgba(5, 3, 16, 0.54)',
      nightAccent: '#a78bfa',
      nightAccentStrong: '#7c3aed',
      nightSecondary: '#7dd3fc',
      nightTagBg: 'rgba(167, 139, 250, 0.18)',
      nightUserBubble: 'rgba(124, 58, 237, 0.24)',
      nightStageSkyTop: '#0e0b29',
      nightStageSkyBot: '#211952',
      nightStageGroundTop: '#1f3640',
      nightStageGroundBot: '#122129',
      nightPadBg: 'rgba(167, 139, 250, 0.2)',
      nightPadBorder: '#a78bfa',
    }),
  },
  {
    id: 'g7_ultrasun',
    gen: 7,
    nameCn: '究极之日',
    shortCn: '究极日',
    nameEn: 'Ultra Sun',
    regionCn: '阿罗拉',
    era: '3ds',
    hardwareLabel: '3DS 究极棱镜',
    pattern: '3ds_alola',
    signatureFeature: '黄昏之鬃棱镜暗金 × 炽橙虹彩边框 · 比普通太阳更炽烈锋芒',
    swatches: ['#c2410c', '#fff7ed', '#eab308'],
    ...makeDualPalettes('3ds', {
      dayBgApp: 'linear-gradient(135deg, #fde68a 0%, #fff7ed 50%, #fed7aa 100%)',
      dayPanel: 'rgba(255, 250, 244, 0.88)',
      dayCard: '#ffffff',
      dayCardHover: '#ffedd5',
      dayTopbarBg: 'linear-gradient(90deg, #9a240c 0%, #ea580c 55%, #f59e0b 100%)',
      dayTopbarInset: '#38bdf8', // Necrozma prism glint!
      dayBorder: 'rgba(234, 88, 12, 0.26)',
      dayBorderStrong: 'rgba(194, 65, 12, 0.58)',
      dayFrameInner: '#fdba74',
      dayShadow: 'rgba(154, 52, 18, 0.14)',
      dayText: '#261409',
      dayTextSub: '#66412a',
      dayTextMuted: '#8f6951',
      dayAccent: '#c2410c',
      dayAccentStrong: '#9a3412',
      daySecondary: '#0ea5e9',
      dayTagBg: '#ffedd5',
      dayTagText: '#9a3412',
      dayUserBubble: '#ffe7cc',
      dayStageSkyTop: '#f5b56e',
      dayStageSkyBot: '#ffefc7',
      dayStageGroundTop: '#8cc468',
      dayStageGroundBot: '#5b8f3e',
      dayPadBg: 'rgba(234, 88, 12, 0.24)',
      dayPadBorder: '#ea580c',
      pokeballTop: '#c2410c',
      nightBgApp: 'radial-gradient(circle at 15% 12%, #471d0a 0%, #140b08 55%, #080404 100%)',
      nightPanel: 'rgba(33, 18, 11, 0.85)',
      nightPanelSolid: '#21120b',
      nightCard: 'rgba(51, 28, 16, 0.74)',
      nightCardHover: 'rgba(71, 39, 22, 0.88)',
      nightTopbarBg: 'linear-gradient(90deg, #59160a 0%, #9a3412 65%, #b45309 100%)',
      nightTopbarInset: '#38bdf8',
      nightBorder: 'rgba(251, 146, 60, 0.28)',
      nightBorderStrong: 'rgba(251, 191, 36, 0.62)',
      nightFrameInner: '#633216',
      nightShadow: 'rgba(10, 4, 2, 0.56)',
      nightAccent: '#fb923c',
      nightAccentStrong: '#ea580c',
      nightSecondary: '#38bdf8',
      nightTagBg: 'rgba(251, 146, 60, 0.18)',
      nightUserBubble: 'rgba(234, 88, 12, 0.26)',
      nightStageSkyTop: '#261019',
      nightStageSkyBot: '#472122',
      nightStageGroundTop: '#36321f',
      nightStageGroundBot: '#1f1c11',
      nightPadBg: 'rgba(251, 191, 36, 0.22)',
      nightPadBorder: '#fb923c',
    }),
  },
  {
    id: 'g7_ultramoon',
    gen: 7,
    nameCn: '究极之月',
    shortCn: '究极月',
    nameEn: 'Ultra Moon',
    regionCn: '阿罗拉',
    era: '3ds',
    hardwareLabel: '3DS 究极空间',
    pattern: '3ds_alola',
    signatureFeature: '拂晓之翼深空幻紫 × 究极之洞青紫棱彩 · 神秘星云层次',
    swatches: ['#4f46e5', '#f2f0ff', '#22d3ee'],
    ...makeDualPalettes('3ds', {
      dayBgApp: 'linear-gradient(135deg, #c7d2fe 0%, #eef2ff 50%, #cffafe 100%)',
      dayPanel: 'rgba(248, 250, 255, 0.88)',
      dayCard: '#ffffff',
      dayCardHover: '#e8ecff',
      dayTopbarBg: 'linear-gradient(90deg, #312e81 0%, #4f46e5 60%, #0891b2 100%)',
      dayTopbarInset: '#22d3ee',
      dayBorder: 'rgba(79, 70, 229, 0.24)',
      dayBorderStrong: 'rgba(79, 70, 229, 0.56)',
      dayFrameInner: '#c7d2fe',
      dayShadow: 'rgba(49, 46, 129, 0.14)',
      dayText: '#141538',
      dayTextSub: '#474a7d',
      dayTextMuted: '#7275a3',
      dayAccent: '#4f46e5',
      dayAccentStrong: '#3730a3',
      daySecondary: '#06b6d4',
      dayTagBg: '#e0e7ff',
      dayTagText: '#3730a3',
      dayUserBubble: '#e0e9ff',
      dayStageSkyTop: '#818cf8',
      dayStageSkyBot: '#e0e7ff',
      dayStageGroundTop: '#6ec4a8',
      dayStageGroundBot: '#439178',
      dayPadBg: 'rgba(79, 70, 229, 0.22)',
      dayPadBorder: '#06b6d4',
      pokeballTop: '#4f46e5',
      nightBgApp: 'radial-gradient(circle at 15% 12%, #1e1b5c 0%, #0a0a24 55%, #050512 100%)',
      nightPanel: 'rgba(15, 16, 46, 0.85)',
      nightPanelSolid: '#0f102e',
      nightCard: 'rgba(25, 28, 74, 0.74)',
      nightCardHover: 'rgba(36, 41, 102, 0.88)',
      nightTopbarBg: 'linear-gradient(90deg, #1e1b59 0%, #3730a3 65%, #155e75 100%)',
      nightTopbarInset: '#22d3ee',
      nightBorder: 'rgba(129, 140, 248, 0.28)',
      nightBorderStrong: 'rgba(34, 211, 238, 0.6)',
      nightFrameInner: '#2e3178',
      nightShadow: 'rgba(3, 4, 16, 0.58)',
      nightAccent: '#818cf8',
      nightAccentStrong: '#6366f1',
      nightSecondary: '#22d3ee',
      nightTagBg: 'rgba(129, 140, 248, 0.18)',
      nightUserBubble: 'rgba(79, 70, 229, 0.26)',
      nightStageSkyTop: '#0a0b2e',
      nightStageSkyBot: '#1b2059',
      nightStageGroundTop: '#163842',
      nightStageGroundBot: '#0d2229',
      nightPadBg: 'rgba(34, 211, 238, 0.2)',
      nightPadBorder: '#818cf8',
    }),
  },
  {
    id: 'g7_lgp',
    gen: 7,
    nameCn: 'Let\'s Go! 皮卡丘',
    shortCn: 'LG皮卡丘',
    nameEn: 'Let\'s Go, Pikachu!',
    regionCn: '关都 Switch',
    era: 'switch',
    hardwareLabel: 'Switch 轻萌明黄',
    pattern: 'switch_lgpe',
    signatureFeature: '皮卡丘奶油明黄大圆角 · 轻快软萌贴纸卡片 · 电气绯红脸颊点缀',
    swatches: ['#f5c400', '#fffdf2', '#ef4444'],
    ...makeDualPalettes('switch', {
      dayBgApp: 'linear-gradient(135deg, #fef9c3 0%, #fffef5 55%, #fef3c7 100%)',
      dayPanel: 'rgba(255, 254, 247, 0.9)',
      dayCard: '#ffffff',
      dayCardHover: '#fef9d6',
      dayTopbarBg: 'linear-gradient(90deg, #f0b800 0%, #facc15 100%)',
      dayTopbarText: '#261a02',
      dayTopbarInset: '#ef4444',
      dayNavText: '#422e06',
      dayNavActiveBg: '#261a02',
      dayNavActiveText: '#fde047',
      dayBorder: 'rgba(202, 138, 4, 0.26)',
      dayBorderStrong: 'rgba(180, 83, 9, 0.5)',
      dayFrameInner: '#fef08a',
      dayShadow: 'rgba(161, 98, 7, 0.12)',
      dayText: '#261a04',
      dayTextSub: '#695224',
      dayTextMuted: '#917a4d',
      dayAccent: '#dc2626',
      dayAccentStrong: '#b91c1c',
      daySecondary: '#eab308',
      dayTagBg: '#fef08a',
      dayTagText: '#713f12',
      dayUserBubble: '#fef3c7',
      dayStageSkyTop: '#8ad9ff',
      dayStageSkyBot: '#e0f6ff',
      dayStageGroundTop: '#8fd96c',
      dayStageGroundBot: '#5ca840',
      dayPadBg: 'rgba(234, 179, 8, 0.25)',
      dayPadBorder: '#eab308',
      pokeballTop: '#f5c400',
      nightBgApp: 'radial-gradient(circle at 15% 12%, #332a0d 0%, #17140a 55%, #0c0a05 100%)',
      nightPanel: 'rgba(30, 26, 13, 0.85)',
      nightPanelSolid: '#1e1a0d',
      nightCard: 'rgba(46, 39, 19, 0.74)',
      nightCardHover: 'rgba(64, 54, 26, 0.88)',
      nightTopbarBg: 'linear-gradient(90deg, #523e08 0%, #785a0c 100%)',
      nightTopbarInset: '#ef4444',
      nightBorder: 'rgba(250, 204, 21, 0.25)',
      nightBorderStrong: 'rgba(250, 204, 21, 0.56)',
      nightFrameInner: '#544315',
      nightShadow: 'rgba(10, 8, 2, 0.54)',
      nightAccent: '#fde047',
      nightAccentStrong: '#eab308',
      nightSecondary: '#f87171',
      nightTagBg: 'rgba(250, 204, 21, 0.16)',
      nightUserBubble: 'rgba(202, 138, 4, 0.24)',
      nightStageSkyTop: '#1a1a29',
      nightStageSkyBot: '#2e2b42',
      nightStageGroundTop: '#2c3d22',
      nightStageGroundBot: '#192414',
      nightPadBg: 'rgba(250, 204, 21, 0.2)',
      nightPadBorder: '#fde047',
    }),
  },
  {
    id: 'g7_lge',
    gen: 7,
    nameCn: 'Let\'s Go! 伊布',
    shortCn: 'LG伊布',
    nameEn: 'Let\'s Go, Eevee!',
    regionCn: '关都 Switch',
    era: 'switch',
    hardwareLabel: 'Switch 轻萌焦糖',
    pattern: 'switch_lgpe',
    signatureFeature: '伊布暖焦糖奶茶配色 · 毛绒奶油米白卡片 · 柔和暖棕贴纸圆角',
    swatches: ['#a66a38', '#fcf7f0', '#e5b887'],
    ...makeDualPalettes('switch', {
      dayBgApp: 'linear-gradient(135deg, #f5e6d3 0%, #fdf9f3 55%, #f5ece0 100%)',
      dayPanel: 'rgba(254, 250, 245, 0.9)',
      dayCard: '#ffffff',
      dayCardHover: '#f7ece0',
      dayTopbarBg: 'linear-gradient(90deg, #8c5326 0%, #b5743f 100%)',
      dayTopbarInset: '#f5d0a9',
      dayBorder: 'rgba(166, 106, 56, 0.25)',
      dayBorderStrong: 'rgba(140, 83, 38, 0.52)',
      dayFrameInner: '#edd3b7',
      dayShadow: 'rgba(120, 72, 34, 0.12)',
      dayText: '#2b1b0e',
      dayTextSub: '#6b4f3a',
      dayTextMuted: '#947964',
      dayAccent: '#a6622c',
      dayAccentStrong: '#82491d',
      daySecondary: '#d97706',
      dayTagBg: '#f3e1ce',
      dayTagText: '#6b3e19',
      dayUserBubble: '#f7e7d5',
      dayStageSkyTop: '#9ed7fa',
      dayStageSkyBot: '#e8f5ff',
      dayStageGroundTop: '#8fd173',
      dayStageGroundBot: '#5c9c46',
      dayPadBg: 'rgba(181, 116, 63, 0.24)',
      dayPadBorder: '#b5743f',
      pokeballTop: '#b5743f',
      nightBgApp: 'radial-gradient(circle at 15% 12%, #332013 0%, #17100b 55%, #0c0805 100%)',
      nightPanel: 'rgba(31, 21, 15, 0.85)',
      nightPanelSolid: '#1f150f',
      nightCard: 'rgba(48, 33, 23, 0.74)',
      nightCardHover: 'rgba(66, 46, 32, 0.88)',
      nightTopbarBg: 'linear-gradient(90deg, #4f2e18 0%, #734424 100%)',
      nightTopbarInset: '#e5b887',
      nightBorder: 'rgba(229, 184, 135, 0.24)',
      nightBorderStrong: 'rgba(229, 184, 135, 0.54)',
      nightFrameInner: '#593c28',
      nightShadow: 'rgba(10, 6, 3, 0.54)',
      nightAccent: '#e5b887',
      nightAccentStrong: '#c28446',
      nightSecondary: '#fbbf24',
      nightTagBg: 'rgba(229, 184, 135, 0.16)',
      nightUserBubble: 'rgba(181, 116, 63, 0.24)',
      nightStageSkyTop: '#1c1626',
      nightStageSkyBot: '#30253b',
      nightStageGroundTop: '#333626',
      nightStageGroundBot: '#1d2116',
      nightPadBg: 'rgba(229, 184, 135, 0.2)',
      nightPadBorder: '#e5b887',
    }),
  },

  // =========================================================================
  // GEN 8 · 伽勒尔 & 神奥复刻 & 洗翠（Switch 竞技场撞色 / 和纸墨韵）
  // =========================================================================
  {
    id: 'g8_sword',
    gen: 8,
    nameCn: '宝可梦 剑',
    shortCn: '剑',
    nameEn: 'Pokémon Sword',
    regionCn: '伽勒尔',
    era: 'switch',
    hardwareLabel: 'Switch 伽勒尔竞技场',
    pattern: 'galar_stadium',
    signatureFeature: '苍响电光青蓝主色 × 极巨品红斜切撞色条 · 伽勒尔球衣竞技场潮流风',
    swatches: ['#00a0e9', '#f2f7fb', '#e6006e'],
    ...makeDualPalettes('switch', {
      dayBgApp: 'linear-gradient(135deg, #dff4ff 0%, #f5faff 55%, #fce7f3 100%)',
      dayPanel: 'rgba(252, 254, 255, 0.9)',
      dayCard: '#ffffff',
      dayCardHover: '#eaf7ff',
      dayTopbarBg: 'linear-gradient(105deg, #0082c8 0%, #00a0e9 72%, #e6006e 100%)',
      dayTopbarInset: '#e6006e',
      dayBorder: 'rgba(0, 160, 233, 0.25)',
      dayBorderStrong: 'rgba(0, 130, 200, 0.56)',
      dayFrameInner: '#bae6fd',
      dayShadow: 'rgba(0, 130, 200, 0.13)',
      dayText: '#0c1c2c',
      dayTextSub: '#435b73',
      dayTextMuted: '#6d859c',
      dayAccent: '#0090d4',
      dayAccentStrong: '#006ca3',
      daySecondary: '#e6006e',
      dayTagBg: '#dcf2ff',
      dayTagText: '#075985',
      dayUserBubble: '#def3ff',
      dayStageSkyTop: '#7ccdf7',
      dayStageSkyBot: '#e3f5ff',
      dayStageGroundTop: '#6ec77e',
      dayStageGroundBot: '#429654',
      dayPadBg: 'rgba(0, 160, 233, 0.24)',
      dayPadBorder: '#e6006e',
      pokeballTop: '#00a0e9',
      nightBgApp: 'radial-gradient(circle at 12% 10%, #0d2b45 0%, #0a101d 55%, #1a0b19 100%)',
      nightPanel: 'rgba(13, 23, 41, 0.85)',
      nightPanelSolid: '#0d1729',
      nightCard: 'rgba(20, 35, 61, 0.74)',
      nightCardHover: 'rgba(29, 49, 84, 0.88)',
      nightTopbarBg: 'linear-gradient(105deg, #0a3d66 0%, #0e588a 75%, #8a0f4a 100%)',
      nightTopbarInset: '#f43f8e',
      nightBorder: 'rgba(56, 189, 248, 0.26)',
      nightBorderStrong: 'rgba(56, 189, 248, 0.6)',
      nightFrameInner: '#1a3f66',
      nightShadow: 'rgba(3, 6, 14, 0.56)',
      nightAccent: '#38bdf8',
      nightAccentStrong: '#0284c7',
      nightSecondary: '#f43f8e',
      nightTagBg: 'rgba(56, 189, 248, 0.16)',
      nightUserBubble: 'rgba(0, 160, 233, 0.24)',
      nightStageSkyTop: '#091b33',
      nightStageSkyBot: '#153459',
      nightStageGroundTop: '#193d37',
      nightStageGroundBot: '#0e2421',
      nightPadBg: 'rgba(56, 189, 248, 0.22)',
      nightPadBorder: '#f43f8e',
    }),
  },
  {
    id: 'g8_shield',
    gen: 8,
    nameCn: '宝可梦 盾',
    shortCn: '盾',
    nameEn: 'Pokémon Shield',
    regionCn: '伽勒尔',
    era: 'switch',
    hardwareLabel: 'Switch 伽勒尔竞技场',
    pattern: 'galar_stadium',
    signatureFeature: '藏玛然特极巨品红主色 × 电光青蓝斜切撞色条 · 热血体育馆灯光',
    swatches: ['#e6006e', '#fdf2f8', '#00a0e9'],
    ...makeDualPalettes('switch', {
      dayBgApp: 'linear-gradient(135deg, #fce7f3 0%, #fff5fa 55%, #e0f2fe 100%)',
      dayPanel: 'rgba(255, 252, 254, 0.9)',
      dayCard: '#ffffff',
      dayCardHover: '#fdebf4',
      dayTopbarBg: 'linear-gradient(105deg, #b80058 0%, #e6006e 72%, #00a0e9 100%)',
      dayTopbarInset: '#00a0e9',
      dayBorder: 'rgba(230, 0, 110, 0.24)',
      dayBorderStrong: 'rgba(200, 0, 96, 0.56)',
      dayFrameInner: '#fbcfe8',
      dayShadow: 'rgba(184, 0, 88, 0.13)',
      dayText: '#290d1c',
      dayTextSub: '#6b4157',
      dayTextMuted: '#946c81',
      dayAccent: '#d90068',
      dayAccentStrong: '#a6004f',
      daySecondary: '#00a0e9',
      dayTagBg: '#fce7f3',
      dayTagText: '#9d174d',
      dayUserBubble: '#fde4f2',
      dayStageSkyTop: '#f5a8d2',
      dayStageSkyBot: '#ffebf6',
      dayStageGroundTop: '#73c782',
      dayStageGroundBot: '#469657',
      dayPadBg: 'rgba(230, 0, 110, 0.22)',
      dayPadBorder: '#00a0e9',
      pokeballTop: '#e6006e',
      nightBgApp: 'radial-gradient(circle at 12% 10%, #420c2c 0%, #140a16 55%, #091829 100%)',
      nightPanel: 'rgba(33, 13, 28, 0.85)',
      nightPanelSolid: '#210d1c',
      nightCard: 'rgba(51, 20, 43, 0.74)',
      nightCardHover: 'rgba(71, 28, 60, 0.88)',
      nightTopbarBg: 'linear-gradient(105deg, #6e0c3c 0%, #9c1456 75%, #0c5882 100%)',
      nightTopbarInset: '#38bdf8',
      nightBorder: 'rgba(244, 114, 182, 0.26)',
      nightBorderStrong: 'rgba(244, 114, 182, 0.6)',
      nightFrameInner: '#632048',
      nightShadow: 'rgba(12, 3, 10, 0.56)',
      nightAccent: '#f472b6',
      nightAccentStrong: '#db2777',
      nightSecondary: '#38bdf8',
      nightTagBg: 'rgba(244, 114, 182, 0.16)',
      nightUserBubble: 'rgba(230, 0, 110, 0.24)',
      nightStageSkyTop: '#290c22',
      nightStageSkyBot: '#4a183b',
      nightStageGroundTop: '#223836',
      nightStageGroundBot: '#132422',
      nightPadBg: 'rgba(244, 114, 182, 0.22)',
      nightPadBorder: '#38bdf8',
    }),
  },
  {
    id: 'g8_bd',
    gen: 8,
    nameCn: '晶灿钻石',
    shortCn: '晶灿钻',
    nameEn: 'Brilliant Diamond',
    regionCn: '神奥 Switch',
    era: 'switch',
    hardwareLabel: 'Switch 晶透重制',
    pattern: '3ds_pss',
    signatureFeature: '比原版钻石更澄净通透的现代水晶玻璃蓝 · 清亮银白高光边',
    swatches: ['#2563eb', '#eff6ff', '#60a5fa'],
    ...makeDualPalettes('switch', {
      dayBgApp: 'linear-gradient(135deg, #dbeafe 0%, #f8fbff 55%, #e0e7ff 100%)',
      dayPanel: 'rgba(255, 255, 255, 0.9)',
      dayCard: '#ffffff',
      dayCardHover: '#edf4ff',
      dayTopbarBg: 'linear-gradient(90deg, #1d4ed8 0%, #3b82f6 100%)',
      dayTopbarInset: '#93c5fd',
      dayBorder: 'rgba(59, 130, 246, 0.22)',
      dayBorderStrong: 'rgba(37, 99, 235, 0.52)',
      dayFrameInner: '#bfdbfe',
      dayShadow: 'rgba(37, 99, 235, 0.11)',
      dayText: '#0f1b33',
      dayTextSub: '#475c82',
      dayTextMuted: '#7287ab',
      dayAccent: '#2563eb',
      dayAccentStrong: '#1d4ed8',
      daySecondary: '#38bdf8',
      dayTagBg: '#dbeafe',
      dayTagText: '#1e40af',
      dayUserBubble: '#e0edff',
      dayStageSkyTop: '#93c5fd',
      dayStageSkyBot: '#eff6ff',
      dayStageGroundTop: '#7cc78c',
      dayStageGroundBot: '#4d9661',
      dayPadBg: 'rgba(59, 130, 246, 0.22)',
      dayPadBorder: '#3b82f6',
      pokeballTop: '#2563eb',
      nightBgApp: 'radial-gradient(circle at 15% 12%, #132554 0%, #091024 55%, #050814 100%)',
      nightPanel: 'rgba(15, 24, 48, 0.84)',
      nightPanelSolid: '#0f1830',
      nightCard: 'rgba(24, 38, 74, 0.74)',
      nightCardHover: 'rgba(34, 54, 102, 0.88)',
      nightTopbarBg: 'linear-gradient(90deg, #162e6b 0%, #1e40af 100%)',
      nightTopbarInset: '#93c5fd',
      nightBorder: 'rgba(96, 165, 250, 0.26)',
      nightBorderStrong: 'rgba(147, 197, 253, 0.6)',
      nightFrameInner: '#243e7d',
      nightShadow: 'rgba(3, 6, 18, 0.54)',
      nightAccent: '#93c5fd',
      nightAccentStrong: '#3b82f6',
      nightSecondary: '#38bdf8',
      nightTagBg: 'rgba(96, 165, 250, 0.18)',
      nightUserBubble: 'rgba(59, 130, 246, 0.24)',
      nightStageSkyTop: '#0b1838',
      nightStageSkyBot: '#183166',
      nightStageGroundTop: '#1b3d42',
      nightStageGroundBot: '#0f2529',
      nightPadBg: 'rgba(147, 197, 253, 0.2)',
      nightPadBorder: '#93c5fd',
    }),
  },
  {
    id: 'g8_sp',
    gen: 8,
    nameCn: '明亮珍珠',
    shortCn: '明亮珠',
    nameEn: 'Shining Pearl',
    regionCn: '神奥 Switch',
    era: 'switch',
    hardwareLabel: 'Switch 温润樱珠',
    pattern: '3ds_pss',
    signatureFeature: '温润樱粉珍珠母贝质感 · 柔和琉璃圆角 · 浅紫微光',
    swatches: ['#db2777', '#fdf2f8', '#f472b6'],
    ...makeDualPalettes('switch', {
      dayBgApp: 'linear-gradient(135deg, #fce7f3 0%, #fff7fb 55%, #f3e8ff 100%)',
      dayPanel: 'rgba(255, 252, 254, 0.9)',
      dayCard: '#ffffff',
      dayCardHover: '#fdf0f7',
      dayTopbarBg: 'linear-gradient(90deg, #be185d 0%, #ec4899 100%)',
      dayTopbarInset: '#f9a8d4',
      dayBorder: 'rgba(219, 39, 119, 0.22)',
      dayBorderStrong: 'rgba(219, 39, 119, 0.52)',
      dayFrameInner: '#fbcfe8',
      dayShadow: 'rgba(190, 24, 93, 0.11)',
      dayText: '#2b1021',
      dayTextSub: '#6b435c',
      dayTextMuted: '#946e86',
      dayAccent: '#db2777',
      dayAccentStrong: '#be185d',
      daySecondary: '#a855f7',
      dayTagBg: '#fce7f3',
      dayTagText: '#9d174d',
      dayUserBubble: '#fde4f2',
      dayStageSkyTop: '#f9a8d4',
      dayStageSkyBot: '#fdf2f8',
      dayStageGroundTop: '#8cc788',
      dayStageGroundBot: '#5c965b',
      dayPadBg: 'rgba(236, 72, 153, 0.2)',
      dayPadBorder: '#ec4899',
      pokeballTop: '#ec4899',
      nightBgApp: 'radial-gradient(circle at 15% 12%, #3d122e 0%, #170914 55%, #0c040b 100%)',
      nightPanel: 'rgba(33, 14, 28, 0.84)',
      nightPanelSolid: '#210e1c',
      nightCard: 'rgba(54, 22, 46, 0.74)',
      nightCardHover: 'rgba(74, 31, 63, 0.88)',
      nightTopbarBg: 'linear-gradient(90deg, #66143d 0%, #9d174d 100%)',
      nightTopbarInset: '#f9a8d4',
      nightBorder: 'rgba(244, 114, 182, 0.26)',
      nightBorderStrong: 'rgba(249, 168, 212, 0.6)',
      nightFrameInner: '#63224a',
      nightShadow: 'rgba(12, 3, 10, 0.54)',
      nightAccent: '#f9a8d4',
      nightAccentStrong: '#ec4899',
      nightSecondary: '#c084fc',
      nightTagBg: 'rgba(244, 114, 182, 0.18)',
      nightUserBubble: 'rgba(219, 39, 119, 0.24)',
      nightStageSkyTop: '#260d24',
      nightStageSkyBot: '#451840',
      nightStageGroundTop: '#2c3336',
      nightStageGroundBot: '#181d21',
      nightPadBg: 'rgba(249, 168, 212, 0.2)',
      nightPadBorder: '#f9a8d4',
    }),
  },
  {
    id: 'g8_pla',
    gen: 8,
    nameCn: '传说 阿尔宙斯',
    shortCn: '阿尔宙斯',
    nameEn: 'Legends: Arceus',
    regionCn: '洗翠',
    era: 'switch',
    hardwareLabel: 'Switch 洗翠和纸',
    pattern: 'hisui_washi',
    signatureFeature: '洗翠和纸宣纸肌理 · 银河队墨青藏蓝顶栏 · 朱砂印章与阿尔宙斯金箔星纹',
    swatches: ['#2b4c5e', '#f3ead6', '#c9972e'],
    ...makeDualPalettes('switch', {
      dayBgApp: 'linear-gradient(135deg, #e8dec5 0%, #f5eedb 55%, #e5dac0 100%)',
      dayPanel: 'rgba(246, 239, 222, 0.92)',
      dayCard: '#faf4e6',
      dayCardHover: '#efe5cc',
      dayInput: '#fffcf4',
      dayTopbarBg: 'linear-gradient(90deg, #1f3947 0%, #2d5163 100%)',
      dayTopbarInset: '#d4a338', // Arceus gold wheel trim!
      dayBorder: 'rgba(92, 74, 46, 0.34)',
      dayBorderStrong: 'rgba(43, 76, 94, 0.65)',
      dayFrameInner: '#d9c598',
      dayShadow: 'rgba(54, 42, 24, 0.16)',
      dayText: '#241e16',
      dayTextSub: '#594e3e',
      dayTextMuted: '#807462',
      dayAccent: '#b83c28', // Vermilion seal stamp!
      dayAccentStrong: '#8f2918',
      daySecondary: '#b8861e',
      dayTagBg: '#ebe0c3',
      dayTagText: '#4a3a1e',
      dayUserBubble: '#ede4cc',
      dayStageSkyTop: '#9fc5cf',
      dayStageSkyBot: '#e8ecd8',
      dayStageGroundTop: '#8fb36b',
      dayStageGroundBot: '#5c7d42',
      dayPadBg: 'rgba(201, 151, 46, 0.25)',
      dayPadBorder: '#c9972e',
      pokeballTop: '#b83c28',
      nightBgApp: 'radial-gradient(circle at 18% 12%, #1d2e38 0%, #10161c 55%, #080b0f 100%)',
      nightPanel: 'rgba(19, 27, 33, 0.88)',
      nightPanelSolid: '#131b21',
      nightCard: 'rgba(28, 39, 46, 0.78)',
      nightCardHover: 'rgba(40, 54, 64, 0.9)',
      nightTopbarBg: 'linear-gradient(90deg, #15252e 0%, #223b4a 100%)',
      nightTopbarInset: '#e5b84b',
      nightBorder: 'rgba(212, 163, 56, 0.28)',
      nightBorderStrong: 'rgba(229, 184, 75, 0.6)',
      nightFrameInner: '#364954',
      nightShadow: 'rgba(3, 5, 8, 0.62)',
      nightText: '#f2ead9',
      nightTextSub: '#bfb49f',
      nightTextMuted: '#8c8270',
      nightAccent: '#e5b84b',
      nightAccentStrong: '#c9972e',
      nightSecondary: '#f87171',
      nightTagBg: 'rgba(212, 163, 56, 0.16)',
      nightUserBubble: 'rgba(45, 81, 99, 0.36)',
      nightStageSkyTop: '#0f1c26',
      nightStageSkyBot: '#1e3542',
      nightStageGroundTop: '#263829',
      nightStageGroundBot: '#152117',
      nightPadBg: 'rgba(229, 184, 75, 0.2)',
      nightPadBorder: '#e5b84b',
    }),
  },

  // =========================================================================
  // GEN 9 · 帕底亚（Switch 学院徽章 × 太晶棱镜时代）
  // =========================================================================
  {
    id: 'g9_scarlet',
    gen: 9,
    nameCn: '宝可梦 朱',
    shortCn: '朱',
    nameEn: 'Pokémon Scarlet',
    regionCn: '帕底亚',
    era: 'switch',
    hardwareLabel: 'Switch 橘子学院',
    pattern: 'paldea_tera',
    signatureFeature: '故勒顿橘子学院暖朱红 × 橘金条纹 · 帕底亚太晶结晶棱面暗纹',
    swatches: ['#d6381c', '#fff7f2', '#f59e0b'],
    ...makeDualPalettes('switch', {
      dayBgApp: 'linear-gradient(135deg, #ffedd5 0%, #fff9f5 52%, #fee2e2 100%)',
      dayPanel: 'rgba(255, 252, 249, 0.9)',
      dayCard: '#ffffff',
      dayCardHover: '#fff1e6',
      dayTopbarBg: 'linear-gradient(95deg, #b82914 0%, #e0461e 72%, #f59e0b 100%)',
      dayTopbarInset: '#fbbf24',
      dayBorder: 'rgba(214, 56, 28, 0.24)',
      dayBorderStrong: 'rgba(214, 56, 28, 0.54)',
      dayFrameInner: '#fed7aa',
      dayShadow: 'rgba(184, 41, 20, 0.12)',
      dayText: '#26120c',
      dayTextSub: '#694438',
      dayTextMuted: '#916e63',
      dayAccent: '#d6381c',
      dayAccentStrong: '#a62610',
      daySecondary: '#f59e0b',
      dayTagBg: '#ffedd5',
      dayTagText: '#9a3412',
      dayUserBubble: '#ffe7d9',
      dayStageSkyTop: '#8ad4ff',
      dayStageSkyBot: '#fff0db',
      dayStageGroundTop: '#8cc969',
      dayStageGroundBot: '#5c943e',
      dayPadBg: 'rgba(234, 88, 12, 0.22)',
      dayPadBorder: '#f59e0b',
      pokeballTop: '#e0461e',
      nightBgApp: 'radial-gradient(circle at 14% 10%, #40160f 0%, #160a09 54%, #0b0505 100%)',
      nightPanel: 'rgba(33, 15, 13, 0.84)',
      nightPanelSolid: '#210f0d',
      nightCard: 'rgba(51, 23, 19, 0.72)',
      nightCardHover: 'rgba(71, 32, 26, 0.86)',
      nightTopbarBg: 'linear-gradient(95deg, #6b180c 0%, #992a14 74%, #b45309 100%)',
      nightTopbarInset: '#fbbf24',
      nightBorder: 'rgba(251, 146, 60, 0.26)',
      nightBorderStrong: 'rgba(251, 146, 60, 0.58)',
      nightFrameInner: '#5e281d',
      nightShadow: 'rgba(12, 4, 3, 0.54)',
      nightAccent: '#fb923c',
      nightAccentStrong: '#ea580c',
      nightSecondary: '#fbbf24',
      nightTagBg: 'rgba(251, 146, 60, 0.16)',
      nightUserBubble: 'rgba(224, 70, 30, 0.24)',
      nightStageSkyTop: '#291014',
      nightStageSkyBot: '#471e1c',
      nightStageGroundTop: '#363322',
      nightStageGroundBot: '#1f1d13',
      nightPadBg: 'rgba(251, 146, 60, 0.2)',
      nightPadBorder: '#fbbf24',
    }),
  },
  {
    id: 'g9_violet',
    gen: 9,
    nameCn: '宝可梦 紫',
    shortCn: '紫',
    nameEn: 'Pokémon Violet',
    regionCn: '帕底亚',
    era: 'switch',
    hardwareLabel: 'Switch 葡萄学院',
    pattern: 'paldea_tera',
    signatureFeature: '密勒顿葡萄学院深幻紫 × 未来电光青条纹 · 太晶结晶科技光晕',
    swatches: ['#6d28d9', '#f5f3ff', '#38bdf8'],
    ...makeDualPalettes('switch', {
      dayBgApp: 'linear-gradient(135deg, #ede9fe 0%, #f8f7ff 52%, #e0f2fe 100%)',
      dayPanel: 'rgba(253, 252, 255, 0.9)',
      dayCard: '#ffffff',
      dayCardHover: '#f2eeff',
      dayTopbarBg: 'linear-gradient(95deg, #4c1d95 0%, #6d28d9 72%, #0284c7 100%)',
      dayTopbarInset: '#38bdf8',
      dayBorder: 'rgba(109, 40, 217, 0.22)',
      dayBorderStrong: 'rgba(109, 40, 217, 0.54)',
      dayFrameInner: '#ddd6fe',
      dayShadow: 'rgba(76, 29, 149, 0.12)',
      dayText: '#191133',
      dayTextSub: '#514675',
      dayTextMuted: '#7b709c',
      dayAccent: '#6d28d9',
      dayAccentStrong: '#5b21b6',
      daySecondary: '#0ea5e9',
      dayTagBg: '#ede9fe',
      dayTagText: '#5b21b6',
      dayUserBubble: '#ebe6ff',
      dayStageSkyTop: '#8cc4fa',
      dayStageSkyBot: '#ebe8ff',
      dayStageGroundTop: '#73c796',
      dayStageGroundBot: '#469469',
      dayPadBg: 'rgba(109, 40, 217, 0.2)',
      dayPadBorder: '#38bdf8',
      pokeballTop: '#7c3aed',
      nightBgApp: 'radial-gradient(circle at 12% 10%, #1f1747 0%, #0b0e1f 52%, #060812 100%)',
      nightPanel: 'rgba(16, 19, 41, 0.84)',
      nightPanelSolid: '#101329',
      nightCard: 'rgba(26, 30, 61, 0.72)',
      nightCardHover: 'rgba(38, 44, 87, 0.86)',
      nightTopbarBg: 'linear-gradient(95deg, #2e1065 0%, #4c1d95 72%, #0c4a6e 100%)',
      nightTopbarInset: '#38bdf8',
      nightBorder: 'rgba(167, 139, 250, 0.24)',
      nightBorderStrong: 'rgba(56, 189, 248, 0.54)',
      nightFrameInner: '#352a69',
      nightShadow: 'rgba(4, 5, 16, 0.54)',
      nightAccent: '#38bdf8',
      nightAccentStrong: '#0284c7',
      nightSecondary: '#a78bfa',
      nightTagBg: 'rgba(56, 189, 248, 0.16)',
      nightUserBubble: 'rgba(109, 40, 217, 0.26)',
      nightStageSkyTop: '#0d193d',
      nightStageSkyBot: '#1d2d61',
      nightStageGroundTop: '#1c423f',
      nightStageGroundBot: '#102627',
      nightPadBg: 'rgba(56, 189, 248, 0.2)',
      nightPadBorder: '#a78bfa',
    }),
  },
];

const THEME_MAP = new Map<UiTheme, PokemonUiThemeDef>(
  RAW_POKEMON_UI_THEMES.map(raw => {
    const fam = UI_STYLE_FAMILY_MAP[raw.id];
    const full: PokemonUiThemeDef = {
      ...raw,
      styleFamily: fam.family,
      styleFamilyLabel: fam.label,
      architectureNote: fam.architectureNote,
    };
    return [full.id, full];
  }),
);

export const POKEMON_UI_THEMES: PokemonUiThemeDef[] = Array.from(THEME_MAP.values());

export const DEFAULT_UI_THEME: UiTheme = 'g9_violet';
export const DEFAULT_UI_THEME_MODE: UiThemeMode = 'night';
export const DEFAULT_SPRITE_STYLE: PokemonSpriteStyle = '3d';

export function isValidUiTheme(id: unknown): id is UiTheme {
  return typeof id === 'string' && THEME_MAP.has(id as UiTheme);
}

/**
 * Lossless migration from legacy `'modern' | 'pixel'` configs to the 9-Generation full-version system.
 */
export function normalizeUiAppearance(raw: {
  theme?: unknown;
  themeMode?: unknown;
  spriteStyle?: unknown;
}): {
  theme: UiTheme;
  themeMode: UiThemeMode;
  spriteStyle: PokemonSpriteStyle;
} {
  let theme: UiTheme = DEFAULT_UI_THEME;
  let fallbackMode: UiThemeMode = DEFAULT_UI_THEME_MODE;
  let fallbackSprite: PokemonSpriteStyle = DEFAULT_SPRITE_STYLE;

  if (isValidUiTheme(raw.theme)) {
    theme = raw.theme;
  } else if (raw.theme === 'pixel') {
    theme = 'g3_emerald';
    fallbackMode = 'day';
    fallbackSprite = 'pixel';
  } else if (raw.theme === 'modern') {
    theme = 'g9_violet';
    fallbackMode = 'night';
    fallbackSprite = '3d';
  }

  const themeMode: UiThemeMode =
    raw.themeMode === 'day' || raw.themeMode === 'night' ? raw.themeMode : fallbackMode;
  const spriteStyle: PokemonSpriteStyle =
    raw.spriteStyle === 'pixel' || raw.spriteStyle === '3d' ? raw.spriteStyle : fallbackSprite;

  return { theme, themeMode, spriteStyle };
}

export function getUiThemeDef(id?: string): PokemonUiThemeDef {
  if (id && THEME_MAP.has(id as UiTheme)) {
    return THEME_MAP.get(id as UiTheme)!;
  }
  return THEME_MAP.get(DEFAULT_UI_THEME)!;
}

/**
 * Compute full CSS custom properties for any (version × day/night) combination.
 * Applied inline on `.app-shell` so all 38 × 2 = 76 themes render instantaneously with zero CSS bloat.
 */
export function buildThemeCssVars(themeId: UiTheme, mode: UiThemeMode): Record<string, string> {
  const def = getUiThemeDef(themeId);
  const p = mode === 'night' ? def.night : def.day;
  const retro = isRetroEra(def.era);

  let fontMain = "'Noto Sans SC', -apple-system, BlinkMacSystemFont, sans-serif";
  let fontDisplay = "'Noto Sans SC', sans-serif";
  let fontMono = "'JetBrains Mono', monospace";
  let radiusSm = '8px';
  let radiusMd = '12px';
  let radiusLg = '18px';
  let borderWidth = '1px';
  let shadowCard = `0 10px 28px ${p.shadowColor}, inset 0 1px 0 ${mode === 'night' ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.65)'}`;

  if (def.styleFamily === 'gb_rby') {
    fontMain = "'DotGothic16', 'Noto Sans SC', monospace";
    fontDisplay = "'Press Start 2P', 'DotGothic16', monospace";
    fontMono = "'DotGothic16', monospace";
    radiusSm = '0px';
    radiusMd = '0px';
    radiusLg = '0px';
    borderWidth = '3px';
    shadowCard = `inset 0 0 0 2px ${p.bgCard}, inset 0 0 0 4px ${p.borderStrong}`;
  } else if (def.styleFamily === 'gbc_gsc') {
    fontMain = "'DotGothic16', 'Noto Sans SC', monospace";
    fontDisplay = "'Press Start 2P', 'DotGothic16', monospace";
    fontMono = "'DotGothic16', monospace";
    radiusSm = '0px';
    radiusMd = '0px';
    radiusLg = '0px';
    borderWidth = '3px';
    shadowCard = `inset 0 0 0 2px ${p.frameInner}, 3px 3px 0 ${p.shadowColor}`;
  } else if (def.styleFamily === 'gba_rse') {
    fontMain = "'DotGothic16', 'Noto Sans SC', monospace";
    fontDisplay = "'Press Start 2P', 'DotGothic16', monospace";
    fontMono = "'DotGothic16', monospace";
    radiusSm = '6px';
    radiusMd = '10px';
    radiusLg = '14px';
    borderWidth = '2.5px';
    shadowCard = `inset 0 0 0 2px ${p.frameInner}, 0 3px 0 ${p.shadowColor}`;
  } else if (def.styleFamily === 'gba_frlg') {
    fontMain = "'DotGothic16', 'Noto Sans SC', monospace";
    fontDisplay = "'Press Start 2P', 'DotGothic16', monospace";
    fontMono = "'DotGothic16', monospace";
    radiusSm = '1px';
    radiusMd = '2px';
    radiusLg = '3px';
    borderWidth = '3px';
    shadowCard = `inset 0 0 0 2px ${p.frameInner}, 4px 4px 0 ${p.shadowColor}`;
  } else if (def.styleFamily === 'nds_dp' || def.styleFamily === 'nds_pt') {
    fontMain = "'Noto Sans SC', 'DotGothic16', sans-serif";
    fontDisplay = "'DotGothic16', 'Noto Sans SC', monospace";
    fontMono = "'JetBrains Mono', 'DotGothic16', monospace";
    radiusSm = '4px';
    radiusMd = '6px';
    radiusLg = '8px';
    borderWidth = '2px';
    shadowCard = `inset 0 1px 0 rgba(255,255,255,0.28), inset 0 0 0 2px ${p.frameInner}, 0 3px 0 ${p.shadowColor}`;
  } else if (def.styleFamily === 'nds_hgss') {
    fontMain = "'Noto Sans SC', sans-serif";
    fontDisplay = "'DotGothic16', 'Noto Sans SC', sans-serif";
    fontMono = "'JetBrains Mono', monospace";
    radiusSm = '8px';
    radiusMd = '11px';
    radiusLg = '14px';
    borderWidth = '2.5px';
    shadowCard = `inset 0 0 0 2px ${p.frameInner}, 0 4px 0 ${p.shadowColor}`;
  } else if (def.styleFamily === 'nds_bw') {
    fontMain = "'Noto Sans SC', sans-serif";
    fontDisplay = "'Noto Sans SC', sans-serif";
    fontMono = "'JetBrains Mono', monospace";
    radiusSm = '6px';
    radiusMd = '10px';
    radiusLg = '12px';
    borderWidth = '2px';
    shadowCard = `inset 0 1px 0 rgba(255,255,255,0.45), 0 4px 12px ${p.shadowColor}`;
  } else if (def.styleFamily === 'nds_bw2') {
    fontMain = "'Noto Sans SC', sans-serif";
    fontDisplay = "'Noto Sans SC', sans-serif";
    fontMono = "'JetBrains Mono', monospace";
    radiusSm = '2px';
    radiusMd = '4px';
    radiusLg = '6px';
    borderWidth = '2px';
    shadowCard = `inset 0 1px 0 rgba(255,255,255,0.25), 4px 4px 0 ${p.shadowColor}`;
  } else if (def.styleFamily === '3ds_xy') {
    radiusSm = '999px';
    radiusMd = '14px';
    radiusLg = '20px';
    borderWidth = '1px';
    shadowCard = `0 8px 24px ${p.shadowColor}`;
  } else if (def.styleFamily === '3ds_oras') {
    radiusSm = '8px';
    radiusMd = '12px';
    radiusLg = '16px';
    borderWidth = '2px';
    shadowCard = `inset 0 2px 0 rgba(255,255,255,0.38), 0 5px 0 ${p.shadowColor}, 0 10px 20px ${p.shadowColor}`;
  } else if (def.styleFamily === '3ds_sm') {
    radiusSm = '10px';
    radiusMd = '16px';
    radiusLg = '22px';
    borderWidth = '3px';
    shadowCard = `5px 5px 0 ${p.borderStrong}`;
  } else if (def.styleFamily === '3ds_usum') {
    radiusSm = '3px';
    radiusMd = '4px';
    radiusLg = '6px';
    borderWidth = '2.5px';
    shadowCard = `0 0 0 2px rgba(255,255,255,0.28), 0 8px 22px ${p.shadowColor}`;
  } else if (def.styleFamily === 'switch_lgpe') {
    radiusSm = '999px';
    radiusMd = '20px';
    radiusLg = '24px';
    borderWidth = '2px';
    shadowCard = `0 0 0 3px ${mode === 'night' ? 'rgba(255,255,255,0.14)' : '#ffffff'}, 0 8px 20px ${p.shadowColor}`;
  } else if (def.styleFamily === 'switch_swsh') {
    radiusSm = '4px';
    radiusMd = '8px';
    radiusLg = '12px';
    borderWidth = '1.5px';
    shadowCard = `0 6px 18px ${p.shadowColor}`;
  } else if (def.styleFamily === 'switch_bdsp') {
    radiusSm = '10px';
    radiusMd = '14px';
    radiusLg = '18px';
    borderWidth = '2px';
    shadowCard = `inset 0 0 0 2px ${p.frameInner}, 0 8px 22px ${p.shadowColor}`;
  } else if (def.styleFamily === 'switch_pla') {
    fontMain = "'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'STSong', Georgia, serif";
    fontDisplay = "'Noto Serif SC', 'Songti SC', serif";
    fontMono = "'JetBrains Mono', monospace";
    radiusSm = '2px';
    radiusMd = '3px';
    radiusLg = '4px';
    borderWidth = '1.5px';
    shadowCard = `inset 0 0 0 3px ${p.bgCard}, inset 0 0 0 4px ${p.frameInner}, 0 6px 18px ${p.shadowColor}`;
  } else if (def.styleFamily === 'switch_sv') {
    radiusSm = '6px';
    radiusMd = '10px';
    radiusLg = '14px';
    borderWidth = '1px';
    shadowCard = `0 4px 16px ${p.shadowColor}`;
  }

  return calibrateThemeContrast({
    '--font-main': fontMain,
    '--font-display': fontDisplay,
    '--font-mono': fontMono,
    '--bg-app': p.bgApp,
    '--bg-panel': p.bgPanel,
    '--bg-panel-solid': p.bgPanelSolid,
    '--bg-card': p.bgCard,
    '--bg-card-hover': p.bgCardHover,
    '--bg-input': p.bgInput,
    '--bg-subtle': p.bgSubtle,
    '--topbar-bg': p.topbarBg,
    '--topbar-text': p.topbarText,
    '--topbar-border': p.topbarBorder,
    '--topbar-inset': p.topbarInset,
    '--nav-text': p.navText,
    '--nav-hover-bg': p.navHoverBg,
    '--nav-active-bg': p.navActiveBg,
    '--nav-active-text': p.navActiveText,
    '--border-color': p.borderColor,
    '--border-strong': p.borderStrong,
    '--frame-inner': p.frameInner,
    '--shadow-color': p.shadowColor,
    '--shadow-card': shadowCard,
    '--text-primary': p.textPrimary,
    '--text-secondary': p.textSecondary,
    '--text-muted': p.textMuted,
    '--accent': p.accent,
    '--accent-strong': p.accentStrong,
    '--accent-text': p.accentText,
    '--secondary': p.secondary,
    '--gold': p.gold,
    '--danger': p.danger,
    '--success': p.success,
    '--purple': p.purple,
    '--pokeball-top': p.pokeballTop,
    '--cursor-color': p.cursorColor,
    '--tag-bg': p.tagBg,
    '--tag-text': p.tagText,
    '--user-bubble-bg': p.userBubbleBg,
    '--ai-bubble-bg': p.aiBubbleBg,
    '--bg-battle-stage': p.stageBg,
    '--stage-pad-bg': p.stagePadBg,
    '--stage-pad-border': p.stagePadBorder,
    '--radius-sm': radiusSm,
    '--radius-md': radiusMd,
    '--radius-lg': radiusLg,
    '--border-width': borderWidth,
    '--retro-btn-shadow': retro ? `3px 3px 0 ${p.shadowColor}` : 'none',
  });
}

// =============================================================================
// WCAG 2.1 LUMINANCE & CONTRAST AUTO-CALIBRATION (Prevents Dark-on-Dark / Light-on-Light)
// =============================================================================
interface RgbColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function parseSingleCssColor(token: string): RgbColor | null {
  const s = token.trim().toLowerCase();
  if (!s) return null;
  if (s === 'white') return { r: 255, g: 255, b: 255, a: 1 };
  if (s === 'black') return { r: 0, g: 0, b: 0, a: 1 };
  const hexMatch = s.match(/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (hexMatch) {
    const h = hexMatch[1];
    if (h.length === 3 || h.length === 4) {
      const r = parseInt(h[0] + h[0], 16);
      const g = parseInt(h[1] + h[1], 16);
      const b = parseInt(h[2] + h[2], 16);
      const a = h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1;
      return { r, g, b, a };
    }
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return { r, g, b, a };
  }
  const rgbMatch = s.match(/^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (rgbMatch) {
    let a = 1;
    if (rgbMatch[4] != null) {
      a = rgbMatch[4].endsWith('%') ? parseFloat(rgbMatch[4]) / 100 : parseFloat(rgbMatch[4]);
    }
    return {
      r: clampByte(parseFloat(rgbMatch[1])),
      g: clampByte(parseFloat(rgbMatch[2])),
      b: clampByte(parseFloat(rgbMatch[3])),
      a: Math.max(0, Math.min(1, Number.isFinite(a) ? a : 1)),
    };
  }
  return null;
}

function compositeOver(fg: RgbColor, bg: RgbColor): RgbColor {
  const a = Math.max(0, Math.min(1, fg.a));
  if (a >= 0.999) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
  return {
    r: clampByte(fg.r * a + bg.r * (1 - a)),
    g: clampByte(fg.g * a + bg.g * (1 - a)),
    b: clampByte(fg.b * a + bg.b * (1 - a)),
    a: 1,
  };
}

export function resolveCssBackgroundRgb(cssValue: string | undefined, backdrop?: RgbColor): RgbColor {
  const fallback = backdrop || { r: 24, g: 28, b: 36, a: 1 };
  if (!cssValue) return fallback;
  const trimmed = cssValue.trim();
  const direct = parseSingleCssColor(trimmed);
  if (direct) return backdrop ? compositeOver(direct, backdrop) : { ...direct, a: 1 };

  // Extract color stops from linear-gradient / radial-gradient and average them
  const matches = trimmed.match(/#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)/g);
  if (!matches || matches.length === 0) return fallback;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;
  for (const m of matches) {
    const parsed = parseSingleCssColor(m);
    if (!parsed) continue;
    const flat = backdrop ? compositeOver(parsed, backdrop) : parsed;
    sumR += flat.r;
    sumG += flat.g;
    sumB += flat.b;
    count++;
  }
  if (count === 0) return fallback;
  return {
    r: clampByte(sumR / count),
    g: clampByte(sumG / count),
    b: clampByte(sumB / count),
    a: 1,
  };
}

function relativeLuminance(c: RgbColor): number {
  const toLinear = (ch: number) => {
    const s = ch / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(c.r) + 0.7152 * toLinear(c.g) + 0.0722 * toLinear(c.b);
}

export function wcagContrastRatio(a: RgbColor, b: RgbColor): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

function pickHighContrastColor(bg: RgbColor, lightHex = '#ffffff', darkHex = '#020617'): string {
  const lightRgb = parseSingleCssColor(lightHex)!;
  const darkRgb = parseSingleCssColor(darkHex)!;
  return wcagContrastRatio(lightRgb, bg) >= wcagContrastRatio(darkRgb, bg) ? lightHex : darkHex;
}

/**
 * Calibrate surface-specific text tokens so headings on --bg-app canvas, text inside --bg-card panels,
 * topbar links, accent buttons, and badges NEVER clash with their background across all 76 built-in themes
 * or arbitrary custom color combinations.
 */
function calibrateThemeContrast(vars: Record<string, string>): Record<string, string> {
  const appBg = resolveCssBackgroundRgb(vars['--bg-app']);
  const appIsDark = relativeLuminance(appBg) < 0.34;
  const cardBg = resolveCssBackgroundRgb(vars['--bg-card'], appBg);
  const cardIsDark = relativeLuminance(cardBg) < 0.34;
  const topbarBg = resolveCssBackgroundRgb(vars['--topbar-bg'], appBg);
  const topbarIsDark = relativeLuminance(topbarBg) < 0.34;
  const accentBg = resolveCssBackgroundRgb(vars['--accent'], cardBg);

  // 1. Ensure card text (--text-primary / secondary / muted) is always crisp against --bg-card
  const curCardText = resolveCssBackgroundRgb(vars['--text-primary'], cardBg);
  if (wcagContrastRatio(curCardText, cardBg) < 4.8) {
    vars['--text-primary'] = cardIsDark ? '#f1f5f9' : '#111827';
    vars['--text-secondary'] = cardIsDark ? '#cbd5e1' : '#334155';
    vars['--text-muted'] = cardIsDark ? '#94a3b8' : '#64748b';
  } else {
    const curSec = resolveCssBackgroundRgb(vars['--text-secondary'], cardBg);
    if (wcagContrastRatio(curSec, cardBg) < 4.0) {
      vars['--text-secondary'] = cardIsDark ? '#cbd5e1' : '#374151';
    }
    const curMuted = resolveCssBackgroundRgb(vars['--text-muted'], cardBg);
    if (wcagContrastRatio(curMuted, cardBg) < 3.0) {
      vars['--text-muted'] = cardIsDark ? '#94a3b8' : '#4b5563';
    }
  }

  // 2. Compute dedicated canvas text tokens (--text-on-app*) for page titles / subtitles placed directly over --bg-app
  const primaryRgb = resolveCssBackgroundRgb(vars['--text-primary'], appBg);
  const primaryContrastOnApp = wcagContrastRatio(primaryRgb, appBg);
  if (primaryContrastOnApp >= 5.5) {
    vars['--text-on-app'] = vars['--text-primary'];
    const secRgb = resolveCssBackgroundRgb(vars['--text-secondary'], appBg);
    vars['--text-on-app-secondary'] =
      wcagContrastRatio(secRgb, appBg) >= 4.2 ? vars['--text-secondary'] : appIsDark ? '#cbd5e1' : '#334155';
    const mutedRgb = resolveCssBackgroundRgb(vars['--text-muted'], appBg);
    vars['--text-on-app-muted'] =
      wcagContrastRatio(mutedRgb, appBg) >= 3.2 ? vars['--text-muted'] : appIsDark ? '#94a3b8' : '#475569';
    vars['--tag-on-app-bg'] = vars['--tag-bg'];
    const tagOnAppBg = resolveCssBackgroundRgb(vars['--tag-bg'], appBg);
    const tagTextRgb = resolveCssBackgroundRgb(vars['--tag-text'], tagOnAppBg);
    vars['--tag-on-app-text'] =
      wcagContrastRatio(tagTextRgb, tagOnAppBg) >= 4.2 ? vars['--tag-text'] : pickHighContrastColor(tagOnAppBg);
    vars['--tag-on-app-border'] = vars['--border-color'];
    vars['--border-on-app'] = vars['--border-color'];
  } else {
    // High-contrast mismatch (e.g. Dark NDS/Platinum/BW/Switch canvas paired with crisp white cards!)
    if (appIsDark) {
      vars['--text-on-app'] = '#f8fafc';
      vars['--text-on-app-secondary'] = '#cbd5e1';
      vars['--text-on-app-muted'] = '#94a3b8';
      vars['--tag-on-app-bg'] = 'rgba(255, 255, 255, 0.13)';
      vars['--tag-on-app-text'] = '#f1f5f9';
      vars['--tag-on-app-border'] = 'rgba(255, 255, 255, 0.28)';
      vars['--border-on-app'] = 'rgba(255, 255, 255, 0.22)';
    } else {
      vars['--text-on-app'] = '#0f172a';
      vars['--text-on-app-secondary'] = '#334155';
      vars['--text-on-app-muted'] = '#475569';
      vars['--tag-on-app-bg'] = 'rgba(15, 23, 42, 0.08)';
      vars['--tag-on-app-text'] = '#0f172a';
      vars['--tag-on-app-border'] = 'rgba(15, 23, 42, 0.22)';
      vars['--border-on-app'] = 'rgba(15, 23, 42, 0.2)';
    }
  }

  // 3. Topbar text & nav links contrast against --topbar-bg (bold UI chrome uses >= 3.2 AA-large threshold so rich red/blue/green headers keep crisp white text)
  const curTopText = resolveCssBackgroundRgb(vars['--topbar-text'], topbarBg);
  if (wcagContrastRatio(curTopText, topbarBg) < 3.2) {
    vars['--topbar-text'] = pickHighContrastColor(topbarBg, '#ffffff', '#020617');
  }
  const curNavText = resolveCssBackgroundRgb(vars['--nav-text'], topbarBg);
  if (wcagContrastRatio(curNavText, topbarBg) < 3.2) {
    vars['--nav-text'] = topbarIsDark ? 'rgba(255,255,255,0.92)' : '#1e293b';
  }
  const navActiveBg = resolveCssBackgroundRgb(vars['--nav-active-bg'], topbarBg);
  const curNavActiveText = resolveCssBackgroundRgb(vars['--nav-active-text'], navActiveBg);
  if (wcagContrastRatio(curNavActiveText, navActiveBg) < 3.5) {
    vars['--nav-active-text'] = pickHighContrastColor(navActiveBg, '#ffffff', '#020617');
  }

  // 4. Primary button (--accent-text) contrast against --accent (bold buttons use >= 3.2 threshold; bright yellow/pastel still flips to dark ink)
  const curAccentText = resolveCssBackgroundRgb(vars['--accent-text'], accentBg);
  if (wcagContrastRatio(curAccentText, accentBg) < 3.2) {
    vars['--accent-text'] = pickHighContrastColor(accentBg, '#ffffff', '#020617');
  }

  // 5. Card badge (--tag-text) contrast against --tag-bg composited over --bg-card
  const tagCardBg = resolveCssBackgroundRgb(vars['--tag-bg'], cardBg);
  const curTagText = resolveCssBackgroundRgb(vars['--tag-text'], tagCardBg);
  if (wcagContrastRatio(curTagText, tagCardBg) < 4.2) {
    vars['--tag-text'] = pickHighContrastColor(tagCardBg, '#ffffff', '#020617');
  }

  return vars;
}

export function createDefaultCustomUi(baseTheme: UiTheme = DEFAULT_UI_THEME): CustomUiConfig {
  const def = getUiThemeDef(baseTheme);
  return {
    enabled: false,
    baseTheme: def.id,
    topbarFamily: def.styleFamily,
    cardFamily: def.styleFamily,
    hudFamily: def.styleFamily,
    hpBarFamily: def.styleFamily,
    buttonFamily: def.styleFamily,
    pattern: def.pattern,
    fontPreset: 'auto',
    colors: {},
  };
}

export interface ResolvedUiAppearance {
  isCustom: boolean;
  themeDef: PokemonUiThemeDef;
  era: UiThemeEra;
  isRetro: boolean;
  topbarFamily: UiStyleFamily;
  cardFamily: UiStyleFamily;
  hudFamily: UiStyleFamily;
  hpBarFamily: UiStyleFamily;
  buttonFamily: UiStyleFamily;
  pattern: string;
  cssVars: Record<string, string>;
}

/**
 * Resolve the effective per-component UI architecture + merged Day/Night & custom color overrides.
 * Works identically for all 38 built-in versions AND modular Custom UI mixes.
 */
export function resolveActiveUiAppearance(opts: {
  theme: UiTheme;
  themeMode: UiThemeMode;
  customUi?: CustomUiConfig;
}): ResolvedUiAppearance {
  const useCustom = Boolean(opts.customUi?.enabled);
  const baseId = useCustom && opts.customUi?.baseTheme ? opts.customUi.baseTheme : opts.theme;
  const def = getUiThemeDef(baseId);
  const cssVars = { ...buildThemeCssVars(def.id, opts.themeMode) };

  const topbarFamily = useCustom && opts.customUi?.topbarFamily ? opts.customUi.topbarFamily : def.styleFamily;
  const cardFamily = useCustom && opts.customUi?.cardFamily ? opts.customUi.cardFamily : def.styleFamily;
  const hudFamily = useCustom && opts.customUi?.hudFamily ? opts.customUi.hudFamily : def.styleFamily;
  const hpBarFamily = useCustom && opts.customUi?.hpBarFamily ? opts.customUi.hpBarFamily : def.styleFamily;
  const buttonFamily = useCustom && opts.customUi?.buttonFamily ? opts.customUi.buttonFamily : def.styleFamily;
  const pattern = useCustom && opts.customUi?.pattern ? opts.customUi.pattern : def.pattern;

  if (useCustom && opts.customUi) {
    const fp: UiFontPreset = opts.customUi.fontPreset || 'auto';
    if (fp === 'pixel') {
      cssVars['--font-main'] = "'DotGothic16', 'Noto Sans SC', monospace";
      cssVars['--font-display'] = "'Press Start 2P', 'DotGothic16', monospace";
      cssVars['--font-mono'] = "'DotGothic16', monospace";
    } else if (fp === 'sans') {
      cssVars['--font-main'] = "'Noto Sans SC', -apple-system, BlinkMacSystemFont, sans-serif";
      cssVars['--font-display'] = "'Noto Sans SC', sans-serif";
      cssVars['--font-mono'] = "'JetBrains Mono', monospace";
    } else if (fp === 'serif') {
      cssVars['--font-main'] = "'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', Georgia, serif";
      cssVars['--font-display'] = "'Noto Serif SC', 'Songti SC', serif";
      cssVars['--font-mono'] = "'JetBrains Mono', monospace";
    }

    const c = opts.customUi.colors || {};
    if (c.accent) {
      cssVars['--accent'] = c.accent;
      cssVars['--cursor-color'] = c.accent;
      cssVars['--pokeball-top'] = c.accent;
    }
    if (c.secondary) cssVars['--secondary'] = c.secondary;
    if (c.topbarBg) cssVars['--topbar-bg'] = c.topbarBg;
    if (c.topbarInset) cssVars['--topbar-inset'] = c.topbarInset;
    if (c.bgApp) cssVars['--bg-app'] = c.bgApp;
    if (c.bgPanel) {
      cssVars['--bg-panel'] = c.bgPanel;
      cssVars['--bg-panel-solid'] = c.bgPanel;
    }
    if (c.bgCard) {
      cssVars['--bg-card'] = c.bgCard;
      cssVars['--ai-bubble-bg'] = c.bgCard;
    }
    if (c.borderStrong) {
      cssVars['--border-strong'] = c.borderStrong;
      cssVars['--topbar-border'] = c.borderStrong;
    }
    if (c.frameInner) cssVars['--frame-inner'] = c.frameInner;
    if (c.textPrimary) cssVars['--text-primary'] = c.textPrimary;
  }

  // Re-calibrate surface-specific text & contrast after any custom color overrides
  calibrateThemeContrast(cssVars);

  const retroFamilies = new Set<UiStyleFamily>([
    'gb_rby',
    'gbc_gsc',
    'gba_rse',
    'gba_frlg',
    'nds_dp',
    'nds_pt',
    'nds_hgss',
    'nds_bw',
    'nds_bw2',
  ]);
  const isRetro = retroFamilies.has(cardFamily);

  return {
    isCustom: useCustom,
    themeDef: def,
    era: def.era,
    isRetro,
    topbarFamily,
    cardFamily,
    hudFamily,
    hpBarFamily,
    buttonFamily,
    pattern,
    cssVars,
  };
}

export const DEFAULT_STORY_FONT_SIZE = 14.5;
export const MIN_STORY_FONT_SIZE = 12;
export const MAX_STORY_FONT_SIZE = 26;

export function normalizeStoryFontSize(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const clamped = Math.max(MIN_STORY_FONT_SIZE, Math.min(MAX_STORY_FONT_SIZE, raw));
    return Math.round(clamped * 2) / 2;
  }
  return DEFAULT_STORY_FONT_SIZE;
}

export const DEFAULT_SPRITE_SCALE = 100;
export const MIN_SPRITE_SCALE = 75;
export const MAX_SPRITE_SCALE = 160;

export function normalizeSpriteScale(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const clamped = Math.max(MIN_SPRITE_SCALE, Math.min(MAX_SPRITE_SCALE, raw));
    return Math.round(clamped / 5) * 5;
  }
  return DEFAULT_SPRITE_SCALE;
}
