#!/usr/bin/env node
/**
 * Remove the lifecycle hooks that older cursorclaw installs wrote to ~/.cursor/hooks.json.
 *
 * cursorclaw 0.3.0 registers no hook. Entries of other tools, their order and every other
 * key stay as they are. A file that cannot be parsed is reported and left alone.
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

const isOurs = (entry) => entry !== null && typeof entry === "object" && typeof entry.command === "string" && OURS.test(entry.command);

/** Returns the cleaned document and how many entries went away. The input is not changed. */
export function withoutCursorclawHooks(document) {
  const hooks = document?.hooks;
  if (hooks === null || typeof hooks !== "object" || Array.isArray(hooks)) return { document, removed: 0 };
  let removed = 0;
  const kept = {};
  for (const [event, entries] of Object.entries(hooks)) {
    if (!Array.isArray(entries)) { kept[event] = entries; continue; }
    const others = entries.filter((entry) => !isOurs(entry));
    removed += entries.length - others.length;
    // An event goes only when all of its entries were ours.
    if (others.length > 0 || entries.length === 0) kept[event] = others;
  }
  return removed === 0 ? { document, removed } : { document: { ...document, hooks: kept }, removed };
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
  const { document, removed } = withoutCursorclawHooks(parsed);
  if (flag === "--check") {
    console.log(removed === 0 ? "no cursorclaw hooks" : removed + " stale cursorclaw hook(s)");
    return removed === 0 ? 0 : 3;
  }
  if (removed === 0) {
    console.log("no cursorclaw hooks in " + path);
    return 0;
  }
  const temporary = file + "." + process.pid + ".tmp";
  writeFileSync(temporary, JSON.stringify(document, null, 2) + "\n", { mode: statSync(file).mode & 0o777 });
  renameSync(temporary, file);
  console.log("removed " + removed + " cursorclaw hook(s) from " + path);
  return 0;
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
