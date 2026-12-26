**中文** | [English](README.md) | [한국어](README.ko.md)

# lidgeclaw

<p align="center">
  <img src="https://img.shields.io/badge/runtime-Cursor-black" alt="Cursor runtime">
  <img src="https://img.shields.io/badge/runtime-ZCode-blue" alt="ZCode runtime">
  <img src="https://img.shields.io/badge/runtime-Claude_Code-orange" alt="Claude Code runtime">
  <img src="https://img.shields.io/badge/skills-30-blue" alt="30 skills">
  <img src="https://img.shields.io/badge/hooks-0-blue" alt="0 hooks">
  <img src="https://img.shields.io/badge/tests-2%2C996-lightgrey" alt="2,996 tests">
  <img src="https://img.shields.io/badge/upstream-codexclaw-red" alt="upstream codexclaw">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT"></a>
</p>

**lidgeclaw** 是 [codexclaw](https://github.com/lidge-jun/codexclaw) 纪律的伞仓：三个运行时 —— **cursorclaw**（Cursor）、**zclaw**（ZCode）、**claudeclaw**（Claude Code）。可共享的 skills / agent `.md` / commands 放在 `plugins/shared/`，各宿主用符号链接挂载；只有清单为宿主独有。详见 [PORTING.md](PORTING.md)。

## 安装

```bash
./scripts/global-install.sh                 # Cursor + ZCode + Claude
./scripts/global-install.sh --target cursor
./scripts/global-install.sh --target zcode
./scripts/global-install.sh --target claude
```

## 没有钩子

从 0.3.0 起，所有插件都不注册生命周期钩子，执行命令或编辑文件不会启动 lidgeclaw 进程。自动拦截和循环的自动继续也随之取消，
清单见 [PORTING.md](PORTING.md#protections-that-ended)。

- `crc loop status` 显示当前位置和下一条命令。在普通终端中请加上 `--session cli`。
- 在 Claude Code 中，要让循环继续，必须由用户亲自输入 `/goal`。
- 技能的调用方式是 `/claudeclaw:loop`，`/claudeclaw:cxc-loop` 也可以。

移植对照见 [PORTING.md](PORTING.md)。

## 许可证

MIT — 见 [LICENSE](LICENSE)。
