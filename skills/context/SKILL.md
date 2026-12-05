---
name: context
description: Surface a one-click pill to open or toggle the AGY Context real-time monitor and context insights side pane for the current conversation. Use when the user invokes /context or asks to open AGY Context, check context window, cache hit rate, live commands, or retry errors.
---

# Open AGY Context Panel

Immediately output a single clickable pill link so the user can open or toggle the **AGY Context** side pane for the current conversation:

```markdown
[AGY Context](sidecar://agy-context/panel/)
```

Rules:
- Emit the pill link once, on its own line, with minimal surrounding prose.
- Do not run shell commands or inspect database files unless the user explicitly asks you to diagnose the logs in chat.
