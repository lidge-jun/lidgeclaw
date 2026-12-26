# plugins/shared

Mechanical source of truth for **shareable** lidgeclaw content.

| Path | Shared by |
| --- | --- |
| `skills/` | cursorclaw, zclaw, claudeclaw |
| `agents/*.md` | cursorclaw, zclaw, claudeclaw |
| `commands/` | cursorclaw, zclaw, claudeclaw |

Host plugins must **symlink** these trees. Install copies flatten with `rsync -aL`. claudeclaw links `agents/` and `commands/` as
whole folders, because Claude Code skips linked files. So every `.md` file in those two folders is an agent or a command.

`upstream-skill-names.json` pins the frontmatter names of the codexclaw release in `UPSTREAM.lock`. The gate compares every
skill with it. The folder names stay short, as in codexclaw.

Not here:

- Codex `*.toml` agents (`plugins/cursorclaw/agents/`)
- Compiled `components/` (`plugins/cursorclaw/components/`)
- Host manifests
- Claude-only `plugins/claudeclaw/skills/status/`

Drift vs sibling `../codexclaw` is reported by `scripts/sync-from-upstream.sh` (read-only).
