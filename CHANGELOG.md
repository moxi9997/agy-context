# Changelog

All notable changes to **AGY Context** are documented in this file.

## [3.3.0] - 2026-12-13
### Added (Antigravity-Native Deep Observability Trio)
- **Skill / Rule / MCP Context ROI & "Black-Hole" Auditor (`core/context-roi.mjs`)**: Strictly read-only scan of configured Antigravity MCP tool schemas (`~/.gemini/antigravity/mcp/<server>/*.json`), plugin rules, loaded `SKILL.md` footprints, per-tool token drain, and repeated file reads (`>= 3×`). Surfaces idle MCP servers consuming thousands of baseline schema tokens with 0 session calls (`A–D` efficiency grade) as a calm collapsed-by-default card in both Sidecar & Global Insights + `agy-context roi`.
- **Subagent Fleet Total-Cost Ledger Tree & Critical Path (`core/fleet-ledger.mjs`)**: Recursively discovers Antigravity parent/child/grandchild subagent sessions (up to depth 3), rolls up unified total spend, cache savings, total tokens, total steps, **Critical Path** (longest root-to-leaf execution chain), and **Parallel Speedup (`N×`)** across Sidecar `编队`, Global Insights `编队`, and `agy-context fleet`.
- **Cross-Session Savings & Workflow Advisor (`core/advisor.mjs`)**: Deterministic period-wide analyzer quantifying estimated avoidable spend (`$` / `¥`) by cache-drop root cause, surfacing cross-session hot repeatedly-read files, window-bloat sessions, and retry storms — plus one-click copy of tailored `AGENTS.md` context-efficiency rules in Global Insights (`insights/js/advisor-ui.js`), `/api/advisor`, and `agy-context advise`.

## [3.2.0] - 2026-12-12
### Changed / Removed (Pure Antigravity Focus)
- **Dedicated 100% to Antigravity Context**: Removed all non-Antigravity external coding-agent parsers and adapters (`core/adapters/`, Codex CLI, Claude Code, Gemini CLI JSONL/JSON scanners, `agy-context adapters`, `--source` flags, `/api/adapters`, and multi-agent source switcher/badges in Global Insights UI).
- **Leaner & Strictly Scoped**: AGY Context now reads exclusively from Antigravity's local read-only SQLite databases (`~/.gemini/antigravity/`) plus optional user files (`~/.agy-context.json`, `~/.agy-context-notes.json`), while retaining all Antigravity features including native Subagent Fleet (`编队`), Session Stars/Tags/Notes, 5h Burn Rate, Semantic 4-module Global Insights, Dual-Surface GitHub Pages Demo, and `Formula/agy-context.rb`.

## [3.1.0] - 2026-12-11
### Added
- **Multi-Agent Full Drill-Down, Cross-Agent Search, Cross-Agent A/B Compare & Gemini CLI Adapter**:
  - Clicking any **Codex CLI**, **Claude Code**, or **Gemini CLI** session card now drills down into the full 5-tab detail cockpit (`Live`, `Context`, `Turns`, `Fleet`, `Cmds & Files`) via `readJsonlSessionDetail()` + `readExternalSessionDetail()`.
  - Added read-only **Gemini CLI** adapter (`~/.gemini/tmp`, `.json` & `.jsonl` transcripts) with amber `Gemini` source badges and filter chips across Global Insights, MCP, Sidecar API, and CLI (`--source all|antigravity|codex|claude-code|gemini-cli`).
  - Cross-session full-text search (`searchCrossSessions`) and A/B Compare (`compareSessions`) now seamlessly span Antigravity, Codex CLI, Claude Code, and Gemini CLI sessions.
- **Semantic Split of Global Insights Frontend (`insights/js/`)**: Replaced monolithic `insights/js/dashboard.js` with 4 clean, human-readable ES modules: `charts.js`, `overview.js`, `session-detail.js`, and `mcp-client.js`.
- **Dual-Surface GitHub Pages Live Demo (`docs/index.html`)**: Upgraded `https://moxi9997.github.io/agy-context/` from a single-page redirect into a live Dual-Surface Switcher Shell toggling smoothly between **Global Insights Dashboard** (`docs/demo/insights.html`, showcasing all 4 coding agents, Codex drill-down, cross-agent A/B Compare, and Star/Tag/Note editing) and **Sidecar Real-Time Workbench** (`docs/demo/index.html`), all validated by `scripts/build-demo.mjs --check`.
- **Distribution Readiness (`Formula/agy-context.rb` & `npm pack`)**: Added official Homebrew Formula (`Formula/agy-context.rb`, Ruby syntax verified) and verified lean 28-file `npm pack` tarball (`362 kB`, zero dev/test/docs bloat), backed by **39 zero-dependency tests** and 23 ms 5,000-step benchmark.

