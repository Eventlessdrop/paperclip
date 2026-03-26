# Phase 10: Scheduling Observability - Research

**Researched:** 2026-03-26
**Domain:** UI observability, server API enrichment, heartbeat metadata
**Confidence:** HIGH

## Summary

Phase 10 adds scheduling diagnostics to three surfaces: the agent detail Dashboard tab, heartbeat run log entries, and the morning review page. All data already exists in the database -- this phase reads existing columns (`contextSnapshot` JSONB, `lastHeartbeatAt`, `runtimeConfig.heartbeat.intervalSec`, `heartbeatRuns.status`) and adds computed fields and UI displays. No new database tables or columns are needed.

The codebase is well-structured for these changes. The agent detail page uses a clean `AgentOverview` component with card-based layout. The morning review service already aggregates per-agent run counts with status breakdowns (succeeded/failed). The heartbeat service's `tickTimers` function already passes a `contextSnapshot` object when enqueuing runs, which is the exact injection point for scheduling metadata.

**Primary recommendation:** Implement in three parallel work tracks: (1) server-side API enrichment (add `queuedRunCount` to agent detail, add `noWorkCount` and `intervalSec`/`expectedRuns` to morning review, enrich contextSnapshot at enqueue time), (2) agent detail Scheduling card, (3) morning review run count display with expected-vs-actual comparison.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- D-01: Add a "Scheduling" card to the Dashboard tab of AgentDetail.tsx, placed between the "Latest Run" card and the 4 charts row. Shows lastHeartbeatAt, intervalSec, next eligible fire time, queued run count.
- D-02: Card follows existing card pattern on AgentDetail Dashboard (same styling as Latest Run, Costs cards). NOT on Configuration tab.
- D-03: Add queuedRunCount to GET /api/agents/:id response by counting heartbeat_runs where status = "queued" and agentId matches.
- D-04: When tickTimers enqueues a run via enqueueWakeup, include enqueueReason, timeSinceLastHeartbeatMs, queueDepthAtEnqueue in contextSnapshot.
- D-05: Store in existing contextSnapshot JSONB column on heartbeat_runs (no schema change).
- D-06: Display enqueue metadata in morning review cards (summary) and run detail/transcript view (full).
- D-07: Extend morning review agent cards to show total run count, breakdown by status (succeeded, failed, no_work), and expected rate comparison.
- D-08: Morning review API already returns per-agent run data. Verify and add count breakdown if missing.
- D-09: Color run count text based on ratio to expected: green (<=1.2x), yellow (1.2x-2x), red (>2x).
- D-10: GET /api/agents/:id -- add queuedRunCount to response.
- D-11: GET /api/companies/:id/morning-review -- ensure per-agent run counts include status breakdown.
- D-12: No new API endpoints needed. No new database tables or columns.

### Claude's Discretion
- Internal layout of the Scheduling card (horizontal stats row vs vertical list vs mini-table)
- Whether to add tooltips explaining what each diagnostic field means
- Exact Tailwind color classes for the green/yellow/red run count text
- Whether the "expected ~N" text needs a tooltip explaining how it's computed

### Deferred Ideas (OUT OF SCOPE)
- Historical over-firing detection alert
- Scheduling configuration UI (edit intervalSec from UI)
- Run duration trend charts per agent
- Real-time scheduling timeline (Gantt-style view)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| SCHED-03 | Operator can see scheduling diagnostics per agent (lastHeartbeatAt, intervalSec, next eligible time, queued run count) in the UI agent detail page | Agent type already has lastHeartbeatAt and runtimeConfig. queuedRunCount needs server-side count query. UI insertion point is AgentOverview between LatestRunCard and charts grid. |
| OBSV-01 | Heartbeat run log includes scheduling metadata (enqueue reason, time since last heartbeat, queue depth at enqueue) | tickTimers already passes contextSnapshot to enqueueWakeup at line 4087. Add three fields before the enqueueWakeup call. contextSnapshot is stored in JSONB column, no schema change. |
| OBSV-02 | Morning review page shows per-agent run counts for the review window so over-firing is immediately visible | Morning review service already returns runCount, successCount, failureCount. Needs noWorkCount (filter on errorCode = 'no_work') and intervalSec for expected-rate computation. |
</phase_requirements>

## Standard Stack

No new dependencies. This phase uses the existing stack:

