---
name: context
description: Render an interactive inline Context & Context Browser card inside the conversation (current context window bar, category breakdown, step selector, full/delta toggle, and expandable Raw/Markdown viewer) and surface a one-click pill to open the AGY Context side pane. Use when the user invokes /context or asks to check context window, cache hit rate, live commands, or retry errors.
---

# AGY Context (`/context`)

When the user invokes `/context` or asks to inspect the current session's context:

1. **Render the inline Context & Context Browser card**:
   Call the MCP tool `show_session_context` on server `agy-context_agy-context` via `call_mcp_tool`:
   - `ServerName`: `"agy-context_agy-context"`
   - `ToolName`: `"show_session_context"`
   - `Arguments`: `{ "session": "<current-conversation-id>" }` (pass the current `Conversation ID` from `<user_information>`; omit `session` if unknown).

2. **Also surface the one-click side pane pill** right after the tool completes, on its own line, with minimal surrounding prose:

```markdown
[AGY Context](sidecar://agy-context/panel/)
```

Rules:
- If the MCP tool call is unavailable or errors out, do NOT fail — still emit the `[AGY Context](sidecar://agy-context/panel/)` pill so the user can open the side pane directly.
- Keep surrounding text ultra-concise (1 short sentence); do not repeat numbers already shown in the inline card.
- Do not run shell commands or inspect database files unless the user explicitly asks to diagnose logs in chat.
