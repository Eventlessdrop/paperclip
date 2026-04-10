---
phase: 20-meta-threads-api-integration
plan: "03"
subsystem: MoneyDaruma/meta-threads-api
tags: [threads-api, n8n, review-gate, heartbeat, human-in-the-loop]
dependency_graph:
  requires: [threads-direct-publisher-workflow, post_log-analytics-schema]
  provides: [generator-review-gate, scl-publish-flow]
  affects: [MoneyDaruma/post_log, MoneyDaruma/agents/social-community-lead, n8n/kggR4uZQuBStBu3Z]
tech_stack:
  added: []
  patterns: [review_status pending/approved gate, Paperclip issue-as-review-request, publish-before-generate heartbeat pattern]
key_files:
  created:
    - ~/Projects/MoneyDaruma/backups/n8n/threads-generator-20260410-161909.json
    - ~/Projects/MoneyDaruma/backups/n8n/threads-generator-20260410-162057.json
  modified:
    - ~/Projects/MoneyDaruma/agents/social-community-lead/HEARTBEAT.md
    - n8n workflow kggR4uZQuBStBu3Z (Generator -- via API PUT)
decisions:
  - "Build Review Issue inherits node ID 'node-build-payload' and position from Build Scheduler Payload -- IDs do not need to match names in n8n"
  - "PUT /api/v1/workflows/:id only accepts executionOrder in settings -- other settings fields (callerPolicy, availableInMCP, binaryMode) cause 400 Bad Request"
  - "Loop: Process Topics output[0] connects to Build Review Issue (done output) -- existing connection map was already correct after key rename"
  - "Publisher webhook uses localhost:5678 not chocolatefinance.app.n8n.cloud -- corrected per critical_context note"
metrics:
  duration: "15 minutes"
  tasks_completed: 2
  tasks_total: 2
  files_created: 2
  files_modified: 2
  completed_date: "2026-04-10"
---

# Phase 20 Plan 03: Generator Review Gate and SCL Publish Flow Summary

**One-liner:** Generator workflow rewired to set review_status='pending' and create a Paperclip review issue instead of calling Publer, and SCL HEARTBEAT.md updated to publish approved posts before generating new ones.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Modify Generator workflow to route through review gate | f15f8e56 (MoneyDaruma) | backups/n8n/threads-generator-*.json |
| 2 | Rewrite HEARTBEAT.md with review gate and publish flow | fd0ff746 (MoneyDaruma) | agents/social-community-lead/HEARTBEAT.md |

## What Was Built

### Task 1: Generator Workflow (kggR4uZQuBStBu3Z) Modifications

Four changes applied via n8n API PUT:

**1. DB Insert Post: review_status='pending'**
- Added `"review_status": "pending"` to the columns value mapping
- All new post_log entries now enter with review_status='pending'

**2. Build Scheduler Payload -> Build Review Issue**
- Renamed node and updated connections map key
- Replaced jsCode with logic that builds a markdown review issue body
- Issue body format: numbered posts with full thread text, approve/reject instructions
- Issue title: "Threads for [date] -- N posts ready"
- Output: `{ date, generated, failed, review_body, review_title, posts }`

**3. Call Threads Scheduler -> Create Review Issue**
- Renamed node and updated connections map key + all connection targets
- Changed from POST to Publer webhook to POST to Paperclip API
- URL: `http://127.0.0.1:3100/api/companies/c41a54b8-88f8-49f4-88e3-22b7377a76ab/issues`
- Body: `{ title: $json.review_title, description: $json.review_body }`
- Timeout: 30000ms, neverError: true

**4. Build Final Response updated**
- Changed from reading `$('Call Threads Scheduler')` to `$('Build Review Issue')`
- Returns `{ generated, review_issue_created: true, review_issue_title, failed, scheduled: 0 }`
- `scheduled: 0` maintained for backward compatibility with any callers checking that field

Backups saved:
- Pre-modification: `threads-generator-20260410-161909.json`
- Post-modification: `threads-generator-20260410-162057.json`

