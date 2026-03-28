# Phase 14: Agent Reliability II -- Research

**Researched:** 2026-03-27
**Domain:** TypeScript -- LM Studio adapter, heartbeat engine, agent health state
**Confidence:** HIGH (all findings sourced from live production code and confirmed debug investigations)

## Summary

Five parallel debug investigations confirmed six root causes for the 37% overnight failure rate. Two are already fixed operationally (concurrency reverted to 1, tsx watch mode stopped overnight). The remaining four require code changes: the CoS pipeline is blocked by permanent backoff triggered by server_restart events (which are infrastructure events, not agent bugs), loop detection terminates runs after 5 endpoint-repetition calls that should have been blocked at 3, CoS burns LM Studio memory because thinking mode is active and the messages payload is too large, and the global LM Studio backoff fires for 5 minutes after every model crash even when the crash was caused by the now-removed concurrency issue.

All six work areas map to specific lines in three files: `server/src/services/agent-health-state.ts`, `packages/adapters/lmstudio-direct/src/server/execute.ts`, and `server/src/routes/agents.ts`. No schema migrations, no new packages, no new tables. The changes are targeted and low-risk.

**Primary recommendation:** Fix all six work areas in a single phase. The four code fixes are small and independent. Work Area 4 (suppressThinking=true, maxContextTokens=96K) is a database config update on the CoS agent, not a code change.

## Project Constraints (from CLAUDE.md)

- TypeScript 5.7.3 strict mode throughout
- No new packages without strong justification
- Service factory pattern: `export function fooService(db: Db) { return { ... } }`
- Named exports preferred; packages/shared requires explicit re-exports in index.ts
- Workspace packages reference with `@paperclipai/` prefix
- PATCH on adapterConfig replaces entire object -- always fetch, merge, then PATCH
- `pnpm typecheck` and `pnpm test:run` must pass before commit
- vitest.config.ts lists test projects explicitly; new packages do not need to be added here (no new packages in this phase)
- Do not commit pnpm-lock.yaml in PRs

## Standard Stack

No new dependencies required. All work uses existing internal modules.

| Module | Path | Purpose in This Phase |
|--------|------|----------------------|
| agent-health-state.ts | `server/src/services/agent-health-state.ts` | Backoff policy: MAX_RETRIES, CLEAN_EXIT_CODES |
| execute.ts | `packages/adapters/lmstudio-direct/src/server/execute.ts` | Loop detection order, crash cooldown, truncation |
| loop-detector.ts | `packages/adapters/lmstudio-direct/src/server/loop-detector.ts` | checkEndpointRepetition() logic |
| agents.ts (routes) | `server/src/routes/agents.ts` | Summary view query endpoint |
| heartbeat.ts | `server/src/services/heartbeat.ts` | Crash cooldown integration point |

## Architecture Patterns

### Current Flow: Agent Health State

```
recordRunOutcome(agentId, "failed", errorCode)
  if errorCode in CLEAN_EXIT_CODES → no-op              ← "server_restart" NOT in this set (bug)
  newFailures = existing.consecutiveFailures + 1
  if newFailures > MAX_RETRIES (2) → maxRetriesExceeded=1 ← permanently gates agent
  else if newFailures > 1 → backoffUntil = now + 5min
```

`CLEAN_EXIT_CODES` currently contains only `["no_work", "context_budget_abort"]`. Adding `"server_restart"` here is the entire fix for Work Area 1 (permanent backoff prevention).

`MAX_RETRIES` is exported as a named constant at line 6. Changing it from 2 to 4 means the 5th consecutive failure (not 3rd) triggers permanent gate.

### Current Flow: Global LM Studio Sentinel

When `lmstudio_api_error` fires, `recordRunOutcome` writes a global sentinel row with `backoffUntil = now + 5min`. This correctly prevents cascade dispatch after a crash. However, with the proposed crash cooldown (Work Area 2), the global sentinel's 5-minute window is sufficient -- no change needed to this mechanism.