## [3.0.0] - 2026-12-11
### Added
- **Multi-Agent True Read-Only Parsing (Antigravity + Codex CLI + Claude Code)**: Upgraded `core/adapters/jsonl-agent.mjs` from discovery-only to a full mtime-cached read-only JSONL parser for **OpenAI Codex CLI** (`~/.codex/sessions`) and **Claude Code** (`~/.claude/projects`). Unified analytics (`readAnalytics`, `readBurnRate`, `cli.mjs analytics/burn --source all|antigravity|codex|claude-code`) and Global Dashboard now aggregate tokens, prompt-cache hit rate, cost, savings, and 5h burn rate across all detected coding agents with a sleek `全部 Agent / Antigravity / Codex / Claude` switcher bar and per-card source badges (`AGY` / `Codex` / `Claude`).
- **Pure Local Session Stars, Tags & Notes (`core/notes.mjs`)**: Independent atomic local store (`~/.agy-context-notes.json`, zero writes to Antigravity DBs) with full UI + MCP + Sidecar API + CLI (`agy-context note` / `notes`) support — star important sessions, attach `#tags`, write post-mortem notes, filter by `★ Starred` or `#tag` in Global Dashboard, and star the active session in 1 keystroke from Sidecar `⌘K`.
- **Full `core/` Modular Refactor**: Extracted `core/sqlite.mjs`, `core/diff.mjs`, `core/cache-attribution.mjs`, `core/compare.mjs`, and `core/notes.mjs` out of `reader.mjs` (13 focused, pure-ESM `core/` modules), plus semantic helper facade `insights/js/helpers.js` and `insights/js/notes-ui.js`.
- **Public Showcase & Live GitHub Pages Demo**: Added 1280×640 vector Hero Social Banner (`docs/images/social-banner.svg`), GitHub Pages root landing (`docs/index.html` -> `./demo/`), and updated test coverage to **35 zero-dependency tests** + 5,000-step benchmark (~24 ms).

## [2.2.0] - 2026-12-11
### Added
- **Open-Source Governance & Engineering Docs**: Added MIT `LICENSE`, `SECURITY.md`, `CONTRIBUTING.md`, GitHub Issue/PR templates, **Software Architecture Design (`docs/ARCHITECTURE.md`)**, **Module Design Specification (`docs/MODULES.md`)**, and **Development Guide & Engineering Standards (`docs/DEVELOPMENT.md`)**.
- **Modular `core/` Domain Architecture & Readable Dashboard Source**: Extracted `core/config.mjs`, `core/protobuf.mjs`, `core/pricing.mjs`, `core/health.mjs`, `core/burn-rate.mjs`, and `core/adapters/{index,antigravity,jsonl-agent}.mjs` out of `reader.mjs`; de-minified legacy `insights/js/app-core.js` into clean, readable `insights/js/dashboard.js`.
- **Zero-Friction Distribution (`package.json`) & Power-User CLI**: Added zero-dependency `package.json` (`bin: agy-context`) and upgraded `cli.mjs` with `watch`, `statusline [--format plain|tmux|json]`, `burn [--hours 5]`, `config [show|init|path]`, and `adapters`.
- **Local User Configuration (`~/.agy-context.json`)**: Supports custom model pricing overrides, currency/FX rate, rolling burn-rate window, budget caps, and ignored workspaces without touching Antigravity host configs.
- **Rolling 5-Hour Burn-Rate Engine & Multi-Agent Adapter Registry**: Tracks `tokens/min`, `$/hr`, 8h workday projection, and daily budget headroom (surfaced in Global Dashboard & CLI `burn` + `/api/burn`), alongside a pluggable read-only telemetry adapter registry (`Antigravity`, `Claude Code JSONL`, `Codex JSONL`).
- **Zero-Install Static Browser Demo & 5,000-Step Benchmark**: Added `scripts/build-demo.mjs` -> `docs/demo/index.html` and `scripts/bench.mjs` (~24 ms for 5,000-step parse + health + burn-rate, enforced in 3-OS CI).

### Fixed
- Removed Electron/macOS-sticky native `title` tooltips on the Global Dashboard 7-day bar chart and 8-week activity heatmap so OS tooltip overlays never linger across panes.

