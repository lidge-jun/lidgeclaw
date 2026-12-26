import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** True when node was started with this module, also through a symlinked checkout. */
export function isMain(moduleUrl) {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}