The crash cooldown (Work Area 2) is a separate concern: it adds a 30-second `await sleep(30_000)` inside the agentic loop's catch block in `execute.ts` when `lmstudio_api_error` is returned, before returning the error result. This gives LM Studio time to reload the model. Alternatively (and cleaner): implement it in `heartbeat.ts` at the dispatch level -- after `recordRunOutcome` records a `lmstudio_api_error`, add a 30s wait before the next dispatch attempt in the scheduler loop. The heartbeat approach is preferred because it is centralized and doesn't require touching execute.ts for this concern.

### Current Flow: Endpoint Repetition Detection (the gap)

```
execute.ts lines 803-837 (AFTER executeTool):

for (const toolCall of toolCalls) {
  // 1. checkFingerprint() -- BEFORE executeTool() (Phase 12 fix)
  //    At "warning": blocks execution, returns synthetic BLOCKED
  //    At "loop": terminates run
  //
  // 2. executeTool() -- RUNS HERE
  //
  // 3. checkEndpointRepetition() -- AFTER executeTool() (current position -- bug)
  //    At "warning" (3 hits): injects system message, execution already happened
  //    At "loop" (5 hits): terminates run, but 5 calls already executed
}
```

Fix: move `checkEndpointRepetition()` BEFORE `executeTool()`, matching the fingerprint check pattern. At "warning" (3 hits): return synthetic BLOCKED and `continue`. At "loop" (5 hits): terminate. This mirrors lines 702-756 exactly.

**Critical detail:** `checkEndpointRepetition()` currently tracks only *consecutive* hits to the same endpoint. The debug investigation found an A/B alternation pattern (calls 5/7 identical, calls 6/8 identical) that evades the consecutive counter. However, `checkEndpointRepetition` uses `lastEndpointKey` and increments only when `endpointKey === this.lastEndpointKey`. The alternating pattern (POST:url/checkout, POST:url/checkout, POST:url/checkout, POST:url/checkout, POST:url/checkout with varying bodies) actually DOES hit the same endpoint consecutively (same URL, only body differs), so the endpoint repetition check DOES catch it -- the body is not part of the endpoint key. The BLOCKING fix (moving check before execute) is the primary fix needed.

### Summary API: agents?view=summary

The CoS agent's first few turns query `GET /api/companies/:id/agents` which returns full agent objects including `adapterConfig` (which can contain large instruction paths, model configs etc), `runtimeConfig`, `permissions`, `metadata`, and `capabilities`. For CoS's planning purposes, it only needs: `id`, `name`, `role`, `status`, `title`, `reportsTo`.

The existing route at line 857 of `agents.ts`:

```typescript
router.get("/companies/:companyId/agents", async (req, res) => {
  const companyId = req.params.companyId as string;
  assertCompanyAccess(req, companyId);
  const result = await svc.list(companyId);
  const canReadConfigs = await actorCanReadConfigurationsForCompany(req, companyId);
  if (canReadConfigs || req.actor.type === "board") {
    res.json(result);
    return;
  }
  res.json(result.map((agent) => redactForRestrictedAgentView(agent)));
});
```

Plan: add `?view=summary` query param check. When `req.query.view === "summary"`, map the result to a slim projection regardless of auth level. This reduces the per-agent payload from ~2KB to ~200 bytes.

Summary projection fields: `id`, `name`, `role`, `title`, `status`, `reportsTo`, `urlKey`.

**Important nuance:** The CoS agent calls this endpoint via `http_request` tool as an lmstudio_direct agent. The auth token is a JWT agent API key. It has access (the agent can read agents in its own company). The `?view=summary` param just reduces payload -- no auth change needed.

### Structured Truncation: Summary Header Before Array

Current `truncateToolResult()` at line 74-100 of execute.ts: when it detects a JSON array, it prepends:

```
Showing first 8000 chars of response (N items total). Use the data below, do not re-fetch.
[truncated content]
```

This is already implemented. The "structured truncation" work area (Work Area 6) is about making list endpoints include a summary *header* before the array so that when truncation cuts the array, the model still has top-level context. This is a server-side change to specific GET list endpoints (e.g., `GET /api/companies/:id/agents`) to prepend metadata before the JSON array -- but this conflicts with standard JSON API design.

