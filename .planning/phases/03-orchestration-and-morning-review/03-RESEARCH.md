# Phase 3: Orchestration and Morning Review - Research

**Researched:** 2026-03-22
**Domain:** Heartbeat orchestration (CEO/CoS), adapter event model, Paperclip UI page conventions
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**CEO/CoS validation strategy**
- D-01: Test existing heartbeat instructions on the new 32B dense model BEFORE rewriting prompts. The CEO HEARTBEAT.md and CoS HEARTBEAT.md at ~/Projects/renai/agents/ are already well-structured -- the original problems (looping, not completing) were caused by the 3B-active MoE model, not the instructions.
- D-02: Run one manual CEO heartbeat and one manual CoS heartbeat as validation tasks. Check: does CEO complete all 6 steps? Does CoS find idle workers and create issues?
- D-03: Only modify heartbeat prompts if validation reveals specific issues with the 32B model. No preemptive rewrites.

**Exit contract (CEOX-02)**
- D-04: The 6-step checklist structure in HEARTBEAT.md IS the exit contract. The 32B dense model is strong enough to follow explicit numbered steps without a special tool call mechanism.
- D-05: Add a structured `heartbeat_summary` event emitted by the adapter on clean exit (not a HEARTBEAT.md change -- an adapter-level event). This lets the morning review distinguish "completed all steps" from "hit maxTurns".
- D-06: maxTurns remains as a safety net (default 25), not the primary exit mechanism. A well-behaved heartbeat should exit in 10-15 turns.

**CEO heartbeat improvements (if validation fails)**
- D-07: If the CEO loops on goal review, reduce scope: review only active goals, skip achieved/planned.
- D-08: If the CEO exceeds context on dashboard data, add a pre-filter: only include goals with open issues.
- D-09: Goal progress summary should be posted as a comment on the "Launch RenAI MVP" umbrella goal, not a standalone issue.

**CoS delegation improvements (if validation fails)**
- D-10: If the CoS creates too many issues per heartbeat, enforce the existing "max 3 new issues per heartbeat" rule more explicitly.
- D-11: If the CoS assigns issues to wrong agents, add a role-capability mapping to the HEARTBEAT.md instructions.
- D-12: If the CoS can't find idle workers reliably, simplify the idle detection to: "agents with 0 todo or in_progress issues."

**Morning review UI**
- D-13: New per-company page at a route like `/:companyPrefix/morning-review` in the Paperclip UI
- D-14: Shows all heartbeat runs from the last 24 hours, grouped by agent
- D-15: Each agent row shows: agent name, run count, last run status, issues completed, issues created, total turns, errors
- D-16: Error runs are expandable inline -- show error code, last assistant message, turn count without reading full transcripts
- D-17: Server-side API endpoint aggregates run data from existing heartbeat_runs and heartbeat_run_events tables -- no new `run_digests` table needed for v1
- D-18: Page auto-refreshes or has a refresh button for checking throughout the morning

### Claude's Discretion
- Exact React component structure for the morning review page
- Whether to use TanStack Query polling or manual refresh button
- Specific Tailwind styling for agent status cards
- Whether the `heartbeat_summary` event goes in the existing event types or gets a new one
- How to handle companies with no overnight runs (empty state)

