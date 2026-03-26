---
phase: 10-scheduling-observability
plan: 01
subsystem: api
tags: [drizzle, heartbeat, morning-review, scheduling, observability]

# Dependency graph
requires:
  - phase: 08-scheduling-stale-issue-fixes
    provides: SCHED-01/02 guards in tickTimers, heartbeat scheduling fixes
provides:
  - queuedRunCount on GET /api/agents/:id response
  - enqueueReason, timeSinceLastHeartbeatMs, queueDepthAtEnqueue in heartbeat run contextSnapshot
  - noWorkCount, intervalSec, expectedRuns on morning review per-agent summaries
  - no_work exclusion from errorRuns and agentsWithErrors totals
  - MorningReviewAgentSummary type with scheduling fields
  - AgentDetail type with optional queuedRunCount
affects: [10-02-PLAN, ui-agent-detail, ui-morning-review]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Parallel count query in buildAgentDetail for derived fields"
    - "SQL filter aggregates for errorCode-based counting (noWorkCount)"
    - "isSchedulable guard combining heartbeat.enabled + agent status + intervalSec"

key-files:
  created: []
  modified:
    - server/src/routes/agents.ts
    - server/src/services/heartbeat.ts
    - server/src/services/morning-review.ts
    - packages/shared/src/types/agent.ts
    - ui/src/api/morningReview.ts

key-decisions:
  - "queuedRunCount as optional on AgentDetail to avoid breaking existing constructors"
  - "Hardcoded queueDepthAtEnqueue=0 since SCHED-01 guard guarantees no queued/running runs at enqueue point"
  - "isSchedulable gate for expectedRuns: paused/terminated/pending_approval/heartbeat-disabled agents get 0"
  - "no_work exclusion from Query 4 errorRuns fixes false-positive red cards in morning review"
  - "Sort and totals use real failures (failureCount - noWorkCount) not raw failureCount"

patterns-established:
  - "Parallel derived-field queries inside buildAgentDetail"
  - "isSchedulable predicate for expected run computation"

requirements-completed: [SCHED-03, OBSV-01, OBSV-02]

# Metrics
duration: 7min
completed: 2026-03-26
---

# Phase 10 Plan 01: Server API Scheduling Metadata Summary

**Enriched three API surfaces with scheduling diagnostics (queuedRunCount, enqueue metadata, noWorkCount/expectedRuns) and fixed no_work/failure conflation in morning review**

## Performance

- **Duration:** 7 min
- **Started:** 2026-03-26T12:34:11Z
- **Completed:** 2026-03-26T12:41:46Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments

- Agent detail API now returns queuedRunCount alongside existing fields via parallel count query
- Heartbeat runs created by tickTimers contain enqueueReason, timeSinceLastHeartbeatMs, and queueDepthAtEnqueue in contextSnapshot JSONB
- Morning review API returns noWorkCount, intervalSec, and expectedRuns per agent with proper status/enabled gating
- Morning review errorRuns excludes no_work runs -- cards no longer turn red for no_work-only agents
- Sort and agentsWithErrors totals use real failures (failureCount - noWorkCount)

## Task Commits

Each task was committed atomically:

1. **Task 1: Enrich server APIs with scheduling metadata and fix no_work classification** - `7cbe4705` (feat)
2. **Task 2: Update shared types and UI API client** - `8939980a` (feat)

## Files Created/Modified

- `server/src/routes/agents.ts` - Added parallel queuedRunCount query in buildAgentDetail
- `server/src/services/heartbeat.ts` - Enriched contextSnapshot in tickTimers with enqueue metadata
- `server/src/services/morning-review.ts` - Added noWorkCount aggregate, excluded no_work from errorRuns, added intervalSec/expectedRuns with isSchedulable guard, fixed sort and totals
- `packages/shared/src/types/agent.ts` - Added optional queuedRunCount to AgentDetail interface
- `ui/src/api/morningReview.ts` - Added noWorkCount, intervalSec, expectedRuns to MorningReviewAgentSummary type

## Decisions Made

- Made queuedRunCount optional on AgentDetail to avoid breaking existing code that constructs AgentDetail objects without it
- Hardcoded queueDepthAtEnqueue=0 because SCHED-01 guard at lines 4066-4074 guarantees no queued/running runs exist at enqueue point
- isSchedulable combines heartbeat.enabled + intervalSec > 0 + agent status checks (paused/terminated/pending_approval excluded) to avoid misleading expectedRuns
- Excluded no_work from Query 4 errorRuns using SQL condition on errorCode, fixing false-positive hasErrors that turned morning review cards red
- Updated sort and agentsWithErrors total to use real failures (failureCount - noWorkCount), keeping raw failureCount unchanged for data completeness

## Deviations from Plan

None -- plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None -- no external service configuration required.

## Known Stubs

None -- all fields are wired to real data sources.

## Next Phase Readiness

- All three API surfaces now return scheduling metadata ready for UI consumption in Plan 02
- MorningReviewAgentSummary type includes all new fields for the morning review UI enhancements
- AgentDetail type includes queuedRunCount for the scheduling card in agent detail page

## Self-Check: PASSED

- All 5 modified files exist on disk
- Commit 7cbe4705 (Task 1) found in git log
- Commit 8939980a (Task 2) found in git log
- pnpm build: clean
- pnpm typecheck: clean

---
*Phase: 10-scheduling-observability*
*Completed: 2026-03-26*
