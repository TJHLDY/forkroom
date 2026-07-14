# 分岔室 / FORK — Product Design

**Date:** 2026-07-13

**Status:** Approved for personal MVP

**Product sentence:** 不替你选择，只让每条路的代价显形。

## Why this is a separate product

黎明台整理已经存在的项目、知识、资产与工作痕迹；分岔室只处理一个尚未决定的问题。它不读取 Obsidian，不管理项目，不生成待办，不接入 Codex，也不提供历史分析。一个是日常工作台，一个是低频但高价值的决策仪器。

## Product boundary

- One active decision at a time.
- Two to four branches.
- No AI recommendation, numeric score, weighted matrix, probability theatre, cloud, account, telemetry, tasks, reminders, tags, search, or dashboards.
- Local-only, offline, versioned persistence.
- Sealed receipts are immutable. A changed mind starts a new version.

## Fixed journey

1. **定义 / Frame** — question, why now, deadline, non-negotiables.
2. **分岔 / Branch** — gain, cost, reversibility for 2–4 paths.
3. **裂痕 / Premortem** — likely failure and earliest signal per path.
4. **探针 / Probe** — one falsifiable assumption, evidence method, budget and stop condition. The probe must be recorded before sealing.
5. **封存 / Seal** — commit, defer, or reject all; capture rationale, accepted cost, change trigger and review date.

## Interaction model

There is no application sidebar. The main experience is a single dark stage with a five-mark phase rail and a growing SVG branch diagram. The cabinet is a quiet list of immutable receipts, not a knowledge-management surface.

Keyboard behavior:

- `Alt + ArrowRight` advances only when the current phase is valid.
- `Alt + ArrowLeft` returns to an unlocked phase.
- `Escape` closes overlays.
- All primary actions remain reachable by normal tab order with visible focus.

## Visual direction

- Ink-black stage, bone-white text.
- Cobalt active paths, ember-orange fractures and risk signals.
- Instrument-style serif display face paired with a restrained sans-serif UI face.
- No warm paper background, workbench cards, project ledgers, knowledge lists, or dashboard metrics.
- Motion is structural (paths grow, fractures appear, branches converge) and respects `prefers-reduced-motion`.

## Persistence and recovery

- `localStorage` key is namespaced and schema-versioned.
- Autosave follows every committed state transition.
- Missing data produces an empty app.
- Corrupt or unsupported data never white-screens; it opens a recovery gate with export/reset choices.
- Network access is neither required nor requested.

## Acceptance

- Full 2–4 branch flow works from blank state to immutable receipt.
- Illegal phase transitions are rejected with a precise reason.
- A running probe survives close/reopen at the exact phase and status.
- All three outcomes produce deterministic Markdown.
- Active work is never overwritten without explicit confirmation.
- Unit tests cover domain transitions, validation, receipt serialization and persistence recovery.
- Playwright covers full flow, reload recovery, cabinet, keyboard, reduced motion and 1024×720 / 1280×800 / 1440×900 layouts.
- Zero runtime network requests.
- Tauri cold start, normal close, restart and NSIS packaging pass; no child process remains.

## Demo reuse decision

- **Direct:** none.
- **Adapt:** the responsive Playwright acceptance harness pattern only.
- **Reference:** graceful visual degradation guidance, without WebGL.
- **Reject:** DawnDesk/Daymark/Agent/RAG information architecture and components.
