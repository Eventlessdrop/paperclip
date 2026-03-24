---
phase: 07-e2e-testing-and-browser-verification
plan: 03
subsystem: testing
tags: [agent-browser, bash, smoke-test, browser-automation]

requires:
  - phase: 07-01
    provides: Playwright E2E test specs for agent detail flows
  - phase: 07-02
    provides: Playwright E2E smoke spec for critical UI pages

provides:
  - scripts/post-phase-smoke.sh -- bash script using agent-browser CLI to smoke-check localhost:3100 after phase execution
affects:
  - future phase execution (run this after each phase to catch runtime crashes)

tech-stack:
  added: [agent-browser CLI]
  patterns: ["bash smoke script with agent-browser snapshot for pass/fail detection"]

key-files:
  created:
    - scripts/post-phase-smoke.sh
  modified: []

key-decisions:
  - "agent-browser snapshot output grep is the signal mechanism -- no Playwright, no npm deps"
  - "Fetch issuePrefix dynamically via API to avoid hardcoding company prefix"
  - "blank/short snapshot (<100 chars) treated as page render failure"

patterns-established:
  - "Smoke script pattern: check --v agent-browser, curl health, fetch prefix, check_page helper, summary exit code"

requirements-completed:
  - E2ET-06

duration: 5min
completed: 2026-03-24
---

# Phase 7 Plan 03: Post-Phase Browser Smoke Script Summary

**Executable bash smoke script using agent-browser CLI to check dashboard, agents list, and morning review pages at localhost:3100 with page-specific success signals and a pass/fail exit code.**

## Performance

- **Duration:** ~5 min
- **Started:** 2026-03-24T02:46:45Z
- **Completed:** 2026-03-24T02:52:00Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments

- Created `scripts/post-phase-smoke.sh` (executable, 161 lines) that smoke-tests the live Paperclip app
- Script verifies `agent-browser` and server health before proceeding
- Fetches company `issuePrefix` dynamically from the API to construct page URLs
- Checks 3 key pages with page-specific success signals: Dashboard ("Agents Enabled"), Agents list ("New Agent"), Morning Review ("Morning Review"), with a failure signal for morning review ("Failed to load morning review data")
- Detects error boundaries, blank pages, and agent-browser command failures
- Reports per-page PASS/FAIL with color output and exits 0/1 based on overall result

## Task Commits

1. **Task 1: Create post-phase-smoke.sh using agent-browser CLI** - `8584aa76` (feat)

**Plan metadata:** (docs commit below)

## Files Created/Modified

- `scripts/post-phase-smoke.sh` -- Bash smoke script; checks health, fetches prefix, navigates 3 pages with agent-browser, reports pass/fail summary

## Decisions Made

- Used `agent-browser snapshot` output grep as the signal mechanism -- simple, no Playwright dependency, no npm packages
- Fetches `issuePrefix` dynamically from `GET /api/companies` so the script works for any company without hardcoding
- Treats snapshot under 100 characters as a blank/failed render (a crash typically returns an empty or minimal DOM)
- Error boundary detection uses case-insensitive grep on common React error patterns ("Something went wrong", "Error boundary", etc.)

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required. `agent-browser` must be installed (`brew install agent-browser`) and the server must be running at localhost:3100 (`pnpm dev`).

## Next Phase Readiness

- Phase 07 (e2e-testing-and-browser-verification) is complete with all 3 plans executed:
  - 07-01: Agent detail Playwright E2E tests
  - 07-02: Playwright smoke spec for critical UI pages
  - 07-03: Post-phase browser smoke script (this plan)
- Run `bash scripts/post-phase-smoke.sh` after any future phase to verify the live app renders correctly

## Self-Check: PASSED

- `scripts/post-phase-smoke.sh` - in commit 8584aa76 (worktree branch, merged on phase completion)
- `07-03-SUMMARY.md` - present at .planning/phases/07-e2e-testing-and-browser-verification/07-03-SUMMARY.md
- Task commit 8584aa76 - verified via git log
- Docs commit b5282e7b - verified via git log

---
*Phase: 07-e2e-testing-and-browser-verification*
*Completed: 2026-03-24*
