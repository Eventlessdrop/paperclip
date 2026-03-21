# Agent Productivity Improvements Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make RenAI agents productive by fixing token bloat, silent failures, wrong API routes, and passive CEO planning.

**Architecture:** Four surgical fixes to existing code. Fix 1 modifies session reset logic in heartbeat.ts. Fix 2 adds error wrapping in execute.ts and auto-recovery in heartbeat.ts. Fix 3 adds API routes to the tool preamble in prompt-builder.ts. Fix 4 updates the CEO's HEARTBEAT.md instructions.

**Tech Stack:** TypeScript, Drizzle ORM, Express, LM Studio adapter

---

## Chunk 1: Fresh Sessions + Silent Failure Recovery

### Task 1: Force fresh sessions for lmstudio_direct agents

**Files:**
- Modify: `server/src/services/heartbeat.ts:566-574` (shouldResetTaskSessionForWake)
- Modify: `server/src/services/heartbeat.ts:583-591` (describeSessionResetReason)

- [ ] **Step 1: Read the current implementation**

Read `server/src/services/heartbeat.ts` lines 566-591 to confirm the current session reset logic.

Current code at line 566:
```typescript
export function shouldResetTaskSessionForWake(
  contextSnapshot: Record<string, unknown> | null | undefined,
) {
  if (contextSnapshot?.forceFreshSession === true) return true;

  const wakeReason = readNonEmptyString(contextSnapshot?.wakeReason);
  if (wakeReason === "issue_assigned") return true;
  return false;
}
```

- [ ] **Step 2: Add adapter type to the context check**

The function only receives `contextSnapshot`. The adapter type is available in the context as `adapterType` (set during heartbeat run preparation). Add a check: if `adapterType === "lmstudio_direct"`, always reset.

Edit `server/src/services/heartbeat.ts` -- replace `shouldResetTaskSessionForWake`:

```typescript
export function shouldResetTaskSessionForWake(
  contextSnapshot: Record<string, unknown> | null | undefined,
) {
  if (contextSnapshot?.forceFreshSession === true) return true;

  // lmstudio_direct replays ALL messages on resume -- force fresh to avoid token bloat
  const adapterType = readNonEmptyString(contextSnapshot?.adapterType);
  if (adapterType === "lmstudio_direct") return true;

  const wakeReason = readNonEmptyString(contextSnapshot?.wakeReason);
  if (wakeReason === "issue_assigned") return true;
  return false;
}
```

- [ ] **Step 3: Update describeSessionResetReason to match**

Edit `server/src/services/heartbeat.ts` -- replace `describeSessionResetReason`:

```typescript
function describeSessionResetReason(
  contextSnapshot: Record<string, unknown> | null | undefined,
) {
  if (contextSnapshot?.forceFreshSession === true) return "forceFreshSession was requested";

  const adapterType = readNonEmptyString(contextSnapshot?.adapterType);
  if (adapterType === "lmstudio_direct") return "lmstudio_direct always uses fresh sessions";

  const wakeReason = readNonEmptyString(contextSnapshot?.wakeReason);
  if (wakeReason === "issue_assigned") return "wake reason is issue_assigned";
  return null;
}
```

- [ ] **Step 4: Verify adapterType is in the context snapshot**

Search heartbeat.ts for where context/contextSnapshot is built to confirm `adapterType` is included. Look for where the context object is assembled before being passed to `shouldResetTaskSessionForWake`.

Run: `grep -n "adapterType" server/src/services/heartbeat.ts | head -20`

If `adapterType` is NOT in the context snapshot, we need to pass the agent object to the function instead. In that case, modify the function signature:

```typescript
export function shouldResetTaskSessionForWake(
  contextSnapshot: Record<string, unknown> | null | undefined,
  agentAdapterType?: string,
) {
  if (contextSnapshot?.forceFreshSession === true) return true;
  if (agentAdapterType === "lmstudio_direct") return true;
  // ...
}
```