**Better interpretation:** Work Area 6 is about the `?view=summary` endpoint itself providing a compact enough response that truncation never fires. A full agents list for RenAI's 7 agents is about 8.6KB (confirmed from debug logs: "agents=8596B"). With summary view returning ~200 bytes per agent, the full list would be ~1.4KB -- well under the 8000-char truncation limit. So Work Area 6 is effectively solved by Work Area 5 (summary API) if CoS switches to it.

**Alternative interpretation from ROADMAP.md:** Work Area 6 may refer to adding a count/total header line to truncated list responses for all endpoints. This is a minor enhancement to the existing truncation logic. Low-impact standalone change.

### CoS Config Fix (Work Area 4)

This is a database update, not a code change:

```bash
# Fetch current CoS adapterConfig
curl http://localhost:3100/api/agents/{CoS_agent_id}

# PATCH with merged config (suppressThinking=true, maxContextTokens=98304)
# 96K = 98304 tokens -- forces context_budget_abort at 96.875% = 95K,
# well before LM Studio's memory limit
curl -X PATCH http://localhost:3100/api/agents/{CoS_agent_id} \
  -H "Content-Type: application/json" \
  -d '{"adapterConfig": {...existing..., "suppressThinking": true, "maxContextTokens": 98304}}'
```

**Why 96K:** The context budget abort threshold is 96.875% of maxContextTokens. At 96K, abort fires at ~93K tokens -- before LM Studio memory pressure builds. The default 131K only aborts at ~127K, which is too close to the physical limit.

**Why suppressThinking:** Debug evidence confirms "suppressing thinking=false means /think mode is active. Qwen3 generates internal thinking tokens that count toward LM Studio's memory usage but are NOT measured by Paperclip's checkContextBudget()". Setting true prepends `/no_think` to the user prompt (execute.ts lines 384-392), which eliminates the invisible token overhead.

The execute.ts default for `suppressThinking` is already `true` (line 264: `asBoolean(config.suppressThinking, true)`). The CoS agent has an explicit `suppressThinking: false` in its adapterConfig that overrides the default. The fix is clearing that override.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| LM Studio health check | Custom polling loop | Global sentinel backoff (already exists) | Already gates dispatch for 5 min after crash |
| Crash cooldown timer | External cron/scheduler | `await new Promise(r => setTimeout(r, 30_000))` in heartbeat dispatch | Simple in-process sleep; no external dependency needed |
| Summary projection | New DB table or view | Map in route handler | Agents table has all fields; just omit them in response |

## Common Pitfalls

### Pitfall 1: adapterConfig PATCH replaces entire object

**What goes wrong:** PATCH `/api/agents/:id` with `{"adapterConfig": {"suppressThinking": true}}` will ERASE all other adapterConfig fields (model, baseUrl, maxTurnsPerRun, etc.).
**Why it happens:** CLAUDE.md explicitly documents this: "adapterConfig PATCH replaces entire object".
**How to avoid:** Always GET current adapterConfig first, spread existing fields, override only the target keys, then PATCH the merged object.
**Warning signs:** Agent stops connecting to LM Studio (baseUrl got wiped).

### Pitfall 2: server_restart is not always safe to exclude from failure counter

**What goes wrong:** If a server repeatedly restarts due to a real bug (not dev commits), excluding server_restart from the failure counter would mask the problem and let agents loop forever.
**Why it happens:** server_restart is ambiguous -- it can mean "dev committed code" OR "server OOM crashed".
**How to avoid:** The fix in Work Area 1 is the right tradeoff for overnight unattended runs where tsx watch is stopped. The global LM Studio sentinel (5-min backoff) still protects against cascade crashes. The increased MAX_RETRIES (2->4) ensures legitimate multi-failure patterns still eventually gate.
**Warning signs:** Agent status never transitions to "backoff" even after 5+ consecutive failures of different types.

### Pitfall 3: checkEndpointRepetition state is per-run, resets on new run

