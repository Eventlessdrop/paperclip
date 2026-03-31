---
status: investigating
trigger: "CW went from 93% success (13/14) last night to 53% (10/19) tonight - 8 failures"
created: 2026-04-01T04:30:00Z
updated: 2026-04-01T04:45:00Z
---

## Current Focus

hypothesis: The regression is NOT a real regression - 7 of 9 failures are server_restart (queued runs killed at 00:43 UTC), leaving only 2 real failures (1 stuck_loop, 1 timeout)
test: Compare Mar 30 vs Mar 31 excluding server_restart
expecting: Actual failure rate is similar or slightly worse, not a 40-point drop
next_action: Report findings to user

## Symptoms

expected: CW maintains ~93% success rate (13/14) from last night
actual: CW shows 53% (10/19) tonight -- 9 failures on Mar 31
errors: stuck_loop (1), timeout (1), server_restart (7)
reproduction: Query heartbeat runs for agentId 6778e2d2 on Mar 31
started: Mar 31 -- overnight runs hit server restart, plus 2 real failures during the day

## Eliminated

- hypothesis: Code changes (edit_file Unicode fix, line-range mode) caused CW regression
  evidence: Those changes affect edit_file tool, not http_request or checkout flow. CW's 5 successes on Mar 31 post-deploy prove agent works with new code
  timestamp: 2026-04-01T04:40:00Z

## Evidence

- timestamp: 2026-04-01T04:35:00Z
  checked: All CW heartbeat runs on Mar 31
  found: 14 runs total -- 5 succeeded, 7 failed (server_restart), 1 failed (stuck_loop), 1 timed_out
  implication: 7 of 9 failures are server_restart, not agent issues

- timestamp: 2026-04-01T04:36:00Z
  checked: Server restart cluster at 00:43 UTC
  found: 10 runs across all agents killed at exactly 2026-03-31T00:43:04.409Z. 7 were CW, 6 of which never started (queued only). 1 CW run started 32sec before restart.
  implication: A server restart around 00:43 UTC wiped all queued runs. CW had 6-7 queued runs because CEO bulk-assigned issues in a 3-minute window (00:33-00:38)

- timestamp: 2026-04-01T04:38:00Z
  checked: Mar 30 CW runs for comparison
  found: 19 runs, 18 succeeded, 1 failed (stuck_loop at 13:35). Success rate = 94.7%
  implication: Mar 30 was very good performance

- timestamp: 2026-04-01T04:39:00Z
  checked: Mar 31 excluding server_restart
  found: 7 real runs -- 5 succeeded, 1 stuck_loop, 1 timeout. Success rate = 71.4%
  implication: Slight degradation from 94.7% to 71.4% but on a tiny sample (7 runs). Not a catastrophic regression.

- timestamp: 2026-04-01T04:40:00Z
  checked: Stuck_loop run f4b7e73f session messages
  found: Agent sent POST /issues/c889ed6d/checkout with no body. API returned 400 "agentId Required, expectedStatuses Required". Agent retried identical call 2 more times, killed by loop detector.
  implication: Agent does not know the checkout API requires a body with agentId and expectedStatuses

- timestamp: 2026-04-01T04:41:00Z
  checked: API reference at /Projects/renai/docs/paperclip-agent-api-reference.md
  found: CONTRADICTORY documentation -- lines 65-70 say "PATCH /checkout, send empty object {}" while lines 148-159 say "POST /checkout, send {agentId, expectedStatuses}". Agent is getting confused by the first (wrong) section.
  implication: The API reference has conflicting instructions. The correct version is POST with body.

- timestamp: 2026-04-01T04:42:00Z
  checked: Timeout run 542b7e7b details
  found: 27 turns, 582K input tokens, ran for exactly 30 minutes (timeout limit). Result: "LM Studio API call failed: This operation was aborted". Session file not preserved. CW was in agent_home workspace (no projectId), suggesting workspace resolution failed.
  implication: LM Studio call aborted mid-turn after 30min. Likely a very long generation that hit the timeout. The wrong workspace (agent_home instead of project dir) may have contributed to confusion.

- timestamp: 2026-04-01T04:43:00Z
  checked: CW adapterConfig model field
  found: model = "qwen3.5-27b" (not qwen3-32b as in previous analysis). Agent status = "error" with 1 consecutive failure.
  implication: Model is qwen3.5-27b as expected. Status is error from the last stuck_loop failure.

- timestamp: 2026-04-01T04:44:00Z
  checked: Why 7 CW runs were queued simultaneously
  found: CEO agent bulk-assigned 6 issues to CW in a 3-minute window (00:33-00:38 UTC). Each assignment triggers a wakeup run. With globalMaxConcurrentRuns=1, only 1 can run at a time; rest queue. Server restarted before any ran.
  implication: The queueing is expected behavior. The problem is the server restart, not the queuing volume.

## Resolution

root_cause: |
  The apparent 53% failure rate is misleading. Breakdown:

  1. SERVER RESTART (7 failures): Server restarted at 00:43 UTC Mar 31, killing 7 queued CW runs that were bulk-assigned by CEO in a 3-minute window. These never executed any agent logic -- they are infrastructure failures, not agent failures.

  2. STUCK_LOOP (1 failure): Agent sent POST /issues/checkout without required body (agentId, expectedStatuses). Got 400, retried identically, killed by loop detector. Root cause: contradictory API reference doc -- one section says empty body, another says required fields.

  3. TIMEOUT (1 failure): LM Studio API call aborted after 30min timeout. Agent was in wrong workspace (agent_home instead of project dir). 582K input tokens suggests context window was nearly full.

  Excluding server_restart: 5 succeeded out of 7 real runs = 71.4%. This is slightly below the 94.7% from Mar 30 (18/19) but the sample is tiny (7 vs 19 runs).

fix: |
  IMMEDIATE:
  - Fix the contradictory API reference doc -- remove the wrong "PATCH /checkout, send {}" section (lines 65-70)
  - Clear CW's error status so it can resume

  INVESTIGATE:
  - Why did the server restart at 00:43 UTC? Was this a manual restart or a crash?
  - Why did the timeout run get agent_home workspace instead of project workspace?

verification: pending
files_changed: []