And update the call site at line 1877:
```typescript
const resetTaskSession = shouldResetTaskSessionForWake(context, agent.adapterType);
```

And similarly for `describeSessionResetReason` at line 1878.

- [ ] **Step 5: Run tests**

Run: `pnpm test:run`
Expected: All tests pass (no tests specifically test shouldResetTaskSessionForWake, but verify no regressions).

- [ ] **Step 6: Commit**

```bash
git add server/src/services/heartbeat.ts
git commit -m "fix: force fresh sessions for lmstudio_direct agents

lmstudio_direct replays ALL messages on session resume, causing
640K+ token bloat. Force fresh sessions so each heartbeat starts
clean. Agent learnings still carry forward via database injection."
```

---

### Task 2: Wrap agentic loop for clean error capture

**Files:**
- Modify: `packages/adapters/lmstudio-direct/src/server/execute.ts:365-567` (agentic loop)

- [ ] **Step 1: Read the current loop structure**

Read `execute.ts` lines 365-570. The agentic loop runs from line 375 (`for (let turn = 0; ...`) through line 567 (end of loop). The result event is emitted at line 581. If the loop throws mid-execution (network error, unexpected response), the result event is never emitted.

- [ ] **Step 2: Wrap the agentic loop in try/catch**

Add a try/catch around the agentic loop (lines 365-567) that catches any unhandled error and still emits a result event + returns a proper result object.

Edit `execute.ts` -- wrap the loop. Replace the section starting at line 365 (`// --- Agentic loop ---`) through line 567 (end of the for loop) by adding try/catch:

```typescript
  // --- Agentic loop ---
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let lastAssistantText = "";
  let resolvedModel = model || "unknown";
  let timedOut = false;
  const startTime = Date.now();

  let consecutiveMalformed = 0;

  try {
    for (let turn = 0; turn < maxTurns; turn++) {
      // ... existing loop body unchanged ...
    }
  } catch (loopError) {
    const errMsg = loopError instanceof Error ? loopError.message : String(loopError);
    await onLog("stderr", `[paperclip:lmstudio] Agentic loop crashed: ${errMsg}\n`);

    // Emit error result so run log is never truncated
    emitEvent(onLog, {
      type: "result",
      subtype: "error_crash",
      is_error: true,
      result: `Agent crashed: ${errMsg}`,
      usage: {
        input_tokens: totalInputTokens,
        output_tokens: totalOutputTokens,
        cache_read_input_tokens: 0,
      },
      total_cost_usd: 0,
      model: resolvedModel,
      session_id: sessionId,
    });

    return {
      exitCode: 1,
      signal: null,
      timedOut: false,
      errorMessage: errMsg,
      errorCode: "crash",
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
      resultJson: { result: `Agent crashed: ${errMsg}`, model: resolvedModel, session_id: sessionId, turns: 0 },
      summary: `Agent crashed: ${errMsg}`,
    };
  }
```

The existing code after the loop (session save + result emit + return, lines 569-621) stays exactly as-is. They only execute if the loop completes without throwing.

- [ ] **Step 3: Run tests**

Run: `pnpm test:run`
Expected: All tests pass.

- [ ] **Step 4: Commit**

```bash
git add packages/adapters/lmstudio-direct/src/server/execute.ts
git commit -m "fix: catch agentic loop crashes and emit error result

Previously, if the loop threw mid-execution (network error, bad
response format), the run log was truncated with no result event.
Now catches all errors and emits a proper error result with
diagnostics."
```

---

### Task 3: Auto-recovery from error state

**Files:**
- Modify: `server/src/services/heartbeat.ts:1517` (claimQueuedRun status check)

- [ ] **Step 1: Read the current status gate**

Read `heartbeat.ts` line 1517. Currently blocks: `paused`, `terminated`, `pending_approval`. Does NOT block `error`. This means error agents CAN receive heartbeats.

Current code:
```typescript
if (agent.status === "paused" || agent.status === "terminated" || agent.status === "pending_approval") {
  await cancelRunInternal(run.id, "Cancelled because the agent is not invokable");
  return null;
}
```

