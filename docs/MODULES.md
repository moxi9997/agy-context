# AGY Context — Module Design Specification (模块设计文档)

> **Scope**: Detailed responsibilities, public interfaces, data contracts, and ownership boundaries for every module in `agy-context`.

---

## 1. Core Domain Layer (`core/` & `reader.mjs`)

### 1.1 `core/config.mjs` — Local User Configuration Loader
- **Responsibility**: Loads optional user preferences from `~/.agy-context.json` (or `AGY_CONTEXT_CONFIG` env override) with strict schema validation and safe defaults. Never creates or mutates host Antigravity configs.
- **Supported Settings**:
  - `pricing`: Map of custom model pricing overrides `{ "<model-pattern>": { input, output, cacheRead, cacheWrite } }` (USD per 1M tokens).
  - `currency`: `'USD' | 'CNY'` and optional `cnyRate` (default `7.2`).
  - `budgets`: `{ today, d7, d30 }` reference spend caps (USD).
  - `burnWindowHours`: Rolling burn-rate window in hours (default `5`).
  - `ignoreWorkspaces`: Array of workspace substrings excluded from analytics.
- **Public API**:
  - `getConfigPath(): string`
  - `loadUserConfig(opts?): NormalizedConfig`
  - `buildDefaultConfigTemplate(): string`
  - `initUserConfigFile(opts?): { path, created }`

### 1.2 `core/protobuf.mjs` — Zero-Dependency Wire Decoder
- **Responsibility**: Decodes Antigravity binary protobuf step payloads without external protobuf libraries or `.proto` compilers.
- **Public API**:
  - `decodeVarint(buf, offset)`
  - `decodeFields(buf)`
  - `extractStrings(buf)`
  - `decodeNestedStrings(buf, maxDepth?)`

### 1.3 `core/pricing.mjs` — Tiered Model Pricing & Cache Savings
- **Responsibility**: Matches model names to tiered USD/1M-token rates (merging built-in Gemini/Claude/GPT/DeepSeek tiers with `core/config.mjs` user overrides), computes tiered session spend, and quantifies exact dollar/percentage savings from prompt caching.
- **Public API**:
  - `getModelPricing(model, customPricing?)`
  - `estimateCostUsd(inputTokens, outputTokens, cacheReadTokens, model, customPricing?)`
  - `estimateCacheSavingsUsd(cacheReadTokens, model, customPricing?)`

### 1.4 `core/health.mjs` — 5-Dimension Session Health Doctor
- **Responsibility**: Evaluates a parsed session snapshot across 5 weighted dimensions (`cache: 30`, `window: 25`, `stability: 20`, `efficiency: 15`, `speed: 10`, total `0–100`, grade `A/B/C/D`), identifies prioritized actionable findings (`repeated_reads`, `cache_drops`, `retries_and_errors`, `window_pressure`, `heavy_steps`) with direct `#step_idx` references, and synthesizes a context-aware `/compact ...` command citing actively edited files and the user's current goal.
- **Public API**:
  - `computeSessionHealth(data): HealthReport`

### 1.5 `core/burn-rate.mjs` — Rolling Window Burn-Rate & Projection Engine
- **Responsibility**: Computes rolling window (default **5 hours**) token consumption, reference spend, cache savings, burn velocity (`tokens_per_min`, `usd_per_hour`), active session count, and projected daily/budget exhaustion warnings across sessions.
- **Public API**:
  - `computeBurnRate(sessions, opts?): BurnRateSummary`

### 1.6 `core/sqlite.mjs`, `core/diff.mjs`, `core/cache-attribution.mjs`, `core/compare.mjs`, `core/notes.mjs`
- **`core/sqlite.mjs`**: Strict read-only SQLite connection (`openRo`, `withRoDb`), Windows/POSIX transient lock retry (`sleepSync`, `readTextRetry`), and mtime/WAL snapshot cache helpers (`lruSet`, `getDbStatSig`).
- **`core/diff.mjs`**: Cross-platform path/command extractors (`shortPath`, `baseNameCross`, `extractProgramName`, `extractSkillName`, `extractWorkspaceLabel`) and compact Unified Diff hunk builder (`buildCompactDiffHunks`).
- **`core/cache-attribution.mjs`**: 5-cause prompt-cache drop classifier (`classifyCacheDrop`).
- **`core/compare.mjs`**: Cross-session A/B scorecard builder (`buildComparisonMetrics`).
- **`core/notes.mjs`**: Independent atomic local store (`~/.agy-context-notes.json`) for session stars, `#tags`, and post-mortem notes (`getSessionNote`, `saveSessionNote`, `listNotedSessions`) — zero writes to Antigravity DBs.

