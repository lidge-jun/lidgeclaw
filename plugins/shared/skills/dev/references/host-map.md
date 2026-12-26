# Host map

The skills use Codex tool names. On Claude Code, Cursor and ZCode, translate them with this page before you act.
When a row says none, tell the user what is missing. Do not claim that something ran or will continue.

Claude Code entries were checked against version 2.1.357. Cursor entries come from its documentation and installed
code. ZCode was not checked, so use its tool with the same purpose.

## Names

| In the text | Claude Code | Cursor |
|---|---|---|
| `cxc-loop`, `$cxc-loop` and other `cxc-*` skills | Skill tool, or `/claudeclaw:loop`. `/claudeclaw:cxc-loop` works too. The folder name is the listed name | `/loop`, by folder name |
| `crc` | At the end of the Bash PATH while the plugin is enabled, after `~/.local/bin` | Installed by `scripts/global-install.sh` |
| Session id | `CLAUDE_CODE_SESSION_ID`, read by `crc` | `CURSOR_CONVERSATION_ID`, read by `crc` |

Claude Code also ships its own `/loop`. That one repeats a prompt on a timer and knows nothing about PABCD.

## Tools

| Codex tool | Claude Code | Cursor |
|---|---|---|
| `create_goal`, `get_goal`, `update_goal` | none for the agent. The user types `/goal <condition>`, see below | none |
| `spawn_agent` | `Agent` with `subagent_type` `claudeclaw:explorer`, `claudeclaw:reviewer`, `claudeclaw:executor` or `claudeclaw:architect` | `Task` |
| `wait_agent` | none needed. A foreground call returns the report, a background one arrives as a new turn | The `Task` result |
| `send_input`, `send_message`, `followup_task` | `SendMessage` to the agent id | A new `Task` that carries the context |
| `close_agent`, `interrupt_agent` | `TaskStop` | none |
| `request_user_input` | `AskUserQuestion`. Not offered in `claude -p` | The ask-questions tool, else plain text |
| `request_user_input_async` | none. Put the question in your message | none. Put the question in your message |
| `update_plan` | `TaskCreate` and `TaskUpdate`, or `TodoWrite`, when offered | The to-do list, when offered |
| `exec_command`, `write_stdin` | `Bash`. For long commands use `run_in_background` and read the output file | `Shell` |
| `apply_patch` | `Edit`, `Write` | The edit and write tools |
| `view_image` | `Read` on the image file | `Read` on the image file |
| `web_search` | `WebSearch`, `WebFetch` | `WebSearch`, `WebFetch` |
| `tool_search`, `ALL_TOOLS` | `ToolSearch` | none |
| `create_thread`, `wait_threads`, `fork_thread`, `send_message_to_thread` and other Codex app tasks | none in this plugin. Use a subagent, or ask the user to open another session | none in this plugin |
| `$imagegen` | none built in. Report the gap | none in this plugin |

These parts apply to Codex only. Skip them elsewhere: the V1 and V2 agent families, Code Mode cells, `agent_type`
registration, `agents/*.toml`, `config.toml` keys, `crc enable` and the Codex thread database.

Model aliases such as luna and sol are Codex models. Elsewhere leave the model unset, or use one that the host offers.
`cxc-lunasearch` then runs with ordinary explorer agents and is not the cheap lane it describes.

## Continuing a loop

| Host | What starts the next turn |
|---|---|
| Codex | The native goal that the agent created |
| Claude Code | Only a `/goal` that the user typed. The agent cannot set, change or clear it |
| Cursor, ZCode | Nothing. The loop stops when the turn ends, and the user continues it |

In Claude Code, run `crc loop init` first. Then give the user this line, filled in, and keep working in the current turn:

```text
/goal <objective in one sentence>. Met only when the output of "crc loop finish" with a line starting LOOP DONE is shown in this conversation. Run "crc loop status" at the start of every turn and follow its next line. Stop after <n> turns.
```

- A small model judges the condition from the conversation. It runs no command and reads no file, so the
  `LOOP DONE` line has to appear in tool output. It can also judge wrongly. `crc loop finish` is the real check.
- `/goal` needs a trusted workspace and hooks that are not disabled. It pauses on usage limits and stops after
  several answers in a row without a tool call.
- Without a `/goal`, say at the end of the turn that the loop is unfinished and quote the `next:` line.
- When all work waits on the user, ask once and end the turn. Nothing marks a goal as blocked in Claude Code. The user
  clears it with `/goal clear`.

## Session identity

- Inside one agent, omit `--session`. In a plain terminal pass `--session cli`, also in ZCode.
- Claude Code gives a subagent the same session id as its parent, so `crc` cannot refuse it. Every packet has to say
  "You are a leaf" and forbid `crc orchestrate` and `crc loop`.
- An agent started from another agent's shell inherits its variable. `crc` then sees several ids and asks for
  `--session`. Pass your own id.
- Run from the top of the checkout or pass `--cwd`. State is kept once per checkout.

## Files

| In the text | Claude Code | Cursor |
|---|---|---|
| `~/.codex/worktrees` | `.claude/worktrees/` in the repository | `~/.cursor/worktrees` |
| `AGENTS.md` | `CLAUDE.md` | `AGENTS.md` and rules |
| `crc chat search`, `crc memory search` | Search Codex history only. Claude Code transcripts are not indexed | Search Codex history only |
