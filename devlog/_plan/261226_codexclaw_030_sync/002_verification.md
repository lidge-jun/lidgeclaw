# Verification record

Run on macOS with Claude Code 2.1.357 and temporary HOME folders. The numbers for the final commit are in the hand-off report.

## Baseline of origin/agent (590fbba)

| Check | Result |
|---|---|
| npm test | 3145 tests, 2988 pass, 151 fail, 6 skipped |
| npm run gate, check-claudeclaw | pass |
| npm run smoke | fail, hook-bench reads a folder as a file |

## Processes per tool call

A `node` wrapper on the PATH logged every start. The session ran one Bash, Read, Edit and Write call with a stub API.

| Plugin | Starts |
|---|---|
| Old claudeclaw | 11: SessionStart 1, UserPromptSubmit 1, PreToolUse 4, PostToolUse 4, Stop 1 |
| New claudeclaw | 0 |
| Old hook list with the bridge file gone, as in a session that is open during the upgrade | 11 starts that fail. The tool calls still succeed |

## Upgrade of ~/.cursor/hooks.json

The old installer wrote 7 entries next to two entries of other tools. The new installer removed the 7, kept the two unchanged, and
a second run changed nothing. The real home folder was not touched.

## Plugin in Claude Code

Installed through a local marketplace: 30 shared skills plus status, 4 agents and all commands load, `which crc` finds the plugin's
own file, and `crc loop status` reports the session id of the session.
