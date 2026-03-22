---
phase: 03-orchestration-and-morning-review
plan: "02"
subsystem: ui, api
tags: [react, drizzle, express, tanstack-query, lucide-react]

requires:
  - phase: 02-platform-stability
    provides: agentHealthState table with consecutiveFailures/maxRetriesExceeded/backoffUntil
  - phase: 03-orchestration-and-morning-review/03-01
    provides: heartbeat runs context (phase 01 also relevant for errorCode field)

provides:
  - GET /api/companies/:companyId/morning-review endpoint with aggregated agent run data
  - morningReviewService with 6 aggregation queries covering runs, issues, errors, and health state
  - MorningReview React page at /:companyPrefix/morning-review
  - Per-agent stats cards with expandable error run details
  - Sidebar "Morning Review" nav item under Company section

affects:
  - any future phase that monitors overnight agent activity
  - phases that expand the morning review (e.g., email digest, alerts)

tech-stack:
  added: []
  patterns:
    - "Service factory pattern: morningReviewService(db) returning { summary(companyId, hours) }"
    - "6-query aggregation pattern: aggregate at DB level, join in JS with Maps (no N+1)"
    - "Expandable error rows: useState per agent card to toggle error run details inline"
    - "Manual refresh pattern: refetch() on button click, isFetching drives spinner"

key-files:
  created:
    - server/src/services/morning-review.ts
    - server/src/routes/morning-review.ts
    - ui/src/api/morningReview.ts
    - ui/src/pages/MorningReview.tsx
  modified:
    - server/src/routes/index.ts
    - server/src/app.ts
    - ui/src/lib/queryKeys.ts
    - ui/src/App.tsx
    - ui/src/components/Sidebar.tsx

key-decisions:
  - "morningReview route registered before :pluginRoutePath catch-all to avoid plugin route conflict"
  - "staleTime: 60_000 on morning review query -- data is not auto-refetched, user drives refresh"
  - "agents with 0 runs still appear in the review so Jason can see idle agents"
  - "Sort order: agents with failures first, then by run count descending"
  - "hours param capped at 168 (7 days) on server to prevent runaway queries"
  - "issuesCompleted uses issues.completedAt field; issuesCreated uses issues.createdAt + createdByAgentId"

patterns-established:
  - "Morning review page pattern: stats bar + agent cards + expandable error rows"

requirements-completed: [MREV-01, MREV-02, MREV-03, MREV-04]

duration: 4min
completed: 2026-03-22
---

# Phase 03 Plan 02: Morning Review Summary

**Morning review API endpoint and React page with per-agent run aggregation, inline expandable error details, issues completed/created per agent (D-15), and sidebar navigation link**

## Performance

- **Duration:** 4 min
- **Started:** 2026-03-22T12:08:38Z
- **Completed:** 2026-03-22T12:12:41Z
- **Tasks:** 2
- **Files modified:** 9 (4 created, 5 modified)

## Accomplishments

- Built `morningReviewService` with 6 aggregation queries (runs by agent, agent list, health state, error run details, issues completed, issues created) -- no N+1 queries
- Exposed GET `/api/companies/:companyId/morning-review?hours=N` returning all agents with run counts, last status, error details, issues activity, and backoff state
- Created `MorningReview` React page with stats bar (runs/failures/issues totals), per-agent cards, inline expandable error runs, manual refresh button, and Sunrise icon
- Added "Morning Review" sidebar nav item between Activity and Settings in the Company section

## Task Commits

1. **Task 1: Morning review service and API route** - `7a1121d4` (feat)
2. **Task 2: Morning review UI page with sidebar navigation** - `3b924b5e` (feat)

## Files Created/Modified

- `server/src/services/morning-review.ts` - 6-query aggregation service, `morningReviewService(db)` factory
- `server/src/routes/morning-review.ts` - Express route at GET /companies/:companyId/morning-review
- `server/src/routes/index.ts` - Added `morningReviewRoutes` export
- `server/src/app.ts` - Wired `morningReviewRoutes(db)` after `dashboardRoutes(db)`
- `ui/src/api/morningReview.ts` - TypeScript API client with `MorningReviewSummary` and `MorningReviewAgentSummary` interfaces
- `ui/src/pages/MorningReview.tsx` - Full page component with stats bar, `AgentCard` with expandable errors
- `ui/src/lib/queryKeys.ts` - Added `morningReview` query key
- `ui/src/App.tsx` - Registered `morning-review` route before `:pluginRoutePath` catch-all
- `ui/src/components/Sidebar.tsx` - Added Sunrise icon import and Morning Review nav item

## Decisions Made

- Route registered before `:pluginRoutePath` catch-all per research pitfall (Pitfall 5) to prevent plugin catch-all from matching `/morning-review`
- `staleTime: 60_000` on TanStack Query -- data doesn't auto-refetch, Jason drives refresh manually (morning review is a deliberate daily action)
- All agents in the company are shown even with 0 runs -- gives visibility into idle agents alongside active ones
- `hours` param capped at 168 server-side to prevent unbounded aggregation queries
- Issues "completed" uses `completedAt` timestamp (set when status transitions to done); issues "created" uses `createdAt` + `createdByAgentId` to track agent-initiated work

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Morning review endpoint and page are complete; phase 3 deliverable is shipped
- Phase 3 plan 03 (if any) can build on this foundation (e.g., filters, time range picker, email digest)
- The `agentHealthState.companyId` field is `text` type (not uuid) -- the WHERE clause uses string comparison which works correctly against uuid values stored as text

---
*Phase: 03-orchestration-and-morning-review*
*Completed: 2026-03-22*

## Self-Check: PASSED

- FOUND: server/src/services/morning-review.ts
- FOUND: server/src/routes/morning-review.ts
- FOUND: ui/src/api/morningReview.ts
- FOUND: ui/src/pages/MorningReview.tsx
- FOUND: .planning/phases/03-orchestration-and-morning-review/03-02-SUMMARY.md
- FOUND: 7a1121d4 (feat(03-02): morning review service and API route)
- FOUND: 3b924b5e (feat(03-02): morning review UI page with sidebar navigation)
