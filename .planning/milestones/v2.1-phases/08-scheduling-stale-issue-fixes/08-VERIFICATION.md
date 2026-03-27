---
phase: 08-scheduling-stale-issue-fixes
verified: 2026-03-25T23:10:00Z
status: passed
score: 5/5 must-haves verified
re_verification: false
must_haves:
  truths:
    - "An agent with intervalSec=3600 fires at most 2 times per hour regardless of how many other agents are running"
    - "tickTimers does not enqueue a second run for an agent that already has a queued or running run"
    - "lastHeartbeatAt is written at enqueue time so the interval is measured from when the run was queued, not when it finished"
    - "An agent assigned to a done or cancelled issue exits with no_work instead of attempting to re-execute that issue"
    - "The no_work pre-check query excludes done and cancelled statuses from the assigned issue count"
  artifacts:
    - path: "server/src/services/heartbeat.ts"
      provides: "Duplicate enqueue guard, enqueue-time lastHeartbeatAt, terminal status guard, exported pure helpers"
    - path: "server/src/__tests__/heartbeat-scheduling.test.ts"
      provides: "12 unit tests covering scheduling guard + stale issue detection"
  key_links:
    - from: "tickTimers for-loop"
      to: "heartbeat_runs table"
      via: "queued/running status check before enqueueWakeup"
    - from: "tickTimers enqueue success"
      to: "agents.lastHeartbeatAt"
      via: "db.update after enqueueWakeup returns a run"
    - from: "no_work pre-check"
      to: "issues table"
      via: "status whitelist query excluding done/cancelled"
    - from: "issue context loader"
      to: "no_work exit"
      via: "specific issue status terminal check"
---

# Phase 8: Scheduling & Stale Issue Fixes Verification Report

**Phase Goal:** Agents fire at their configured interval and never retry already-completed work
**Verified:** 2026-03-25T23:10:00Z
**Status:** passed
**Re-verification:** No -- initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | An agent with intervalSec=3600 fires at most 2 times per hour regardless of how many other agents are running | VERIFIED | Simulation test at heartbeat-scheduling.test.ts:32-81 proves 7 agents with intervalSec=3600 fire at most 2x over 120 ticks (1h). Test passes (12/12). Dual guards in tickTimers: interval check (line 4063) + duplicate enqueue check (line 4065-4079). |
| 2 | tickTimers does not enqueue a second run for an agent that already has a queued or running run | VERIFIED | Lines 4065-4079: DB query checks `inArray(heartbeatRuns.status, ["queued", "running"])` for the agent; if count > 0, skips and continues. shouldSkipAgentEnqueue pure function (line 452) tested with 5 unit tests. |
| 3 | lastHeartbeatAt is written at enqueue time so the interval is measured from when the run was queued, not when it finished | VERIFIED | Lines 4093-4101: `if (run)` block writes `lastHeartbeatAt: now` (tick parameter) to agents table. Existing completion-time updates preserved at lines 1803 and 2138. |
| 4 | An agent assigned to a done or cancelled issue exits with no_work instead of attempting to re-execute that issue | VERIFIED | Lines 2184-2201: After issueContext fetch (which now includes `status` at line 2170), `isTerminalIssueStatus(issueContext.status)` check exits with `setRunStatus(runId, "succeeded", { errorCode: "no_work" })`. Log message: `stale_issue: target issue is in terminal status, skipping execution`. |
| 5 | The no_work pre-check query excludes done and cancelled statuses from the assigned issue count | VERIFIED | Lines 2107-2121: Pre-check uses `inArray(issues.status, [...ACTIVE_ISSUE_STATUSES_FOR_PRECHECK])` where ACTIVE_ISSUE_STATUSES_FOR_PRECHECK = ["backlog", "todo", "in_progress", "in_review", "blocked"] (line 470). Unit test confirms the constant includes exactly 5 active statuses and excludes done/cancelled. |

**Score:** 5/5 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `server/src/services/heartbeat.ts` | Duplicate enqueue guard, enqueue-time lastHeartbeatAt, terminal status guard, exported pure helpers | VERIFIED | Contains `shouldSkipAgentEnqueue` (line 452), `TERMINAL_ISSUE_STATUSES` (line 464), `ACTIVE_ISSUE_STATUSES_FOR_PRECHECK` (line 470), `isTerminalIssueStatus` (line 477), SCHED-01 guard in tickTimers (line 4065), SCHED-02 update (line 4095), STALE-01 terminal guard (line 2184), STALE-02 documented whitelist (line 2107). |
| `server/src/__tests__/heartbeat-scheduling.test.ts` | 12 unit tests for scheduling and stale issue detection | VERIFIED | 117 lines, 12 tests across 4 describe blocks: shouldSkipAgentEnqueue (5 tests), scheduling simulation (1 test), isTerminalIssueStatus (3 tests), ACTIVE_ISSUE_STATUSES_FOR_PRECHECK (3 tests). All 12 pass. |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| tickTimers for-loop | heartbeat_runs table | `inArray(heartbeatRuns.status, ["queued", "running"])` | WIRED | Line 4072: DB query inside for-loop, result checked at line 4075 before enqueueWakeup at line 4081. |
| tickTimers enqueue success | agents.lastHeartbeatAt | `db.update(agents).set({ lastHeartbeatAt: now })` | WIRED | Lines 4098-4101: Inside `if (run)` block, updates agents table with the tick's `now` parameter. |
| no_work pre-check | issues table | `inArray(issues.status, [...ACTIVE_ISSUE_STATUSES_FOR_PRECHECK])` | WIRED | Line 2121: Uses exported constant, query result checked at line 2127, exits with no_work at lines 2130-2141. |
| issue context loader | no_work exit | `isTerminalIssueStatus(issueContext.status)` | WIRED | Line 2186: Calls exported pure function, exits with setRunStatus "succeeded"/"no_work" at lines 2191-2200. |

