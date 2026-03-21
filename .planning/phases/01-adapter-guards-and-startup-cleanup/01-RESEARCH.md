# Phase 1: Adapter Guards and Startup Cleanup - Research

**Researched:** 2026-03-22
**Domain:** TypeScript adapter module integration (lmstudio_direct), heartbeat service startup, Drizzle ORM DB queries
**Confidence:** HIGH - all findings drawn from direct codebase inspection

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Estimate token count before each LM Studio API call using 4 chars/token heuristic on the full message array (system prompt + conversation history)
- **D-02:** Log a warning event at 28K tokens consumed
- **D-03:** Abort the run gracefully at 31K tokens -- before sending the API call, not mid-response
- **D-04:** On abort, emit a structured summary of work completed (issues touched, tool calls made, turns completed)
- **D-05:** Save session state on abort so the next heartbeat can continue from context
- **D-06:** New module: `context-budget.ts` in `packages/adapters/lmstudio-direct/src/server/` -- imported and called in `execute.ts` before each API call in the agentic loop (line ~390)
- **D-07:** Detect loops via tool call fingerprinting -- hash of (tool name + JSON-serialized args). 3 consecutive identical fingerprints = kill with "stuck_loop" error code
- **D-08:** Also detect no-progress loops: 5 consecutive turns where no Paperclip API tool was called (no issue updates, no comments, no status changes) = kill with "no_progress" error code
- **D-09:** Loop-killed runs are eligible for auto-retry in Phase 2 (RERR-01). For now, they transition to error state.
- **D-10:** New module: `loop-detector.ts` in `packages/adapters/lmstudio-direct/src/server/` -- tracks per-turn fingerprints and progress signals, exposes `checkLoop(turn, toolName, toolArgs)` and `checkProgress(turn, apiCallsMade)`
- **D-11:** Run cleanup immediately at server boot, before the first `tickTimers` call
- **D-12:** Call existing `reapOrphanedRuns()` (heartbeat.ts line 1813) with `{ includeRunning: true }` to mark all stale "running" runs as failed with reason "server_restart"
- **D-13:** Release all `checkoutRunId` references on issues pointing to reaped runs (set to null)
- **D-14:** Emit a log event per cleaned-up run (visible in server logs for debugging)
- **D-15:** Do NOT auto-retry cleaned runs -- Phase 2 handles retry with backoff. This phase only cleans up.
- **D-16:** Wire into server startup sequence (likely `server/src/index.ts` or wherever heartbeat engine initializes)
- **D-17:** Add a pre-check in the heartbeat dispatch path (before adapter invocation) that queries DB for assigned issues for the agent
- **D-18:** If no assigned issues exist, skip the LM Studio call entirely -- do not invoke the adapter
- **D-19:** Log a lightweight "no_work" event (not a full heartbeat run record) so idle state is visible without run noise
- **D-20:** This runs in heartbeat scheduler scope, not in the adapter -- zero LM Studio slot consumption for idle agents
- **D-21:** Wire into `enqueueWakeup()` or the run dispatch logic in `heartbeat.ts` (line ~3077)

### Claude's Discretion

