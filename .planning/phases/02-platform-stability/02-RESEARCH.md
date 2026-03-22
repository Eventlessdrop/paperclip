# Phase 2: Platform Stability - Research

**Researched:** 2026-03-22
**Domain:** DB-backed per-agent error backoff, global LM Studio connection backoff, reviewable UI state
**Confidence:** HIGH (all findings from direct codebase analysis)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-12:** New `agent_health_state` DB table tracking consecutive failures, last error time, and backoff status per agent
- **D-13:** Crashed agent auto-retries after configurable backoff (default: 2 retries, 5min intervals)
- **D-14:** After max retries, agent transitions to a reviewable "backoff" state visible in UI (not stuck as "running")
- **D-15:** Per-agent backoff -- one failing agent doesn't block others from their serial turn
- **D-16:** LM Studio ECONNREFUSED triggers global backoff -- all agents pause rather than 7 sequential error runs
- **D-17:** Manual agent restart (via UI) clears backoff state immediately (human override)
- **D-18:** This is a safety net -- with a stronger model, error backoff triggers less often, but it's still needed for overnight resilience
- **D-07:** Drop `globalMaxConcurrentRuns` from 5 to 1 (serial heartbeat execution)

### Claude's Discretion

- Exact Drizzle schema for `agent_health_state` table (columns, types, indexes)
- Whether backoff intervals are linear or exponential
- How to surface backoff state in the UI (badge, column, or separate view)
- Whether to add a `maxContextTokens` field to adapter config for the 128K upgrade
- Migration strategy for the schema change (Drizzle generate + migrate)

### Deferred Ideas (OUT OF SCOPE)