### 1.7 `core/adapters/` — Multi-Agent Data Source Adapter Registry
- **`core/adapters/index.mjs`**: Central registry (`registerAdapter`, `listAdapters`, `detectAllAdapters`, `listExternalSessions`, `readExternalSessionDetail`, `searchExternalSessions`).
- **`core/adapters/antigravity.mjs`**: Primary production read-only SQLite adapter for `~/.gemini/antigravity/conversations/`.
- **`core/adapters/jsonl-agent.mjs`**: Full mtime-cached read-only transcript parser & detail builder (`parseJsonlSessionFile`, `readJsonlSessionDetail`) for **OpenAI Codex CLI** (`~/.codex/sessions`), **Claude Code** (`~/.claude/projects`), and **Gemini CLI** (`~/.gemini/tmp`, `.json` & `.jsonl`), enabling full 5-tab drill-down, cross-agent search, and cross-agent A/B compare.

### 1.7 `reader.mjs` — Read-Only Telemetry Facade
- **Responsibility**: Strict read-only SQLite access (`openRo`), mtime/WAL snapshot caching, transcript step parsing, 3-level turn & TTFT timing breakdown, cache-drop 5-cause attribution, compact unified diff hunks, cross-session 64-entry LRU full-text search, A/B session comparison, and re-exports of core domain utilities for full backward compatibility.
- **Public API**:
  - `readActivity(opts)`
  - `readAnalytics(range, opts)`
  - `searchCrossSessions(query, opts)`
  - `compareSessions(idA, idB)`
  - `readBurnRate(opts)`
  - `__testables` (unit-test hook exports)

---

## 2. Delivery & Transport Layer

| Module | Transport | Responsibilities |
| --- | --- | --- |
| `sidecars/panel/main.mjs` | Local HTTP (`127.0.0.1`) | Serves compiled `ui.html` and read-only JSON endpoints (`/api/activity`, `/api/analytics`, `/api/search`, `/api/compare`, `/api/burn`, `/api/version`, `/api/update/*`). |
| `mcp/server.mjs` | MCP Stdio JSON-RPC | Exposes `open_agy_context`, `get_session_activity`, `get_analytics`, `search_sessions`, `compare_sessions`, `get_burn_rate`, and the `ui://agy-context/insights` MCP App resource. |
| `cli.mjs` | Terminal CLI (`npx agy-context`) | Zero-dep CLI supporting `status`, `doctor`, `analytics`, `burn`, `watch`, `statusline`, `search`, `compare`, `export`, `config`, and `adapters` with `--json` output. |
| `updater.mjs` | HTTPS (Opt-in) | Checks GitHub Releases `manifest.json`, validates HTTPS allowlist + bundle/per-file SHA-256 + `sanitizeRelPath`, performs atomic backup/apply/rollback. |

---

## 3. Sidecar Workbench UI (`ui/` -> `ui.html`)

Built via `scripts/build-ui.mjs`:

| Source Module | Responsibility |
| --- | --- |
| `ui/theme-boot.js` | Pre-paint light/dark detection & host theme observer + dynamic `> 50%` workspace wide-mode resolver. |
| `ui/styles.css` | Isolated design tokens (`--surface / --fg / --line`), Dark & calm Linear-grade Light themes, GPU sliding tab bar, spring animations, draggable split handles, `prefers-reduced-motion`. |
| `ui/body.html` | Semantic shell for 5-tab workbench, header metrics, `⌘K` trigger, toast, and jump-back pill. |
| `ui/js/i18n.js` | Zero-dependency `中文 / English` switcher (`tr`, `applyStaticI18n`, `toggleUiLang`). |
| `ui/js/core.js` | Shared reactive state, formatting helpers, scroll anchor preservation, `hlEsc`, `copyWithFeedback`, sliding `syncTabInk`, spotlight & jump-back history. |
| `ui/js/live.js` | Tab 1 Live Tail feed, step inspector, search highlighting & actionable empty state. |
| `ui/js/context-charts.js` | Pure SVG stacked context timeline with zero-rerender hover crosshair & HUD + dual donut rings. |
| `ui/js/context.js` | Tab 2 Context cockpit, collapsible 5-dim Health Doctor card, Cache Drop Attribution, linked Context Browser, Top 8 heaviest steps. |
| `ui/js/turns.js` | Tab 3 3-level Turn breakdown & collapsed-by-default 4-phase Gantt Waterfall. |
| `ui/js/fleet.js` | Tab 4 Multi-Agent Fleet topology, cross-agent lanes, tasks, and event inspector. |
| `ui/js/activity.js` | Tab 5 Commands & Files dual-pane inspector with compact color-coded Unified Diff hunks. |
| `ui/js/export.js` | Default-on privacy redactor + Markdown / JSON / standalone interactive single-file HTML report generator. |
| `ui/js/alerts.js` | Proactive anomaly alert engine (4 configurable thresholds, 3m cooldown, Web Audio chime, zero-false-alarm baseline). |
| `ui/js/palette.js` | `⌘K / Ctrl+K` Command Palette (`<mark>` fuzzy highlight, recent-3 memory, `Tab` group jump, `#N` direct step jump). |
| `ui/js/shortcuts.js` | Compact `⚙` preferences popover, keyboard shortcut registry (`1–5`, `/`, `j/k`, `t`, `l`, `e`, `r`, `Alt+[`, `?`, `Esc`). |
| `ui/js/runtime.js` | Polling loop, layout transition controller, draggable split-pane resizers, and online updater modal. |

