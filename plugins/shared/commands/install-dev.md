---
name: install-dev
description: Install this lidgeclaw checkout into Cursor, ZCode or Claude Code for local development
---

# install-dev

1. Confirm that the workspace is the lidgeclaw repository.
2. Ask before you run it, because it changes the user's host settings: `scripts/global-install.sh --target cursor|zcode|claude`.
3. Start a new agent session.
4. Run `crc loop status` there and report the output.
