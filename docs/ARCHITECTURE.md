# AGY Context — Software Architecture Design Document (软件架构设计书)

> **Version**: 2.2.0 · **Status**: Production Architecture · **Runtime**: Pure Node.js `>= 22.5` (Zero External Runtime Dependencies)

---

## 1. Architectural Vision & Core Invariants

**AGY Context** is a **100% local, strict read-only, zero-dependency** observability workbench for Antigravity (and extensible to other local AI coding agents via read-only adapters). Every architectural decision enforces five non-negotiable invariants:

| Invariant | Enforcement Mechanism |
| --- | --- |
| **Strict Read-Only Storage** | Every SQLite handle uses Node.js built-in `DatabaseSync(path, { readOnly: true })` + `PRAGMA query_only = ON` + `PRAGMA busy_timeout = 1200`. Zero writes to host DBs, WAL files, or `~/.gemini/config/config.json`. |
| **Zero External Runtime Dependencies** | Runtime bundle ships zero `node_modules` and zero Python scripts. Uses only Node.js built-ins (`node:sqlite`, `node:http`, `node:crypto`, `node:zlib`, `node:fs`, `node:path`). |
| **Zero Credential Exposure** | Never reads OAuth tokens, keychain entries, or external quota APIs. Exports redact OS usernames, emails, Bearer tokens, and API keys by default. |
| **Host CSS & Lifecycle Isolation** | Sidecar UI avoids colliding host CSS variables (`--bg`, `--text`, `--border`), using dedicated tokens (`--surface`, `--fg`, `--line`). Never mutates Antigravity host state. |
| **Cross-Platform Symmetry** | Identical behavior on macOS, Linux, and Windows (NTFS case-insensitive paths, `fileURLToPath`, PowerShell/CMD quote-aware command parsing, `Atomics.wait` Windows atomic file-replace fallback). |

---

## 2. System Context & Layer Architecture

```mermaid
flowchart TB
    subgraph LocalHost["Local Host Environment (Read-Only Data Sources)"]
        AGY_DB["Antigravity SQLite + WAL<br/>(~/.gemini/antigravity/conversations/*.db)"]
        USER_CFG["User Local Config<br/>(~/.agy-context.json, optional)"]
        OTHER_SRC["Pluggable Agent Logs<br/>(JSONL / Future Adapters)"]
    end

    subgraph CoreEngine["Core Domain Engine (Pure ESM, Zero Deps)"]
        CFG["core/config.mjs<br/>User Config Loader"]
        ADAPT["core/adapters/*<br/>Multi-Agent Adapter Registry"]
        PROTO["core/protobuf.mjs<br/>Wire Decoder & Extractors"]
        PRICE["core/pricing.mjs<br/>Tiered Pricing & Cache Savings"]
        HEALTH["core/health.mjs<br/>5-Dim Health Doctor & /compact"]
        BURN["core/burn-rate.mjs<br/>Rolling 5h Burn-Rate & Projection"]
        READER["reader.mjs<br/>Facade, Cache Attribution, LRU Search & A/B Compare"]
        UPDATER["updater.mjs<br/>HTTPS Allowlist + SHA-256 Atomic Self-Updater"]
    end

    subgraph Surfaces["Presentation & Delivery Surfaces"]
        SIDECAR["Sidecar HTTP Server<br/>sidecars/panel/main.mjs -> ui.html"]
        MCP["MCP Stdio Server<br/>mcp/server.mjs -> mcp/insights_app.html"]
        CLI["Terminal CLI<br/>cli.mjs (status/doctor/watch/statusline/burn/export)"]
        DEMO["Zero-Install Static Demo<br/>docs/demo/index.html"]
    end

    AGY_DB -- "mode=ro + query_only=ON" --> ADAPT
    OTHER_SRC -- "read-only scan" --> ADAPT
    USER_CFG -- "optional read" --> CFG
    CFG --> PRICE
    CFG --> READER
    ADAPT --> READER
    PROTO --> READER
    PRICE --> READER
    HEALTH --> READER
    BURN --> READER

    READER --> SIDECAR
    READER --> MCP
    READER --> CLI
    UPDATER --> SIDECAR
    UPDATER --> MCP
```

---

## 3. Data Flow & Performance Architecture