## [2.1.0] - 2026-12-11
### Enhanced (Ultra-Craft Interaction Polish)
- **Sliding GPU Tab Indicator & Spring Micro-Interactions**: Replaced instant border swaps with a GPU-accelerated sliding cyan ink bar (`#tabInk` + `ResizeObserver`), added spring-damped entrance animations for Command Palette, modals, preferences popovers, and toasts, tactile button press feedback (`scale(0.96)`), and keyboard-only `:focus-visible` focus rings across both Sidecar and Global Dashboard (full `prefers-reduced-motion` support).
- **Wide-Mode Draggable Split-Pane Resizers**: All 5 wide split-pane views (`Live Tail`, `Context`, `Turns`, `Fleet`, `Commands & Files`) now feature an invisible-until-hover draggable divider with per-tab ratio persistence (`localStorage`), smooth 120fps pointer capture, and double-click (or `⌘K` action) reset to golden ratios.
- **Interactive Context Timeline Crosshair & Floating HUD**: Hovering across the Context Timeline SVG moves a zero-rerender vertical crosshair + glowing dot and auto-flipping frosted HUD displaying exact `#step`, window tokens, delta, cache hit rate, and TPS.
- **Inline Copy Confirmation (`✓ 已复制`)**: Every copy button across Live Inspector, Context Browser, Health Playbook, `/compact`, Turns, Commands/Files, and Export Modal now confirms in-place in calm green for 1.35s alongside toast feedback.
- **Step Spotlight Pulse & Jump-Back Breadcrumb (`Alt+[`)**: Direct `#step` jumps from Health Doctor, Cache Drops, Heavy Steps, File Activity, or `⌘K` now trigger a 1.4s cyan breathing spotlight halo and reveal a floating `← 返回原页` pill to restore the previous tab & scroll position in one click.
- **Upgraded Dual `⌘K` Command Palettes & Search UX**: Added `<mark>` fuzzy match highlighting (title, subtitle & badge), recent-3 command memory, `Tab` group jumping, zero-DOM-rebuild arrow navigation, compact `⌘K` header trigger pills on both Sidecar & Global Dashboard, live search hit counts (`X/Y`) with `<mark class="hl">` highlighting, and actionable one-click filter reset buttons in empty states.

## [2.0.0] - 2026-12-11
### Added
- **Global `⌘K / Ctrl+K` Command Palette (Both Sidecar & Global Dashboard)**: Linear/Raycast-grade keyboard-first palette with fuzzy matching, `#N` direct step jump, Smart Prescriptions (Tailored `/compact`, Jump to Latest Error, Jump to Heaviest Step, Jump to Cache Drops), Tab & View switching, Session Switcher, Quick Export, and Preferences — works identically in both the Sidecar Workbench (`ui/js/palette.js`) and Global Insights Dashboard (`insights/js/palette.js`).
- **Session Health Doctor & Tailored `/compact` Prescription**: Computes a weighted 0–100 health score (`A / B / C / D`) across 5 dimensions (`Cache 30` / `Window 25` / `Stability 20` / `Efficiency 15` / `Speed 10`) in `reader.mjs`, detects repeated file reads, cache-drop storms, retry loops, and heavy steps with direct `#step` jump links, and generates a context-aware `/compact ...` prescription citing actively edited files and the current goal. Displayed as a calm collapsed-by-default card inside the Context tab.
- **One-Click Standalone Interactive HTML Session Report**: Export any session into a self-contained single-file `.html` report (`下载交互 HTML` / `cli.mjs export --format html`) with zero external assets, built-in Dark/Light toggle, inline SVG context growth curve, 5-dimension Health Doctor scorecard, Cache Drop Attribution, Top Heavy Steps, and default-on privacy redaction.
- **Zero-Dependency Cross-Platform Terminal CLI (`cli.mjs`)**: Ships inside the plugin runtime bundle (`RUNTIME_FILES`) with full macOS / Linux / Windows support and `--json` output:
  - `status` — live session snapshot, window usage, cache hit rate & cost
  - `doctor` — 5-dimension Session Health Doctor report + tailored `/compact` command
  - `analytics [24h|7d|30d|all]` — period overview, deltas & cache savings
  - `search <query>` — cross-session full-text search
  - `compare <idA> <idB>` — side-by-side A/B scorecard
  - `export [--format md|html|json] [--out <file>] [--no-redact]` — portable session reports

