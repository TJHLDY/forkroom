# 分岔室 / FORK — Implementation Plan

**Status:** Complete — v0.1.0 installed and accepted for personal use on 2026-07-13.

The release evidence is fixed in `docs/acceptance/forkroom-v0.1.0.md`. All eight execution steps below are complete; the remaining boundaries are the intentionally unsigned, local-only personal release and the absence of automated backup or cross-device sync.

## Success criteria

1. Domain state transitions are pure, tested, and reject invalid progress.
2. Versioned local persistence survives refresh and exposes a safe recovery path.
3. The complete five-phase flow is usable without visual decoration.
4. The visual system is screenshot-level distinct from DawnDesk.
5. Browser QA and real Tauri desktop lifecycle pass.
6. A current-user NSIS installer and concise personal runbook are delivered.

## Execution

1. Write failing domain, receipt, and repository tests.
2. Implement the minimum model, reducer, validation, Markdown serializer, and storage adapter.
3. Build the unstyled end-to-end React flow and component tests.
4. Add the SVG branch stage, typography, responsive layout, focus treatment, and reduced-motion path.
5. Add Playwright acceptance with zero-network and overflow assertions.
6. Add a minimal Tauri 2 shell with no sidecar and only the main-window capability.
7. Build NSIS, cold-launch the real app, close normally, and verify no process remains.
8. Review the diff, update documentation and Obsidian, then commit a clean release.
