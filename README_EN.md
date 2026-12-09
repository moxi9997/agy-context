<div align="center">

# AGY Context

**100% Local Read-Only, Zero-Dependency, Cross-Platform Context Insights & Real-Time Activity Workbench for Antigravity**

[![Release](https://img.shields.io/github/v/release/moxi9997/agy-context?style=flat-square&color=38bdf8)](https://github.com/moxi9997/agy-context/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/moxi9997/agy-context/ci.yml?style=flat-square&label=CI%20%28macOS%20%7C%20Linux%20%7C%20Windows%29)](https://github.com/moxi9997/agy-context/actions/workflows/ci.yml)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0%20runtime%20deps-22c55e?style=flat-square)](#architecture--development)
[![Read-Only](https://img.shields.io/badge/SQLite-100%25%20read--only-a78bfa?style=flat-square)](#security--privacy)
[![Platforms](https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-64748b?style=flat-square)](#installation)

[简体中文](./README.md) · **English**

</div>

---

**AGY Context** is built with **100% pure Node.js built-in `node:sqlite` (`DatabaseSync` strict read-only mode)** — no Python, no `node_modules`, zero external runtime dependencies, and zero writes to any Antigravity database or account configuration. It pairs a 5-tab Auxiliary Sidecar Pane with a full-screen Global Insights MCP App for millisecond-fast context telemetry, cache-drop attribution, turn timing, multi-agent fleet visibility, and cross-session search.

## Screenshots

### Dark Cockpit: Context Timeline + Cache Drop Root-Cause Attribution + Context Browser
![AGY Context Dark Mode Cockpit](./docs/images/context-dark.png)

### Light Theme (Calm Linear-Grade Palette): Auto-Follows Host or Manual Override
![AGY Context Light Theme](./docs/images/workbench-light.png)

### File Activity Dual-Pane Inspector: Per-File Chronological Timeline & Diff Tracking
![AGY Context File Activity Inspector](./docs/images/files-inspector-dark.png)

---

## Key Features

### 1. Real-Time Sidecar Workbench (5 Tabs)
- **Live Tail**: Powered by mtime/WAL snapshot caching (0ms cache hit when unchanged, automatic 12s idle backoff for finished sessions), reverse-chronological step feed, and **smart stall/retry diagnostics** (detects proxy EOF disconnects, 503/429 overload, long-running command stalls, and 80% compaction threshold warnings).
- **Context & Cache Drop Root-Cause Attribution**:
  - Switch between `200K / 512K / 1M` context ceilings, view tiered per-model cost estimates (`$ / ¥`), dual Token & Timing donut rings, 6-category stacked context timeline, and a linked Context Browser (`vs prev step / vs prev turn`, `Full / Delta`, search, sort, and `Raw / Markdown` viewer).
  - **Cache Drop Root-Cause Attribution (New in v1.4)**: Automatically classifies every steep cache-hit drop into `Model Switch`, `Context Compaction`, `Cache TTL Expired`, `Large Tool Injection`, or `Prefix Shift`, reporting estimated invalidated tokens, actionable tips, and one-click timeline focus or step jump.
  - **Heaviest Context Steps (Top 8)**: Click any heavy step to jump directly to its Live Tail inspector.
- **Turns (3-Level Timing Breakdown)**: Turn summary → millisecond-grade model/tool substeps with real TTFT → full response, reasoning, and command details in a smooth dual-pane sliding inspector.
- **Fleet**: 4-section multi-agent collaboration view (fleet KPIs, agent topology graph, cross-agent lanes & tasks, and event inspector).
- **Commands & Files**:
  - **Command Inspector**: Filter by executable (`bash`, `node`, `git`, `pwsh`, `cmd`, including quoted Windows paths with spaces), exit codes, durations, and one-click copy.
  - **File Activity Dual-Pane Inspector (New in v1.4)**: Wide sliding inspector & narrow inline expand showing each file's full chronological read/edit/write/search timeline, line-change stats, and one-click jump to Live Tail steps.

### 2. Global Insights Dashboard (Sidebar MCP App)
- **Cross-Session Analytics**: 6 core KPIs, 7-day token & cost dual bar charts, 8-week activity heatmap, dual donut rings, and Project / Skill / Tool / Command leaderboards.
- **Cross-Session Full-Text Search (New in v1.4)**: Search across historical sessions by `All / Commands / Errors / Files / Prompts` (backed by a 64-session LRU index cache) and click any hit to drill directly into that session.
- **Zero-Jump Re-Renders**: Visual anchor and scroll position preservation across clicks and auto-refresh ticks, plus Markdown export and manual theme switching.

### 3. Power-User Productivity (New in v1.4)
- **One-Click Session Report Export (Markdown / JSON)**: Built-in **Privacy Redaction** (enabled by default) automatically masks macOS/Linux/Windows usernames in paths, emails, Bearer tokens, API keys, and env secrets, with live preview, copy Markdown, or download `.md` / `.json`.
- **Responsive Dual-Mode & Dual-Theme**: Smoothly adapts between narrow sidebar and wide split-pane cockpit at `> 50%` workspace width ratio; follows host light/dark theme automatically or locks `Auto / Dark / Light` via `◐ / ☾ / ☀` (or shortcut `t`).
- **Keyboard Shortcuts**:

| Shortcut | Action |
| --- | --- |
| `1` – `5` | Switch between the 5 main tabs |
| `/` | Focus the active tab's search input |
| `j` / `k` or `↓` / `↑` | Select next / previous item in the inspector |
| `t` | Cycle theme preference (Auto / Dark / Light) |
| `e` | Open Session Review Report export modal |
| `r` | Force refresh current session telemetry |
| `?` | Toggle keyboard shortcuts cheat-sheet |
| `Esc` | Close active modal or clear & blur search |

### 4. Built-In Zero-Dependency Online Self-Updater
- Click the version pill (`v1.4.0`) in the header to check GitHub Releases and **update in one click**.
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
├── plugin.json                # Plugin manifest
├── reader.mjs                 # Pure read-only SQLite & Protobuf engine (cache attribution + cross-session search)
├── updater.mjs                # Zero-dependency SHA-256 verified atomic updater
├── ui.html                    # Compiled single-file sidecar UI (runtime & self-updater artifact)
├── ui/                        # Modular frontend sources (styles.css / theme-boot.js / body.html / js/*.js)
├── sidecars/panel/main.mjs    # Sidecar HTTP API server
├── mcp/
│   ├── server.mjs             # Global Insights MCP stdio server
│   └── insights_app.html      # Global Insights MCP App UI
├── scripts/
│   ├── build-ui.mjs           # Zero-dependency UI assembler & syntax validator
│   ├── build-release.mjs      # Release packager (zip + bundle.json.gz + manifest.json)
│   ├── install.sh             # macOS / Linux installer
│   └── install.ps1            # Windows PowerShell installer
└── tests/                     # Zero-dependency node:test suite (20 tests)
```

### Development Commands

```bash
# Reassemble single-file ui.html from modular ui/ sources and validate JS syntax
node scripts/build-ui.mjs

# Verify ui.html is in sync with ui/ sources (enforced in CI)
node scripts/build-ui.mjs --check

# Run full zero-dependency test suite (macOS / Linux / Windows)
node --test tests/*.test.mjs

# Build release artifacts into dist/
node scripts/build-release.mjs --tag v1.4.0
```

---

## Security & Privacy

- **100% Local Read-Only**: Every SQLite connection enforces `{ readOnly: true }` and `PRAGMA query_only = ON`. Never modifies any Antigravity DB or config file.
- **No Credential Access**: Never reads OAuth tokens or calls external quota APIs.
- **Redacted Exports**: Session report exports redact local usernames, emails, and potential secrets by default.
- **Opt-In Network**: Only contacts GitHub Releases when you explicitly check for updates; never uploads session data.
