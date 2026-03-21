# Phase 1: Adapter Guards and Startup Cleanup - Context

**Gathered:** 2026-03-21
**Status:** Ready for planning

<domain>
## Phase Boundary

Add context budget enforcement, loop detection circuit breaker, startup orphan cleanup, and idle agent pre-check to the lmstudio_direct adapter and heartbeat scheduler. Zero DB migrations -- all changes are in-process guards and startup logic. Agents stop crashing from context overflow and infinite loops; server restarts no longer permanently orphan running agents; idle agents don't waste LM Studio slots.

</domain>

<decisions>
## Implementation Decisions

### Context budget guard
- **D-01:** Estimate token count before each LM Studio API call using 4 chars/token heuristic on the full message array (system prompt + conversation history)
- **D-02:** Log a warning event at 28K tokens consumed
- **D-03:** Abort the run gracefully at 31K tokens -- before sending the API call, not mid-response
- **D-04:** On abort, emit a structured summary of work completed (issues touched, tool calls made, turns completed)
- **D-05:** Save session state on abort so the next heartbeat can continue from context
- **D-06:** New module: `context-budget.ts` in `packages/adapters/lmstudio-direct/src/server/` -- imported and called in `execute.ts` before each API call in the agentic loop (line ~390)

### Loop detection circuit breaker
- **D-07:** Detect loops via tool call fingerprinting -- hash of (tool name + JSON-serialized args). 3 consecutive identical fingerprints = kill with "stuck_loop" error code
- **D-08:** Also detect no-progress loops: 5 consecutive turns where no Paperclip API tool was called (no issue updates, no comments, no status changes) = kill with "no_progress" error code
- **D-09:** Loop-killed runs are eligible for auto-retry in Phase 2 (RERR-01). For now, they transition to error state.
- **D-10:** New module: `loop-detector.ts` in `packages/adapters/lmstudio-direct/src/server/` -- tracks per-turn fingerprints and progress signals, exposes `checkLoop(turn, toolName, toolArgs)` and `checkProgress(turn, apiCallsMade)`

### Startup orphan cleanup
- **D-11:** Run cleanup immediately at server boot, before the first `tickTimers` call
- **D-12:** Call existing `reapOrphanedRuns()` (heartbeat.ts line 1813) with `{ includeRunning: true }` to mark all stale "running" runs as failed with reason "server_restart"
- **D-13:** Release all `checkoutRunId` references on issues pointing to reaped runs (set to null)
- **D-14:** Emit a log event per cleaned-up run (visible in server logs for debugging)
- **D-15:** Do NOT auto-retry cleaned runs -- Phase 2 handles retry with backoff. This phase only cleans up.
- **D-16:** Wire into server startup sequence (likely `server/src/index.ts` or wherever heartbeat engine initializes)

### Idle agent pre-check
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

</decisions>

<specifics>
## Specific Ideas

- User wants agents to run overnight (8+ hours) unattended on local Qwen3 30B A3B with 32K context
- LM Studio contextOverflowPolicy API is broken (GitHub issue #532) -- Paperclip must enforce context limits itself
- LM Studio has a 300s hard timeout per request -- timeout handling is separate from context budget
- The existing `consecutiveMalformed` counter (3-strike pattern at execute.ts line 549) is a good model for loop detection's integration style
- Token tracking already exists per-turn (`totalInputTokens`, `totalOutputTokens` at execute.ts lines 465-466) -- context budget can read these
- Research recommends single-layer compaction (never compress a summary of a summary) but context compaction itself is Phase 2+

</specifics>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Adapter integration point
- `packages/adapters/lmstudio-direct/src/server/execute.ts` -- Main agentic loop (line 390), token tracking (lines 465-466), malformed counter pattern (line 549)
- `packages/adapters/lmstudio-direct/src/server/session.ts` -- Session save/load for context continuation
- `packages/adapters/lmstudio-direct/src/server/tools.ts` -- Tool definitions and execution

### Heartbeat integration point
- `server/src/services/heartbeat.ts` -- `reapOrphanedRuns()` at line 1813, `enqueueWakeup()` at line 3077, `startLocksByAgent` Map at line 68, `tickTimers` at line 3893
- `server/src/index.ts` -- Server startup sequence where orphan cleanup should wire in

### Research findings
- `.planning/research/STACK.md` -- LM Studio timeout constraints, token estimation heuristic, session handoff patterns
- `.planning/research/FEATURES.md` -- P1 gap analysis, dependency graph, MVP definition
- `.planning/research/ARCHITECTURE.md` -- Strangler fig pattern, integration point analysis
- `.planning/research/PITFALLS.md` -- In-memory lock risk, CEO loop risk, Qwen3 tool-call format bug, context budget enforcement gap

### Project context
- `.planning/PROJECT.md` -- Fork constraints, local LLM setup, three-company gradient
- `.planning/REQUIREMENTS.md` -- CTXM-01..04, LOOP-01..04, RECV-01..03, IDLE-01..03

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `fetchWithRetry()` in execute.ts (line ~62) -- retry pattern with exponential backoff, can be referenced for consistency
- `consecutiveMalformed` counter (execute.ts line 387) -- pattern for loop detection to follow
- `emitEvent()` helper (execute.ts line ~49) -- JSON event emitter for structured logging
- `reapOrphanedRuns()` (heartbeat.ts line 1813) -- existing orphan cleanup that needs to be called at startup
- `totalInputTokens` / `totalOutputTokens` tracking (execute.ts lines 465-466) -- existing token counters

### Established Patterns
- Adapter modules are standalone files in `packages/adapters/lmstudio-direct/src/server/` -- new modules (context-budget.ts, loop-detector.ts) follow this pattern
- Events are emitted as JSON via `emitEvent()` for UI/CLI transcript parsing
- Config values read via `asNumber()`, `asString()`, `asBoolean()` from adapter-utils
- Session state managed via `saveMessages()` / `loadMessages()` in session.ts

### Integration Points
- **Agentic loop** (execute.ts line 390): `for (let turn = 0; turn < maxTurns; turn++)` -- context budget check goes at the top of each iteration, loop detection at the bottom after tool execution
- **Server startup** (index.ts): Orphan reap needs to run after DB connection but before heartbeat scheduler starts
- **Heartbeat dispatch** (heartbeat.ts ~enqueueWakeup): Idle pre-check goes before adapter invocation

</code_context>

<deferred>
## Deferred Ideas

- Context compaction (summarize and continue when approaching limit) -- Phase 2+, too complex for this phase
- Auto-retry on crash with backoff -- Phase 2 (RERR-01..04)
- CEO/CoS role-aware idle behavior (they generate their own work, shouldn't be skipped) -- note for Phase 3

</deferred>

---

*Phase: 01-adapter-guards-and-startup-cleanup*
*Context gathered: 2026-03-21*
