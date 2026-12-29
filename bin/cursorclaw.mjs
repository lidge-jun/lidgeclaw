#!/usr/bin/env node
/**
 * cursorclaw CLI entry.
 *
 * Commands:
 *   cursorclaw enable              activate declared codex feature flags (config-guard)
 *   cursorclaw uninstall|disable   revert flags cursorclaw enabled (config-guard)
 *   cursorclaw status              show declared feature-flag state (config-guard)
 *   cursorclaw doctor              run plugin health checks (crc-ops)
 *   cursorclaw reset               remove scoped .codexclaw state/generated files (crc-ops)
 *   cursorclaw orchestrate         drive IPABCD state with agent-gated attest evidence
 *   cursorclaw freeze              freeze the interview plan + surface the goal-activation handoff
 *   cursorclaw metric              record/show objective metrics for emergence-harness loops
 *   cursorclaw divergence          record divergence mode + candidate archive state
 *   cursorclaw loop                full project-local goalplan verb set
 *   cursorclaw goalplan            (deprecated alias for loop)
 *   cursorclaw serve               run the bridge server (GUI static + API + messenger bots)
 *   cursorclaw service             install/uninstall/status the serve daemon (launchd)
 *   cursorclaw gui                 launch the cursorclaw web dashboard
*   cursorclaw subagents           read/write per-role subagent model+prompt config
 *   cursorclaw map                 generate a ranked repo map (repo-map skill, python3)
 *   cursorclaw provider            show read-only opencodex (ocx) provider status
 *   cursorclaw chat search         read-only recall search over ~/.cursor rollouts (recall)
 *   cursorclaw memory search       read-only search over ~/.cursor memories (recall)
 *   cursorclaw skill search|show   remote dormant-skill search over cli-jaw-skills/hermes/clawhub/gh (skill-search)
 *
 * This file is a thin delegator over compiled component CLIs; provider detection is
 * read-only and does not toggle or ensure opencodex.
 */
import { spawnSync } from "node:child_process";
import { delimiter, dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { buildProblem } from "../plugins/cursorclaw/components/build-id.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const configGuardCli = join(
  here,
  "..",
  "plugins",
  "cursorclaw",
  "components",
  "config-guard",
  "dist",
  "cli.js",
);

const cxcOpsCli = join(
  here,
  "..",
  "plugins",
  "cursorclaw",
  "components",
  "cxc-ops",
  "dist",
  "cli.js",
);

const pabcdStateCli = join(
  here,
  "..",
  "plugins",
  "cursorclaw",
  "components",
  "pabcd-state",
  "dist",
  "cli.js",
);

const subagentConfigCli = join(
  here,
  "..",
  "plugins",
  "cursorclaw",
  "components",
  "subagent-config",
  "dist",
  "cli.js",
);

const recallCli = join(
  here,
  "..",
  "plugins",
  "cursorclaw",
  "components",
  "recall",
  "dist",
  "cli.js",
);

const providerBridgeCli = join(
  here,
  "..",
  "plugins",
  "cursorclaw",
  "components",
  "provider-bridge",
  "dist",
  "cli.js",
);

const messengerBridgeCli = join(
  here,
  "..",
  "plugins",
  "cursorclaw",
  "components",
  "messenger-bridge",
  "dist",
  "cli.js",
);

const skillSearchCli = join(
  here,
  "..",
  "plugins",
  "cursorclaw",
  "components",
  "skill-search",
  "dist",
  "cli.js",
);

/**
 * Windows spawn helpers, inlined.
 *
 * bin/cursorclaw.mjs is plain ESM with no build step, so it cannot import the TS
 * win-exec module the components use; it carries the same three rules here.
 *
 *  1. npm-installed CLIs are .cmd shims, and Node refuses shell-less .cmd spawns
 *     after the CVE-2024-27980 hardening (measured here as EINVAL, not ENOENT).
 *  2. A bare command name skips PATHEXT resolution, so spawnSync("npm") ENOENTs
 *     even with npm.cmd on PATH.
 *  3. shell:true is NOT the fix: Node does not escape cmd metacharacters there,
 *     and guiDir can contain spaces or an ampersand.
 */

