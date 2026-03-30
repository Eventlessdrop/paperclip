---
status: investigating
trigger: "CEO agent validation error and process lost failures. Validation error: expected object, received undefined. Process lost -- server may have restarted."
created: 2026-03-27T00:00:00Z
updated: 2026-03-29T22:00:00Z
---

## Current Focus

hypothesis: CONFIRMED -- two separate root causes identified. See Resolution.
test: n/a
expecting: n/a
next_action: Report findings to user

## Symptoms

expected: CEO agent completes heartbeat runs successfully, calling Paperclip API endpoints with valid JSON bodies
actual: Validation error {"error":"Validation error","details":[{"code":"invalid_type","expected":"object","received":"undefined","path":[],"message":"Required"}]} followed by "Failure details: Error: Process lost -- server may have restarted"
errors: Validation error (invalid_type, expected object, received undefined), Process lost -- server may have restarted
reproduction: CEO agent b9ecf192-f621-4629-9778-286beeff532d running heartbeats with qwen3.5-27b model (thinking ON). 7 runs total, 4 succeeded, 2 failed (1 process_lost, 1 stuck_loop), 1 running.
started: After switching from qwen3-32b to qwen3.5-27b model

## Eliminated

- hypothesis: Model is sending malformed JSON in request body
  evidence: The body JSON itself is valid -- {"assigneeAgentId":"...","status":"todo"}. The issue is that the body is not parsed by Express because Content-Type header is missing.
  timestamp: 2026-03-29T22:00:00Z

- hypothesis: Server restart caused process_lost
  evidence: Run 07d511f8 continued writing log entries past the reap timestamp (21:37-21:43 vs reap at 21:35:47). If server had restarted, the in-process lmstudio_direct loop would have been killed.
  timestamp: 2026-03-29T22:00:00Z

## Evidence

- timestamp: 2026-03-29T21:50:00Z
  checked: CEO run history via API (7 runs total)
  found: |
    Run 07d511f8: failed, process_lost, started 21:30:17, finished 21:35:47
    Run 4c04c427: failed, stuck_loop, started 13:35:14, finished 13:38:22
    Run 0af35b22: failed, process_lost (retry of 07d511f8), started 21:38:39, finished 21:43:47
    Run 41bce3ab: succeeded (heartbeat_timer)
    Run d2abd748: succeeded (morning digest)
    Run 695c2c25: succeeded (issue_assigned)
  implication: Two types of failure -- stuck_loop (endpoint repetition) and process_lost

- timestamp: 2026-03-29T21:55:00Z
  checked: Log for process_lost run 07d511f8
  found: |
    Three PATCH /api/issues/:id calls via http_request tool all returned 400:
    1. PATCH /api/issues/a075c86f... at 21:34:14 -- 400 Validation error (expected object, received undefined)
    2. Same endpoint retried at 21:35:41 -- same 400
    3. PATCH /api/issues/eebca841... at 21:37:42 -- same 400
    Model then switched to run_command with curl -X PATCH -H "Content-Type: application/json" and it SUCCEEDED at 21:40:24.
  implication: The http_request tool does NOT auto-set Content-Type: application/json header

- timestamp: 2026-03-29T21:57:00Z
  checked: execHttpRequest in packages/adapters/lmstudio-direct/src/server/tools.ts (lines 406-429)
  found: |
    Headers are passed through from model input without modification.
    No auto-detection of Content-Type based on body content.
    fetch() sends body as string without Content-Type, so express.json() middleware does not parse it.
    req.body remains undefined, Zod validation fails with "expected object, received undefined".
  implication: This is a bug in the http_request tool -- should auto-add Content-Type: application/json when body is provided

- timestamp: 2026-03-29T21:58:00Z
  checked: Model's PATCH request headers
  found: |
    Model sends: {"Authorization": "Bearer $PAPERCLIP_API_KEY", "X-Paperclip-Run-Id": "$PAPERCLIP_RUN_ID"}
    Missing: Content-Type: application/json
    The body is valid JSON string: {"assigneeAgentId": "...", "status": "todo"}
  implication: Model doesn't know to add Content-Type header. Neither Qwen3-32B nor Qwen3.5-27B would -- this is a tool bug, not a model bug.

- timestamp: 2026-03-29T22:00:00Z
  checked: Retry run 0af35b22 log
  found: |
    POST /api/issues/:id/checkout with body {"agentId":"..."} -- missing expectedStatuses field.
    This is the model not knowing the checkout schema (separate from Content-Type bug).
  implication: Secondary issue -- model doesn't know all API schemas

- timestamp: 2026-03-29T22:02:00Z
  checked: process_lost reaper logic in heartbeat.ts (reapOrphanedRuns, line 1941+)
  found: |
    Periodic reaper checks every heartbeatSchedulerIntervalMs.
    Stale threshold: 5 minutes (staleThresholdMs: 5 * 60 * 1000).
    Run 07d511f8 started at 21:30:17, reaped at 21:35:47 (5 min 30 sec).
    activeRunExecutions.has(run.id) should have been true during execution.
    BUT: heartbeatService(db) is instantiated MULTIPLE TIMES -- routes/agents.ts, routes/issues.ts, routes/approvals.ts, services/routines.ts, index.ts each create their own instance with their own activeRunExecutions set.
    The index.ts instance runs the reaper but the routes instance may handle the wakeup execution.
  implication: Multiple heartbeatService instances with separate in-memory sets could cause the reaper in one instance to not see runs tracked in another. Needs further investigation.

- timestamp: 2026-03-29T22:05:00Z
  checked: stuck_loop run 4c04c427 log
  found: |
    CEO queried issues by goalId repeatedly (3cf93ba6, f57bdfaa, then tried Content Pipeline goal).
    Loop detector triggered after 4 consecutive hits to same endpoint pattern.
    This is Qwen3.5-27b behavior -- it iterates through each goal checking issues, which hits the same endpoint pattern.
  implication: stuck_loop is model behavior interacting with loop detection. Not a backend bug.

## Resolution

root_cause: |
  TWO ROOT CAUSES:

  1. VALIDATION ERROR (primary, fixable in Paperclip):
     The lmstudio_direct adapter's http_request tool (packages/adapters/lmstudio-direct/src/server/tools.ts, execHttpRequest function) does not auto-set Content-Type: application/json when a body is provided.
     The model sends PATCH/POST requests with JSON body but omits Content-Type header.
     Express's express.json() middleware only parses bodies with Content-Type: application/json.
     Without it, req.body is undefined, and Zod validation fails with "expected object, received undefined".
     This is NOT model-specific -- any model using http_request with a body would hit this.
     Proof: same run succeeds when model falls back to curl with -H "Content-Type: application/json".

  2. PROCESS LOST (secondary, needs further investigation):
     lmstudio_direct runs are being reaped as process_lost after ~5 minutes.
     The runs are actually still running (logs show continued API activity past reap time).
     Most likely cause: heartbeatService() is instantiated multiple times, each with its own activeRunExecutions set. The reaper in one instance cannot see runs tracked in another.
     Alternative: run.updatedAt is not updated during execution, so the stale threshold fires.

fix: |
  For validation error: In execHttpRequest (tools.ts line 406-429), auto-add Content-Type: application/json when body is provided and no Content-Type header is set.

  Suggested code change in execHttpRequest:
    // Auto-set Content-Type for JSON bodies
    if (body && !headers["Content-Type"] && !headers["content-type"]) {
      headers["Content-Type"] = "application/json";
    }

verification:
files_changed: []
