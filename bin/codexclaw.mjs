#!/usr/bin/env node
import { fileURLToPath } from "node:url";
console.error("[cursorclaw] `codexclaw` is the upstream Codex CLI name. Use `cursorclaw` or `crc` in this fork.");
// The CLI runs only as the main file, so name it before the import.
process.argv[1] = fileURLToPath(new URL("./cursorclaw.mjs", import.meta.url));
await import("./cursorclaw.mjs");
