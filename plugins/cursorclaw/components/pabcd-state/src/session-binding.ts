import { lstatSync, readdirSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { quotePath } from "./cwd-flag.ts";
import { readGitInfo } from "./state-root.ts";

const nodeRequire = createRequire(import.meta.url);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Native protocol SessionSource + state::extract::enum_to_string: unit
// variants are lowercase strings; custom/internal/subagent are JSON objects.
const ROOT_SOURCES = new Set(["cli", "vscode", "exec", "mcp"]);

/** dbPath is null for a host that has no thread database. source names the variable used. */
export type NativeSessionResult =
  | { ok: true; sessionId: string; cwd: string; dbPath: string | null; source: string }
  | { ok: false; error: string };

export interface HostSession {
  variable: "CODEX_THREAD_ID" | "CLAUDE_CODE_SESSION_ID" | "CURSOR_CONVERSATION_ID";
  label: string;
  id: string;
}

/**
 * Variables a host sets by itself for a shell command its agent runs. No hook is involved.
 *  - Codex: CODEX_THREAD_ID, checked against the thread database.
 *  - Claude Code: CLAUDE_CODE_SESSION_ID (documented; the same id in a subagent).
 *  - Cursor: CURSOR_CONVERSATION_ID, set on every shell call.
 * CURSORCLAW_SESSION_ID is not read: only the former sessionStart hook exported it.
 */
const HOSTS: ReadonlyArray<Pick<HostSession, "variable" | "label">> = [
  { variable: "CODEX_THREAD_ID", label: "Codex" },
  { variable: "CLAUDE_CODE_SESSION_ID", label: "Claude Code" },
  { variable: "CURSOR_CONVERSATION_ID", label: "Cursor" },
];
const CURSOR_ID = /^[A-Za-z0-9._-]{1,128}$/;

/** Every host id in this environment. Empty in a plain terminal, several in a nested agent. */
export function hostSessions(env: NodeJS.ProcessEnv = process.env): HostSession[] {
  return HOSTS.flatMap((host) => {
    const id = env[host.variable];
    return id === undefined ? [] : [{ ...host, id }];
  });
}

/** The refusal for a nested agent. The advice depends on whether the command takes --session. */
export function severalSessions(present: HostSession[], advice: string): string {
  return "Several host session ids are set (" + present.map((h) => h.variable + "=" + h.id).join(", ") + "). " + advice + " Nothing was written.";
}

/** True when a printed command needs no --session because exactly one host names the session. */
export function hostSuppliesSession(env: NodeJS.ProcessEnv = process.env): boolean {
  return hostSessions(env).length === 1;
}

/**
 * Canonical absolute path. JS `realpathSync` THROWS on the Windows
 * extended-length prefix that Codex stores in the native thread DB:
 * `realpathSync("\\\\?\\C:\\...")` fails with
 * `EISDIR: illegal operation on a directory, lstat 'C:'` because it parses the
 * prefix as a path segment. `realpathSync.native` resolves that shape. Measured on
 * a Windows desktop install: 159 of 159 `threads.cwd` rows carried the prefix, so
 * this is the normal shape, not an edge case (#134). Native additionally expands
 * 8.3 short names, which is why `session-source.ts` already keeps its own copy of
 * this helper.
 *
 * Deliberately private and duplicated rather than shared: `session-source.ts`
 * does not export its copy, and `worktree-guard.ts` `canonicalize()` must NOT be
 * reused here because it walks a missing path up to its nearest existing ancestor
 * and RETURNS a string instead of throwing, which would silently reclassify a
 * missing cwd as a mismatch and break the fail-closed contract below.
 */
function canonical(path: string): string {
  return realpathSync.native(path);
}

/**
 * The session of the host this command runs in, and its own directory.
 *
 * Several ids mean that one agent was started from another and inherited its variable. The
 * caller then has to name the session, because guessing could write to the outer one.
 *
 * Protects accidental cross-session writes, not hostile same-user DB/env edits.
 */
export function resolveNativeThread(
  env: NodeJS.ProcessEnv = process.env,
  at: { cwd?: string; explicit?: string } = {},
): NativeSessionResult {
  const present = hostSessions(env);
  if (present.length === 0) {
    return { ok: false, error: "No host session id is set (" + HOSTS.map((h) => h.variable).join(", ") + "). Run this command inside an agent session." };
  }
  const chosen = present.length === 1 ? present : present.filter((host) => host.id === at.explicit);
  if (chosen.length !== 1) {
    return { ok: false, error: severalSessions(present, "Pass --session with the id of the agent that runs this command.") };
  }
  const { variable, id } = chosen[0];
  if (variable === "CODEX_THREAD_ID") return resolveCodexThread(env, id);
  // These hosts expose no session database, so the shape is all that can be checked.
  const valid = variable === "CLAUDE_CODE_SESSION_ID" ? UUID.test(id) : CURSOR_ID.test(id);
  if (!valid) return { ok: false, error: variable + " must be an unmodified " + chosen[0].label + " session id." };
  try {
    return { ok: true, sessionId: id, cwd: projectDirectory(at.cwd ?? process.cwd()), dbPath: null, source: variable };
  } catch {
    return { ok: false, error: "Cannot resolve the working directory. Run from the project directory." };
  }
}

/**
 * Claude Code and Cursor do not tell a command where the session started. The top of the
 * checkout keeps one state folder per checkout, whichever subdirectory the shell is in.
 */
function projectDirectory(cwd: string): string {
  const here = canonical(cwd);
  if (!lstatSync(here).isDirectory()) throw new Error();
  const git = readGitInfo(here);
  return git ? canonical(git.worktreeRoot) : here;
}

/** Database row present, not archived, root source. Says nothing about where a command runs. */
function resolveCodexThread(env: NodeJS.ProcessEnv, sessionId: string): NativeSessionResult {
  if (sessionId.length !== 36 || !UUID.test(sessionId)) {
    return { ok: false, error: "CODEX_THREAD_ID must be an unmodified native UUID." };
  }

  let dbPath: string;
  try {
    const home = env.CODEX_SQLITE_HOME || env.CODEX_HOME || join(homedir(), ".codex");
    const candidates = readdirSync(home)
      .filter(name => /^state_[0-9]+\.sqlite$/.test(name))
      .map(name => ({ name, version: BigInt(name.slice(6, -7)) }))
      .sort((a, b) => a.version > b.version ? -1 : a.version < b.version ? 1 : a.name.localeCompare(b.name));
    if (candidates.length === 0) {
      return { ok: false, error: "Native state database is missing. Check CODEX_SQLITE_HOME or CODEX_HOME." };
    }
    dbPath = resolve(home, candidates[0].name);
    if (!lstatSync(dbPath).isFile()) {
      return { ok: false, error: "Newest native state database must be a regular file, not a symlink or directory." };
    }
  } catch {
    return { ok: false, error: "Cannot locate the native state database. Check CODEX_SQLITE_HOME or CODEX_HOME." };
  }

  try {
    // Match goal-active's lazy ESM convention; never create/migrate a native DB.
    const { DatabaseSync } = nodeRequire("node:sqlite") as typeof import("node:sqlite");
    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      const row = db.prepare("SELECT id, cwd, archived, source FROM threads WHERE id = ?").get(sessionId);
      if (!row || row.id !== sessionId) {
        return { ok: false, error: "Native session row is missing. Run inside the intended Codex session." };
      }
      if (row.archived !== 0) {
        return { ok: false, error: "Native session is archived or has an invalid archive flag." };
      }
      if (typeof row.source !== "string" || !ROOT_SOURCES.has(row.source)) {
        return { ok: false, error: "Native source is not a supported root session; subagent, unknown and malformed sources cannot bind." };
      }
      if (typeof row.cwd !== "string" || !isAbsolute(row.cwd)) {
        return { ok: false, error: "Native session has an invalid working directory." };
      }
      let nativeCwd: string;
      try {
        nativeCwd = canonical(row.cwd);
      } catch {
        return { ok: false, error: "Cannot resolve the native session's working directory." };
      }
      return { ok: true, sessionId, cwd: nativeCwd, dbPath, source: "CODEX_THREAD_ID" };
    } finally {
      db.close();
    }
  } catch {
    // Never render SQLite exceptions (which may include private values), and
    // never try an older database after the newest schema/open/query fails.
    return { ok: false, error: "Cannot read the newest native state database or its threads schema. Check database access and Node SQLite support." };
  }
}

/** The native thread, accepted only from its own exact directory. */
export function resolveNativeSession(cwd: string, env: NodeJS.ProcessEnv = process.env): NativeSessionResult {
  const thread = resolveNativeThread(env, { cwd });
  if (!thread.ok) return thread;
  let canonicalCwd: string;
  try {
    canonicalCwd = canonical(cwd);
    if (!lstatSync(canonicalCwd).isDirectory()) throw new Error();
  } catch {
    return { ok: false, error: "Cannot resolve the working directory. Run from the native session's directory." };
  }
  if (canonicalCwd !== thread.cwd) return { ok: false, error: wrongDirectory(thread.cwd) };
  return thread;
}

/** Names the directory to use: the common case is an agent standing in a linked worktree. */
export function wrongDirectory(nativeCwd: string): string {
  return `Working directory does not match the native session. Run from ${quotePath(nativeCwd)} or pass --cwd ${quotePath(nativeCwd)}.`;
}
