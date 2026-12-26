/**
 * build-id.mjs: tells whether the compiled components belong to the sources next to them.
 *
 * dist/ is not in git, so an updated checkout keeps the old build until the installer runs. The
 * build stores a hash of all component sources, and both crc dispatchers compare it before they
 * start a component. The file sits beside the components, because a copied plugin has nothing else.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const COMPONENTS_DIR = dirname(fileURLToPath(import.meta.url));
// Inside a dist folder: ignored by git, and gone as soon as a new build starts.
const STAMP = join("pabcd-state", "dist", "build-id");

/** Hash over the path and the bytes of every component source. */
export function sourceId(dir = COMPONENTS_DIR) {
  const files = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(dir, entry.name, "src")))
    .flatMap((entry) => readdirSync(join(dir, entry.name, "src"), { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
  const hash = createHash("sha256");
  for (const file of files) hash.update(relative(dir, file).replaceAll("\\", "/") + "\0").update(readFileSync(file)).update("\0");
  return hash.digest("hex");
}

export function writeBuildId(id, dir = COMPONENTS_DIR) {
  writeFileSync(join(dir, STAMP), id + "\n");
}

/** Null when the build is current, otherwise what is wrong and the command that repairs it. */
export function buildProblem(dir = COMPONENTS_DIR) {
  const built = existsSync(join(dir, "pabcd-state", "dist", "cli.js"));
  const stamp = join(dir, STAMP);
  if (built && existsSync(stamp) && readFileSync(stamp, "utf8").trim() === sourceId(dir)) return null;
  const installer = join(dir, "..", "..", "..", "scripts", "global-install.sh");
  return (built ? "the build is older than the sources" : "the components are not built") + ". Run "
    + (existsSync(installer) ? '"' + installer + '"' : "scripts/global-install.sh in the lidgeclaw checkout") + ".";
}
