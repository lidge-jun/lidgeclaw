// A build that does not belong to the sources is refused, and the scripts run through a symlinked checkout.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { withoutStateEnv } from "../scripts/test.mjs";

const REPO = fileURLToPath(new URL("../../../", import.meta.url));

function temporary(t) {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "crc-build-id-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const copy = (from, to) => cpSync(from, to, { recursive: true, dereference: true, filter: (path) => !["node_modules", "test"].includes(basename(path)) });

function run(dir, file, ...args) {
  const env = { ...withoutStateEnv(process.env), HOME: dir, USERPROFILE: dir, CODEXCLAW_HOME: join(dir, "crc-home") };
  const result = spawnSync(process.execPath, [file, ...args], { cwd: dir, env, encoding: "utf8", timeout: 60_000 });
  return { code: result.status, all: result.stdout + result.stderr };
}

function refusesOldBuilds(dir, crc, components, installer) {
  const status = () => run(dir, crc, "loop", "status", "--session", "cli");
  const works = () => assert.match(status().all, /^LOOP STATUS session=cli/);
  const refuses = (reason) => {
    const result = status();
    assert.equal(result.code, 1);
    assert.equal(result.all, "crc: " + reason + ". Run " + installer + ".\n");
    assert.equal(run(dir, crc, "--help").code, 0, "help needs no build");
    assert.match(run(dir, crc, "--version").all, /^\d+\.\d+\.\d+/);
  };
  const dist = join(components, "pabcd-state", "dist");
  const kept = join(dir, "kept-dist");
  cpSync(dist, kept, { recursive: true });
  works();
  // A build from before the stamp existed, which is what an update from an older checkout finds.
  rmSync(join(dist, "build-id"));
  refuses("the build is older than the sources");
  cpSync(kept, dist, { recursive: true });
  works();
  appendFileSync(join(components, "recall", "src", "cli.ts"), "\n// changed\n");
  refuses("the build is older than the sources");
  rmSync(dist, { recursive: true });
  refuses("the components are not built");
}

test("crc in an updated checkout refuses the old build and names its installer", (t) => {
  const dir = temporary(t), repo = join(dir, "repo");
  const plugin = join(repo, "plugins", "cursorclaw");
  mkdirSync(plugin, { recursive: true });
  for (const path of ["bin", "scripts", "plugins/claudeclaw/bin"]) copy(join(REPO, path), join(repo, path));
  for (const path of ["components", ".cursor-plugin", "bin"]) copy(join(REPO, "plugins", "cursorclaw", path), join(plugin, path));
  symlinkSync("../cursorclaw/components", join(repo, "plugins", "claudeclaw", "components"), "dir");
  refusesOldBuilds(dir, join(repo, "plugins", "claudeclaw", "bin", "crc"), join(plugin, "components"), '"' + join(repo, "scripts", "global-install.sh") + '"');
});

test("crc in a copied plugin does the same without a checkout next to it", (t) => {
  const dir = temporary(t), plugin = join(dir, "plugin");
  mkdirSync(plugin);
  for (const path of ["bin", "components", ".cursor-plugin"]) copy(join(REPO, "plugins", "cursorclaw", path), join(plugin, path));
  refusesOldBuilds(dir, join(plugin, "bin", "cursorclaw.mjs"), join(plugin, "components"), "scripts/global-install.sh in the lidgeclaw checkout");
});

test("the build and the checks run through a symlinked checkout", { skip: process.platform === "win32" }, (t) => {
  const dir = temporary(t), link = join(dir, "link");
  symlinkSync(REPO, link, "dir");
  const script = (name, ...args) => run(REPO, join(link, "plugins", "cursorclaw", "scripts", name), ...args);
  assert.match(script("build.mjs").all, /build OK/);
  assert.match(script("skill-hosts.mjs").all, /\[skill hosts\] OK/);
  assert.match(script("inventory.mjs", "--hash").all, /^sha256:[0-9a-f]{64}/);
  assert.match(script("sync-readme-badges.mjs").all, /README\.md/);
  assert.match(script("gate.mjs").all, /\[cursorclaw gate\]/);
});
