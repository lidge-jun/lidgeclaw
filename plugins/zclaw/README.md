# zclaw

ZCode plugin of **[lidgeclaw](../..)**, a port of [codexclaw](https://github.com/lidge-jun/codexclaw) v0.3.0.

Skills, agents and commands are links into `plugins/shared/`. Project state lives in `.codexclaw/`.

## Install

```bash
./scripts/global-install.sh --target zcode
```

Or in ZCode open **Settings → Plugins → Create → Add marketplace**, choose this repository and install **zclaw**. Restart the
agent session after the install.

## Limits

- No lifecycle hooks. The former `SessionStart` banner is gone.
- `crc` knows no ZCode session variable, so pass `--session cli` to the loop commands.
- Nothing continues a loop after the turn ends.
- This version was not run in ZCode.
