---
phase: 19-threads-pipeline-hardening
plan: 02
subsystem: database, infra
tags: [postgres, drizzle, n8n, bash, moneydaruma]

# Dependency graph
requires:
  - phase: 18-moneydaruma-threads-content-pipeline-v2
    provides: migration runner (run-migrations.sh), post_log schema, schema_migrations table, MON-8 issue UUID
provides:
  - flow_source TEXT column on post_log (DEFAULT 'queue'), tracked in schema_migrations as 003
  - backup-n8n-workflow.sh: git-tracked JSON backup of Threads AI Generator workflow
  - HEARTBEAT.md low-queue alert via Paperclip issue comment on MON-8 with once-per-day dedup
affects: [19-threads-pipeline-hardening, 20-topic-recycling]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Schema migration tracking via schema_migrations table with IF NOT EXISTS and ON CONFLICT DO NOTHING"
    - "Once-per-day alert dedup via /tmp sentinel file (date-keyed)"
    - "n8n workflow backup via X-N8N-API-KEY auth, python3 JSON validation, tail rotation to 30 copies"

key-files:
  created:
    - ~/Projects/MoneyDaruma/migrations/003_flow_source_column.sql
    - ~/Projects/MoneyDaruma/scripts/backup-n8n-workflow.sh
    - ~/Projects/MoneyDaruma/backups/n8n/threads-generator-20260408-150832.json
  modified:
    - ~/Projects/MoneyDaruma/agents/social-community-lead/HEARTBEAT.md

key-decisions:
  - "flow_source DEFAULT 'queue' with backfill UPDATE handles all pre-existing post_log rows cleanly"
  - "HEARTBEAT.md alert uses /tmp sentinel file keyed by date (not DB flag) to avoid once-per-day spam without adding DB dependency"
  - "backup-n8n-workflow.sh reads API key from macOS keychain (security find-generic-password) matching existing project pattern"

patterns-established:
  - "Low-queue alert: check < 35 topics, post MON-8 comment via Paperclip API, dedup with /tmp/moneydaruma_low_queue_alert_YYYYMMDD"
  - "Workflow backup: fetch via n8n REST API, validate JSON, rotate to 30 copies"

requirements-completed: []

# Metrics
duration: 15min
completed: 2026-04-08
---

# Phase 19 Plan 02: Operational Tooling Summary

**Schema migration 003 adds flow_source to post_log, n8n workflow backup script saves 21-node JSON to git, and low-queue alert upgraded from echo to Paperclip MON-8 issue comment with once-per-day dedup**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-04-08T06:00:00Z
- **Completed:** 2026-04-08T06:09:27Z
- **Tasks:** 2
- **Files modified:** 4 (MoneyDaruma repo)

## Accomplishments
- Migration 003 created and applied via run-migrations.sh: `flow_source TEXT DEFAULT 'queue'` on post_log with comment, all 3 migrations now tracked in schema_migrations
- backup-n8n-workflow.sh created, executable, tested: fetches workflow JSON via n8n REST API with keychain auth, validates node count, rotates to 30 copies - initial backup captured 21 nodes
- HEARTBEAT.md low-queue alert upgraded from bare `echo` to Paperclip API POST to MON-8 (65c673e7), threshold 35 topics, once-per-day dedup via /tmp sentinel file

## Task Commits

Each task was committed atomically (MoneyDaruma repo):

1. **Task 1: Migration 003, backfill tracking, and n8n backup script** - `87e3acb0` (feat)
2. **Task 2: Low-queue alert as Paperclip issue comment** - `b69beb2c` (feat)

## Files Created/Modified
- `~/Projects/MoneyDaruma/migrations/003_flow_source_column.sql` - Adds flow_source TEXT DEFAULT 'queue' to post_log, backfills NULL rows, adds column comment
- `~/Projects/MoneyDaruma/scripts/backup-n8n-workflow.sh` - Backs up n8n Threads AI Generator workflow JSON to backups/n8n/, validates via python3, rotates 30 copies
- `~/Projects/MoneyDaruma/agents/social-community-lead/HEARTBEAT.md` - Low-queue section: echo replaced with Paperclip API POST + once-per-day dedup
- `~/Projects/MoneyDaruma/backups/n8n/threads-generator-20260408-150832.json` - Initial backup (committed to git)

## Decisions Made
- Used `flow_source DEFAULT 'queue'` with an explicit `UPDATE ... WHERE flow_source IS NULL` backfill to make intent clear even though DEFAULT alone would handle new rows
- Alert dedup uses a /tmp sentinel file keyed by date rather than a DB flag -- avoids DB dependency in HEARTBEAT.md bash, matches hermes agent environment constraints
- Backup script reads n8n API key from macOS keychain (`security find-generic-password`) -- consistent with existing backup-content-db.sh pattern in the same project

## Deviations from Plan

None - plan executed exactly as written. Background agents had already created run-migrations.sh and tracked 001/002 in schema_migrations, so this plan only needed to create and apply 003.

## Issues Encountered
None.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- flow_source column ready for n8n Parse+Validate node to write 'queue' or 'adhoc' on each post
- Low-queue alerting is now Paperclip-native (visible in MON-8 issue feed, not buried in hermes log)
- n8n backup script ready to run before any workflow modifications (19-03 fact-check work)
- Plan 19-03 (fact-check validation) can proceed -- infrastructure prerequisites complete

---
*Phase: 19-threads-pipeline-hardening*
*Completed: 2026-04-08*
