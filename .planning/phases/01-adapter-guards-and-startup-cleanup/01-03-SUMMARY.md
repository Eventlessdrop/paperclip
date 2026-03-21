---
phase: 01-adapter-guards-and-startup-cleanup
plan: 03
subsystem: infra
tags: [heartbeat, drizzle, postgres, agent-recovery, idle-detection]

# Dependency graph
requires: []
provides:
  - Startup orphan reap awaited before first heartbeat tick (no race condition)
  - All orphaned runs reaped on startup (no stale threshold)
  - Reaped runs tagged with server_restart error code instead of process_lost
  - checkoutRunId cleared on issues pointing to reaped runs
  - Idle agent pre-check in executeRun skips LM Studio invocation when no assigned work
  - CEO/CoS agents exempt from idle pre-check
affects: [phase-02, phase-03, heartbeat-execution, agent-recovery]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Await startup reap before setInterval to eliminate race condition"
    - "Post-reap DB update to override error codes set by reapOrphanedRuns internals"
    - "Idle pre-check pattern: query-before-runtime to short-circuit LM Studio slot consumption"
    - "CEO/CoS exemption via case-insensitive name heuristic"

key-files:
  created: []
  modified:
    - server/src/index.ts
    - server/src/services/heartbeat.ts

key-decisions:
  - "Use inArray post-update to tag runs with server_restart after reapOrphanedRuns returns (avoids modifying reap internals)"
  - "Guard reapResult with null check since reapOrphanedRuns returns undefined when queryStatuses is empty"
  - "Idle pre-check placed before ensureRuntimeState to guarantee zero LM Studio slot consumption on no_work exit"
  - "Use setRunStatus with errorCode=no_work as zero-migration path (no new DB column needed)"
  - "CEO/CoS exemption by name heuristic (includes ceo, cos, chief of staff, chief-of-staff) per plan discretion note"

patterns-established:
  - "Post-operation override pattern: call service function, then override specific fields via direct DB update"
  - "Pre-invocation guard pattern: lightweight DB query before expensive runtime setup to short-circuit early"

requirements-completed: [RECV-01, RECV-02, RECV-03, IDLE-01, IDLE-02, IDLE-03]

# Metrics
duration: 7min
completed: 2026-03-21
---

# Phase 01 Plan 03: Startup Orphan Reap and Idle Agent Pre-check Summary

**Awaited startup reap clears all orphans before first tick, tags runs server_restart, clears checkoutRunId; idle agents with no assigned issues skip LM Studio invocation entirely**

## Performance

- **Duration:** ~7 min
- **Started:** 2026-03-21T22:00:00Z
- **Completed:** 2026-03-21T22:07:26Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Startup orphan reap converted from fire-and-forget to awaited try/catch, ensuring setInterval starts only after cleanup completes (RECV-03)
- Removed 5-minute stale threshold from startup reap so all orphaned running rows are cleared immediately on server restart (RECV-01, RECV-02)
- Post-reap DB update tags reaped runs with errorCode="server_restart" (overriding the "process_lost" set by reap internals) for accurate diagnostics
- Post-reap DB update clears checkoutRunId on issues still pointing to reaped runs, unblocking future assignment (D-13)
- Idle pre-check inserted in executeRun before ensureRuntimeState: timer-triggered runs for non-CEO/CoS agents with zero assigned issues exit immediately with errorCode="no_work" (IDLE-01, IDLE-02)
- CEO/CoS agents (matched by name heuristic) bypass the idle check since they generate their own work (IDLE-03)

## Task Commits

Each task was committed atomically:

1. **Task 1: Fix startup orphan reap** - `955b0ee3` (fix)
2. **Task 2: Add idle agent pre-check in executeRun** - `cc26eb26` (feat)

## Files Created/Modified
- `server/src/index.ts` - Added inArray/heartbeatRuns/issues imports; replaced fire-and-forget orphan reap with awaited block that tags server_restart and clears checkoutRunId
- `server/src/services/heartbeat.ts` - Added isNull import; inserted idle pre-check between agent load and ensureRuntimeState in executeRun

## Decisions Made
- Used a null guard (`reapResult &&`) on the reapOrphanedRuns return value because the function returns undefined when queryStatuses is empty (TypeScript strict mode required this -- Rule 1 auto-fix)
- Placed post-reap errorCode override as a separate DB update rather than modifying reapOrphanedRuns internals, preserving the strangler-fig pattern
- Used errorCode="no_work" with status="failed" as the zero-migration exit path for idle runs (no new DB columns)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Added null guard on reapOrphanedRuns return value**
- **Found during:** Task 1 (Fix startup orphan reap)
- **Issue:** reapOrphanedRuns returns undefined when queryStatuses.length === 0 (line 1826 in heartbeat.ts). TypeScript strict mode flagged `reapResult` as possibly undefined, causing 7 type errors.
- **Fix:** Changed `if (reapResult.reaped > 0)` to `if (reapResult && reapResult.reaped > 0)` -- safe because we call with `{ includeRunning: true }` which always produces a non-empty queryStatuses array, but the type system cannot statically verify this.
- **Files modified:** server/src/index.ts
- **Verification:** pnpm typecheck passes with no errors
- **Committed in:** 955b0ee3 (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (Rule 1 - bug)
**Impact on plan:** Minimal -- one extra condition guard added to satisfy TypeScript strict mode. No behavioral change since the guard condition is never false in the startup context.

## Issues Encountered
None beyond the null guard fix above.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Startup recovery is now correct: no orphan runs survive restarts, no issues remain checked out to dead runs
- Idle agents no longer burn LM Studio slots on empty heartbeats
- Phase 01 plans 01-03 complete; platform is ready for Phase 02 (heartbeat reliability improvements)

---
*Phase: 01-adapter-guards-and-startup-cleanup*
*Completed: 2026-03-21*