Publer scheduler workflow WzcPN4zM6IaoQEf1 confirmed untouched and still active.

### Task 2: SCL HEARTBEAT.md Rewrite

Restructured from 5 steps to 6 steps with new publish-approved step at the top:

| Step | Description |
|------|-------------|
| 1 | Context Check (unchanged) |
| 2 | Publish Approved Posts (NEW) |
| 3 | Select Today's Topics (was step 2, logic unchanged) |
| 4 | Trigger n8n Generation (was step 3, updated expected response) |
| 5 | Mark Topics Used (was step 4, unchanged) |
| 6 | Comment on MON-8 (was step 5, updated to report published + generated counts) |

**Step 2 (Publish Approved Posts):**
- Queries post_log WHERE review_status = 'approved' ORDER BY created_at ASC
- Builds JSON payload with post content (post1-post4, standalone flag) for each approved post
- Calls Threads Direct Publisher at `http://localhost:5678/webhook/threads-publish`
- Sets PUB_RESULT variable for use in step 6 comment
- If no approved posts: echo and proceed to step 3

**Topic selection logic preserved exactly:**
- Educational/relatable/personal mix (70/20/10% weekly target)
- Personal posts Mon/Wed/Fri via date +%u
- Fallback to second relatable if no personal topics available
- Low-queue alert via /tmp sentinel file (once per day)

**Updated MON-8 comment format:**
```
Daily Threads - YYYY-MM-DD

Published (from approved): N
Generated (pending review): N/5
Failed: N
Topics remaining: N
```

**Rules updated:**
- NEVER publish posts that are not review_status='approved'
- Publishing happens BEFORE generation
- Removed "shadow mode draft:true" rule (review gate replaces shadow mode)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] n8n PUT /api/v1/workflows rejects additional settings properties**
- **Found during:** Task 1, first PUT attempt
- **Issue:** PUT with `settings: { executionOrder: "v1", callerPolicy: "...", availableInMCP: false, binaryMode: "separate", timeSavedMode: "fixed" }` returned 400 "request/body/settings must NOT have additional properties"
- **Fix:** Stripped settings to `{ executionOrder: "v1" }` only. Other settings fields are stored by n8n internally and not accepted via the public API.
- **Files modified:** None (payload construction only)
- **Commit:** f15f8e56

**2. [Rule 1 - Correction] Publisher webhook uses localhost:5678 not chocolatefinance.app.n8n.cloud**
- **Found during:** Task 2, writing HEARTBEAT.md
- **Issue:** The plan template showed `https://chocolatefinance.app.n8n.cloud/webhook/threads-publish` but the critical_context note explicitly states to use `http://localhost:5678` for all n8n calls
- **Fix:** Used `http://localhost:5678/webhook/threads-publish` in HEARTBEAT.md
- **Files modified:** HEARTBEAT.md
- **Commit:** fd0ff746

## Known Stubs

None -- both the workflow and HEARTBEAT.md are fully wired with real data paths. The review gate will be fully functional once Jason approves the first batch of posts.

## Self-Check: PASSED

- [x] Generator workflow kggR4uZQuBStBu3Z has 'Build Review Issue' node
- [x] Generator workflow kggR4uZQuBStBu3Z has 'Create Review Issue' node
- [x] 'Call Threads Scheduler' node removed
- [x] 'Build Scheduler Payload' node removed
- [x] DB Insert Post columns.value.review_status = 'pending'
- [x] Create Review Issue URL = http://127.0.0.1:3100/api/companies/c41a54b8-.../issues
- [x] HEARTBEAT.md has review_status references (2 occurrences)
- [x] HEARTBEAT.md has threads-publish webhook reference
- [x] HEARTBEAT.md has 'Publish Approved Posts' step
- [x] Publer scheduler WzcPN4zM6IaoQEf1 still active and untouched
- [x] Pre-modification backup: threads-generator-20260410-161909.json
- [x] Post-modification backup: threads-generator-20260410-162057.json
- [x] Commits f15f8e56 and fd0ff746 in MoneyDaruma repo
- [x] No em dashes in HEARTBEAT.md
