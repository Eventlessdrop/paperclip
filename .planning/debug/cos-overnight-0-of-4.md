---
status: investigating
trigger: "CoS went 0/4 overnight, 5 consecutive failures, back in backoff despite Phase 14/15.1 fixes"
created: 2026-03-27T09:00:00Z
updated: 2026-03-27T09:30:00Z
---

## Current Focus

hypothesis: Endpoint repetition detector is false-positive killing CoS because it strips query params, treating legitimately different /issues queries as the same endpoint
test: Confirmed by tracing all 3 stuck_loop runs - CoS queries /issues with different filters (status, assigneeAgentId, q=) which all normalize to the same key
expecting: N/A - confirmed
next_action: Report root cause findings

## Symptoms

expected: CoS should complete heartbeat runs successfully with qwen3.5-27b model and suppressThinking=true
actual: 0/4 runs succeeded - 3 stuck_loop, 1 process_lost. 5 consecutive failures total, agent gated in backoff
errors: "Agent stuck in endpoint loop: same API endpoint called 4 consecutive times with varying args"
reproduction: Every CoS run follows same pattern: /agents/me -> /agents -> /issues -> /goals -> /issues(filter1) -> /issues(filter2) -> BLOCKED -> TERMINATED
started: After model switch to qwen3.5-27b, but NOT caused by model switch

## Eliminated

- hypothesis: Model switch to qwen3.5-27b didn't take effect
  evidence: usageJson.model = "qwen3.5-27b" in all 3 stuck_loop runs
  timestamp: 2026-03-27T09:10Z

- hypothesis: suppressThinking not enabled
  evidence: adapterConfig confirms suppressThinking=true
  timestamp: 2026-03-27T09:10Z

- hypothesis: lmstudio_api_error (model crash)
  evidence: Model crashes were older runs (Mar 27 04:33 and 05:53) with qwen3-32b. All recent runs used qwen3.5-27b without API errors
  timestamp: 2026-03-27T09:15Z

- hypothesis: Process lost errors causing the 5 consecutive failures
  evidence: Only 1 of 5 failures was process_lost (run 4, 8d73c1ab). The other 3 recent failures are all stuck_loop. The 5th consecutive failure is from Mar 27 (older)
  timestamp: 2026-03-27T09:15Z

## Evidence

- timestamp: 2026-03-27T09:05Z
  checked: CoS agent adapterConfig via API
  found: model=qwen3.5-27b, suppressThinking=true, maxTurnsPerRun=50, maxContextTokens=98304
  implication: Config is correct per Phase 14 requirements

- timestamp: 2026-03-27T09:10Z
  checked: Last 10 heartbeat runs for CoS
  found: |
    Run 1 (b767a8de, Mar 29 17:37): stuck_loop, 128K input, 1841 output, 8 turns
    Run 2 (b00cae8a, Mar 29 15:33): stuck_loop, 125K input, 1814 output, 8 turns
    Run 3 (02e69fb0, Mar 29 13:24): stuck_loop, 98K input, 1192 output, 7 turns
    Run 4 (8d73c1ab, Mar 29 13:05): process_lost, no usage data
    Run 5 (713f53cc, Mar 27 06:59): process_lost/server_restart
    Run 6 (2ac89dd8, Mar 27 05:53): lmstudio_api_error (model crash - qwen3-32b)
  implication: 3 most recent runs all fail with stuck_loop endpoint repetition. CoS is consistently getting killed by the loop detector.

- timestamp: 2026-03-27T09:15Z
  checked: Detailed log for run 1 (b767a8de)
  found: |
    Call sequence: /agents/me (401) -> /agents/me (200) -> /agents (200) -> /issues?status=todo,in_progress,blocked (200)
    -> /goals (200) -> /issues?q=content%20writer&status=... (200) -> /issues?status=todo&assigneeAgentId=null (500!)
    -> BLOCKED at hit 3 -> TERMINATED at hit 4
    The /issues endpoint is called 3x consecutively (different query params) after /goals.
    One of the /issues calls returns HTTP 500 (assigneeAgentId=null literal string).
  implication: CoS is doing legitimate work - querying issues with different filters. The loop detector strips query params, so /issues?status=X and /issues?assigneeAgentId=Y look identical.

- timestamp: 2026-03-27T09:18Z
  checked: Detailed log for run 3 (02e69fb0)
  found: |
    Same pattern: /agents/me -> /agents/me -> /agents -> /issues?status=... -> /issues?assigneeAgentId=... -> BLOCKED -> TERMINATED
    Only 2 consecutive /issues calls before block (the 3rd is blocked, 4th terminates)
  implication: The threshold of 3 warnings / 4 terminates is too aggressive for CoS's legitimate workflow

- timestamp: 2026-03-27T09:20Z
  checked: Loop detector implementation (loop-detector.ts)
  found: |
    checkEndpointRepetition() strips query params from URLs: url.split("?")[0]
    Tracks only CONSECUTIVE identical keys. Resets on different endpoint.
    ENDPOINT_REP_WARNING_THRESHOLD = 3 (blocked), ENDPOINT_REP_LOOP_THRESHOLD = 4 (terminated)
  implication: This is by design to catch agents stuck re-fetching same data. But CoS legitimately needs to query /issues with 3+ different filter combinations in sequence.

- timestamp: 2026-03-27T09:22Z
  checked: URL normalization
  found: |
    All these normalize to the same key "GET:ENVVAR/api/companies/.../issues":
    - /issues?status=todo,in_progress,blocked
    - /issues?status=todo,in_progress,blocked&assigneeAgentId=7fb8f0be
    - /issues?q=content%20writer&status=todo
    - /issues?status=todo&assigneeAgentId=null
  implication: Query param stripping is too aggressive for a coordination agent that legitimately queries the same resource with different filters

## Resolution

root_cause: |
  The endpoint repetition loop detector (loop-detector.ts) kills CoS because it strips ALL query parameters
  when normalizing endpoint keys. CoS's legitimate workflow requires 3+ consecutive calls to /issues with
  different query filters (e.g., all issues, then filtered by assignee, then filtered by text search).
  The detector sees these as "same endpoint called 4 times" and terminates the run.

  Secondary issue: CoS also gets HTTP 500 when passing assigneeAgentId=null (literal string "null")
  to the issues list endpoint, which may be causing a UUID parse error in the database layer.

  This is NOT a model problem (qwen3.5-27b works fine). This is NOT a config problem (suppressThinking=true
  is set). This is a false-positive in the loop detection heuristic that specifically punishes coordination
  agents that need to query the same endpoint with different parameters.

fix:
verification:
files_changed: []
