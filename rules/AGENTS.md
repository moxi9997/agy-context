When the `agy-context` plugin is enabled:

- When the user invokes `/context` or asks to inspect the current session's context composition / context browser, call `call_mcp_tool` with `ServerName: "agy-context_agy-context"`, `ToolName: "show_session_context"`, `Arguments: { "session": "<current-conversation-id>" }` so the interactive inline Context & Context Browser card renders directly in the conversation, and include one clickable side-pane pill on its own line (as a plain markdown link, NOT inside backticks):

```markdown
[AGY Context](sidecar://agy-context/panel/)
```

- When the user asks only to open the AGY Context side pane / live monitor or check retries / running commands, include the clickable side-pane pill above.
- Do not emit this pill on unrelated turns, and do not emit it more than once in the same reply.