**What goes wrong:** The `LoopDetector` is instantiated once per `execute()` call (line 439). Moving checkEndpointRepetition before executeTool is safe because the state is local to the run.
**Why it matters:** The fix must NOT add pre-run state persistence. The local instantiation is intentional.

### Pitfall 4: The 30s crash cooldown blocks the entire dispatch thread

**What goes wrong:** If implemented as a `setTimeout` sleep inside the heartbeat scheduler's timer callback, it blocks ALL future dispatches for 30 seconds.
**Why it happens:** Node.js is single-threaded; a blocking sleep in the scheduler halts the event loop.
**How to avoid:** Use `setTimeout` wrapped in a Promise (non-blocking await), OR implement the cooldown as a timestamp check: record `lastCrashAt` when lmstudio_api_error fires, check `Date.now() - lastCrashAt < 30_000` before dispatching next run. The timestamp check approach is better -- it does not delay the heartbeat tick, it just skips the dispatch.
**Better approach:** The global sentinel backoff already sets `backoffUntil = now + 5min` when `lmstudio_api_error` fires (agent-health-state.ts line 84). This already provides the cooldown -- ALL agents (via global sentinel check in heartbeat.ts line 3407) are blocked for 5 minutes after any lmstudio_api_error. This may be sufficient without a separate crash cooldown. The planned 30s cooldown would be redundant with the existing 5-min global sentinel. Verify whether the global sentinel is working correctly before adding a separate cooldown mechanism.

### Pitfall 5: Context budget heuristic (4 chars/token) underestimates thinking tokens

**What goes wrong:** The context budget abort at 96.875% relies on `JSON.stringify(messages).length / 4`. Qwen3's thinking tokens are NOT in the messages array -- they live inside LM Studio's KV cache. The budget check never fires for thinking overhead.
**Why it matters:** Setting `maxContextTokens=96K` does NOT protect against thinking-mode memory crashes -- it only constrains Paperclip-side message accumulation.
**How to avoid:** `suppressThinking=true` is the actual fix. The maxContextTokens reduction is secondary insurance for message accumulation.

## Code Examples

### Work Area 1: Backoff Policy Fix

Source: `server/src/services/agent-health-state.ts` (lines 6-11)

```typescript
// Before:
export const MAX_RETRIES = 2;
const CLEAN_EXIT_CODES = new Set(["no_work", "context_budget_abort"]);

// After:
export const MAX_RETRIES = 4;
const CLEAN_EXIT_CODES = new Set(["no_work", "context_budget_abort", "server_restart"]);
```

Effect: 5th consecutive non-clean failure triggers permanent gate (was 3rd). server_restart never increments the failure counter.

### Work Area 3: Endpoint Repetition Blocking (move before executeTool)

Source: `packages/adapters/lmstudio-direct/src/server/execute.ts` (lines 766-837)

The current code flow in the `for (const toolCall of toolCalls)` loop:

```typescript
// CURRENT ORDER (lines 766-837):
1. executeTool()               // line 768
2. truncateToolResult()        // line 774
3. HTTP 4xx nudge              // lines 782-800
4. checkEndpointRepetition()   // lines 804-837  <-- AFTER execute

// TARGET ORDER (matching fingerprint check pattern at lines 702-756):
1. checkEndpointRepetition()   // MOVE HERE, BEFORE executeTool
   - "warning": push BLOCKED message, continue (skip executeTool)
   - "loop": save messages, return stuck_loop result
2. executeTool()
3. truncateToolResult()
4. HTTP 4xx nudge
```

The BLOCKED message text should match the fingerprint BLOCKED pattern for consistency:
```typescript
const syntheticResult =
  `BLOCKED: You have called the same API endpoint 3 consecutive times. ` +
  `If the request failed, read the error above and fix the URL or body. ` +
  `If it succeeded, you already have the data -- do not re-fetch. ` +
  `Change your approach before retrying.`;
```

The existing `checkEndpointRepetition()` warning/loop logic at lines 806-836 (system message injection + terminate) should be REMOVED after moving the check before execute.

### Work Area 5: Summary API

Source: `server/src/routes/agents.ts` (line 857)

