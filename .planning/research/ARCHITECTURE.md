# Architecture Research

**Domain:** AI Agent Orchestration -- Reliability Layer
**Researched:** 2026-03-21
**Confidence:** HIGH (based on direct codebase analysis)

---

## Current Architecture (What Exists Today)

Understanding what is already in place is more valuable than generic patterns for this milestone.

```
┌─────────────────────────────────────────────────────────────────┐
│  Express API Layer                                               │
│  routes/ → heartbeatService() → adapters/                       │
├─────────────────────────────────────────────────────────────────┤
│  heartbeat.ts (~4000 lines) -- single service factory           │
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│  │ Scheduling   │  │ Run Lifecycle│  │  Execution Core      │  │
│  │ tickTimers() │  │ enqueueWakeup│  │  executeRun()        │  │
│  │ cron parser  │  │ claimRun     │  │  workspace resolve   │  │
│  │ workingHours │  │ setRunStatus │  │  adapter dispatch    │  │
│  └──────────────┘  └──────────────┘  └──────────────────────┘  │
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│  │ Recovery     │  │ Concurrency  │  │  Session Mgmt        │  │
│  │ reapOrphaned │  │ startLocks   │  │  agentTaskSessions   │  │
│  │ processRetry │  │ activeRunExec│  │  sessionCodec        │  │
│  │ pid-tracker  │  │ globalConcurr│  │  compactionPolicy    │  │
│  └──────────────┘  └──────────────┘  └──────────────────────┘  │
├─────────────────────────────────────────────────────────────────┤
│  Adapter Layer                                                   │
│  ┌────────────────────────────────────┐                         │
│  │ lmstudio_direct -- agentic loop    │                         │
│  │ fetchWithRetry (3x, exponential)   │                         │
│  │ consecutiveMalformed counter       │                         │
│  │ maxTurns, timeoutSec guards        │                         │
│  │ crash capture (try/catch)          │                         │
│  └────────────────────────────────────┘                         │
├─────────────────────────────────────────────────────────────────┤
│  Persistence Layer (Postgres via Drizzle)                        │
│  heartbeat_runs -- run state, PID, retry count, log ref         │
│  agent_runtime_state -- session, last run, token totals         │
│  agent_task_sessions -- per-task session continuity             │
│  agent_wakeup_requests -- trigger queue                         │
│  running-pids.json (file) -- orphan reap across restarts        │
└─────────────────────────────────────────────────────────────────┘
```

### What Already Works

| Mechanism | Where | Reliability Guarantee |
|-----------|-------|----------------------|
| Orphan process reap | `pid-tracker.ts` + `reapOrphanedProcesses()` | Survives server restart -- PIDs persisted to disk |
| Process loss retry | `reapOrphanedRuns()`, `processLossRetryCount` | One auto-retry when PID disappears |
| Startup grace window | `shouldReapHeartbeatRunAsOrphan()` | 30s grace after claim before marking orphan |
| In-flight concurrency gate | `activeRunExecutions` Set + DB count | Prevents double-execution per agent |
| Global concurrency cap | `globalMaxConcurrentRuns` in platform settings | Caps at 5 (matching LM Studio slots) |
| Per-agent start lock | `startLocksByAgent` Map (promise chain) | Serializes concurrent start attempts |
| Agentic loop crash capture | `try/catch` in `execute()`, `lmstudio-direct` | Returns structured error, does not throw |
| HTTP retry on API failure | `fetchWithRetry` (3x, 2/4/8s backoff) | Handles LM Studio 500/502/503 and ECONNREFUSED |
| Context window token tracking | `usageJson` on heartbeat_run, per-turn accumulation | Visible in DB but no pre-run enforcement |
| Session compaction policy | `resolveSessionCompactionPolicy()` | Configured per adapter type |
| Malformed tool arg recovery | `consecutiveMalformed` counter in execute loop | System nudge after 3 consecutive malformed calls |

### What Is Missing (The Gaps This Milestone Addresses)

| Gap | Consequence | Current Workaround |
|-----|------------|-------------------|
| No context token budget pre-check | Agent starts run on a 28K+ session and hits OOM or truncation silently | None |
| `startLocksByAgent` is in-memory only | After server restart, locks are gone, agents can double-start | Relies on DB status check (partial) |
| No per-agent error backoff | An error-looping agent retries at full rate until manually paused | Manual intervention required |
| No loop/oscillation detection | Same-tool repeated calls consume turns and tokens with no progress | `maxTurns` cap is the only stop |
| No structured morning summary | Run transcripts exist in `logRef` files but no aggregated view | Manual log inspection |
| Concurrent multi-agent health is invisible | 5 parallel runs interact through DB but no health dashboard | UI shows individual run status only |