### Deferred Ideas (OUT OF SCOPE)
- Phase 4: RenAI-specific agent design -- optimize individual agent instructions, capabilities, and workflows for the 7 RenAI agents to achieve product goals (LINE bot, content pipeline, coaching engine)
- CEO/CoS reunification -- if the 32B model handles full org-state planning, the CEO/CoS split may become unnecessary. Evaluate after validation runs.
- Automated overnight scheduling -- currently manual. Future: cron-based heartbeat triggers.
- Cross-company morning review -- single view across all 3 companies. Start with per-company.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CEOX-01 | CEO heartbeat completes planning cycle within 32K context (focused prompts, not full org-state analysis) | Context budget abort at 31K tokens already implemented in execute.ts; 32B dense 128K context means far less pressure than 3B MoE |
| CEOX-02 | CEO heartbeat has deterministic exit contract (structured completion marker or exit tool call) | D-04 locks approach: checklist IS the contract; D-05 adds `heartbeat_summary` event at adapter level to distinguish clean vs maxTurns exit |
| CEOX-03 | CEO produces reviewable goal progress summary on each heartbeat | HEARTBEAT.md Step 5 already posts comment to Launch MVP goal; morning review API surfaces this via heartbeat_run_events |
| COSD-01 | Chief of Staff identifies goal gaps from current issue/goal state | Step 2 + Step 3 in CoS HEARTBEAT.md already implements this pattern |
| COSD-02 | Chief of Staff creates specific actionable issues from identified gaps | Step 4 in CoS HEARTBEAT.md with [COS-PLANNED] prefix and max 3 per heartbeat |
| COSD-03 | Chief of Staff assigns issues to appropriate worker agents based on role | Step 4 requires looking at agent capabilities before assigning; role mapping fallback in D-11 |
| COSD-04 | Chief of Staff detects idle workers and ensures they have assigned work | Step 3 explicitly defines idle as "0 todo or in_progress issues"; D-12 simplifies if needed |
| MREV-01 | Morning digest summarizes all overnight agent activity (issues completed, created, errors) | New API endpoint aggregates heartbeat_runs by agent over last 24 hours |
| MREV-02 | Digest highlights runs needing human review (errors, stuck loops, unusual patterns) | Error rows filterable by errorCode; maxRetriesExceeded from agentHealthState shown per agent |
| MREV-03 | Digest is accessible without reading individual run transcripts | API returns pre-aggregated counts; error details from run.error + run.errorCode + run.stdoutExcerpt fields |
| MREV-04 | Digest covers all 7 RenAI agents in a single view | API groups by agentId across the company; UI renders one row per agent |
</phase_requirements>

---

## Summary

Phase 3 has two parallel work streams: (1) validate and minimally fix CEO/CoS heartbeat instructions for the upgraded Qwen3 32B dense model, and (2) build a per-company morning review UI page backed by a new aggregation API endpoint.

The heartbeat instruction files at `~/Projects/renai/agents/ceo/HEARTBEAT.md` and `~/Projects/renai/agents/chief-of-staff/HEARTBEAT.md` are already well-structured 6-step checklists. The original failures (looping, not completing) were attributed to the 3B-active MoE model's weak instruction-following, not the prompt content. The 32B dense model (128K context, dramatically stronger reasoning) should follow these checklists reliably. The plan is to run manual validation heartbeats first and only modify if specific failures are observed.

The adapter-level `heartbeat_summary` event (D-05) is the key new mechanism: it fires when execute.ts returns exitCode 0 with no errorCode, giving the morning review a reliable signal that the agent completed all steps rather than hitting maxTurns. This is a small addition to the `emitEvent` call at the end of the success path in `execute.ts`.

The morning review UI follows the established Paperclip page pattern (TanStack Query, `useCompany()` context, Tailwind cards). A new Express route at `/api/companies/:companyId/morning-review` runs a single aggregation query against `heartbeat_runs` filtered to the last 24 hours, joined to `agentHealthState` to surface backoff state. No schema changes needed.

**Primary recommendation:** Run validation heartbeats first (Plan 03-01, Wave 0). Build `heartbeat_summary` event and morning review API/UI in parallel with validation observations.

---

## Standard Stack

### Core (all already in use -- no new dependencies)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Drizzle ORM | In use | DB queries for aggregation API | Project standard -- all DB access uses Drizzle |
| Express | In use | API route for morning review | Project standard -- all server routes are Express |
| TanStack Query | In use | UI data fetching + optional polling | Project standard -- all UI server state |
| React + Tailwind | In use | Morning review page component | Project standard |
| `emitEvent()` in execute.ts | In use | Emit `heartbeat_summary` event | Already used for all events in the adapter |

### No new packages needed for this phase.

---

## Architecture Patterns

### Existing heartbeat data model

The `heartbeat_runs` table contains everything needed for the morning review without a new table:

