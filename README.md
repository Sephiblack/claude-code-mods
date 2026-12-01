# Claude Code mods

Three mods for Claude Code.

- **model-router**: picks Haiku, Sonnet or Opus for each prompt. Control it with `/router auto|off|haiku|sonnet|opus`.
- **my-dashboard**: a pane beside the chat with your to-dos (`/todo`), unread emails (Gmail) and today's meetings (Google Calendar).
- **token-bar**: live bars above the prompt for the context window and your 5-hour and weekly plan limits.

## Install

```bash
/plugin marketplace add OWNER/REPO
/plugin install model-router --marketplace OWNER/REPO
/plugin install token-bar --marketplace OWNER/REPO
/plugin install my-dashboard --marketplace OWNER/REPO
```

Replace `OWNER/REPO` with this repository's name on GitHub.
