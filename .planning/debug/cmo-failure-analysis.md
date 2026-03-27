# CMO Agent (ccaa8135) Failure Analysis

**Date:** 2026-03-27
**Agent:** CMO -- Chief Marketing Officer (ccaa8135-ae46-435f-bac3-3ba02191c3cf)
**Company:** RenAI (0d95d5f0-4ccf-4d8f-bb92-2c409a20f264)
**Adapter:** lmstudio_direct (Qwen3 32B dense)
**Period analyzed:** 2026-03-25 06:18 to 2026-03-26 21:45 (39 runs)

---

## Summary Statistics

| Status | Count | Percentage |
|--------|-------|------------|
| succeeded | 23 | 59% |
| failed | 15 | 38% |
| cancelled | 1 | 3% |

Of the 23 "succeeded" runs, 9 were `no_work` (agent woke up, found no assigned tasks, exited cleanly). Only **14 runs actually did productive work** and succeeded. The real success rate for runs with work is **14 out of 30 = 47%**.

### Error Code Breakdown

| Error Code | Count | % of Failures |
|------------|-------|---------------|
| stuck_loop | 9 | 60% |
| lmstudio_api_error | 5 | 33% |
| server_restart | 1 | 7% |

---

## Pattern 1: stuck_loop (9 failures -- 60% of all failures)

### What Happens

The CMO fetches its identity (GET /api/agents/me), then fetches its assigned issues, **gets a valid response with issues listed**, and then calls the exact same issues endpoint again with identical arguments. The loop detector catches this at 3 consecutive identical calls and terminates the run.

### Detailed Behavior (from 5 analyzed stuck_loop logs)

**Typical failing sequence:**
1. GET /api/agents/me -- succeeds
2. GET /api/companies/{id}/issues?assigneeAgentId=ccaa8135...&status=todo,in_progress,blocked -- **succeeds, returns issues**
3. GET /api/companies/{id}/issues?assigneeAgentId=ccaa8135...&status=todo,in_progress,blocked -- **identical call, same result**
4. Loop warning injected (result replaced with redirect message)
5. GET /api/companies/{id}/issues?assigneeAgentId=ccaa8135...&status=todo,in_progress,blocked -- **identical call again**
6. Loop detected, run terminated

**Variation (run 239ab798):** The agent uses single quotes around the URL (`curl -s '$PAPERCLIP_API_URL/...'`), which prevents shell variable expansion. This returns `exit code: 3` (curl: URL malformed). The agent retries the identical broken command 3 times and gets terminated.

### Root Cause

The CMO model (Qwen3 32B) fails to advance past the "check my issues" phase. After receiving the issue list, it should:
1. Pick the highest priority issue
2. POST /api/issues/{id}/checkout
3. Start working on the issue

Instead, it re-requests the issue list. Two sub-causes:

**A. The model doesn't know what to do next.** The issue list response is a large JSON blob. The model receives it, but instead of parsing the JSON to extract an issue ID and proceeding to checkout, it re-fetches the list. This suggests the model is either:
- Confused by the large response and not extracting the issue ID
- Not following the Heartbeat Procedure steps (the prompt says "pick highest priority, then checkout")
- Hitting a reasoning limitation where it sees data but can't formulate the next step

**B. Single-quote quoting prevents variable expansion (1 of 5 stuck_loop runs).** The model sometimes wraps curl URLs in single quotes instead of double quotes, which prevents `$PAPERCLIP_API_URL` and `$PAPERCLIP_COMPANY_ID` from expanding. The command fails with exit code 3, and the model retries identically instead of fixing the quotes.

### Token Usage Pattern for stuck_loop Runs

