# codexclaw 0.3.0 into lidgeclaw

Class C4. Branch codex/sync-codexclaw-0.3.0, base origin/agent 590fbba, upstream b93e0e8a (0.2.25) to v0.3.0 (6e9a8187).

## Outcome

claudeclaw, cursorclaw and zclaw start no process for an ordinary command or edit. The loop CLI finds and
verifies its session in Claude Code and Cursor without a hook. Shared skills match v0.3.0.

## Decisions

| Topic | Decision | Reason |
|---|---|---|
| Merge | Apply the lidgeclaw renames to both upstream sides, then merge three ways | 45 conflicting files instead of 134 |
| Skill names | Frontmatter name equals upstream (cxc-loop). Folders stay (loop/) | Owner request. Both hosts load the mismatch, see 001 |
| Hooks | None on any host. hooks/ and all bridges are removed | No remaining handler needs one |
| Claude identity | CLAUDE_CODE_SESSION_ID, UUID only | Documented and observed in 2.1.357 |
| Cursor identity | CURSOR_CONVERSATION_ID. CURSORCLAW_SESSION_ID is dropped | The second was exported only by our SessionStart hook |
| Several host ids at once | Refuse, unless --session names one of them | A nested agent inherits the outer variable |
| Working directory | Claude and Cursor report none. The Git top level of the target directory is used, else the directory | One state folder per checkout |
| Continuation | The user types /goal in Claude. The agent cannot. Cursor and ZCode have no equivalent that we verified | See 001 |
| CLI on PATH | The Claude install also builds and installs crc | Without it no loop command exists for a Claude-only install |

## Work phases

1. Merge skills, components, tests, scripts, bin, structure, docs. Remove hooks and dead code.
2. Host identity with tests.
3. Skill names, host map, name check against upstream.
4. Installer cleanup of ~/.cursor/hooks.json with tests in a temporary HOME.
5. Versions, lock, PORTING, README, CHANGELOG, inventory, badges.
6. Full verification on the final commit.

## Out of scope

Push, PR, install on this machine, upstream changes, publishing docs-site.
