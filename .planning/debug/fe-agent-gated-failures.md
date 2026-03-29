---
status: investigating
trigger: "Investigate why the Founding Engineer (FE) agent has 4 consecutive failures and hasn't run since 2026-03-27"
created: 2026-03-27T21:00:00Z
updated: 2026-03-29T12:15:00Z
---

## Current Focus

hypothesis: CONFIRMED -- Three factors explain FE's state: (1) dual-instance reaper double-counted failures, (2) sticky max_retries_exceeded flag gated FE, (3) working hours prevent runs until 23:00 JST
test: All evidence collected and verified
expecting: n/a
next_action: Report findings, recommend fixes for dual-instance reaper issue

## Symptoms

expected: FE agent should continue running heartbeats and processing issues
actual: FE agent idle with 4 consecutive failures, last heartbeat 2026-03-27T20:16:32, not running since
errors: 4 consecutive failures -- lmstudio_connection_error (x3), lmstudio_api_error (x1), inflated by dual-instance double-counting
reproduction: Agent stopped being scheduled after health state shows max_retries_exceeded=1
started: 2026-03-27 when LM Studio was unreachable during 19:00-20:16 window

## Eliminated

- hypothesis: The gating comparison uses >= (so 4 >= 4 gates)
  evidence: Code at agent-health-state.ts line 62 uses `>` (strictly greater than). With MAX_RETRIES=4, the gate sets mre=1 when newFailures > 4, i.e., at the 5th failure.
  timestamp: 2026-03-29T07:05:00Z

- hypothesis: FE has a backoffUntil in the future
  evidence: DB shows backoff_until=null for FE. Global sentinel backoff expired at 2026-03-27T20:21:32.
  timestamp: 2026-03-29T07:06:00Z

- hypothesis: FE is still gated after the 07:12 fix
  evidence: Commit 1696ce6b changed getBackoffGate to use dynamic `consecutiveFailures > MAX_RETRIES` instead of sticky flag. With cf=4, MAX_RETRIES=4, 4 > 4 = false. FE is NOT gated by backoff anymore.
  timestamp: 2026-03-29T12:00:00Z

## Evidence

- timestamp: 2026-03-29T07:00:00Z
  checked: agent-health-state.ts gating logic (line 62)
  found: Gate fires when `newFailures > MAX_RETRIES` (5th failure at MAX_RETRIES=4). On March 27, MAX_RETRIES was 2 (changed to 4 on March 28 at 16:14 in commit 7110070d).
  implication: With old MAX_RETRIES=2, the gate triggered on the 3rd increment (newFailures=3 > 2).

- timestamp: 2026-03-29T07:01:00Z
  checked: agent_health_state DB for FE (7fb8f0be)
  found: consecutive_failures=4, max_retries_exceeded=1, backoff_until=null, last_error_code=lmstudio_connection_error, updated_at=2026-03-27T20:16:32.840Z
  implication: The sticky max_retries_exceeded flag was set under the old MAX_RETRIES=2 threshold, and remained set even after MAX_RETRIES was raised to 4.

- timestamp: 2026-03-29T07:03:00Z
  checked: FE heartbeat run history (chronological)
  found: SUCCESS@14:45, FAIL@15:51(conn_err), FAIL@17:11(api_err), SUCCESS@18:12, FAIL@19:00(conn_err), FAIL@20:00(conn_err). Only 2 failures after the 18:12 success.
  implication: 2 real failures cannot produce consecutive_failures=4 -- failures were double-counted.

- timestamp: 2026-03-29T07:05:00Z
  checked: Server logs for reaper activity
  found: Port 3100 instance reaped FE run 05173776 at 19:05:54 and run ec24ccec at 20:05:54. These same runs were also finalized by the port 3101 instance's normal execution path at 19:18 and 20:16 respectively.
  implication: Each failure was processed by BOTH server instances, doubling the failure count.