---

## Component Boundaries: Change vs. Add

This is the key architectural question. The answer is: **add alongside, do not change the internals of heartbeat.ts.**

### Rule: heartbeat.ts Is the Integration Point, Not the Change Target

heartbeat.ts is ~4000 lines with 138+ type escapes. Touching its internals risks breaking upstream merge compatibility and introduces regression risk in working code. Instead, treat it as a black box and add reliability components that plug in at defined integration points.

### Integration Points (where new code hooks in)

```
1. Pre-run gate (before executeRun() fires)
   -- context token budget check
   -- error backoff gate (agent error rate too high?)

2. Run event stream (existing heartbeatRunEvents + appendRunEvent)
   -- structured event tagging (turn count, token estimate, tool name)
   -- loop fingerprint tracking

3. Run completion hook (after setRunStatus to failed/completed)
   -- per-agent error rate update
   -- backoff scheduler update

4. Startup sweep (called on server start)
   -- existing reapOrphanedRuns already here
   -- add: stale lock reconciliation
```

### What Changes vs. What Stays

| Component | Change or Add? | Rationale |
|-----------|---------------|-----------|
| `heartbeat.ts` scheduling logic | STAY -- no changes | Working, complex, risk not worth it |
| `heartbeat.ts` run lifecycle | STAY -- no changes | Orphan recovery and concurrency already here |
| `lmstudio-direct/execute.ts` | ADD -- inject context guard | Single place to count session tokens before run starts |
| `pid-tracker.ts` | STAY | Already solves cross-restart PID persistence |
| New: `agent-health-state.ts` | ADD | Per-agent error rate, backoff window, consecutive fail count |
| New: `context-budget.ts` | ADD | Session token estimation and pre-run gate |
| New: `loop-detector.ts` | ADD (inside execute loop) | Hash-based repetition detection in lmstudio-direct |
| New: `run-digest.ts` | ADD | End-of-run summary written to DB for morning review |
| DB: `agent_health_state` table | ADD -- new migration | Stores consecutive failures, backoff until, error rate window |

---

## Recommended Project Structure (New Files Only)

```
server/src/services/
├── agent-health-state.ts       # error rate tracker, backoff gate (NEW)
├── run-digest.ts               # post-run summary aggregator (NEW)
├── [existing files unchanged]

packages/adapters/lmstudio-direct/src/server/
├── context-budget.ts           # session token estimator (NEW)
├── loop-detector.ts            # repetition fingerprint detector (NEW)
├── execute.ts                  # add pre-run budget check, loop detector hook

packages/db/src/schema/
├── agent_health_state.ts       # new table (NEW)

packages/db/src/migrations/
├── [timestamp]_agent_health_state.sql   # migration (NEW)
```

Total new files: ~5. No existing files deleted.

---

## Architectural Patterns

### Pattern 1: Pre-Run Gate (Context Budget)

**What:** Before `executeRun()` calls the adapter, estimate the token count of the current session. If it exceeds a threshold (e.g., 24K of 32K), force a session reset and log the reason.

**When to use:** Every run that has a prior session (non-null `sessionIdAfter` from previous run).

**Why this approach over in-loop truncation:** Truncating mid-session corrupts tool call history and causes the model to lose context on what tools returned. Starting fresh is cleaner for 32K models.

**Trade-offs:** False positives (estimating tokens is approximate -- cl100k is roughly 4 chars per token). A 10% safety margin is sufficient.

**Integration point:** `context-budget.ts` is called from `executeRun()` in heartbeat.ts just before adapter dispatch, after `previousSessionParams` is resolved. Returns `{ shouldReset: boolean, estimatedTokens: number, reason: string }`. heartbeat.ts already has the session reset path -- the gate just needs to trigger `resetTaskSession` early.

```typescript
// context-budget.ts
export async function checkContextBudget(input: {
  sessionId: string | null;
  messagesPath: string;  // path where session messages are stored
  maxTokens: number;     // 32_000 for Qwen3 30B
  safetyFraction: number;  // 0.75 -- reset at 75% = 24K tokens
}): Promise<{ shouldReset: boolean; estimatedTokens: number; reason: string }>;
```