### Data-Flow Trace (Level 4)

Not applicable -- this phase modifies backend scheduling logic (heartbeat.ts), not UI components rendering dynamic data. The data flow is DB query -> guard check -> exit or enqueue, fully verified in Key Links above.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| All scheduling tests pass | `pnpm vitest run server/src/__tests__/heartbeat-scheduling.test.ts` | 12 passed, 0 failed, 873ms | PASS |
| TypeScript compiles without errors | `pnpm typecheck` | All packages pass (server, ui, cli, adapters, plugins) | PASS |
| shouldSkipAgentEnqueue is exported | `grep "export function shouldSkipAgentEnqueue" heartbeat.ts` | Found at line 452 | PASS |
| isTerminalIssueStatus is exported | `grep "export function isTerminalIssueStatus" heartbeat.ts` | Found at line 477 | PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| SCHED-01 | 08-01-PLAN | tickTimers skips agents that already have a queued or running run | SATISFIED | Lines 4065-4079: DB query + guard before enqueueWakeup. 5 unit tests for shouldSkipAgentEnqueue. |
| SCHED-02 | 08-01-PLAN | lastHeartbeatAt is updated at enqueue time, not only at completion time | SATISFIED | Lines 4095-4101: `lastHeartbeatAt: now` in tickTimers `if (run)` block. Completion updates preserved at lines 1803, 2138. |
| SCHED-04 | 08-01-PLAN | Agent with intervalSec=3600 fires at most 2x/hour even under contention | SATISFIED | Simulation test (heartbeat-scheduling.test.ts:32-81): 7 agents, 120 ticks, asserts `toBeLessThanOrEqual(2)` per agent. |
| STALE-01 | 08-02-PLAN | Agent skips issues in done/cancelled status | SATISFIED | Lines 2184-2201: `isTerminalIssueStatus` check after issueContext fetch, exits with no_work. 3 unit tests. |
| STALE-02 | 08-02-PLAN | no_work pre-check excludes done and cancelled from assigned issue count | SATISFIED | Lines 2107-2121: Uses `ACTIVE_ISSUE_STATUSES_FOR_PRECHECK` (5 active statuses). 3 unit tests verify completeness. |

**Orphaned requirements check:** REQUIREMENTS.md Traceability table maps SCHED-01, SCHED-02, SCHED-04, STALE-01, STALE-02 to Phase 8 -- all 5 are claimed by plans 08-01 and 08-02. No orphans.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (none) | -- | -- | -- | No anti-patterns detected in modified files |

No TODOs, FIXMEs, placeholders, empty implementations, or console.log-only handlers found in either `heartbeat.ts` (modified sections) or `heartbeat-scheduling.test.ts`.

### Human Verification Required

### 1. Overnight Run Validation

**Test:** Deploy to running Paperclip instance with 7 RenAI agents active overnight (8+ hours)
**Expected:** Each agent fires approximately once per interval cycle (roughly 1x per hour for intervalSec=3600), not 2857x/24h as before. No agent retries done/cancelled issues.
**Why human:** Requires real multi-agent runtime over extended duration with actual LLM calls and DB state transitions -- cannot simulate programmatically.

### 2. Log Verification Under Load

**Test:** After an overnight run, check Pino logs for `stale_issue: target issue is in terminal status` and `tickTimers: skipping enqueue, agent already has queued/running run` messages
**Expected:** Both log messages appear in realistic conditions, confirming guards fire in production -- not just in unit tests
**Why human:** Requires running server with real agents and real issue state transitions

### Gaps Summary

No gaps found. All 5 success criteria from ROADMAP.md are verified through code inspection and passing unit tests. All 5 requirement IDs (SCHED-01, SCHED-02, SCHED-04, STALE-01, STALE-02) are satisfied with implementation evidence. All 8 commits exist in git history. Both artifacts pass all 4 verification levels (exists, substantive, wired, data-flowing). No anti-patterns detected.

The only remaining validation is human-verified overnight runtime behavior (Phase 11 territory), which is expected -- Phase 8 delivers the code fixes; Phase 11 validates them in production.

---

_Verified: 2026-03-25T23:10:00Z_
_Verifier: Claude (gsd-verifier)_
