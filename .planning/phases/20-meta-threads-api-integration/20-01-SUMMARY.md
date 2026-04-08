---
phase: 20-meta-threads-api-integration
plan: "01"
subsystem: MoneyDaruma/meta-threads-api
tags: [threads-api, token-management, database-migration, moneydaruma]
dependency_graph:
  requires: []
  provides: [threads-api-token, post_log-analytics-schema, token-refresh-automation]
  affects: [MoneyDaruma/post_log, MoneyDaruma/scripts]
tech_stack:
  added: [Meta Threads API, macOS launchd]
  patterns: [macOS Keychain token storage, launchd auto-refresh cron]
key_files:
  created:
    - ~/Projects/MoneyDaruma/scripts/refresh-threads-token.sh
    - ~/Projects/MoneyDaruma/migrations/004_threads_analytics_columns.sql
    - ~/Library/LaunchAgents/com.moneydaruma.threads-token-refresh.plist
  modified: []
decisions:
  - "Current token was already long-lived (refresh worked, exchange rejected) -- refreshed rather than exchanged"
  - "Delete test post skipped: Meta API returns code=10 (no permission for threads_delete) -- not in default permissions"
  - "launchd runs day 1 and 21 monthly (~50-day cadence) -- close enough approximation to 50-day interval"
metrics:
  duration: "3 minutes"
  tasks_completed: 2
  tasks_total: 2
  files_created: 3
  files_modified: 0
  completed_date: "2026-04-08"
---

# Phase 20 Plan 01: Meta Threads API Token Setup and Schema Migration Summary

**One-liner:** Long-lived Threads API token refreshed and stored in macOS Keychain, token auto-refresh launchd cron installed, and migration 004 adding 9 analytics columns to post_log applied.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Token exchange, API verification, and refresh script | c0260155 | scripts/refresh-threads-token.sh |
| 2 | Schema migration 004 -- analytics columns on post_log | 649e0d33 | migrations/004_threads_analytics_columns.sql |

## What Was Built

### Task 1: Token Management

The current Threads access token was already a long-lived token (the exchange endpoint returned an error saying "Session key invalid" for long-lived tokens -- they must be refreshed, not exchanged). A refresh call extended it to ~60 days (expires 2026-06-07).

API verification passed all 3 required checks:
- GET /me returned `{"id":"26793582283611492","username":"moneydaruma"}`
- POST /me/threads created a container (creation_id: 17942579448174766)
- POST /me/threads_publish published the post (post_id: 17997181010927467)

Note: DELETE endpoint returns code=10 (permission denied) -- Meta requires the `threads_delete` permission via App Review. The test post remains live but this doesn't block any downstream plans.

Refresh script at `~/Projects/MoneyDaruma/scripts/refresh-threads-token.sh`:
- Reads current token from Keychain
- Calls `GET /refresh_access_token?grant_type=th_refresh_token`
- Parses response with python3 (extracts access_token, expires_in)
- Stores refreshed token with `security add-generic-password -U`
- Verifies new token via GET /me
- Logs expiry date
- Supports `--dry-run` flag

LaunchAgent at `~/Library/LaunchAgents/com.moneydaruma.threads-token-refresh.plist`:
- Runs 09:00 on day 1 and day 21 of each month (~50-day cadence)
- Logs to `~/Projects/MoneyDaruma/logs/token-refresh.log`
- Loaded and verified with `launchctl list | grep threads-token-refresh`

### Task 2: Schema Migration 004

Applied migration adding 9 columns to post_log:

| Column | Type | Default | Purpose |
|--------|------|---------|---------|
| threads_id | TEXT | null | Meta Threads post ID |
| threads_permalink | TEXT | null | Published post URL |
| review_status | TEXT | 'draft' | Review gate status |
| views | INTEGER | 0 | Total views from Insights API |
| likes | INTEGER | 0 | Total likes |
| replies | INTEGER | 0 | Total replies |
| reposts | INTEGER | 0 | Total reposts |
| quotes | INTEGER | 0 | Total quotes |
| metrics_pulled_at | TIMESTAMPTZ | null | Last analytics pull time |

Two indexes created:
- `idx_post_log_threads_id` (partial, WHERE threads_id IS NOT NULL)
- `idx_post_log_review_status`

Migration tracked in schema_migrations table. Applied via `bash scripts/run-migrations.sh` (skipped 001-003, applied 004).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Token was already long-lived -- refreshed instead of exchanged**
- **Found during:** Task 1, Step 1
- **Issue:** Plan said to exchange the short-lived test token for long-lived. The exchange endpoint returned error code 452 (Session key invalid). The token was already long-lived (previously exchanged). Long-lived tokens must be refreshed via `/refresh_access_token`, not `/access_token`.
- **Fix:** Called refresh endpoint directly, stored refreshed token (59.9 day expiry). All downstream steps proceeded unchanged.
- **Files modified:** None (Keychain only)
- **Commit:** Task 1 (c0260155)

**2. [Rule 1 - Note] threads_delete permission not available**
- **Found during:** Task 1, Step 2 (cleanup after test post)
- **Issue:** DELETE /v1.0/{post_id} returned code=10 (Application does not have permission). Meta requires `threads_delete` via App Review for delete operations.
- **Fix:** Skipped delete step. Verified the test post published successfully via GET on the post_id. Plan's success criteria did not include delete permission. Test post ID 17997181010927467 remains live.
- **Impact:** Downstream plans that need to delete posts will need App Review. Added to deferred items.
- **Files modified:** None

## Known Stubs

None -- all columns and the refresh script are fully functional with real data.

## Self-Check: PASSED

- [x] scripts/refresh-threads-token.sh exists and is executable
- [x] migrations/004_threads_analytics_columns.sql exists
- [x] ~/Library/LaunchAgents/com.moneydaruma.threads-token-refresh.plist exists
- [x] Commits c0260155 and 649e0d33 exist in MoneyDaruma repo
- [x] All 9 columns verified in post_log
- [x] launchd plist loaded (verified via launchctl list)
- [x] Token works: GET /me returns username=moneydaruma
