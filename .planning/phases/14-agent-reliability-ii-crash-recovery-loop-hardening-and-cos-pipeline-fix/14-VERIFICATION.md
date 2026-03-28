---
phase: 14-agent-reliability-ii-crash-recovery-loop-hardening-and-cos-pipeline-fix
verified: 2026-03-27T16:32:00Z
status: gaps_found
score: 7/10 must-haves verified
gaps:
  - truth: "GET /api/companies/:id/agents?view=summary returns slim agent objects"
    status: failed
    reason: "?view=summary branch never added to the agents route. Plan 03 has no SUMMARY file -- appears the task was planned but not executed."
    artifacts:
      - path: "server/src/routes/agents.ts"
        issue: "No view=summary branch, no RELY-05 comment, no req.query.view check"
    missing:
      - "Add summary view branch to GET /companies/:companyId/agents route in server/src/routes/agents.ts"
  - truth: "Summary response excludes adapterConfig, runtimeConfig, permissions, metadata, capabilities"
    status: failed
    reason: "Dependent on the missing ?view=summary implementation. Route returns full objects to all board/config-read actors."
    artifacts:
      - path: "server/src/routes/agents.ts"
        issue: "No slim projection implemented"
    missing:
      - "Implement slim projection mapping (id, name, role, title, status, reportsTo, urlKey) in the summary branch"
  - truth: "Truncated JSON arrays include field names hint from first item"
    status: failed
    reason: "truncateToolResult still uses the old format without sampleKeys or Fields: hint. Plan 03 Task 2 was not executed."
    artifacts:
      - path: "packages/adapters/lmstudio-direct/src/server/execute.ts"
        issue: "Truncation header format is 'Showing first N chars of response (M items total).' -- no Fields: hint"
    missing:
      - "Add sampleKeys extraction and fieldsHint to both JSON array truncation branches in truncateToolResult"
human_verification:
  - test: "Verify CoS agent adapterConfig has suppressThinking=true and maxContextTokens=98304"
    expected: "curl http://localhost:3100/api/agents/f022cc6f returns adapterConfig.suppressThinking=true and adapterConfig.maxContextTokens=98304"
    why_human: "Database not accessible in worktree environment. Server was not running during verification. This was a live DB change made via API during plan execution."
  - test: "Run overnight and confirm failure rate drops below 10%"
    expected: "Morning review digest shows fewer than 10% of heartbeat runs failed"
    why_human: "Requires overnight execution of 25 agents across all three companies. Cannot verify programmatically."
  - test: "Run overnight and confirm CoS creates at least 1 issue"
    expected: "Morning review shows at least 1 new issue created by CoS agent for RenAI"
    why_human: "Requires overnight execution and depends on live agent behavior, not code inspection."
---

# Phase 14: Agent Reliability II - Crash Recovery, Loop Hardening and CoS Pipeline Fix - Verification Report

**Phase Goal:** Drop overnight failure rate from 37% to under 10% by fixing crash recovery, loop detection gaps, and the CoS pipeline bottleneck
**Verified:** 2026-03-27T16:32:00Z
**Status:** gaps_found
**Re-verification:** No - initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | MAX_RETRIES is 4 (was 2) | VERIFIED | Line 6 of agent-health-state.ts: `export const MAX_RETRIES = 4;` |
| 2 | server_restart is in CLEAN_EXIT_CODES | VERIFIED | Line 10: `new Set(["no_work", "context_budget_abort", "server_restart"])` |
| 3 | checkEndpointRepetition runs BEFORE executeTool | VERIFIED | Line 760 vs line 817 in execute.ts |
| 4 | ENDPOINT_REP_LOOP_THRESHOLD is 4 | VERIFIED | loop-detector.ts line 5: `export const ENDPOINT_REP_LOOP_THRESHOLD = 4;` |
| 5 | Endpoint-rep warning at 3 hits blocks execution with synthetic BLOCKED message | VERIFIED | execute.ts lines 761-773: `continue` skips executeTool, pushes BLOCKED message |
| 6 | ?view=summary query param works on agents list route | FAILED | No `view=summary` branch in agents.ts. Plan 03 has no SUMMARY file. |
| 7 | JSON array truncation includes field name hints (Fields: ...) | FAILED | truncateToolResult at lines 75 and 91 uses old format without sampleKeys or fieldsHint |
| 8 | CoS agent has suppressThinking=true and maxContextTokens=98304 | UNCERTAIN | DB/server not accessible in this worktree for programmatic check. Plan 01 SUMMARY confirms it was done via live API call. Human verification needed. |
| 9 | Tests pass (779+) | VERIFIED | 779 tests pass, 1 skipped (780 total). 0 failures. |
| 10 | TypeScript compiles | VERIFIED | `pnpm typecheck` passes across all packages. |

