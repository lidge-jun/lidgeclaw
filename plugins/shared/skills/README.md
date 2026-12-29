# Shared skills

The 23 canonical skills of codexclaw, shared by claudeclaw, cursorclaw and zclaw. They keep the upstream frontmatter names. Tool names of other hosts are in [the host map](dev/references/host-map.md).

<!-- skill-catalog:start -->
- `ast-grep/`
- `correct/`
- `dev/`
- `dev-architecture/`
- `dev-backend/`
- `dev-code-reviewer/`
- `dev-data/`
- `dev-debugging/`
- `dev-design/`
- `dev-devops/`
- `dev-security/`
- `dev-testing/`
- `dev-visualizer/`
- `interview/`
- `kwrite/`
- `loop/`
- `pabcd/`
- `qa/`
- `recall/`
- `remote/`
- `repo-map/`
- `search/`
- `worktree-guardian/`
<!-- skill-catalog:end -->

`plugins/cursorclaw/scripts/inventory.mjs` checks this list against the folders. Keep it sorted.

| Need | Skill |
|---|---|
| Code, tests, reviews, pull requests | `dev`, which names the `dev-*` skill for each kind of change |
| Promote repeated mistakes into lints/fixtures | `correct` |
| Plan and check one substantial change | `pabcd` |
| Continue until the work is proven done | `loop` |
| Clarify requirements | `interview` |
| Web and current facts | `search` (includes parallel discovery) |
| Earlier sessions | `recall` |
| Drive a finished UI, CLI or API by hand | `qa` |
| Diagrams, reports, PDF | `dev-visualizer` |
| Code structure | `repo-map` for an overview, `ast-grep` for syntax-aware search and edits |
| Korean prose | `kwrite` |
| Telegram and Discord | `remote` |
| Codex app worktrees | `worktree-guardian` |

## Implicit vs on-demand

`dev`, `dev-design`, `loop`, `pabcd` and `recall` allow implicit use in `agents/openai.yaml`. The others (including `interview`, `search`, and `correct`) run when mentioned or routed by another skill.

## Writing rules

- Frontmatter has `name`, `description` (job, exclusion, trigger words) and `metadata`.
- `SKILL.md` handles the common case alone (`<= 7,900B`). A reference has one stated condition for reading it.
- Each rule has one home. `dev/references/skill-ownership.md` lists the owners.
- `node plugins/cursorclaw/scripts/check-prompt-architecture.mjs` checks sizes, links and rule IDs.