```
heartbeat_runs
  id, companyId, agentId
  status           -- succeeded | failed | running | queued
  errorCode        -- stuck_loop | no_progress | context_budget_abort | lmstudio_connection_error | timeout | ...
  error            -- human-readable error message text
  startedAt, finishedAt
  exitCode         -- 0 = clean exit, 1 = error
  usageJson        -- { inputTokens, outputTokens }
  resultJson       -- { turns, result, model }  (summarized -- max 500 chars)
  stdoutExcerpt    -- currently NULL in list queries; available on individual run fetch
  stderrExcerpt    -- currently NULL in list queries
  retryOfRunId     -- links retry chains
  createdAt
```

The `agentHealthState` table (from Phase 2):
```
agent_health_state
  agentId (PK, text -- includes 'global' sentinel)
  consecutiveFailures
  backoffUntil
  maxRetriesExceeded   -- 1 = requires human clearance
  lastErrorCode
```

### Pattern 1: `heartbeat_summary` event (D-05)

Add one `emitEvent` call at the success return path in `execute.ts`, after the existing `type: "result", subtype: "success"` event:

```typescript
// Source: packages/adapters/lmstudio-direct/src/server/execute.ts
// After the existing result event, before the return statement (success path only)
emitEvent(onLog, {
  type: "heartbeat_summary",
  steps_completed: messages.filter((m) => m.role === "assistant").length,
  exit_reason: "clean",   // "clean" | "max_turns" | "context_abort"
  final_text: lastAssistantText.slice(0, 500),
});
```

The morning review API reads `heartbeat_run_events` WHERE `eventType = 'heartbeat_summary'` to determine whether a run was a clean exit vs a maxTurns bailout.

Important: the event is NOT emitted on the timeout, loop, or context_abort paths -- those already have their own result events. Only the success path (`timedOut === false`, `exitCode === 0`) gets a `heartbeat_summary` event.

### Pattern 2: Morning review aggregation query

The API performs a single SQL aggregation rather than N individual queries. The planner should build a `morningReviewService` function following the same pattern as `dashboardService`:

```typescript
// Conceptual query (Drizzle syntax)
// Source: server/src/services/dashboard.ts (pattern reference)
const runs = await db
  .select({
    agentId: heartbeatRuns.agentId,
    runCount: sql<number>`count(*)`,
    successCount: sql<number>`count(*) filter (where ${heartbeatRuns.status} = 'succeeded')`,
    failureCount: sql<number>`count(*) filter (where ${heartbeatRuns.status} = 'failed')`,
    lastStatus: sql<string | null>`(array_agg(${heartbeatRuns.status} order by ${heartbeatRuns.createdAt} desc))[1]`,
    lastErrorCode: sql<string | null>`(array_agg(${heartbeatRuns.errorCode} order by ${heartbeatRuns.createdAt} desc))[1]`,
    lastError: sql<string | null>`(array_agg(${heartbeatRuns.error} order by ${heartbeatRuns.createdAt} desc))[1]`,
    totalTurns: sql<number>`coalesce(sum((${heartbeatRuns.resultJson}->>'turns')::int), 0)`,
  })
  .from(heartbeatRuns)
  .where(
    and(
      eq(heartbeatRuns.companyId, companyId),
      gte(heartbeatRuns.createdAt, since),  // last 24 hours
    )
  )
  .groupBy(heartbeatRuns.agentId);
```

Issue counts (created/completed overnight) require a separate join to the `issues` table by `companyId` + `updatedAt` range. Keep this as a second query rather than a complex join.

### Pattern 3: Morning review UI page structure

Follow the `Activity.tsx` page pattern (simplest full-page component with `useCompany()` and TanStack Query):

```
ui/src/pages/MorningReview.tsx   -- new page
ui/src/api/morningReview.ts      -- new API client
```

Route registration in `App.tsx` -- add to `boardRoutes()`:
```tsx
// Source: ui/src/App.tsx boardRoutes()
<Route path="morning-review" element={<MorningReview />} />
```

The page does NOT need a company prefix in the URL -- it uses `selectedCompanyId` from `useCompany()` context, same as Dashboard and Activity pages. The route is simply `/morning-review` within the board layout.

### Pattern 4: Agent row layout

