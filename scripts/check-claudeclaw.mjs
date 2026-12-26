#!/usr/bin/env node
/**
 * Validate claudeclaw without treating official symlink-skip warnings as fatal.
 * `claude plugin validate --strict` fails because the checker does not follow
 * symlinks; a live session does. Marketplace --strict is required.
 *
 * Also checks what the validator cannot: skill names equal the pinned upstream names, no command
 * has the name of a skill, agents and commands are linked as folders (Claude Code skips symlinked
 * files), and no hook is registered.
 */
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkCommandNames, checkSkillNames, checkSkillText, frontmatterName } from "../plugins/cursorclaw/scripts/skill-hosts.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN = join(ROOT, "plugins", "claudeclaw");

function run(args) {
  return spawnSync("claude", args, { encoding: "utf8", cwd: ROOT });
}

const plugin = run(["plugin", "validate", "plugins/claudeclaw", "--json"]);
if (plugin.status !== 0 && !plugin.stdout?.trim()) {
  console.error(plugin.stderr || plugin.error?.message || "plugin validate failed");
  process.exit(1);
}
const pluginReport = JSON.parse(plugin.stdout);
if (!pluginReport.success) {
  console.error("plugin validate reported errors");
  console.error(plugin.stdout);
  process.exit(1);
}

const market = run(["plugin", "validate", ".", "--strict"]);
if (market.status !== 0) {
  console.error(market.stdout || market.stderr);
  process.exit(1);
}

const problems = [...checkSkillNames(ROOT).violations, ...checkCommandNames(ROOT).violations, ...checkSkillText(ROOT).violations];
const status = frontmatterName(readFileSync(join(PLUGIN, "skills", "status", "SKILL.md"), "utf8"));
if (status !== "status") problems.push("skills/status has name " + status + ", expected status");
for (const folder of ["agents", "commands"]) {
  if (!lstatSync(join(PLUGIN, folder)).isSymbolicLink()) problems.push(folder + "/ must be one link to plugins/shared/" + folder);
}
const manifest = JSON.parse(readFileSync(join(PLUGIN, ".claude-plugin", "plugin.json"), "utf8"));
if ("hooks" in manifest || existsSync(join(PLUGIN, "hooks"))) problems.push("claudeclaw must register no hook");
if (problems.length > 0) {
  for (const problem of problems) console.error("  - " + problem);
  process.exit(1);
}

console.log("claudeclaw check OK (plugin validate; marketplace --strict; skill names equal upstream; no command has the name of a skill; no hooks)");
