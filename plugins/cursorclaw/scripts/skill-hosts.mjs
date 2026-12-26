#!/usr/bin/env node
/**
 * skill-hosts.mjs: checks for the skill tree that Codex, Claude Code, Cursor and ZCode share.
 *
 *  - Names: a skill with a codexclaw twin carries exactly the upstream frontmatter name, because
 *    skill menus merge by that name. Folders keep the short name, as upstream does.
 *  - Commands: no command has the folder or the name of a skill in the same plugin. Claude Code lists
 *    both as /plugin:name, keeps the command and answers "Unknown skill" for the skill.
 *  - Links: a relative Markdown link points at a file in this repository.
 *  - Host map: a file that names a Codex-only tool links the page that translates it.
 *
 *   node plugins/cursorclaw/scripts/skill-hosts.mjs            check
 *   node plugins/cursorclaw/scripts/skill-hosts.mjs --names    print the names map of a tree, for
 *                                                              [skills dir], to refresh the pinned list
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
export const NAMES_FILE = "plugins/shared/upstream-skill-names.json";
const SKILLS = "plugins/shared/skills";
const HOST_PLUGINS = ["cursorclaw", "zclaw", "claudeclaw"];

/** Tools and variables that only Codex has. */
export const CODEX_ONLY = /create_goal|update_goal|get_goal|spawn_agent|wait_agent|send_input|close_agent|request_user_input|apply_patch|update_plan|write_stdin|exec_command|multi_agent|view_image|tool_search|create_thread|wait_threads|fork_thread|send_message_to_thread|followup_task|interrupt_agent|list_agents|codex_app|CODEX_THREAD_ID|[$]imagegen/;

export function frontmatterName(text) {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
  return /^name:\s*(.+?)\s*$/m.exec(block)?.[1].replace(/^["']|["']$/g, "") ?? null;
}

/** { folder: name } for every skill folder in a directory. */
export function skillNames(dir) {
  const names = {};
  for (const folder of readdirSync(dir).sort()) {
    const file = join(dir, folder, "SKILL.md");
    if (existsSync(file)) names[folder] = frontmatterName(readFileSync(file, "utf8"));
  }
  return names;
}

export function checkSkillNames(repoRoot = REPO_ROOT) {
  const violations = [];
  const pinned = JSON.parse(readFileSync(join(repoRoot, NAMES_FILE), "utf8"));
  const lock = /^upstream-codexclaw=(\S+)/m.exec(readFileSync(join(repoRoot, "UPSTREAM.lock"), "utf8"))?.[1];
  if (pinned.upstream !== lock) violations.push(NAMES_FILE + " is pinned to " + pinned.upstream + " but UPSTREAM.lock says " + lock);
  const ours = skillNames(join(repoRoot, SKILLS));
  for (const [folder, name] of Object.entries(pinned.names)) {
    if (!(folder in ours)) violations.push("upstream skill is missing here: " + folder);
    else if (ours[folder] !== name) violations.push("skill " + folder + " has name " + ours[folder] + ", upstream has " + name);
  }
  for (const folder of Object.keys(ours)) {
    if (!(folder in pinned.names)) violations.push("shared skill has no upstream twin in " + NAMES_FILE + ": " + folder);
  }
  for (const plugin of HOST_PLUGINS) {
    for (const folder of Object.keys(ours)) {
      const link = join(repoRoot, "plugins", plugin, "skills", folder);
      if (!existsSync(link) || realpathSync(link) !== realpathSync(join(repoRoot, SKILLS, folder))) {
        violations.push("plugins/" + plugin + "/skills/" + folder + " does not link to the shared skill");
      }
    }
  }
  return { ok: violations.length === 0, violations };
}

/** Commands that share a name with a skill of the same plugin. */
export function checkCommandNames(repoRoot = REPO_ROOT) {
  const violations = [];
  for (const plugin of HOST_PLUGINS) {
    const commands = join(repoRoot, "plugins", plugin, "commands");
    if (!existsSync(commands)) continue;
    const skills = Object.entries(skillNames(join(repoRoot, "plugins", plugin, "skills")));
    for (const file of markdownFiles(realpathSync(commands), true)) {
      const names = new Set([basename(file, ".md"), frontmatterName(readFileSync(file, "utf8"))]);
      for (const [folder, name] of skills) {
        if (names.has(folder) || names.has(name)) {
          violations.push("plugins/" + plugin + "/commands/" + basename(file) + " has the name of the skill " + name + " (skills/" + folder + ")");
        }
      }
    }
  }
  return { ok: violations.length === 0, violations };
}

function markdownFiles(dir, links = false) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => (entry.isFile() || (links && entry.isSymbolicLink())) && entry.name.endsWith(".md"))
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
}

/** Text without fenced blocks and inline code, where a link is only an example. */
const prose = (text) => text.replace(/^([\x60~]{3,})[\s\S]*?^\1[\x60~]*\s*$/gm, "").replace(/\x60[^\x60\n]*\x60/g, "");

export function checkSkillText(repoRoot = REPO_ROOT) {
  const violations = [];
  const root = realpathSync(repoRoot);
  for (const file of markdownFiles(join(root, SKILLS))) {
    const text = readFileSync(file, "utf8");
    const where = relative(root, file).replaceAll("\\", "/");
    for (const [, target] of prose(text).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z][a-z0-9+.-]*:|^#|^\/|[<>{}]/i.test(target)) continue;
      const path = resolve(dirname(file), decodeURIComponent(target.split("#")[0]));
      if (!existsSync(path)) violations.push(where + " links to a missing file: " + target);
      else if (relative(root, path).startsWith("..")) violations.push(where + " links outside the repository: " + target);
    }
    if (!where.endsWith("/host-map.md") && CODEX_ONLY.test(text) && !text.includes("host-map.md")) {
      violations.push(where + " names a Codex-only tool without a link to dev/references/host-map.md");
    }
    const other = /(?<![\w$.!-])cxc (?:orchestrate|loop|goalplan|session|scan|receipt|freeze|metric|plan|bg|map|chat|memory|skill|subagents|doctor)\b/.exec(text);
    if (other) violations.push(where + " names the Codex CLI instead of crc: " + other[0]);
  }
  return { ok: violations.length === 0, violations };
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === "--names") {
    const dir = process.argv[3] ?? join(REPO_ROOT, SKILLS);
    if (!statSync(dir).isDirectory()) throw new Error("not a directory: " + dir);
    console.log(JSON.stringify(skillNames(dir), null, 2));
    process.exit(0);
  }
  const violations = [...checkSkillNames().violations, ...checkCommandNames().violations, ...checkSkillText().violations];
  for (const violation of violations) console.error("  - " + violation);
  console.log(violations.length === 0 ? "[skill hosts] OK" : "[skill hosts] FAIL: " + violations.length);
  process.exit(violations.length === 0 ? 0 : 1);
}