**Score:** 7/10 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `server/src/services/agent-health-state.ts` | MAX_RETRIES=4, server_restart in CLEAN_EXIT_CODES | VERIFIED | Both constants confirmed at lines 6 and 10 |
| `server/src/services/agent-health-state.test.ts` | Tests for updated constants including server_restart | VERIFIED | 21 tests pass including new server_restart and 5th-failure tests |
| `packages/adapters/lmstudio-direct/src/server/loop-detector.ts` | ENDPOINT_REP_LOOP_THRESHOLD=4, ENDPOINT_REP_WARNING_THRESHOLD=3 | VERIFIED | Both exported constants at lines 5-6 |
| `packages/adapters/lmstudio-direct/src/server/loop-detector.test.ts` | 10 new checkEndpointRepetition tests | VERIFIED | 30 total tests pass, including all 10 new endpoint-rep tests |
| `packages/adapters/lmstudio-direct/src/server/execute.ts` | Pre-execution endpoint-rep check, BLOCKED message, old block removed | VERIFIED | checkEndpointRepetition at line 760, executeTool at line 817, old LOOP-05 post-execution block absent, exactly 1 occurrence of checkEndpointRepetition |
| `server/src/routes/agents.ts` | ?view=summary query param support | MISSING | No view=summary branch. Plan 03 exists but has no SUMMARY - was not executed. |
| `packages/adapters/lmstudio-direct/src/server/execute.ts` (truncation) | Fields: hint in JSON array truncation header | MISSING | sampleKeys/fieldsHint not present; both truncation paths still use old format |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| agent-health-state.ts | heartbeat.ts | recordRunOutcome called after each run | VERIFIED | grep confirms `recordRunOutcome` imported and called in heartbeat.ts |
| execute.ts | loop-detector.ts | loopDetector.checkEndpointRepetition() | VERIFIED | Single call at line 760, before executeTool at line 817 |
| agents.ts | CoS agent http_request calls | ?view=summary query parameter | NOT_WIRED | view=summary branch does not exist in agents.ts |
| execute.ts (truncation) | truncateToolResult function | Enhanced JSON array truncation with Fields: | NOT_WIRED | Enhancement not implemented |

### Data-Flow Trace (Level 4)

