---
status: resolved
trigger: "Investigate two remaining failure types from overnight run: CW endpoint rep loop (Mar 30 13:35) and FE timeout (Mar 30 17:45)"
created: 2026-03-27T21:30:00Z
updated: 2026-03-27T22:00:00Z
---

## Current Focus

hypothesis: CONFIRMED -- Both failures analyzed with full log evidence
test: N/A -- root causes confirmed
expecting: N/A
next_action: Report findings

## Symptoms

expected: CW and FE complete their runs successfully. The query-param fix (850d4e7c) should prevent CW's endpoint-rep loop.
actual: CW hit stuck_loop at 13:35 UTC. FE hit timeout at 17:45 UTC ("This operation was aborted").
errors: stuck_loop (endpoint repetition), timeout (LM Studio API call aborted)
reproduction: Overnight run on Mar 30, RenAI company (0d95d5f0)
started: Mar 30 overnight

## Eliminated

(none needed -- both root causes confirmed on first pass)

## Evidence

- timestamp: 2026-03-27T21:30:00Z
  checked: Git log for fix timeline and server process start time
  found: |
    - 850d4e7c committed at 06:46 JST Mar 30 (sorted query params fix)
    - b7944dae committed at 06:49 JST Mar 30 (Content-Type fix)
    - f8b05e32 committed at 06:45 JST Mar 30 (no-progress counts any tool)
    - 2c9cb58c committed at 19:46 JST Mar 30 (JWT auth fix)
    - Current server process started at 06:50 today (after all fixes)
    - CW failure at 13:35 UTC = 22:35 JST -- well after all fixes were committed
  implication: The query-param fix WAS active for CW's failure. The log confirms this -- it says "same endpoint hit 4 times" (threshold=4, which is the post-fix value).

- timestamp: 2026-03-27T21:35:00Z
  checked: CW run 58f98d24 full log (28 lines)
  found: |
    CW tool call sequence:
    1. GET /api/agents/me (no auth) -> 401
    2. GET /api/agents/me (with auth) -> 200
    3. GET /issues?assigneeAgentId=...&status=todo,in_progress,blocked -> 200 (19KB response)
    4. PATCH /issues/1cd8812a.../checkout -> 404 (wrong HTTP method)
    5. POST /issues/1cd8812a.../checkout (no body) -> 400 "Required"
    6. POST /issues/1cd8812a.../checkout (body="{}") -> 400 "agentId Required, expectedStatuses Required"
    7. POST /issues/1cd8812a.../checkout -> BLOCKED (endpoint rep hit 3)
    8. POST /issues/1cd8812a.../checkout -> TERMINATED (endpoint rep hit 4)
  implication: |
    The sorted-query-param fix is IRRELEVANT to this failure. CW was not hitting different query-param variants of the same endpoint.
    CW was hitting POST /checkout repeatedly because it doesn't know the required request body schema.
    The checkout endpoint requires {agentId, expectedStatuses} in the body. CW tried PATCH (wrong method), then POST without body, then POST with empty body -- never providing the required fields.

- timestamp: 2026-03-27T21:40:00Z
  checked: FE run bbc201cb full log (153 lines, 79KB)
  found: |
    FE was doing genuinely productive work for the full 30 minutes:
    - 40 tool calls total
    - Read coaching.ts (450+ lines), fixed syntax errors in 4 scenario files
    - Created test suites for llm.ts and stripe webhook
    - Ran build, ran tests, diagnosed failures
    - Inference gaps grew from ~15s (early turns) to 3-4 minutes (late turns) as context accumulated

    Timeout mechanism:
    - timeoutSec=1800 (configured)
    - Last tool result at 18:11:58 (elapsed 1617s)
    - Next LM Studio fetch had fetchTimeout = max(5000, (1800-1617)*1000) = 183000ms = 3m 3s
    - LM Studio still generating when timer fired at 18:15:01
    - AbortController.abort() -> "This operation was aborted"
  implication: This is not a malfunction. FE hit the 30-minute wall while doing productive work. Inference slowed as context grew (expected with 128K context window filling up).