```typescript
router.get("/companies/:companyId/agents", async (req, res) => {
  const companyId = req.params.companyId as string;
  assertCompanyAccess(req, companyId);
  const result = await svc.list(companyId);

  // NEW: summary view for CoS/agent context reduction
  if (req.query.view === "summary") {
    res.json(result.map((agent) => ({
      id: agent.id,
      name: agent.name,
      role: agent.role,
      title: agent.title ?? null,
      status: agent.status,
      reportsTo: agent.reportsTo ?? null,
      urlKey: agent.urlKey,
    })));
    return;
  }

  const canReadConfigs = await actorCanReadConfigurationsForCompany(req, companyId);
  if (canReadConfigs || req.actor.type === "board") {
    res.json(result);
    return;
  }
  res.json(result.map((agent) => redactForRestrictedAgentView(agent)));
});
```

### Work Area 6: Structured Truncation (summary header)

Source: `packages/adapters/lmstudio-direct/src/server/execute.ts` (lines 73-76)

The array truncation header currently reads:
```
Showing first 8000 chars of response (N items total). Use the data below, do not re-fetch.
```

Enhancement: for JSON array responses, extract the first item's keys to hint structure:
```typescript
// Before truncation, peek at item count and type keys
const truncated = result.slice(0, TOOL_RESULT_MAX_CHARS);
const sampleKeys = Object.keys(parsed[0] ?? {}).slice(0, 5).join(", ");
return `${parsed.length} items total (showing first ${TOOL_RESULT_MAX_CHARS} chars). Fields: ${sampleKeys}. Use data below, do not re-fetch.\n${truncated}`;
```

This is a low-priority polish item. If Work Area 5 (summary API) resolves the CoS context issue, this may not need to be done at all. Include only if time permits.

## Runtime State Inventory

This phase includes Work Area 4 (CoS adapterConfig update) which modifies live database state.

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | CoS agent adapterConfig in PostgreSQL `agents` table -- `suppressThinking: false`, `maxContextTokens: 131072` | PATCH adapterConfig: set suppressThinking=true, maxContextTokens=98304 |
| Live service config | Agent health state rows in `agent_health_state` table -- CoS and other agents may be in `maxRetriesExceeded=1` state | Clear backoff after code fix lands: call clearAgentBackoff() for affected agents |
| OS-registered state | None -- no cron jobs, no task scheduler entries involved | None |
| Secrets/env vars | None -- no new secrets required | None |
| Build artifacts | None -- no compiled binaries or installed packages involved | None |

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | TypeScript execution | Yes | 20+ (M5 Max local) | None needed |
| pnpm | Build/test | Yes | 9.15.4 | None needed |
| PostgreSQL | Agent health state reads/writes | Yes | Running (embedded-postgres) | None needed |
| LM Studio | Integration test validation | Yes | Running locally | Manual validation only |
| Vitest | Unit test execution | Yes | 3.0.5+ | None needed |

## Validation Architecture

nyquist_validation is explicitly `false` in `.planning/config.json`. Skipping Validation Architecture section per config.

## Work Area Summary

| # | Work Area | File(s) | Change Type | Risk |
|---|-----------|---------|-------------|------|
| 1 | Backoff policy fix | agent-health-state.ts | 2-line constant change | LOW |
| 2 | Crash cooldown | heartbeat.ts | Verify global sentinel is sufficient; if not, add 30s check | LOW-MEDIUM |
| 3 | Endpoint-rep blocking | execute.ts | Move code block before executeTool(), remove old block | MEDIUM |
| 4 | CoS config | agents table (DB) | PATCH adapterConfig via API | LOW |
| 5 | Summary API | agents.ts (routes) | Add query param branch | LOW |
| 6 | Structured truncation | execute.ts | Enhance truncation header | LOW |

Work Areas 1, 4, and 5 are the highest impact per effort. Work Area 3 is medium complexity but critical for the "zero stuck_loop from endpoint-rep path" success criterion.

