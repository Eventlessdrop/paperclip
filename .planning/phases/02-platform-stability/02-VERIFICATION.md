---
phase: 02-platform-stability
verified: 2026-03-22T07:00:00Z
status: passed
score: 18/18 must-haves verified
re_verification: false
human_verification:
  - test: "Agent crashes 3 times and shows amber backoff badge"
    expected: "After 3rd run failure, agent status changes to 'backoff' and appears in UI with amber badge and amber dot, distinct from red error"
    why_human: "Requires live LM Studio run that actually errors out; cannot simulate run finalization in unit tests"
  - test: "Resume button clears backoff and agent runs again"
    expected: "Clicking resume on a backoff agent resets status to idle and the agent wakes on next heartbeat"
    why_human: "End-to-end flow requires running server plus real agent and UI interaction"
  - test: "ECONNREFUSED triggers global backoff for all lmstudio_direct agents"
    expected: "When one lmstudio_direct agent hits ECONNREFUSED, all other lmstudio_direct agents are also gated for 5 minutes; claude_local agents are unaffected"
    why_human: "Requires live multi-agent setup with LM Studio offline to confirm isolation"
---

# Phase 02: Platform Stability - Verification Report

**Phase Goal:** Per-agent error backoff is persisted to DB so a crashed agent backs off automatically and does not consume LM Studio slots on retry.
**Verified:** 2026-03-22
**Status:** PASSED
**Re-verification:** No - initial verification

---

## Goal Achievement

### Observable Truths

| #  | Truth                                                                                           | Status     | Evidence                                                                                             |
|----|-------------------------------------------------------------------------------------------------|------------|------------------------------------------------------------------------------------------------------|
| 1  | agent_health_state table exists in PostgreSQL with agentId primary key                          | VERIFIED   | `0044_agent_health_state.sql` creates table with `text PRIMARY KEY`; journal idx 44 present          |
| 2  | recordRunOutcome increments consecutiveFailures and sets backoffUntil on failure                | VERIFIED   | Lines 56-77 in agent-health-state.ts; test "second failure sets consecutiveFailures=2, backoffUntil~5min" passes |
| 3  | recordRunOutcome resets consecutiveFailures to 0 on success                                     | VERIFIED   | Lines 40-47 in agent-health-state.ts; test "success path" passes                                    |
| 4  | recordRunOutcome does NOT increment failures for errorCode no_work or context_budget_abort      | VERIFIED   | CLEAN_EXIT_CODES Set at line 10; 2 dedicated tests pass (no DB calls made)                           |
| 5  | recordRunOutcome sets global backoff row when errorCode is lmstudio_connection_error            | VERIFIED   | Lines 80-87 in agent-health-state.ts; test "upserts global sentinel row" passes (2 insert calls)    |
| 6  | getBackoffGate returns null when no backoff active or backoffUntil is in the past               | VERIFIED   | Lines 103-113 in agent-health-state.ts; 3 tests (no row, null backoffUntil, past date) all pass     |
| 7  | getBackoffGate returns backoff info when backoffUntil is in the future                          | VERIFIED   | Lines 115 in agent-health-state.ts; test "returns backoff info when future" passes                  |
| 8  | clearAgentBackoff resets all fields so agent can run immediately                                | VERIFIED   | Lines 122-133 in agent-health-state.ts; test "resets all fields" passes                             |
| 9  | isMaxRetriesExceeded returns true after 3+ consecutive failures                                 | VERIFIED   | Lines 138-146 in agent-health-state.ts; tests (false/false/true) pass                               |
| 10 | Drizzle migration generated and applied                                                         | VERIFIED   | `0044_agent_health_state.sql` exists; journal entry at idx 44 tag "0044_agent_health_state"         |
| 11 | A crashed agent's next heartbeat is gated by backoff check in enqueueWakeup                    | VERIFIED   | heartbeat.ts lines 3205-3229: getBackoffGate called before status check, returns null on gate hit   |
| 12 | Global LM Studio ECONNREFUSED backoff prevents all lmstudio_direct agents from waking          | VERIFIED   | heartbeat.ts lines 3210-3215: global sentinel checked only for lmstudio_direct agents               |
| 13 | Global backoff does NOT block non-lmstudio agents (claude_local, codex_local)                  | VERIFIED   | heartbeat.ts line 3212: `agent.adapterType === "lmstudio_direct"` guard prevents non-LM Studio check |
| 14 | An agent exceeding max retries shows 'backoff' status in UI (amber badge, amber dot)            | VERIFIED   | status-colors.ts lines 48, 93: `backoff` in statusBadge and agentStatusDot with amber-100/amber-400 |
| 15 | Agent resume via UI also clears backoff state in agent_health_state                             | VERIFIED   | agents.ts lines 19, 466: clearAgentBackoff imported and called in resume() before status set to idle |
| 16 | recordRunOutcome is called exactly once per run from finalizeAgentStatus                        | VERIFIED   | heartbeat.ts lines 1821-1836: single call site after publishLiveEvent, wrapped in non-fatal try/catch |
| 17 | Backoff gate in enqueueWakeup fails open (try/catch, proceeds if DB query fails)               | VERIFIED   | heartbeat.ts lines 3207-3220: entire gate block in try/catch; catch logs warning and does NOT return |
| 18 | Agent status 'backoff' is blocked from waking in enqueueWakeup alongside paused/terminated     | VERIFIED   | heartbeat.ts lines 3231-3236: `agent.status === "backoff"` added to invokability guard               |

