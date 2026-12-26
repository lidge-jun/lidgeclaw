/**
 * install-version.ts — which cursorclaw build is running, and how to update it (#316).
 *
 * Skills and the crc CLI can come from different builds. GOAT can hand a session the
 * skills of a newer machine while the host's installed crc is older, so
 * a skill names a verb (\`crc loop pr-record\`) the installed CLI lacks and the
 * installed gate ignores the record it needs. Messages that meet something
 * newer than this build name the running version and the one update path.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The marketplace update, then a new thread (README "Update"). */
export const UPDATE_PATH =
  "update the installed plugin from the lidgeclaw checkout with scripts/global-install.sh, then start a new session";

let cached: string | null = null;

/** Version from the payload manifest (components/<c>/{src,dist}/ -> ../../../.cursor-plugin). */
export function installedCxcVersion(): string {
  if (cached !== null) return cached;
  try {
    const manifest = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", ".cursor-plugin", "plugin.json");
    const version = (JSON.parse(readFileSync(manifest, "utf8")) as { version?: unknown }).version;
    cached = typeof version === "string" && version.length > 0 ? version : "unknown";
  } catch {
    cached = "unknown";
  }
  return cached;
}

/** One sentence for a message that met something this build does not know. */
export function newerThanInstallHint(what: string): string {
  return what + " is newer than this install (crc " + installedCxcVersion() + "); " + UPDATE_PATH + ".";
}
