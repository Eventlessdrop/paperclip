# Agent Productivity Improvements -- Design Spec

## Problem

RenAI agents are not productive. Analysis of actual run logs reveals four compounding issues:

1. **Token bloat**: CEO uses 640K tokens, CMO 690K per heartbeat. Sessions resume by replaying ALL previous messages to LM Studio's stateless API. With 39+ messages of stale history, agents burn context on old data and struggle with quality.
2. **Silent failures**: Japanese QA and Coaching Designer die mid-run with no result line. They're stuck in `error` status until manually reset. No diagnostics captured.
3. **Wrong API routes**: Coaching Designer called `/api/companies/{id}/issues/{issueId}` (invalid) instead of `/api/issues/{id}`. Workers guess at routes and fail.
4. **CEO doesn't create work**: 4 of 6 workers report "nothing to do" but CEO exits without creating new issues. The planning loop is passive, not generative.

## Design

### Fix 1: Fresh Sessions for lmstudio_direct

**File**: `server/src/services/heartbeat.ts` (~line 566)

Modify `shouldResetTaskSessionForWake()` to always return `true` when the agent uses the `lmstudio_direct` adapter. This forces fresh LM Studio sessions on every heartbeat.

**Why adapter-specific**: claude_local and other adapters handle context management natively (Claude Code has built-in compaction). Only lmstudio_direct has the "replay all messages" problem because LM Studio's `/v1/chat/completions` endpoint is stateless.

**Cross-heartbeat continuity**: Agent learnings (stored in postgres, injected into system prompt) provide institutional memory. Fresh sessions don't lose knowledge -- they stop replaying stale conversation.

**Expected impact**: CEO tokens drop from 640K to ~15-20K. All agents think more clearly with focused context.

### Fix 2: Silent Failure Recovery

**Two sub-changes:**

**2a. Clean error capture** -- `packages/adapters/lmstudio-direct/src/server/execute.ts`

The agentic loop can die mid-execution (network error during tool call, unexpected response format, etc.) without producing a result event. Wrap the main loop body in a try/catch that always emits a `type: "result"` event with `is_error: true`, error message, and partial usage data.

Currently timeout produces a clean result, but other mid-loop failures leave the run log truncated with no final entry.

**2b. Auto-recovery from error state** -- `server/src/services/heartbeat.ts`

When a scheduled heartbeat fires for an agent in `error` status:
- Reset the agent to `idle`
- Log a comment: "Auto-recovered from error state. Previous run failed -- starting fresh."
- Proceed with the heartbeat normally (the fresh session from Fix 1 ensures clean slate)

Currently, error-state agents require manual intervention via the UI or API.

**Expected impact**: No more agents stuck in error. Failures captured with diagnostics. Auto-recovery on next heartbeat.

### Fix 3: API Route Cheat Sheet in Preamble

**File**: `packages/adapters/lmstudio-direct/src/server/prompt-builder.ts`

Add a concise API route reference to `buildToolUsagePreamble()`. This teaches ALL lmstudio_direct agents the correct Paperclip API paths from the system prompt, eliminating trial-and-error.

Routes to include:
```
GET  /api/agents/me
GET  /api/companies/{companyId}/dashboard
GET  /api/companies/{companyId}/issues       (?status=, ?assigneeAgentId=, ?goalId=, ?q=)
GET  /api/companies/{companyId}/goals
GET  /api/issues/{issueId}                   (UUID required, not short ID)
POST /api/issues/{issueId}/checkout
PATCH /api/issues/{issueId}                  (status, comment)
POST /api/companies/{companyId}/issues       (title, description, assigneeAgentId, goalId, projectId)
GET  /api/companies/{companyId}/agents
POST /api/issues/{issueId}/comments          (body)
```

**Why preamble, not instruction files**: This is universal across all companies and agents. Instruction files are per-agent/per-company; the preamble is per-adapter. One change covers all lmstudio_direct agents.

### Fix 4: CEO Planning Intelligence

**File**: `/Users/jasoneveraert/Projects/renai/agents/ceo/HEARTBEAT.md`

Improve Phase 4 (Planning Review) with three additions:

**4a. Idle worker detection**: After issue review, explicitly check each agent's workload. If any agent has zero `todo` or `in_progress` issues, flag them as idle and prioritize finding or creating work for them.

**4b. Mandatory delegation**: Unless all sub-goals are achieved, the CEO must assign or create at least one issue per heartbeat. If the CEO exits without any delegation, it's a failed heartbeat.

**4c. Completion-driving tasks**: When all issues for a sub-goal are done but the goal status is still `active`, create a "Review and verify [goal name]" issue to drive closure. Don't leave goals lingering.

**Why instruction-level**: The CEO's planning behavior is driven by its heartbeat instructions. The code provides the orchestration framework (heartbeats, API, goals); the instructions define the strategy.

## Files to Modify

| File | Change |
|------|--------|
| `server/src/services/heartbeat.ts` | Fix 1: adapter-specific fresh session reset; Fix 2b: auto-recovery from error state |
| `packages/adapters/lmstudio-direct/src/server/execute.ts` | Fix 2a: wrap agentic loop in try/catch for clean error capture |
| `packages/adapters/lmstudio-direct/src/server/prompt-builder.ts` | Fix 3: add API route cheat sheet to preamble |
| `~/Projects/renai/agents/ceo/HEARTBEAT.md` | Fix 4: idle worker detection, mandatory delegation, completion tasks |

## Testing

1. **Fix 1**: Run CEO heartbeat, verify token usage drops below 30K. Check run log for fresh session init (no "Resuming session" message).
2. **Fix 2a**: Simulate mid-run failure (e.g., kill LM Studio during a tool call), verify result event is captured with `is_error: true`.
3. **Fix 2b**: Set an agent to `error` status, trigger its heartbeat, verify it auto-recovers to `idle` and runs normally.
4. **Fix 3**: Run any worker heartbeat, verify it uses correct API paths (e.g., `GET /api/issues/{uuid}` not `GET /api/companies/{id}/issues/{uuid}`).
5. **Fix 4**: Run CEO heartbeat when workers are idle, verify at least one new issue is created and assigned.

## Success Criteria

- All RenAI agents complete heartbeats successfully (no error state)
- CEO token usage under 30K per heartbeat
- Workers have assigned issues after CEO heartbeat
- No "API route not found" errors in run logs
- Agent learnings still injected correctly in fresh sessions
