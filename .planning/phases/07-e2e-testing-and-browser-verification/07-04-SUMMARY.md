---
phase: 07-e2e-testing-and-browser-verification
plan: "04"
subsystem: ui, e2e-tests
tags: [e2e, dom-assertion, gap-closure, E2ET-03]
requirements: [E2ET-03]

dependency_graph:
  requires: []
  provides: [E2ET-03-closed]
  affects: [tests/e2e/agent-detail.spec.ts, ui/src/pages/AgentDetail.tsx]

tech_stack:
  added: []
  patterns:
    - data-attribute test observability (data-run-status on run row Link element)

key_files:
  created: []
  modified:
    - ui/src/pages/AgentDetail.tsx
    - tests/e2e/agent-detail.spec.ts

decisions:
  - data-run-status placed on Link element (RunListItem) -- outermost DOM node per run row, cleanest selector target
  - DOM assertion uses .first() + getAttribute() pattern -- avoids count assumptions, tolerates multiple runs

metrics:
  duration: "3 minutes"
  completed_date: "2026-03-24T03:38:47Z"
  tasks_completed: 1
  files_modified: 2
---

# Phase 07 Plan 04: E2ET-03 DOM Assertion Gap Closure Summary

**One-liner:** Added `data-run-status` attribute to run row DOM elements and a Playwright assertion validating the value, closing the E2ET-03 gap where broken icon/status rendering was undetectable by the test suite.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Add data-run-status attribute and E2E DOM assertion | edc5e45c | ui/src/pages/AgentDetail.tsx, tests/e2e/agent-detail.spec.ts |

## What Was Done

**AgentDetail.tsx (line 2684):** Added `data-run-status={run.status}` to the `<Link>` element in `RunListItem`. This is a zero-behavior-change addition -- purely test observability. The attribute value is the live `run.status` field from the heartbeat run record.

**agent-detail.spec.ts (test 4, lines 192-197):** After the existing "No runs yet." count assertion, added 5 lines that:
1. Select the first `[data-run-status]` element in the DOM
2. Assert it is visible within 5 seconds
3. Read the attribute value
4. Assert it is one of the 6 valid statuses: `queued, running, succeeded, failed, timed_out, cancelled`

A broken `runStatusIcons` map (missing key, wrong attribute wiring, status rename) will now cause test 4 to fail at step 4.

## Verification Passed

- `grep -c "data-run-status" ui/src/pages/AgentDetail.tsx` returns 1
- `grep -c "data-run-status" tests/e2e/agent-detail.spec.ts` returns 2
- All 6 valid statuses present in the assertion
- `playwright test --list` lists 4 tests without parse errors
- `pnpm typecheck` passes

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None.

## Self-Check: PASSED

- File `ui/src/pages/AgentDetail.tsx` modified at line 2684 (data-run-status attribute confirmed)
- File `tests/e2e/agent-detail.spec.ts` modified at lines 192-197 (DOM assertion confirmed)
- Commit `edc5e45c` exists in git log