- Exact hashing algorithm for tool call fingerprints (SHA-256 vs simpler hash)
- Exact format of the "work summary" emitted on context budget abort
- Whether "no_work" events are stored in a table or just logged to stdout
- Specific error codes and event format (as long as they're machine-parseable)
- How to handle edge case where agent has no assigned issues but is a CEO/CoS (these generate their own work) -- likely exempt from idle pre-check based on agent role

### Deferred Ideas (OUT OF SCOPE)

- Context compaction (summarize and continue when approaching limit) -- Phase 2+, too complex for this phase
- Auto-retry on crash with backoff -- Phase 2 (RERR-01..04)
- CEO/CoS role-aware idle behavior (they generate their own work, shouldn't be skipped) -- note for Phase 3
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CTXM-01 | Pre-flight token budget check before each LM Studio API call | Token estimation heuristic confirmed; insertion point is top of `for (let turn...)` loop at execute.ts:390 |
| CTXM-02 | Warning logged at 28K tokens consumed | `emitEvent()` pattern confirmed; warning threshold distinct from abort threshold |
| CTXM-03 | Run aborted gracefully at 31K tokens with summary of work done | Return early from loop; existing return shape documented below; session save before return confirmed via `saveMessages()` |
| CTXM-04 | Token estimation uses 4 chars/token heuristic (validated for Qwen3) | heuristic applies to `JSON.stringify(messages)` length; existing `totalInputTokens` cannot be used pre-call (it accumulates post-response) |
| LOOP-01 | Detect N consecutive turns with identical tool calls (fingerprint-based) | Tool call structure (`toolCall.function.name` + `toolCall.function.arguments`) confirmed; insertion point is after tool execution block at execute.ts:581 |
| LOOP-02 | Detect N consecutive turns with no issue state change | Paperclip API calls are `http_request` tool calls to `PAPERCLIP_API_URL`; detection requires inspecting tool name and URL |
| LOOP-03 | Circuit breaker kills run after detection, emits "stuck_loop" error code | Return shape confirmed; pattern mirrors existing crash return path |
| LOOP-04 | Loop-killed run is eligible for auto-retry (RERR-01) with different seed/approach | errorCode field on return is machine-parseable; Phase 2 reads it |
| RECV-01 | Server restart marks all orphaned "running" runs as failed with reason "server_restart" | Existing startup reap uses `staleThresholdMs: 5 * 60 * 1000` and errorCode "process_lost" -- needs adjustment (see Critical Finding below) |
| RECV-02 | Server restart releases issue checkouts (checkoutRunId) pointing to dead runs | `checkoutRunId` is on issues table; NOT cleared by existing `releaseIssueExecutionAndPromote()` -- that only clears `executionRunId`; gap confirmed |
| RECV-03 | Startup reap completes before first heartbeat scheduler tick | `tickTimers` runs inside `setInterval()`; the startup reap call is `void` (fire-and-forget) -- ordering guaranteed only if we await it before the interval starts |
| IDLE-01 | Heartbeat pre-check exits early if agent has no assigned issues and no goal gaps | Query pattern: `assigneeAgentId = agentId AND status IN (...)` on issues table; index `issues_company_assignee_status_idx` covers this |
| IDLE-02 | Early exit does not consume an LM Studio slot (check happens before API call) | Insertion point is `executeRun()` in heartbeat.ts:2033, before the adapter invocation at ~line 2184 |
| IDLE-03 | Idle agents log a lightweight "no_work" status (not a full run record) | Discretion: stdout log only is simplest; avoids schema change |
</phase_requirements>

---

## Summary

Phase 1 adds three independent guards to the lmstudio_direct adapter and heartbeat server. All three are additive changes: new modules inserted at existing call sites, no DB schema changes.

**Context budget guard (CTXM):** The agentic loop in `execute.ts` does not check message size before calling LM Studio. The fix is a `context-budget.ts` module that estimates tokens via `JSON.stringify(messages).length / 4` at the top of each turn. Warning at 28K, abort at 31K. On abort, save messages via `saveMessages()`, emit a structured result event, and return with `exitCode: 0` (graceful) and a summary payload.

**Loop detector (LOOP):** The loop runs tool calls one per turn. The fix is a `loop-detector.ts` module that tracks per-turn fingerprints (tool name + args hash) and counts turns without an `http_request` call to a Paperclip API URL. Both checks run after tool execution. 3 identical consecutive fingerprints = `stuck_loop`, 5 no-progress turns = `no_progress`. Both kill the run with a structured error return matching the existing crash return shape.

**Startup orphan reap and idle pre-check (RECV, IDLE):** There is already a startup orphan reap in `server/src/index.ts` at line 545. However, it (1) uses a 5-minute stale threshold that may miss recently-crashed runs, (2) uses error code "process_lost" not "server_restart", (3) fires and forgets so `tickTimers` may race it, and (4) does not clear `checkoutRunId` (only `executionRunId`). These four gaps need targeted fixes. The idle pre-check goes into `executeRun()` after the agent is loaded but before workspace resolution and adapter invocation.

**Primary recommendation:** Follow the plan-of-record exactly. All integration points are confirmed. No DB migrations needed.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| TypeScript | project-wide | All new modules written in TypeScript | Project standard; tsconfig is in packages/adapters/lmstudio-direct |
| Node.js `crypto` (built-in) | Node >= 20 | SHA-256 or FNV-style hash for tool fingerprints | Already in use elsewhere; zero-dependency |
| Drizzle ORM | project version | DB queries for idle pre-check and checkoutRunId clearing | Already used in heartbeat.ts |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@paperclipai/adapter-utils` | project version | `asNumber`, `asBoolean`, config parsing | All adapter modules use this pattern |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| SHA-256 for fingerprint | FNV-1a / murmur | SHA-256 is in Node stdlib, no dependency; FNV is faster but requires a helper or npm package. For 3-call window, SHA-256 is fine. |
| `crypto` built-in | `object-hash` npm | `object-hash` is more ergonomic but adds a dependency. Prefer built-in for a simple (name + args) hash. |

**Installation:** No new packages needed.

---

## Architecture Patterns

### Recommended Project Structure

New files fit the existing adapter module pattern:

```
packages/adapters/lmstudio-direct/src/server/
  context-budget.ts   # CTXM-01..04 - new module
  loop-detector.ts    # LOOP-01..04 - new module
  execute.ts          # modified - import and call both new modules
  session.ts          # unchanged - saveMessages() already works
  tools.ts            # unchanged - tool name constants sourced from here
```

### Pattern 1: Pre-turn budget check in `context-budget.ts`

**What:** Called at top of `for (let turn = 0; turn < maxTurns; turn++)` before the LM Studio `fetch`. Returns `{ status: "ok" | "warn" | "abort", estimatedTokens: number }`.

**When to use:** Every turn.

**Example:**
```typescript
// context-budget.ts
export interface BudgetCheckResult {
  status: "ok" | "warn" | "abort";
  estimatedTokens: number;
}

export function checkContextBudget(messages: unknown[]): BudgetCheckResult {
  const chars = JSON.stringify(messages).length;
  const estimatedTokens = Math.ceil(chars / 4);
  if (estimatedTokens >= 31_000) return { status: "abort", estimatedTokens };
  if (estimatedTokens >= 28_000) return { status: "warn", estimatedTokens };
  return { status: "ok", estimatedTokens };
}
```

Integration point in `execute.ts` at the top of the turn loop (before the `fetchWithRetry` call at line ~410):

```typescript
// inside for (let turn = 0; ...) loop, before the LM Studio API call block
const budget = checkContextBudget(messages);
if (budget.status === "warn") {
  emitEvent(onLog, { type: "system", subtype: "context_warning", estimated_tokens: budget.estimatedTokens });
}
if (budget.status === "abort") {
  // save session and return gracefully
  const messagesFile = await saveMessages(sessionId!, messages);
  emitEvent(onLog, {
    type: "result",
    subtype: "context_budget_abort",
    is_error: false,
    estimated_tokens: budget.estimatedTokens,
    turns_completed: turn,
    result: lastAssistantText,
    session_id: sessionId,
  });
  return {
    exitCode: 0,
    signal: null,
    timedOut: false,
    errorMessage: null,
    errorCode: "context_budget_abort",
    // ... standard fields
  };
}
```

### Pattern 2: Loop detector in `loop-detector.ts`

**What:** Stateful class initialized once per run. Two checks: `checkFingerprint(toolName, toolArgs)` returns `"loop" | "ok"`, `checkProgress(turnsSinceLastApiCall)` returns `"no_progress" | "ok"`.

**When to use:** After all tool calls in a turn have executed.

**Example:**
```typescript
// loop-detector.ts
import { createHash } from "node:crypto";

export class LoopDetector {
  private consecutiveFingerprints = 0;
  private lastFingerprint: string | null = null;
  private turnsWithoutApiCall = 0;

  // Call once per tool call
  checkFingerprint(toolName: string, toolArgs: Record<string, unknown>): "loop" | "ok" {
    const fp = createHash("sha256")
      .update(toolName + JSON.stringify(toolArgs))
      .digest("hex");
    if (fp === this.lastFingerprint) {
      this.consecutiveFingerprints++;
    } else {
      this.consecutiveFingerprints = 1;
      this.lastFingerprint = fp;
    }
    return this.consecutiveFingerprints >= 3 ? "loop" : "ok";
  }

  // Call once per turn with whether any http_request to PAPERCLIP_API_URL was made
  checkProgress(hadApiCall: boolean): "no_progress" | "ok" {
    if (hadApiCall) {
      this.turnsWithoutApiCall = 0;
    } else {
      this.turnsWithoutApiCall++;
    }
    return this.turnsWithoutApiCall >= 5 ? "no_progress" : "ok";
  }
}
```

Integration in `execute.ts` after the tool execution block (after line ~581, before next turn iteration):

```typescript
// inside the tool execution for-loop:
const fpResult = loopDetector.checkFingerprint(toolName, toolArgs);
if (fpResult === "loop") {
  emitEvent(onLog, { type: "result", subtype: "stuck_loop", is_error: true, ... });
  return { exitCode: 1, errorCode: "stuck_loop", ... };
}

// after the tool execution for-loop (per-turn progress check):
const hadApiCall = toolCalls.some(tc =>
  tc.function.name === "http_request" &&
  String(safeParseArgs(tc.function.arguments).args.url ?? "").includes(baseUrl)
);
// Note: PAPERCLIP_API_URL is available in env -- use env.PAPERCLIP_API_URL if set
const progressResult = loopDetector.checkProgress(hadApiCall);
if (progressResult === "no_progress") {
  return { exitCode: 1, errorCode: "no_progress", ... };
}
```

**Progress detection refinement:** The "Paperclip API call" detector should check `http_request` tool calls where `url` contains the Paperclip API base URL. `env.PAPERCLIP_API_URL` is set to `http://<host>:<port>` (set by `server/src/index.ts` at line 509). The `env` map is available in the execute function scope.

### Pattern 3: Startup orphan reap changes in `server/src/index.ts`

**What:** Modify the existing startup reap (lines 544-550) to:
1. Remove `staleThresholdMs` (or set it to 0) so all running rows are reaped immediately
2. Add a separate pass to clear `checkoutRunId` on affected issues
3. Convert from `void` fire-and-forget to `await` before `setInterval` starts

**When to use:** Server startup, before heartbeat interval starts.

**Example:**
```typescript
// Before the setInterval:
try {
  const result = await heartbeat.reapOrphanedRuns({ includeRunning: true });
  if (result.reaped > 0) {
    logger.warn({ reaped: result.reaped, runIds: result.runIds }, "startup: reaped orphaned runs");
    // Clear checkoutRunId on issues pointing to reaped runs
    if (result.runIds.length > 0) {
      await db.update(issues)
        .set({ checkoutRunId: null, updatedAt: new Date() })
        .where(inArray(issues.checkoutRunId, result.runIds));
    }
  }
} catch (err) {
  logger.error({ err }, "startup reap failed");
}
// Now start the interval
setInterval(() => { ... }, config.heartbeatSchedulerIntervalMs);
```

**Important note on `reapOrphanedRuns` error code:** The existing function uses `errorCode: "process_lost"`. Decision D-12 says reason should be "server_restart". The cleanest fix is to either (a) add an optional `errorCode` param to `reapOrphanedRuns`, or (b) do a follow-up UPDATE after the reap to set `error_code = 'server_restart'` on the reaped run IDs. Option (b) is a strangler-fig addition without touching the existing function signature.

### Pattern 4: Idle pre-check in `executeRun()` in `heartbeat.ts`

**What:** Early-exit a run if the agent has no assigned issues in actionable statuses.

**When to use:** In `executeRun()` after agent is loaded (line ~2050) but before workspace resolution (~line 2136).

**Example:**
```typescript
// After agent is confirmed non-null, before ensureRuntimeState:
const assignedIssueCount = await db
  .select({ count: sql<number>`count(*)::int` })
  .from(issues)
  .where(
    and(
      eq(issues.assigneeAgentId, agentId),
      eq(issues.companyId, agent.companyId),
      inArray(issues.status, ["backlog", "todo", "in_progress", "in_review", "blocked"]),
      isNull(issues.hiddenAt),
    ),
  )
  .then((rows) => rows[0]?.count ?? 0);

if (assignedIssueCount === 0) {
  logger.info({ agentId, runId }, "no_work: agent has no assigned issues, skipping LM Studio call");
  // Finalize the run as skipped (not failed) so it doesn't show as noise
  await setRunStatus(runId, "failed", {
    error: "No assigned issues",
    errorCode: "no_work",
    finishedAt: new Date(),
  });
  await setWakeupStatus(run.wakeupRequestId, "skipped", { finishedAt: new Date(), error: "no_work" });
  activeRunExecutions.delete(run.id);
  return;
}
```

**CEO/CoS exemption (Claude's Discretion):** To exempt CEO/CoS agents, check `agent.name` or a role field. Simplest heuristic: if `agent.name.toLowerCase().includes("ceo")` or `"cos"` or `"chief"`, skip the idle check. This is a temporary exemption; Phase 3 will handle CEO orchestration properly.

### Anti-Patterns to Avoid

- **Don't call `JSON.stringify` on messages twice** (once for budget check, once for the API body) -- pass the already-serialized body or reuse the estimate. The budget check calls `JSON.stringify(messages)` which is cheap enough at this scale but should happen once.
- **Don't reset `lastFingerprint` when fingerprints differ** -- clear the consecutive counter but keep tracking. The intent is 3 *consecutive*, not 3 total.
- **Don't await the idle pre-check inside the `startLocksByAgent` mutex** -- the DB query is safe outside it, and the function is already inside `withAgentStartLock` at a higher level.
- **Don't use `void` for the startup reap** -- the race condition with `setInterval` is real. The reap must complete before the first tick.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Token counting | Custom tokenizer | 4 chars/token heuristic | Exact token counts require model-specific tokenizer. The 4 chars/token heuristic is already validated for Qwen3 and is good enough for a safety buffer. |
| Message serialization for budget | Custom size calculator | `JSON.stringify(messages).length / 4` | Messages are already a typed `ChatMessage[]`; JSON serialization is what actually gets sent over the wire. |
| Fingerprint hashing | Rolling hash or string concat | `crypto.createHash('sha256')` | Built-in; no edge cases with special chars in tool args. |
| Issue counting | Parsing heartbeat state | Direct Drizzle query on `issues` table | The heartbeat already queries issues directly; same pattern. |

**Key insight:** All three features are purely additive guards. None of them require new infrastructure -- they wrap existing call sites.

---

## Critical Findings (Implementation Gotchas)

### Finding 1: Startup reap already exists but is insufficient

**File:** `server/src/index.ts` lines 544-550

The startup reap already calls `heartbeat.reapOrphanedRuns({ staleThresholdMs: 5 * 60 * 1000, includeRunning: true })` as a fire-and-forget `void`. This means:

1. **Race condition:** `tickTimers` fires at `setInterval` time (next tick); if the reap takes > 0ms, the first tick may dispatch agents before orphans are cleared.
2. **5-minute threshold:** A run that crashed 2 minutes before server restart will NOT be reaped. RECV-01 requires all orphans cleared, not just stale ones.
3. **Error code is "process_lost":** D-12 says "server_restart". Needs a targeted fix.
4. **`checkoutRunId` not cleared:** `releaseIssueExecutionAndPromote()` only clears `executionRunId`; `checkoutRunId` is a separate column. RECV-02 requires an explicit UPDATE.

**Fix:** Convert `void heartbeat.reapOrphanedRuns(...)` to `await heartbeat.reapOrphanedRuns({ includeRunning: true })` (no stale threshold), add `checkoutRunId` clearing, and add "server_restart" error code tagging -- all before `setInterval`.

### Finding 2: Token estimation must use pre-call message array, not `totalInputTokens`

**File:** `packages/adapters/lmstudio-direct/src/server/execute.ts` lines 464-466

`totalInputTokens` and `totalOutputTokens` are accumulated AFTER each response (`response.usage.prompt_tokens`). They cannot be used for a pre-call budget check because they don't account for the current turn's input. The correct approach is `JSON.stringify(messages).length / 4` applied to the `messages` array as it exists at the top of each turn.

### Finding 3: Progress detection requires checking `http_request` tool URL against `env.PAPERCLIP_API_URL`

**File:** `packages/adapters/lmstudio-direct/src/server/execute.ts` line 509 (index.ts sets `PAPERCLIP_API_URL`)

The only Paperclip-state-mutating mechanism available to the agent is the `http_request` tool calling the Paperclip API. `env.PAPERCLIP_API_URL` is set by the server at startup (`process.env.PAPERCLIP_API_URL = 'http://<host>:<port>'`). In `execute.ts`, `env` is built from `buildPaperclipEnv(agent)` plus additions; `PAPERCLIP_API_URL` will be in `process.env` at that point. The loop detector's progress check should match against `(env.PAPERCLIP_API_URL ?? process.env.PAPERCLIP_API_URL ?? "http://localhost:3100")` as a URL prefix.

### Finding 4: `executeRun()` is the right insertion point for idle pre-check, not `enqueueWakeup()`

**File:** `server/src/services/heartbeat.ts` line 2033

Decision D-21 says "wire into `enqueueWakeup()` or the run dispatch logic". After reading the code, `enqueueWakeup()` is too early -- it creates the run record before knowing if work exists, and multiple code paths call `startNextQueuedRunForAgent` which calls `executeRun`. The correct insertion is inside `executeRun()` after `getAgent()` succeeds (line ~2050), before `ensureRuntimeState()` (line ~2066). This is the point where the run is "claimed" and about to invoke the adapter.

**Warning:** `executeRun` is also called for non-timer sources (on-demand, issue-directed wakeups). The idle check should only apply to `source === "timer"` invocations (or check `run.invocationSource === "timer"`). A human-triggered wakeup should not be silently killed.

### Finding 5: `setRunStatus` to "failed" with `errorCode: "no_work"` is the right idle run termination

Looking at the run lifecycle: a run that exits early via the idle check needs to be moved out of "running" status so it doesn't get picked up by the periodic reaper. Using `setRunStatus(runId, "failed", { errorCode: "no_work" })` is semantically imprecise but mechanically correct. An alternative is a new "skipped" terminal status, but that requires a DB migration. Using "failed" with a distinct `errorCode: "no_work"` is the zero-migration path and is filterable in the UI.

---

## Common Pitfalls

### Pitfall 1: `consecutiveFingerprints` resets on tool-call-free turns

**What goes wrong:** If a turn produces no tool calls (agent replies with text only), the fingerprint counter should not reset -- the agent isn't making progress either way. But the loop detection must distinguish "no tool call" from "different tool call."

**Why it happens:** The detector is per-tool-call, but turns can have multiple tool calls or zero tool calls.

**How to avoid:** Track the fingerprint per-call within a turn. The "consecutive" window is consecutive *same-fingerprint tool calls*, not turns. Reset the counter only when a *different* fingerprint appears.

**Warning signs:** Agent oscillates between text-only turns and repeated tool calls without the circuit breaker firing.

### Pitfall 2: No-progress detector fires on legitimate multi-turn reasoning

**What goes wrong:** An agent may spend 5 turns reading files and analyzing code before making its first API call. This would trigger the no-progress detector.

**Why it happens:** "No Paperclip API calls" is an imperfect proxy for "no progress."

**How to avoid:** The threshold of 5 is intentionally lenient. Also consider: `read_file`, `run_command`, and `glob_files` are not progress signals, but they indicate the agent is working. For now, the requirement is clear (D-08), so implement as specified. If false positives occur in practice, the threshold can be raised without changing the interface.

**Warning signs:** Legitimate research-heavy agents getting killed. Check via run transcript review after first overnight run.

### Pitfall 3: Session save on context-budget abort overwrites a valid session

**What goes wrong:** On abort, `saveMessages(sessionId!, messages)` is called. If the session ID is from a prior resumed session, saving the current (long) messages array overwrites the previous state. The next heartbeat will resume from the same bloated session, triggering abort again immediately.

**Why it happens:** Session continuity and context budget interact.

**How to avoid:** On context-budget abort, save the messages (so the next run can see what was accomplished) but the heartbeat system's session continuation is a separate concern -- Phase 2 (context compaction) handles the truncation. For Phase 1, saving the full messages is correct per D-05. The next heartbeat will resume and immediately hit the budget check, which will abort again -- this is acceptable behavior for Phase 1. Phase 2 will add compaction to break the cycle.

**Warning signs:** Agent consistently aborts on the first turn after a long previous run. Expected behavior in Phase 1.

### Pitfall 4: `reapOrphanedRuns` skip condition still applies at startup

**What goes wrong:** At line 1839 of heartbeat.ts: `if (runningProcesses.has(run.id) || activeRunExecutions.has(run.id)) continue;`. On a fresh server start, both maps are empty, so all running rows will be processed. However, the `isProcessAlive(run.processPid)` check at line 1848 may skip a run whose PID happens to still be alive (stale PID reuse by OS).

**Why it happens:** PID reuse is uncommon but possible.

**How to avoid:** The existing logic already handles this correctly -- if a PID is alive, the run gets `errorCode: DETACHED_PROCESS_ERROR_CODE` instead of being reaped. This is correct behavior. For the "server_restart" error code requirement, tag runs that were reaped without a live PID as "server_restart".

**Warning signs:** A run marked as `process_detached` when the server just restarted. This is benign.

### Pitfall 5: `checkoutRunId` clearing needs a DB import in `server/src/index.ts`

**What goes wrong:** `index.ts` currently imports `createDb` and schema tables from `@paperclipai/db` but does not import `issues` or `inArray`. Adding the `checkoutRunId` clear requires importing these.

**Why it happens:** The startup file is a thin orchestrator, not a data service layer.

**How to avoid:** Either (a) add the DB operation directly in `index.ts` after the reap returns, importing `issues` and `inArray` from `@paperclipai/db` -- or (b) add a new exported function `clearCheckoutRunIds(runIds: string[])` to the heartbeat service and call it from `index.ts`. Option (b) keeps DB access within the service layer.

---

## Code Examples

Verified patterns from existing codebase:

### Return shape for early exits from `execute()`
```typescript
// From execute.ts lines 602-622 (crash handler pattern)
return {
  exitCode: 1,
  signal: null,
  timedOut: false,
  errorMessage: "Agent stuck in loop",
  errorCode: "stuck_loop",           // machine-parseable, Phase 2 reads this
  usage: {
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    cachedInputTokens: 0,
  },
  sessionId,
  sessionParams: { sessionId, cwd },
  sessionDisplayId: sessionId,
  provider: "lmstudio",
  model: resolvedModel,
  billingType: "unknown",
  costUsd: 0,
  resultJson: { result: "Loop detected", model: resolvedModel, session_id: sessionId, turns: turn },
  summary: "Loop detected: 3 consecutive identical tool calls",
};
```

### emitEvent pattern for structured events
```typescript
// From execute.ts lines 47-52
emitEvent(onLog, {
  type: "system",
  subtype: "context_budget_abort",
  estimated_tokens: budget.estimatedTokens,
  turns_completed: turn,
  tool_calls_made: totalToolCalls,
  session_id: sessionId,
});
```

### Drizzle query for assigned issues (idle pre-check)
```typescript
// Pattern from heartbeat.ts line 2086 (issue query by id); adapted for count by agent
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { issues } from "@paperclipai/db";

const count = await db
  .select({ count: sql<number>`count(*)::int` })
  .from(issues)
  .where(
    and(
      eq(issues.assigneeAgentId, agent.id),
      eq(issues.companyId, agent.companyId),
      inArray(issues.status, ["backlog", "todo", "in_progress", "in_review", "blocked"]),
      isNull(issues.hiddenAt),
    ),
  )
  .then((rows) => rows[0]?.count ?? 0);
```

### checkoutRunId clearing after reap
```typescript
// Uses inArray from drizzle-orm; issues and heartbeatRuns from @paperclipai/db
import { inArray, isNotNull } from "drizzle-orm";

if (result.runIds.length > 0) {
  await db
    .update(issues)
    .set({ checkoutRunId: null, updatedAt: new Date() })
    .where(inArray(issues.checkoutRunId, result.runIds));
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `void` startup reap (fire and forget) | `await` startup reap (blocks before interval) | This phase | Eliminates first-tick race condition |
| No context budget check | Pre-call budget estimation | This phase | Agents abort gracefully instead of crashing |
| No loop detection | Fingerprint + progress counters | This phase | Stuck agents killed after 3 identical calls or 5 idle turns |
| Idle agents wake, consume LM Studio slot, return empty | Pre-check skips adapter entirely | This phase | Zero slot waste for idle agents |

---

## Open Questions

1. **Should `no_work` early exits show in the run log as "failed" or be hidden?**
   - What we know: `setRunStatus(runId, "failed", { errorCode: "no_work" })` works mechanically. But the UI shows these as failures.
   - What's unclear: Whether this creates noisy run history for users who have many idle agents.
   - Recommendation: Implement as "failed" with "no_work" code in Phase 1 (zero schema change). Phase 3 morning digest work can filter `errorCode = 'no_work'` from the failure list.

2. **CEO/CoS exemption: name heuristic vs. role field?**
   - What we know: `agents` table has `name` and `adapterType` fields. There is no formal `role` enum.
   - What's unclear: Whether agent names are standardized enough for a name heuristic to be reliable.
   - Recommendation: Start with `agent.name` case-insensitive check for "ceo", "cos", "chief of staff". This is a Phase 1 best-effort; Phase 3 gets proper role-based routing.

3. **Should the startup reap use `staleThresholdMs: 0` or remove the parameter entirely?**
   - What we know: `reapOrphanedRuns` defaults `staleThresholdMs` to `0` if not provided (line 1814: `opts?.staleThresholdMs ?? 0`). Passing `0` means every running row is processed.
   - What's unclear: The upstream intent of the 5-minute threshold (possibly to avoid a rolling-restart false-positive).
   - Recommendation: On startup, omit `staleThresholdMs` (default 0) so all orphans are cleared. The periodic reaper (every `heartbeatSchedulerIntervalMs`) keeps the 5-minute threshold since it's not a restart scenario.

---

## Sources

### Primary (HIGH confidence)
- Direct codebase inspection - `packages/adapters/lmstudio-direct/src/server/execute.ts` (full file)
- Direct codebase inspection - `server/src/services/heartbeat.ts` (functions: `reapOrphanedRuns`, `executeRun`, `enqueueWakeup`, `tickTimers`, `startNextQueuedRunForAgent`)
- Direct codebase inspection - `server/src/index.ts` (startup sequence lines 529-593)
- Direct codebase inspection - `packages/db/src/schema/issues.ts` (column: `checkoutRunId`, `executionRunId`, indexes)
- Direct codebase inspection - `packages/adapters/lmstudio-direct/src/server/session.ts` (`saveMessages`, `loadMessages`, `ChatMessage`)
- Direct codebase inspection - `packages/adapters/lmstudio-direct/src/server/tools.ts` (tool name constants)
- `.planning/phases/01-adapter-guards-and-startup-cleanup/1-CONTEXT.md` (decisions, canonical refs)
- `.planning/REQUIREMENTS.md` (requirement text)

### Secondary (MEDIUM confidence)
- Node.js `crypto` module documentation - `createHash('sha256')` API is stable and available in Node >= 20

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - no new dependencies; all patterns are from existing codebase
- Architecture: HIGH - all integration points confirmed by direct file reading
- Pitfalls: HIGH - critical findings drawn from reading actual line numbers, not inference
- Open questions: LOW - recommendations made but require implementation-time validation

**Research date:** 2026-03-22
**Valid until:** 2026-06-22 (stable codebase; valid until next merge from upstream paperclipai/paperclip)
