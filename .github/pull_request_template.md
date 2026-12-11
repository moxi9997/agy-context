## Summary

<!-- Describe what this PR changes and why -->

## Checklist

- [ ] Edited modular sources (`core/`, `ui/`, `insights/`) rather than hand-editing `ui.html` or `mcp/insights_app.html`
- [ ] `npm run check` passes (compiled HTML matches modular sources + syntax checks)
- [ ] `npm test` passes across all unit tests
- [ ] No new external runtime npm dependencies introduced
- [ ] Strict read-only SQLite invariants preserved (`{ readOnly: true }`, `PRAGMA query_only = ON`)
- [ ] Light & Dark themes and 中文 / English i18n verified (if UI changed)
- [ ] `docs/MODULES.md` / `CHANGELOG.md` updated where applicable