Each agent row shows a card with:
- Agent name + `StatusBadge` (last run status)
- Run count / success count (e.g., "4 runs, 3 succeeded")
- Total turns across all runs
- Issues created/completed count
- `backoff` badge if `maxRetriesExceeded` from agentHealthState
- Expandable error section if any failed runs (shows `errorCode` + truncated `error` text)

Use `statusBadge` from `ui/src/lib/status-colors.ts` -- all run status colors are already defined (succeeded, failed, timed_out).

### Anti-Patterns to Avoid

- **Don't query per-agent in a loop**: the morning review API must be one aggregation query per company, not N agent queries. With 7 agents and 4+ runs each, N+1 queries cause visible latency.
- **Don't add a new DB table**: `heartbeat_runs` has everything needed. A `run_digests` table adds migration risk for no benefit in v1.
- **Don't inline transcripts**: the `stdoutExcerpt` field is already truncated. The morning review shows `error` + `errorCode` only for failures. Full transcripts remain in the existing run detail page.
- **Don't use drizzle-kit generate for migrations**: STATE.md documents that drizzle-kit is broken for this fork (snapshot collision from upstream merge). Write SQL manually and update the journal. However, this phase has NO new schema -- no migrations needed at all.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Status colors for run status | Custom CSS classes | `statusBadge` from `status-colors.ts` | Already covers succeeded, failed, timed_out, backoff |
| Agent list with heartbeat state | Custom API | `heartbeatsApi.list(companyId)` | Already paginates by company |
| Backoff detection | New query | `agentHealthState` table + `getBackoffGate()` | Phase 2 built this -- just read the table |
| Event emission | Custom logging | `emitEvent()` in execute.ts | Consistent format parsed by UI transcript viewer |

---

## Common Pitfalls

### Pitfall 1: maxTurns vs clean exit conflation

**What goes wrong:** The morning review shows a run as "succeeded" but the agent actually hit maxTurns without completing all 6 steps. `exitCode: 0` is returned whether the model typed a final response OR the `for` loop exhausted maxTurns (the loop breaks and falls through to the success return path).

**Why it happens:** In `execute.ts`, the loop exit `break` (when no tool calls) and the loop exhaustion (turn >= maxTurns) both fall through to the same success return block. There is currently NO distinction between "agent decided to stop" and "loop limit reached."

**How to avoid:** The `heartbeat_summary` event (D-05) is specifically designed to solve this. Emit it ONLY inside the success return path BEFORE the loop exits via break -- not at end of function. Alternatively, track a boolean `exitedNaturally = false` that is set to `true` in the `break` branch, and only emit the event when that flag is true.

**Warning signs:** Morning review shows lots of "succeeded" runs with exactly 25 turns -- that's a maxTurns exit masquerading as success.

### Pitfall 2: resultJson.turns miscounting

**What goes wrong:** `resultJson.turns` counts assistant messages in the full messages array, which includes the initial user prompt turn. For a 6-step heartbeat, turns should be in the 10-15 range. If you see turns = 1 or turns = 26, the count is wrong.

**Why it happens:** `messages.filter((m) => m.role === "assistant").length` counts correctly, but the existing code sets this AFTER the loop, so a context_budget_abort before the loop starts would show turns = 0.

**How to avoid:** Use the `turn` variable inside the loop return paths as the turn count for those early exits. The success path already computes `messages.filter((m) => m.role === "assistant").length` which is correct.

### Pitfall 3: CEO heartbeat data scope too broad

**What goes wrong:** The CEO calls `GET /api/companies/{companyId}/goals` and gets all goals including achieved and planned ones. With 10+ goals, the JSON response can be 20-50KB which pushes the context budget warning at 28K tokens before the planning work begins.

**Why it happens:** The goals API returns all goals by default with no status filter.

**How to avoid:** Per D-07 and D-08, if validation shows context pressure, update the HEARTBEAT.md Step 3 to use `?status=active` query param on goals. The issues API already supports `?status=todo,in_progress,blocked` (visible in CoS HEARTBEAT.md Step 2). Goals API needs the same filter. Check if `GET /api/companies/{companyId}/goals?status=active` is already supported before adding it.

### Pitfall 4: emitEvent placement for heartbeat_summary

