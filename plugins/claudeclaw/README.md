# claudeclaw

Claude Code plugin of **[lidgeclaw](../..)**, a port of [codexclaw](https://github.com/lidge-jun/codexclaw) v0.3.0.

## Install

From the lidgeclaw checkout:

```bash
./scripts/global-install.sh --target claude
```

This builds the components, adds the checkout as a marketplace and installs `claudeclaw@lidgeclaw`. Start a new Claude Code
session afterwards. A session that was open during an upgrade still calls the removed hook script and shows a hook error
until you restart it.

Do not copy the skills into `~/.claude/skills/`.

## Use

- Skills: `/claudeclaw:loop`, `/claudeclaw:pabcd`, `/claudeclaw:dev` and the others. Claude Code lists the folder name. The
  codexclaw name works too, for example `/claudeclaw:cxc-loop`.
- CLI: `crc loop status`, `crc loop finish`, `crc orchestrate`. The plugin adds `crc` at the end of the PATH of the Bash tool, so the one
  the installer writes to `~/.local/bin` runs first when that folder is on your PATH.
- Agents: `claudeclaw:explorer`, `claudeclaw:reviewer`, `claudeclaw:executor`, `claudeclaw:architect`.

## Session

`crc` reads `CLAUDE_CODE_SESSION_ID`, which Claude Code sets for every Bash call. Without it, for example in a plain terminal,
pass `--session cli`. State lives in `.codexclaw/` at the top of the checkout.

A subagent has the same session id as its parent. `crc` cannot tell them apart, so the agent files forbid the phase commands.

## Continuing a loop

The plugin does not continue a loop. Type a goal yourself:

```text
/goal <objective>. Met only when the output of "crc loop finish" with a line starting LOOP DONE is shown in this conversation.
```

Claude Code then starts another turn until a small model judges that the condition holds. That model reads only the
conversation. The agent cannot type `/goal` for you.

## No hooks

The plugin registers no lifecycle hook, so a Bash or Edit call starts no claudeclaw process. The protections that ended are
listed in [PORTING.md](../../PORTING.md#protections-that-ended).

## Layout

`skills/*`, `agents`, `commands` and `components` are links into `plugins/shared` and `plugins/cursorclaw`. `agents` and
`commands` are linked as whole folders, because Claude Code skips single files that are links.