- CEO/CoS reunification (if stronger model handles full planning cycle)
- Context budget threshold update (28K/31K -> higher values for 128K context)
- Loop detection threshold tuning for stronger model
- Model upgrade (D-01 through D-06, D-08 through D-11)
- Validation protocol runs (D-19 through D-21)
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| RERR-01 | Crashed agent auto-retries after configurable backoff (default: 2 retries, 5min intervals) | `agent_health_state` table + service; consecutive failure counter + backoff gate in `enqueueWakeup` |
| RERR-02 | Agent in error state after max retries transitions to a reviewable state (not stuck in "running") | New `backoff` agent status wired into `finalizeAgentStatus`; UI badge in `status-colors.ts` |
| RERR-03 | Error backoff is per-agent (one failing agent doesn't block others) | Per-row keyed on `agentId` in `agent_health_state`; serial execution means each agent has its own turn |
| RERR-04 | LM Studio connection failure (ECONNREFUSED) triggers global backoff rather than 7 simultaneous error runs | `errorCode: "lmstudio_connection_error"` already emitted by `execute.ts`; global backoff singleton checked in `enqueueWakeup` |
</phase_requirements>

---

## Summary

Phase 2 is entirely about persisting error backoff state to the database so a crashing agent self-limits rather than consuming serial execution slots repeatedly. The codebase already emits structured error codes (`lmstudio_connection_error`, `stuck_loop`, `no_progress`, etc.) from Phase 1 work. Phase 2 reads those error codes at run completion, updates `agent_health_state`, and then gates the next wakeup.

The work is self-contained: one new DB table (`agent_health_state`), one new service module (`agent-health-state.ts`), and two small wiring points in `heartbeat.ts` -- after `setRunStatus` for recording outcomes, and near the top of `enqueueWakeup` for the gate check. The UI change is minimal: add a `"backoff"` entry to the existing `statusBadge` and `agentStatusDot` maps, and wire `finalizeAgentStatus` to set that status after max retries.

The model upgrade (Qwen3 32B or 235B MoE) and concurrency change (globalMaxConcurrentRuns=1) are already decided but are configuration operations, not code changes. They are deferred in scope; this plan covers only RERR-01 through RERR-04.

**Primary recommendation:** Build `agent_health_state` as a single-row-per-agent upsert table with consecutive failure count, backoff until timestamp, and last error code. Wire it in at run finalization and at wakeup enqueueing. Add a global ECONNREFUSED latch using a single-row "global" entry in the same table.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Drizzle ORM | existing (project) | Schema definition, migrations, DB queries | Already used throughout; `pgTable`, `uuid`, `integer`, `timestamp` are the established primitives |
| PostgreSQL | existing (project) | Persistent backoff state that survives restarts | In-memory Maps don't survive restarts -- Phase 1 architecture research confirmed this |
| TypeScript | existing (project) | Service module implementation | Matches all other server-side modules |

### Supporting

No new packages are needed. All patterns implement in existing files using existing dependencies.

**Installation:**

No new `pnpm install` required.

---

## Architecture Patterns

### Recommended New Files

```
packages/db/src/schema/
  agent_health_state.ts       # new table schema (NEW)

packages/db/src/schema/
  index.ts                    # add export for agent_health_state (MODIFY)

packages/db/src/migrations/
  [timestamp]_agent_health_state.sql   # generated by pnpm db:generate (NEW)

server/src/services/
  agent-health-state.ts       # backoff service (NEW)

server/src/services/
  heartbeat.ts                # 2 small wiring points (MODIFY)

ui/src/lib/
  status-colors.ts            # add "backoff" entries (MODIFY)
```

Total new files: 3. Modified files: 3.

---

### Pattern 1: agent_health_state DB Schema

**What:** Single-row-per-agent upsert table. Keyed on `agentId`. Stores consecutive failure count, backoff until timestamp, last error code, and whether the agent is in permanent max-retry state.

**Recommended schema:**

```typescript
// packages/db/src/schema/agent_health_state.ts
import { pgTable, uuid, text, timestamp, integer, index } from "drizzle-orm/pg-core";
import { agents } from "./agents.js";
import { companies } from "./companies.js";

// agentId = agent UUID, OR the sentinel "global" for LM Studio connection backoff
export const agentHealthState = pgTable(
  "agent_health_state",
  {
    agentId: text("agent_id").primaryKey(),  // uuid string OR "global"
    companyId: uuid("company_id").references(() => companies.id),  // null for "global" row
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    backoffUntil: timestamp("backoff_until", { withTimezone: true }),
    lastErrorCode: text("last_error_code"),
    maxRetriesExceeded: integer("max_retries_exceeded").notNull().default(0),  // 0 = no, 1 = yes
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    backoffUntilIdx: index("agent_health_state_backoff_until_idx").on(table.backoffUntil),
  }),
);
```

**Key design choices:**
- `agentId` is `text` not `uuid` so the sentinel string `"global"` can be stored in the same table for LM Studio connection backoff (RERR-04). Avoids a separate table.
- `backoffUntil IS NULL` means no backoff active. NULL check is cheaper than a boolean + timestamp pair.
- `maxRetriesExceeded` is an integer flag (0/1) so it persists across backoff expiry. Once an agent hits max retries it stays in reviewable state until a human clears it.
- `companyId` is nullable to allow the global row. No FK constraint needed on the global row since it uses a sentinel.

---

### Pattern 2: agent-health-state.ts Service

**What:** A narrow service module with four exported functions.

```typescript
// server/src/services/agent-health-state.ts
import type { Db } from "@paperclipai/db";

// Call this after every run completion (success or failure)
export async function recordRunOutcome(
  db: Db,
  agentId: string,
  companyId: string,
  outcome: "success" | "failed",
  errorCode?: string | null,
): Promise<void>

// Call this inside enqueueWakeup before creating a run
// Returns null if no backoff, or { backoffUntil, reason } if gated
export async function getBackoffGate(
  db: Db,
  agentId: string,
): Promise<{ backoffUntil: Date; reason: string } | null>

// Also used for RERR-04: check if global LM Studio backoff is active
// getBackoffGate(db, "global") handles this -- same function

// Called when user manually restarts agent from UI (D-17)
export async function clearAgentBackoff(
  db: Db,
  agentId: string,
): Promise<void>

// Whether agent has exceeded max retries and needs human review
export async function isMaxRetriesExceeded(
  db: Db,
  agentId: string,
): Promise<boolean>
```

**Backoff schedule (Claude's discretion -- linear intervals):**

| Consecutive failures | Backoff duration | Notes |
|---------------------|-----------------|-------|
| 1 | none | First failure: immediate retry |
| 2 | 5 minutes | D-13: default first backoff |
| 3+ (max retries) | permanent until cleared | D-14: reviewable state |

Default `maxRetries = 2` matches D-13. Configurable via optional parameter, but hardcoded default is fine for this phase.

Linear intervals (not exponential) because:
- With serial execution (globalMaxConcurrentRuns=1) there's no thundering herd problem that exponential backoff solves
- 5 minutes is already generous for an overnight run
- Exponential would create 30/60/120-min waits that defeat the overnight purpose

---

### Pattern 3: Wiring into heartbeat.ts

There are exactly two wiring points. Do not touch any other code in heartbeat.ts.

**Point 1: Record outcome after run completion**

The recording call goes after `setRunStatus` finishes, inside both the success path and the error path of `executeRun`. There are two catch blocks and one success path -- all three must call `recordRunOutcome`.

Looking at the existing code:
- Success path: after line ~2792 (`setRunStatus(run.id, status, {...})`)
- Inner catch path: after line ~2882 (`setRunStatus(run.id, "failed", {...})`)
- Outer catch path: after line ~2936 (`setRunStatus(runId, "failed", {...})`)

The cleanest approach: call `recordRunOutcome` from inside `finalizeAgentStatus` since it already receives the `outcome` parameter. This puts the logic in one place.

**Point 2: Gate check in enqueueWakeup**

Insert after the existing budget block check (~line 3167) and before the agent status check (~line 3179):

```typescript
// RERR-01, RERR-03, RERR-04: error backoff gate
const backoffGate = await getBackoffGate(db, agentId);
const globalBackoffGate = await getBackoffGate(db, "global");
const activeGate = backoffGate ?? globalBackoffGate;
if (activeGate) {
  await writeSkippedRequest(`backoff.${agentId === "global" ? "global_lmstudio" : "agent_error"}`);
  return null;
}
```

**Point 3: finalizeAgentStatus must set "backoff" status**

When `isMaxRetriesExceeded` is true, the agent should surface as `"backoff"` in the UI instead of `"error"`. Modify `finalizeAgentStatus` to check:

```typescript
const nextStatus =
  runningCount > 0 ? "running"
  : outcome === "succeeded" || outcome === "cancelled" ? "idle"
  : (await isMaxRetriesExceeded(db, agentId)) ? "backoff"
  : "error";
```

---

### Pattern 4: RERR-04 Global LM Studio Backoff

**What:** When a run ends with `errorCode === "lmstudio_connection_error"`, record outcome against the `"global"` sentinel instead of (or in addition to) the per-agent row. The `getBackoffGate(db, "global")` check in `enqueueWakeup` blocks ALL agents when LM Studio is unreachable.

**Duration:** 5 minutes (same as per-agent backoff interval). If LM Studio is down for more than 5 minutes overnight, the operator will see it in the morning. No need for exponential escalation here.

**Reset:** Global backoff clears automatically when `backoffUntil < now`. No manual clear needed -- LM Studio coming back up is self-healing.

**Implementation:**

```typescript
// Inside recordRunOutcome:
if (outcome === "failed" && errorCode === "lmstudio_connection_error") {
  // Also set a global backoff
  await upsertHealthState(db, "global", null, {
    consecutiveFailures: 1,  // always 1 -- just needs a backoffUntil
    backoffUntil: new Date(Date.now() + 5 * 60 * 1000),
    lastErrorCode: errorCode,
  });
}
```

---

### Pattern 5: UI Backoff State

**What:** Add `"backoff"` to `statusBadge` and `agentStatusDot` in `status-colors.ts`. No new component needed -- `StatusBadge` and the existing dot component already handle unknown statuses gracefully via defaults.

```typescript
// ui/src/lib/status-colors.ts additions

// statusBadge
backoff: "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300",

// agentStatusDot
backoff: "bg-amber-400",
```

Amber (not red) because "backoff" is a recoverable state, not a terminal error. Red is reserved for `"error"` (unrecoverable without investigation).

**Manual restart / clear backoff:** The existing agent restart endpoint (or a new `POST /api/agents/:id/clear-backoff`) should call `clearAgentBackoff(db, agentId)` and then set the agent status back to `"idle"`. This satisfies D-17.

---

### Anti-Patterns to Avoid

- **In-memory backoff tracking:** The `startLocksByAgent` Map pattern does not survive restarts. `agent_health_state` must be DB-backed (D-12).
- **Touching heartbeat.ts internals:** Only the two wiring points described above. The `finalizeAgentStatus` modification is minimal. Do not refactor the closure structure.
- **Separate tables for global vs per-agent backoff:** The `"global"` sentinel row in the same table avoids schema sprawl. One table, one query pattern.
- **Blocking the wakeup with a hard error:** Return `null` from `enqueueWakeup` (existing `writeSkippedRequest` pattern) rather than throwing. The caller already handles null returns gracefully.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Restart-safe backoff state | In-memory Map | `agent_health_state` DB table | Maps are lost on restart -- overnight runs involve at least one restart |
| DB upsert pattern | Custom merge logic | Drizzle `onConflictDoUpdate` | Already used in `agentRuntimeState` upserts in heartbeat.ts -- follow the same pattern |
| Status badge for new state | New React component | Extend `status-colors.ts` + existing `StatusBadge` | StatusBadge renders any string with unknown status falling back to the default style |

**Key insight:** This phase has no complex algorithmic problems. The complexity is entirely in correct wiring -- calling the right function in the right place in a 4000-line service.

---

## Common Pitfalls

### Pitfall 1: Blocking the Wakeup Path with a DB Query

**What goes wrong:** A DB query in `enqueueWakeup` that is slow or throws causes timer-triggered wakeups to stack up or fail silently.

**Why it happens:** `enqueueWakeup` is called in a tight loop from `tickTimers` for every agent on every scheduler tick.

**How to avoid:** The backoff gate query must be indexed (`backoff_until` index on `agent_health_state`) and wrapped in a try/catch that fails open:

```typescript
let activeGate = null;
try {
  activeGate = await getBackoffGate(db, agentId) ?? await getBackoffGate(db, "global");
} catch {
  // fail open -- don't block wakeups if health state table is unavailable
  logger.warn({ agentId }, "agent_health_state lookup failed, proceeding without gate");
}
```

**Warning signs:** Slow `tickTimers` execution logged at `info` level.

---

### Pitfall 2: double-recording outcome for the same run

**What goes wrong:** If `recordRunOutcome` is called from both `finalizeAgentStatus` AND directly from the catch blocks, consecutive failure count increments twice for a single failure.

**How to avoid:** Put the recording call in exactly one place. Recommended: inside `finalizeAgentStatus` which is always called at the end of every code path in `executeRun`.

**Warning signs:** `consecutiveFailures` jumping by 2 per run.

---

### Pitfall 3: Global backoff blocking non-LM Studio agents

**What goes wrong:** If other adapters (claude_local, codex_local) are wired through the same global backoff gate, a LM Studio outage blocks Claude-backed agents unnecessarily.

**How to avoid:** Check adapter type before applying global backoff:

```typescript
const isLmStudioAgent = agent.adapterType === "lmstudio_direct";
const globalGate = isLmStudioAgent ? await getBackoffGate(db, "global") : null;
```

**Warning signs:** Non-LM Studio agents are blocked during a LM Studio outage.

---

### Pitfall 4: Backoff not clearing after manual restart

**What goes wrong:** Operator clicks restart in UI, agent status goes to `"idle"`, but `backoffUntil` is still set in DB. Next heartbeat tick evaluates the gate and skips the agent again.

**How to avoid:** The restart endpoint must call `clearAgentBackoff(db, agentId)` atomically with setting agent status. Use a DB transaction or ensure both calls succeed.

**Warning signs:** Agent shows "idle" in UI but never actually runs.

---

## Code Examples

### Drizzle upsert pattern (from existing codebase)

Heartbeat.ts already uses `onConflictDoUpdate` for `agentRuntimeState`. Follow the same pattern:

```typescript
// Source: server/src/services/heartbeat.ts (agentRuntimeState upsert pattern)
await db
  .insert(agentHealthState)
  .values({
    agentId,
    companyId,
    consecutiveFailures: 1,
    backoffUntil: computedBackoffUntil,
    lastErrorCode: errorCode ?? null,
    updatedAt: new Date(),
  })
  .onConflictDoUpdate({
    target: agentHealthState.agentId,
    set: {
      consecutiveFailures: sql`agent_health_state.consecutive_failures + 1`,
      backoffUntil: computedBackoffUntil,
      lastErrorCode: errorCode ?? null,
      updatedAt: new Date(),
    },
  });
```

### writeSkippedRequest pattern (from existing codebase)

```typescript
// Source: server/src/services/heartbeat.ts ~line 3142
const writeSkippedRequest = async (skipReason: string) => {
  await db.insert(agentWakeupRequests).values({
    companyId: agent.companyId,
    agentId,
    source,
    triggerDetail,
    reason: skipReason,   // e.g., "backoff.agent_error" or "backoff.global_lmstudio"
    payload,
    status: "skipped",
    requestedByActorType: opts.requestedByActorType ?? null,
    requestedByActorId: opts.requestedByActorId ?? null,
    idempotencyKey: opts.idempotencyKey ?? null,
    finishedAt: new Date(),
  });
};
```

### finalizeAgentStatus current shape

```typescript
// Source: server/src/services/heartbeat.ts ~line 1767
async function finalizeAgentStatus(
  agentId: string,
  outcome: "succeeded" | "failed" | "cancelled" | "timed_out",
) {
  // ...
  const nextStatus =
    runningCount > 0 ? "running"
    : outcome === "succeeded" || outcome === "cancelled" ? "idle"
    : "error";   // <-- Phase 2 adds: check isMaxRetriesExceeded, return "backoff" if true
  // ...
}
```

### Error codes emitted by execute.ts

These are the codes that `recordRunOutcome` should react to:

```typescript
// Source: packages/adapters/lmstudio-direct/src/server/execute.ts
errorCode: isConnectionError ? "lmstudio_connection_error" : "lmstudio_api_error"

// Source: packages/adapters/lmstudio-direct/src/server/execute.ts (Phase 1 work)
errorCode: "stuck_loop"       // 3 identical tool calls
errorCode: "no_progress"      // 5 turns without Paperclip API call
errorCode: "context_overflow" // token budget abort
errorCode: "no_work"          // idle pre-check exit
```

`no_work` should NOT increment failure count -- it is a clean exit, not an error.

---

## State of the Art

| Old Approach | Current Approach | Impact for Phase 2 |
|--------------|------------------|-------------------|
| In-memory start locks | DB-backed state required | Confirms `agent_health_state` must be DB-backed |
| globalMaxConcurrentRuns=5 (parallel) | globalMaxConcurrentRuns=1 (serial) | Serial execution means backoff for one agent does not delay others (RERR-03 is trivially satisfied by serial design) |
| errorCode emitted but not acted on | Phase 1 emits structured error codes | Phase 2 consumes them -- `lmstudio_connection_error` is already the trigger for RERR-04 |
| Agent stuck as "running" after crash | Phase 1 orphan reap clears "running" | Phase 2 adds a forward-looking gate; Phase 1 handles recovery; together they close the reliability loop |

---

## Open Questions

1. **Should RERR-04 global backoff also increment per-agent failure counts?**
   - What we know: ECONNREFUSED affects all agents simultaneously. It is not a per-agent fault.
   - What's unclear: Should the per-agent consecutive failure count also increment, or only the global row?
   - Recommendation: Only increment global row. Per-agent count should reflect agent-specific failures (bad instructions, bad tool use), not infrastructure outages. An operator debugging "why is CEO in backoff?" should not see "2 consecutive failures" when the real cause was a LM Studio restart.

2. **Should `no_work` exit (errorCode="no_work", exitCode=0) clear backoff?**
   - What we know: `no_work` has exitCode=0 but status="failed" (Phase 1 decision). It is not a real failure.
   - What's unclear: If `recordRunOutcome` receives status=failed for a no_work run, will it incorrectly increment the failure count?
   - Recommendation: Filter by both `outcome === "failed"` AND `errorCode !== "no_work"` before incrementing. Clean exits (no_work, context_overflow with exitCode=0) should not trigger backoff.

3. **Where exactly should `clearAgentBackoff` be called for D-17?**
   - What we know: The CONTEXT.md says "manual agent restart (via UI) clears backoff state immediately."
   - What's unclear: Is there an existing "restart agent" API endpoint to attach this to, or does a new endpoint need to be added?
   - Recommendation: Check for an existing restart/clear route in `server/src/routes/`. If found, add the clearAgentBackoff call there. If not, add a minimal `POST /api/agents/:id/clear-backoff` route. This is a small addition, not a new subsystem.

---

## Sources

### Primary (HIGH confidence)

- Direct codebase analysis: `server/src/services/heartbeat.ts` -- `enqueueWakeup` at ~line 3119, `finalizeAgentStatus` at ~line 1767, `executeRun` at ~line 2033
- Direct codebase analysis: `packages/adapters/lmstudio-direct/src/server/execute.ts` -- error code emission at ~line 504-517
- Direct codebase analysis: `packages/db/src/schema/agent_runtime_state.ts` -- upsert pattern to follow
- Direct codebase analysis: `packages/db/src/schema/agents.ts` -- existing agent status values
- Direct codebase analysis: `packages/db/src/schema/heartbeat_runs.ts` -- errorCode field
- Direct codebase analysis: `ui/src/lib/status-colors.ts` -- existing badge map, where to add "backoff"
- Direct codebase analysis: `ui/src/components/StatusBadge.tsx` -- zero-change extension via status-colors.ts
- `.planning/research/ARCHITECTURE.md` -- strangler fig pattern, integration points, anti-patterns
- `.planning/research/STACK.md` -- LM Studio error codes, DB-backed lock rationale

### Secondary (MEDIUM confidence)

- `.planning/research/FEATURES.md` -- error recovery feature analysis, confirmed DB backoff is the right approach
- Phase 1 CONTEXT.md decisions -- exitCode=0 for budget abort, no_work errorCode convention

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH -- no new packages, direct codebase verification
- Architecture patterns: HIGH -- all integration points verified in live code
- Pitfalls: HIGH -- derived from direct code reading of the enqueueWakeup and executeRun call paths
- UI changes: HIGH -- StatusBadge verified to use string lookup with fallback

**Research date:** 2026-03-22
**Valid until:** 2026-04-22 (stable codebase, no upstream churn expected on these files)
