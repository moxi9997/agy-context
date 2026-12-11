# AGY Context — Development Guide & Engineering Standards (开发指南与工程规范)

> This document defines the mandatory engineering standards, code auditability policies, UX craft rules, and release gates for **AGY Context**.

---

## 1. Non-Negotiable Engineering Red Lines

1. **Zero External Runtime Dependencies**:
   - `package.json` MUST keep `"dependencies": {}`.
   - Runtime files (`RUNTIME_FILES` in `scripts/build-release.mjs`) may ONLY import Node.js built-in modules (`node:*`) and relative local `.mjs` modules.
   - Never introduce Python, native C++ addons, or third-party runtime packages.
2. **Strict Read-Only Telemetry**:
   - Every SQLite connection MUST go through `openRo()` (`{ readOnly: true }` + `PRAGMA query_only = ON`).
   - Never modify Antigravity conversation DBs, WAL files, or `~/.gemini/config/config.json`.
   - Never read OAuth credentials or invoke undocumented host quota APIs.
3. **Cross-Platform Parity (macOS / Linux / Windows)**:
   - Always use `fileURLToPath(import.meta.url)` (never `new URL(...).pathname`) for CLI entry checks and filesystem resolution.
   - Normalize paths with forward-slash / NTFS case-insensitive helpers (`core/` / `reader.mjs`).
   - Support quoted Windows paths (`"C:\Program Files\..."`), `pwsh`, and `cmd /c` in command parsers.

---

## 2. Code Auditability, Modularity & Anti-Bloat Policy (工程可审计性与模块化治理规范)

Because AGY Context reads local developer session databases, **every line of first-party source code in this repository must be cleanly readable and auditable by external security reviewers and contributors**:

1. **Zero Minified First-Party Source Code**:
   - All first-party JavaScript under `core/`, `ui/js/`, `insights/js/`, `mcp/`, `sidecars/`, and `scripts/` MUST be human-readable, cleanly formatted, and multi-line.
   - Third-party vendor runtimes (such as the MIT-licensed MCP App postMessage SDK in `insights/vendor/`) MUST be strictly isolated under `vendor/` with explicit license headers and never mixed with first-party business logic.
2. **Module Cohesion & File Size Guidelines**:
   - Keep focused domain modules cleanly separated under `core/` (`config.mjs`, `protobuf.mjs`, `pricing.mjs`, `health.mjs`, `burn-rate.mjs`, `adapters/*.mjs`).
   - New capabilities should be added as dedicated cohesive modules rather than appended to monolithic files. Target `< 500` lines per new module whenever practical; keep `reader.mjs` as a clean facade & orchestration layer.
3. **Single Source of Truth for Compiled Artifacts**:
   - Never hand-edit `ui.html`, `mcp/insights_app.html`, or `docs/demo/index.html`.
   - Always edit modular sources under `ui/` or `insights/`, then run `npm run build` and verify parity with `npm run check`.
4. **Runtime Allowlist Discipline**:
   - Whenever a new runtime module (e.g. under `core/`) is added, you MUST register it in `RUNTIME_FILES` inside `scripts/build-release.mjs` AND add syntax check coverage in `.github/workflows/ci.yml`.
   - Never ship `tests/`, `docs/`, `scripts/`, `ui/`, `insights/`, or `.git/` inside user release archives.

---

## 3. UI & Interaction Craft Standards

1. **Host CSS Variable Isolation**:
   - Never reference `var(--bg)`, `var(--text)`, or `var(--border)` anywhere inside `ui/` (including embedded HTML templates in `export.js`!). Use `--surface`, `--fg`, `--line`, `--bg-card`, `--bg-modal`, etc. Enforced automatically by `tests/ui-and-package.test.mjs`.
2. **Namespace Safety in `insights/js/`**:
   - Never name a global helper `T()` in `insights/js/` (use descriptive prefixed names such as `trApp()`, `fmtCostApp()`, `renderAppPaletteModal()`).
3. **Calm, Zero-Noise Visual Density**:
   - Secondary heavy panels (Turn Gantt Waterfall, File Unified Diff hunks, Session Health Doctor Playbook, Cache Drop overflow) default to **collapsed** and expand on demand without scroll jump.
   - Avoid native HTML `title="..."` attributes on high-frequency chart/heatmap/bar cells that can freeze as OS tooltips across Electron panes.
   - All animations and transitions MUST honor `@media (prefers-reduced-motion: reduce)`.
4. **Dual-Theme & Bilingual Parity**:
   - Every new UI element must be checked in both **Dark** and **Light** themes (`[data-agy-theme="light"]` / `[data-theme="light"]`).
   - Every user-facing string must use `tr(zh, en)` (Sidecar) or `trApp(zh, en)` (Global Dashboard).

---

## 4. Testing, Benchmarking & CI Quality Gates

Every PR and release MUST pass all 4 local & CI gates across **Ubuntu, macOS, and Windows (Node.js 24)**:

```bash
# 1. Rebuild compiled single-file HTML artifacts & static demo
npm run build

# 2. Verify compiled artifacts match sources + syntax check all .mjs modules
npm run check

# 3. Run full zero-dependency unit test suite (node:test)
npm test

# 4. Run 5,000-step large-session performance benchmark (< 500ms budget)
npm run bench
```

### Benchmark Targets (`scripts/bench.mjs`)
- Synthetic **5,000-step** transcript parsing + cache-drop attribution + 5-dimension Health Doctor scoring must complete in **< 500 ms** on standard developer hardware.
- Cross-session search LRU cache hit latency must stay **< 5 ms**.

---

## 5. Release Process

1. Update version in `plugin.json`, `package.json`, `ui/body.html`, and `insights/js/dashboard.js`.
2. Update `CHANGELOG.md`, `README.md`, and `README_EN.md`.
3. Run `npm run build && npm run check && npm test && npm run bench`.
4. Sync strictly runtime files to `~/.gemini/config/plugins/agy-context/` and verify locally.
5. Commit cleanly on `main`, create an annotated tag `git tag -a vX.Y.Z -m "..."`, and push `main` + `vX.Y.Z`.
6. `.github/workflows/release.yml` automatically builds SHA-256 verified artifacts (`agy-context.zip`, `agy-context-bundle.json.gz`, `manifest.json`) and publishes the GitHub Release while `.github/workflows/ci.yml` verifies all 3 OSes.