### Pattern 2: Per-Agent Error Backoff (Health State)

**What:** After a run finishes with `failed` status, increment a consecutive-failure counter for that agent. When the counter exceeds a threshold (e.g., 3), write a `backoffUntil` timestamp and reject new wakeups for that agent until the time passes.

**When to use:** Autonomous agents (RenAI) that should not thrash on repeated errors without human intervention.

**Why this over external circuit breakers (opossum):** opossum is designed for HTTP calls to external services. Agent backoff is about agent-specific state, not a shared resource. A simple DB-backed counter is more debuggable, survives restarts, and is directly visible in the UI.

**Trade-offs:** Adds a DB read to every wakeup enqueue path. This is a single indexed lookup and is not a performance concern at 7-25 agents.

**Integration point:** `agent-health-state.ts` is called from two places:
1. After `setRunStatus(runId, 'failed', ...)` -- increment failure counter
2. Inside `enqueueWakeup()` -- check backoff before creating a run

```typescript
// agent-health-state.ts
export interface AgentHealthState {
  agentId: string;
  consecutiveFailures: number;
  backoffUntil: Date | null;
  lastErrorCode: string | null;
  updatedAt: Date;
}

export async function recordRunOutcome(db: Db, agentId: string, status: 'success' | 'failed', errorCode?: string): Promise<void>;
export async function isAgentInBackoff(db: Db, agentId: string): Promise<{ inBackoff: boolean; backoffUntil: Date | null }>;
export async function clearAgentBackoff(db: Db, agentId: string): Promise<void>;
```

**Backoff schedule:** 3 failures = 5 min, 5 failures = 30 min, 8+ failures = 2 hours. Reset on any success.

### Pattern 3: Loop Detection (Repetition Fingerprint)

**What:** Inside the agentic loop in `execute.ts`, track a rolling fingerprint of the last N tool calls (tool name + first 100 chars of args). If the same fingerprint appears 3 times consecutively, inject a system-level stop signal and break the loop.

**When to use:** lmstudio_direct adapter only (this is where the agentic loop lives for Qwen3).

**Why fingerprinting over semantic similarity:** Semantic comparison requires another LLM call. Fingerprinting is deterministic, zero-cost, and catches the most common loop patterns (same tool, same args, same result).

**Trade-offs:** Does not catch oscillation loops (A->B->A->B pattern). Catching that requires a 2-step window. Start with single-step repetition -- covers 80% of real cases.

```typescript
// loop-detector.ts
export function createLoopDetector(options: {
  windowSize: number;  // 3 -- check last 3 calls
  argsFingerprintLength: number;  // 100 chars
}): {
  record(toolName: string, args: string): void;
  isLooping(): boolean;
  reset(): void;
};
```

### Pattern 4: Run Digest (Structured Morning Review)

**What:** After a run completes (any terminal status), write a structured digest record containing: run duration, turn count, token count, tool call summary (tool names used, counts), first error if any, and a 1-2 sentence AI summary if the run produced one.

**When to use:** Every run. This replaces manual log inspection.

**Why a separate table over log parsing:** Logs are stored as compressed files (`logRef` points to local file). Parsing them at review time is slow and fragile. Writing a digest at run completion is fast and queryable.

**Integration point:** Called from the run finalization path in heartbeat.ts, after `setRunStatus` and before `finalizeAgentStatus`. Takes the run record and writes to a `run_digests` table with indexed `finishedAt`.

```typescript
// run-digest.ts
export async function writeRunDigest(db: Db, run: HeartbeatRun, opts: {
  turnCount: number;
  toolCallSummary: Record<string, number>;  // { "read_file": 3, "write_file": 1 }
  estimatedTokens: number;
  outcome: 'completed' | 'failed' | 'cancelled' | 'timed_out';
}): Promise<void>;
```

---

## Data Flow

### Normal Run (Happy Path)