### Core (already installed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| React | 19.2.4 | UI framework | Already used |
| TanStack Query | 5.90.21 | Server state, data fetching | Already used in AgentDetail and MorningReview |
| Drizzle ORM | 0.38.4 | Database queries | Already used in heartbeat and morning-review services |
| Tailwind CSS | 4.1.18 | Styling | Already used throughout |
| Lucide React | 0.574.0 | Icons | Already used in AgentDetail |

### Supporting (already installed)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| @paperclipai/shared | workspace | Types (Agent, HeartbeatRun, etc.) | All cross-layer type references |
| drizzle-orm | 0.38.4 | SQL builders (eq, and, sql, count) | Server-side queries |

**No installation needed.** All dependencies are already present.

## Architecture Patterns

### Current AgentDetail Dashboard Layout
```
AgentOverview component (ui/src/pages/AgentDetail.tsx line 1138)
  |
  +-- LatestRunCard (line 1156)
  |
  +-- Charts grid (4 cols, line 1159)
  |     +-- RunActivityChart
  |     +-- PriorityChart
  |     +-- IssueStatusChart
  |     +-- SuccessRateChart
  |
  +-- Recent Issues (line 1174)
```

**Scheduling card insertion point:** Between LatestRunCard and the charts grid (after line 1156, before line 1158). This matches D-01.

### Current Morning Review Layout
```
MorningReview page (ui/src/pages/MorningReview.tsx)
  |
  +-- Summary stats bar (4-col grid: Runs, Agents w/errors, Issues completed, Issues created)
  |
  +-- AgentCard list
        +-- Agent header (name, role, status badge, backoff badge)
        +-- Metrics row (run count, success/fail counts, turns, issues, last run time)
        +-- Expandable error runs
```

**Run count enhancement point:** The AgentCard metrics row (line 59-102) already shows `runCount`, `successCount`, `failureCount`. D-07 adds noWorkCount and expected-rate comparison here.

### Pattern 1: Card Component in AgentOverview
**What:** Self-contained card component rendered inside AgentOverview
**When to use:** For the Scheduling diagnostics card (SCHED-03)
**Example structure:**
```typescript
// Follows the same pattern as LatestRunCard
function SchedulingCard({ agent }: { agent: AgentDetailRecord }) {
  // Extract heartbeat policy from runtimeConfig (same logic as parseHeartbeatPolicy)
  const runtimeConfig = agent.runtimeConfig ?? {};
  const heartbeat = (runtimeConfig as Record<string, unknown>).heartbeat as Record<string, unknown> ?? {};
  const intervalSec = Number(heartbeat.intervalSec ?? 0);
  const lastHeartbeatAt = agent.lastHeartbeatAt;
  // Compute next eligible fire time
  // queuedRunCount comes from API response (D-03)
}
```

### Pattern 2: Enriching contextSnapshot at Enqueue Time
**What:** Adding metadata fields to the contextSnapshot object before inserting a heartbeat run
**When to use:** For OBSV-01 enqueue metadata
**Injection point:** `server/src/services/heartbeat.ts` tickTimers function, lines 4081-4092
```typescript
// Current code at line 4081-4092:
const run = await enqueueWakeup(agent.id, {
  source: "timer",
  triggerDetail: "system",
  reason: "heartbeat_timer",
  requestedByActorType: "system",
  requestedByActorId: "heartbeat_scheduler",
  contextSnapshot: {
    source: "scheduler",
    reason: "interval_elapsed",
    now: now.toISOString(),
    // ADD THESE THREE FIELDS:
    // enqueueReason: "timer",
    // timeSinceLastHeartbeatMs: elapsedMs,
    // queueDepthAtEnqueue: 0, (already checked = 0 at this point due to SCHED-01)
  },
});
```

### Pattern 3: SQL Aggregate with Error Code Filter
**What:** Counting no_work runs using errorCode filter
**When to use:** For OBSV-02 no_work breakdown in morning review
```typescript
// In morning-review.ts query, add alongside existing successCount/failureCount:
noWorkCount: sql<number>`count(*) filter (where ${heartbeatRuns.status} = 'failed' and ${heartbeatRuns.errorCode} = 'no_work')::int`,
```

