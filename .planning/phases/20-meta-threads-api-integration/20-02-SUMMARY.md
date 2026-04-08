---
phase: 20-meta-threads-api-integration
plan: "02"
subsystem: MoneyDaruma/meta-threads-api
tags: [threads-api, n8n, workflow, publishing, reply-chaining]
dependency_graph:
  requires: [threads-api-token, post_log-analytics-schema]
  provides: [threads-direct-publisher-workflow, threads-reply-chain-publishing]
  affects: [MoneyDaruma/post_log, MoneyDaruma/scripts, MoneyDaruma/backups]
tech_stack:
  added: [n8n SplitInBatches, n8n Code node helpers.httpRequest]
  patterns: [reply_to_id chaining, form-encoded Threads API calls, n8n node reference via $()]
key_files:
  created:
    - ~/Projects/MoneyDaruma/backups/n8n/threads-direct-publisher-20260408-203007.json
  modified:
    - ~/Projects/MoneyDaruma/scripts/refresh-threads-token.sh
decisions:
  - "Use helpers.httpRequest (not $helpers.httpRequest) in n8n Code node sandbox -- $ prefix is incorrect"
  - "Read Webhook body via $('Receive Posts').first().json.body.posts -- Set Token node overwrites $input"
  - "Build Response reads from $('Publish Thread or Single').all() -- SplitInBatches done output is {success:true}, not the per-item results"
  - "PostgreSQL UPDATE with ORDER BY LIMIT 1 requires subquery -- direct UPDATE does not support ORDER BY in Postgres"
  - "Workflow ID YUMdYykXx3zG4mIR -- use for future updates and token refresh sync"
metrics:
  duration: "35 minutes"
  tasks_completed: 1
  tasks_total: 2
  files_created: 1
  files_modified: 1
  completed_date: "2026-04-08"
---

# Phase 20 Plan 02: Threads Direct Publisher Workflow Summary

**One-liner:** n8n workflow 'Threads Direct Publisher' (ID: YUMdYykXx3zG4mIR) built with 8 nodes that posts 4-post reply chains and standalone posts to Meta Threads API via reply_to_id chaining, updates post_log, and syncs token on refresh.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Create Threads Direct Publisher n8n workflow | a90f51b3 (MoneyDaruma) | scripts/refresh-threads-token.sh, backups/n8n/threads-direct-publisher-*.json |

## Checkpoint Reached

**Task 2: checkpoint:human-verify** -- Awaiting visual verification of thread post structure on Threads.

## What Was Built

### Threads Direct Publisher Workflow (ID: YUMdYykXx3zG4mIR)

Active n8n workflow at `http://localhost:5678/webhook/threads-publish` with 8 nodes:

| Node | Type | Purpose |
|------|------|---------|
| Receive Posts | Webhook (POST) | Accepts {posts:[...]} payload |
| Set Token | Set | Stores access_token + api_base |
| Split Posts | Code | Splits posts array into individual items for loop |
| Loop: Publish Posts | SplitInBatches | Processes one post at a time (rate limit safety) |
| Publish Thread or Single | Code | Creates+publishes via Threads API with reply_to_id chaining |
| Update post_log | Postgres | Sets threads_id, threads_permalink, review_status='published' |
| Build Response | Code | Aggregates results from all processed posts |
| Send Response | Respond to Webhook | Returns {published, failed, total, results[]} |

**Webhook URL:** `http://localhost:5678/webhook/threads-publish`

**Payload format (same as Publer scheduler):**
```json
{
  "posts": [{
    "text": "...",
    "is_thread": true,
    "thread_posts": ["Post 1", "Post 2", "Post 3", "Post 4"],
    "topic_id": "uuid",
    "post_type": "...",
    "content_mix": "..."
  }]
}
```

**Response format:**
```json
{"published": 1, "failed": 0, "total": 1, "results": [{"topic_id": "...", "threads_id": "...", "permalink": "https://..."}]}
```

