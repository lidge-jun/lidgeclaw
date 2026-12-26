#!/usr/bin/env node
/**
 * Remove the lifecycle hooks that older cursorclaw installs wrote to ~/.cursor/hooks.json.
 *
 * cursorclaw 0.3.0 registers no hook. Entries of other tools, their order and every other
 * key stay as they are. A command that also runs something else is left alone and printed, and so
 * is a file that cannot be parsed.
 *
 *   node scripts/clean-cursor-hooks.mjs <hooks.json> [--check]
 *
 * --check only reports: exit 0 when nothing is stale, exit 3 when something is.
 */
import { existsSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Commands this plugin registered: its bridge, or a script in its install folder. */
const OURS = /(?:^|[\\/])cursorclaw[\\/]scripts[\\/](?:cursor-bridge\.mjs|session-start\.sh|passthrough-allow\.sh)(?=["'\s]|$)/;

const commandOf = (entry) => (entry !== null && typeof entry === "object" && typeof entry.command === "string" ? entry.command : "");

/** True for "node <our script> <event>" and nothing more: no second command, wrapper or other script. */
function onlyOurs(command) {
  const call = command.trim().replace(/^(?:[^\s"']*[\\/])?(?:node|bash|sh)(?:\.exe)?\s+/, "");
  const script = /^(["']?)([^"';&|<>()`\n]*)\1((?:\s+[\w-]+)*)$/.exec(call);
  // The old installer did not quote, so the path may hold spaces. " /" would start another path.
  return script !== null && OURS.test(script[2]) && !/\s(?:[~$./\\-]|[A-Za-z]:)/.test(script[2]);
}

/**
 * Returns the cleaned document, how many entries went away and the commands that mix our script
 * with something else. The input is not changed.
 */
export function withoutCursorclawHooks(document) {
  const hooks = document?.hooks;
  const mixed = [];
  if (hooks === null || typeof hooks !== "object" || Array.isArray(hooks)) return { document, removed: 0, mixed };
  let removed = 0;
  const kept = {};
  for (const [event, entries] of Object.entries(hooks)) {
    if (!Array.isArray(entries)) { kept[event] = entries; continue; }
    const others = entries.filter((entry) => !onlyOurs(commandOf(entry)));
    mixed.push(...others.map(commandOf).filter((command) => OURS.test(command)));
    removed += entries.length - others.length;
    // An event goes only when all of its entries were ours.
    if (others.length > 0 || entries.length === 0) kept[event] = others;
  }
  return removed === 0 ? { document, removed, mixed } : { document: { ...document, hooks: kept }, removed, mixed };
}

function main([path, flag]) {
  if (!path) {
    console.error("usage: clean-cursor-hooks.mjs <hooks.json> [--check]");
    return 2;
  }
  if (!existsSync(path)) {
    console.log("no hooks file at " + path);
    return 0;
  }
  // Follow a symlinked hooks.json instead of replacing the link.
  const file = realpathSync(path);
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    console.error("warning: " + path + " is not valid JSON and was left alone. Remove commands that name cursorclaw/scripts/cursor-bridge.mjs by hand.");
    return 0;
  }
  const { document, removed, mixed } = withoutCursorclawHooks(parsed);
  if (flag === "--check") {
    const stale = removed + mixed.length;
    console.log(stale === 0 ? "no cursorclaw hooks" : stale + " stale cursorclaw hook(s)" + (mixed.length > 0 ? ", " + mixed.length + " to edit by hand" : ""));
    return stale === 0 ? 0 : 3;
  }
  for (const command of mixed) {
    console.error("warning: " + path + " has a command that also runs something else. It was left alone. Take the removed cursorclaw script out by hand: " + command);
  }
  if (removed === 0) {
    if (mixed.length === 0) console.log("no cursorclaw hooks in " + path);
    return 0;
  }
  const temporary = file + "." + process.pid + ".tmp";
  writeFileSync(temporary, JSON.stringify(document, null, 2) + "\n", { mode: statSync(file).mode & 0o777 });
  renameSync(temporary, file);
  console.log("removed " + removed + " cursorclaw hook(s) from " + path);
  return 0;
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
