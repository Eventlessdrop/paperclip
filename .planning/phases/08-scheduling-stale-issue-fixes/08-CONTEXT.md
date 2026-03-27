# Phase 8: Scheduling & Stale Issue Fixes - Context

**Gathered:** 2026-03-24
**Status:** Ready for planning

<domain>
## Phase Boundary

Fix the heartbeat scheduling over-firing bug and stale issue retry loop so agents fire at their configured interval and skip already-completed work. Two root causes in heartbeat.ts, no new features.

</domain>

<decisions>
## Implementation Decisions

### Duplicate enqueue prevention (SCHED-01)
- **D-01:** Add an explicit queued/running check in tickTimers before calling enqueueWakeup. Query heartbeat_runs for the agent where status IN ('queued', 'running'). If any exist, skip enqueue for that agent on this tick.
- **D-02:** This check goes INSIDE the for-loop at heartbeat.ts:3994, after the intervalSec elapsed check and before the enqueueWakeup call.

### lastHeartbeatAt timing (SCHED-02)
- **D-03:** Update lastHeartbeatAt at enqueue time (inside tickTimers, after successful enqueueWakeup), not at execution start. Purpose of lastHeartbeatAt is to prevent re-fire, not track last execution.
- **D-04:** Keep the existing lastHeartbeatAt updates on completion (line 1770) and no_work exit (line 2098) -- they're harmless and provide a more accurate timestamp once the run finishes. The enqueue-time update is the PRIMARY defense against over-firing.

### Stale issue detection (STALE-01, STALE-02)
- **D-05:** The no_work pre-check query at heartbeat.ts:2080-2085 must exclude terminal statuses: done, closed, and cancelled. Currently the IN clause is `["backlog", "todo", "in_progress", "in_review", "blocked"]` -- this is correct as-is because it only counts active statuses. But verify that this list matches what the schema considers "active" vs "terminal".
- **D-06:** If the issue status enum has changed upstream, also verify that `checkoutRunId` is cleared when issues transition to done/closed. An agent should not find itself assigned to terminal issues.

### Verification approach (SCHED-04)
- **D-07:** Write a unit test for tickTimers that mocks 7 agents with intervalSec=3600, runs 120 ticks (simulating 1 hour at 30s intervals), and asserts each agent was enqueued at most twice. This directly tests SCHED-04.
- **D-08:** Also write a unit test for the stale issue pre-check that creates an agent assigned to a done issue and asserts it gets no_work.

### Claude's Discretion
- Exact placement of the queued/running count query (inline vs extracted helper)
- Whether to log a debug message when skipping due to existing queued run
- Whether to add the queued run count to the tickTimers return value (for observability -- Phase 10 will use this)

</decisions>

<specifics>
## Specific Ideas

- The over-firing was catastrophic: CMO ran 2857 times, CD ran 2848 times, CW ran 1284 times in 24h. Fix must be airtight.
- Content Writer was stuck on REN-66 which was already done but never transitioned. The pre-check query should prevent this class of bug.
- Phase 6.1 already fixed the no_work exit to set "succeeded" status and update lastHeartbeatAt -- but that only helps AFTER a run completes. The scheduling bug fires BEFORE runs complete.

</specifics>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Heartbeat scheduler (primary fix target)
- `server/src/services/heartbeat.ts` lines 3973-4017 -- tickTimers function (30s interval loop, enqueue logic)
- `server/src/services/heartbeat.ts` lines 1578-1586 -- parseHeartbeatPolicy (intervalSec extraction)
- `server/src/services/heartbeat.ts` lines 4000-4002 -- lastHeartbeatAt baseline + elapsed check (the gap)

### No_work pre-check (stale issue fix target)
- `server/src/services/heartbeat.ts` lines 2080-2085 -- assigned issue count query (status IN clause)
- `server/src/services/heartbeat.ts` lines 2087-2098 -- no_work early exit path

### lastHeartbeatAt update sites (understand what already exists)
- `server/src/services/heartbeat.ts` line 1770 -- updated on normal completion
- `server/src/services/heartbeat.ts` line 2098 -- updated on no_work exit

### Scheduler tick interval
- `server/src/config.ts` line 253 -- heartbeatSchedulerIntervalMs (default 30000ms)
- `server/src/index.ts` lines 580-612 -- setInterval calling tickTimers

### Schema reference
- `packages/db/src/schema/agents.ts` -- lastHeartbeatAt column definition
- `packages/db/src/schema/issues.ts` -- issue status enum values (verify terminal statuses)

### Prior phase context
- `.planning/phases/06.1-heartbeat-stability-fixes/06.1-CONTEXT.md` -- Phase 6.1 fixed related bugs (no_progress exit, zombie reaper, defensive finally)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `parseHeartbeatPolicy(agent)` -- already parses intervalSec from runtimeConfig
- `countRunningRunsForAgent(agentId)` at heartbeat.ts:2001 -- counts running runs, could be extended to include queued
- `enqueueWakeup` -- returns the run or null, can be used to conditionally update lastHeartbeatAt

### Established Patterns
- Strangler fig -- add guards alongside existing code, don't restructure tickTimers
- Status checks use inArray() with Drizzle ORM (pattern from Phase 6.1 reaper fix)
- Unit tests in server/src/__tests__/ use vitest with db mocking

### Integration Points
- tickTimers return value `{ checked, enqueued, skipped }` -- Phase 10 may want to add `duplicateSkipped` count
- lastHeartbeatAt is read by UI agent detail page -- no UI changes needed for the fix itself

</code_context>

<deferred>
## Deferred Ideas

- Adding queued run count to tickTimers return value (Phase 10 observability)
- Scheduling diagnostics in agent detail UI (Phase 10)
- Historical over-firing detection alert (Phase 10 / v2 requirement OBSV-04)

</deferred>

---

*Phase: 08-scheduling-stale-issue-fixes*
*Context gathered: 2026-03-24*
