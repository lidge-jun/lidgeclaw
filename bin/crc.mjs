#!/usr/bin/env node
import { fileURLToPath } from "node:url";
// The CLI runs only as the main file, so name it before the import.
process.argv[1] = fileURLToPath(new URL("./cursorclaw.mjs", import.meta.url));
await import("./cursorclaw.mjs");
