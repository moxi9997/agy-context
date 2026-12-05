# AGY Context

纯本地只读、跨平台零依赖、支持一键在线热更新的 Antigravity 上下文洞察与实时活动监控插件（Windows / macOS / Linux 通用）。

采用 **100% 纯 Node.js 内置 `node:sqlite`（`DatabaseSync` 只读模式）** 实现，无需 Python、无需 `npm install`、不修改任何 Antigravity 数据库或账号配置。

## 核心能力

### 1. 会话右侧栏（Aux Pane Sidecar）
- **实时流（Live Tail）**：每 2 秒只读刷新当前会话，按倒序展示完整步骤流，区分工具调用（真实命令行与退出码）、模型回复、用户输入、API 失败重试（整行标红与 503/超时原因）、系统事件及 WAL 静默时长；默认自动绑定当前窗口会话，并支持下拉切换任意历史或运行中会话。
- **上下文（Context）**：支持 `200K / 512K / 1M` 窗口切换、Token 构成与耗时双环形图、逐轮增长与缓存命中时间线、上下文浏览器与一键复制 `/compact`。
- **统计（Turns）**：三级可展开轮次统计表（轮次汇总 → 毫秒级模型/工具子步骤与真实首字延迟 TTFT → 完整回复、思考与命令明细），支持按时间倒序/正序、仅看失败重试及过滤。
- **编队（Fleet）**：四区块多 Agent 编队视图（头部指标、Agent 网络、跨 Agent 泳道与协作任务、事件检查器）。
- **命令 & 文件（Cmds & Files）**：统计会话内所有命令执行（按程序分布筛选、退出码与耗时）及文件读/改/写/搜索活动（含 `+增 / -删` 行数）。

### 2. `/context` 自动滑出右侧上下文专窗（MCP App · Aux Pane）
- 在任意对话中输入 `/context`，即可自动在右侧栏滑出并刷新专属**「上下文」**面板（全高自适应、不占聊天记录空间）：上方展示「当前上下文」窗口占用进度条（支持 `200K / 512K / 1M` 切换与 80% 压缩预警斜纹区），下方展示彩色玻璃底「上下文浏览器」（支持步骤下拉回溯、`全量 / 增量` 切换、分类展开搜索排序与 `原文 / Markdown` 检视）。

### 3. 左侧导航栏全局仪表板（MCP App · AGY Context）
- 在 Antigravity 左侧导航栏直接打开 **AGY Context** 全屏仪表板：6 项核心 KPI、近 7 天用量与费用双柱图、8 周活跃热力图、Token 与耗时双环形图、项目 / 技能 / 工具 / 命令四栏排行，以及点击任意会话卡片直达 5 标签单会话复盘工作台。

### 3. 内置在线更新（零依赖 + SHA-256 双重校验）
- 点击右侧栏右上角版本号（`v1.x.x`）或全局仪表板右上角「更新」按钮即可检查 GitHub Releases 最新版本并**一键在线更新**。
- **默认零后台联网**：仅在用户手动点击「检查更新」时请求 GitHub Releases；如需自动提醒，可在更新弹窗中主动开启「每 12 小时自动检查」。
- **安全机制**：下载源白名单锁定 `moxi9997/agy-context` + HTTPS；先校验压缩包整包 SHA-256 与逐文件 SHA-256 再落盘；更新前自动备份、失败自动回滚；侧栏代码变更时自动触发优雅热重启，无需手工解压覆盖。

## 环境要求

- **零外部包依赖**：插件目录内无 `node_modules`，无需 Python。
- **右侧栏 Sidecar**：直接使用 Antigravity 内置 Electron Node（v24+），在 Windows / macOS / Linux 下开箱即用。
- **左侧栏全局洞察 MCP App**：通过系统 `PATH` 中的 `node` 启动，需 **Node.js ≥ 22.5**（推荐 Node.js 24 LTS，内置 `node:sqlite`）。

## 安装步骤

从 [GitHub Releases](https://github.com/moxi9997/agy-context/releases/latest) 下载 `agy-context.zip`，解压到 Antigravity 本地插件目录，确保目录结构为 `<plugins目录>/agy-context/plugin.json`：

### macOS / Linux
```bash
mkdir -p ~/.gemini/config/plugins
unzip -o agy-context.zip -d ~/.gemini/config/plugins
```
解压后路径：`~/.gemini/config/plugins/agy-context/plugin.json`

### Windows (PowerShell)
```powershell
New-Item -ItemType Directory -Force -Path "$env:USERPROFILE\.gemini\config\plugins" | Out-Null
Expand-Archive -Path .\agy-context.zip -DestinationPath "$env:USERPROFILE\.gemini\config\plugins" -Force
```
解压后路径：`%USERPROFILE%\.gemini\config\plugins\agy-context\plugin.json`

### 启用插件
1. 打开 Antigravity 的 **Customizations / Plugins** 管理面板。
2. 找到 **AGY Context** 并开启。
3. 可在左侧导航栏点击 **AGY Context** 打开全局洞察，或在对话中直接输入 `/context` 呼出右侧实时监控面板。

## 开发者发版流程

```bash
# 1. 更新 plugin.json 中的 version（例如 1.0.1）
# 2. 提交并打 tag 推送，GitHub Actions 将自动构建并发布 Release（含 zip + bundle.json.gz + manifest.json）
git commit -am "release: v1.0.1"
git tag v1.0.1
git push origin main --tags
```

## 安全与隐私说明

- **100% 本地只读**：所有 SQLite 连接强制使用 `{ readOnly: true }` + `PRAGMA query_only = ON`，绝不写入任何会话数据库。
- **可控网络访问**：仅在用户手动触发「检查更新」（或显式开启自动检查开关）时访问 GitHub Releases；绝不上传任何本地会话、代码或隐私数据。
