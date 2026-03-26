# Phase 10: Scheduling Observability - Context

**Gathered:** 2026-03-26
**Status:** Ready for planning

<domain>
## Phase Boundary

Add scheduling diagnostics to the Paperclip UI so operators can diagnose over-firing and scheduling issues at a glance. Three surfaces: agent detail page diagnostics section, enriched heartbeat run log entries, and morning review per-agent run counts. No new database tables -- this reads existing data and adds computed fields.

</domain>

<decisions>
## Implementation Decisions

### Agent detail page scheduling diagnostics (SCHED-03)
- **D-01:** Add a "Scheduling" section to the existing `ui/src/pages/AgentDetail.tsx` page showing:
  - `lastHeartbeatAt` (already returned by the API as a timestamp, display as relative time e.g. "5m ago")
  - `intervalSec` (from heartbeatPolicy, display as human-readable e.g. "1h" or "30m")
  - Next eligible fire time (computed: lastHeartbeatAt + intervalSec, display as relative time e.g. "in 55m")
  - Queued run count (new API field needed -- count of heartbeat_runs with status "queued" for this agent)
- **D-02:** Place the scheduling section in the agent detail sidebar or as an info card below the agent status badge. Follow existing card/section patterns in AgentDetail.tsx.
- **D-03:** The queued run count requires a new field in the agent detail API response. Add `queuedRunCount` to the GET /api/agents/:id endpoint by counting heartbeat_runs where status = "queued" and agentId matches.

### Heartbeat run log enrichment (OBSV-01)
- **D-04:** When tickTimers enqueues a run via enqueueWakeup, include metadata in the run's contextSnapshot:
  - `enqueueReason`: "timer" | "wake_on_demand" | "manual"
  - `timeSinceLastHeartbeatMs`: elapsed time since lastHeartbeatAt at enqueue time
  - `queueDepthAtEnqueue`: count of already-queued runs for this agent at enqueue time
- **D-05:** Store these in the existing `contextSnapshot` JSONB column on heartbeat_runs (no schema change needed).
- **D-06:** Display the enqueue metadata in the existing run detail/transcript view. The run transcript UI already renders contextSnapshot fields -- add the three new fields to the display.

### Morning review per-agent run counts (OBSV-02)
- **D-07:** The morning review page already exists at `ui/src/pages/MorningReview.tsx` with per-agent cards showing error runs. Extend each agent card to show:
  - Total run count for the review window
  - Breakdown by status: succeeded, failed, no_work
  - Visual indicator if run count exceeds 2x the expected rate (intervalSec-based, e.g. an agent with 1h interval should have ~8 runs in an 8h window, >16 is flagged)
- **D-08:** The morning review API at `server/src/routes/morning-review.ts` already returns per-agent run data. Verify it includes run counts and add the count breakdown if missing.
- **D-09:** Use a simple color-coded badge for the over-firing indicator: green (normal), yellow (1.5x expected), red (2x+ expected).

### API changes summary
- **D-10:** GET /api/agents/:id -- add `queuedRunCount` to response
- **D-11:** GET /api/companies/:id/morning-review -- ensure per-agent run counts include status breakdown
- **D-12:** No new API endpoints needed. No new database tables or columns.

### Claude's Discretion
- Exact placement of the scheduling section within AgentDetail.tsx layout
- Whether to use a card, table, or inline stats for the diagnostics display
- Styling details for the over-firing indicator badges
- Whether to add tooltips explaining what each diagnostic field means
- The exact threshold multipliers for the yellow/red over-firing indicators

</decisions>

<specifics>
## Specific Ideas

- The ScheduleWidget component at `ui/src/components/ScheduleWidget.tsx` already has scheduling-related rendering logic (parsing HH:MM, calculating offsets). Some of this can be reused for the "next eligible fire time" computation.
- The MorningReview page uses AgentCard components with expandable sections -- the run count display should follow this pattern.
- Phase 8 added `shouldSkipAgentEnqueue` and the SCHED-01/SCHED-02 fixes. The enqueue metadata (D-04) should be added right where the SCHED-01 guard runs, so the "skipped because already queued" decision is visible in the run log.
- The agent detail page already shows agent status, role, adapter type, and budget. The scheduling section is a natural addition.

</specifics>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### UI components (where changes go)
- `ui/src/pages/AgentDetail.tsx` -- Agent detail page, add scheduling diagnostics section
- `ui/src/pages/MorningReview.tsx` -- Morning review page, add per-agent run counts
- `ui/src/components/ScheduleWidget.tsx` -- Existing scheduling UI, reusable time formatting
- `ui/src/api/agents.ts` -- Agent API client
- `ui/src/api/morningReview.ts` -- Morning review API client

### Server routes (API changes)
- `server/src/routes/agents.ts` -- Agent detail endpoint, add queuedRunCount
- `server/src/routes/morning-review.ts` -- Morning review endpoint, verify run count breakdown

### Heartbeat engine (enqueue metadata)
- `server/src/services/heartbeat.ts` lines 4004-4050 -- tickTimers with SCHED-01/02 guards (add enqueue metadata here)
- `server/src/services/heartbeat.ts` line 1590 -- enqueueWakeup function (contextSnapshot location)

### Shared types
- `packages/shared/src/types/` -- Agent, HeartbeatRun types
- `packages/db/src/schema/heartbeat_runs.ts` -- contextSnapshot column definition

### Prior phase context
- `.planning/phases/08-scheduling-stale-issue-fixes/08-CONTEXT.md` -- Phase 8 decisions on scheduling guards

</canonical_refs>

<deferred>
## Deferred Ideas

- Historical over-firing detection alert (auto-detect and warn when agent run rate exceeds threshold)
- Scheduling configuration UI (edit intervalSec, enable/disable heartbeat from UI instead of API)
- Run duration trend charts per agent
- Real-time scheduling timeline (Gantt-style view of when agents fired relative to each other)

</deferred>

---

*Phase: 10-scheduling-observability*
*Context gathered: 2026-03-26*