/** Case-insensitive env lookup: a child can arrive with Path, PATH, or both. */
export function envValue(env, name) {
  const direct = env[name];
  if (direct !== undefined) return direct;
  const lower = name.toLowerCase();
  for (const key of Object.keys(env)) {
    if (key.toLowerCase() === lower) return env[key];
  }
  return undefined;
}

const DEFAULT_PATHEXT = ".COM;.EXE;.BAT;.CMD";

/** Resolve command against PATH x PATHEXT. Returns the input when nothing matches. */
export function resolveWindowsCommand(command, env) {
  if (command.includes("/") || command.includes("\\") || isAbsolute(command)) return command;
  const exts = (envValue(env, "PATHEXT") ?? DEFAULT_PATHEXT).split(";").filter((e) => e.length > 0);
  const dirs = (envValue(env, "PATH") ?? "").split(delimiter).filter((d) => d.length > 0);
  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = join(dir, command + ext);
      if (existsSync(candidate)) return candidate;
      // Case-sensitive filesystems (WSL, Linux CI): PATHEXT spells ".EXE" but
      // real shims are "npm.cmd" / "gh.exe", so retry the lowercased extension
      // before giving up. On win32 this second stat is a no-op hit anyway.
      const lowered = join(dir, command + ext.toLowerCase());
      if (existsSync(lowered)) return lowered;
    }
  }
  return command;
}