## [1.6.0] - 2026-12-11
### Added
- **Cache Savings Quantification**: Computes exact USD/CNY cost savings (`estimated_cache_savings_usd` & `cache_savings_pct`) vs uncached input pricing across single sessions, global period analytics, Session A/B Compare, and Markdown reports.
- **Period Budget Guard**: Configurable daily / 7-day / 30-day reference cost budgets in the Global Insights Dashboard with a calm color-coded progress strip (`ok / warn / danger`) and inline budget editor.
- **Global Dashboard Parity**: Added collapsed-by-default **Turn Gantt Waterfall** inside single-session Turns view and a slimmed **`⚙` Preferences Popover** (Theme / Language / Currency) matching the Sidecar Workbench.
- **Repository & CI Polish**: Added `CHANGELOG.md`, refreshed showcase screenshots with the `v1.6.0` slimmed header & cache savings, and upgraded GitHub Actions to native Node 24 (`actions/checkout@v7`, `actions/setup-node@v7`) with zero deprecation warnings.

## [1.5.1] - 2026-12-10
### Changed
- **Slimmed Sidecar Header**: Consolidated low-frequency preferences (Theme, Language, Currency, Keyboard Shortcuts) into a compact **`⚙` Preferences Popover** while keeping shortcuts (`t / l / e / ?`) instant.
- **Calmer Information Density**: Turn Gantt Waterfall and File Activity Unified Diff hunks now default to collapsed (expand on demand without scroll jump); Cache Drop Attribution collapses beyond top 2 entries.
- **Zero False-Alarm Alert Baseline**: Initial session load establishes baseline watermarks so pre-existing historical drops or retries never flash a red bell badge on open.
- **Clickable Diagnostic Banners**: Top warning banners jump directly to Cache Drop Attribution, Context, or Error steps.
- **100% English i18n Coverage**: Finished remaining labels across Live Tail badges, Turn metrics, Fleet cards, and Global Dashboard detail headers.

## [1.5.0] - 2026-12-10
### Added
- **Modular Global Insights Dashboard (`insights/`)**: Split `mcp/insights_app.html` into maintainable source modules + zero-dependency assembler `scripts/build-insights.mjs`.
- **Period-over-Period Trends & Reports**: Added delta badges (`Δ% / ±pp`) vs previous equivalent period, Model & Project Cache Efficiency/Cost leaderboards, and one-click redacted Period Review Markdown reports.
- **Cross-Session A/B Comparison**: Side-by-side scorecard (`compareSessions` / `GET /api/compare` / `compare_sessions` MCP tool) with winner badges and Markdown export.
- **Turn Gantt Waterfall & File Unified Diffs**: 4-phase horizontal timing waterfall (`TTFT / Gen / Tools / Retry`) and color-coded unified diff previews in File Activity.
- **Proactive Anomaly Alert Engine**: Configurable thresholds for stall silence, compaction ceiling, cache drop, and retry storms with 3-minute cooldown, optional Web Audio chime, and optional desktop notifications.
- **Bilingual UI (`中文 / English`)**: Zero-dependency instant language toggle in both Sidecar and Global Dashboard (shortcut `l`).

## [1.4.0] - 2026-12-09
### Added
- **Cache Drop Root-Cause Attribution**: Classifies drops into `model_switch`, `compaction`, `ttl_expired`, `large_injection`, and `prefix_shift` with invalidated token estimates and actionable tips.
- **File Activity Dual-Pane Inspector**: Smooth sliding inspector with per-file chronological timelines and step jumps.
- **Cross-Session Full-Text Search**: 64-session LRU search index (`GET /api/search` & `search_sessions` MCP tool) across commands, errors, files, and prompts.
- **Session Review Export (Markdown / JSON)** with default-on privacy redaction.
- **Power-User Keyboard Shortcuts** (`1–5`, `/`, `j/k`, `↑/↓`, `t`, `e`, `r`, `?`, `Esc`) and manual Theme Override (`Auto / Dark / Light`).
- **Modular Sidecar UI (`ui/` + `scripts/build-ui.mjs`)**, zero-dependency `node:test` suite, 3-OS GitHub Actions CI, and bilingual READMEs.

## [1.3.0 – 1.3.4] - 2026-12-06
### Added & Fixed
- Full Light & Dark theme adaptation with host CSS variable isolation (`--surface / --fg / --line`) and calm Linear-grade light palette.
- Windows cross-platform hardening (`install.ps1`, NTFS case-insensitive paths, PowerShell/CMD command parsing).
- Dynamic `> 50%` workspace-width ratio wide-mode switching with zero-flash GPU FLIP transitions and scroll anchoring.

## [1.0.0 – 1.2.1] - 2026-12-05
### Added
- Initial pure Node.js (`node:sqlite` read-only) Antigravity Aux Pane Sidecar & Global Insights MCP App, 5-tab workbench, 3-level Turn breakdown, Multi-Agent Fleet view, and SHA-256 verified zero-dependency online self-updater.
