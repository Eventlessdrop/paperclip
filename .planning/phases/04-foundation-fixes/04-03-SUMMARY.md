---
phase: 04-foundation-fixes
plan: 03
subsystem: agent-config
tags: [renai, agents, lmstudio, api, maxTurnsPerRun, overnight-validation]

# Dependency graph
requires:
  - phase: 04-01
    provides: ROSTER.md UUID table populated, AGENTS.md and TOOLS.md redundant reads removed
  - phase: 04-02
    provides: HEARTBEAT.md phase markers and CoS issue quality template

provides:
  - All 7 RenAI agents configured with maxTurnsPerRun=50 via Paperclip API
  - Agent turn budget doubled (25 -> 50) to support multi-step workflows
  - Pre-flight context prepared for CEO+CoS overnight validation

affects:
  - 05-worker-enablement
  - CEO and CoS overnight validation runs
  - All future RenAI agent heartbeats

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Safe adapterConfig PATCH pattern: GET current config, merge new field, PATCH full merged object"
    - "maxTurnsPerRun=50 as standard for RenAI agents on Qwen3 32B with 128K context"

key-files:
  created:
    - .planning/phases/04-foundation-fixes/04-03-agent-config-record.md
  modified: []

key-decisions:
  - "maxTurnsPerRun set to 50 (not higher) -- Phase 1 loop protection (3 identical calls, 5 no-progress turns) provides safety ceiling; 50 gives headroom for 8-12 turn workflows without runaway risk"
  - "API-only task -- no instruction files modified in Plan 03, all config changes via PATCH /api/agents/{id}"

patterns-established:
  - "adapterConfig PATCH requires full GET-merge-PATCH cycle -- never PATCH with partial adapterConfig object"
  - "Agent config verification: GET agent and check both maxTurnsPerRun value AND presence of all existing fields"

requirements-completed:
  - CEOR-01
  - CEOR-02
  - COSD-04

# Metrics
duration: 2min
completed: 2026-03-23
---

# Phase 04 Plan 03: maxTurnsPerRun Update and Overnight Validation Summary

**All 7 RenAI agents updated to maxTurnsPerRun=50 via safe API merge pattern; overnight CEO+CoS validation awaiting human execution**

## Performance

- **Duration:** ~2 min (Task 1 complete; Task 2 is human checkpoint)
- **Started:** 2026-03-23T03:12:33Z
- **Completed:** 2026-03-23 (Task 1 only; Task 2 pending overnight run)
- **Tasks:** 1 complete + 1 checkpoint awaiting human verification
- **Files modified:** 1 (planning record)

## Accomplishments

- All 7 RenAI agents patched from maxTurnsPerRun default (25) to 50 via PATCH /api/agents/{id}
- Safe merge pattern applied -- all existing adapterConfig fields preserved for every agent (model, baseUrl, cwd, temperature, maxContextTokens, instructionsFilePath, etc.)
- Verification confirmed: GET /api/agents/{id} returns maxTurnsPerRun=50 for all 7 agents
- Pre-flight context document prepared for CEO+CoS overnight validation

## Task Commits

Each task was committed atomically:

1. **Task 1: Update maxTurnsPerRun to 50 for all 7 agents via API** - `6886ee4d` (chore)
2. **Task 2: Clear agent error states and trigger overnight CEO+CoS validation** - PENDING (checkpoint:human-verify)

## Files Created/Modified

- `.planning/phases/04-foundation-fixes/04-03-agent-config-record.md` - API change record with per-agent results table

## Decisions Made

- Used jq merge pattern `.adapterConfig + {"maxTurnsPerRun": 50}` for safe config update -- preserves all existing fields as a union operation
- Set 50 not higher: loop detection circuit breaker (NO_PROGRESS_THRESHOLD=5, FINGERPRINT_LOOP_THRESHOLD=3) in execute.ts provides safety ceiling. 50 gives sufficient headroom for multi-step workflows (checkout + reads + writes + comments = 8-12 turns typical).

## Deviations from Plan

None - Task 1 executed exactly as written.

## Issues Encountered

None.

## User Setup Required

**Task 2 requires manual actions before overnight run:**

1. Open Paperclip UI at http://localhost:3100
2. Clear error status on CEO, Japanese QA, Content Writer agents (status should become "idle")
3. Clear backoff status on Founding Engineer (so CoS sees it as idle worker)
4. Verify CoS is already "idle" status
5. Confirm CEO and CoS heartbeat schedules are active
6. Optionally trigger one manual heartbeat each for CEO and CoS to verify instruction changes work before overnight
7. Morning review: check CEO posts progress summaries as API comments on "Launch RenAI MVP" issue; check CoS creates structured issues with Context/Task/Acceptance Criteria/Reference Files/Parameters sections

**Pass criteria for Task 2:**
- CEO posts progress summaries as API comments (not assistant text)
- CoS creates at least 1 well-formed structured issue per run when idle workers exist
- No stuck_loop, no_progress, or timeout errors on either CEO or CoS during 8+ hour window

## Next Phase Readiness

- All 7 agents have sufficient turn budget (50) for multi-step workflows
- Phase 04 instruction file surgery (Plans 01-02) is complete -- AGENTS.md, TOOLS.md, HEARTBEAT.md all updated
- Overnight validation (Task 2) is the gate before Phase 05 worker enablement
- After Task 2 passes: Phase 05 can proceed with confidence that CEO/CoS coordination loop is reliable

## Known Stubs

None -- maxTurnsPerRun configuration is fully applied and verified. Task 2 overnight validation outcome is tracked as a human checkpoint, not a code stub.

---
*Phase: 04-foundation-fixes*
*Completed: 2026-03-23 (Task 1 complete; Task 2 awaiting overnight validation)*
