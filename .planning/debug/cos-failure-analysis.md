# Chief of Staff (f022cc6f) Failure Analysis

**Agent:** Chief of Staff (f022cc6f-1fd1-41e8-89a5-185a9b507615)
**Company:** RenAI (0d95d5f0-4ccf-4d8f-bb92-2c409a20f264)
**Status:** BACKOFF (4 consecutive failures)
**Analysis date:** 2026-03-27
**Runs analyzed:** 6 failed runs between 21:11 and 22:24 UTC on 2026-03-26

---

## Error Breakdown

| errorCode | Count | Run IDs (short) |
|-----------|-------|-----------------|
| lmstudio_api_error | 3 | 4f3942d8, 52c96d1d, 231afc62 |
| adapter_failed | 1 | 49b1a6ac |
| server_restart | 2 | a0503791, d207c763 |

### LM Studio crash sub-patterns

| LM Studio error message | Count | Runs |
|--------------------------|-------|------|
| "The model has crashed without additional information. (Exit code: null)" | 2 | 4f3942d8, 231afc62 |
| "Model unloaded." | 1 | 52c96d1d |
| Crash + DB constraint violation (dual failure) | 1 | 49b1a6ac |

---

## Root Cause Analysis

### Root Cause 1: LM Studio model crashes under memory pressure (PRIMARY -- 4 of 6 failures)

**What happens:** The Qwen3 32B model accumulates context tokens across turns, hits memory limits on the M5 Max, and crashes. LM Studio returns HTTP 400 with either "model has crashed" or "model unloaded."

**Evidence:**

| Run | Input Tokens | Turns | Crash message |
|-----|-------------|-------|---------------|
| 4f3942d8 | 14,397 | 2 | "crashed (Exit code: null)" |
| 231afc62 | 102,160 | 6 | "crashed (Exit code: null)" |
| 52c96d1d | 118,862 | 8 | "Model unloaded" |
| 49b1a6ac | 136,396 | 9 | "crashed (Exit code: null)" + DB constraint |

**Pattern:** Runs that progress further accumulate more context. The agent's workflow (identity check, list agents, list issues, list goals, checkout, create issues) produces large JSON responses that get appended to context. A single `/api/companies/{id}/agents` call returns full agent configs for all 6+ agents. A single `/api/companies/{id}/issues` call returns all open issues with full descriptions.

**Why this agent is especially vulnerable:**
- The Chief of Staff queries multiple list endpoints (agents, issues, goals) in every heartbeat
- Each response includes full JSON objects with nested adapterConfig, descriptions, etc.
- By Phase 3-4 the context has 100K+ tokens of accumulated API responses
- The 128K `maxContextTokens` limit is reachable within 6-8 turns
- Run 4f3942d8 crashed at only 14K tokens / 2 turns -- this suggests LM Studio was already under memory pressure from a prior run or concurrent process

**The crash timeline confirms escalating context pressure:**
```
21:11 - d207c763: server_restart (2 lines of log, killed early)
21:21 - 231afc62: 102K tokens, 6 turns -> model crash
21:32 - a0503791: server_restart (2 lines of log, killed early)
21:50 - 52c96d1d: 118K tokens, 8 turns -> model unloaded
22:10 - 49b1a6ac: 136K tokens, 9 turns -> model crash + DB constraint
22:22 - 4f3942d8: 14K tokens, 2 turns -> model crash (memory not recovered)
```

The last run (4f3942d8) crashed after only 2 turns and 14K tokens, indicating LM Studio was already in a degraded state. The model likely didn't fully recover from the previous crash.

### Root Cause 2: Qwen3 single-quote env var bug (wasted turns, not directly fatal)

**What happens:** Qwen3 intermittently generates curl commands with single-quoted environment variables: `'$PAPERCLIP_API_URL/...'`. In bash, single quotes prevent variable expansion, so curl tries to connect to the literal string `$PAPERCLIP_API_URL` -- which fails with exit code 3 (URL malformed).

**Occurrences:**

| Run | Single-quote commands | What happened next |
|-----|----------------------|-------------------|
| 49b1a6ac | `curl -s '$PAPERCLIP_API_URL/api/companies/...'` | Exit code 3, then retried with double quotes (worked) |
| 52c96d1d | 3 separate single-quote commands | Exit code 3 each time, then retried with double quotes |