| Run Time | Input Tokens | Output Tokens | Notes |
|----------|-------------|---------------|-------|
| 03-25 16:45 | 113,601 | 769 | |
| 03-26 04:08 | 31,849 | 291 | Very low -- failed fast |
| 03-26 05:09 | 22,551 | 156 | Lowest -- barely started |
| 03-26 08:21 | 352,819 | 1,450 | High context -- model had lots of data |
| 03-26 09:36 | 47,039 | 339 | |
| 03-26 11:59 | 251,138 | 955 | |
| 03-26 16:04 | 52,716 | 442 | |
| 03-26 18:23 | 33,040 | 362 | Single-quote variant |
| 03-26 21:45 | 70,918 | 530 | |

The output token counts are consistently low (150-1450), meaning the model barely generates anything before looping. Even with high input context (352K tokens), the model fails to advance.

### Loop Detection Assessment

The loop detection **is working correctly**:
- Fingerprint detection catches identical calls at 2 (warning) and 3 (termination)
- The warning replaces the tool result with a redirect message telling the model to stop
- The model ignores the redirect and repeats anyway
- Termination happens promptly at the 3rd identical call

The problem is that the nudge/redirect at the warning stage is not effective -- Qwen3 32B ignores it and repeats.

---

## Pattern 2: lmstudio_api_error (5 failures -- 33% of all failures)

### What Happens

The LM Studio backend returns an HTTP 400 error. Two variants observed:

| Error Message | Count |
|---------------|-------|
| "The model has crashed without additional information. (Exit code: null)" | 4 |
| "Model unloaded." | 1 |

### Detailed Behavior

- **4 crashes**: The model crashes mid-inference. In run 6af390df (17:10), the model was 18 tool calls deep and had consumed 323,853 input tokens when LM Studio crashed. The model was actively working (reading files, trying API calls) but the inference engine died.
- **1 unload**: LM Studio unloaded the model (likely due to inactivity timeout or memory pressure from another model load).
- **2 runs with 0 tokens**: The model crashed immediately on the first inference call, before producing any output. This suggests LM Studio was in a bad state (post-crash recovery, model loading, or OOM).

### Root Cause

These are **LM Studio infrastructure failures**, not Paperclip or agent logic bugs:
- The Qwen3 32B model occasionally crashes under load, especially with large context (300K+ tokens)
- Context accumulation across many tool calls builds up to 300-400K tokens, pushing toward the 128K context window limit (the input tokens reported may include system prompt + conversation history pre-truncation)
- Model unload happens when LM Studio times out the model

### Temporal Correlation

The lmstudio_api_error runs cluster at night (21:58, 00:16, 21:25) and after long successful runs that pushed high token counts:

```
19:27 succeeded (400K input) -> 19:29 succeeded (280K) -> 20:44 succeeded (260K) -> 21:58 CRASH
01:30 succeeded (910K input!) -> 03:03 succeeded (264K) -> ...
```

The 910K input run at 01:30 is extreme -- that's 7x the model's 128K context window. This suggests either the token counting includes pre-truncation totals, or the context budget is not being enforced.

---

## Pattern 3: Other Failures

| Error Code | Count | Cause |
|------------|-------|-------|
| server_restart | 1 | Paperclip server restarted during a run |
| cancelled | 1 | Manual cancellation |

These are operational, not bugs.

---

## Loop Detection Fix Assessment

### What's Working

1. **Fingerprint loop detection (LOOP-01/03)** -- Correctly catches identical tool calls at threshold 3. All 9 stuck_loop runs were properly caught and terminated.
2. **Warning redirect (LOOP-02)** -- At 2 consecutive identical calls, the tool result is replaced with a redirect message.
3. **Endpoint repetition detection (LOOP-05)** -- Tracks calls to the same API endpoint with different args. Warns at 3, terminates at 5.
4. **No-progress detection** -- Catches runs that make 5+ turns without a Paperclip API call.

### What's NOT Working

1. **The warning redirect is ineffective.** In all 9 stuck_loop runs, the model received the "You have called this before, scroll up and use the data" redirect at the 2nd call and ignored it completely. Qwen3 32B does not reliably follow system/tool-injected instructions to change behavior mid-conversation. The loop always hits the threshold.

