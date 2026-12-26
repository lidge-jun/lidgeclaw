// The skill tree that Codex, Claude Code, Cursor and ZCode share, and the plugins around it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkCommandNames, checkSkillNames, checkSkillText, NAMES_FILE } from "../scripts/skill-hosts.mjs";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

function miniature(t) {
  const root = mkdtempSync(join(tmpdir(), "crc-skill-hosts-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const skills = join(root, "plugins", "shared", "skills");
  mkdirSync(join(skills, "loop"), { recursive: true });
  mkdirSync(join(skills, "dev", "references"), { recursive: true });
  writeFileSync(join(skills, "loop", "SKILL.md"), "---\nname: cxc-loop\n---\nText\n");
  writeFileSync(join(skills, "dev", "SKILL.md"), "---\nname: cxc-dev\n---\nText\n");
  writeFileSync(join(skills, "dev", "references", "host-map.md"), "# Host map\n");
  writeFileSync(join(root, NAMES_FILE), JSON.stringify({ upstream: "abc", names: { dev: "cxc-dev", loop: "cxc-loop" } }));
  writeFileSync(join(root, "UPSTREAM.lock"), "upstream-codexclaw=abc\n");
  for (const plugin of ["cursorclaw", "zclaw", "claudeclaw"]) {
    mkdirSync(join(root, "plugins", plugin, "skills"), { recursive: true });
    for (const skill of ["loop", "dev"]) symlinkSync("../../shared/skills/" + skill, join(root, "plugins", plugin, "skills", skill), "dir");
  }
  return { root, skills, write: (path, text) => writeFileSync(join(skills, path), text) };
}

test("the shipped skills carry the upstream names, resolve their links and translate Codex tools", () => {
  assert.deepEqual(checkSkillNames(ROOT).violations, []);
  assert.deepEqual(checkCommandNames(ROOT).violations, []);
  assert.deepEqual(checkSkillText(ROOT).violations, []);
});

test("a changed name, an unknown skill, a missing link and a stale pin are reported", (t) => {
  const f = miniature(t);
  assert.deepEqual(checkSkillNames(f.root).violations, []);
  f.write("loop/SKILL.md", "---\nname: loop\n---\n");
  assert.match(checkSkillNames(f.root).violations.join(), /skill loop has name loop, upstream has cxc-loop/);
  f.write("loop/SKILL.md", "---\nname: cxc-loop\n---\n");
  mkdirSync(join(f.skills, "extra"));
  f.write("extra/SKILL.md", "---\nname: extra\n---\n");
  assert.match(checkSkillNames(f.root).violations.join(), /no upstream twin.*extra/);
  rmSync(join(f.skills, "extra"), { recursive: true });
  rmSync(join(f.root, "plugins", "claudeclaw", "skills", "loop"));
  assert.match(checkSkillNames(f.root).violations.join(), /plugins\/claudeclaw\/skills\/loop does not link/);
  writeFileSync(join(f.root, "UPSTREAM.lock"), "upstream-codexclaw=def\n");
  assert.match(checkSkillNames(f.root).violations.join(), /pinned to abc but UPSTREAM.lock says def/);
});

test("a dead link, an untranslated Codex tool and the Codex CLI name are reported", (t) => {
  const f = miniature(t);
  const problems = (text) => { f.write("loop/SKILL.md", "---\nname: cxc-loop\n---\n" + text); return checkSkillText(f.root).violations.join("\n"); };
  assert.equal(problems("See [dev](../dev/SKILL.md#x), [web](https://example.org) and `[a](b)`.\n"), "");
  assert.match(problems("[gone](references/gone.md)\n"), /links to a missing file/);
  assert.match(problems("Call `create_goal`.\n"), /Codex-only tool/);
  assert.equal(problems("Call `create_goal`, see [Host map](../dev/references/host-map.md).\n"), "");
  assert.match(problems("Run `cxc loop status`.\n"), /names the Codex CLI/);
});

test("no host plugin registers a hook or ships a bridge", () => {
  for (const [plugin, manifest] of [["claudeclaw", ".claude-plugin"], ["zclaw", ".zcode-plugin"], ["cursorclaw", ".cursor-plugin"]]) {
    const dir = join(ROOT, "plugins", plugin);
    const { hooks = {} } = JSON.parse(readFileSync(join(dir, manifest, "plugin.json"), "utf8"));
    assert.deepEqual(hooks, {}, plugin);
    assert.equal(existsSync(join(dir, "hooks")), false, plugin);
    const names = readdirSync(dir, { recursive: true }).map(String).filter((name) => !name.includes("node_modules"));
    assert.deepEqual(names.filter((name) => /(bridge\.mjs|hooks\.json)$/.test(name)), [], plugin);
  }
  assert.equal(existsSync(join(ROOT, ".cursor", "hooks.json")), false);
});

test("claudeclaw links agents and commands as folders, and every file there is a real one", () => {
  for (const folder of ["agents", "commands"]) {
    assert.equal(lstatSync(join(ROOT, "plugins", "claudeclaw", folder)).isSymbolicLink(), true, folder);
    for (const name of readdirSync(join(ROOT, "plugins", "shared", folder))) {
      const text = readFileSync(join(ROOT, "plugins", "shared", folder, name), "utf8");
      assert.match(text, new RegExp("^---\\nname: " + name.replace(/\.md$/, "") + "\\ndescription: "), folder + "/" + name);
    }
  }
});

test("one version for the three plugins and their marketplaces", () => {
  const read = (path) => JSON.parse(readFileSync(join(ROOT, path), "utf8"));
  const versions = ["claude", "cursor", "zcode"].flatMap((host) => {
    const plugin = { claude: "claudeclaw", cursor: "cursorclaw", zcode: "zclaw" }[host];
    return [read("plugins/" + plugin + "/." + host + "-plugin/plugin.json").version, read("." + host + "-plugin/marketplace.json").plugins[0].version];
  });
  assert.deepEqual([...new Set([...versions, read("package.json").version])], [versions[0]]);
});

test("a command with the folder or the name of a skill is reported, also through links", (t) => {
  const f = miniature(t);
  const shared = join(f.root, "plugins", "shared", "commands");
  mkdirSync(shared);
  symlinkSync("../shared/commands", join(f.root, "plugins", "claudeclaw", "commands"), "dir");
  mkdirSync(join(f.root, "plugins", "zclaw", "commands"));
  writeFileSync(join(shared, "map.md"), "---\nname: map\n---\n");
  assert.deepEqual(checkCommandNames(f.root).violations, []);
  writeFileSync(join(shared, "loop.md"), "Text\n");
  writeFileSync(join(shared, "other.md"), "---\nname: cxc-dev\n---\n");
  symlinkSync("../../shared/commands/loop.md", join(f.root, "plugins", "zclaw", "commands", "loop.md"));
  assert.deepEqual(checkCommandNames(f.root).violations, [
    "plugins/zclaw/commands/loop.md has the name of the skill cxc-loop (skills/loop)",
    "plugins/claudeclaw/commands/loop.md has the name of the skill cxc-loop (skills/loop)",
    "plugins/claudeclaw/commands/other.md has the name of the skill cxc-dev (skills/dev)",
  ]);
});