- timestamp: 2026-03-29T07:07:00Z
  checked: Dual-instance architecture
  found: Two Paperclip servers running (PID 2915 on port 3100, PID 61711 on port 3101). Both share the same Postgres DB but have separate in-memory activeRunExecutions sets. Instance A starts a run -> instance B's reaper sees it as orphaned -> both call recordRunOutcome.
  implication: This is a systemic bug. Any agent run that takes time to complete (e.g., LM Studio timeout) can be double-counted.

- timestamp: 2026-03-29T07:08:00Z
  checked: Exact failure count trace (with MAX_RETRIES=2 on March 27)
  found: After 18:12 success (cf=0): (1) reaper cf=1, (2) exec cf=2, (3) reaper cf=3 [3>2=true, mre SET TO 1], (4) exec cf=4 [4>2=true, mre=1]. Total: 4 increments from 2 real failures. mre=1 triggered on 3rd increment.
  implication: The 3rd and 4th increments were phantom -- caused by dual-instance double-counting.

- timestamp: 2026-03-29T12:05:00Z
  checked: Wakeup requests for FE after the 07:12 fix
  found: ZERO wakeup requests for FE after 2026-03-28T21:00. The most recent FE wakeup was at 21:00:08 on March 28, skipped with reason "backoff.max_retries" (before the fix).
  implication: FE hasn't been attempted since the fix was deployed.

- timestamp: 2026-03-29T12:08:00Z
  checked: Platform working hours settings
  found: workingHoursEnabled=true, start=23:00, end=06:00, timezone=Asia/Tokyo. Agents only run during this nightly window.
  implication: FE hasn't run since the fix because working hours haven't opened yet (it's currently ~21:00 JST). FE will be attempted at 23:00 JST tonight.

- timestamp: 2026-03-29T12:10:00Z
  checked: FE's assigned issues
  found: FE has active issues in todo (7), in_progress (4), blocked (3), plus 1 backlog. The blocked issues count as "active" for the no_work pre-check (ACTIVE_ISSUE_STATUSES_FOR_PRECHECK includes "blocked").
  implication: FE has plenty of work to pick up. The blocked issues won't prevent scheduling -- the agent can work on non-blocked issues.

## Resolution

root_cause: THREE factors combined:

**1. Dual-instance reaper double-counts failures (platform bug):** Two Paperclip server instances (ports 3100 and 3101) share the same Postgres DB but have separate in-memory activeRunExecutions sets. When instance A starts a run, instance B's orphan reaper doesn't see it in its own memory and falsely marks the run as orphaned. Both instances then call recordRunOutcome(), incrementing consecutiveFailures twice per actual failure. This turned 2 real LM Studio failures into 4 recorded failures.

**2. Sticky max_retries_exceeded flag (now fixed):** Under the old MAX_RETRIES=2, the 3rd phantom increment (newFailures=3 > 2) set max_retries_exceeded=1 permanently. When MAX_RETRIES was raised to 4, the flag remained set. Commit 1696ce6b (today 07:12) fixed this by switching getBackoffGate to use dynamic `consecutiveFailures > MAX_RETRIES` instead of the sticky flag.

**3. Working hours prevent immediate recovery:** Platform working hours are 23:00-06:00 JST. FE will be automatically scheduled when the window opens tonight. The dynamic gate fix means cf=4 with MAX_RETRIES=4 no longer blocks (4 > 4 = false).

**Underlying infrastructure failures:** LM Studio at localhost:1234 was genuinely unreachable during 19:00-20:16 on March 27 (2 connection errors). One earlier failure at 17:11 was an API error (400 Bad Request, model crash).

fix:
- The sticky flag issue is already fixed (commit 1696ce6b).
- FE will auto-recover at 23:00 JST tonight.
- To manually clear FE immediately: call clearAgentBackoff(db, '7fb8f0be-94eb-4fa2-a92c-bd97f333f69a')
- The dual-instance reaper double-counting remains unfixed and will affect any future failures.

verification:
files_changed: []