```
Timer tick or wakeup request
    ↓
enqueueWakeup() -- creates heartbeat_run (status: queued)
    ↓
startNextQueuedRunForAgent()
    ↓
[NEW] isAgentInBackoff() -- gate check
    ↓ (passes)
executeRun() -- claims run, resolves workspace
    ↓
[NEW] checkContextBudget() -- estimate session tokens
    ↓ (under budget, or reset triggered)
adapter.execute() -- lmstudio_direct agentic loop
    |
    ├── [NEW] loopDetector.record() on each tool call
    ├── consecutiveMalformed counter (existing)
    ├── maxTurns cap (existing)
    └── timeoutSec cap (existing)
    ↓
run finishes (exitCode 0)
    ↓
setRunStatus('completed')
[NEW] recordRunOutcome(agentId, 'success')
[NEW] writeRunDigest(run, ...)
    ↓
finalizeAgentStatus()
startNextQueuedRunForAgent()
```

### Crash / Error Path

```
adapter.execute() throws or returns exitCode != 0
    ↓
setRunStatus('failed', errorCode)
[NEW] recordRunOutcome(agentId, 'failed', errorCode)
    ↓
consecutiveFailures >= threshold?
    YES: write backoffUntil to agent_health_state
    NO:  normal retry eligibility
    ↓
releaseIssueExecutionAndPromote()
[NEW] writeRunDigest(run, ...)
    ↓
finalizeAgentStatus()
```

### Orphan Reap Path (Restart Recovery -- Already Exists)

```
Server starts
    ↓
reapOrphanedProcesses() -- reads running-pids.json, kills live orphans
    ↓
reapOrphanedRuns() -- finds DB rows in 'running' status with no live process
    ↓
processLossRetryCount < 1?
    YES: enqueueProcessLossRetry() -- requeues the run once
    NO:  mark failed, release issue
    ↓
startNextQueuedRunForAgent() for affected agents
```

### Error Backoff Gate

```
enqueueWakeup(agentId, ...)
    ↓
[NEW] isAgentInBackoff(agentId)
    ├── backoffUntil IS NULL: proceed
    ├── backoffUntil < now: clear backoff, proceed
    └── backoffUntil > now: return null (wakeup not created, logged as 'backoff_skip')
```

---

## Build Order (Dependencies Between Reliability Features)

The features have clear dependencies. Build in this order:

**Phase A -- Foundation (no UI, no schema changes required)**
1. `loop-detector.ts` -- pure logic, no DB dependency, injectable into execute.ts. Testable in isolation.
2. `context-budget.ts` -- reads session files (already stored by session.ts). No DB changes.
3. Wire both into `lmstudio-direct/execute.ts` -- low risk, confined to one adapter.

**Phase B -- Health State (requires new DB migration)**
4. `agent_health_state` schema + migration
5. `agent-health-state.ts` service
6. Wire `recordRunOutcome()` into heartbeat.ts finalization path
7. Wire `isAgentInBackoff()` into `enqueueWakeup()` path

**Phase C -- Observability (builds on Phase B)**
8. `run_digests` schema + migration (can reuse `agent_health_state` migration)
9. `run-digest.ts` service
10. Wire `writeRunDigest()` into heartbeat.ts finalization path
11. UI: add morning review page (queries `run_digests` by `finishedAt` range)

**Rationale for this order:**
- Phase A has zero DB migration risk and can be rolled back by reverting execute.ts
- Phase B's backoff gate must exist before Phase C to avoid writing digests for agents that should never have run
- The UI in Phase C depends on Phase B's health state data for useful context

---

## Anti-Patterns

### Anti-Pattern 1: Modifying heartbeat.ts Internals

**What people do:** Add context budget checks, loop detection, backoff logic directly inside the 4000-line service.
**Why it's wrong:** The function is a dense closure with 70+ nested async functions sharing closure state. Adding new concerns increases merge conflict surface with upstream and makes the file harder to navigate. The existing entry points (`executeRun`, `enqueueWakeup`, run finalization) provide clean hooks.
**Do this instead:** Pass through dedicated service modules at the hook points. Keep heartbeat.ts as the orchestrator, not the implementer of reliability logic.

### Anti-Pattern 2: Token Truncation Inside the Agentic Loop

**What people do:** When the context grows large, truncate old messages mid-session to keep the model under limit.
**Why it's wrong:** Truncating tool call messages (role: "tool") while their corresponding assistant tool_call messages remain creates an invalid message format. The lmstudio_direct adapter already has session continuity -- the right fix is to detect at session start and reset cleanly.
**Do this instead:** `checkContextBudget()` pre-run. Force a session reset before the loop starts, not during it.

### Anti-Pattern 3: In-Memory-Only Backoff