**Score:** 18/18 truths verified

---

## Required Artifacts

| Artifact                                              | Provides                                    | Status     | Details                                                                                  |
|-------------------------------------------------------|---------------------------------------------|------------|------------------------------------------------------------------------------------------|
| `packages/db/src/schema/agent_health_state.ts`       | agentHealthState pgTable definition         | VERIFIED   | Exports `agentHealthState`; text agentId PK; all required columns present               |
| `packages/db/src/schema/index.ts`                    | Re-export of agentHealthState               | VERIFIED   | Line 59: `export { agentHealthState } from "./agent_health_state.js"`                   |
| `packages/db/src/migrations/0044_agent_health_state.sql` | CREATE TABLE DDL                        | VERIFIED   | Creates `agent_health_state` table and index; journal entry at idx 44                   |
| `server/src/services/agent-health-state.ts`          | Backoff service module (4 functions)        | VERIFIED   | Exports recordRunOutcome, getBackoffGate, clearAgentBackoff, isMaxRetriesExceeded        |
| `server/src/services/agent-health-state.test.ts`     | Unit tests for backoff service              | VERIFIED   | 19 tests; all pass (`1 test file passed, 19 tests passed`)                               |
| `server/src/services/heartbeat.ts`                   | Wiring of backoff gate and outcome recording | VERIFIED  | Imports 3 functions; recordRunOutcome at line 1832, getBackoffGate at lines 3209/3214   |
| `server/src/services/agents.ts`                      | clearAgentBackoff on resume                 | VERIFIED   | Line 19: import; line 466: call inside resume() before db.update                        |
| `ui/src/lib/status-colors.ts`                        | Backoff status visual treatment             | VERIFIED   | Line 48: amber badge; line 93: amber-400 dot                                             |

**Note on plan artifact spec vs implementation:** Plan 02 listed `server/src/routes/agents.ts` as an artifact with `contains: "clearAgentBackoff"`. The plan's own Modification 3 concluded no route-level change was needed - clearAgentBackoff is correctly called in `server/src/services/agents.ts` (the service, not the route). The resume route calls `svc.resume(id)` which internally invokes clearAgentBackoff. Goal is achieved through the service layer.

---

## Key Link Verification

| From                                                 | To                                         | Via                                           | Status     | Details                                                                       |
|------------------------------------------------------|--------------------------------------------|-----------------------------------------------|------------|-------------------------------------------------------------------------------|
| `server/src/services/agent-health-state.ts`         | `packages/db/src/schema/agent_health_state.ts` | Drizzle insert/select/update via agentHealthState | VERIFIED | Line 3: `import { agentHealthState } from "@paperclipai/db"` used in all 4 functions |
| `server/src/services/heartbeat.ts`                  | `server/src/services/agent-health-state.ts` | import and call recordRunOutcome, getBackoffGate, isMaxRetriesExceeded | VERIFIED | Lines 63-65: all 3 functions imported; called at lines 1791, 1832, 3209/3214 |
| `server/src/services/heartbeat.ts finalizeAgentStatus` | `server/src/services/agent-health-state.ts recordRunOutcome` | call after status update | VERIFIED | Line 1832: `await recordRunOutcome(db, agentId, existing.companyId, healthOutcome, ...)` |
| `server/src/services/heartbeat.ts enqueueWakeup`    | `server/src/services/agent-health-state.ts getBackoffGate` | gate check before run creation              | VERIFIED   | Lines 3209/3214: per-agent and global gate both called                        |
| `server/src/routes/agents.ts resume endpoint`       | `server/src/services/agent-health-state.ts clearAgentBackoff` | call on agent resume (via service layer) | VERIFIED | Route -> svc.resume(id) -> agents.ts line 466 clearAgentBackoff(db, id)      |

