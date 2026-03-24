---
phase: 01-adapter-guards-and-startup-cleanup
plan: "01"
subsystem: adapters
tags: [lmstudio-direct, context-window, token-budget, testing, vitest]

requires: []
provides:
  - "checkContextBudget function that estimates token usage from messages array"
  - "Graceful abort at 31K tokens with session save and structured event"
  - "Warning event at 28K tokens (non-blocking)"
  - "context-budget.ts module with exported constants and interface"
  - "vitest configured for lmstudio-direct adapter package"
affects:
  - "02-adapter-guards-and-startup-cleanup"
  - "Phase 2 retry/resume logic (reads errorCode: context_budget_abort)"

tech-stack:
  added: [vitest (lmstudio-direct devDependency via workspace)]
  patterns:
    - "Pre-turn budget guard pattern: check before every API call inside the agentic for-loop"
    - "Graceful abort: exitCode 0 + distinct errorCode for machine-parseable outcomes"
    - "Structured JSON events via emitEvent for all significant state changes"

key-files:
  created:
    - packages/adapters/lmstudio-direct/src/server/context-budget.ts
    - packages/adapters/lmstudio-direct/src/server/context-budget.test.ts
    - packages/adapters/lmstudio-direct/vitest.config.ts
  modified:
    - packages/adapters/lmstudio-direct/src/server/execute.ts
    - vitest.config.ts

key-decisions:
  - "4 chars/token heuristic on JSON-serialized messages array (fast, no tokenizer dependency)"
  - "exitCode 0 for budget abort (graceful, not a crash) -- Phase 2 reads errorCode field instead"
  - "Session saved via saveMessages before abort return so next heartbeat can resume"
  - "Warning is non-blocking (emit + log only), abort is a hard return before the API call"
  - "lmstudio-direct package needs its own vitest.config.ts to participate in root test projects"

requirements-completed: [CTXM-01, CTXM-02, CTXM-03, CTXM-04]

duration: 3min
completed: 2026-03-21
---

# Phase 01 Plan 01: Context Budget Guard Summary

**Pre-turn token budget check for lmstudio_direct using 4-chars/token heuristic, warning at 28K and graceful abort at 31K with session save**

## Performance

- **Duration:** 3 min
- **Started:** 2026-03-21T22:03:40Z
- **Completed:** 2026-03-21T22:06:22Z
- **Tasks:** 2
- **Files modified:** 5 (3 created, 2 modified)

## Accomplishments

- New `context-budget.ts` module with `checkContextBudget()` function, thresholds, and interface exported cleanly
- 9-test suite covering all boundary conditions (ok/warn/abort) including exact threshold crossing
- Budget guard wired into `execute.ts` agentic loop before every LM Studio API call
- Abort path saves session, emits structured event, returns exitCode 0 with errorCode `context_budget_abort`
- vitest enabled for the lmstudio-direct package and registered in root workspace test config

## Task Commits

1. **Task 1: Create context-budget.ts module with tests** - `ed41294d` (feat)
2. **Task 2: Wire context budget check into execute.ts agentic loop** - `f04afe87` (feat)

**Plan metadata:** (see final commit below)

## Files Created/Modified

- `packages/adapters/lmstudio-direct/src/server/context-budget.ts` - Token budget estimation module with checkContextBudget, BudgetCheckResult, CHARS_PER_TOKEN, WARN_TOKEN_THRESHOLD, ABORT_TOKEN_THRESHOLD
- `packages/adapters/lmstudio-direct/src/server/context-budget.test.ts` - 9 Vitest tests covering empty array, ok/warn/abort statuses, exact threshold boundaries, and large single-message abort
- `packages/adapters/lmstudio-direct/vitest.config.ts` - Vitest config (node environment) for lmstudio-direct package
- `packages/adapters/lmstudio-direct/src/server/execute.ts` - Added import and pre-turn budget guard block in agentic for-loop
- `vitest.config.ts` - Added packages/adapters/lmstudio-direct to root projects list

## Decisions Made

- Used `Math.ceil(JSON.stringify(messages).length / 4)` as the estimation formula -- simple, fast, no external tokenizer needed
- Budget abort returns `exitCode: 0` (not 1) because it is a planned graceful stop, not an error. Phase 2 can distinguish by checking `errorCode: "context_budget_abort"`
- The warn path is intentionally non-blocking -- it logs and continues so agents can complete their current turn response before the next check potentially aborts
- Added vitest as a dev concern using workspace vitest (no new package.json dependency entry needed beyond the config file)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Corrected off-by-one in test boundary calculations**
- **Found during:** Task 1 (TDD GREEN phase)
- **Issue:** Test comments calculated JSON serialization overhead as 29 chars, actual is 30 chars for `[{"role":"user","content":""}]`
- **Fix:** Updated paddingLength calculation from `targetChars - 29` to `targetChars - 30` in both boundary tests
- **Files modified:** packages/adapters/lmstudio-direct/src/server/context-budget.test.ts
- **Verification:** All 9 tests pass after correction
- **Committed in:** ed41294d (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 - off-by-one in test overhead calculation)
**Impact on plan:** Minor test correction, no scope changes. Implementation executed exactly as specified.

## Issues Encountered

None beyond the boundary calculation correction documented above.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Context budget guard is live and tested -- agents will no longer crash at the 32K boundary
- `errorCode: "context_budget_abort"` is the machine-readable signal for Phase 2 retry/resume logic
- Plan 02 can build the loop detector module independently on the same adapter

---
*Phase: 01-adapter-guards-and-startup-cleanup*
*Completed: 2026-03-21*

## Self-Check: PASSED

- FOUND: packages/adapters/lmstudio-direct/src/server/context-budget.ts
- FOUND: packages/adapters/lmstudio-direct/src/server/context-budget.test.ts
- FOUND: packages/adapters/lmstudio-direct/vitest.config.ts
- FOUND: .planning/phases/01-adapter-guards-and-startup-cleanup/01-01-SUMMARY.md
- FOUND: commit ed41294d (Task 1 - context-budget module)
- FOUND: commit f04afe87 (Task 2 - execute.ts wiring)
