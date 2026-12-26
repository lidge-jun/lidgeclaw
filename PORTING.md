# Porting map: codexclaw to lidgeclaw

lidgeclaw follows codexclaw v0.3.0. The commit is in `UPSTREAM.lock`.

| Plugin | Host | Folder |
|---|---|---|
| claudeclaw | Claude Code | `plugins/claudeclaw/` |
| cursorclaw | Cursor | `plugins/cursorclaw/` |
| zclaw | ZCode | `plugins/zclaw/` |

## What is shared

| Layer | Where | Rule |
|---|---|---|
| Skills | `plugins/shared/skills/` | Every host links each skill folder |
| Agents and commands | `plugins/shared/agents/`, `plugins/shared/commands/` | claudeclaw links the two folders whole, because Claude Code skips linked files. The other hosts link each file |
| Components and CLI | `plugins/cursorclaw/components/`, `bin/` | One build. claudeclaw reaches it through `plugins/claudeclaw/bin/crc` |
| Project state | `.codexclaw/` | The same folder on every host |
| Manifests | `.claude-plugin`, `.cursor-plugin`, `.zcode-plugin` | One per host, one version for all three |
| Codex agent files | `plugins/cursorclaw/agents/*.toml` | Codex format, not used by the three plugins. See `docs/agents-provenance.md` |

Do not copy plugin skills into `~/.cursor/skills`, `~/.zcode/skills` or `~/.claude/skills`. The host would list each skill twice.

## Differences from upstream

- **Skill names are the upstream names** (`cxc-loop`), and folders keep the short name (`loop/`). A menu that merges skills by
  name shows each skill once. `plugins/shared/upstream-skill-names.json` pins the names and the gate compares them.
- **The CLI is `crc`** (`cursorclaw`, `lidgeclaw` and `lc` are aliases). `cxc` would start the Codex CLI on a machine that has both.
- **Codex tool names stay in the skill text.** `skills/dev/references/host-map.md` translates them. The gate requires a link to it
  in every file that names a Codex-only tool.
- **Session identity** covers three hosts, see below.
- **The goal handoff** that `crc freeze` prints depends on the host.
- Codex settings code (`crc enable`, `crc config`, role registration) still ships and only affects a Codex installation. Role
  registration and the model catalogue read `CURSOR_HOME` where upstream reads `CODEX_HOME`. The default is `~/.codex` in both.
- `docs-site/` is the codexclaw site with the renamed CLI. It is not published from this repository.

### Skill invocation

| Host | Invocation | Checked |
|---|---|---|
| Claude Code 2.1.357 | `/claudeclaw:loop` is listed. `/claudeclaw:cxc-loop` runs the same skill | In a session with a stub API |
| Cursor | `/loop`. The loader accepts the different name and records a warning | Read in the installed Cursor agent 2026.11.30 |
| ZCode | Unknown | Not checked |

## Session identity without a hook

| Source | Status |
|---|---|
| `CLAUDE_CODE_SESSION_ID` | Works. Claude Code sets it for every Bash call. It has to be a UUID |
| `CURSOR_CONVERSATION_ID` | Works. Cursor sets it for every shell call. Read in the installed code, not seen in a live session |
| `CODEX_THREAD_ID` | Works as upstream, with the thread database check |
| `CURSORCLAW_SESSION_ID` | Gone. Only the removed `sessionStart` hook exported it |
| ZCode | No variable known. Pass `--session cli` |

- With no id the command refuses or asks for `--session`. `cli` is the key for plain terminals.
- With several ids, which happens when one agent starts another, the command asks for `--session` and accepts only one of them.
  `crc session` has no such flag. Unset the other variables for that call.
- Claude Code and Cursor report no session directory, so the top of the Git checkout is used.
- Codex subagents and archived threads are refused. A Claude Code subagent has the id of its parent and cannot be refused.

## Continuing a loop

| Host | Before | Now |
|---|---|---|
| Claude Code | Our `Stop` hook blocked the end of a turn while a cycle was open | Only a `/goal` typed by the user. The agent has no tool for it. A small model judges the conversation, not the plan file |
| Cursor | Our `stop` hook sent a follow-up message, up to 8 times | Nothing. The user continues the loop |
| ZCode | Nothing | Nothing |

Evidence is in `devlog/_plan/261226_codexclaw_030_sync/001_research.md`.

## Protections that ended

These ran in hooks on Claude Code and Cursor. ZCode had only a start banner.

| Ended | What remains |
|---|---|
| Continuing an open cycle at the end of a turn, with its limits per phase and turn | `/goal` in Claude Code, typed by the user |
| Refusal of memory writes that nobody asked for | Skill text. In Claude Code, permission rules can deny a path |
| Refusal of deleting a managed worktree, and the notice that the session runs in one | The never-list in `cxc-worktree-guardian` |
| Advice against edits outside a cycle, and the patch comment check | Skill text, review and the repository's own linters |
| Refusal of nested agents and of a spawn with missing receipts | "You are a leaf" in the agent files, and `crc loop finish` |
| Saved model, effort and prompt settings applied to each spawn, and skills attached to it | The main agent reads `crc subagents get <role>` and names the skill files |
| Evidence check when an agent finishes, and the review verdict recorded from its exit | The main agent reruns the check with `crc receipt test` |
| Interview answers recorded from the question tool | `crc scan record --asked --answer` |
| `orchestrate` typed as a chat message | `crc orchestrate`, run by the agent |
| Recall context, phase reminders and other text added at the start, at a prompt or after compaction | `crc loop status`, `crc chat search` |
| Waking the agent when a background job ends | `crc bg drain` |

Codex-only guards had no effect on these hosts before either, for example the goal budget and goal completion guards.

## Several sessions in one checkout

`crc reset` is not limited to the session that runs it. Without a flag, or with `--state`, it deletes the phase files of every
session in the checkout and the shared `ledger.jsonl`. `--all` deletes the whole `.codexclaw/` folder. There is no question and no
backup, so run it only when no other session works there. To end one loop, use `crc orchestrate reset` in its own session.

## Installing

```bash
./scripts/global-install.sh                    # all three
./scripts/global-install.sh --target claude    # or cursor, zcode
./scripts/global-install.sh --status
```

Every target builds the components and writes `crc` to `~/.local/bin`. The Cursor target removes the hook entries of older
installs from `~/.cursor/hooks.json` and leaves every other entry alone. A command that runs our old script together with something
else is also left alone and printed, so that you can edit it. Start a new agent session afterwards.

`dist/` is not in git. After an update of the checkout, `crc` refuses the old build and names the installer.

`claude plugin validate plugins/claudeclaw` warns about links. `scripts/check-claudeclaw.mjs` is the check to use.

## Next upstream sync

1. Apply the renames above to the old and the new upstream tree, then merge three ways. Merging the raw trees conflicts on
   almost every renamed line.
2. Update `UPSTREAM.lock` and `upstream-skill-names.json` (`node plugins/cursorclaw/scripts/skill-hosts.mjs --names <upstream skills folder>`).
3. Run `npm run build`, `npm test`, `npm run gate`, `npm run smoke` and `node scripts/check-claudeclaw.mjs`.