/** cross-spawn's escaping: double backslashes before quotes, quote, then caret. */
function escapeCmdArg(arg) {
  let out = arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, "$1$1");
  out = `"${out}"`;
  return out.replace(/[()%!^"<>&|;, ]/g, "^$&");
}

function escapeCmdCommand(command) {
  return command.replace(/[()%!^"<>&|;, ]/g, "^$&");
}

/**
 * Build the spawn shape for command. POSIX is a passthrough; win32 resolves
 * PATHEXT and routes only .cmd/.bat through cmd.exe.
 */
export function commandInvocation(command, args, platform = process.platform, env = process.env) {
  if (platform !== "win32") return { file: command, args: [...args], options: {} };
  const resolved = resolveWindowsCommand(command, env);
  if (!/\.(cmd|bat)$/i.test(resolved)) return { file: resolved, args: [...args], options: {} };
  const line = [escapeCmdCommand(resolved), ...args.map(escapeCmdArg)].join(" ");
  return {
    file: envValue(env, "ComSpec") ?? "cmd.exe",
    args: ["/d", "/s", "/c", `"${line}"`],
    options: { windowsVerbatimArguments: true },
  };
}

/** Start a compiled component, unless the build does not belong to the sources. */
function spawnCompiled(argv) {
  const problem = buildProblem();
  if (problem) {
    console.error("crc: " + problem);
    process.exit(1);
  }
  return spawnSync(process.execPath, argv, { stdio: "inherit" });
}

/**
 * Delegate to the compiled config-guard CLI; returns its exit code.
 * Takes an ARRAY: `config set <key> <value>` has to keep its arguments.
 */
function runConfigGuard(args) {
  const res = spawnCompiled([configGuardCli, ...args]);
  return typeof res.status === "number" ? res.status : 1;
}

/** Delegate to the compiled cxc-ops CLI (doctor/reset); returns its exit code. */
function runCxcOps(args) {
  const res = spawnCompiled([cxcOpsCli, ...args]);
  return typeof res.status === "number" ? res.status : 1;
}

/** Delegate to the compiled pabcd-state CLI. argv: [kind, ...rest]. */
function runPabcdState(args) {
  const res = spawnCompiled([pabcdStateCli, ...args]);
  return typeof res.status === "number" ? res.status : 1;
}

/** Delegate to the compiled subagent-config CLI. argv: ["subagents", ...rest]. */
function runSubagents(args) {
  const dispatch = args[1] === "dispatch";
  const entry = dispatch ? subagentConfigCli.replace(/cli\.js$/, "fallback-dispatch-cli.js") : subagentConfigCli;
  const res = spawnCompiled([entry, ...(dispatch ? args.slice(2) : args)]);
  return typeof res.status === "number" ? res.status : 1;
}

/** Delegate to the compiled recall CLI. argv: [kind, "search", ...rest], kind ∈ chat|memory. */
function runRecall(args) {
  const res = spawnCompiled([recallCli, ...args]);
  return typeof res.status === "number" ? res.status : 1;
}

/** Delegate to the compiled skill-search CLI. argv: ["search"|"show", ...rest]. */
function runSkillSearch(args) {
  const res = spawnCompiled([skillSearchCli, ...args]);
  return typeof res.status === "number" ? res.status : 1;
}

/** Delegate to the compiled messenger-bridge CLI. argv: ["serve", ...rest]. */
function runMessengerBridge(args) {
  const res = spawnCompiled([messengerBridgeCli, ...args]);
  return typeof res.status === "number" ? res.status : 1;
}

/** Delegate to the compiled bg-wake CLI (background task registry). */
function runBgWake(args) {
  // providerBridgeCli ends in .../components/provider-bridge/dist/cli.js, so two levels
  // up is components/. One was missing here and every root "crc bg" call failed to spawn.
  const cli = join(dirname(providerBridgeCli), "..", "..", "bg-wake", "dist", "cli.js");
  const res = spawnCompiled([cli, ...args]);
  return res.status ?? 1;
}

/** Delegate to the compiled provider-bridge CLI in detect mode (read-only status). */
function runProvider(args) {
  const res = spawnCompiled([providerBridgeCli, "detect", ...args]);
  return typeof res.status === "number" ? res.status : 1;
}

const TOP_LEVEL_HELP = [
  "crc — cursorclaw operator CLI",
  "",
  "Usage:",
  "  crc <command> [args]",
  "  crc --help",
  "",
  "Core:",
  "  enable                         activate declared Cursorclaw feature flags",
  "  disable | uninstall            revert flags cursorclaw enabled when safe",
  "  status                         show declared feature-flag state",
  "  doctor                         run plugin health checks",
  "  reset                          remove scoped .codexclaw state/generated files",
  "  lint | correct                 zero-dep discipline lint, shrink-only ratchets & /correct fixtures",
  "",
  "PABCD / loop:",
  "  session current|bind           verify native identity or recover missing FSM state",
  "  orchestrate <verb>             drive IPABCD state (try: crc orchestrate --help)",
  "  freeze                         freeze the interview plan and show goal handoff",
  "  loop <verb>                     manage the full project-local goalplan verb set",
  "  loop status | loop finish       where the loop stands and what is next / is it complete",
  "  goalplan <verb>                 deprecated alias for loop <verb>",
  "  plan init <slug> [--phases N]   scaffold a plan unit under the resolved devlog (crc devlog path)",
  "  state path|sync|migrate         where durable state lives; sync/migrate the external root",
  "  devlog path                     print the resolved devlog directory",
  "  receipt test -- <command>       produce the test receipt a bound C>D requires",
  "  scan record|show                record interview coverage and contradiction scans",
  "  metric                         record/show objective metrics",
  "  divergence                     record divergence mode and candidate archive state",
  "",
  "Workspace intelligence:",
  "  map [dir]                      generate a ranked repo structure map",
  "  chat search \"query\"             search Codex chat history",
  "  memory search \"query\"           search Codex memories",
  "  skill search|show              search and display dormant skills",
  "",
  "Operations:",
  "  subagents                      read/write per-role subagent model+prompt config",
  "  provider                       show read-only opencodex provider status",
  "  pr-wait <pr>                   wait for PR checks/readiness/change via gh (head-bound)",
  "  bg run|list|get|cancel|drain   background tasks; drain collects this session's results",
  "  serve                          run the bridge server",
  "  service                        install/uninstall/status the serve daemon",
  "  gui                            launch the web dashboard",
  "",
  "Agent notes:",
  "  Inside Claude Code, Cursor or Codex omit --session; PABCD commands take the session from the host.",
  "  In a plain terminal pass --session cli to a PABCD command.",
  "  Every --attest object names the edge it advances: {\"from\":\"<phase>\",\"to\":\"<phase>\",\"did\":\"...\"}",
  "  plus that edge's keys. Run crc orchestrate --help for the per-edge examples.",
  "  Use --json only on subcommands that document it, such as orchestrate status --json.",
  "  Every command takes --help or -h, prints its usage and changes nothing.",
].join("\n");

function renderTopLevelHelp() {
  return TOP_LEVEL_HELP;
}

function renderUnknownTopLevelCommand(cmd) {
  return `cursorclaw: unknown command '${cmd}'\nRun \`crc --help\` for usage.`;
}

/**
 * Pick the interpreter command for the vendored repo-map script (bootstrap ladder).
 *
 * Rungs, highest priority first (SOT: pabcd repo-map-capability.md packaging note):
 *   0. `--help`/`-h` anywhere in args -> bare python3 (dep-free help contract).
 *   1. CODEXCLAW_PYTHON env override -> that interpreter, verbatim.
 *   2. `uv` on PATH -> `uv run --with-requirements <reqs> python -B script ...`
 *      (deps resolve into uv's own rebuildable cache; no venv to manage).
 *   3. existing venv at $CODEXCLAW_HOME|~/.codexclaw/venvs/repomap -> its python.
 *      The venv is only auto-created when CODEXCLAW_MAP_BOOTSTRAP=1 (opt-in network).
 *   4. bare python3 -> repomap.py itself degrades to an exit-3 install hint.
 *
 * Pure helper (no spawning) so packaging tests can assert the ladder offline.
 */
export function selectRepoMapCommand(args, env, deps, platform = process.platform) {
  const { scriptPath, reqsPath, venvPython, hasUv, hasVenv } = deps;
  const wantsHelp = args.some((a) => a === "--help" || a === "-h");
  if (!wantsHelp && env.CODEXCLAW_PYTHON && env.CODEXCLAW_PYTHON.trim()) {
    return { cmd: env.CODEXCLAW_PYTHON, args: ["-B", scriptPath, ...args] };
  }
  if (!wantsHelp && hasUv) {
    return {
      cmd: "uv",
      args: ["run", "--quiet", "--with-requirements", reqsPath, "python", "-B", scriptPath, ...args],
    };
  }
  if (!wantsHelp && hasVenv) {
    return { cmd: venvPython, args: ["-B", scriptPath, ...args] };
  }
  // On Windows, bare "python3" resolves to the Microsoft Store stub at
  // %LOCALAPPDATA%\Microsoft\WindowsApps\python3.exe - a real executable that
  // exits 9009 without running Python, so it is not even an ENOENT. The py
  // launcher ships with every python.org install at C:\Windows\py.exe.
  if (platform === "win32" && !(env.CODEXCLAW_PYTHON && env.CODEXCLAW_PYTHON.trim())) {
    return { cmd: "py", args: ["-3", "-B", scriptPath, ...args] };
  }
  return { cmd: env.CODEXCLAW_PYTHON || "python3", args: ["-B", scriptPath, ...args] };
}

/**
 * Locate the user-level rebuildable repomap venv (philosophy derived-cache rule).
 *
 * Windows venvs put the interpreter at Scripts\python.exe, never bin/python3. With
 * the POSIX-only path, hasVenv was always false on Windows, so every
 * CODEXCLAW_MAP_BOOTSTRAP=1 run created a venv, failed to find its pip, and
 * rmSync'd the venv it had just built.
 *
 * platform is a parameter so the packaging test can assert both shapes from one OS.
 */
export function repoMapVenvPython(env, home, platform = process.platform) {
  const base = env.CODEXCLAW_HOME && env.CODEXCLAW_HOME.trim() !== "" ? env.CODEXCLAW_HOME : join(home, ".codexclaw");
  return platform === "win32"
    ? join(base, "venvs", "repomap", "Scripts", "python.exe")
    : join(base, "venvs", "repomap", "bin", "python3");
}

/** Run the vendored repo-map Python script (skill-owned, no dist build). argv: [...rest]. */
function runRepoMap(args) {
  const scriptsDir = join(here, "..", "plugins", "cursorclaw", "skills", "repo-map", "scripts");
  const scriptPath = join(scriptsDir, "repomap.py");
  const reqsPath = join(scriptsDir, "requirements.txt");
  const venvPython = repoMapVenvPython(process.env, homedir());
  let hasVenv = existsSync(venvPython);

  // Opt-in one-time venv bootstrap (network): CODEXCLAW_MAP_BOOTSTRAP=1.
  const help = args.some((a) => a === "--help" || a === "-h");
  if (!help && !hasVenv && process.env.CODEXCLAW_MAP_BOOTSTRAP === "1" && !process.env.CODEXCLAW_PYTHON) {
    const venvDir = dirname(dirname(venvPython));
    console.error(`cursorclaw map: bootstrapping venv at ${venvDir} (one-time)...`);
    // Same Store-stub reason as the ladder below: bare python3 exits 9009 here.
    const bootstrapBin = process.platform === "win32" ? "py" : "python3";
    const bootstrapArgs =
      process.platform === "win32" ? ["-3", "-m", "venv", venvDir] : ["-m", "venv", venvDir];
    const mk = spawnSync(bootstrapBin, bootstrapArgs, { stdio: "inherit" });
    if (mk.status === 0) {
      const pip = spawnSync(venvPython, ["-m", "pip", "install", "-q", "-r", reqsPath], { stdio: "inherit" });
      hasVenv = pip.status === 0;
      if (!hasVenv) {
        console.error("cursorclaw map: venv bootstrap failed; falling back.");
        rmSync(venvDir, { recursive: true, force: true });
      }
    }
  }

  const uvRes = help ? null : spawnSync("uv", ["--version"], { stdio: "ignore" });
  const hasUv = uvRes !== null && !uvRes.error && uvRes.status === 0;
  const sel = selectRepoMapCommand(args, process.env, { scriptPath, reqsPath, venvPython, hasUv, hasVenv });
  const inv = commandInvocation(sel.cmd, sel.args);
  const res = spawnSync(inv.file, inv.args, { stdio: "inherit", ...inv.options });
  // 9009 is cmd.exe's "command not recognized" and the Store stub's exit code;
  // 127 is the POSIX equivalent. Neither sets res.error, so the ENOENT-only guard
  // let "crc map" exit silently with no diagnostic at all.
  const notFound =
    (res.error && res.error.code === "ENOENT") || res.status === 9009 || res.status === 127;
  if (notFound) {
    console.error(
      `cursorclaw map: ${sel.cmd} could not be run (exit ${res.status ?? "spawn error"}).` +
        (process.platform === "win32"
          ? " Install Python 3.9+ from python.org (the Microsoft Store alias exits 9009 without running), or set CODEXCLAW_PYTHON."
          : " Install Python 3.9+ or set CODEXCLAW_PYTHON."),
    );
    return 1;
  }
  return typeof res.status === "number" ? res.status : 1;
}

// Only dispatch when executed directly; the ladder helpers are importable for tests.
// Compare via realpath: npm global installs and the plugin cache reach this file
// through symlinks, so a plain resolve() comparison misses real CLI runs.
function realOrSelf(p) {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
}
const isMain = Boolean(
  process.argv[1] &&
    realOrSelf(fileURLToPath(import.meta.url)) === realOrSelf(resolve(process.argv[1])),
);
const cmd = process.argv[2] ?? "help";
if (isMain) switch (cmd) {
  case "help":
  case "--help":
  case "-h":
    console.log(renderTopLevelHelp());
    process.exit(0);
    break;
  // #47: `crc --version` was an unknown command, so the only way to learn which
  // payload was live was to read the cache directory name.
  case "version":
  case "--version":
  case "-v": {
    try {
      const manifestPath = join(here, "..", "plugins", "cursorclaw", ".cursor-plugin", "plugin.json");
      console.log(JSON.parse(readFileSync(manifestPath, "utf8")).version ?? "unknown");
      process.exit(0);
    } catch (err) {
      console.error(`crc --version: could not read the plugin manifest (${err.code ?? err.message})`);
      process.exit(1);
    }
    break;
  }
  case "enable":
    process.exit(runConfigGuard(["enable", ...process.argv.slice(3)]));
    break;
  case "uninstall":
  case "disable":
    // The verb is rewritten to `disable`, then the REST of argv is appended.
    // Forwarding slice(2) verbatim would send a raw `uninstall` token, which
    // config-guard main() has no case for: it would hit the switch default and
    // print a usage error instead of disabling.
    process.exit(runConfigGuard(["disable", ...process.argv.slice(3)]));
    break;
  case "status":
    process.exit(runConfigGuard(["status", ...process.argv.slice(3)]));
    break;
  case "config":
    // The managed ~/.cursor/config.toml keys are owned by config-guard.
    process.exit(runConfigGuard(process.argv.slice(2)));
    break;
  case "doctor":
  case "reset":
    process.exit(runCxcOps(process.argv.slice(2)));
    break;
  case "session":
  case "orchestrate":
    // pabcd-state CLI expects argv as [kind, ...rest]; kind === "orchestrate".
    process.exit(runPabcdState(process.argv.slice(2)));
    break;
  case "freeze":
    // pabcd-state CLI expects argv as [kind, ...rest]; kind === "freeze".
    // Surfaces the goal-activation handoff (GOAL_ACTIVATION_DIRECTIVE) to the
    // operator/main session when the interview is ready; cursorclaw never writes
    // the goal DB itself.
    process.exit(runPabcdState(process.argv.slice(2)));
    break;
  case "metric":
    // pabcd-state CLI expects argv as [kind, ...rest]; kind === "metric".
    process.exit(runPabcdState(process.argv.slice(2)));
    break;
  case "divergence":
    // pabcd-state CLI expects argv as [kind, ...rest]; kind === "divergence".
    process.exit(runPabcdState(process.argv.slice(2)));
    break;
  case "loop":
  case "goalplan":
    // pabcd-state CLI expects argv as [kind, ...rest]; kind === "loop" or "goalplan".
    // Full project-local goalplan verb set; never writes the host goal DB.
    process.exit(runPabcdState(process.argv.slice(2)));
    break;
  case "plan":
    // pabcd-state CLI expects argv as [kind, ...rest]; kind === "plan".
    // Scaffolds devlog/_plan/YYMMDD_slug/ for the P>A plan-artifact gate (260714 wp2).
    process.exit(runPabcdState(process.argv.slice(2)));
    break;
  case "state":
  case "devlog":
    // pabcd-state CLI expects argv as [kind, ...rest]; kind === "state" or "devlog".
    // Resolved durable state root: path / sync / migrate (261020 external state root).
    process.exit(runPabcdState(process.argv.slice(2)));
    break;
  case "release":
    // pabcd-state CLI expects argv as [kind, ...rest]; kind === "release".
    // Release-candidate manifest producer + fail-closed verifier (260815 wp3).
    process.exit(runPabcdState(process.argv.slice(2)));
    break;
  case "receipt":
    // pabcd-state CLI expects argv as [kind, ...rest]; kind === "receipt".
    // Runs a command and records the observed exit for the C>D gate (075).
    process.exit(runPabcdState(process.argv.slice(2)));
    break;
  case "scan":
    // pabcd-state CLI expects argv as [kind, ...rest]; kind === "scan".
    // Records an interview contradiction-scan round (H4, 260724): ledger event +
    // tracker counters, so the I->P readiness gate is passable without override.
    process.exit(runPabcdState(process.argv.slice(2)));
    break;
  case "serve":
  case "service":
    // messenger-bridge CLI expects argv as ["serve"|"service", ...rest].
    process.exit(runMessengerBridge(process.argv.slice(2)));
    break;
  case "gui": {
    const guiArgs = process.argv.slice(3);
    if (guiArgs.length > 0) {
      const help = guiArgs.some((a) => a === "--help" || a === "-h");
      if (!help) console.error("cursorclaw gui: unexpected argument '" + guiArgs[0] + "'");
      console.log("Usage: crc gui\n  Starts the local dashboard with Vite. It takes no flags.");
      process.exit(help ? 0 : 1);
    }
    const guiDir = join(here, "..", "plugins", "cursorclaw", "gui");
    // npm workspaces hoist deps to the repo root, so check either location.
    const guiVite = join(guiDir, "node_modules", "vite");
    const rootVite = join(here, "..", "node_modules", "vite");
    if (!existsSync(guiVite) && !existsSync(rootVite)) {
      // Name the real directory rather than a POSIX-looking relative path.
      console.log(`cursorclaw gui: dependencies not installed. Run \`npm install\` in ${guiDir} first.`);
      process.exit(1);
    }
    console.log("cursorclaw gui: starting the dashboard (Vite will print the local URL)...");
    // npm on PATH is a .cmd shim Node refuses to exec shell-less, and a bare "npm"
    // skips PATHEXT, so this ENOENTs on Windows even though npm works in the same
    // shell. shell:true is NOT the fix - guiDir may contain spaces and Node does
    // not escape cmd metacharacters under shell:true.
    const inv = commandInvocation("npm", ["run", "dev"]);
    const res = spawnSync(inv.file, inv.args, { cwd: guiDir, stdio: "inherit", ...inv.options });
    if (res.error) {
      const hint =
        res.error.code === "ENOENT"
          ? "npm was not found on PATH; install Node.js/npm and retry"
          : `npm could not be launched: ${res.error.message}`;
      console.error(`cursorclaw gui: ${hint}`);
      process.exit(1);
    }
    process.exit(typeof res.status === "number" ? res.status : 1);
    break;
  }
  case "chat":
  case "memory":
    // recall CLI expects argv as [kind, "search", ...rest]; read-only over ~/.cursor.
    process.exit(runRecall(process.argv.slice(2)));
    break;
  case "skill":
    // skill-search CLI: remote dormant-skill search/show (jaw/hermes/clawhub/gh).
    process.exit(runSkillSearch(process.argv.slice(3)));
    break;
  case "subagents":
    process.exit(runSubagents(process.argv.slice(2)));
    break;
  case "map":
    // repo-map skill script (vendored RepoMapper); stateless one-shot, degrades to
    // an install hint when Python deps are missing.
    process.exit(runRepoMap(process.argv.slice(3)));
    break;
  case "lint": {
    const { runLintCli } = await import("../plugins/cursorclaw/scripts/lint-discipline.mjs");
    process.exit(runLintCli(process.argv.slice(3)));
    break;
  }
  case "correct": {
    const { runCorrectCli } = await import("../plugins/cursorclaw/scripts/check-corrections.mjs");
    process.exit(runCorrectCli(process.argv.slice(3)));
    break;
  }
  case "pr-wait": {
    const { runPrWaitCli } = await import("../plugins/cursorclaw/scripts/pr-wait.mjs");
    process.exit(await runPrWaitCli(process.argv.slice(3)));
    break;
  }
  case "provider":
    process.exit(runProvider(process.argv.slice(3)));
    break;
  case "bg":
    process.exit(runBgWake(process.argv.slice(3)));
    break;
  default:
    console.error(renderUnknownTopLevelCommand(cmd));
    process.exit(1);
}
