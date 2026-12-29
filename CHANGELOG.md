# 更新日志（Changelog）

本文件按时间倒序（最新版本在最上方）记录「宝可梦RPG」自 `v1.0.0` 至 `v1.7.14` 的全部正式发布版本变更。安装包与对应版本标签请前往 [GitHub Releases](https://github.com/ansonx44/pokemon-rpg/releases) 查看。

---

## [v1.7.14](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.7.14) - 2026-12-30

- **附近野生宝可梦雷达 100% 本地脚本化（大幅省 Token + 正文联动）**：
  - 移除发给 LLM 的长篇雷达输出规则、生态推荐指南与 `<state_patch>` `nearbyPokemon` 生成负担；
  - 每楼推进与重生成均由本地生态引擎 0-Token 自动刷新，并智能扫描本楼正文新登场的野生宝可梦（含闪光/异色识别）自动置顶合入雷达列表。
- **剧情 BGM 自动切歌 100% 本地脚本化（零错曲、零额外 Token）**：
  - 剥离世界书 `[mvu_plot] 宝可梦bgm`、预设 `剧情BGM自动点歌` 与引擎协议中的 2,100+ 字点歌规则及 `<bgm>` 输出负担；
  - 新增 `autoSelectStoryFloorBgm` 多维场景配乐路由器：结合九大地区、著名城镇、洞窟/矿坑/森林/道路、昼夜时段、室内设施（宝可梦中心/研究所）、反派突袭对峙以及道馆/四天王/冠军/神兽凯旋高潮（自动切对应地区经典动画主题曲），每楼 0-Token 自动匹配 100% 已验证的官方原声 OST。
- **提示词与世界书「条件化按需挂载」瘦身**：
  - 引擎协议按需动态拼装：战后还原铁律（仅刚结束战斗时挂载）、初始气场生成与 `hookType` 枚举（仅尚未觉醒气场或提及气场时挂载）、四大机制解锁指引（仅未集齐且涉及机制时挂载）、新宝可梦 `partyAdd` 详规（仅空队或涉及新收服/赠予时挂载）；
  - 状态面板按需折叠：队伍后备招式池、电脑盒子详细名单与 `<award_reference>` 奖章核发参考表仅在相关场景/关键词出现时展开，内置骰子序列精简为单行 12 颗；
  - 世界书原大块常驻条目改为场景条件化唤醒（`彩虹火箭队` 按中后期/反派关键词唤醒、`随机野外遭遇` 与 `随机城市遭遇` 按当前群落地形智能分流、`地区交通` 按跨区出行唤醒、`实力定档` 按挑战/赛事场景唤醒）。

## [v1.7.13](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.7.13) - 2026-12-30

- **新增单打训练家对战「替换制 (Shift Mode)」换人询问**：在单打训练家/道馆/天王/冠军对战中击倒敌方宝可梦且敌方有后备上场时，预告敌方下一只宝可梦并允许玩家免费更换宝可梦或选择不换人继续迎战。
- **修复双打回放替补立绘提前错位**：新增双打槽位立绘回放快照 `displaySlots` 与精确 `actorSlot` 标记；击倒敌方宝可梦且后排替补上场时，攻击、受击与倒下全程保持原宝可梦立绘，直到替补上场步骤才切换为替补宝可梦。
- **新增宝可梦进场动画（区分野生与训练家 + 真实球种）**：开局及中途换人时，野生宝可梦采用跃入登场动画；我方与训练家对手的宝可梦均采用对应真实球种图标弹出、白光绽放并放大成型的精灵球登场动画。
- **全面复查并修复 5 项宝可梦对战规则细节**：
  1. 修复 2v2 双打 2 号位未应用场地属性倍率、气场加成、极巨/Z 爆发与 DIY 招式威力缩放的问题；
  2. 修复双打队友指向招式（如「帮助 `adjacentAlly`」「点穴 `adjacentAllyOrSelf`」）目标传参错误及目标已倒下时的自动重定向；
  3. 修复太晶化后原属性本系加成 (STAB) 显示与星晶太晶防御属性预估；
  4. 同步 Showdown 讲究锁招 / 挑衅 / 定身法 / 再来一次 / 突击背心的招式按钮禁用状态；
  5. 对波回合击败对手后统一接入经验结算与单打训练家替换制。
- **附近宝可梦每楼自动刷新**：推进或重生成剧情楼层时，若 AI 未输出新的 `nearbyPokemon`（或原样重复旧列表），服务端自动按当前地点真实生态表刷新一轮附近宝可梦。

## [v1.7.12](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.7.12) - 2026-12-29

- **严重修复 · 双端同步不再以旧覆盖新**：
  - 修复打开/读取旧存档（`GET /api/saves/:id`、`GET /api/saves/:id/pokemon/:uid/moves`、开战前 `syncWildTotemBossStatus`）时自动修复逻辑未传 `preserveUpdatedAt: true`，导致旧档 `updatedAt` 被刷成最新时间并在同步时覆盖进度更靠前存档的严重问题。
  - 重构 `mergeSyncBundle` 的 `latest` 策略为 **「游戏进度优先（楼层数 → 胜场 → 徽章 → 已完成插图 → 队伍数 → 总等级），进度相同时再比 `updatedAt`」**。
  - 新增本地防丢自动备份：每次同步覆盖已有本地存档前，自动将原存档备份至 `data/saves/.sync-backups/`（每个存档保留最近 10 份）。
- **修复电脑端顶栏 UI 重叠**：精简主导航标签文案，给 `.nav-tabs` 增加自适应滚动与防重叠分隔，并在 `<=1420px` 宽度下自动收紧右侧快捷按钮间距，彻底避免 `AI与预设` 被右侧按钮遮挡。
- **修复电脑端「UI外观」栏无法滚动**：将桌面端 `.ui-settings-page` 由 `overflow: hidden` 改为 `overflow-y: auto`，并让主题画廊随整页统一顺滑滚动。

## [v1.7.11](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.7.11) - 2026-12-29

- **显式水域/暗处判定（不再猜地名）**：移除 `WATER_ENV_RE` / `DARK_OR_CAVE_ENV_RE` 地名正则误判，避免「水脉市」「积水洞窟」等地误触发潜水球/诱饵球；新增显式 `targetInWater` / `isDarkOrCave` 判定字段（支持 `<battle_trigger>` 与手动开战弹窗开关），未显式指定时仅依据场地的 `waterSurface` / `isCave` 及昼夜时间段自动判定。
- **动态场地扩充至 16 种 + 真实属性倍率与舞台特效**：在原 8 种基础上新增「幽暗矿洞、苍茫海面、清澈湖畔、烈日荒漠、缤纷花海、雷鸣发电厂、毒雾沼泽、幽影洋馆」，所有场地接入实战伤害倍率与伤害报表，并在对战舞台展示专属背景色调、轻量化环境特效与可展开规则胶囊。
- **丢球动画优化**：精灵球捕获动画缩小为清爽的 `30×30`，并直接渲染与所投球种完全匹配的真实球 sprite（支持全部 28 种精灵球）。
- **修复双打提前扣血**：战斗回放改为按 `uid` 记录每一步精确血量快照（`hpByUid` / `actorUid` / `targetUid`），2v2 双打中目标血条只会在攻击真正命中的那一拍扣除，不再于出手前提前掉血。
- **战后防误触优化**：战斗结束后自动将该楼 `<battle_trigger>` 标记为已结算并在剧情页屏蔽「调整对手 / 进入战斗！」按钮；移除战斗结算后的「再来一场试炼对战」及顶栏「切换试炼」按钮。

## [v1.7.10](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.7.10) - 2026-12-29

- 修复手机端作弊器无法切换修改除首位外其他宝可梦的问题（因 flex 纵向滚动容器压扁横向选择栏）。
- 将「宝可梦修改器」改为两步流程：**先展示队伍/盒子宝可梦卡片列表（含序号、精灵图、等级、HP、球种与搜索筛选），点击任意一只再进入独立修改页**，并新增「← 返回选择宝可梦」按钮。
- 同步优化手机端个体值/努力值与自定义气场倍率网格为自适应列宽。

## [v1.7.9](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.7.9) - 2026-12-29

- 新增「作弊器」功能（开启作弊模式后可从顶栏、剧情栏或设置页一键打开）：
  - **宝可梦修改器**：支持修改队伍与电脑盒子中任意宝可梦的全部数据，包括种族/形态更换、昵称、等级、经验、性别、闪光、**全部 28 种精灵球种**、亲密度、异常状态、当前 HP、性格、特性（支持 319+ 特性搜索与非法特性标记）、携带道具、太晶属性、6 项个体值 IV（含 6V/5V0攻/5V0速快捷）、6 项努力值 EV（支持突破 510 上限）、出战 4 招与已掌握招式池（支持 935+ 招式搜索）、搭档档位/特化与首领/神兽标记，并支持一键满血消异常、移入盒子/调入队伍及放生删除。
  - **训练家修改器**：支持修改金钱、活力与活力上限、气场（无固定/内置官方气场/完全自定义品级与机制词条），以及背包道具即时增减、改数量、删除和按分类/自定义名称新增。
  - **规则修改器**：支持新建、启用/停用、编辑、排序与删除自定义绝对规则（随存档保存与双端同步）；已启用规则将在每回合剧情生成时于上下文前部与末尾双重强注入，优先级凌驾于世界书、原作常识与预设设定之上。
- 精简旧作弊功能：除保留「图鉴直接将任意宝可梦编入队伍」外，移除剧情与战斗页快捷试炼按钮、地图一键瞬移、徽章/奖章手动点亮以及图鉴剪影作弊全解锁。

## [v1.7.8](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.7.8) - 2026-12-29

- 修复手机端 2v2 双打战斗舞台溢出问题，优化响应式 HUD 与宝可梦精灵布局。

## [v1.7.7](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.7.7) - 2026-12-29

- 新增 Mega / 极巨化 / 太晶化 / Z招式 四大机制电影级视觉特效。
- 严禁在训练家对战中投掷精灵球捕捉，并补全复活药剂/异常药剂及队友目标选择逻辑与双打回合细节修复。

## [v1.7.6](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.7.6) - 2026-12-29

- 多只野生宝可梦遭遇自动进入 2v2 双打，修复收服单只后提前结束战斗并确保战报实时同步。
- 强化 5 阶段精灵球收服摇晃动画与多球种主题表现。

## [v1.7.5](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.7.5) - 2026-12-29

- 新增 5 层开战触发兜底机制，提升轻量模型（Hydrogen/Flash/DeepSeek）开战交接稳定性。
- 修复手机端对战战报遮挡上方战斗动画的布局问题。

## [v1.7.4](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.7.4) - 2026-12-29

- 91 暗面论坛与跟帖接入当前激活的主剧情预设（含 `setvar` / `getvar` 宏展开与注释剥离），并挂载 Chatu8 合成工具调用管线与尾部链（自动适配工具描述）。
- 新增上游模型拒答自动识别与三级策略重试机制（Chatu8 工具管线 → 通用工具调用 → 纯文本及备选模型）。
- 完整恢复 91 暗面论坛 4 个子板块（黑市委托与赏金、同人创作阁、XP交流协会、里世界情报）的鲜明特色与标签。

## [v1.7.3](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.7.3) - 2026-12-29

- 修复 91 暗面论坛一键刷新全区时的子板块去重分配逻辑，避免个别子板块漏配归零。
- 修复前端 API 错误解析逻辑，提取 JSON 响应中的 `error` / `message` 字段，不再直接展示裸 JSON 字符串。

## [v1.7.2](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.7.2) - 2026-12-29

- 升级洛托姆小手机论坛：支持一键刷新当前表论坛或里论坛全部子板块热帖。
- 强化表区 5 个板块与里区 4 个板块的专属文风与人设区分度。
- 跟帖生成联动所属分区风格，前端新增分区色标徽章与实时帖子计数。

## [v1.7.1](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.7.1) - 2026-12-29

- 大幅强化战报与剧情同步一致度：战报补全对手完整阵容、双方机制使用记录与逐回合交锋实况。
- 将权威战报移至历史消息之后的高注意力锚点，并加入防编造与防重复扣除道具的强约束规则。
- 剧情顶栏支持直接展开核对本回合战报。

## [v1.7.0](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.7.0) - 2026-12-29

- 重构九大地区（及橘子群岛 / 欧雷 / 特殊地区）原作生态附近宝可梦刷新库，涵盖 150+ 地标与 14 类生态禁入规则、图鉴生态评分、进化等级门槛与家族去重。
- 全面清理项目中面向用户的内部历史解释性文案与冗余注释。
- 新增离线全链路繁体中文（`zh-TW`）模式，覆盖界面文本转换与 AI 输出提示词。

## [v1.6.22](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.22) - 2026-12-29

- 修复小手机论坛与群聊 AI 生成：放宽思考模型 Token 上限，增强 JSON 容错提取解析能力。
- 新增 91 暗面重试机制，接入近期剧情摘要联动，发帖后自动召唤 NPC 网友跟帖，并补充内联错误提示横幅。

## [v1.6.21](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.21) - 2026-12-29

- 新增附近宝可梦雷达，支持 AI 自动刷新、0 Token 本地生态扫描、闪光提醒以及一键遭遇或开战。
- 新增宝可梦中心相关剧情结束后的自动全队回血兜底机制。

## [v1.6.20](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.20) - 2026-12-28

- 新增剧情富文本美化渲染：支持 7 类色标情境框、非战斗判定框与特训结算框。
- 支持完整 Markdown 渲染（表格、行内代码公式、骰子符号、列表与折叠引用修复），全面适配 76 套主题与手机端。

## [v1.6.19](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.19) - 2026-12-28

- 手机端省电发热与后台防断流优化：隔离流式渲染状态并节流刷新、关闭移动端高开销 GPU 滤镜、WebAudio 自动休眠、提升网络超时并加入原生 HTTP 自动重试。
- BGM 播放器默认关闭自动跟播并新增一键停用按钮。
- 完善队伍数值、招式、特性与伤药回血状态同步；新增主剧情工具调用开关。

## [v1.6.18](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.18) - 2026-12-28

- 新增 Android 后台生成保活服务（合规 `dataSync` 前台服务与 WebView 保活）。
- 将剧情生成与插图任务状态提升至全局，防止切换页面或切至后台时中断。

## [v1.6.17](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.17) - 2026-12-28

- 修复 GitHub Release 自动发布脚本缺少 `--repo` 参数导致 `v1.6.16` 未自动上架的问题。

## [v1.6.16](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.16) - 2026-12-28

- 修复局域网双端同步带参数 URL 双斜杠与 CORS 预检失败问题，支持直接粘贴完整直连链接免输配对码。
- 加固 GitHub Release 自动发布流程以防卡死。

## [v1.6.15](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.15) - 2026-12-28

- 修复剧情发送后玩家输入即时显示及请求失败时自动保留输入内容。
- 新增历史楼层在线编辑功能，支持直接修改玩家输入与 AI 输出。

## [v1.6.14](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.14) - 2026-12-28

- 修复交互地图双指捏合缩放与防漂移边界约束。
- 还原城镇、道路、特殊地点分类点选面板，并优化手机端地图视口体验。

## [v1.6.13](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.13) - 2026-12-28

- 将「本地存档」与「User 人设档案」拆分为独立切换标签页。
- 修复图鉴进化链溢出与「已捕捉 / 已见过」统计逻辑（同步修复 PC 端与手机端）。
- 优化支线任务逐条换行展示并提高世界新闻更新频率；新增宝可梦图标大小自定义调节（75%–160%）。
- 修复手机端通讯录布局挤压与未遇 DLC 角色提前出现问题。
- 修复培育中心选择栏截断、DLC 工坊排版、BGM 默认静音解锁逻辑及手机小窗表单输入可见性。

## [v1.6.12](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.12) - 2026-12-28

- 修复 NovelAI 连接测试 404 问题（接口迁移至 `image.novelai.net/user/subscription`）。
- 优化手机端 NAI 生图与订阅状态响应解析。

## [v1.6.11](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.11) - 2026-12-28

- 修复 Android 离线 APK 无法解析播放 BGM 音频的问题（启用 HTTPS 直连、原生防盗链拉流兜底与静默切歌容错）。

## [v1.6.10](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.10) - 2026-12-28

- 修复手机端 UI 外观页与世界书栏无法滚动的问题，防止顶栏按钮被挤压溢出。
- 重排底部导航栏（开局 / 战斗 / 剧情 / 图鉴 / 更多）并增强选中态高对比度。
- 音乐盒悬浮球改为双端自由拖拽贴边，解决右下角遮挡问题。

## [v1.6.9](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.9) - 2026-12-28

- 新增零权限 Android 原生 SAF 文件读取插件与粘贴 JSON 导入兜底，彻底解决手机同步包读取 0 字节的问题。
- 完整保留 `v1.6.8` 移除高危安装权限的合规加固。

## [v1.6.8](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.8) - 2026-12-28

- 移除 `REQUEST_INSTALL_PACKAGES` 权限与内置 APK 安装器，消除 Google Play Protect 有害软件误报。
- 更新方式改为跳转系统浏览器通过直链下载新版 APK 覆盖安装。

## [v1.6.7](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.7) - 2026-12-28

- 修复 Android 同步包导入空文件报错（WebView 文件句柄提前释放）与手机端预设模块标题截断问题。
- 更换红白宝可球桌面图标与启动页，优化状态栏白字对比度与 Toast 提示位置。

## [v1.6.6](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.6) - 2026-12-28

- 修复 Android 离线引擎动态导入路径（修正 `/mobile-engine.js` 与 `/static-data/` 根路径）。

## [v1.6.5](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.5) - 2026-12-28

- 纯离线独立 Android APK 首次在云端正式构建成功，内置 `@pkmn/sim` 单双打与全图鉴引擎、应用内检查更新、手机触屏 UI 与双端同步。

## [v1.6.4](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.4) - 2026-12-28

- 改用自研零依赖 `sync-android-assets` 脚本替代 `cap sync`，修复 Android APK 云端构建问题。

## [v1.6.3](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.3) - 2026-12-28

- 修复 Android CI 缺失 `assets` 目录导致 `cap sync` 报错的问题，并加固 Gradle 构建配置。

## [v1.6.2](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.2) - 2026-12-28

- 改用静态 `capacitor.config.json` 与 `pnpm exec cap sync` 以适配 Android APK 云端构建。

## [v1.6.1](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.1) - 2026-12-28

- 修复 GitHub Actions Android APK 构建步骤，改用 runner 预装 Android SDK。

## [v1.6.0](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.6.0) - 2026-12-28

- 新增纯离线独立 Android APK 架构（同进程运行 `@pkmn/sim` 单双打与全图鉴引擎）及应用内检查更新。
- 新增手机端触屏自适应 UI。
- 新增局域网扫码直连与双端智能同步协议（支持 API Key、私有预设、本地插图原图等独立可选导出开关）。

## [v1.5.1](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.5.1) - 2026-12-28

- 新增剧情正文字体大小独立控制（12–26px）。
- 新增正文音乐播放器可选启用开关。

## [v1.5.0](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.5.0) - 2026-12-28

- 修复内置气场钩子，新增 2v2 双打回合制战斗。
- 补完 DIY 招式 / 特性 / 道具全栈联动；隐藏小手机尚未启用的预留插槽。
- 独立对战测试版接入全部 121 位官方角色与双打模式。
- 优化存档管理，新增插图总览画廊（未开启生图时隐藏入口），并实装 WebAudio 掌机音效系统。

## [v1.4.0](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.4.0) - 2026-12-28

- 实装全 1~9 世代 121 位官方馆主 / 天王 / 冠军动态队伍（按玩家队伍去掉最高与最低等级后的平均等级缩放）与 6 种 AI 战术风格。
- 实装 89 枚奖章的获得条件与自动解锁引擎。
- 新增剧场版特殊舞台与世界地图速达入口。
- 新增可选剧情段落内嵌 Chatu8 × NovelAI 插图系统（默认关闭）。

## [v1.3.1](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.3.1) - 2026-12-28

- 修复 Windows 端自动更新脱离 PowerShell 时静默退出问题，确保原地覆盖后可靠自动重启。

## [v1.3.0](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.3.0) - 2026-12-27

- 新增全 6 馆 165 枚荣誉勋章盒（涵盖道馆、华丽大赛、冠军、对战设施、纪念等分类）。
- 新增反派组织与宝可梦开局路径的 UI 自适应展示。
- 上线 DIY / DLC 扩展工坊、预设快捷选项卡片、主题标题/背景对比度校准与更新完成后自动重启。

## [v1.2.0](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.2.0) - 2026-12-27

- 上线 9 世代 38 版本日/夜共 76 套实机考据 UI 主题与模块化自定义拼装工坊。
- 上线纯宝可梦官方 OST 逐层 / 开战自动切歌 BGM 系统。
- 修复全 1~9 世代完整招式池与原版获得方式；背包技能机改走剧情变量并移除秘传技能机。
- 规范化气场机制并新增独立世界书观察页。

## [v1.1.0](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.1.0) - 2026-12-27

- 正式更名为「宝可梦RPG」。
- 实装 28 种最新世代精灵球捕获规则与捕获状态展示。
- 新增 Windows 一键原地增量热更新。
- 新增开局完整玩法指南与致谢、洛托姆悬浮 BGM 音乐盒以及未闭合标签容错修复。

## [v1.0.0](https://github.com/ansonx44/pokemon-rpg/releases/tag/v1.0.0) - 2026-12-27

- 独立桌面端与魔改 `@pkmn/sim` 全图鉴对战引擎首发，包含自由剧情冒险、全世代图鉴、交互地图与洛托姆小手机基础系统。
