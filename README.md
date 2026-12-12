<div align="center">

![AGY Context Banner](./docs/images/social-banner.svg)

# AGY Context

**专为 Antigravity 打造的纯本地只读、跨平台零依赖上下文可观测与实时工作台**

[![Release](https://img.shields.io/github/v/release/moxi9997/agy-context?style=flat-square&color=38bdf8)](https://github.com/moxi9997/agy-context/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/moxi9997/agy-context/ci.yml?style=flat-square&label=CI%20%28macOS%20%7C%20Linux%20%7C%20Windows%29)](https://github.com/moxi9997/agy-context/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-38bdf8?style=flat-square)](https://moxi9997.github.io/agy-context/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0%20runtime%20deps-22c55e?style=flat-square)](#架构与开发)
[![Read-Only](https://img.shields.io/badge/SQLite-100%25%20read--only-a78bfa?style=flat-square)](#安全与隐私保证)

**简体中文** · [English](./README_EN.md) · [在线交互 Demo](https://moxi9997.github.io/agy-context/) · [架构设计书](./docs/ARCHITECTURE.md) · [模块设计](./docs/MODULES.md) · [开发规范](./docs/DEVELOPMENT.md) · [更新日志](./CHANGELOG.md)

</div>

---

**AGY Context** 采用 **100% 纯 Node.js 内置 `node:sqlite`（`DatabaseSync` 严格只读模式）** 构建，无 Python、无 `node_modules`、零外部运行时依赖，不修改任何 Antigravity 数据库或账号配置。在右侧辅助面板与左侧全局仪表板之间提供毫秒级响应的上下文分析、缓存归因、轮次耗时、多 Agent 编队与跨会话检索能力。

## 实机预览

### v2.0.0 旗舰界面：`⌘K` 极速命令面板 + 会话健康度体检处方
![AGY Context v2.0.0 Command Palette & Session Health Doctor](./docs/images/v2-command-palette-health.png)

### 全局洞察大盘：周期环比趋势 + 缓存省钱量化 + 预算守护进度条
![AGY Context Global Insights Dashboard](./docs/images/insights-overview-dark.png)

### 深色驾驶舱：上下文时间线 + 缓存跌落根因归因 + 上下文浏览器
![AGY Context Dark Mode Cockpit](./docs/images/context-dark.png)

### 浅色主题（Linear 级低眩光质感）：瘦身顶栏 `⚙` 偏好菜单 + 缓存省钱高亮
![AGY Context Light Theme](./docs/images/workbench-light.png)

### 轮次甘特时间轴（Waterfall）：首字等待 / 模型生成 / 工具 / 重试四段瀑布流
![AGY Context Turn Gantt Waterfall](./docs/images/turns-gantt-dark.png)

### 文件活动双栏检查器 + 真实 Unified Diff + 英文界面（中/英一键切换）
![AGY Context File Activity Unified Diff & English UI](./docs/images/files-diff-en-dark.png)

---

## 核心特性

### 1. 右侧实时工作台（Aux Pane Sidecar · 5 大标签）
- **实时流（Live Tail）**：基于 mtime / WAL 快照缓存（无变化 0ms 命中，已结束会话自动退避至 12s 省电轮询），倒序展示完整步骤流，内置**卡死 / 重试智能诊断条**（自动识别代理断连 EOF、503/429 过载、长命令阻塞与 80% 压缩线预警）。
- **上下文（Context）、健康体检与缓存跌落归因（v2.0 升级）**：
  - **会话健康度体检中心 & 定制 `/compact` 处方（v2.0 新增）**：纯本地 5 维加权打分（`缓存效率 30` / `窗口余量 25` / `运行稳定 20` / `工具效率 15` / `吞吐速度 10`，满分 100 · `A/B/C/D` 评级），自动定位重复读文件、缓存雪崩、重试风暴与大体积步骤并附带 `#步骤` 一键跳转；基于当前会话实际修改的文件与目标自动生成**定制版 `/compact` 压缩指令**，默认折叠保持清爽，点击即展开处方。
  - 支持 `200K / 512K / 1M` 窗口切换、分模型阶梯费用估算（`$ / ¥` 一键切换）、Token 与耗时双环形图、6 分类堆叠时间线及双向联动上下文浏览器（`比前步 / 比前轮`、`全量 / 增量`、搜索排序与 `原文 / Markdown` 检视）。
  - **缓存跌落根因归因诊断**：自动归类每次缓存命中率断崖下跌的原因——`中途切换模型`、`触发上下文压缩`、`超过缓存 TTL 过期`、`大体积工具输出注入` 或 `前缀偏移`，给出估算失效 Token 与可执行优化建议，并支持一键聚焦时间线或跳转到对应步骤。
  - **Skill / Rule / MCP 上下文黑洞 ROI 审计（v3.3 新增）**：纯只读核查已启用的 Antigravity MCP 工具 Schema、规则与 `SKILL.md` 占用 vs 本会话真实调用，精准揪出「常驻吃掉 7k+ 基线上下文却 0 调用」的闲置 MCP 插件、高消耗工具与重复读文件冗余，默认折叠零打扰。
  - **最占上下文步骤（Top 8）**：点击任意条目直接穿透跳转至实时流对应步骤并高亮检查器。
- **统计（Turns）与甘特瀑布流（v1.5 新增）**：三级轮次耗时解剖（轮次总览 → 毫秒级模型/工具子步骤与真实首字延迟 TTFT → 完整回复、思考与命令详情），内置**甘特时间轴（Waterfall）**直观可视化每步 `首字等待 / 模型生成 / 工具执行 / 重试等待` 耗时分布与瓶颈。
- **编队（Fleet）与总账树 / 关键路径（v3.3 升级）**：递归汇总 Antigravity 父子/嵌套子 Agent 的总花费、总 Token、缓存省钱、并行提速倍数（`1.x×`）与**关键路径瓶颈**，一屏看清复杂任务的完整成本树。
- **命令 & 文件（Cmds & Files）**：
  - **命令执行检查器**：按主程序聚合过滤、退出码与耗时统计、完整脚本复制（兼容 Windows PowerShell / CMD 含空格引号路径）。
  - **文件活动双栏检查器 + 真实 Diff 预览（v1.5 增强）**：宽屏双栏滑动抽屉 / 窄屏内联展开，完整展示每个文件的读/改/写/搜索时间线、行号变更提示、**高亮 Unified Diff 代码片段**与一键定位实时流步骤。

### 2. 左侧导航栏全局洞察仪表板（MCP App · 跨会话全景）
- **Antigravity 跨会话全景大盘 + 5 小时滚动燃尽率（`$/h`）**：专注读取本地 Antigravity SQLite WAL 与会话记录，统一汇总 Token、缓存命中率、费用、缓存省钱与 5 小时滚动燃尽率，绝不扫描任何无关外部工具目录。
- **Antigravity 省钱与提效顾问（v3.3 新增）**：纯本地规则汇总全周期缓存跌落根因、跨会话高频重复读取文件与高水位/重试风暴会话，量化**「估算可挽回金额（\$ / ¥）」**，支持直达对应会话并一键复制定制 `AGENTS.md` 防膨胀优化规则。
- **双面在线交互式 Demo**：访问 [moxi9997.github.io/agy-context](https://moxi9997.github.io/agy-context/) 即可零安装在线切换体验 **Global Insights 全局大盘** 与 **Sidecar 实时工作台**。
- **纯本地会话星标、标签与复盘批注（v3.0 新增）**：绝不碰宿主数据库，独立保存于 `~/.agy-context-notes.json`；支持卡片一键打星（`★`）、写批注与 `#标签` 筛选（Sidecar `⌘K` 与 CLI `agy-context note` 同步支持）。
- **跨会话全景大盘 + 缓存省钱 & 预算守护**：6 项核心 KPI 附带**环比上一同等周期变化（Δ% / ±pp）**；新增**「缓存命中节省估算」**量化高缓存命中省下的费用与比例，内置可配置的**日 / 7 天 / 30 天费用预算守护进度条**；搭配近 7 天用量与费用双柱图、8 周活跃热力图、Token 与耗时双环形图及**模型 / 项目缓存效率与费用排行榜**。
- **同源交互与单会话复盘**：全局看板顶栏内置同款 `⚙` 偏好菜单，单会话统计页同样集成默认收起的**轮次甘特时间轴**与文件真实 Diff 预览。
- **跨会话 A/B 对比（v1.5 新增）**：在会话卡片墙勾选任意 2 个会话（或顶栏点击 `⇄ 会话对比`），并排量化对比总耗时、TTFT、吐字速度 TPS、缓存命中率、跌落次数、Token、费用与重试次数，自动标注胜出项并支持一键复制对比 Markdown。
- **一键导出周期复盘周报 / 月报（v1.5 新增）**：顶栏点击 `↓ 周报` 自动生成当前周期（日报 / 周报 / 月报）Markdown 复盘报告（含环比趋势、模型与项目效率榜、Top 10 高消耗会话，默认开启隐私脱敏）。
- **跨会话全文检索**：支持按 `全部 / 命令 / 报错 / 文件 / 提示词` 在历史会话中即时检索（内置 64 会话 LRU 索引缓存），点击命中条目直达该会话复盘页。
- **零跳动交互体验**：交互重渲染与自动刷新全程保持视觉锚点与滚动位置。

### 3. 效率工具链（极致交互工艺 · `⌘K` 命令面板 · 终端 CLI · 交互 HTML 报告 · 主动提醒）
- **极致交互工艺（v2.1 新增）**：
  - **宽屏可拖拽分栏手柄**：5 大标签宽屏双栏均支持悬停发光拖拽微调左右比例（分标签持久化记忆，双击手柄或 `⌘K` 一键重置黄金比例）。
  - **时间线悬浮十字准星 HUD**：鼠标滑过上下文时间线零重绘驱动 SVG 准星与自动避让毛玻璃浮窗，实时读数。
  - **直达呼吸光晕 & 返回原处胶囊（`Alt+[`）**：从健康体检 / 缓存跌落 / Top 8 / 文件时间线跳转到 `#步骤` 后自动触发青色呼吸光晕高亮，左下角浮出 `← 返回原页` 胶囊一键还原原标签与滚动位置。
  - **滑动 GPU Tab 指示条 + 弹簧微动效 + 就地 `✓ 已复制` 确认**：全站按钮微压回弹、键盘 `:focus-visible` 焦点环、就地绿色复制确认、搜索实时计数与 `<mark>` 高亮、空态一键重置筛选。
- **双面板 `⌘K / Ctrl+K` 全局极速命令面板（v2.0 / v2.1 增强）**：右侧实时工作台与左侧全局洞察大盘顶栏均配有极简 `⌘K` 入口，支持 `<mark>` 模糊高亮、最近 3 条常用置顶、`Tab` 跳组、零重绘方向键导航、输入 `#步骤号` 瞬间直达与一键触发智能处方。
- **单文件交互式 HTML 复盘报告导出（v2.0 新增）**：除 Markdown 与 JSON 外，导出弹窗新增 `下载交互 HTML`，一键生成**零外部资源依赖**的离线单文件 `.html` 报告，内置深浅主题一键切换、内联 SVG 上下文增长曲线、5 维健康度体检表、缓存跌落归因与 Top 耗尽步骤（默认开启隐私脱敏），可直接发给团队或归档。
- **零依赖跨平台终端 CLI（`cli.mjs` / `npx agy-context` · v2.2 升级）**：内置零依赖 `package.json`（支持 `npx` 与全局安装），兼容 macOS / Linux / Windows，全子命令支持 `--json`：
  ```bash
  npx agy-context status                    # 实时会话状态、窗口占用与费用
  npx agy-context doctor                    # 5 维健康度打分 + 定制 /compact 处方
  npx agy-context roi                       # Skill / Rule / MCP 上下文黑洞 ROI 审计
  npx agy-context fleet                     # 父子子 Agent 编队总账树与关键路径分析
  npx agy-context advise 7d                 # 跨会话省钱顾问 + 定制 AGENTS.md 优化规则
  npx agy-context watch                     # 实时刷新终端仪表盘（含 5h 燃尽速度）
  npx agy-context statusline --format tmux  # 单行极简状态输出（适配 tmux / Starship / zsh）
  npx agy-context burn --hours 5            # 5 小时滚动燃尽速率与预算触顶预测
  npx agy-context analytics 7d              # 跨会话全局趋势与缓存省钱统计
  npx agy-context note <id> --star --tag perf --text "核心根因" # 纯本地打星标与复盘批注
  npx agy-context notes --starred           # 查看已星标/按标签筛选的复盘会话
  npx agy-context search "RESOURCE_EXHAUSTED" # 跨会话全文检索
  npx agy-context compare <idA> <idB>       # 双会话 A/B 量化对比
  npx agy-context export --format html --out report.html # 导出脱敏交互式 HTML 报告
  npx agy-context config init               # 初始化 ~/.agy-context.json（自定义模型单价/预算）
  ```
- **主动异常提醒引擎（v1.5 新增）**：顶栏铃铛 `🔔` 可自定义 4 项阈值（静默卡死、上下文压缩线、缓存跌落雪崩、累计失败重试），支持 3 分钟防刷屏冷却、可选 **Web Audio 柔和提示音**、可选系统桌面通知与历史提醒一键定位。
- **全界面中英文 i18n 一键切换（v1.5 新增）**：右侧栏与全局洞察看板均内置零依赖 `中文 / English` 即时切换按钮（及快捷键 `l`），自动识别系统语言并持久化偏好。
- **一键导出会话复盘报告（Markdown / HTML / JSON）**：内置默认开启的**隐私脱敏开关**，自动掩码 macOS / Linux / Windows 用户名路径、邮箱、Bearer Token、API Key 与环境变量密钥，支持实时预览、复制 Markdown 或下载 `.md` / `.html` / `.json`。
- **响应式宽窄双模 + 深浅双主题**：根据侧栏相对工作区宽度占比（`> 50%`）平滑切换窄栏与宽屏驾驶舱；主题默认跟随宿主明暗变化，也支持点击顶栏 `⚙` 偏好菜单（或快捷键 `t`）手动锁定 `跟随宿主 / 固定深色 / 固定浅色`。
- **全套键盘快捷键**：

| 快捷键 | 功能 |
| --- | --- |
| `⌘K` / `Ctrl+K` | 打开全局极速命令面板（支持 `<mark>` 模糊高亮、`Tab` 跳组与 `#N` 直达步骤） |
| `Alt` + `[` | 跳转查看步骤后，一键返回刚才所在标签页与滚动位置 |
| `1` – `5` | 在 5 个主标签页间瞬间切换 |
| `/` | 聚焦当前标签页搜索框 |
| `j` / `k` 或 `↓` / `↑` | 在检查器中切换下一条 / 上一条记录 |
| `t` | 循环切换主题（跟随宿主 / 固定深色 / 固定浅色） |
| `l` | 一键切换中英文界面（中文 / English） |
| `e` | 打开会话复盘报告导出弹窗（Markdown / HTML / JSON） |
| `r` | 立即手动刷新当前会话数据 |
| `?` | 打开 / 关闭键盘快捷键速查表 |
| `Esc` | 关闭当前弹窗/命令面板或清空并失焦搜索框 |

### 4. 内置在线热更新（零依赖 + SHA-256 双重校验）
- 点击顶栏版本号（`v3.0.0`）或全局看板「更新」按钮即可检查 GitHub Releases 最新版本并**一键在线更新**。
- **默认零后台联网**：仅在用户手动点击「检查更新」时请求 GitHub Releases；如需自动提醒，可在更新弹窗中主动开启「每 12 小时自动检查」。
- **安全机制**：下载源白名单锁定 `moxi9997/agy-context` + HTTPS；先校验整包 SHA-256 与逐文件 SHA-256 再落盘；更新前自动备份、失败自动回滚。

---

## 环境要求

- **零外部包依赖**：插件目录内无 `node_modules`，无需 Python。
- **右侧栏 Sidecar**：直接使用 Antigravity 内置 Electron Node（v24+），在 Windows / macOS / Linux 下开箱即用。
- **左侧栏全局洞察 MCP App**：通过系统 `PATH` 中的 `node` 启动，需 **Node.js ≥ 22.5**（推荐 Node.js 24 LTS，内置 `node:sqlite`）。

## 安装指南

### 方式 A：单行命令一键安装（推荐，自动校验 SHA-256）

**macOS / Linux：**
```bash
curl -fsSL https://raw.githubusercontent.com/moxi9997/agy-context/main/scripts/install.sh | bash
```

**Windows (PowerShell)：**
```powershell
irm https://raw.githubusercontent.com/moxi9997/agy-context/main/scripts/install.ps1 | iex
```

### 方式 B：手动下载压缩包安装

从 [GitHub Releases](https://github.com/moxi9997/agy-context/releases/latest) 下载 `agy-context.zip`，解压到 Antigravity 本地插件目录，确保结构为 `<plugins目录>/agy-context/plugin.json`：

**macOS / Linux：**
```bash
mkdir -p ~/.gemini/config/plugins
unzip -o agy-context.zip -d ~/.gemini/config/plugins
```

**Windows (PowerShell)：**
```powershell
New-Item -ItemType Directory -Force -Path "$env:USERPROFILE\.gemini\config\plugins" | Out-Null
Expand-Archive -Path .\agy-context.zip -DestinationPath "$env:USERPROFILE\.gemini\config\plugins" -Force
```

### 启用插件
1. 打开 Antigravity 的 **Customizations / Plugins** 管理面板。
2. 找到 **AGY Context** 并开启。
3. 在左侧导航栏点击 **AGY Context** 打开全局洞察大盘，或在会话右侧栏顶部 `+` 菜单选择 **AGY Context** 打开单会话 5 标签实时监控面板（0 消息、0 Token）。

---

## 架构与开发

```text
agy-context/
├── LICENSE                    # MIT 开源协议
├── SECURITY.md                # 安全架构保证与漏洞上报说明
├── CONTRIBUTING.md            # 贡献指南
├── package.json               # 零外部依赖包清单（支持 npx agy-context 与 npm scripts）
├── plugin.json                # Antigravity 插件清单
├── reader.mjs                 # 只读 SQLite 门面（缓存归因 / 跨会话检索 / A/B 对比）
├── cli.mjs                    # 零依赖终端 CLI（status / doctor / roi / fleet / advise / watch / statusline / burn / note / config）
├── updater.mjs                # 零依赖 SHA-256 校验与原子回滚在线更新器
├── core/                      # 13 个模块化领域引擎（config/sqlite/protobuf/pricing/diff/cache-attribution/health/burn-rate/compare/notes/context-roi/fleet-ledger/advisor）
├── ui.html                    # 编译生成的单文件零依赖侧栏 UI
├── ui/                        # 模块化可读侧栏源码（13 个 JS 模块）
├── insights/                  # 模块化可读全局看板源码（14 个业务模块 + vendor SDK 隔离）
├── sidecars/panel/main.mjs    # 右侧栏 Sidecar HTTP API 服务
├── mcp/
│   ├── server.mjs             # 左侧全局洞察 MCP stdio 服务
│   └── insights_app.html      # 编译生成的单文件全局洞察 MCP App
├── docs/
│   ├── ARCHITECTURE.md        # 软件架构设计书（含 Mermaid 架构图与信任边界）
│   ├── MODULES.md             # 模块设计文档与接口契约
│   ├── DEVELOPMENT.md         # 开发指南、工程规范与可审计治理要求
│   └── demo/index.html        # GitHub Pages 零安装浏览器交互式静态 Demo
├── scripts/                   # build-ui / build-insights / build-demo / build-release / bench / install
└── tests/                     # 零依赖 node:test 自动化测试套件（35 项测试 + 5000 步基准 ~24ms）
```

### 常用开发命令

```bash
# 重新编译单文件 ui.html、mcp/insights_app.html 与静态 Demo
npm run build

# 校验产物一致性与全量 .mjs 语法（CI 必检）
npm run check

# 运行零依赖全量单元测试（macOS / Linux / Windows 通用）
npm test

# 运行 5,000 步大体积会话性能基准测试（实测 ~24ms）
npm run bench

# 本地构建发布包（产物位于 dist/）
node scripts/build-release.mjs --tag v3.0.0
```

### 发版流程
推送 `v*` 标签后，GitHub Actions（`.github/workflows/ci.yml` 与 `release.yml`）会在 **Ubuntu / macOS / Windows** 三平台自动执行全量测试并发布包含 `agy-context.zip`、`agy-context-bundle.json.gz` 与 `manifest.json` 的 Release。

---

## 安全与隐私保证

- **100% 本地只读**：所有 SQLite 连接强制使用 `{ readOnly: true }` + `PRAGMA query_only = ON`，绝不写入任何 Antigravity 数据库或配置文件。
- **不读取账号凭据**：绝不触碰 OAuth Token 或调用任何外部配额 API。
- **隐私脱敏导出**：导出会话复盘报告时默认自动脱敏本地用户名路径、邮箱与疑似密钥。
- **可控网络访问**：仅在用户手动触发「检查更新」（或显式开启自动检查开关）时访问 GitHub Releases，绝不上传任何本地会话数据。

## 常见问题（FAQ）

- **左侧栏全局洞察打不开或提示 Node 版本过低？**  
  右侧栏 Sidecar 使用 Antigravity 内置 Electron Node 开箱即用；左侧栏 MCP App 依赖系统 `PATH` 中的 `node`，请确认 `node -v` 为 **v22.5+**（推荐 v24 LTS）。
- **浅色/深色主题和宿主不一致？**  
  默认自动侦测宿主明暗并切换；也可直接点击右上角 `◐ / ☾ / ☀` 按钮（或按快捷键 `t`）手动固定浅色或深色主题。
- **Windows 下命令路径带空格显示异常？**  
  `v1.4.0` 已升级引号感知命令解析器，完整支持 `"C:\Program Files\..."` 及 `pwsh -Command` / `cmd /c` 等封装命令识别。
