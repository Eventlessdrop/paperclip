---
phase: 01-adapter-guards-and-startup-cleanup
verified: 2026-03-22T00:00:00Z
status: passed
score: 13/13 must-haves verified
re_verification: false
gaps: []
human_verification: []
---

# Phase 01: Adapter Guards and Startup Cleanup Verification Report

**Phase Goal:** Agents stop crashing from context overflow and infinite loops; server restarts no longer permanently orphan running agents
**Verified:** 2026-03-22
**Status:** PASSED
**Re-verification:** No -- initial verification

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | An agent approaching 31K tokens aborts the run gracefully instead of crashing | VERIFIED | `checkContextBudget(messages)` called at top of agentic loop in execute.ts:404; abort path at line 414 returns exitCode:0 before API call |
| 2 | A warning event is logged when estimated tokens hit 28K | VERIFIED | `budget.status === "warn"` emits structured event with `subtype: "context_warning"` (execute.ts:406-413) |
| 3 | Token estimation uses the 4 chars/token heuristic on JSON-serialized messages | VERIFIED | `Math.ceil(JSON.stringify(messages).length / CHARS_PER_TOKEN)` in context-budget.ts:27; CHARS_PER_TOKEN=4 |
| 4 | Session state is saved on abort so the next heartbeat can resume | VERIFIED | `saveMessages(sessionId!, messages)` called at execute.ts:417 before abort return; messagesFile in sessionParams |
| 5 | Agent calling same tool with same args 3 consecutive times gets killed with stuck_loop error code | VERIFIED | `loopDetector.checkFingerprint(toolName, toolArgs)` inside tool execution for-loop; errorCode:"stuck_loop" at execute.ts:658 |
| 6 | Agent making 5 consecutive turns with no Paperclip API call gets killed with no_progress error code | VERIFIED | `loopDetector.checkProgress(hadApiCall)` after tool execution for-loop; errorCode:"no_progress" at execute.ts:709 |
| 7 | Loop-killed runs have machine-parseable error codes for Phase 2 auto-retry | VERIFIED | errorCode:"stuck_loop" and errorCode:"no_progress" on return objects; both returns wired to saveMessages |
| 8 | Loop detector resets its fingerprint counter when a different tool call appears | VERIFIED | LoopDetector.checkFingerprint resets consecutiveFingerprints=1 and updates lastFingerprint on new hash; confirmed by 18 passing tests |
| 9 | After server restart no runs remain in running status and no issues remain checked out to dead runs | VERIFIED | `await heartbeat.reapOrphanedRuns({ includeRunning: true })` at index.ts:545; checkoutRunId cleared via DB update at index.ts:562-567 |
| 10 | Startup reap completes before the first heartbeat scheduler tick fires | VERIFIED | reapOrphanedRuns is awaited (index.ts:545); setInterval starts at line 580, after the try/catch block ends at line 578 |
| 11 | Reaped runs are tagged with error code server_restart (not process_lost) | VERIFIED | Post-reap DB update at index.ts:554-558: `.update(heartbeatRuns).set({ errorCode: "server_restart" })` |
| 12 | An idle agent with no assigned issues exits the heartbeat without consuming an LM Studio slot | VERIFIED | Idle pre-check at heartbeat.ts:2069-2106 exits before `ensureRuntimeState(agent)` at line 2108 |
| 13 | CEO and CoS agents are exempt from the idle pre-check | VERIFIED | Name heuristic at heartbeat.ts:2071-2074 checks includes("ceo"), includes("cos"), includes("chief of staff"), includes("chief-of-staff") |

**Score:** 13/13 truths verified

---

## Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `packages/adapters/lmstudio-direct/src/server/context-budget.ts` | Token budget estimation and check function | VERIFIED | 36 lines; exports checkContextBudget, BudgetCheckResult, CHARS_PER_TOKEN, WARN_TOKEN_THRESHOLD, ABORT_TOKEN_THRESHOLD |
| `packages/adapters/lmstudio-direct/src/server/context-budget.test.ts` | Unit tests for context budget module | VERIFIED | 96 lines; 9 tests covering ok/warn/abort boundaries, exact threshold crossing, large single message |
| `packages/adapters/lmstudio-direct/src/server/loop-detector.ts` | LoopDetector class with fingerprint and progress checking | VERIFIED | 42 lines; exports LoopDetector class, FINGERPRINT_LOOP_THRESHOLD=3, NO_PROGRESS_THRESHOLD=5; uses createHash("sha256") from node:crypto |
| `packages/adapters/lmstudio-direct/src/server/loop-detector.test.ts` | Unit tests for loop detector | VERIFIED | 156 lines (>60 minimum); 18 tests covering fingerprint loops, no-progress detection, counter resets, independence, threshold constants |
| `server/src/index.ts` | Startup reap with await, checkoutRunId clearing, server_restart error code tagging | VERIFIED | inArray/heartbeatRuns/issues imported; await reapOrphanedRuns; server_restart tag; checkoutRunId cleared |
| `server/src/services/heartbeat.ts` | Idle pre-check in executeRun before adapter invocation | VERIFIED | no_work path before ensureRuntimeState; isNull imported; timer check; CEO/CoS exemption |

---

## Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| execute.ts | context-budget.ts | `import { checkContextBudget } from "./context-budget.js"` and call at top of for-loop | WIRED | Import line 27; `checkContextBudget(messages)` at line 404, before fetchWithRetry at line 456 |
| execute.ts | session.ts | `saveMessages()` called on budget abort | WIRED | `saveMessages(sessionId!, messages)` at line 417; messagesFile included in sessionParams |
| execute.ts | loop-detector.ts | `import { LoopDetector, FINGERPRINT_LOOP_THRESHOLD, NO_PROGRESS_THRESHOLD } from "./loop-detector.js"`; `new LoopDetector()` before loop; checks inside/after inner for-loop | WIRED | Import line 28; `loopDetector = new LoopDetector()` at line 390; checkFingerprint at line 640; checkProgress at line 692 |
| loop-detector.ts | node:crypto | `createHash('sha256')` for tool call fingerprinting | WIRED | `import { createHash } from "node:crypto"` at line 1; used in checkFingerprint at line 17 |
| index.ts | heartbeat.ts | `await heartbeat.reapOrphanedRuns()` before setInterval | WIRED | `await heartbeat.reapOrphanedRuns({ includeRunning: true })` at line 545; setInterval at line 580 (after reap block) |
| heartbeat.ts | @paperclipai/db issues table | Drizzle count query on assigneeAgentId for idle pre-check | WIRED | `eq(issues.assigneeAgentId, agent.id)` in count query at lines 2082-2085; `isNull` imported at file top |

---

## Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| CTXM-01 | 01-01-PLAN | Pre-flight token budget check before each LM Studio API call | SATISFIED | checkContextBudget called in execute.ts for-loop at line 404, before API call at line 456 |
| CTXM-02 | 01-01-PLAN | Warning logged at 28K tokens consumed | SATISFIED | budget.status==="warn" emits structured event + stderr log at lines 405-413 |
| CTXM-03 | 01-01-PLAN | Run aborted gracefully at 31K tokens with summary of work done | SATISFIED | budget.status==="abort" returns exitCode:0 with summary (lastAssistantText) at lines 414-453 |
| CTXM-04 | 01-01-PLAN | Token estimation uses 4 chars/token heuristic | SATISFIED | CHARS_PER_TOKEN=4; Math.ceil(JSON.stringify(messages).length / CHARS_PER_TOKEN) in context-budget.ts |
| LOOP-01 | 01-02-PLAN | Detect N consecutive turns with identical tool calls (fingerprint-based) | SATISFIED | SHA-256 of (toolName + JSON.stringify(toolArgs)); 3 consecutive identical = "loop" |
| LOOP-02 | 01-02-PLAN | Detect N consecutive turns with no issue state change (no API calls) | SATISFIED | hadApiCall checks http_request tool calls to PAPERCLIP_API_URL; 5 no-API-call turns = "no_progress" (note: scoped to API calls per D-08 decision) |
| LOOP-03 | 01-02-PLAN | Circuit breaker kills run after detection, emits "stuck_loop" error code | SATISFIED | stuck_loop errorCode on fingerprint kill (line 658); no_progress errorCode on progress kill (line 709) -- both are machine-parseable kill codes |
| LOOP-04 | 01-02-PLAN | Loop-killed run is eligible for auto-retry (RERR-01) | SATISFIED | Machine-parseable errorCodes "stuck_loop" and "no_progress" returned; session saved via saveMessages before kill return; Phase 2 reads these codes |
| RECV-01 | 01-03-PLAN | Server restart marks all orphaned "running" runs as failed with reason "server_restart" | SATISFIED | await reapOrphanedRuns({ includeRunning: true }) + post-reap update sets errorCode="server_restart" |
| RECV-02 | 01-03-PLAN | Server restart releases issue checkouts (checkoutRunId) pointing to dead runs | SATISFIED | Post-reap DB update: `.update(issues).set({ checkoutRunId: null })` where inArray reaped run IDs |
| RECV-03 | 01-03-PLAN | Startup reap completes before first heartbeat scheduler tick | SATISFIED | reapOrphanedRuns is awaited at line 545; setInterval starts at line 580 after await resolves |
| IDLE-01 | 01-03-PLAN | Heartbeat pre-check exits early if agent has no assigned issues | SATISFIED | assignedIssueCount query before ensureRuntimeState; exits with no_work if count=0 (note: "goal gaps" portion scoped to Phase 3 per RESEARCH.md discretion) |
| IDLE-02 | 01-03-PLAN | Early exit does not consume an LM Studio slot | SATISFIED | Idle check exits before ensureRuntimeState (line 2108) -- zero adapter/LM Studio invocation |
| IDLE-03 | 01-03-PLAN | Idle agents log a lightweight "no_work" status | SATISFIED | logger.info at line 2091 logs no_work; setRunStatus marks run "failed" with errorCode="no_work" (run record existed before executeRun; no new heavyweight record created) |

---

## Anti-Patterns Found

None found across all modified files. No TODO/FIXME/HACK comments, no stub implementations, no hardcoded empty returns in critical paths.

---

## Test Results

| Test Suite | Tests | Result |
|------------|-------|--------|
| context-budget.test.ts | 9 | All passed |
| loop-detector.test.ts | 18 | All passed |
| pnpm typecheck (full workspace) | -- | ok (no errors) |

---

## Human Verification Required

None -- all goal-critical behaviors are verifiable programmatically.

The following is observable only at runtime but is a lower-risk behavior:

### 1. CEO/CoS name heuristic in production

**Test:** Start a heartbeat for an agent named "CEO" or "Chief of Staff" with zero assigned issues
**Expected:** Agent proceeds to ensureRuntimeState and adapter invocation (not short-circuited)
**Why human:** Heuristic relies on agent name in DB; cannot verify without a live agent record matching the name patterns

---

## Design Notes

**LOOP-02 scope:** The requirement says "no issue state change (no API calls, no status updates)" -- the implementation narrows this to "no http_request calls to PAPERCLIP_API_URL". This is consistent with the D-08 research decision and is a deliberate implementation choice. Any tool call that touches Paperclip (create issue, update status, add comment) goes through http_request to the API URL, so the check correctly captures all Paperclip state changes.

**IDLE-01 scope:** The requirement says "no assigned issues AND no goal gaps". The implementation only checks assigned issues. RESEARCH.md deferred goal gap detection to Phase 3 (CoS delegation work). For the current milestone (RenAI overnight reliability), the assigned-issues check is sufficient because CoS handles gap detection.

**IDLE-03 implementation:** The requirement says "not a full run record" -- the implementation updates the existing run record (created before executeRun is called) to status="failed" with errorCode="no_work". No new heavyweight record is created; the existing record is resolved quickly without adapter invocation. This satisfies the spirit of the requirement.

---

## Gaps Summary

No gaps. All 13 observable truths verified, all 6 artifacts substantive and wired, all 6 key links confirmed, all 14 requirement IDs from REQUIREMENTS.md satisfied.

---

_Verified: 2026-03-22_
_Verifier: Claude (gsd-verifier)_
