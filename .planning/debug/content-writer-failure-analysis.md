# Content Writer Agent (6778e2d2) Failure Analysis

**Agent:** Content Writer (Japanese Content Writer)
**Agent ID:** 6778e2d2-824c-43e1-b503-a8b74b432fac
**Company:** RenAI (0d95d5f0-4ccf-4d8f-bb92-2c409a20f264)
**Adapter:** lmstudio_direct / qwen3-32b
**Analysis Date:** 2026-03-27

## Run Summary

| Run ID | Time (UTC) | Status | Error Type | Turns | Root Cause |
|--------|-----------|--------|------------|-------|------------|
| 2bf0a726 | 14:47 | succeeded | no_progress (soft) | 12 | Wrote article but never updated issue status via API |
| c54237d6 | 16:12 | failed | stuck_loop | 7 | Auth failure (single-quoted header) then looped on agent list |
| 3b35ab99 | 17:15 | failed | stuck_loop | 4 | Unquoted & in URL dropped status filter, looped on issue list |
| 34448249 | 18:28 | failed | stuck_loop | 3 | Looped on agent list, never reached issue selection |
| cd0764f3 | 21:24 | failed | model_crash | ~12 | LM Studio model crashed mid-execution (was making progress) |
| 440c0de3 | 21:45 | cancelled | agent_pause | - | Cancelled due to agent pause |
| 6517a396 | 21:46 | failed | stuck_loop | 3 | Single-quoted entire URL prevented env var expansion (exit code 3) |

**Effective failure rate:** 4/6 runs are stuck_loop, 1 model crash, 1 cancelled. Only 1 "succeeded" (and even that one failed to complete properly).

## Error Breakdown

### 1. Stuck Loop - Quoting Failures (3 of 4 stuck_loop runs)

**The core problem:** Qwen3 32B generates curl commands with inconsistent quoting, causing three distinct failure modes:

**a) Single quotes around header values (run c54237d6)**
```bash
# What agent generated:
curl -s $PAPERCLIP_API_URL/api/agents/me -H 'Authorization: Bearer $PAPERCLIP_API_KEY'
#                                            ^^^ single quotes ^^^

# What sh -c executes:
# $PAPERCLIP_API_URL expands (not in quotes) -> OK
# $PAPERCLIP_API_KEY inside single quotes -> literal string -> Auth fails
```
Result: `{"error":"Agent authentication required"}` on every call.

**b) Unquoted URL with & query parameters (run 3b35ab99)**
```bash
# What agent generated:
curl -s $PAPERCLIP_API_URL/api/companies/.../issues?assigneeAgentId=6778e2d2...&status=todo,in_progress,blocked -H "..."
#                                                                             ^ unquoted &

# What sh -c interprets:
# curl ... ?assigneeAgentId=6778e2d2...   (foreground)
# status=todo,in_progress,blocked         (background -- variable assignment)
# -H "Authorization: ..."                 (orphaned -- no command)
```
Result: API returns ALL issues (including 5 "done" issues) instead of 2 actionable ones. Agent gets confused by the noisy response and re-requests.

**c) Single quotes around entire URL (run 6517a396)**
```bash
# What agent generated:
curl -s '$PAPERCLIP_API_URL/api/companies/$PAPERCLIP_COMPANY_ID/issues?...'
#       ^^^ single quotes around everything ^^^

# What sh -c executes:
# Literal string '$PAPERCLIP_API_URL/...' -> malformed URL -> exit code 3
```
Result: curl exit code 3 (URL malformed) on every call.

### 2. Stuck Loop - Model Decision Failure (1 of 4 stuck_loop runs)

**Run 34448249:** After successfully fetching agent identity, the model called `/api/companies/.../agents` (the agent roster) and then re-requested it 2 more times without advancing to the issue list. This is pure model indecision -- it gets data back but doesn't know what to do with it.

### 3. Model Crash (1 run)

**Run cd0764f3:** LM Studio returned `400 Bad Request - The model has crashed without additional information. (Exit code: null)`. This run was actually making good progress -- it had checked out the issue, was reading reference files (brand guidelines, glossary, SEO keywords). The crash is an LM Studio/memory issue, not an agent logic problem.

### 4. Orphaned In-Progress Issue (compounding factor)

**Issue e4a8c9ad** ("Write Note.com article on why matching is just the beginning") is stuck at `in_progress` status.

During the successful run (2bf0a726):
1. Agent checked out the issue (status -> in_progress)
2. Read reference files (brand guidelines, glossary, QA patterns, SEO keywords)
3. Wrote the article to `/Users/jasoneveraert/Projects/renai/content/articles/003-why-matching-is-the-beginning.md` (2686 bytes, exists on disk)
4. **NO_PROGRESS detector killed the run** before the agent could call the Paperclip API to update the issue status
5. Issue remains `in_progress` with 0 comments

Every subsequent heartbeat re-discovers this in_progress issue and tries to work on it, but the agent gets stuck in quoting-related loops before reaching the work phase.

## Root Cause Analysis

### Primary Root Cause: Qwen3 32B Unreliable Shell Quoting

The system prompt (prompt-builder.ts) instructs the agent to use env vars in curl:
```
curl -s "$PAPERCLIP_API_URL/api/issues/ID/checkout" \
  -H "Authorization: Bearer $PAPERCLIP_API_KEY"
```

