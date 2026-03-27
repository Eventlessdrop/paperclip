---
phase: 12-agent-reliability-hardening
plan: 01
subsystem: adapter
tags: [lmstudio-direct, env-vars, shell-expansion, prompt-engineering, regex]

# Dependency graph
requires:
  - phase: 08-scheduling-stale-issue-fixes
    provides: loop detector and heartbeat stability
provides:
  - expandPaperclipEnvVars() function for PAPERCLIP_* env var pre-expansion in run_command
  - Flipped http_request tool description steering agents toward http_request
  - API Call Best Practice section in prompt-builder tool usage preamble
affects: [12-02-agent-reliability-hardening, agent-heartbeat-execution]

# Tech tracking
tech-stack:
  added: []
  patterns: [PAPERCLIP-only env var expansion via regex filter, prompt-level tool steering]

key-files:
  created:
    - packages/adapters/lmstudio-direct/src/server/expand-env.test.ts
  modified:
    - packages/adapters/lmstudio-direct/src/server/tools.ts
    - packages/adapters/lmstudio-direct/src/server/prompt-builder.ts

key-decisions:
  - "PAPERCLIP-only regex filter -- expand only PAPERCLIP_* vars, not $HOME or $PATH, to avoid breaking shell commands"
  - "Return original match (not empty string) when env var missing from extraEnv -- safer fallback"
  - "Soft steer via prompt + tool description -- not a hard block on curl usage"

patterns-established:
  - "expandPaperclipEnvVars: pre-expand PAPERCLIP_* vars before sh -c to eliminate quoting sensitivity"

requirements-completed: [RELY-01, RELY-04]

# Metrics
duration: 5min
completed: 2026-03-27
---

# Phase 12 Plan 01: Env Var Pre-Expansion and http_request Steering Summary

**Pre-expand PAPERCLIP_* env vars in run_command before sh -c and steer agents toward http_request for API calls**

## Performance

- **Duration:** 5 min
- **Started:** 2026-03-27T03:05:50Z
- **Completed:** 2026-03-27T03:11:01Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- Eliminated the 30% quoting failure rate where Qwen3 32B uses single quotes around $PAPERCLIP_API_URL -- all three quoting failure modes (single-quoted URL, single-quoted header, unquoted &) neutralized
- Flipped http_request tool description from "prefer run_command with curl" to "prefer http_request over run_command"
- Added API Call Best Practice section to prompt-builder between Error Handling and Heartbeat Procedure
- 9 unit tests covering bare, braced, single-quoted, multi-var, non-PAPERCLIP passthrough, and undefined env

## Task Commits

Each task was committed atomically:

1. **Task 1 (RED): Failing tests for expandPaperclipEnvVars** - `e196bff2` (test)
2. **Task 1 (GREEN): Implement expandPaperclipEnvVars + execRunCommand integration + http_request description flip** - `a23a9305` (feat)
3. **Task 2: Add API Call Best Practice section to prompt-builder** - `2ca42e9c` (feat)

_Note: Task 1 used TDD with separate RED/GREEN commits._

## Files Created/Modified
- `packages/adapters/lmstudio-direct/src/server/expand-env.test.ts` - 9 unit tests for expandPaperclipEnvVars
- `packages/adapters/lmstudio-direct/src/server/tools.ts` - New expandPaperclipEnvVars(), execRunCommand integration, http_request description flip
- `packages/adapters/lmstudio-direct/src/server/prompt-builder.ts` - API Call Best Practice section in tool usage preamble

## Decisions Made
- Used regex `(PAPERCLIP_[A-Za-z0-9_]*)` with greedy matching -- longest match wins, so `$PAPERCLIP_API_URL` won't partially match as `$PAPERCLIP_API`
- Return original match text (not empty string) when var not found in env -- safer than silently dropping unknown vars
- extraEnv still passed to spawn() for backward compatibility -- expansion is additive, not a replacement
- Prompt steer is soft (recommendation, not enforcement) -- curl via run_command now works correctly anyway

## Deviations from Plan

None -- plan executed exactly as written.

## Known Stubs

None -- all functionality is fully wired.

## Issues Encountered
None

## User Setup Required
None -- no external service configuration required.

## Next Phase Readiness
- RELY-01 and RELY-04 complete
- RELY-02 (tool result truncation) and RELY-03 (duplicate call blocking) remain for Plan 02
- Agents can be run immediately with env var expansion active

---
## Self-Check: PASSED

All 4 files verified present. All 3 commits verified in git log.

---
*Phase: 12-agent-reliability-hardening*
*Completed: 2026-03-27*
