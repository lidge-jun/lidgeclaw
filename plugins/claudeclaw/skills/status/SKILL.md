---
name: status
description: Report which claudeclaw capabilities are implemented on this Claude Code host. Use when the user asks what claudeclaw can do or whether the plugin is installed.
disable-model-invocation: true
---

# claudeclaw status

Run `crc --version` and `crc loop status`, then report this list. Do not invent extra surfaces.

Implemented:

- Shared skills with the codexclaw names. Claude Code lists them by folder, for example `/claudeclaw:loop`. `/claudeclaw:cxc-loop` works too
- Agents `claudeclaw:explorer`, `claudeclaw:reviewer`, `claudeclaw:executor` and `claudeclaw:architect`
- Commands `doctor`, `install-dev`, `loop-status` and `map`
- `crc` at the end of the Bash PATH while the plugin is enabled. A `crc` in `~/.local/bin` comes first. It takes the session from `CLAUDE_CODE_SESSION_ID`
- Project state under `.codexclaw/`

Not in this plugin:

- Lifecycle hooks. Nothing blocks a tool call, adds context or continues a loop by itself
- Automatic continuation. Only the user can start it, with Claude Code's own `/goal`
- Search over Claude Code transcripts. `crc chat search` reads Codex history
- Codex `.toml` agent files