**Threading pattern:** For `is_thread: true`, posts are published as reply chain:
1. Create container for Post 1 (no reply_to_id)
2. Publish Post 1 -> get published_id_1
3. Create container for Post 2 (reply_to_id = published_id_1)
4. Publish Post 2 -> get published_id_2
5. Repeat for Posts 3 and 4

**Token refresh sync:** `refresh-threads-token.sh` now has a Step 6 that:
1. GETs workflow YUMdYykXx3zG4mIR from n8n
2. Finds Set Token node's access_token assignment
3. Updates the value with the new token
4. PUTs the workflow back

### Verified Behavior

Standalone post test passed:
```json
{"published":1,"failed":0,"total":1,"results":[{"topic_id":"test-standalone-001","threads_id":"17947543650133593","permalink":"https://www.threads.com/@moneydaruma/post/DW3nfRdk0sA"}]}
```

4-post thread test awaiting human verification (checkpoint).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] URLSearchParams not available in n8n Code node sandbox**
- **Found during:** Task 1, first test run
- **Issue:** n8n Code node (vm2 sandbox) does not have Web API globals like URLSearchParams
- **Fix:** Used manual form encoding via `Object.keys(obj).map(k => encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&')`
- **Files modified:** Workflow Set Token node (inline fix)
- **Commit:** a90f51b3

**2. [Rule 1 - Bug] $helpers is not defined -- should be helpers (no $ prefix)**
- **Found during:** Task 1, second test run
- **Issue:** n8n sandbox context exposes `helpers` not `$helpers`; `$helpers` is undefined
- **Fix:** Changed all `$helpers.httpRequest()` calls to `helpers.httpRequest()`
- **Files modified:** Publish Thread or Single node code (inline fix)
- **Commit:** a90f51b3

**3. [Rule 1 - Bug] Split Posts read from wrong input node**
- **Found during:** Task 1, third test run
- **Issue:** Set Token replaces `$input` with `{access_token, api_base}`, losing the webhook posts. Split Posts used `$input.first().json.posts` which was empty.
- **Fix:** Changed to `$('Receive Posts').first().json.body.posts` to read from the correct upstream node
- **Files modified:** Split Posts node code (inline fix)
- **Commit:** a90f51b3

**4. [Rule 1 - Bug] PostgreSQL UPDATE with ORDER BY LIMIT 1 is invalid syntax**
- **Found during:** Task 1, first DB execution
- **Issue:** PostgreSQL does not support `ORDER BY ... LIMIT 1` directly in UPDATE statements
- **Fix:** Changed to subquery: `WHERE id = (SELECT id FROM post_log WHERE ... ORDER BY created_at DESC LIMIT 1)`
- **Files modified:** Update post_log node SQL (inline fix)
- **Commit:** a90f51b3

**5. [Rule 1 - Bug] Build Response read from wrong source -- SplitInBatches done output is {success:true}**
- **Found during:** Task 1, fourth test run
- **Issue:** `$input.all()` in Build Response returns the SplitInBatches "done" trigger data (a single `{success:true}` item), not the per-post results
- **Fix:** Changed to `$('Publish Thread or Single').all()` to access all published items
- **Files modified:** Build Response node code (inline fix)
- **Commit:** a90f51b3

## Known Stubs

None -- workflow is fully functional for standalone posts. 4-post threading awaiting human verification checkpoint before declaring complete.

## Self-Check: PASSED

- [x] Workflow YUMdYykXx3zG4mIR exists and is active in n8n
- [x] Webhook at http://localhost:5678/webhook/threads-publish responds
- [x] Standalone post test: published=1, threads_id present, permalink present
- [x] Backup at ~/Projects/MoneyDaruma/backups/n8n/threads-direct-publisher-20260408-203007.json
- [x] refresh-threads-token.sh updated with Step 6 (n8n sync)
- [x] Commit a90f51b3 in MoneyDaruma repo
