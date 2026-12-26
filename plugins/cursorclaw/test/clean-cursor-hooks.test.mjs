// Upgrading removes the hooks that older cursorclaw installs wrote, and nothing else.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../../../scripts/clean-cursor-hooks.mjs", import.meta.url));
const BRIDGE = "node /Users/x/.cursor/plugins/local/cursorclaw/scripts/cursor-bridge.mjs ";

function fixture(t, content) {
  const dir = mkdtempSync(join(tmpdir(), "crc-hooks-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "hooks.json");
  if (content !== undefined) writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content, null, 2) + "\n");
  const run = (...flags) => spawnSync(process.execPath, [SCRIPT, file, ...flags], { encoding: "utf8" });
  return { dir, file, run, json: () => JSON.parse(readFileSync(file, "utf8")) };
}

test("our entries go, entries of others and unknown keys stay in order", (t) => {
  const first = { command: "node /opt/other/first.mjs", timeout: 5 };
  const last = { command: "bash ~/bin/cursor-bridge.mjs", matcher: "Shell" };
  const f = fixture(t, {
    version: 1,
    note: "keep me",
    hooks: {
      preToolUse: [first, { command: BRIDGE + "preToolUse", timeout: 20 }, last],
      sessionStart: [{ command: BRIDGE + "session-start", timeout: 30 }],
      stop: [{ command: BRIDGE + "stop", timeout: 20, loop_limit: 8 }],
      afterFileEdit: [{ command: "./format.sh" }],
      custom: "not a list",
    },
  });
  assert.equal(f.run("--check").status, 3);
  const run = f.run();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /removed 3/);
  assert.deepEqual(f.json(), {
    version: 1, note: "keep me",
    hooks: { preToolUse: [first, last], afterFileEdit: [{ command: "./format.sh" }], custom: "not a list" },
  });
  assert.equal(f.run("--check").status, 0);
});

test("the exact file an older install wrote becomes empty", (t) => {
  const events = ["sessionStart", "beforeSubmitPrompt", "preToolUse", "postToolUse", "preCompact", "stop", "subagentStop"];
  const f = fixture(t, { version: 1, hooks: Object.fromEntries(events.map((event) => [event, [{ command: BRIDGE + event, timeout: 20 }]])) });
  assert.equal(f.run().status, 0);
  assert.deepEqual(f.json(), { version: 1, hooks: {} });
});

test("a file without our hooks keeps its bytes", (t) => {
  for (const content of ['{"version":1,"hooks":{"stop":[{"command":"echo cursorclaw"}],"x":[]}}', "[]", '{"hooks":[]}', "null", "{ not json"]) {
    const f = fixture(t, content);
    assert.equal(f.run().status, 0, content);
    assert.equal(readFileSync(f.file, "utf8"), content);
  }
});

test("a missing file is not created", (t) => {
  const f = fixture(t);
  assert.equal(f.run().status, 0);
  assert.equal(existsSync(f.file), false);
});

test("a symlinked hooks file stays a symlink", { skip: process.platform === "win32" }, (t) => {
  const f = fixture(t);
  const real = join(f.dir, "dotfiles.json");
  writeFileSync(real, JSON.stringify({ hooks: { stop: [{ command: BRIDGE + "stop" }] } }));
  symlinkSync(real, f.file);
  assert.equal(f.run().status, 0);
  assert.equal(lstatSync(f.file).isSymbolicLink(), true);
  assert.deepEqual(JSON.parse(readFileSync(real, "utf8")), { hooks: {} });
});