**What goes wrong:** The `heartbeat_summary` event is emitted at the end of the function (after `saveMessages`), not inside the loop. This means it fires even for timeout and timedOut exits.

**Why it happens:** The success return block handles both `timedOut = true` and `timedOut = false` cases with the same structure.

**How to avoid:** Gate the event on `!timedOut`: emit it only on the clean success path. The existing code already checks `timedOut` to set the result subtype -- use the same gate.

### Pitfall 5: Morning review route conflicts with plugin routes

**What goes wrong:** `boardRoutes()` has a catch-all `<Route path=":pluginRoutePath" element={<PluginPage />} />` before `<Route path="*">`. A path like `morning-review` could match the plugin route.

**Why it happens:** Route ordering in React Router -- the plugin catch-all `path=":pluginRoutePath"` matches any single-segment path that doesn't have an earlier explicit match.

**How to avoid:** Register `<Route path="morning-review" element={<MorningReview />} />` BEFORE the plugin catch-all route. In the current `boardRoutes()`, the `design-guide` and `tests/ux/runs` routes appear before the plugin route -- add `morning-review` in the same area.

---

## Code Examples

### emitEvent usage (existing pattern)

```typescript
// Source: packages/adapters/lmstudio-direct/src/server/execute.ts (lines 49-54)
function emitEvent(
  onLog: (stream: "stdout" | "stderr", chunk: string) => Promise<void>,
  event: Record<string, unknown>,
): void {
  void onLog("stdout", JSON.stringify(event) + "\n");
}
```

Event types currently emitted: `system/init`, `system/context_warning`, `thinking`, `assistant`, `result/success`, `result/context_budget_abort`, `result/stuck_loop`, `result/no_progress`, `result/error_timeout`, `result/error_crash`.

The `heartbeat_summary` event should use `type: "heartbeat_summary"` (not nested under `result`) to make it easy to filter from `heartbeat_run_events` by `eventType`.

### TanStack Query with refresh button (discretion area)

```typescript
// Source: ui/src/pages/Activity.tsx (pattern reference)
const { data, isLoading, refetch } = useQuery({
  queryKey: queryKeys.morningReview(selectedCompanyId!),
  queryFn: () => morningReviewApi.summary(selectedCompanyId!, { hours: 24 }),
  enabled: !!selectedCompanyId,
  staleTime: 60_000,   // consider stale after 1 min
});
// Manual refresh: <button onClick={() => refetch()}>Refresh</button>
// Polling alternative: refetchInterval: 120_000  (2 min auto-refresh)
```

Recommendation: use manual refresh button for v1. Overnight data doesn't change frequently during morning review. Polling wastes a DB query every N seconds when Jason is reading the page.

### Drizzle gte filter for last 24 hours

```typescript
// Source: server/src/services/dashboard.ts (gte pattern for monthStart)
const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
.where(and(
  eq(heartbeatRuns.companyId, companyId),
  gte(heartbeatRuns.createdAt, since),
))
```

### StatusBadge for run status (existing component)

```tsx
// Source: ui/src/lib/status-colors.ts
import { statusBadge, statusBadgeDefault } from "../lib/status-colors";
// succeeded -> green, failed -> red, timed_out -> orange, backoff -> amber
<span className={`text-xs px-1.5 py-0.5 rounded font-medium ${statusBadge[status] ?? statusBadgeDefault}`}>
  {status}
</span>
```

### Validation heartbeat run command