### 3.1 Snapshot Caching & Adaptive Polling
To guarantee millisecond-grade responsiveness without competing with Antigravity's active SQLite writer:
1. **Two-tier mtime + WAL-size cache**: Before reading a conversation SQLite DB, `reader.mjs` checks `stat(db)` + `stat(db-wal)` + `stat(db-shm)`. Unchanged sessions hit an in-memory snapshot in **0 ms** (`cache_hit: true`).
2. **Adaptive Sidecar polling**: Active sessions poll every `2s`; finished/idle sessions automatically back off to `12s` to minimize CPU and battery usage.
3. **Cross-session LRU Search Index**: Full-text search maintains a bounded 64-session LRU cache keyed by `(conversation_id, mtime, wal_size)` so repeated searches scan in memory without re-reading disk.
4. **Large-Session Performance Budget**: Parsing, cache-drop attribution, and health scoring for a **5,000-step session** must stay well within **< 500 ms** on standard developer hardware (enforced via `scripts/bench.mjs`).

### 3.2 Dual-UI Modular Build Pipeline
Both web UIs are authored as **clean, readable, non-minified modular source trees** and assembled by zero-dependency Node.js scripts into single-file runtime artifacts:

```mermaid
flowchart LR
    UI_SRC["ui/{styles.css, theme-boot.js, body.html, js/*.js}"] --> BUILD_UI["scripts/build-ui.mjs"]
    BUILD_UI --> UI_OUT["ui.html (Runtime Artifact)"]
    BUILD_UI --> DEMO_OUT["docs/demo/index.html (Static Demo)"]

    INS_SRC["insights/{styles.css, theme-boot.js, vendor/*, js/*.js}"] --> BUILD_INS["scripts/build-insights.mjs"]
    BUILD_INS --> INS_OUT["mcp/insights_app.html (MCP App Artifact)"]
```

- **Why single-file compiled outputs?** Antigravity Sidecar and MCP App iframes load a single HTML resource with zero external CDN requests, zero CORS hazards, and atomic single-file SHA-256 verification during self-updates.
- **Why modular readable sources?** Every line of first-party UI logic is auditable, diff-friendly, and PR-ready. CI enforces `--check` so compiled outputs can never drift from modular sources.

---

## 4. Responsive Layout & Theme Architecture

1. **Dynamic Workspace-Ratio Dual Mode**: Instead of a brittle hardcoded pixel breakpoint, `ui/theme-boot.js` + `ui/js/runtime.js` measure the sidecar panel relative to the Antigravity host workspace width (`> 50%` ratio enters `html.layout-wide` split-pane cockpit; narrow sidebar stays single-column). Wide split-pane ratios are user-resizable via draggable `.split-resizer` handles persisted per tab.
2. **Host CSS Variable Isolation**: Antigravity injects `--bg`, `--text`, `--border` onto `:root`. AGY Context strictly isolates its own tokens (`--surface`, `--fg`, `--line`, `--bg-card`, `--bg-modal`) so dark/light host changes never create unreadable white-on-white or dark-on-dark overlays.
3. **Scroll Anchor Preservation**: Every interactive re-render captures visible anchor offsets (`capturePaneScroll` / `restorePaneScroll`) and defers polling renders during layout transitions (`layoutTransitionUntil`) to achieve zero visual jump.

---

## 5. Multi-Agent Extensibility Architecture

To evolve cleanly beyond a single host while keeping Antigravity telemetry first-class, `core/adapters/` defines a minimal read-only **Telemetry Source Adapter** contract:

```js
/**
 * TelemetryAdapter interface:
 * - id: string                 // e.g. 'antigravity', 'claude-code-jsonl'
 * - name: string               // Human-readable display name
 * - detect(): { available, rootPath, sessionCount, note }
 * - listSessions(opts): Array<SessionSummary>
 */
```

- `core/adapters/antigravity.mjs` provides the primary production SQLite adapter.
- `core/adapters/jsonl-agent.mjs` provides a read-only JSONL transcript scanner pattern (compatible with local Claude Code / Codex / Gemini CLI JSONL logs) registered alongside Antigravity for discovery and future unified analytics.

---

## 6. Security & Self-Update Trust Chain

```mermaid
sequenceDiagram
    participant User
    participant UI as Sidecar / MCP UI
    participant Upd as updater.mjs
    participant GH as GitHub Releases (HTTPS Allowlist)

    User->>UI: Click "Check Update" (Zero background calls by default)
    UI->>Upd: GET /api/update/check
    Upd->>GH: Fetch manifest.json (strict host allowlist)
    GH-->>Upd: manifest.json (version, bundle_sha256, notes)
    User->>UI: Click "One-Click Update"
    UI->>Upd: POST /api/update/apply
    Upd->>GH: Download agy-context-bundle.json.gz (<= 15 MiB cap)
    Upd->>Upd: Verify bundle SHA-256 + per-file SHA-256 + sanitizeRelPath()
    Upd->>Upd: Backup current runtime files -> Atomic write
    alt Any verification or write error
        Upd->>Upd: Automatic full rollback from backup
    end
    Upd-->>UI: Updated version + reload signal
```