Not applicable - this phase modifies server-side control flow and config constants, not data-rendering components. The relevant data flow (agent health state -> heartbeat gate) is verified via unit tests.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| MAX_RETRIES constant equals 4 | grep 'MAX_RETRIES = 4' server/src/services/agent-health-state.ts | Match found | PASS |
| server_restart in CLEAN_EXIT_CODES | grep '"server_restart"' server/src/services/agent-health-state.ts | Match found | PASS |
| checkEndpointRepetition line before executeTool | grep -n 'checkEndpointRepetition\|const result = await executeTool' execute.ts | Lines 760 vs 817 | PASS |
| ENDPOINT_REP_LOOP_THRESHOLD equals 4 | grep 'ENDPOINT_REP_LOOP_THRESHOLD = 4' loop-detector.ts | Match found | PASS |
| Old post-execution block absent | grep 'Semantic endpoint loop detection' execute.ts | No match | PASS |
| ?view=summary in agents route | grep 'view.*summary' server/src/routes/agents.ts | No match | FAIL |
| Fields: hint in truncation | grep 'Fields:' execute.ts (truncation section) | No match | FAIL |
| All tests pass (779+) | pnpm test:run | 779 passed, 1 skipped | PASS |
| TypeScript compiles | pnpm typecheck | All packages pass | PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| BACKOFF-FIX | 14-01 | Raise MAX_RETRIES from 2 to 4, exclude server_restart | SATISFIED | Both constants verified in source, 21 tests pass |
| COS-CONFIG | 14-01 | CoS suppressThinking=true, maxContextTokens=98304 | UNCERTAIN | Live DB change confirmed in SUMMARY; not verifiable without running server |
| ENDPOINT-REP-BLOCK | 14-02 | Move checkEndpointRepetition before executeTool | SATISFIED | Code position verified (line 760 vs 817), blocking message present |
| LOOP-THRESHOLD | 14-02 | Lower endpoint-rep threshold from 5 to 4 | SATISFIED | ENDPOINT_REP_LOOP_THRESHOLD=4 exported and used in both files |
| SUMMARY-API | 14-03 | Add ?view=summary to agents list endpoint | BLOCKED | Plan 03 was planned but not executed (no 14-03-SUMMARY.md exists) |
| STRUCTURED-TRUNCATION | 14-03 | Add field name hints to JSON array truncation | BLOCKED | Plan 03 was planned but not executed |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| None found | - | - | - | - |

No TODOs, placeholders, empty implementations, or stub patterns detected in the modified files.

### Human Verification Required

#### 1. CoS Agent adapterConfig

**Test:** Start dev server (`pnpm dev:server`) and run: `curl -s http://localhost:3100/api/agents/f022cc6f | jq '.adapterConfig | {suppressThinking, maxContextTokens}'`
**Expected:** `{ "suppressThinking": true, "maxContextTokens": 98304 }`
**Why human:** Database was not accessible in the worktree environment during verification. Plan 01 SUMMARY documents the live API patch was applied during execution, but the runtime database state cannot be confirmed programmatically from this context.

#### 2. Overnight failure rate below 10%

**Test:** Let agents run overnight and check the morning review digest.
**Expected:** Fewer than 10% of heartbeat runs fail (target: drop from 37%). CoS creates at least 1 issue for RenAI.
**Why human:** Requires runtime execution over multiple hours. The code changes address the root causes (server_restart false positives, endpoint loops, CoS context overflow) but impact can only be confirmed by observing actual overnight run results.

### Gaps Summary

Two gaps blocking full goal achievement from Plan 03:

**Gap 1 - Missing summary view API (SUMMARY-API):** `server/src/routes/agents.ts` has no `?view=summary` branch. Plan 03 was written and committed as a plan document (`14-03-PLAN.md`) but never executed - there is no `14-03-SUMMARY.md`. The route still returns full agent objects including adapterConfig (~2KB per agent) to all authorized callers. This means CoS continues to receive ~8.6KB payloads when querying agents, which may still hit the 8000-char truncation limit and cause context confusion.

**Gap 2 - Missing truncation field hints (STRUCTURED-TRUNCATION):** The `truncateToolResult` function in `execute.ts` still uses the format `"Showing first N chars of response (M items total)."` without the `Fields: id, name, role, ...` hint. Both JSON array truncation paths (direct array and HTTP-header-prefixed array) are missing the `sampleKeys` extraction.

**Root cause:** Both gaps share the same root cause - Plan 03 was not executed. The two plans that were executed (14-01 and 14-02) are fully implemented and verified. Plan 03 work remains pending.

**Impact assessment:** The Plan 01 and 02 fixes (backoff policy, server_restart exclusion, pre-execution endpoint-rep blocking) are the highest-impact reliability changes and address the primary causes of the 37% failure rate. Plan 03 is a context-reduction optimization for CoS specifically. The overnight failure rate may still improve significantly without Plan 03, but CoS context overflow risk remains unmitigated.

---

_Verified: 2026-03-27T16:32:00Z_
_Verifier: Claude (gsd-verifier)_
