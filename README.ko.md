**한국어** | [English](README.md) | [中文](README.zh.md)

# lidgeclaw

<p align="center">
  <img src="https://img.shields.io/badge/runtime-Cursor-black" alt="Cursor runtime">
  <img src="https://img.shields.io/badge/runtime-ZCode-blue" alt="ZCode runtime">
  <img src="https://img.shields.io/badge/runtime-Claude_Code-orange" alt="Claude Code runtime">
  <img src="https://img.shields.io/badge/skills-23-blue" alt="23 skills">
  <img src="https://img.shields.io/badge/hooks-0-blue" alt="0 hooks">
  <img src="https://img.shields.io/badge/tests-2%2C996-lightgrey" alt="2,996 tests">
  <img src="https://img.shields.io/badge/upstream-codexclaw-red" alt="upstream codexclaw">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT"></a>
</p>

**lidgeclaw**는 [codexclaw](https://github.com/lidge-jun/codexclaw) 계열 규율을 **Cursor(`cursorclaw`) + ZCode(`zclaw`) + Claude Code(`claudeclaw`)** 세 런타임에 담는 우산 저장소입니다. 공유 가능한 스킬·에이전트 md·커맨드는 `plugins/shared/` 한곳에 두고 호스트 플러그인이 심볼릭 링크로 마운트합니다. 매니페스트만 호스트마다 다릅니다. 표: [PORTING.md](PORTING.md).

## 설치

```bash
# Cursor + ZCode + Claude
./scripts/global-install.sh

# 런타임별
./scripts/global-install.sh --target cursor
./scripts/global-install.sh --target zcode
./scripts/global-install.sh --target claude
```

- Cursor: 플러그인·스킬·`crc` CLI 설치, 예전 설치가 `~/.cursor/hooks.json`에 남긴 훅 제거 → 세션 재시작
- ZCode: 로컬 마켓플레이스 등록 후 **zclaw** 설치 → 세션 재시작
- Claude: 로컬 마켓플레이스 등록 후 **claudeclaw@lidgeclaw** 설치 → 세션 재시작

## 훅 없음

0.3.0부터 어떤 플러그인도 라이프사이클 훅을 등록하지 않습니다. 명령이나 편집을 해도 lidgeclaw 프로세스가 뜨지 않습니다. 대신
자동 차단과 루프 자동 이어가기도 사라졌습니다. 사라진 보호 목록은 [PORTING.md](PORTING.md#protections-that-ended)에 있습니다.

- `crc loop status`는 현재 위치와 다음 명령을 보여 줍니다. 일반 터미널에서는 `--session cli`를 붙입니다.
- Claude Code에서 루프를 계속 돌리려면 사용자가 직접 `/goal`을 입력해야 합니다. 에이전트는 대신 입력할 수 없습니다.
- 스킬은 `/claudeclaw:loop`처럼 부릅니다. `/claudeclaw:cxc-loop`도 됩니다.

## 레이아웃

| 경로 | 역할 |
| --- | --- |
| `plugins/shared/` | 공유 스킬·에이전트 md·커맨드 |
| `plugins/cursorclaw/` | Cursor 호스트 셸 |
| `plugins/zclaw/` | ZCode 호스트 셸 |
| `plugins/claudeclaw/` | Claude Code 호스트 셸 |

자세한 표는 [PORTING.md](PORTING.md), 업스트림 핀은 [UPSTREAM.lock](UPSTREAM.lock).

## 라이선스

MIT — [LICENSE](LICENSE).