**Recommended plan sequencing:**
- Wave 0: Work Areas 1 + 4 (backoff fix + CoS config) -- unblock CoS immediately
- Wave 1: Work Area 3 (endpoint-rep blocking) -- prevent future stuck_loops
- Wave 2: Work Area 5 (summary API) -- reduce CoS context consumption
- Wave 3: Work Area 2 verification + Work Area 6 (polish, only if needed)

## Open Questions

1. **Is the 5-min global sentinel sufficient as the crash cooldown?**
   - What we know: `recordRunOutcome` sets `backoffUntil = now + 5min` for the global sentinel on every `lmstudio_api_error` (agent-health-state.ts line 84). Heartbeat checks this before dispatching any lmstudio_direct agent (heartbeat.ts line 3407).
   - What's unclear: Does this sentinel fire correctly in all cases? It fires in `recordRunOutcome`, which is called AFTER the run finishes. So if a run crashes at turn 3, the global sentinel fires when the run's outcome is recorded. The NEXT dispatch attempt checks the sentinel and is blocked for 5 minutes. This IS the crash cooldown -- it just operates at dispatch time rather than within the run.
   - Recommendation: Verify the global sentinel fires and blocks correctly before adding a separate 30s cooldown. If it works, Work Area 2 is already solved and can be marked "verified, no code change needed."

2. **Should checkEndpointRepetition loop threshold stay at 5 after blocking at 3?**
   - What we know: Currently warning=3, loop=5. After the fix (blocking at warning), call 4 and 5 will never execute. The loop=5 threshold is effectively unreachable once blocking is in place.
   - What's unclear: Should the loop threshold be lowered to 4 (warning blocks at 3, loop fires if model somehow bypasses the BLOCKED message at 4)?
   - Recommendation: Lower to 4 for defense-in-depth. If model ignores BLOCKED at call 3, call 4 hits the loop threshold and terminates. This matches the fingerprint pattern (block at warning, terminate if ignored).

3. **Should server_restart be fully excluded, or only excluded for the first N occurrences?**
   - What we know: Debug evidence shows ALL server_restart failures were caused by tsx watch restarts during dev -- not agent bugs. The overnight window had zero server_restart failures.
   - What's unclear: Is there a scenario where true server instability produces repeated server_restart codes that should gate an agent?
   - Recommendation: Fully exclude from failure counter as specified in the plan. The global LM Studio sentinel and the increased MAX_RETRIES (now requiring 5 actual agent failures) provide sufficient protection.

## Sources

### Primary (HIGH confidence)
- Live source: `server/src/services/agent-health-state.ts` -- read directly, all constants and logic confirmed
- Live source: `packages/adapters/lmstudio-direct/src/server/execute.ts` -- read directly, loop detection order confirmed
- Live source: `packages/adapters/lmstudio-direct/src/server/loop-detector.ts` -- read directly, three detection methods confirmed
- Live source: `server/src/routes/agents.ts` lines 857-867 -- agents list route confirmed
- Live source: `server/src/services/heartbeat.ts` lines 3398-3422 -- backoff gate check confirmed
- Debug doc: `.planning/debug/cos-90pct-failure-root-cause.md` -- CoS failure diagnosis confirmed
- Debug doc: `.planning/debug/stuck-loop-despite-phase12.md` -- endpoint-rep loop root cause confirmed
- Debug doc: `.planning/debug/lmstudio-api-error-overnight.md` -- concurrent crash analysis confirmed
- Debug doc: `.planning/debug/server-restart-failures.md` -- tsx watch root cause confirmed

### Secondary (MEDIUM confidence)
- ROADMAP.md Phase 14 section -- planned work areas description (authored based on debug investigations above)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH -- reading live TypeScript source code, no inference
- Architecture patterns: HIGH -- traced exact function calls and line numbers in live code
- Pitfalls: HIGH -- derived from confirmed debug investigation findings, not speculation
- Work area scoping: HIGH -- each work area maps to specific file/line ranges confirmed by reading

**Research date:** 2026-03-27
**Valid until:** 2026-04-27 (stable codebase, no external dependencies; confidence remains HIGH until upstream merges touch these files)
