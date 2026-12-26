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

Loaded in a live session: 30 shared skills plus status, 4 agents and 4 commands. `crc loop status` reports the session id of the session.

Claude Code adds the plugin's bin/ at the end of the PATH. `which crc` finds the plugin's own file only when no other `crc` is on
the PATH, as in the first probe. With the file the installer writes to ~/.local/bin on the PATH, that one runs. Both check the build.

## Commands and skills with one name

The first version had the commands interview, orchestrate and status next to skills of that name. In a live session the Skill tool
answered "Unknown skill" for claudeclaw:cxc-interview and claudeclaw:cxc-orchestrate, and /claudeclaw:status ran the command. After the
commands were removed or renamed, both skills load and /claudeclaw:status shows the capability list.

## Known failures after the sync

Three tests still fail, as they did before: F1 (dist freshness) and two L19 packaging tests. They expect compiled dist/ files in git, and
.gitignore excludes dist/ here because the installer builds them.

## Found late

- Nine skill scripts, among them the design lints and the PDF export, compared their module URL with the unresolved command path. Hosts reach them through
  a symlinked skill folder, so they exited 0 and did nothing. They now compare real paths. The upstream files have the same comparison.
- An inventory fixture wrote a file through the skill symlinks into plugins/shared, and the file was committed. It is removed, and
  the fixture now copies real files.
