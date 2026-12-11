# Security Policy

## Architectural Security Guarantees

**AGY Context** is designed from the ground up as a **100% local, strict read-only** observability tool:

1. **Strict Read-Only SQLite Access**: Every database handle opened via Node.js built-in `node:sqlite` (`DatabaseSync`) enforces `{ readOnly: true }` and `PRAGMA query_only = ON`. AGY Context never writes to, migrates, locks, or modifies any Antigravity database, WAL journal, or `~/.gemini/config/config.json`.
2. **Zero Credential & Quota API Access**: AGY Context never reads OAuth tokens, API keys, keychain entries, or host account credentials, and never invokes external quota or telemetry APIs.
3. **Zero External Runtime Dependencies**: The runtime plugin bundle contains no `node_modules` and no third-party runtime packages, drastically reducing supply-chain attack surface.
4. **Privacy-Redacted Exports by Default**: Session reports (Markdown, Interactive HTML, JSON) and Period Review reports automatically mask local OS usernames (`/Users/<user>`, `C:\Users\<user>`, `/home/<user>`), email addresses, Bearer tokens, API keys, and common secret assignments unless explicitly disabled by the user.
5. **Verified, Opt-In Online Self-Updater**:
   - Zero background network calls by default (manual trigger only; optional 12h auto-check is opt-in).
   - Hardcoded HTTPS-only allowlist restricted to `moxi9997/agy-context` GitHub Releases hosts.
   - Mandatory SHA-256 verification on both the compressed update bundle and every extracted file before writing to disk.
   - Strict relative-path sanitization (blocks `..`, absolute paths, drive letters, hidden paths, null bytes, and symlinks) with atomic backup and automatic rollback on failure.

## Supported Versions

| Version | Supported |
| --- | --- |
| `2.x` (latest minor) | Yes |
| `< 2.0` | Please upgrade via one-click updater or latest Release |

## Reporting a Vulnerability

If you discover a security vulnerability (such as path traversal, XSS in rendered transcripts/reports, accidental secret leakage in redaction, or updater integrity issues):

- Please **do not** open a public issue with exploit details.
- Report it privately via [GitHub Security Advisories](https://github.com/moxi9997/agy-context/security/advisories/new) for `moxi9997/agy-context`.
- Include reproduction steps, affected version, and OS / Node.js version. We aim to acknowledge reports within 48 hours and ship a verified fix promptly.
