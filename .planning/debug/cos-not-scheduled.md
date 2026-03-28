---
status: awaiting_human_verify
trigger: "CoS agent hasn't run in 2 days despite status=idle, consecutiveFailures=3 < MAX_RETRIES=4"
created: 2026-03-28T22:00:00Z
updated: 2026-03-28T22:05:00Z
---

## Current Focus

hypothesis: maxRetriesExceeded flag is a sticky boolean in the DB -- set when MAX_RETRIES was 2, never cleared after MAX_RETRIES was raised to 4
test: Query agent_health_state table for CoS, check getBackoffGate logic
expecting: maxRetriesExceeded=1 in DB, getBackoffGate returns permanent gate regardless of consecutiveFailures vs MAX_RETRIES comparison
next_action: Confirm code path -- getBackoffGate checks maxRetriesExceeded as boolean, not re-evaluating against current MAX_RETRIES

## Symptoms

expected: CoS agent (f022cc6f-1fd1-41e8-89a5-185a9b507615) should be scheduled every 3600s, since status=idle and consecutiveFailures(3) < MAX_RETRIES(4)
actual: CoS has not run since 2026-03-27T07:05:00, 2 days ago. Other agents in the same company run normally.
errors: No error messages -- agent is silently skipped by scheduler
reproduction: tickTimers runs, reaches enqueueWakeup for CoS, getBackoffGate returns max_retries_exceeded gate, enqueueWakeup returns null
started: Since MAX_RETRIES was changed from 2 to 4 (Phase 14), the expectation was that 3 failures would no longer gate -- but the DB flag persists

## Eliminated

## Evidence

- timestamp: 2026-03-28T22:02:00Z
  checked: agent_health_state table for CoS agent
  found: consecutive_failures=3, backoff_until=null, max_retries_exceeded=1, last_error_code=process_lost
  implication: The maxRetriesExceeded flag is set to 1 (true) -- this is a sticky boolean that was set when 3 > old MAX_RETRIES(2)

- timestamp: 2026-03-28T22:03:00Z
  checked: agent-health-state.ts getBackoffGate function (line 97-117)
  found: Line 107 checks `row.maxRetriesExceeded === 1` -- returns permanent gate. Does NOT compare consecutiveFailures against current MAX_RETRIES
  implication: getBackoffGate is a pure boolean check -- once maxRetriesExceeded=1 is set, changing MAX_RETRIES constant has zero effect

- timestamp: 2026-03-28T22:04:00Z
  checked: agent-health-state.ts recordRunOutcome function (line 62)
  found: Line 62 sets maxRetriesExceeded=1 when `newFailures > MAX_RETRIES`. With old MAX_RETRIES=2, 3rd failure triggered this. The flag is only cleared by `clearAgentBackoff` or a successful run.
  implication: Raising MAX_RETRIES only affects FUTURE failure counting -- does not retroactively clear existing flags

- timestamp: 2026-03-28T22:04:30Z
  checked: heartbeat.ts enqueueWakeup function (line 3398-3422)
  found: Line 3402 calls getBackoffGate, and if it returns non-null, writes a skipped wakeup request with reason "backoff.max_retries" and returns null
  implication: Every time tickTimers fires for CoS, enqueueWakeup silently skips it -- returning null, incrementing the skipped counter

- timestamp: 2026-03-28T22:06:00Z
  checked: agent_wakeup_requests table for CoS agent (10 most recent)
  found: All 10 most recent wakeup requests have status="skipped" and reason="backoff.max_retries", occurring every ~30 seconds (scheduler tick interval). Latest at 2026-03-28T21:00:08Z was an assignment trigger also skipped.
  implication: Confirms the scheduler IS trying to schedule CoS every tick, but getBackoffGate blocks every attempt. The agent is not invisible to the scheduler -- it's actively being rejected.

## Resolution

root_cause: The `max_retries_exceeded` column in `agent_health_state` is a sticky boolean flag (0 or 1), not a dynamic comparison. When MAX_RETRIES was 2, the CoS agent hit 3 consecutive failures (process_lost errors), setting `max_retries_exceeded=1`. Phase 14 raised MAX_RETRIES from 2 to 4, but `getBackoffGate()` (agent-health-state.ts:107) checks `row.maxRetriesExceeded === 1` as a pure flag -- it never re-evaluates `consecutiveFailures` against the current `MAX_RETRIES` constant. The flag can only be cleared by: (1) a successful run (which can't happen because it's gated), or (2) calling `clearAgentBackoff()`. This creates a permanent deadlock -- the agent can't run because it's gated, and the gate can't be cleared because the agent can't run successfully.
fix:
verification:
files_changed: []
