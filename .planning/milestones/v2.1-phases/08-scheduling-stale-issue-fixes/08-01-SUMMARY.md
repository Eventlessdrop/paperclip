---
phase: 08-scheduling-stale-issue-fixes
plan: 01
subsystem: heartbeat
tags: [scheduling, heartbeat, drizzle-orm, over-firing, tickTimers]

# Dependency graph
requires:
  - phase: 06.1-heartbeat-stability-fixes
    provides: "no_progress exit fix, zombie reaper, defensive finally"
provides:
  - "Duplicate enqueue guard in tickTimers (SCHED-01)"
  - "Enqueue-time lastHeartbeatAt update (SCHED-02)"
  - "shouldSkipAgentEnqueue pure helper for testing"
  - "Scheduling simulation test proving max 2 enqueues/agent/hour"
affects: [08-02, 10-observability, overnight-validation]

# Tech tracking
tech-stack:
  added: []
  patterns: ["Pure function extraction for testable scheduling logic"]

key-files:
  created:
    - server/src/__tests__/heartbeat-scheduling.test.ts
  modified:
    - server/src/services/heartbeat.ts

key-decisions:
  - "Inline queued/running check in tickTimers for-loop per strangler fig pattern (no restructure)"
  - "lastHeartbeatAt updated at enqueue time using tick now parameter for consistency"
  - "Existing completion/no_work lastHeartbeatAt updates preserved per D-04"
  - "Extracted shouldSkipAgentEnqueue pure function for testability without DB mocking"

patterns-established:
  - "Pure function extraction: testable scheduling logic alongside inline DB query"
  - "SCHED-XX comment markers for scheduling fix traceability"

requirements-completed: [SCHED-01, SCHED-02, SCHED-04]

# Metrics
duration: 7min
completed: 2026-03-25
---

# Phase 08 Plan 01: Scheduling Over-Firing Fix Summary

**Duplicate enqueue guard + enqueue-time lastHeartbeatAt in tickTimers prevents CMO 2857x/24h over-firing bug**

## Performance

- **Duration:** 7 min
- **Started:** 2026-03-25T13:35:28Z
- **Completed:** 2026-03-25T13:42:47Z
- **Tasks:** 3
- **Files modified:** 2

## Accomplishments
- tickTimers now queries heartbeat_runs for queued/running status before enqueueWakeup, skipping agents that already have active runs
- lastHeartbeatAt is updated at enqueue time (not just completion time), so the interval is measured from when the run was queued
- Pure function shouldSkipAgentEnqueue enables scheduling logic testing without database mocking
- Simulation test proves 7 agents with intervalSec=3600 fire at most 2x per hour over 120 ticks

## Task Commits

Each task was committed atomically:

1. **Task 1: Add duplicate enqueue guard to tickTimers (SCHED-01)** - `20a5aad3` (fix)
2. **Task 2: Update lastHeartbeatAt at enqueue time (SCHED-02)** - `78f5a726` (fix)
3. **Task 3: Write scheduling over-firing unit test (SCHED-04)** - TDD commits:
   - RED: `7a4e2c85` (test) - failing tests
   - GREEN: `502c2b9c` (feat) - shouldSkipAgentEnqueue implementation

## Files Created/Modified
- `server/src/services/heartbeat.ts` - Added SCHED-01 duplicate guard, SCHED-02 enqueue-time lastHeartbeatAt, shouldSkipAgentEnqueue pure helper
- `server/src/__tests__/heartbeat-scheduling.test.ts` - 6 tests: 5 unit tests for shouldSkipAgentEnqueue + 1 simulation test for 7-agent scheduling

## Decisions Made
- Inline queued/running check in tickTimers for-loop per strangler fig pattern -- no function extraction for the DB query itself, only for the pure logic
- Used `now` (tick parameter) rather than `new Date()` for lastHeartbeatAt update -- consistent reference time
- Kept existing lastHeartbeatAt updates on completion (line 1770) and no_work exit (line 2098) -- harmless and more accurate post-execution
- Extracted shouldSkipAgentEnqueue as pure function for testability -- mirrors shouldReapHeartbeatRunAsOrphan pattern

## Deviations from Plan

None -- plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None -- no external service configuration required.

## Known Stubs
None -- all code is fully wired and functional.

## Next Phase Readiness
- Scheduling fix is complete and ready for overnight validation
- Phase 08 Plan 02 (stale issue fix) can proceed independently
- Phase 10 observability can extend tickTimers return value with duplicate skip count

## Self-Check: PASSED

- All 2 files exist (heartbeat.ts, heartbeat-scheduling.test.ts)
- All 4 commits verified (20a5aad3, 78f5a726, 7a4e2c85, 502c2b9c)
- SUMMARY.md created at expected path
- pnpm typecheck passes
- All 6 scheduling tests pass
- No regressions in existing heartbeat tests

---
*Phase: 08-scheduling-stale-issue-fixes*
*Completed: 2026-03-25*
