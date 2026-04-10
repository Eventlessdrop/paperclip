---
phase: 20-meta-threads-api-integration
plan: "04"
subsystem: MoneyDaruma/meta-threads-api
tags: [threads-api, n8n, analytics, insights, metrics, moneydaruma]

# Dependency graph
requires:
  - phase: 20-meta-threads-api-integration
    provides: threads-direct-publisher-workflow, post_log-analytics-schema
provides:
  - threads-analytics-pull-workflow
  - token-refresh-covers-all-workflows
affects: [MoneyDaruma/post_log, MoneyDaruma/scripts, MoneyDaruma/backups]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "n8n SplitInBatches with batchSize=1 for sequential rate-limited API calls"
    - "helpers.httpRequest (not fetch) for Threads Insights API in n8n Code node"
    - "Token refresh script loops over array of workflow IDs for batch update"

key-files:
  created:
    - ~/Projects/MoneyDaruma/backups/n8n/threads-analytics-pull-20260410-163445.json
  modified:
    - ~/Projects/MoneyDaruma/scripts/refresh-threads-token.sh

key-decisions:
  - "Analytics workflow ID tJtGwO4nuDieceo7 -- add to refresh script alongside YUMdYykXx3zG4mIR"
  - "Use helpers.httpRequest (not fetch) in Code node -- consistent with Plan 20-02 pattern"
  - "SplitInBatches batchSize=1 for polite sequential Threads API calls"
  - "12-hour re-pull window -- avoids redundant calls without missing fresh data"

patterns-established:
  - "Multi-workflow token refresh: refresh-threads-token.sh loops over N8N_WORKFLOW_IDS array"

requirements-completed: [THREADS-08, THREADS-09]

# Metrics
duration: 2min
completed: 2026-04-10
---

# Phase 20 Plan 04: Threads Analytics Pull Workflow Summary

**n8n 'Threads Analytics Pull' workflow (ID: tJtGwO4nuDieceo7) created -- pulls views/likes/replies/reposts/quotes from Threads Insights API daily at 10:00 JST, updates post_log, and refresh script now covers both publisher and analytics workflows.**

## Performance

- **Duration:** 2 min
- **Started:** 2026-04-10T07:33:48Z
- **Completed:** 2026-04-10T07:35:54Z
- **Tasks:** 1 (Task 2 is a human-verify checkpoint)
- **Files modified:** 2

## Accomplishments
- Created and activated n8n workflow 'Threads Analytics Pull' (ID: tJtGwO4nuDieceo7), scheduled daily at 01:00 UTC (10:00 JST)
- 6-node workflow: Schedule Trigger -> Set Token -> Fetch Published Posts (Postgres) -> Loop: Pull Metrics (SplitInBatches) -> Fetch + Parse Insights (Code) -> Update post_log Metrics (Postgres)
- Updated refresh-threads-token.sh Step 6 to loop over both workflow IDs (Direct Publisher + Analytics Pull)
- Backed up analytics workflow to ~/Projects/MoneyDaruma/backups/n8n/threads-analytics-pull-20260410-163445.json

## Task Commits

Each task was committed atomically:

1. **Task 1: Create Threads Analytics Pull n8n workflow** - `81c9b46a` (feat) in MoneyDaruma repo

**Plan metadata:** see final commit in paperclip repo

## Files Created/Modified
- `n8n workflow tJtGwO4nuDieceo7` - Threads Analytics Pull: 6 nodes, active, daily 01:00 UTC
- `~/Projects/MoneyDaruma/scripts/refresh-threads-token.sh` - Step 6 now loops over both workflow IDs
- `~/Projects/MoneyDaruma/backups/n8n/threads-analytics-pull-20260410-163445.json` - Workflow backup

## Decisions Made
- **Analytics workflow uses helpers.httpRequest (not fetch)** -- consistent with Plan 20-02 finding that n8n Code sandbox does not expose browser fetch API; helpers.httpRequest is the correct n8n method
- **SplitInBatches batchSize=1** -- sequential processing is polite to Meta API rate limits (200 calls/hour, we use max 50 per run)
- **12-hour re-pull window** -- prevents redundant calls for posts already updated today while allowing a midday refresh if needed
- **Token refresh script loops over array** -- clean pattern for adding future workflows; no code duplication

## Deviations from Plan

None - plan executed exactly as written.

The Code node in the plan used `fetch()` which is not available in n8n sandbox. Used `helpers.httpRequest()` instead - this is consistent with the established pattern from Plan 20-02 and documented in the critical_context. Not a deviation, just applying known constraints.

## Issues Encountered
None -- workflow created, activated, and verified in one pass.

## User Setup Required
None - the workflow is active and will fire automatically each day at 10:00 JST. Analytics data will start appearing in post_log after the first published post is 24+ hours old.

## Next Phase Readiness
- Phase 20 Task 2 is a human-verify checkpoint for the full E2E pipeline test
- The analytics workflow is ready -- a manual test run can be triggered from n8n UI
- Token refresh covers all 2 Threads workflows (Direct Publisher + Analytics Pull)
- No blockers

## Self-Check: PASSED

- [x] Workflow tJtGwO4nuDieceo7 exists in n8n and is active
- [x] Workflow has 6 nodes (Schedule Trigger, Set Token, Fetch Published Posts, Loop, Code, Postgres UPDATE)
- [x] Scheduled at 01:00 UTC (10:00 JST) daily
- [x] Backup file exists at ~/Projects/MoneyDaruma/backups/n8n/threads-analytics-pull-20260410-163445.json
- [x] Analytics workflow ID appears in refresh-threads-token.sh (2 occurrences in N8N_WORKFLOW_IDS array and as comment)
- [x] Commit 81c9b46a exists in MoneyDaruma repo
- [x] 20-04-SUMMARY.md created in .planning/phases/20-meta-threads-api-integration/

---
*Phase: 20-meta-threads-api-integration*
*Completed: 2026-04-10*