But Qwen3 32B does not reliably follow this quoting convention. Across 7 runs, the model used at least 4 different quoting styles:
- Double quotes on URL and header (correct -- prompt example)
- Single quotes on header only (breaks auth)
- No quotes on URL with & (breaks query params)
- Single quotes on entire URL (breaks everything)
- Hardcoded URL literals (worked once, but fragile)

This is a model capability limitation, not a prompt issue. The prompt already shows the correct pattern. Qwen3 simply doesn't follow it consistently.

### Secondary Root Cause: No Completion Guarantee for Issue Updates

The `no_progress` detector (5 turns without API call) killed the successful run before the agent could update the issue status. The agent did useful work (wrote the article) but the platform has no mechanism to ensure the issue status is updated before the run ends.

### Contributing Factors

1. **Response truncation hides context:** The log results are truncated (100K char limit in tools.ts), so when the full agent roster or issue list is returned, the model may only see partial data.

2. **No pre-processing of API responses:** The agent gets raw JSON dumps that can be thousands of characters. The model wastes turns parsing rather than acting.

3. **Loop detector threshold too low for recovery:** With only 3 identical calls before kill, there's no room for the model to self-correct after the nudge. The nudge is injected at 2, but the model has only 1 more chance.

## Specific Issues Causing Failures

| Issue ID | Title | Status | Problem |
|----------|-------|--------|---------|
| e4a8c9ad | Write Note.com article on why matching is just the beginning | in_progress | Orphaned -- work was done (file written) but status never updated. Agent keeps re-discovering it. |
| c889ed6d | Write Note.com article on handling ghosting in dating | todo | Not yet attempted -- agent never gets past the quoting failures to reach this issue. |

## Recommended Fixes

### Fix 1: Server-side env var expansion in run_command (HIGH IMPACT)

Instead of relying on the model to correctly quote shell variables, pre-expand `PAPERCLIP_*` variables in the `run_command` tool before passing to `sh -c`. This eliminates all three quoting failure modes.

**Location:** `packages/adapters/lmstudio-direct/src/server/tools.ts`, `execRunCommand()` function

```typescript
function execRunCommand(args: ToolArgs, defaultCwd: string, extraEnv?: Record<string, string>): Promise<string> {
  let command = String(args.command ?? "");

  // Pre-expand PAPERCLIP_* env vars in the command string
  // This makes quoting style irrelevant -- the values are already inline
  if (extraEnv) {
    for (const [key, value] of Object.entries(extraEnv)) {
      command = command.replace(
        new RegExp(`\\$\\{${key}\\}|\\$${key}`, 'g'),
        value
      );
    }
  }

  // ... rest of function unchanged
}
```

**Risk:** Low. This only expands known Paperclip env vars. The vars are also still available in the child process env for any other use.

### Fix 2: Resolve orphaned issue e4a8c9ad (IMMEDIATE)

The article has been written. Manually update the issue:

```bash
curl -s -X PATCH "http://localhost:3100/api/issues/e4a8c9ad-1821-4562-b7fa-0cd2d0c57eb8" \
  -H "Content-Type: application/json" \
  -d '{"status": "done"}'
```

And add a comment noting the article was written at `content/articles/003-why-matching-is-the-beginning.md`.

### Fix 3: Ensure issue status update before run ends (MEDIUM IMPACT)

When the `no_progress` detector fires, attempt an auto-recovery: if the agent has checked out an issue but hasn't updated its status, inject a forced API call to release the checkout or add a comment noting incomplete work.

**Location:** `packages/adapters/lmstudio-direct/src/server/execute.ts`, near the no_progress handling

### Fix 4: Use http_request instead of run_command for API calls (MEDIUM IMPACT)

The `http_request` tool already does server-side env var expansion via `expandEnvVars()`. The prompt could be updated to recommend `http_request` for Paperclip API calls instead of curl.

Current prompt says: "For Paperclip API calls, prefer run_command with curl (handles auth headers and env vars natively)." This advice is wrong for Qwen3 -- `http_request` is actually more reliable because it doesn't depend on shell quoting.

**Location:** `packages/adapters/lmstudio-direct/src/server/prompt-builder.ts`

### Fix 5: Increase loop detector threshold or add smarter recovery (LOW IMPACT)

Currently the loop detector kills after 3 identical calls. Consider:
- Increasing threshold to 4 (gives model more recovery chances after nudge)
- On loop detection, instead of killing the run, inject a stronger course-correction message and reset the loop counter once

### Fix 6: Truncate/summarize API responses for the model (LOW IMPACT)

When the agent fetches issue lists or agent rosters, the raw JSON can be very large. Consider summarizing the response (e.g., listing only issue IDs, titles, and statuses) before returning to the model. This reduces confusion and token waste.

## Priority Order

1. **Fix 2** (resolve orphaned issue) -- immediate manual action, unblocks the agent
2. **Fix 1** (server-side env var expansion) -- eliminates 75% of failures, code change in tools.ts
3. **Fix 4** (prefer http_request in prompt) -- quick prompt change, reduces reliance on shell quoting
4. **Fix 3** (auto-recovery on no_progress) -- prevents future orphaned issues
5. **Fix 5** (loop detector tuning) -- incremental improvement
6. **Fix 6** (response summarization) -- nice to have, reduces model confusion