- [ ] **Step 2: Add auto-recovery logging for error agents**

Before the status gate at line 1517, add a log when an error agent is about to run. This serves as the auto-recovery signal.

Insert before line 1517:

```typescript
    // Auto-recover error agents: fresh session (from shouldResetTaskSessionForWake) + log
    if (agent.status === "error") {
      await appendRunLog(run.id, {
        type: "agent.recovery",
        detail: "Auto-recovered from error state. Previous run failed -- starting fresh.",
        level: "warn",
      });
    }
```

Note: `appendRunLog` should already exist in heartbeat.ts. Search for it to confirm. If it doesn't exist, use the existing pattern for writing run events.

- [ ] **Step 3: Verify the pattern**

Check that `appendRunLog` or equivalent exists:
Run: `grep -n "appendRunLog\|run.*log\|runLog" server/src/services/heartbeat.ts | head -10`

If the function is named differently (e.g., `recordRunEvent`, `logRunEvent`), use that name instead.

- [ ] **Step 4: Run tests**

Run: `pnpm test:run`
Expected: All tests pass.

- [ ] **Step 5: Commit**

```bash
git add server/src/services/heartbeat.ts
git commit -m "feat: auto-recovery logging for error-state agents

When an agent in error state receives a heartbeat, log the
recovery event. Combined with fresh sessions (lmstudio_direct),
this ensures agents recover from errors automatically."
```

---

## Chunk 2: API Routes + CEO Intelligence

### Task 4: Add API route cheat sheet to tool preamble

**Files:**
- Modify: `packages/adapters/lmstudio-direct/src/server/prompt-builder.ts:253-298` (buildToolUsagePreamble)

- [ ] **Step 1: Read current preamble**

Read `prompt-builder.ts` lines 253-298. The preamble ends with the Heartbeat Procedure section at line 289-297.

- [ ] **Step 2: Add API routes section before the closing backtick**

Edit `prompt-builder.ts` -- add a new section after "Heartbeat Procedure" (after line 297, before the closing backtick at line 298):

Add this text before the final `` ` `` at line 298:

```
## Paperclip API Routes (use these exact paths)
- GET  /api/agents/me                                    -- your identity
- GET  /api/companies/{companyId}/dashboard              -- company overview
- GET  /api/companies/{companyId}/agents                 -- list all agents
- GET  /api/companies/{companyId}/goals                  -- list goals
- GET  /api/companies/{companyId}/issues                 -- list issues (?status=, ?assigneeAgentId=, ?goalId=, ?q=)
- GET  /api/issues/{issueId}                             -- get single issue (MUST use UUID)
- POST /api/issues/{issueId}/checkout                    -- claim issue before working
- POST /api/issues/{issueId}/release                     -- release claimed issue
- PATCH /api/issues/{issueId}                            -- update status/comment
- POST /api/companies/{companyId}/issues                 -- create new issue
- POST /api/issues/{issueId}/comments                    -- add comment

IMPORTANT: Issue endpoints use /api/issues/{uuid}, NOT /api/companies/{id}/issues/{uuid}.
Always use the UUID id field from API responses, never short identifiers like REN-17.
```

- [ ] **Step 3: Run tests**

Run: `pnpm test:run`
Expected: All tests pass.

- [ ] **Step 4: Commit**

```bash
git add packages/adapters/lmstudio-direct/src/server/prompt-builder.ts
git commit -m "fix: add API route cheat sheet to lmstudio_direct preamble

Agents were guessing API routes and using invalid paths like
/api/companies/{id}/issues/{id}. Add explicit route reference
so all lmstudio_direct agents know correct paths from the start."
```

---

### Task 5: Improve CEO planning intelligence

**Files:**
- Modify: `/Users/jasoneveraert/Projects/renai/agents/ceo/HEARTBEAT.md:43-77`

- [ ] **Step 1: Read current Phase 4b and 4c**

Read lines 43-77 of the CEO HEARTBEAT.md.

- [ ] **Step 2: Replace Phase 4b with explicit idle worker detection**

Edit HEARTBEAT.md -- replace the current Phase 4b (lines 43-47):

Old:
```markdown
### 4b. Issue Review

