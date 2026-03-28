---
phase: 14-agent-reliability-ii-crash-recovery-loop-hardening-and-cos-pipeline-fix
plan: 02
subsystem: adapters
tags: [lmstudio, loop-detection, endpoint-repetition, tdd, agent-reliability]

# Dependency graph
requires:
  - phase: 14-agent-reliability-ii
    provides: Plan 01 backoff policy fix and MAX_RETRIES=4

provides:
  - Pre-execution endpoint repetition blocking with synthetic BLOCKED message at 3 hits
  - Endpoint repetition loop termination at 4 consecutive hits (lowered from 5)
  - Exported ENDPOINT_REP_LOOP_THRESHOLD and ENDPOINT_REP_WARNING_THRESHOLD constants
  - Old post-execution LOOP-05 block removed from execute.ts

affects: [lmstudio-direct adapter, heartbeat execution, agent loop prevention]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Pre-execution guard pattern: check before emitEvent + executeTool, not after"
    - "Synthetic BLOCKED message pattern matching fingerprint check (continue, no API call executed)"
    - "Named threshold constants for loop detector instead of magic numbers"

key-files:
  created: []
  modified:
    - packages/adapters/lmstudio-direct/src/server/loop-detector.ts
    - packages/adapters/lmstudio-direct/src/server/loop-detector.test.ts
    - packages/adapters/lmstudio-direct/src/server/execute.ts

key-decisions:
  - "Move checkEndpointRepetition before executeTool so zero API calls execute after detection"
  - "At warning (3 hits): push synthetic BLOCKED message and continue -- do not call executeTool"
  - "At loop (4 hits): emit stuck_loop event and return with errorCode stuck_loop"
  - "Lower threshold from 5 to 4 -- defense-in-depth to stop loops one round earlier"

patterns-established:
  - "Loop guard pattern: check -> if warning: push synthetic + continue, if loop: terminate"
  - "Consistent with fingerprint check pattern established in Phase 12"

requirements-completed: [ENDPOINT-REP-BLOCK, LOOP-THRESHOLD]

# Metrics
duration: 15min
completed: 2026-03-27
---

# Phase 14 Plan 02: Endpoint Repetition Pre-Execution Blocking Summary

**Endpoint repetition detection moved before executeTool so zero API calls execute after detection, threshold lowered from 5 to 4, with BLOCKED synthetic message at warning and stuck_loop termination at loop**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-03-27T16:11:00Z
- **Completed:** 2026-03-27T16:17:00Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- Moved `checkEndpointRepetition` to run BEFORE `executeTool` - matching the fingerprint check pattern from Phase 12
- At 3 consecutive endpoint hits (warning): tool execution is skipped, synthetic BLOCKED message pushed, run continues
- At 4 consecutive endpoint hits (loop): `stuck_loop` result event emitted, run terminates with `errorCode: "stuck_loop"`
- Lowered loop threshold from 5 to 4 via new exported `ENDPOINT_REP_LOOP_THRESHOLD` constant
- Removed old post-execution LOOP-05 block entirely (old code ran AFTER the API call, meaning 5 wasted calls)
- Added 10 new tests covering all threshold behaviors plus the constant values

## Task Commits

Each task was committed atomically:

1. **Task 1: Lower endpoint repetition loop threshold and add tests (TDD)** - `1a64f1c5` (feat)
2. **Task 2: Move checkEndpointRepetition before executeTool with blocking** - `487ee623` (feat)

**Plan metadata:** (docs commit follows)

_Note: Task 1 used TDD (RED then GREEN). Task 2 was direct implementation._

## Files Created/Modified
- `packages/adapters/lmstudio-direct/src/server/loop-detector.ts` - Added `ENDPOINT_REP_LOOP_THRESHOLD=4` and `ENDPOINT_REP_WARNING_THRESHOLD=3` constants, replaced magic numbers in `checkEndpointRepetition`
- `packages/adapters/lmstudio-direct/src/server/loop-detector.test.ts` - Added 10 new tests for `checkEndpointRepetition` and threshold constants
- `packages/adapters/lmstudio-direct/src/server/execute.ts` - Pre-execution endpoint repetition guard with blocking + termination; old post-execution block removed; import updated

## Decisions Made
- Used `continue` (not `break`) at warning so other tool calls in the same turn can still execute
- Matched the synthetic BLOCKED message pattern from the fingerprint check for consistency
- Emitted `stuck_loop` result event before returning at loop threshold (matching fingerprint loop behavior)
- Used `ENDPOINT_REP_LOOP_THRESHOLD` constant in the error message so it stays in sync automatically

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None. The worktree for this agent does not have the `lmstudio-direct` adapter (it's on an upstream-based branch), so all git operations used the main project path at `/Users/jasoneveraert/Projects/paperclip` on branch `local/jason`. This is expected behavior for worktree agent execution on this fork.

## Next Phase Readiness
- Plan 02 complete. Endpoint repetition loop prevention is now pre-emptive rather than reactive.
- Both Phase 14 plans (01 and 02) are complete. Phase 14 agent reliability hardening is done.
- No blockers.

---
*Phase: 14-agent-reliability-ii-crash-recovery-loop-hardening-and-cos-pipeline-fix*
*Completed: 2026-03-27*