2. **The threshold of 3 is very low.** Runs terminate after just 3-4 tool calls total. This means the CMO barely gets started before being killed. The loop is caught fast, but no recovery is possible.

3. **No "DUPLICATE CALL BLOCKED" mechanism exists.** The logs show `Loop warning` and `Loop detected` messages, but there is no mechanism to block the 2nd identical call and force-return a different result. The current approach executes the duplicate call, replaces its result, and hopes the model will read the replacement. It doesn't.

---

## Recommended Fixes

### Priority 1: Prevent the loop from starting (prompt-level)

The core problem is that the CMO receives an issue list and doesn't advance to checkout. The prompt builder (`prompt-builder.ts`) already has a Heartbeat Procedure section, but the model isn't following it reliably.

**Fix: Add explicit issue-parsing instructions to the prompt**

After step 2 in the Heartbeat Procedure, add:
```
2b. PARSE the response: extract the "id" field of the first issue with status "in_progress"
    (or "todo" if none are in_progress). Store it as CURRENT_ISSUE_ID.
2c. If no issues are returned, report "no work" and exit.
2d. Immediately proceed to step 4 (checkout) with the CURRENT_ISSUE_ID. Do NOT re-fetch the issue list.
```

**Fix: Add a "NEVER re-fetch" reinforcement**

Add to Anti-Loop Rules:
```
- After GET /issues returns data, you have your task list. IMMEDIATELY proceed to checkout.
  Re-fetching the issue list is the #1 cause of agent failure. You will be terminated if you do it.
```

### Priority 2: Block duplicate execution (runtime-level)

Instead of executing the duplicate call and replacing the result, **block the call entirely** and inject a synthetic result:

```typescript
// In execute.ts, before executing the tool call:
const fpResult = loopDetector.checkFingerprint(toolName, toolArgs);
if (fpResult === "warning") {
  // DON'T execute -- return the previous result with a warning prefix
  const syntheticResult =
    "BLOCKED: This is the same call you just made. The data is already in your conversation. " +
    "Extract the issue ID from the previous response and call POST /api/issues/{id}/checkout.";
  messages.push({ role: "tool", tool_call_id: toolCall.id, content: syntheticResult });
  continue; // Skip tool execution
}
```

### Priority 3: Add issue-level retry/escalation

When a stuck_loop is detected on the issue-fetch step:
- Mark the issue as "blocked" automatically with a comment "Agent stuck in fetch loop"
- On the next heartbeat, inject a learning: "Last run failed because you re-fetched the issue list instead of proceeding to checkout"

### Priority 4: Address LM Studio crashes

- Monitor the input token count per run. If approaching 128K, the run should be terminated gracefully before LM Studio OOM crashes.
- The `context-budget.ts` module exists -- verify it's actually enforcing limits.
- Consider reducing `maxTurns` for the CMO to prevent context explosion (the 910K token run was likely a very long conversation).

### Priority 5: Fix single-quote quoting

One stuck_loop variant is caused by the model using single quotes around URLs (`curl -s '$PAPERCLIP_API_URL/...'`). The prompt already says to use double quotes, but add an explicit negative example:

```
WRONG: curl -s '$PAPERCLIP_API_URL/api/...'   (single quotes prevent variable expansion)
RIGHT: curl -s "$PAPERCLIP_API_URL/api/..."    (double quotes allow variable expansion)
```

---

## Summary

| Issue | Impact | Fix | Effort |
|-------|--------|-----|--------|
| Model re-fetches issue list instead of advancing | 60% of failures | Prompt reinforcement + block duplicate | Medium |
| LM Studio model crashes | 33% of failures | Context budget enforcement | Medium |
| Warning redirect ignored by Qwen3 | Makes loops unrecoverable | Block execution on 2nd identical call | Low |
| Single-quote quoting prevents var expansion | 1 of 9 stuck_loops | Prompt negative example | Low |
| Low loop threshold (3) leaves no recovery time | Fast termination | Consider threshold 4 with block-at-2 | Low |
