---
phase: 14-agent-reliability-ii-crash-recovery-loop-hardening-and-cos-pipeline-fix
plan: 01
subsystem: api
tags: [agent-health, backoff, cos, lmstudio, heartbeat]

# Dependency graph
requires:
  - phase: 13-upstream-merge
    provides: agent_health_state table and migration in place
provides:
  - MAX_RETRIES=4 (permanent gate fires on 5th failure, was 3rd)
  - server_restart in CLEAN_EXIT_CODES (infrastructure restarts don't count)
  - CoS agent suppressThinking=true and maxContextTokens=98304 (live DB)
affects:
  - heartbeat engine dispatch (uses getBackoffGate and recordRunOutcome)
  - CoS agent runtime behavior (thinking mode off, smaller context window)
  - morning review failure rate metrics (server_restart excluded from real failures)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "TDD: write failing tests first, commit RED, then implement GREEN"
    - "Clean exit codes exclude infrastructure events from agent failure counter"

key-files:
  created: []
  modified:
    - server/src/services/agent-health-state.ts
    - server/src/services/agent-health-state.test.ts

key-decisions:
  - "MAX_RETRIES raised from 2 to 4 -- agents survive 4 consecutive non-clean failures before permanent gate"
  - "server_restart added to CLEAN_EXIT_CODES -- tsx watch restarts during dev never permanently gate agents"
  - "CoS suppressThinking set to true -- eliminates invisible Qwen3 thinking token overhead in LM Studio"
  - "CoS maxContextTokens set to 98304 (96K) -- context_budget_abort fires at ~93K before LM Studio memory pressure"

patterns-established:
  - "Backoff policy constants (MAX_RETRIES, CLEAN_EXIT_CODES) are the single source of truth for gate thresholds"
  - "adapterConfig PATCH: always GET full config, merge changes, PATCH merged result (never partial)"

requirements-completed: [BACKOFF-FIX, COS-CONFIG]

# Metrics
duration: 5min
completed: 2026-03-28
---

# Phase 14 Plan 01: Backoff Policy and CoS Config Fix Summary

**Backoff permanent gate raised from 3rd to 5th failure (MAX_RETRIES=4), server_restart excluded from failure counter, and CoS agent config updated with suppressThinking=true and maxContextTokens=98304 to unblock the RenAI pipeline**

## Performance

- **Duration:** 5 min
- **Started:** 2026-03-28T07:11:30Z
- **Completed:** 2026-03-28T07:16:14Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Changed MAX_RETRIES from 2 to 4 -- agents now survive 4 consecutive failures before permanent lockout (was 3rd failure)
- Added server_restart to CLEAN_EXIT_CODES -- tsx watch restarts during dev no longer permanently gate agents
- Patched CoS agent adapterConfig live via API: suppressThinking=true (eliminates Qwen3 thinking token overhead), maxContextTokens=98304 (context abort fires at ~93K before LM Studio memory pressure)
- All 21 tests pass including 3 new tests (TDD RED -> GREEN cycle completed)

## Task Commits

Each task was committed atomically:

1. **Task 1 (RED): Add failing tests for new backoff behavior** - `88e36868` (test)
2. **Task 1 (GREEN): Fix backoff policy -- MAX_RETRIES=4 and server_restart as clean exit** - `7110070d` (feat)
3. **Task 2: CoS adapterConfig patched via live API** - no source commit (live DB change, no files modified)

_Note: Task 1 used TDD with separate RED and GREEN commits. Task 2 is a runtime database change with no source files modified._

## Files Created/Modified
- `server/src/services/agent-health-state.ts` - MAX_RETRIES changed 2->4, server_restart added to CLEAN_EXIT_CODES, comments updated
- `server/src/services/agent-health-state.test.ts` - Updated MAX_RETRIES constant test, added server_restart clean exit test, updated third failure test to expect maxRetriesExceeded=0 (not permanent gate), added fifth failure test

## Decisions Made
- MAX_RETRIES=4 means 5 consecutive non-clean failures to trigger permanent gate (was 2, meaning 3 failures). The increased headroom accommodates transient LM Studio issues without permanently locking out agents.
- server_restart is now a clean exit like no_work -- tsx watch restarts during dev were causing 100% of overnight server_restart failures; these are infrastructure events, not agent bugs.
- CoS maxContextTokens=98304 (96K) rather than 65536 (64K) to preserve enough headroom for CoS multi-turn planning while still aborting before LM Studio's 128K physical limit.
- suppressThinking=true clears the CoS-specific override of the lmstudio_direct default (which is already true). Debug evidence confirmed CoS had explicit suppressThinking=false generating invisible thinking tokens.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
- The `/api/agents/{id}/clear-backoff` endpoint does not exist (route not found). However, CoS agent status showed "idle" with no active backoff state, so no manual clearance was needed.

## User Setup Required

None - no external service configuration required. CoS adapterConfig was patched live via the running dev server API.

## Next Phase Readiness
- Backoff fix is live: CoS can now run overnight without being permanently gated by server_restart events
- CoS config fix is live: thinking mode suppressed, context window reduced to 96K
- Phase 14-02 can proceed: endpoint repetition blocking (moving checkEndpointRepetition before executeTool)

---
*Phase: 14-agent-reliability-ii-crash-recovery-loop-hardening-and-cos-pipeline-fix*
*Completed: 2026-03-28*