**Impact:** Each single-quote failure wastes a full LM Studio turn (~40-70 seconds of inference) and adds ~10-15K tokens of error context. Over 3 occurrences in run 52c96d1d, this added roughly 45K tokens of wasted context -- pushing the agent closer to the context crash threshold.

**The prompt-builder already instructs double quotes** (line 291-293 of prompt-builder.ts), but Qwen3 doesn't reliably follow this. The model sometimes alternates between single and double quotes across turns.

### Root Cause 3: Missing request body on POST /checkout (wasted turns)

**What happens:** The agent calls `POST /api/issues/{id}/checkout` without a JSON body or Content-Type header. The API validation requires `{"agentId": "...", "expectedStatuses": [...]}` as the request body.

**Occurrences:**

| Run | Command | Error |
|-----|---------|-------|
| 49b1a6ac | `curl -s -X POST ".../checkout" -H "Authorization: ..."` (no body) | Validation error: expected object, received undefined |
| 52c96d1d | `curl -s ".../checkout" -X POST -H "Authorization: ..."` (no body) | Same validation error |

**Impact:** Same as single-quote bug -- wasted turns and inflated context. The agent then retries with a body, which may succeed or hit a checkout conflict.

### Root Cause 4: Checkout conflict / role confusion (wasted turns)

**What happens:** The Chief of Staff tries to checkout issues that are assigned to other agents. The checkout endpoint returns 409 conflict because the issue's `assigneeAgentId` is a different agent.

**Evidence from run 49b1a6ac:**
```
checkout issue 0dfee8ee -> conflict (assigned to 39405f69 = Japanese QA)
```

The COS role is coordination -- it should be creating/assigning issues, not checking them out for execution. When it does try to checkout, it picks issues assigned to workers, which correctly gets rejected.

### Root Cause 5: Fabricated API routes (wasted turns)

**What happens:** The agent invents API endpoints that don't exist.

**Evidence from run 231afc62:**
```
POST /api/agents/f022cc6f.../heartbeat -> "API route not found"
```

This route doesn't exist in Paperclip. The prompt-builder lists all valid routes, but Qwen3 sometimes hallucinates additional ones.

### Root Cause 6: Short issue IDs instead of UUIDs (wasted turns)

**Evidence from run 49b1a6ac:**
```
POST /api/issues/52/checkout -> "Internal server error"
```

The agent used the numeric display ID (`52`) instead of the UUID. The prompt explicitly warns against this, but Qwen3 doesn't always comply.

### Root Cause 7: Server restarts (external, 2 of 6 failures)

Runs a0503791 and d207c763 were killed by Paperclip server restarts. These are infrastructure-level -- likely the dev server restarting during development. The logs show only 2 lines (session init) before the process was lost.

---

## Failure Chain Summary

The 4 consecutive failures that triggered BACKOFF were:

```
Run 1 (52c96d1d): 3x single-quote failures -> wasted turns -> context balloons to 118K -> model unloaded
Run 2 (a0503791): Server restart (external)
Run 3 (49b1a6ac): Auth failure -> retry -> checkout without body -> retry -> checkout conflict ->
                   short ID error -> context balloons to 136K -> model crash + DB constraint
Run 4 (4f3942d8): LM Studio still degraded from prior crash -> dies at 14K tokens after 2 turns
```

**The fundamental problem:** The COS agent's workflow generates massive context (100K+ tokens of API response JSON) within 6-8 turns. Qwen3's behavioral errors (single quotes, missing bodies, wrong IDs) waste additional turns, inflating context further. When context approaches 128K, LM Studio crashes the model.

---

## Specific Tool Call Failures

| Tool Call | Error | Runs | Count |
|-----------|-------|------|-------|
| `curl -s '$VAR/...'` (single-quoted) | Exit code 3 (URL malformed) | 49b1a6ac, 52c96d1d | 4 |
| `POST .../checkout` (no body) | Validation error: expected object | 49b1a6ac, 52c96d1d | 2 |
| `POST .../checkout` (wrong assignee) | Checkout conflict 409 | 49b1a6ac | 1 |
| `POST /api/issues/52/checkout` (short ID) | Internal server error | 49b1a6ac | 1 |
| `POST /api/agents/{id}/heartbeat` (fake route) | API route not found | 231afc62 | 1 |
| `curl -s ... -H 'Authorization: Bearer $KEY'` (single-quoted auth) | Agent authentication required | 49b1a6ac | 1 |

