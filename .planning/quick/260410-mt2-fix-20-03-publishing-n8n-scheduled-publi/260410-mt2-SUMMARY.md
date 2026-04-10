---
phase: quick
plan: 260410-mt2
subsystem: infra
tags: [n8n, threads, publishing, heartbeat, cron, postgres]

# Dependency graph
requires:
  - phase: 20-meta-threads-api-integration
    provides: Threads Direct Publisher webhook (YUMdYykXx3zG4mIR) and post_log schema
provides:
  - n8n Threads Scheduled Publisher workflow (jtBWk4XbjGtDPlBe) with 5 JST cron triggers
  - Simplified SCL HEARTBEAT.md with publish step removed
affects:
  - social-community-lead agent heartbeat behavior
  - post_log approved posts being auto-published on schedule

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Publishing decoupled from agent heartbeat: time-sensitive operations owned by n8n scheduler, not agent"
    - "5 separate Schedule Trigger nodes (one per time slot) all fanning in to single Postgres node -- simpler than multi-cron config"

key-files:
  created:
    - n8n workflow jtBWk4XbjGtDPlBe (Threads Scheduled Publisher)
    - ~/Projects/MoneyDaruma/backups/n8n/threads-scheduled-publisher-20260410-162925.json
  modified:
    - ~/Projects/MoneyDaruma/agents/social-community-lead/HEARTBEAT.md

key-decisions:
  - "5 separate Schedule Trigger nodes preferred over multi-cron single node -- avoids n8n API edge cases with rule array config"
  - "Publishing fully decoupled from SCL agent: agent only generates + reviews, n8n owns exact-time publishing"

patterns-established:
  - "Agent heartbeats generate content only; n8n cron owns time-sensitive publishing operations"

requirements-completed: []

# Metrics
duration: 10min
completed: 2026-04-10
---

# Quick Task 260410-mt2: Threads Scheduled Publisher Summary

**n8n Threads Scheduled Publisher workflow (5 JST cron triggers -> post_log query -> Direct Publisher webhook) created and activated; SCL HEARTBEAT.md stripped of publish step (6 steps to 5)**

## Performance

- **Duration:** ~10 min
- **Started:** 2026-04-10T07:21:00Z
- **Completed:** 2026-04-10T07:31:00Z
- **Tasks:** 2
- **Files modified:** 1 (HEARTBEAT.md in MoneyDaruma repo)

## Accomplishments
- Created and activated n8n workflow "Threads Scheduled Publisher" (ID: jtBWk4XbjGtDPlBe) with 5 Schedule Trigger nodes firing at 23:00, 03:00, 06:00, 09:00, 12:00 UTC (08:00/12:00/15:00/18:00/21:00 JST)
- Workflow queries post_log for review_status='approved' posts using credential 0akGWLLk00PFGmLp, builds posts payload, and POSTs to http://localhost:5678/webhook/threads-publish
- Removed "Publish Approved Posts" section from SCL HEARTBEAT.md entirely (step 2 of 6 -> removed)
- Renumbered remaining steps 1-5, updated opening summary, updated MON-8 comment to report generation stats only (no published count), updated Rules to state n8n owns publishing

## Task Commits

1. **Task 1: Create Threads Scheduled Publisher n8n workflow** - n8n API operation only (no repo files changed); workflow ID jtBWk4XbjGtDPlBe, active=True
2. **Task 2: Simplify HEARTBEAT.md** - `c70600cc` (chore) in ~/Projects/MoneyDaruma repo

**Plan metadata:** committed with SUMMARY.md below

## Files Created/Modified
- `n8n workflow jtBWk4XbjGtDPlBe` - Threads Scheduled Publisher: 5 trigger nodes, Postgres query, IF check, Code node (build payload), HTTP Request (call Direct Publisher)
- `~/Projects/MoneyDaruma/agents/social-community-lead/HEARTBEAT.md` - Publish step removed, steps renumbered 1-5, rules updated

## Decisions Made
- Used 5 separate Schedule Trigger nodes instead of single multi-cron node: simpler, avoids n8n API edge cases with rule array configuration noted in prior phase decisions
- Workflow uses `$('Query Approved Posts').all()` in Code node to read upstream Postgres results (per Phase 20-02 pattern)

## Deviations from Plan
None - plan executed exactly as written.

## Issues Encountered
- n8n backup script (backup-n8n-workflow.sh) uses hardcoded workflow ID (kggR4uZQuBStBu3Z = Threads AI Generator) and ignores arguments -- ran a manual backup curl call instead to capture the new workflow. The misplaced backup directory created in the worktree was cleaned up.

## User Setup Required
None - workflow is active and will fire on schedule automatically.

## Next Phase Readiness
- n8n Threads Scheduled Publisher is live and active. First automatic publish will fire at the next JST slot after any post is approved.
- SCL agent heartbeat is simplified: generates content only, no publish logic to maintain.
- No blockers.

---
*Phase: quick*
*Completed: 2026-04-10*
