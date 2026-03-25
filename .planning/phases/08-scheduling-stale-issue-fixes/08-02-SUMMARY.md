---
phase: 08-scheduling-stale-issue-fixes
plan: 02
subsystem: heartbeat
tags: [stale-issue, heartbeat, terminal-status, no_work, scheduling]

# Dependency graph
requires:
  - phase: 08-scheduling-stale-issue-fixes
    plan: 01
    provides: "shouldSkipAgentEnqueue pure helper, duplicate enqueue guard, heartbeat-scheduling.test.ts"
provides:
  - "Terminal issue status guard in executeRun (STALE-01)"
  - "Documented pre-check status whitelist (STALE-02)"
  - "Exported isTerminalIssueStatus, TERMINAL_ISSUE_STATUSES, ACTIVE_ISSUE_STATUSES_FOR_PRECHECK"
  - "Unit tests for stale issue detection"
affects: [10-observability, overnight-validation]

# Tech tracking
tech-stack:
  added: []
  patterns: ["Pure function extraction for testable terminal status detection"]

key-files:
  created: []
  modified:
    - server/src/services/heartbeat.ts
    - server/src/__tests__/heartbeat-scheduling.test.ts

key-decisions:
  - "Used isTerminalIssueStatus pure function for testability and reuse across guard and inline check"
  - "Pre-check query uses ACTIVE_ISSUE_STATUSES_FOR_PRECHECK constant instead of inline array for single source of truth"
  - "Terminal status guard placed after issueContext fetch, before issueAssigneeOverrides -- catches stale issues even when agent has other active work"

patterns-established:
  - "STALE-XX comment markers for stale issue fix traceability"
  - "Terminal vs active status constants as exported testable values"

requirements-completed: [STALE-01, STALE-02]

# Metrics
duration: 8min
completed: 2026-03-25
---

# Phase 08 Plan 02: Stale Issue Detection Summary

**Terminal issue guard + documented status whitelist prevents agents from re-executing done/cancelled issues like REN-66**

## Performance

- **Duration:** 8 min
- **Started:** 2026-03-25T13:47:41Z
- **Completed:** 2026-03-25T13:56:15Z
- **Tasks:** 3
- **Files modified:** 2

## Accomplishments
- Pre-check status whitelist verified correct (5 active statuses, excludes done and cancelled) and documented with STALE-02 comments
- Terminal issue guard exits with no_work when target issue is done or cancelled, preventing re-execution of completed issues
- Pure helper functions exported and tested: isTerminalIssueStatus, TERMINAL_ISSUE_STATUSES, ACTIVE_ISSUE_STATUSES_FOR_PRECHECK
- All 12 scheduling + stale issue tests pass (6 from Plan 01, 6 new)

## Task Commits

Each task was committed atomically:

1. **Task 1: Verify and document pre-check status whitelist (STALE-02)** - `78503246` (fix)
2. **Task 2: Add specific-issue terminal status guard (STALE-01)** - `78a2bb6e` (fix)
3. **Task 3: Write stale issue detection unit tests (STALE-01, STALE-02)** - TDD commits:
   - RED: `d17d36b8` (test) - failing tests for isTerminalIssueStatus and constants
   - GREEN: `9a9dce2a` (feat) - exported pure helpers, updated inline references

## Files Created/Modified
- `server/src/services/heartbeat.ts` - Added STALE-02 whitelist documentation, STALE-01 terminal status guard, exported isTerminalIssueStatus/TERMINAL_ISSUE_STATUSES/ACTIVE_ISSUE_STATUSES_FOR_PRECHECK
- `server/src/__tests__/heartbeat-scheduling.test.ts` - Added 6 tests: 3 for isTerminalIssueStatus, 3 for ACTIVE_ISSUE_STATUSES_FOR_PRECHECK completeness

## Decisions Made
- Used isTerminalIssueStatus pure function for testability and reuse -- same pattern as shouldSkipAgentEnqueue from Plan 01
- Pre-check query now uses `[...ACTIVE_ISSUE_STATUSES_FOR_PRECHECK]` spread instead of inline array -- single source of truth
- Terminal status guard placed after issueContext fetch (where status is now available) and before issueAssigneeOverrides -- catches stale issues even when agent has other active work passing the count check
- Inline TERMINAL_ISSUE_STATUSES removed in favor of isTerminalIssueStatus call for consistency

## Deviations from Plan

None -- plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None -- no external service configuration required.

## Known Stubs
None -- all code is fully wired and functional.

## Next Phase Readiness
- Phase 08 (scheduling + stale issue fixes) is complete
- Both scheduling over-firing (Plan 01) and stale issue detection (Plan 02) are ready for overnight validation
- Phase 10 observability can extend terminal status detection with diagnostics
- Phase 11 overnight validation can proceed once Phase 08 is deployed

## Self-Check: PASSED

- All 2 modified files exist (heartbeat.ts, heartbeat-scheduling.test.ts)
- All 4 commits verified (78503246, 78a2bb6e, d17d36b8, 9a9dce2a)
- SUMMARY.md created at expected path
- pnpm typecheck passes
- All 12 scheduling/stale tests pass
- No regressions in existing tests (630 passed, 1 pre-existing DB test failure unrelated)

---
*Phase: 08-scheduling-stale-issue-fixes*
*Completed: 2026-03-25*
