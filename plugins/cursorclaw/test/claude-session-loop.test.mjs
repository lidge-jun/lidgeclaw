// The loop CLI inside Claude Code: the plugin's own crc, the session id Claude sets, no hook.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const CRC = fileURLToPath(new URL("../../claudeclaw/bin/crc", import.meta.url));
const ID = "4f277f4d-1913-48c5-85fb-6f9bfc4e80b2";
const OTHER = "a2b53edc-0e2c-494d-adaa-11eb5c554f46";

function claude(t) {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "crc-claude-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, "home"), project = join(root, "project");
  for (const dir of [home, project]) mkdirSync(dir);
  const env = { PATH: process.env.PATH, HOME: home, USERPROFILE: home, CODEXCLAW_HOME: join(home, ".codexclaw"),
    CODEX_HOME: join(home, ".codex"), CODEXCLAW_STATE_MODE: "repo", CLAUDECODE: "1", CLAUDE_CODE_CHILD_SESSION: "1", CLAUDE_CODE_SESSION_ID: ID };
  const git = (...args) => assert.equal(spawnSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", ...args], { cwd: project }).status, 0);
  writeFileSync(join(project, "a.txt"), "a\n");
  git("init", "-q");
  git("add", "-A");
  git("commit", "-qm", "seed");
  const crc = (args, extra = {}, cwd = project) => {
    const merged = { ...env, ...extra };
    for (const key of Object.keys(merged)) if (merged[key] === undefined) delete merged[key];
    const run = spawnSync(process.execPath, [CRC, ...args], { cwd, env: merged, encoding: "utf8", timeout: 60_000 });
    return { code: run.status, all: run.stdout + run.stderr, out: run.stdout };
  };
  return { root, home, project, crc };
}

test("a whole loop runs on the Claude Code session id", (t) => {
  const f = claude(t);
  const ok = (args) => { const r = f.crc(args); assert.equal(r.code, 0, args.join(" ") + "\n" + r.all); return r.out; };
  const phase = (to, attest) => f.crc(["orchestrate", to, "--attest", JSON.stringify(attest)]);
  ok(["loop", "init", "--objective", "ship the greeting", "--criterion", "greeting exists"]);
  ok(["loop", "add-work-phase", "--id", "wp1", "--title", "Greeting", "--criterion", "c-1"]);
  assert.match(ok(["loop", "status"]), /next: crc orchestrate P\n?$/);
  assert.equal(f.crc(["loop", "finish"]).code, 1);
  ok(["orchestrate", "P"]);
  ok(["plan", "init", "greeting"]);
  const units = join(f.project, "devlog", "_plan");
  const unit = "devlog/_plan/" + readdirSync(units)[0];
  writeFileSync(join(f.project, unit, "000_plan.md"), "# Greeting\n\nAdd greeting.txt with one line. Verify with test -f greeting.txt.\n");

  const toA = { from: "P", to: "A", did: "wrote the plan", planUnit: unit, workPhaseId: "wp1" };
  const refused = phase("A", toA);
  assert.equal(refused.code, 1);
  assert.match(refused.all, /research/i);
  const accepted = phase("A", { ...toA, research: { size: "skip", reason: "adds one text file, no outside facts" } });
  assert.equal(accepted.code, 0, accepted.all);
  const audit = phase("B", { from: "A", to: "B", did: "audited the plan", auditOutput: "VERDICT: PASS", auditVerdict: "pass", workPhaseId: "wp1" });
  assert.equal(audit.code, 0, audit.all);
  writeFileSync(join(f.project, "greeting.txt"), "hello\n");
  const built = phase("C", { from: "B", to: "C", did: "added greeting.txt", workPhaseId: "wp1" });
  assert.equal(built.code, 0, built.all);
  const receipt = ok(["receipt", "test", "--", process.execPath, "-e", "require('fs').accessSync('greeting.txt')"]);
  const testReceiptPath = /[^\s"'`]+\.json/.exec(receipt)?.[0];
  assert.ok(testReceiptPath, receipt);
  const done = phase("D", { from: "C", to: "D", did: "checked the file", checkOutput: "exit 0", exitCode: 0, testReceiptPath, workPhaseId: "wp1" });
  assert.equal(done.code, 0, done.all);
  assert.equal(f.crc(["loop", "finish"]).code, 1, "an unmet criterion keeps the loop open");
  ok(["loop", "meet-criterion", "--id", "c-1", "--evidence", "greeting.txt exists, receipt exit 0"]);
  assert.match(ok(["loop", "finish"]), new RegExp("^LOOP DONE session=" + ID));
  assert.deepEqual(readdirSync(join(f.project, ".codexclaw", "sessions")), [ID + ".json"]);
});

test("without a session id nothing is guessed, and a plain terminal uses the cli key", (t) => {
  const f = claude(t);
  const plain = { CLAUDE_CODE_SESSION_ID: undefined };
  for (const args of [["loop", "status"], ["loop", "finish"], ["orchestrate", "P"]]) assert.equal(f.crc(args, plain).code, 1, args.join(" "));
  assert.equal(existsSync(join(f.project, ".codexclaw")), false);
  assert.equal(f.crc(["orchestrate", "P", "--session", "cli"], plain).code, 0);
  assert.match(f.crc(["loop", "status", "--session", "cli"], plain).out, /session=cli/);
});

test("another session's id is refused, also the reserved cli key", (t) => {
  const f = claude(t);
  for (const id of [OTHER, "cli"]) {
    const r = f.crc(["orchestrate", "P", "--session", id]);
    assert.equal(r.code, 1);
    assert.match(r.all, /is not this agent session \(Claude Code 4f277f4d/);
  }
  assert.equal(existsSync(join(f.project, ".codexclaw")), false);
});

test("a nested agent has to name its session, and then its commands work as printed", (t) => {
  const f = claude(t);
  const nested = { CURSOR_CONVERSATION_ID: OTHER };
  const r = f.crc(["orchestrate", "P"], nested);
  assert.equal(r.code, 1);
  assert.match(r.all, /Several host session ids are set/);
  assert.equal(f.crc(["orchestrate", "P", "--session", ID], nested).code, 0);
  assert.match(f.crc(["loop", "status", "--session", ID], nested).out, new RegExp("next: .*--session " + ID));
});

test("a subdirectory is sent to the top of the checkout, so state is not split", (t) => {
  const f = claude(t);
  const sub = join(f.project, "packages");
  mkdirSync(sub);
  const r = f.crc(["orchestrate", "P"], {}, sub);
  assert.equal(r.code, 1);
  assert.ok(r.all.includes('--cwd "' + f.project + '"'), r.all);
  assert.equal(existsSync(join(sub, ".codexclaw")), false);
  assert.equal(f.crc(["orchestrate", "P", "--cwd", f.project], {}, sub).code, 0);
});

test("the freeze handoff offers /goal to the user and names no Codex tool", (t) => {
  const f = claude(t);
  const probe = spawnSync(process.execPath, ["--input-type=module", "-e",
    "import { goalDirective } from " + JSON.stringify(new URL("../components/pabcd-state/dist/freeze.js", import.meta.url).href) + "; console.log(goalDirective(process.env));"],
  { encoding: "utf8", env: { PATH: process.env.PATH, HOME: f.home, CLAUDE_CODE_SESSION_ID: ID } });
  assert.match(probe.stdout, /\/goal <objective>/);
  assert.doesNotMatch(probe.stdout, /create_goal|get_goal/);
});

test("every alias of the CLI runs it, so a failing command cannot look successful", (t) => {
  const f = claude(t);
  for (const alias of ["../../../bin/crc.mjs", "../../../bin/cxc.mjs", "../../../bin/codexclaw.mjs", "../../../bin/cursorclaw.mjs",
    "../bin/crc.mjs", "../bin/cxc.mjs", "../bin/cursorclaw.mjs"]) {
    const run = spawnSync(process.execPath, [fileURLToPath(new URL(alias, import.meta.url)), "loop", "finish"],
      { cwd: f.project, encoding: "utf8", env: { PATH: process.env.PATH, HOME: f.home, CLAUDE_CODE_SESSION_ID: ID } });
    assert.equal(run.status, 1, alias);
    assert.match(run.stdout, /^LOOP NOT DONE/, alias);
  }
});