---

## Requirements Coverage

| Requirement | Source Plan  | Description                                                                     | Status    | Evidence                                                                                      |
|-------------|-------------|---------------------------------------------------------------------------------|-----------|-----------------------------------------------------------------------------------------------|
| RERR-01     | 02-01, 02-02 | Crashed agent auto-retries after configurable backoff (2 retries, 5min intervals) | SATISFIED | recordRunOutcome schedule: 1st failure=immediate, 2nd=5min, 3rd+=permanent; getBackoffGate gates enqueueWakeup |
| RERR-02     | 02-01, 02-02 | Agent in error state after max retries transitions to reviewable state          | SATISFIED | isMaxRetriesExceeded checked in finalizeAgentStatus; maxExceeded ? "backoff" : "error" at line 1792 |
| RERR-03     | 02-01, 02-02 | Error backoff is per-agent (one failing agent doesn't block others)             | SATISFIED | Per-agent rows in agent_health_state; getBackoffGate(db, agentId) is per-agent; separate from global check |
| RERR-04     | 02-01, 02-02 | LM Studio ECONNREFUSED triggers global backoff not 7 simultaneous error runs   | SATISFIED | lmstudio_connection_error upserts "global" sentinel row; enqueueWakeup checks global only for lmstudio_direct agents |

All 4 requirement IDs declared in both plan frontmatters are satisfied. REQUIREMENTS.md confirms all 4 checked as complete (`[x]` markers) and status table shows all at Phase 2 / Complete.

---

## Anti-Patterns Found

| File                                        | Line      | Pattern                                       | Severity | Impact                                                                                                        |
|---------------------------------------------|-----------|-----------------------------------------------|----------|---------------------------------------------------------------------------------------------------------------|
| `server/src/services/heartbeat.ts`          | 3222-3226 | Skip reason uses `agentId === "global"` which is never true in this scope | Warning | When a real agent is blocked by the global LM Studio sentinel, skip reason logs as `backoff.agent_error` instead of `backoff.global_lmstudio`. Gate still fires correctly - this is a logging/observability mislabel only, not a behavioral defect. |

No placeholders, no empty returns, no stub implementations found in any phase artifact.

---

## Human Verification Required

### 1. End-to-end crash-to-backoff flow

**Test:** Start pnpm dev, pick a lmstudio_direct agent, disconnect LM Studio, trigger 3 heartbeats manually (POST /agents/:id/wakeup three times).
**Expected:** After 3rd failure, agent status changes from `error` to `backoff`; UI shows amber badge and amber dot; agent no longer wakes on subsequent timer heartbeats.
**Why human:** Requires live LM Studio disconnect and real run finalization path through the entire heartbeat stack.

### 2. Resume clears backoff end-to-end

**Test:** With an agent in `backoff` status (from above), click Resume in the UI.
**Expected:** Agent status returns to `idle` immediately; next heartbeat timer wakes the agent normally (no more skip log for backoff).
**Why human:** Requires live server + UI interaction to confirm the full route -> service -> clearAgentBackoff -> wakeup chain.

### 3. Global LM Studio gate isolation

**Test:** Stop LM Studio, trigger one lmstudio_direct agent heartbeat (ECONNREFUSED), then immediately trigger a claude_local agent heartbeat.
**Expected:** lmstudio_direct agent is gated (skipped with backoff reason); claude_local agent runs normally through to LLM call.
**Why human:** Requires multi-adapter live setup to confirm adapter-type isolation.

---

## Gaps Summary

No gaps found. All 18 observable truths verified, all artifacts substantive and wired, all 4 requirement IDs satisfied. One warning-level observability mislabel in skip-reason logging (global LM Studio gate logs as `backoff.agent_error` instead of `backoff.global_lmstudio`) - does not affect functional behavior and does not block phase goal.

---

_Verified: 2026-03-22_
_Verifier: Claude (gsd-verifier)_
