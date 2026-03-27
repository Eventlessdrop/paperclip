---
phase: 11-overnight-runtime-validation
plan: 02
subsystem: infra
tags: [bash, validation, morning-review, api, curl, jq, e2ev]

# Dependency graph
requires:
  - phase: 11-overnight-runtime-validation
    plan: 01
    provides: pre-flight checklist confirming all agents idle and platform ready
  - phase: 10-observability-ui
    provides: morning review API for querying overnight results
provides:
  - Reusable morning validation script checking 3 E2EV criteria via API
  - PASS/FAIL verdict for v2.1 milestone completion
  - Per-agent summary table with run/success/failure/issue counts
  - Failure rate calculation and diagnosis hints
affects: [overnight-validation, v2.1-milestone]

# Tech tracking
tech-stack:
  added: []
  patterns: [bash validation script with ANSI color output and API-driven E2EV checks]

key-files:
  created: [scripts/morning-validation.sh]
  modified: []

key-decisions:
  - "noWorkCount excluded from failure rate denominator and numerator for accurate real-failure percentage"
  - "Content Writer passes RVAL-02 check on either issuesCompleted > 0 OR successCount > 0 (either proves pipeline activity)"
  - "Diagnosis hints categorize failures into platform bug vs agent instruction issue per D-11"

patterns-established:
  - "Morning validation pattern: 3-criterion script with PASS/FAIL and MILESTONE COMPLETE verdict"
  - "Failure diagnosis: zero runs = platform, high fail rate = platform, low activity = agent instructions"

requirements-completed: [RVAL-01, RVAL-02, RVAL-03]

# Metrics
duration: 4min
completed: 2026-03-27
---

# Phase 11 Plan 02: Morning Validation Summary

**Reusable bash script checking 3 E2EV criteria (CoS delegation, content pipeline, activity breadth) via morning review and issues APIs with MILESTONE COMPLETE verdict**

## Performance

- **Duration:** 4 min
- **Started:** 2026-03-27T04:38:27Z
- **Completed:** 2026-03-27T04:42:51Z
- **Tasks:** 2
- **Files modified:** 1

## Accomplishments
- Created `scripts/morning-validation.sh` with 3 E2EV checks: RVAL-01 (CoS + worker), RVAL-02 (CMO->CW->QA pipeline), RVAL-03 (meaningful activity)
- Per-agent summary table with color-coded status (green for successes, red for failures, dim for inactive)
- Bonus failure rate calculation excluding no_work runs from both numerator and denominator
- Diagnosis section categorizes failures into platform issues vs agent instruction issues per D-11
- Dry-run confirmed: script runs cleanly against live server, RVAL-03 passes (5 agents with successes), RVAL-01 and RVAL-02 correctly report FAIL (CoS and CMO have 0 issues created)

## Task Commits

Each task was committed atomically:

1. **Task 1: Create morning validation script** - `de7b7e6e` (feat)
2. **Task 2: Dry-run morning validation** - No code changes (validation-only run, script worked correctly)

## Files Created/Modified
- `scripts/morning-validation.sh` - Executable morning validation checking 3 E2EV criteria, bonus failure rate, per-agent table, and MILESTONE COMPLETE verdict

## Decisions Made
- Excluded `noWorkCount` from failure rate calculation (both numerator and denominator) since no_work is expected behavior, not a real failure
- Content Writer RVAL-02 check accepts either `issuesCompleted > 0` or `successCount > 0` -- either proves the pipeline stage was active
- Diagnosis hints per D-11: categorize failures as platform bug (no runs or high failure rate) vs agent instruction issue (agents ran but criteria unmet)

## Deviations from Plan

None -- plan executed exactly as written.

## Issues Encountered
- Dry-run shows RVAL-01 and RVAL-02 failing because CoS created 0 issues and CMO created 0 issues in the 10-hour window. This is expected -- the overnight run has not happened yet with the full Phase 8/10/12 fixes deployed. The script correctly identifies these gaps and provides diagnosis hints.
- Failure rate at 44.4% during dry-run window -- expected to improve during a clean overnight run with all scheduling fixes deployed.

## User Setup Required
None -- no external service configuration required.

## Next Phase Readiness
- Morning validation script ready at `scripts/morning-validation.sh`
- Run after overnight to determine v2.1 milestone completion
- All 3 E2EV criteria must pass in a single run per D-10
- If criteria fail, diagnosis hints guide whether to fix platform code or agent instructions

## Self-Check: PASSED

- FOUND: scripts/morning-validation.sh (executable)
- FOUND: commit de7b7e6e
- FOUND: 11-02-SUMMARY.md

---
*Phase: 11-overnight-runtime-validation*
*Completed: 2026-03-27*