### Anti-Patterns to Avoid
- **Don't add live countdowns for next fire time:** D-01 explicitly says "no live countdown, refreshes with TanStack Query refetch". Render a static relative time string.
- **Don't create a separate API endpoint for scheduling data:** D-12 says no new endpoints. Extend existing GET /api/agents/:id response.
- **Don't compute expected runs client-side from runtimeConfig:** The morning review API should return intervalSec per agent so the expected count can be computed server-side or at least have the interval available for the client.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Relative time display | Custom formatter | `relativeTime()` from `ui/src/lib/utils.ts` | Already handles all cases (just now, Nm ago, Nh ago, Nd ago) |
| Human-readable interval | Custom parser | Simple math: `intervalSec >= 3600 ? Xh : Xm` | Straightforward, no library needed |
| Queued run count query | Complex join | Simple `count(*) where status = 'queued'` | Already used in tickTimers SCHED-01 check (line 4066-4074) |

## Common Pitfalls

### Pitfall 1: no_work is not a HeartbeatRunStatus
**What goes wrong:** Counting `no_work` runs by filtering on `heartbeatRuns.status = 'no_work'` returns zero results.
**Why it happens:** `no_work` is stored in `heartbeatRuns.errorCode`, not `status`. The run status is `failed` with errorCode `no_work`. See `HEARTBEAT_RUN_STATUSES = ["queued", "running", "succeeded", "failed", "cancelled", "timed_out"]`.
**How to avoid:** Filter with `status = 'failed' AND errorCode = 'no_work'`. For the "real failures" count, use `status = 'failed' AND (errorCode IS NULL OR errorCode != 'no_work')`.
**Warning signs:** failureCount includes no_work counts, making the numbers look inflated.

### Pitfall 2: queuedRunCount on buildAgentDetail
**What goes wrong:** The `buildAgentDetail` function in agents.ts (line 146) returns `{...agent, chainOfCommand, access}`. Adding queuedRunCount requires an extra DB query.
**Why it happens:** buildAgentDetail gets the agent from `svc.getById()` which returns the agent row. queuedRunCount is not part of the agent table -- it's a derived count from heartbeat_runs.
**How to avoid:** Add the count query inside buildAgentDetail (or the GET handler) using a parallel Promise. The query is cheap: `SELECT count(*) FROM heartbeat_runs WHERE agent_id = ? AND status = 'queued'`.
**Warning signs:** If added only to the route handler but not buildAgentDetail, restricted agent views (line 1000) won't get the field.

### Pitfall 3: Agent runtimeConfig.heartbeat may be undefined
**What goes wrong:** Accessing `agent.runtimeConfig.heartbeat.intervalSec` throws when heartbeat config is not set.
**Why it happens:** runtimeConfig is `Record<string, unknown>` and heartbeat may not exist for agents without scheduled heartbeats.
**How to avoid:** Use optional chaining and fallback to 0. The server-side `parseHeartbeatPolicy` (line 1611) and `parseSchedulerHeartbeatPolicy` (line 333) both handle this safely. Follow the same pattern on the client side.
**Warning signs:** TypeError on agent detail page for agents without heartbeat config.

### Pitfall 4: Expected run count depends on review window, not 24h
**What goes wrong:** Computing expected runs as `reviewWindowHours * 3600 / intervalSec` assumes the agent runs 24/7. But agents have working hours.
**Why it happens:** Working hours config limits when agents fire. An agent with intervalSec=3600 and a 7-hour working window (23:00-06:00) should expect ~7 runs, not 24.
**How to avoid:** For MVP, use simple `hours * 3600 / intervalSec` and add a tooltip noting "assumes continuous operation". The working hours calculation is complex (timezone-aware, spans midnight) and deferred complexity is not worth it for a diagnostic display.
**Warning signs:** Expected count seems wrong for agents with narrow working windows.

### Pitfall 5: contextSnapshot enrichment for non-timer wakeups
**What goes wrong:** Only timer-triggered runs get enqueue metadata. Manual and on_demand wakeups have no enqueueReason/timeSinceLastHeartbeatMs.
**Why it happens:** D-04 specifies adding metadata "when tickTimers enqueues a run". But the enqueueWakeup function is also called from `invoke` (line 4011) and `wakeup` (line 4026).
**How to avoid:** Add basic enqueue metadata in the enqueueWakeup function itself (line 3191) so ALL wakeup sources get at least enqueueReason. Timer-specific metadata (timeSinceLastHeartbeatMs) should only come from tickTimers. Set enqueueReason based on the `source` parameter.
**Warning signs:** Morning review cards show enqueue reason only for some runs.