```bash
# Trigger a manual CEO heartbeat run for validation (D-02)
pnpm paperclipai heartbeat run --agent-id <CEO_AGENT_UUID>
# Or via UI: AgentDetail > Runs tab > "Run now"
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Qwen3 30B A3B (3B active params, 32K context) | Qwen3 32B dense (32B active params, 128K context) | Phase 3 upgrade | Dramatically better instruction following; existing HEARTBEAT.md should work without changes |
| Manual run inspection (read transcripts) | Morning review digest | Phase 3 (new) | 2-minute scan replaces 15-minute transcript reads |
| No exit contract signal | `heartbeat_summary` event | Phase 3 (new) | Distinguishes clean checklist completion from maxTurns bailout |

---

## Open Questions

1. **Does `GET /api/companies/{companyId}/goals?status=active` work today?**
   - What we know: The issues API supports `?status=todo,in_progress,blocked` filter. The goals schema has a `status` column.
   - What's unclear: Whether the goals route in `server/src/routes/goals.ts` reads and applies a status query param.
   - Recommendation: Check `server/src/routes/goals.ts` during Plan 03-01 implementation. If not supported, add it as a fallback for CEOX-01 if context budget pressure appears in validation.

2. **Where does the morning review link appear in sidebar navigation?**
   - What we know: The sidebar has sections for Dashboard, Issues, Goals, etc. The design is Claude's discretion.
   - What's unclear: Whether to add it to the main sidebar nav or make it accessible only via the Dashboard.
   - Recommendation: Add a "Morning Review" link in the sidebar under Activity. Use the `Moon` or `Sunrise` lucide icon.

3. **Is the `heartbeat_summary` event a new `eventType` string or uses existing `result` type?**
   - What we know: Claude's discretion per CONTEXT.md.
   - What's unclear: Whether the UI transcript viewer has handling for unknown event types that would cause display issues.
   - Recommendation: Use `type: "heartbeat_summary"` as a new top-level type string. The transcript viewer already handles unknown types gracefully (it skips or shows raw JSON). The morning review API filters by this type in `heartbeat_run_events.eventType`.

---

## Sources

### Primary (HIGH confidence)
- Direct code inspection: `packages/adapters/lmstudio-direct/src/server/execute.ts` -- full agentic loop, emitEvent pattern, all exit paths
- Direct code inspection: `server/src/services/heartbeat.ts` (header + columns) -- heartbeatRunListColumns, summarized resultJson
- Direct code inspection: `packages/db/src/schema/heartbeat_runs.ts` -- full column list
- Direct code inspection: `packages/db/src/schema/heartbeat_run_events.ts` -- eventType column, indexes
- Direct code inspection: `packages/db/src/schema/agent_health_state.ts` -- maxRetriesExceeded, backoffUntil
- Direct code inspection: `server/src/services/agent-health-state.ts` -- recordRunOutcome, getBackoffGate
- Direct code inspection: `ui/src/lib/status-colors.ts` -- all status badge colors including backoff
- Direct code inspection: `ui/src/lib/queryKeys.ts` -- queryKeys.heartbeats, queryKeys.dashboard
- Direct code inspection: `ui/src/App.tsx` -- boardRoutes() structure, plugin catch-all position
- Direct code inspection: `ui/src/pages/Dashboard.tsx` + `Activity.tsx` -- page pattern
- Direct code inspection: `ui/src/api/heartbeats.ts` -- existing heartbeats API client
- Direct code inspection: `~/Projects/renai/agents/ceo/HEARTBEAT.md` -- 6-step CEO checklist
- Direct code inspection: `~/Projects/renai/agents/chief-of-staff/HEARTBEAT.md` -- 6-step CoS checklist
- Direct code inspection: `~/Projects/renai/agents/ROSTER.md` -- 7 RenAI agents and roles
- Direct code inspection: `.planning/phases/03-orchestration-and-morning-review/3-CONTEXT.md` -- locked decisions

### Secondary (MEDIUM confidence)
- STATE.md: drizzle-kit migration workaround (manual SQL + journal) -- one previous phase confirmed this
- STATE.md: CEO/CoS exempt from idle pre-check via name heuristic -- implemented in Phase 1

### Tertiary (LOW confidence)
- None required for this phase.

---

## Metadata

**Confidence breakdown:**
- Heartbeat exit paths and emitEvent pattern: HIGH -- read all of execute.ts
- DB schema (heartbeat_runs, agentHealthState): HIGH -- read schema files directly
- UI page/route patterns: HIGH -- read Dashboard.tsx, Activity.tsx, App.tsx
- Heartbeat prompt contents: HIGH -- read both HEARTBEAT.md files directly
- Goals API ?status filter support: LOW -- not verified, flagged as open question

**Research date:** 2026-03-22
**Valid until:** 2026-04-22 (stable codebase, internal project)
