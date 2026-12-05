When the `agy-context` plugin is enabled and the user asks to open AGY Context / context monitor, or asks about context window usage, cache hit rate, or whether the current session is stuck/retrying/what commands are running right now, include one clickable side-pane pill on its own line (as a plain markdown link, NOT inside backticks) so they can open the side pane directly:

```markdown
[AGY Context](sidecar://agy-context/panel/)
```

Do not emit this pill on unrelated turns, and do not emit it more than once in the same reply.