### Pitfall 6: Morning review already shows runCount/successCount/failureCount
**What goes wrong:** Duplicating the existing display or changing it in a way that breaks the current layout.
**Why it happens:** The AgentCard in MorningReview.tsx already displays `runCount`, `successCount`, `failureCount` on the metrics row (lines 59-75).
**How to avoid:** The expected-rate comparison extends the EXISTING run count display. Don't add a separate section -- modify the existing `<span>{agent.runCount} runs</span>` to include the expected comparison, e.g., `24 runs (expected ~24)` with color.
**Warning signs:** Duplicate run count displays or broken metrics row layout.

## Code Examples

### Agent Detail: Extracting heartbeat interval from runtimeConfig
```typescript
// Client-side heartbeat policy extraction (mirrors server-side parseHeartbeatPolicy)
function getHeartbeatInterval(agent: Agent): number {
  const rc = (agent.runtimeConfig ?? {}) as Record<string, unknown>;
  const hb = (rc.heartbeat ?? {}) as Record<string, unknown>;
  return Math.max(0, Number(hb.intervalSec ?? 0));
}

function formatInterval(sec: number): string {
  if (sec <= 0) return "disabled";
  if (sec >= 3600) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  return `${Math.floor(sec / 60)}m`;
}
```

### Server: Adding queuedRunCount to agent detail response
```typescript
// In server/src/routes/agents.ts, inside or alongside buildAgentDetail:
const [{ count: queuedRunCount }] = await db
  .select({ count: sql<number>`count(*)::int` })
  .from(heartbeatRuns)
  .where(
    and(
      eq(heartbeatRuns.agentId, agent.id),
      eq(heartbeatRuns.status, "queued"),
    ),
  );
// Return: { ...agentDetail, queuedRunCount }
```

### Server: Enriching contextSnapshot in tickTimers
```typescript
// In server/src/services/heartbeat.ts tickTimers, before enqueueWakeup call (line 4081):
// elapsedMs is already computed at line 4062
const run = await enqueueWakeup(agent.id, {
  source: "timer",
  triggerDetail: "system",
  reason: "heartbeat_timer",
  requestedByActorType: "system",
  requestedByActorId: "heartbeat_scheduler",
  contextSnapshot: {
    source: "scheduler",
    reason: "interval_elapsed",
    now: now.toISOString(),
    enqueueReason: "timer",
    timeSinceLastHeartbeatMs: elapsedMs,
    queueDepthAtEnqueue: 0, // SCHED-01 guarantees no queued runs exist here
  },
});
```

### Server: Morning review noWorkCount and intervalSec
```typescript
// In morning-review.ts, add to the agentRuns query:
noWorkCount: sql<number>`count(*) filter (where ${heartbeatRuns.status} = 'failed' and ${heartbeatRuns.errorCode} = 'no_work')::int`,

// In the agent summary builder, add intervalSec from agent runtimeConfig:
// Parse from agentRows (need to include runtimeConfig in query 2)
const rc = (agent.runtimeConfig ?? {}) as Record<string, unknown>;
const hb = (rc.heartbeat ?? {}) as Record<string, unknown>;
const intervalSec = Math.max(0, Number(hb.intervalSec ?? 0));
const expectedRuns = intervalSec > 0 ? Math.round((hours * 3600) / intervalSec) : 0;
```