**What people do:** Track agent error counts in a Map in server memory.
**Why it's wrong:** `startLocksByAgent` already shows the problem -- in-memory state is lost on restart. An agent in backoff at server crash would immediately retry on restart, defeating the purpose.
**Do this instead:** Write backoff state to `agent_health_state` table. It's a fast single-row lookup per agent and survives restarts.

### Anti-Pattern 4: Re-implementing Orphan Reaping

**What people do:** Add a new cron job or health check that looks for stale runs and marks them failed.
**Why it's wrong:** `reapOrphanedRuns()` already does this with the correct logic (grace window, process alive check, single retry). Running a second reaper would race against it.
**Do this instead:** Call `reapOrphanedRuns()` with appropriate options at startup and in the existing tick loop. It is already wired; verify the call site rather than adding a new one.

---

## Integration Points Summary

| Boundary | Communication | Change Required |
|----------|---------------|----------------|
| `heartbeat.ts` executeRun -> context-budget | Direct function call | Add import + call in executeRun |
| `heartbeat.ts` setRunStatus('failed') -> health state | Direct function call | Add call after status write |
| `heartbeat.ts` enqueueWakeup -> backoff gate | Direct function call | Add gate at top of enqueueWakeup |
| `heartbeat.ts` run finalization -> run-digest | Direct function call | Add call before finalizeAgentStatus |
| `lmstudio-direct` execute loop -> loop-detector | Direct module import | Add import + record() call per turn |
| `lmstudio-direct` execute start -> context-budget | Direct function call | Add call before session load |
| DB: agent_health_state | Drizzle ORM | New schema + migration |
| DB: run_digests | Drizzle ORM | New schema + migration |
| UI: morning review page | TanStack Query -> REST API | New route + React page |

---

## Scaling Considerations

This is a single-machine localhost deployment. Scaling concerns are about resource contention, not distributed systems.

| Concern | At 7 agents (RenAI now) | At 25 agents (all three companies) |
|---------|------------------------|-------------------------------------|
| Concurrent LM Studio slots | 3 slots for Paperclip -- already capped in globalMaxConcurrentRuns | Same cap, but more agents queued waiting |
| DB connection contention | Not a concern -- single Postgres, lightweight queries | Not a concern at this scale |
| Log file growth | ~1 MB per run at 25 turns -- manageable | Add log rotation if reaching 1GB |
| Context budget pre-checks | O(1) file stat + char count -- negligible | Same |
| Morning review query | Simple indexed range scan -- <100ms | Same |

**First bottleneck at 25 agents:** Queuing latency. With 25 agents all trying to heartbeat and only 3 LM Studio slots, agents will queue 3-8 heartbeats deep. The backoff gate actually helps here -- erroring agents stop competing for slots.

---

## Sources

- Direct codebase analysis: `server/src/services/heartbeat.ts` (3964 lines, 2026-03-21)
- Direct codebase analysis: `packages/adapters/lmstudio-direct/src/server/execute.ts`
- Direct codebase analysis: `server/src/services/pid-tracker.ts`
- Direct codebase analysis: `packages/db/src/schema/heartbeat_runs.ts`, `agent_runtime_state.ts`, `agent_task_sessions.ts`
- [AI Agent Orchestration Patterns -- Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/ai-agent-design-patterns)
- [Error Recovery and Fallback Strategies in AI Agent Development](https://www.gocodeo.com/post/error-recovery-and-fallback-strategies-in-ai-agent-development)
- [Circuit Breaker Pattern in Node.js and TypeScript](https://dev.to/wallacefreitas/circuit-breaker-pattern-in-nodejs-and-typescript-enhancing-resilience-and-stability-bfi)
- [The Context Window Problem -- Scaling Agents Beyond Token Limits](https://factory.ai/news/context-window-problem)
- [LLM Tool-Calling in Production -- Infinite Loop Failure Mode](https://medium.com/@komalbaparmar007/llm-tool-calling-in-production-rate-limits-retries-and-the-infinite-loop-failure-mode-you-must-2a1e2a1e84c8)
- [Strangler Fig Pattern -- Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)
- [Agent keeps calling same tool -- MatrixTrak](https://matrixtrak.com/blog/agents-loop-forever-how-to-stop)

---
*Architecture research for: Paperclip reliability layer -- crash recovery, error isolation, concurrent execution, context management*
*Researched: 2026-03-21*
