# Contributing to AGY Context

Thank you for your interest in contributing to **AGY Context**!

Before submitting a Pull Request, please read:
- [Software Architecture Design (`docs/ARCHITECTURE.md`)](./docs/ARCHITECTURE.md)
- [Module Design Specification (`docs/MODULES.md`)](./docs/MODULES.md)
- [Development Guide & Engineering Standards (`docs/DEVELOPMENT.md`)](./docs/DEVELOPMENT.md)

## Core Non-Negotiable Principles

1. **100% Pure Node.js, Zero Runtime Dependencies**: Do not add external `npm` runtime dependencies or Python scripts. Everything runs on Node.js built-ins (`node:sqlite`, `node:http`, `node:crypto`, `node:zlib`, `node:test`).
2. **Strict Local Read-Only**: Never write to Antigravity databases, WAL files, or `~/.gemini/config/config.json`. Never read OAuth credentials.
3. **Cross-Platform Parity**: Every path, command parser, and CLI entry must work cleanly on **macOS, Linux, and Windows (NTFS / PowerShell / CMD)**.
4. **Source-of-Truth Artifacts**: Never hand-edit `ui.html` or `mcp/insights_app.html`. Edit modular sources under `ui/` or `insights/`, then run `npm run build` and verify with `npm run check`.

## Local Development Workflow

```bash
# 1. Clone and verify Node.js >= 22.5 (Node 24 LTS recommended)
node -v

# 2. Rebuild single-file UI artifacts after editing ui/ or insights/
npm run build

# 3. Verify compiled artifacts match sources + syntax check all .mjs files
npm run check

# 4. Run full zero-dependency unit test suite
npm test

# 5. Run 5,000-step performance benchmark
npm run bench
```

## Pull Request Checklist

- [ ] Modular sources edited (no direct edits to compiled `ui.html` or `mcp/insights_app.html`).
- [ ] `npm run check` passes cleanly (artifact parity + syntax checks).
- [ ] `npm test` passes 100% (add regression tests for new logic or bug fixes).
- [ ] Zero host-colliding CSS variables (`var(--bg)`, `var(--text)`, `var(--border)`) in `ui.html`.
- [ ] Both **Dark & Light** themes and **中文 / English** i18n verified for UI changes.
- [ ] New runtime `.mjs` modules added to `RUNTIME_FILES` in `scripts/build-release.mjs` and documented in `docs/MODULES.md`.