### UI: Color-coded run count with expected comparison
```typescript
// In MorningReview.tsx AgentCard metrics row:
function runCountColor(actual: number, expected: number): string {
  if (expected <= 0) return ""; // no scheduled interval, no coloring
  const ratio = actual / expected;
  if (ratio <= 1.2) return "text-green-600 dark:text-green-400";
  if (ratio <= 2.0) return "text-yellow-600 dark:text-yellow-400";
  return "text-red-600 dark:text-red-400";
}

// Usage:
<span className={runCountColor(agent.runCount, agent.expectedRuns)}>
  <span className="font-medium text-foreground">{agent.runCount}</span> runs
  {agent.expectedRuns > 0 && (
    <span className="text-muted-foreground"> (expected ~{agent.expectedRuns})</span>
  )}
</span>
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| No scheduling visibility | Manual DB queries to diagnose over-firing | Phase 8 (2026-03-25) | Jason had to manually count runs to detect 2857x/day over-firing |
| No enqueue metadata | contextSnapshot has source/reason but not timing | Phase 8 (2026-03-25) | Can't see why a run was enqueued or how long since last heartbeat |

## Open Questions

1. **noWorkCount vs failureCount overlap**
   - What we know: `no_work` runs have status `failed` with errorCode `no_work`. The current failureCount in morning review includes no_work runs.
   - What's unclear: Should the displayed failureCount EXCLUDE no_work counts? D-07 says "breakdown by status: succeeded, failed, no_work" which implies failed and no_work are separate buckets.
   - Recommendation: Compute `realFailureCount = failureCount - noWorkCount` for display. Show three numbers: succeeded, failed (excluding no_work), no_work. This prevents inflated failure counts.

2. **queuedRunCount type extension**
   - What we know: The AgentDetail type in packages/shared extends Agent. Adding queuedRunCount to the response changes the API shape but not the DB schema.
   - What's unclear: Whether to extend the AgentDetail type in shared or keep it as an ad-hoc field on the response.
   - Recommendation: Add it as an optional field on AgentDetail in packages/shared (`queuedRunCount?: number`). This keeps type safety across the stack. Remember to add the export in packages/shared/src/index.ts if needed.

3. **Morning review API: intervalSec and expectedRuns**
   - What we know: The morning review service needs agent intervalSec to compute expected runs. Currently the agents query (query 2) only selects id, name, role, status.
   - What's unclear: Whether to add runtimeConfig to the agents query or compute expected runs server-side.
   - Recommendation: Add `runtimeConfig` to query 2 in morning-review.ts, parse intervalSec, compute expectedRuns server-side, and return it per agent. This keeps the client simple and avoids shipping runtimeConfig to the frontend from this endpoint.

## Project Constraints (from CLAUDE.md)

- **packages/shared uses explicit re-exports** in index.ts -- any new type fields on AgentDetail must be added to the re-export
- **adapterConfig PATCH replaces entire object** -- not relevant here (read-only phase)
- **vitest.config.ts lists test projects explicitly** -- no new test projects needed
- **No pnpm-lock.yaml in commits** -- no dependency changes
- **Do not commit pnpm-lock.yaml in PRs**
- **GSD Workflow Enforcement** -- work through GSD commands

## Sources

### Primary (HIGH confidence)
- `ui/src/pages/AgentDetail.tsx` - Full read of AgentOverview layout, LatestRunCard, RunDetail, card patterns
- `ui/src/pages/MorningReview.tsx` - Full read of AgentCard component, metrics row, expandable error section
- `ui/src/api/morningReview.ts` - Full read of MorningReviewAgentSummary type, API client
- `ui/src/api/agents.ts` - Full read of agentsApi, AgentDetail type usage
- `server/src/routes/agents.ts` - Read buildAgentDetail (line 146), GET /agents/:id (line 989), scheduler endpoint
- `server/src/routes/morning-review.ts` - Full read, simple route delegating to service
- `server/src/services/morning-review.ts` - Full read of all 6 queries, response builder, sort logic
- `server/src/services/heartbeat.ts` - Read tickTimers (4034-4108), enqueueWakeup (3191-3265), parseHeartbeatPolicy (1611-1621)
- `packages/shared/src/types/agent.ts` - Agent and AgentDetail interfaces
- `packages/shared/src/types/heartbeat.ts` - HeartbeatRun type with contextSnapshot field
- `packages/shared/src/constants.ts` - HEARTBEAT_RUN_STATUSES (no "no_work" status)
- `packages/db/src/schema/heartbeat_runs.ts` - contextSnapshot is jsonb column
- `ui/src/lib/utils.ts` - relativeTime utility function
- `ui/src/components/ScheduleWidget.tsx` - Time formatting helpers (parseHHMM, addMinutes, isWithinWindow)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - no new dependencies, all code verified in existing codebase
- Architecture: HIGH - all insertion points identified with exact line numbers, all data sources verified
- Pitfalls: HIGH - all six pitfalls verified against actual code (no_work errorCode vs status, runtimeConfig optionality, existing display overlap)

**Research date:** 2026-03-26
**Valid until:** 2026-04-26 (stable, no external dependency changes expected)
