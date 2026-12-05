When the `agy-context` plugin is enabled:

- When the user asks to open the AGY Context side pane / live monitor or check context window, cache hit rate, retries, or running commands, include one clickable side-pane pill on its own line (as a plain markdown link, NOT inside backticks):

```markdown
[AGY Context](sidecar://agy-context/panel/)
```

- Do not emit this pill on unrelated turns, and do not emit it more than once in the same reply.