---

## Recommended Fixes

### Priority 1: Reduce context accumulation (addresses the primary crash cause)

**Option A: Truncate API responses before feeding to context.**
The lmstudio-direct adapter should cap the size of tool results returned to the model. A `run_command` result of 50K characters of agent JSON doesn't need to go verbatim into context.

Implementation: In the adapter's tool result handler, if result > N characters (e.g. 8000), truncate and append `... (truncated, {original_length} chars total)`.

**Option B: Add pagination/field selection to the agent API queries.**
Instead of dumping full agent objects with adapterConfig, return summary fields only. The COS agent doesn't need adapterConfig, runtimeConfig, or metadata -- it needs id, name, role, status, and capabilities.

Suggested: Add `?fields=id,name,role,status,capabilities` or `?view=summary` to the agents list endpoint.

**Option C: Reduce `maxContextTokens` from 128K to something safer.**
Currently set to 131072. LM Studio crashes at or near this limit. Reducing to 64K-96K would cause the adapter to rotate sessions before hitting the crash threshold, at the cost of losing earlier context.

### Priority 2: Harden the prompt against Qwen3 behavioral issues

**Single-quote env vars:**
Add an explicit negative example to the tool usage preamble:
```
WRONG: curl -s '$PAPERCLIP_API_URL/...'  (single quotes prevent variable expansion!)
RIGHT: curl -s "$PAPERCLIP_API_URL/..."  (double quotes allow variable expansion)
```

**Missing checkout body:**
Add explicit checkout example with full body:
```
POST /api/issues/{issueId}/checkout requires a JSON body:
curl -s -X POST "$PAPERCLIP_API_URL/api/issues/{id}/checkout" \
  -H "Authorization: Bearer $PAPERCLIP_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"agentId": "$PAPERCLIP_AGENT_ID", "expectedStatuses": ["todo"]}'
```

### Priority 3: Validate issue IDs in the API layer

The `POST /api/issues/:id/checkout` endpoint should return a clear 400 error when `:id` is not a valid UUID, instead of 500 "Internal server error". This gives the agent a better error message to self-correct.

### Priority 4: COS role guardrails

The Chief of Staff should NOT be checking out issues -- it should only create and assign them. Consider:
- Adding a learning/warning if COS tries to checkout
- Or blocking checkout for agents with role=general that have COS-like capabilities

### Priority 5: LM Studio crash recovery

When LM Studio returns "model has crashed" or "model unloaded," the adapter should:
1. Wait a brief period (5-10 seconds) before the next attempt to let LM Studio recover
2. Consider triggering a model reload request to LM Studio's API
3. Not immediately retry the same agent -- give the model time to stabilize

---

## Token Budget Estimate for COS Heartbeat

Rough token budget for a successful COS run (all phases):

| Phase | API Calls | Estimated Response Tokens |
|-------|-----------|--------------------------|
| 1: Identity | GET /agents/me | ~500 |
| 2: Workers + Issues | GET /agents, GET /issues | ~15,000-30,000 (depends on count) |
| 3: Find Idle | (analysis, no API call) | ~200 |
| 4: Create/Assign | GET /goals, POST issues, POST comments | ~5,000-15,000 |
| 5: Report | POST comment | ~500 |
| System prompt | | ~5,000 |
| Model reasoning | | ~3,000-5,000 per turn |

**Estimated total for 8-turn run: 80K-120K tokens**

This is dangerously close to the 128K limit with no margin for retries. Any wasted turn from single-quote or checkout errors pushes the run past the limit.

---

## Immediate Action

1. Reset the agent from BACKOFF to idle: `PATCH /api/companies/{companyId}/agents/{agentId}` with `{"status": "idle"}`
2. Before the next run, implement Option A (truncate tool results) or Option C (reduce maxContextTokens to 96K) to prevent the crash loop from recurring
