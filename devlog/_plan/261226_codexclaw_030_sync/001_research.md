# Research record

Date 2026-12-26. The probes ran Claude Code 2.1.357 with an empty temporary HOME, a dummy API key and a local
stub in place of the API. The stub returned scripted tool calls, so the host behaviour is real and the model is not.

## Lanes

No lane tool: the coordinator asked one agent to answer two host questions, and live probes of the installed hosts decide both.

## Question 3: session identity in a Claude Code Bash call

Answer: CLAUDE_CODE_SESSION_ID.

| Probe | Observed |
|---|---|
| Bash tool | CLAUDE_CODE_SESSION_ID is set and equals session_id in the init event and in the PreToolUse hook input |
| --resume | The same id |
| --resume --fork-session | A new id |
| Subagent (Task) | The same id as the parent. CLAUDE_CODE_CHILD_SESSION is 1 and AI_AGENT is claude-code_2-1-357_agent in both |
| cd elsewhere | The id stays. The shell returns to the project directory when it leaves the project |
| Plugin root | CLAUDE_PLUGIN_ROOT is empty in a Bash call |

Consequences

- The variable cannot tell a subagent from its parent. Codex could refuse a subagent through its thread database.
  Here only the leaf rule in the packet and agent files keeps a subagent away from the phase commands.
- A process started from a Bash call inherits the id, for example a tmux server that outlives the session.
- Claude exposes no documented working directory or session database. The id is checked for shape only.

## Question 4: continuation in Claude Code

Answer: /goal, typed by the user. It is a session-scoped prompt Stop hook built into Claude Code.

| Probe | Observed |
|---|---|
| Skill tool with "goal" | "goal is a UI command, not a skill. Ask the user to run /goal themselves" |
| Tool list | No create_goal, get_goal or update_goal. ToolSearch "goal" finds nothing |
| claude -p "/goal crc loop finish prints LOOP DONE" | Two "not met" verdicts started two more turns. The third verdict ended it |

Limits from the documentation

- The evaluator reads the conversation only. It runs no command, so the output of crc loop finish must be in the conversation.
- /goal needs a trusted workspace and is off with disableAllHooks or allowManagedHooksOnly.
- The loop stops after several answers in a row without a tool call, and pauses on rate and usage limits.
- Background work defers the evaluation.
- /loop (bundled skill) runs a prompt on an interval. It checks no completion condition.

Lost without our Stop hook

- Nothing continues a loop unless the user set /goal. The old hook continued an active cycle by itself.
- The old hook read the plan file. /goal judges the transcript with a small model.
- The limits of 3 continuations per phase and 24 per turn, and the wake-up after a background job, are gone.

## Skill folder and name differ

| Host | Check | Result |
|---|---|---|
| Claude Code 2.1.357 | Probe plugin with folder loop and name cxc-loop | Loads. Listed as claudeclaw:loop (claudeclaw:cxc-loop). /claudeclaw:loop and /claudeclaw:cxc-loop both run it, and Claude records /claudeclaw:loop |
| Cursor agent 2026.11.30 | Read the installed loader | Loads. Adds the warning "Frontmatter name doesn't match the folder name, which is the name the skill goes by". The plugin catalogue uses the frontmatter name |
| ZCode | Not installed here | Not checked |

## Cursor identity

The installed Cursor agent and the desktop app set CURSOR_CONVERSATION_ID on every shell call and keep it out of the
saved shell state (read from the bundles, no live Cursor session). CURSORCLAW_SESSION_ID came from our sessionStart hook.

## Sources

| ID | Source | Opened | Supports |
|---|---|---|---|
| S1 | https://code.claude.com/docs/en/env-vars.md | opened 2026-12-26 | CLAUDE_CODE_SESSION_ID in Bash, updated on /clear |
| S2 | https://code.claude.com/docs/en/goal.md | opened 2026-12-26 | /goal behaviour and limits |
| S3 | https://code.claude.com/docs/en/scheduled-tasks.md | opened 2026-12-26 | /loop is interval based |
| S4 | https://cursor.com/docs/skills.md | opened 2026-12-26 | Cursor documents name and folder as equal |
| S5 | Cursor agent 2026.11.30-6facbbb index.js, functions lp and readSkillComponent | opened 2026-12-26 | A mismatch is a warning |

## Alternatives

- Verify the Claude id against ~/.claude/projects or ~/.claude/sessions. Rejected, because both are undocumented and a format change would block every loop.
- Keep one SessionStart hook that exports an id. Rejected, because the host already exports one.
- Ship our own Stop hook in claudeclaw for active loops. Rejected, because it starts a process at every stop, which is the failure 0.3.0 removed.
- Rename skill folders to cxc-*. Rejected, because both hosts load the mismatch and upstream links depend on the folders.

## Counter-evidence

- Cursor documents that name must match the folder. The installed loader only warns, and a later version could refuse. check-claudeclaw.mjs pins the names, so a rename would be one mechanical change.
