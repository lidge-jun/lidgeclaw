---
name: doctor
description: Run crc doctor health checks
---

# doctor

Run the health check and report every line that is not PASS:

```bash
crc doctor
```

Some checks cover Codex settings only. Say so when they do not apply to this host.

If `crc` is not found, run `scripts/global-install.sh` in the lidgeclaw checkout.