---

## 4. Global Insights MCP App (`insights/` -> `mcp/insights_app.html`)

Built via `scripts/build-insights.mjs`:

| Source Module | Responsibility |
| --- | --- |
| `insights/vendor/mcp-sdk.js` | Isolated third-party `@modelcontextprotocol/ext-apps` postMessage transport runtime (MIT). |
| `insights/js/i18n.js` | Global Dashboard bilingual helper (`trApp`, `toggleAppLang`, `getAppLang`). |
| `insights/js/diff-render.js` | Unified Diff hunk renderer for single-session File Activity drill-down. |
| `insights/js/gantt.js` | Collapsed-by-default 4-phase Turn Gantt Waterfall for single-session drill-down. |
| `insights/js/budget.js` | Cache Savings highlight card + configurable 24h/7d/30d Budget Guard progress strip + 5h Burn Rate badge. |
| `insights/js/compare.js` | Side-by-side Session A/B Compare scorecard & Markdown exporter. |
| `insights/js/report.js` | Redacted Period Review Markdown report generator (daily / weekly / monthly). |
| `insights/js/palette.js` | Global Dashboard `⌘K / Ctrl+K` Command Palette with in-place zero-rerender search & keyboard navigation. |
| `insights/js/helpers.js` | Semantic helper facade over dashboard state & rendering primitives. |
| `insights/js/notes-ui.js` | Multi-Agent Source Switcher (`All / Antigravity / Codex / Claude / Gemini CLI`), Starred/Tag filters, and Note Editor modal. |
| `insights/js/charts.js` | Formatting helpers, donut rings, mini rings, duration bars, and stacked context timeline SVG renderer. |
| `insights/js/overview.js` | Global Overview dashboard renderer (KPIs, 7-day bars, 8-week heatmap, dual donuts, 4 rank columns, efficiency tables, cross-agent search, session cards wall). |
| `insights/js/session-detail.js` | Single-session 5-tab drill-down renderer (supporting Antigravity, Codex, Claude Code & Gemini CLI), inline context view, Markdown exporter & online updater modal. |
| `insights/js/mcp-client.js` | Reactive `appState`, scroll-anchored `renderApp`, event delegation, MCP Apps JSON-RPC client bootstrap & active-session polling. |

---

## 5. Build, Verification & Distribution Scripts (`scripts/`, `Formula/` & `tests/`)

| File | Purpose |
| --- | --- |
| `scripts/build-ui.mjs` | Assembles & syntax-checks `ui.html` (`--check` enforced in CI). |
| `scripts/build-insights.mjs` | Assembles & syntax-checks `mcp/insights_app.html` (`--check` enforced in CI). |
| `scripts/build-demo.mjs` | Generates & verifies all 4 Dual-Surface GitHub Pages static demo files (`docs/index.html`, `docs/demo/{index,insights,insights-frame}.html`). |
| `Formula/agy-context.rb` | Official Homebrew Formula (`brew install` ready) pointing to GitHub Release tarballs. |
| `scripts/build-release.mjs` | Packages strict `RUNTIME_FILES` allowlist into `agy-context.zip`, `agy-context-bundle.json.gz`, and `manifest.json`. |
| `scripts/bench.mjs` | 5,000-step large-session synthetic benchmark verifying parse + attribution + health latency budgets. |
| `scripts/install.sh` / `install.ps1` | One-line SHA-256 verified installers for macOS/Linux and Windows PowerShell. |
| `tests/*.test.mjs` | Zero-dependency `node:test` suite executed on Ubuntu, macOS, and Windows in CI. |
