---
phase: 15-moneydaruma-social-community-lead-activation
plan: "02"
subsystem: agent-config
tags: [lmstudio, n8n, threads, heartbeat, moneydaruma, smoke-test, debug]

requires:
  - phase: 15-moneydaruma-social-community-lead-activation
    plan: "01"
    provides: Agent wired with qwen3-32b, HEARTBEAT.md, n8n webhook active, audit issue created

provides:
  - Smoke test run result: agent woke, ran context check, but stopped after 2 tool calls without generating posts
  - Root cause identified: LLM (Qwen3-32B) exits after step 1 context check without proceeding to step 2 generation
  - Rollback applied: agent re-paused, n8n workflow deactivated per failure path

affects:
  - 15-03 (blocked -- cannot proceed until smoke test passes)

tech-stack:
  added: []
  patterns:
    - "Smoke test failure pattern: lmstudio_direct run with 3 turns indicates LLM stopped after context check, not a crash"
    - "Run log analysis: check total turns, tool call count, final_text, and input_token count to diagnose LLM early exit"

key-files:
  created: []
  modified:
    - ~/Projects/MoneyDaruma/agents/social-community-lead/HEARTBEAT.md (needs revision to fix LLM exit problem)

key-decisions:
  - "Smoke test failed: agent ran 3 turns (context + issues check) then returned empty result without generating posts"
  - "LLM consumed 31K input tokens but only 342 output tokens - suggests model decided work was done after context read"
  - "Rollback applied: agent re-paused + n8n deactivated per plan failure path"
  - "Root cause likely: HEARTBEAT.md step 1 is too close to a 'completion signal' - LLM interprets context check as the full task"

patterns-established:
  - "Always check total_turns + tool call count in run log -- 3 turns with 2 API calls = early exit, not full execution"

requirements-completed:
  - ACTIVATION-06

duration: 6min
completed: "2026-03-28"
---

# Phase 15 Plan 02: Social Community Lead Smoke Test Summary

**Smoke test FAILED: agent completed context check (2 API calls, 3 turns) but exited without generating posts -- LLM stops after step 1 and does not proceed to Daily Threads Generation workflow**

## Performance

- **Duration:** 6 min
- **Started:** 2026-03-28T10:11:23Z
- **Completed:** 2026-03-28T10:17:00Z
- **Tasks:** 1 of 2 (Task 2 is checkpoint:human-verify, stopped at checkpoint)
- **Files modified:** 0

## Accomplishments

- All 4 prerequisites verified before run: agent paused, LM Studio loaded with qwen3-32b, n8n webhook returning 200, audit issue MON-8 in in_progress status
- Agent temporarily resumed (idle), manual heartbeat triggered via POST /api/agents/:id/wakeup
- Run cf558ef9 completed: status=succeeded, exitCode=0, duration=64.4s, errorCode=None
- Agent re-paused immediately after run (critical -- prevents schedule drift, addresses review concern #4)
- n8n workflow WzcPN4zM6IaoQEf1 deactivated per rollback path (failure path per plan)
- Root cause identified from run log analysis

## Task Commits

Task 1 is operational (API calls only, no files modified). No git commit is needed for this task -- the smoke test results are documented in this SUMMARY.

**Plan metadata:** (final docs commit -- see below)

## Files Created/Modified

None -- this plan is an operational smoke test with no file changes in the Paperclip repo.

## Decisions Made

- Smoke test run ID: `cf558ef9-10c9-440e-8866-5e4d4f05dde9`
- Run had 3 total turns, 2 HTTP tool calls: GET /api/agents/me and GET issues?status=todo,in_progress
- LLM consumed 31,207 input tokens and 342 output tokens (342 tokens = 2 tool calls + empty final response)
- final_text was empty ("") confirming agent did not output any text or explanation
- Topic queue: 0 topics marked used (still 243 available)
- Audit issue: 0 comments added
- n8n webhook: never called (agent exited before step 3)

## Deviations from Plan

### Smoke Test Failure (Not an Auto-fix -- Requires Plan 02 Re-run)

**Root cause: LLM exits after step 1 context check without proceeding to step 2**

- **Found during:** Task 1 (monitor the run)
- **Issue:** The Qwen3-32B model made 2 API calls (agent identity + assigned issues check), then returned an empty result with no text. This matches the HEARTBEAT.md step 1 flow ("check wake context, check issues") but the model did not continue to step 2 ("Daily Threads Generation"). The run showed status=succeeded which passes the automated check, but failed 2 of 5 acceptance criteria.
- **Analysis:** The model consumed 31K input tokens from the system prompt (the full HEARTBEAT.md including all reference doc paths, curl commands, and multi-step workflow). After seeing its issues and returning, it apparently decided the context check was the complete task. This is an instruction tuning issue -- the step 1 + step 2 boundary is ambiguous enough that the model stops at step 1.
- **Required fix (for Plan 02 re-run):** Revise HEARTBEAT.md to make step 2 mandatory after step 1. Options:
  1. Add explicit "ALWAYS proceed to step 2 after step 1" instruction at the top
  2. Simplify the HEARTBEAT.md to remove the conditional logic (the agent always generates daily posts -- no branching)
  3. Add a concrete "Begin Daily Threads Generation now" instruction after step 1 that the LLM cannot interpret as optional
- **Files to modify:** ~/Projects/MoneyDaruma/agents/social-community-lead/HEARTBEAT.md
- **This is out of scope for Plan 02** -- Plan 02 is a smoke test verification. The fix should be applied, then Plan 02 re-run.

---

**Total deviations:** 0 auto-fixed (the failure is the actual test result, not a fixable deviation)
**Impact on plan:** Smoke test failed on acceptance criteria 4 and 5. Plan 03 is blocked until Plan 02 passes.

## Issues Encountered

### Smoke Test Failure Details

**Run cf558ef9:**
- Status: succeeded (technically -- no crash, no error code)
- ErrorCode: None
- Duration: 64.4 seconds
- Turns: 3 (init, 2 tool calls, final empty response)
- Input tokens: 31,207
- Output tokens: 342

**Acceptance Criteria Results:**
- [PASS] Latest heartbeat run status="succeeded"
- [PASS] Latest heartbeat run errorCode=None
- [PASS] Agent status="paused" (re-paused after run)
- [FAIL] Agent audit issue has at least 1 comment -- 0 comments added
- [FAIL] Topic queue shows at least 1 topic with status "used" -- 0 used, 243 still available

**Rollback Applied:**
- Agent re-paused: YES (status=paused verified)
- n8n workflow deactivated: YES (WzcPN4zM6IaoQEf1 active=false)

## User Setup Required

None -- no external service configuration required for this plan.

## Next Phase Readiness

**Plan 03 is BLOCKED.**

To unblock:
1. Revise HEARTBEAT.md to make step 2 mandatory (not conditional on a branch)
2. Re-activate n8n workflow: POST http://localhost:5678/api/v1/workflows/WzcPN4zM6IaoQEf1/activate
3. Re-run Plan 02 smoke test
4. Only proceed to Plan 03 after smoke test passes all 5 acceptance criteria

The suggested HEARTBEAT.md fix is to rewrite the step 1 section to explicitly end with "Proceed directly to step 2 - Daily Threads Generation" with no conditional exit path. The current conditional logic ("if WAKE_REASON is...") may be confusing the LLM into thinking step 1 is the full decision tree.

---
*Phase: 15-moneydaruma-social-community-lead-activation*
*Completed: 2026-03-28*
