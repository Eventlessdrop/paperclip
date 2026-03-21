---
phase: 01-adapter-guards-and-startup-cleanup
plan: "02"
subsystem: adapter
tags: [lmstudio, loop-detection, sha256, fingerprint, circuit-breaker]

# Dependency graph
requires:
  - phase: 01-adapter-guards-and-startup-cleanup/01-01
    provides: context-budget.ts import pattern and execute.ts structure after Plan 01 modifications
provides:
  - LoopDetector class with SHA-256 fingerprint checking and no-progress detection
  - stuck_loop errorCode for fingerprint-based loop kills
  - no_progress errorCode for turns-without-API-call kills
  - loop-detector.ts pure module with 18 unit tests
affects:
  - Phase 2 auto-retry logic (reads errorCode field stuck_loop / no_progress)
  - Any future adapter that wants loop detection (can import LoopDetector)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "SHA-256 fingerprinting of (toolName + JSON.stringify(toolArgs)) for loop detection"
    - "Per-tool-call fingerprint check, per-turn progress check (two separate granularities)"
    - "Machine-parseable errorCode field on kill returns (stuck_loop, no_progress) for Phase 2 retry"
    - "TDD: test file committed RED before implementation file committed GREEN"

key-files:
  created:
    - packages/adapters/lmstudio-direct/src/server/loop-detector.ts
    - packages/adapters/lmstudio-direct/src/server/loop-detector.test.ts
  modified:
    - packages/adapters/lmstudio-direct/src/server/execute.ts

key-decisions:
  - "Fingerprint check is per-tool-call (inside inner for-loop) not per-turn -- catches repeated tool calls within a single turn"
  - "Progress check is per-turn (after inner for-loop) -- counts turns without any Paperclip API call"
  - "Skip fingerprint check if parseError=true -- avoids false positives from malformed args"
  - "env.PAPERCLIP_API_URL with fallback to process.env and localhost:3100 for progress detection"
  - "Both kill paths return exitCode 1 (these are errors unlike context_budget_abort which uses 0)"

patterns-established:
  - "Loop kill returns: exitCode 1, machine-parseable errorCode, emitEvent before return"

requirements-completed: [LOOP-01, LOOP-02, LOOP-03, LOOP-04]

# Metrics
duration: 2min
completed: 2026-03-21
---

# Phase 01 Plan 02: Loop Detection Circuit Breaker Summary

**SHA-256 fingerprint loop detector kills stuck agents after 3 identical tool calls (stuck_loop) or 5 turns without a Paperclip API call (no_progress), with machine-parseable error codes for Phase 2 retry**

## Performance

- **Duration:** 2 min
- **Started:** 2026-03-21T22:09:44Z
- **Completed:** 2026-03-21T22:11:49Z
- **Tasks:** 2 (Task 1 had 2 commits: RED then GREEN)
- **Files modified:** 3

## Accomplishments

- New `loop-detector.ts` module with `LoopDetector` class using SHA-256 fingerprinting and no-progress tracking
- 18 unit tests covering all behaviors: fingerprint loops, no-progress detection, counter resets, independence, threshold constants
- `execute.ts` now instantiates `LoopDetector` before the agentic loop and checks fingerprint inside tool execution for-loop and progress after each turn
- Both kill paths return `exitCode: 1` with `errorCode: "stuck_loop"` or `errorCode: "no_progress"` for Phase 2 auto-retry

## Task Commits

Each task was committed atomically:

1. **Task 1 RED: Failing tests** - `fb86ea82` (test)
2. **Task 1 GREEN: loop-detector.ts implementation** - `65adec97` (feat)
3. **Task 2: Wire into execute.ts** - `3e41be3f` (feat)

_Note: TDD task had RED then GREEN commits._

## Files Created/Modified

- `packages/adapters/lmstudio-direct/src/server/loop-detector.ts` - LoopDetector class with checkFingerprint and checkProgress methods, FINGERPRINT_LOOP_THRESHOLD=3, NO_PROGRESS_THRESHOLD=5
- `packages/adapters/lmstudio-direct/src/server/loop-detector.test.ts` - 18 unit tests covering all behaviors
- `packages/adapters/lmstudio-direct/src/server/execute.ts` - Import, instantiation, fingerprint check (inner for-loop), progress check (after inner for-loop)

## Decisions Made

- Fingerprint check is per-tool-call (not per-turn) so it catches repeated calls even within the same turn's batch
- Progress check is per-turn (after all tool calls) to count turns without Paperclip API interaction
- Skip fingerprint check when `parseError=true` to avoid false positives from malformed JSON args
- `env.PAPERCLIP_API_URL` with fallback to `process.env.PAPERCLIP_API_URL ?? "http://localhost:3100"` for progress detection
- Both kill paths use `exitCode: 1` (errors, not graceful like context_budget_abort's exitCode 0)

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Loop detection is wired and tested. Phase 2 auto-retry can read `errorCode === "stuck_loop"` or `errorCode === "no_progress"` to decide retry strategy.
- Plan 01-03 (startup cleanup) can proceed independently.

---
*Phase: 01-adapter-guards-and-startup-cleanup*
*Completed: 2026-03-21*