- Identify unassigned issues -- assign to the right agent based on role.
- Identify `blocked` issues -- investigate the blocker, create unblocking tasks if needed.
- Identify agents with no active work (no `todo` or `in_progress` issues) -- assign or create tasks for them.
```

New:
```markdown
### 4b. Issue Review & Idle Worker Detection

- `GET /api/companies/{companyId}/agents` -- fetch all agents.
- For each non-CEO agent, check: do they have any `todo` or `in_progress` issues?
  - If yes: they have work. Move on.
  - If no: they are **idle**. Flag them -- they MUST receive work this heartbeat.
- Identify unassigned issues -- assign to idle agents based on role.
- Identify `blocked` issues -- investigate the blocker, create unblocking tasks if needed.
- **Rule: If any worker is idle after this step, you MUST create a task for them in 4c/4d.**
```

- [ ] **Step 3: Replace Phase 4c with mandatory gap filling**

Edit HEARTBEAT.md -- replace the current Phase 4c (lines 49-54):

Old:
```markdown
### 4c. Gap Analysis

- If a sub-goal has fewer than 2 open issues, consider whether new work is needed.
- If a new milestone is approaching, plan ahead by breaking it into concrete tasks.
- If marketing/launch work is not started but infrastructure is progressing, activate Content & Marketing.
- Only create issues when there is a genuine gap -- not to fill a quota.
```

New:
```markdown
### 4c. Gap Analysis & Work Generation

- If a sub-goal has all issues done but status is still "active", create a "Review and verify: [goal name]" issue to drive closure.
- If a sub-goal has fewer than 2 open issues, break down the next logical piece of work into 1-2 concrete tasks.
- If marketing/launch work is not started but infrastructure is progressing, activate Content & Marketing.
- **Rule: Every idle worker identified in 4b must receive at least one new task by the end of 4d.**
- Do not create more than 3 new issues per heartbeat (deduplication limit still applies).
```

- [ ] **Step 4: Update Phase 5 exit rule**

Edit HEARTBEAT.md -- replace the exit phase (lines 74-77):

Old:
```markdown
## Phase 5: Exit

- Comment on any in_progress work before exiting.
- If no assignments and no planning actions taken, exit cleanly.
```

New:
```markdown
## Phase 5: Exit

- Comment on any in_progress work before exiting.
- **Self-check before exit:** Did any worker remain idle with no assigned work? If yes, go back to Phase 4c and create tasks. Do not exit with idle workers unless all goals are achieved.
- If all goals achieved and no planning actions needed, exit cleanly.
```

- [ ] **Step 5: Commit**

```bash
cd ~/Projects/renai
git add agents/ceo/HEARTBEAT.md
git commit -m "fix: CEO must assign work to idle agents every heartbeat

Previously the CEO could exit without creating work when workers
were idle. Now explicitly detects idle workers and requires creating
tasks for them before exiting."
```

---

## Verification

After all tasks are complete:

- [ ] **V1: Token usage** -- Run a CEO heartbeat, check run log for "starting fresh" (no "Resuming session"). Verify tokens are under 30K.
- [ ] **V2: Error recovery** -- Check that Japanese QA and Coaching Designer can receive heartbeats while in error state (they already can -- line 1751 doesn't block error). With fresh sessions, they should complete successfully.
- [ ] **V3: API routes** -- Run any worker heartbeat, grep run log for `/api/issues/` calls. Verify they use the UUID format at `/api/issues/{uuid}`, not `/api/companies/{id}/issues/{uuid}`.
- [ ] **V4: CEO creates work** -- Run CEO heartbeat when workers are idle. Check that at least one new issue is created and assigned.
- [ ] **V5: All tests pass** -- `pnpm test:run` from the paperclip root.
