<div align="center">

![AGY Context Banner](./docs/images/social-banner.svg)

# AGY Context

**100% Local Read-Only, Zero-Dependency Context Observability & Real-Time Workbench for Antigravity**

[![Release](https://img.shields.io/github/v/release/moxi9997/agy-context?style=flat-square&color=38bdf8)](https://github.com/moxi9997/agy-context/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/moxi9997/agy-context/ci.yml?style=flat-square&label=CI%20%28macOS%20%7C%20Linux%20%7C%20Windows%29)](https://github.com/moxi9997/agy-context/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-38bdf8?style=flat-square)](https://moxi9997.github.io/agy-context/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0%20runtime%20deps-22c55e?style=flat-square)](#architecture--development)
[![Read-Only](https://img.shields.io/badge/SQLite-100%25%20read--only-a78bfa?style=flat-square)](#security--privacy)

[简体中文](./README.md) · **English** · [Live Demo](https://moxi9997.github.io/agy-context/) · [Architecture](./docs/ARCHITECTURE.md) · [Module Design](./docs/MODULES.md) · [Dev Standards](./docs/DEVELOPMENT.md) · [Changelog](./CHANGELOG.md)

</div>

---

**AGY Context** is built with **100% pure Node.js built-in `node:sqlite` (`DatabaseSync` strict read-only mode)** — no Python, no `node_modules`, zero external runtime dependencies, and zero writes to any Antigravity database or account configuration. It pairs a 5-tab Auxiliary Sidecar Pane with a full-screen Global Insights MCP App for millisecond-fast context telemetry, cache-drop attribution, turn timing, multi-agent fleet visibility, and cross-session search.

## Screenshots

### v2.0.0 Flagship: `⌘K` Command Palette + Session Health Doctor Prescription
![AGY Context v2.0.0 Command Palette & Session Health Doctor](./docs/images/v2-command-palette-health.png)

### Global Insights Dashboard: Period Trends + Cache Savings + Budget Guard
![AGY Context Global Insights Dashboard](./docs/images/insights-overview-dark.png)

### Dark Cockpit: Context Timeline + Cache Drop Root-Cause Attribution + Context Browser
![AGY Context Dark Mode Cockpit](./docs/images/context-dark.png)

### Light Theme (Calm Linear-Grade Palette): Slim `⚙` Header + Cache Savings Highlight
![AGY Context Light Theme](./docs/images/workbench-light.png)

### Turn Gantt Waterfall: 4-Phase Timing Breakdown (TTFT / Gen / Tools / Retries)
![AGY Context Turn Gantt Waterfall](./docs/images/turns-gantt-dark.png)

### File Activity Inspector + Real Unified Diff + Instant English UI (中文 / EN)
![AGY Context File Activity Unified Diff & English UI](./docs/images/files-diff-en-dark.png)

---

## Key Features

### 1. Real-Time Sidecar Workbench (5 Tabs)
- **Live Tail**: Powered by mtime/WAL snapshot caching (0ms cache hit when unchanged, automatic 12s idle backoff for finished sessions), reverse-chronological step feed, and **smart stall/retry diagnostics** (detects proxy EOF disconnects, 503/429 overload, long-running command stalls, and 80% compaction threshold warnings).
- **Context, Session Health Doctor & Cache Drop Attribution (Upgraded in v2.0)**:
  - **Session Health Doctor & Tailored `/compact` Prescription (New in v2.0)**: Local 5-dimension weighted score (0–100 · `A/B/C/D` across `Cache 30` / `Window 25` / `Stability 20` / `Efficiency 15` / `Speed 10`), surfacing repeated file reads, cache-drop storms, retry loops, and heavy steps with direct `#step` jumps — plus an automatically synthesized `/compact ...` command tailored to actively edited files and the current goal. Collapses by default to keep the cockpit calm.
  - Switch between `200K / 512K / 1M` context ceilings, view tiered per-model cost estimates (`$ / ¥`), dual Token & Timing donut rings, 6-category stacked context timeline, and a linked Context Browser (`vs prev step / vs prev turn`, `Full / Delta`, search, sort, and `Raw / Markdown` viewer).
  - **Cache Drop Root-Cause Attribution**: Automatically classifies every steep cache-hit drop into `Model Switch`, `Context Compaction`, `Cache TTL Expired`, `Large Tool Injection`, or `Prefix Shift`, reporting estimated invalidated tokens, actionable tips, and one-click timeline focus or step jump.
  - **Skill / Rule / MCP Context ROI Black-Hole Audit (New in v3.3)**: Strictly read-only audit comparing configured Antigravity MCP tool schemas, rules, and loaded `SKILL.md` token footprints against actual session calls — flagging idle MCP plugins consuming baseline context with 0 calls, heavy tool drains, and repeated file reads (collapsed by default).
  - **Heaviest Context Steps (Top 8)**: Click any heavy step to jump directly to its Live Tail inspector.
- **Turns & Gantt Waterfall (New in v1.5)**: 3-level timing anatomy (turn summary → millisecond-grade model/tool substeps with real TTFT → full response, reasoning, and command details) plus an interactive **Gantt Waterfall** visualizing `TTFT / Generation / Tools / Retry` phases per substep.
- **Fleet Total-Cost Ledger Tree & Critical Path (Upgraded in v3.3)**: Recursively rolls up Antigravity parent/child/nested subagent spend, cache savings, total tokens, **Parallel Speedup (`N×`)**, and **Critical Path** bottleneck chain.
- **Commands & Files**:
  - **Command Inspector**: Filter by executable (`bash`, `node`, `git`, `pwsh`, `cmd`, including quoted Windows paths with spaces), exit codes, durations, and one-click copy.
  - **File Activity Dual-Pane Inspector + Real Unified Diff (Enhanced in v1.5)**: Wide sliding inspector & narrow inline expand showing each file's full chronological timeline, line-change stats, **color-coded Unified Diff hunks**, and one-click jump to Live Tail steps.

### 2. Global Insights Dashboard (Sidebar MCP App)
- **Dedicated Antigravity Cross-Session Analytics & 5h Rolling Burn Rate (`$/h`)**: Focused strictly on local Antigravity SQLite WAL telemetry — never scans external tools' folders.
- **Antigravity Savings & Workflow Advisor (New in v3.3)**: Period-wide deterministic analyzer quantifying avoidable spend (`$` / `¥`) across cache-drop causes, repeatedly-read hotspot files, bloated sessions, and retry storms — with one-click copy of tailored `AGENTS.md` efficiency rules.
- **Dual-Surface Live Interactive Demo**: Visit [moxi9997.github.io/agy-context](https://moxi9997.github.io/agy-context/) to toggle live between the **Global Insights Dashboard** and **Sidecar Real-Time Workbench** with zero installation.
- **Pure Local Stars, Tags & Notes (New in v3.0)**: Stored cleanly in `~/.agy-context-notes.json` (zero writes to host DBs) — star key sessions, attach `#tags`, record post-mortem notes, filter by `★ Starred` or `#tag`, and star active sessions from Sidecar `⌘K` or `npx agy-context note`.
- **Cross-Session Analytics + Cache Savings & Budget Guard**: 6 core KPIs with **period-over-period delta badges (`Δ% / ±pp`)**, **Estimated Cache Savings** quantifying dollars & percentage saved vs uncached pricing, configurable **24h / 7d / 30d Budget Guard progress bar**, 7-day dual bar charts, 8-week heatmap, dual donuts, and **Model / Project Cache Efficiency & Cost Leaderboards**.
- **Sidecar Parity**: Features the same slim `⚙` Preferences Popover, collapsed-by-default **Turn Gantt Waterfall**, and File Activity Unified Diff previews inside single-session drill-downs.
- **Session A/B Compare (New in v1.5)**: Pick any 2 sessions from the cards wall (or click `⇄ Compare`) for a quantified side-by-side scorecard comparing total duration, TTFT, TPS, cache hit rate, cache drops, tokens, cost, and retries with winner highlights & Markdown export.
- **One-Click Period Review Report (New in v1.5)**: Click `↓ Report` to generate a daily / weekly / monthly Markdown review report (with period deltas, model/project efficiency, Top 10 heaviest sessions, and default-on privacy redaction).
- **Cross-Session Full-Text Search**: Search across historical sessions by `All / Commands / Errors / Files / Prompts` (backed by a 64-session LRU index cache) and click any hit to drill directly into that session.
- **Zero-Jump Re-Renders**: Visual anchor and scroll position preservation across clicks and auto-refresh ticks.

### 3. Power-User Productivity (Ultra-Craft UX · `⌘K` Palette · CLI · Interactive HTML · Alerts)
- **Ultra-Craft Interaction Polish (New in v2.1)**:
  - **Wide-Mode Draggable Split Resizers**: Drag the subtle glowing divider across all 5 wide split-pane tabs to tune left/right proportions (saved per tab; double-click or run `⌘K` Reset Splits to restore golden defaults).
  - **Interactive Timeline Crosshair HUD**: Hovering over the Context Timeline moves a zero-rerender SVG crosshair & auto-flipping frosted HUD with live token, delta, cache hit, and TPS readouts.
  - **Step Spotlight Halo & Jump-Back Breadcrumb (`Alt+[`)**: Jumping to any `#step` from Health Doctor, Cache Drops, Heavy Steps, or File Activity triggers a breathing cyan spotlight pulse and shows a floating `← Back` pill restoring your exact previous tab & scroll position.
  - **Sliding GPU Tab Ink Bar, Spring Animations & Inline `✓ Copied` Confirmation**: Tactile button press states, keyboard-only `:focus-visible` rings, in-place green copy confirmation on every copy action, search match counts with `<mark>` highlights, and one-click empty-state filter resets.
- **Global `⌘K / Ctrl+K` Command Palette (v2.0 / Enhanced in v2.1)**: Built into both the Sidecar Workbench and Global Insights Dashboard (with a compact header `⌘K` pill) — featuring `<mark>` fuzzy highlights, recent-3 command memory, `Tab` group jumping, zero-rerender keyboard navigation, `#N` direct step jumps, and Smart Prescriptions.
- **Standalone Interactive HTML Session Report (New in v2.0)**: Export any session into a single self-contained `.html` file (`Download Interactive HTML` or `cli.mjs export --format html`) with zero external assets, built-in Dark/Light toggle, inline SVG context growth curve, 5-dimension Health Doctor scorecard, Cache Drop Attribution, and default-on privacy redaction.
- **Zero-Dependency Cross-Platform Terminal CLI (`cli.mjs` / `npx agy-context`, Upgraded in v2.2)**: Zero-dep `package.json` (`bin: agy-context`) supporting `macOS / Linux / Windows` and `--json` output across every subcommand:
  ```bash
  npx agy-context status                    # Live session snapshot, window & cost
  npx agy-context doctor                    # 5-dimension Health Doctor + /compact
  npx agy-context roi                       # Skill / Rule / MCP context black-hole ROI audit
  npx agy-context fleet                     # Subagent Fleet total-cost ledger & critical path
  npx agy-context advise 7d                 # Cross-session savings advisor + AGENTS.md rules
  npx agy-context watch                     # Live refreshing terminal monitor + 5h burn rate
  npx agy-context statusline --format tmux  # Compact 1-line status for tmux / Starship / zsh
  npx agy-context burn --hours 5            # Rolling 5h burn velocity & budget cap projection
  npx agy-context analytics 7d              # Cross-session trends & cache savings
  npx agy-context note <id> --star --tag perf --text "Root cause" # Save local star, tags & note
  npx agy-context notes --starred           # List starred / tagged sessions
  npx agy-context search "RESOURCE_EXHAUSTED" # Cross-session full-text search
  npx agy-context compare <idA> <idB>       # Side-by-side A/B scorecard
  npx agy-context export --format html --out report.html # Portable redacted HTML
  npx agy-context config init               # Scaffold ~/.agy-context.json (custom pricing/budgets)
  ```
- **Proactive Anomaly Alert Engine (New in v1.5)**: Click the header bell `🔔` to configure 4 thresholds (Stall Silence, Context Compaction Line, Cache Hit Drop, Retry Storm) with 3-minute cooldown deduplication, optional **Web Audio soft chime**, optional desktop notifications, and click-to-jump alert history.
- **Full Bilingual UI (`中文 / English`, New in v1.5)**: Instant zero-dependency Chinese ↔ English toggle in both Sidecar and Global Dashboard (or shortcut `l`), auto-detecting system language and persisting preference.
- **One-Click Session Report Export (Markdown / HTML / JSON)**: Built-in **Privacy Redaction** (enabled by default) automatically masks macOS/Linux/Windows usernames in paths, emails, Bearer tokens, API keys, and env secrets, with live preview, copy Markdown, or download `.md` / `.html` / `.json`.
- **Responsive Dual-Mode & Dual-Theme**: Smoothly adapts between narrow sidebar and wide split-pane cockpit at `> 50%` workspace width ratio; follows host light/dark theme automatically or locks `Auto / Dark / Light` via the `⚙` Preferences Popover (or shortcut `t`).
- **Keyboard Shortcuts**:

| Shortcut | Action |
| --- | --- |
| `⌘K` / `Ctrl+K` | Open global Command Palette (`<mark>` fuzzy search, `Tab` group jump & `#N` step jump) |
| `Alt` + `[` | Jump back to the previous tab & scroll position after inspecting a `#step` |
| `1` – `5` | Switch between the 5 main tabs |
| `/` | Focus the active tab's search input |
| `j` / `k` or `↓` / `↑` | Select next / previous item in the inspector |
| `t` | Cycle theme preference (Auto / Dark / Light) |
| `l` | Toggle UI language (中文 / English) |
| `e` | Open Session Review Report export modal (Markdown / HTML / JSON) |
| `r` | Force refresh current session telemetry |
| `?` | Toggle keyboard shortcuts cheat-sheet |
| `Esc` | Close active modal/palette or clear & blur search |

### 4. Built-In Zero-Dependency Online Self-Updater
- Click the version pill (`v3.0.0`) in the header to check GitHub Releases and **update in one click**.
- **Zero background network calls by default**: Only contacts GitHub Releases when manually triggered (optional 12h auto-check opt-in available in modal).
- **Verified & Atomic**: Locked to HTTPS + `moxi9997/agy-context` allowlist, validates bundle + per-file SHA-256 before writing, creates backups, and rolls back automatically on any error.

---

## Requirements

- **Zero npm dependencies**: No `node_modules`, no Python.
- **Sidecar Panel**: Uses Antigravity's built-in Electron Node (v24+) out of the box on Windows, macOS, and Linux.
- **Global Insights MCP App**: Runs via system `node` on `PATH` — requires **Node.js ≥ 22.5** (Node.js 24 LTS recommended for built-in `node:sqlite`).

## Installation

### Option A: One-Line Installer (Recommended, SHA-256 Verified)

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/moxi9997/agy-context/main/scripts/install.sh | bash
```

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/moxi9997/agy-context/main/scripts/install.ps1 | iex
```

### Option B: Manual Archive Install

Download `agy-context.zip` from [GitHub Releases](https://github.com/moxi9997/agy-context/releases/latest) and extract it into your Antigravity plugins directory so `agy-context/plugin.json` exists:

**macOS / Linux:**
```bash
mkdir -p ~/.gemini/config/plugins
unzip -o agy-context.zip -d ~/.gemini/config/plugins
```

**Windows (PowerShell):**
```powershell
New-Item -ItemType Directory -Force -Path "$env:USERPROFILE\.gemini\config\plugins" | Out-Null
Expand-Archive -Path .\agy-context.zip -DestinationPath "$env:USERPROFILE\.gemini\config\plugins" -Force
```

### Enable in Antigravity
1. Open Antigravity's **Customizations / Plugins** manager.
2. Enable **AGY Context**.
3. Click **AGY Context** in the left navigation bar for the Global Insights dashboard, or open **AGY Context** from the right-hand `+` sidecar menu for the 5-tab live monitor (0 messages, 0 tokens).

---

## Architecture & Development

```text
agy-context/
├── LICENSE                    # MIT License
├── SECURITY.md                # Security guarantees & vulnerability reporting
├── CONTRIBUTING.md            # Contribution guidelines
├── package.json               # Zero-dependency package manifest (npx agy-context + npm scripts)
├── plugin.json                # Antigravity plugin manifest
├── reader.mjs                 # Read-only SQLite facade (cache attribution, search, A/B compare)
├── cli.mjs                    # Zero-dependency CLI (status/doctor/roi/fleet/advise/watch/statusline/burn/note/config)
├── updater.mjs                # Zero-dependency SHA-256 verified atomic updater
├── core/                      # 13 modular domain files (config/sqlite/protobuf/pricing/diff/cache-attribution/health/burn-rate/compare/notes/context-roi/fleet-ledger/advisor)
├── ui.html                    # Compiled single-file sidecar UI
├── ui/                        # Readable modular sidecar sources (13 JS modules)
├── insights/                  # Readable modular global dashboard sources (14 modules + isolated vendor SDK)
├── sidecars/panel/main.mjs    # Sidecar HTTP API server
├── mcp/
│   ├── server.mjs             # Global Insights MCP stdio server
│   └── insights_app.html      # Compiled single-file Global Insights MCP App
├── docs/
│   ├── ARCHITECTURE.md        # Software Architecture Design Document
│   ├── MODULES.md             # Module Design Specification
│   ├── DEVELOPMENT.md         # Development Guide & Engineering Standards
│   └── demo/index.html        # GitHub Pages zero-install static interactive browser demo
├── scripts/                   # build-ui / build-insights / build-demo / build-release / bench / install
└── tests/                     # Zero-dependency node:test suite (35 tests + 5,000-step benchmark ~24ms)
```

### Development Commands

```bash
# Reassemble single-file ui.html, mcp/insights_app.html & static demo
npm run build

# Verify artifact parity & syntax across all .mjs modules (enforced in CI)
npm run check

# Run full zero-dependency test suite (macOS / Linux / Windows)
npm test

# Run 5,000-step large-session performance benchmark (~24ms)
npm run bench

# Build release artifacts into dist/
node scripts/build-release.mjs --tag v3.0.0
```

---

## Security & Privacy

- **100% Local Read-Only**: Every SQLite connection enforces `{ readOnly: true }` and `PRAGMA query_only = ON`. Never modifies any Antigravity DB or config file.
- **No Credential Access**: Never reads OAuth tokens or calls external quota APIs.
- **Redacted Exports**: Session report exports redact local usernames, emails, and potential secrets by default.
- **Opt-In Network**: Only contacts GitHub Releases when you explicitly check for updates; never uploads session data.
