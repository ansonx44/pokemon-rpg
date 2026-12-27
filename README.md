# 宝可梦RPG · 独立桌面端 RPG & 全图鉴对战引擎

脱离酒馆（SillyTavern）运行的独立 Windows 桌面端宝可梦 RPG：由 **大语言模型驱动自由剧情演绎**，并内置 **魔改 `@pkmn/sim` 原版向回合制对战引擎**、**1416 种全世代全形态宝可梦图鉴与招式库**、**全地区交互地图** 与 **洛托姆小手机全套系统**。

> 项目同时提供两个独立绿色版程序：
> - **完整正式版（`宝可梦RPG`）**：AI 剧情冒险 + 回合制战斗 + 全图鉴 + 交互地图 + 洛托姆小手机（论坛/通讯录/得文商店/培育中心/后院/跨存档云仓 HOME）。
> - **纯对战测试版（`宝可梦全图鉴对战测试版`）**：无需任何 API Key，纯离线 0 Token，内置全 1416 种宝可梦自由配队器与 6 档公平暗牌战术 AI。

---

## 界面预览

| 现代风剧情冒险 | 现代风回合制对战 | 像素风掌机对战 |
| :---: | :---: | :---: |
| ![Modern Story](previews/preview_modern_story.png) | ![Modern Battle](previews/preview_modern_battle.png) | ![Pixel Battle](previews/preview_pixel_battle.png) |

---

## 普通玩家下载与更新指南

### 1. 首次下载运行
1. 点击本仓库右侧的 **[Releases](../../releases)** 页面，下载最新版本压缩包：
   - 完整 RPG 版：`PokemonRPG-vX.X.X-win-x64.zip`
   - 纯对战测试版：`PokemonArena-Test-vX.X.X-win-x64.zip`
2. **完整解压**到任意英文或中文文件夹（请勿在压缩包预览窗口中直接双击）。
3. 双击 `宝可梦RPG.exe`（或 `宝可梦全图鉴对战测试版.exe`）即可启动，无需安装 Node.js 或其他运行环境。
4. 完整版首次启动后，点击顶部 **【AI与预设】** 填入你的 AI 接口（支持 OpenAI 兼容 / Google Gemini 原生 / GCP Vertex 原生 / Anthropic Claude 原生），即可开始自定义开局冒险。

### 2. 应用内一键原地自动更新（保留存档、API 设置与云仓）
软件顶部栏内置 **「vX.X.X · 检查更新」** 按钮（启动后自动静默检测）：
1. 检测到新版本时按钮会高亮提示；
2. 点击 **「⚡ 一键原地更新」**，程序会自动拉取轻量增量热更包（体积仅约全量包的 1/10，无需重新下载 170+ MB 整包），在后台完成解压校验、原地覆盖并**自动重启至新版**；
3. 更新过程绝不会动 `.exe` 同级目录的 **`data/`** 文件夹，你的个人数据全程保留：
- `data/config.json`：你的 API 接口与个人配置
- `data/saves/`：你的全部冒险存档
- `data/user_personas.json`：独立玩家人设档案
- `data/pokemon_home.json`：跨存档宝可梦云仓（HOME）

---

## 核心特性一览

- **双套 UI 主题一键切换**：支持现代深色仪表盘风 & 复古像素掌机风。
- **魔改原版回合制战斗引擎**：
  - 全 1416 形态（含全部地区形态、官方 Mega、全民非官方 Mega、超极巨化、太晶化、Z 招式多机制池共存）；
  - 14.5 特色机制：C/B/A/S 气场、动态场地、神兽双阶段锁血破盾、搭档种族值定档、羁绊指令（快躲开/站起来/坚持住/趁现在/羁绊 Mega）、自由物理交互（“口糊”战术裁判 + 战前对手套路生成）；
  - 6 档公平暗牌战术 AI（Lv.1 野生 → Lv.6 冠军大师，零读指令、迷雾记忆、2 层 Expectiminimax 博弈），并抽象为可拔插 `BattleAiEngine` 注册表接口（预留神经网络 / ONNX 模型槽位）；
  - 掌机逐拍演出动画 + 逐招完整精确伤害计算拆解报表。
- **双层招式库 & 内置真随机骰子**：升级/技能机/教学招式永久入库不遗忘，非战斗随时换装出战 4 招；潜力个体值（1d100）、先天遗传招式、剧情检定均走内置真随机骰。
- **洛托姆小手机套件**：宝可梦论坛（表区 + 91 专区，可挂载进下回合剧情）、训练家通讯录（NPC 自动同步 + 私聊/群聊）、得文商店（46 种道具买卖）、得文培育中心（蛋群相容/红线/不变石/遗传招式/孵蛋族谱）、宝可梦后院（7 生态区放养结算）、得文云仓 HOME（真正跨存档存取），并预留 DIY 工坊与扩展插件槽位。
- **多接口 AI 与完整预设管理器**：支持 OpenAI 兼容 / Google 原生 / Vertex 原生 / Claude 原生，支持主剧情 AI 与对战裁判小 AI 独立分流，兼容导入 SillyTavern 预设 JSON。

---

## 开发者本地构建

需要 Node.js 20+ 与 pnpm：

```bash
# 安装依赖
pnpm install

# 类型检查
pnpm typecheck

# 启动热更新开发环境（前端 + 后端）
pnpm dev

# 构建并打包完整正式版桌面程序（输出至 release/win-unpacked）
pnpm build:exe

# 构建并打包纯对战测试版桌面程序（输出至 release-arena/win-unpacked）
pnpm build:arena-exe
```

### 扩展接口入口
- **可拔插对战 AI 引擎注册表**：`server/battle/ai-registry.ts`
- **DIY 宝可梦/招式/特性/道具预留注册表**：`server/data/diy-registry.ts`（`GET/POST /api/diy/*`）
- **小手机插件清单**：`server/phone/phone-service.ts`（`PHONE_APP_PLUGINS`）