- timestamp: 2026-03-27T21:45:00Z
  checked: Overall Mar 30 success rates
  found: |
    60 total runs, 55 succeeded, 2 failed (stuck_loop), 1 timed_out, 1 cancelled, 1 running
    Success rate: 92% (excluding no_work and running)
    Failure breakdown: JapQA stuck_loop (edit_file), CW stuck_loop (checkout), FE timeout

    Per-agent success rates:
    - JapQA (39405f69): 87% (13/15, 2 fails -- one stuck_loop on edit_file)
    - CW (6778e2d2): 86% (12/14, 1 fail)
    - FE (7fb8f0be): 86% (6/7, 1 fail)
    - CEO (b9ecf192): 75% (3/4)
    - CMO (ccaa8135): 100% (5/5)
    - CoachDesign (d1e0736f): 78% (7/9)
    - CoS (f022cc6f): 83% (5/6)
  implication: All fixes from Mar 30 morning are working. The 92% success rate is a massive improvement from pre-fix rates.

## Resolution

root_cause: |
  ISSUE 1 (CW endpoint-rep loop):
  The sorted-query-param fix (850d4e7c) WAS active but is irrelevant to this failure.
  CW was NOT hitting different query-param variants of the same endpoint.
  CW was hitting POST /issues/{id}/checkout repeatedly because it does not know the
  required request body: {agentId: string, expectedStatuses: string[]}.

  Sequence: PATCH (wrong method, 404) -> POST (no body, 400 "Required") -> POST (empty body {},
  400 "agentId Required") -> BLOCKED -> TERMINATED

  Root cause: The agent's prompt/instructions do not document the checkout API's required body
  schema. The model guesses wrong, gets 400 errors, and the endpoint-rep detector correctly
  kills it after 4 attempts at the same endpoint.

  ISSUE 2 (FE timeout):
  The FE was doing productive work for the full 30 minutes (40 tool calls, real code changes).
  timeoutSec=1800. LM Studio inference slowed as context grew -- 3-4 minute inference gaps
  in the final turns. The overall timeout (AbortController) aborted the pending LM Studio
  fetch at exactly 1800 seconds.

  Root cause: The 1800-second (30-minute) timeout is occasionally too short for code-heavy
  agents that do sustained productive work. This is NOT an LM Studio failure -- it's a
  budget constraint. FE went 6/7 (86%) otherwise.

fix: |
  FOR CW (endpoint-rep on checkout):
  Option A: Add checkout body schema to the agent prompt or HEARTBEAT.md tool reference.
    Include: POST /api/issues/{id}/checkout requires body {agentId: "your-agent-id", expectedStatuses: ["todo"]}
  Option B: Auto-inject PAPERCLIP_AGENT_ID into checkout body if missing (server-side).
  Option C: (Already done) The Content-Type auto-set fix (b7944dae) helps but doesn't solve
    the missing required fields (agentId, expectedStatuses). The model needs to KNOW the schema.

  FOR FE (timeout):
  Option A: Increase timeoutSec for code-heavy agents (FE, JapQA) to 2400s (40 min) or 3600s (1 hour).
    Risk: Longer runs burn more LM Studio time. But if the agent is productive, that's fine.
  Option B: Keep at 1800s and accept occasional timeouts (6/7 = 86% is good).
  Option C: Add context compaction to reduce inference time in later turns.

  RECOMMENDED:
  - CW: Document checkout API schema in prompt-builder.ts tool reference section (high impact, easy fix)
  - FE: Accept current timeout. 86% is healthy. If FE consistently hits 30m, bump to 2400s.

verification: Root causes confirmed from log evidence. No code changes needed for FE. CW would benefit from checkout schema documentation in prompt.
files_changed: []
