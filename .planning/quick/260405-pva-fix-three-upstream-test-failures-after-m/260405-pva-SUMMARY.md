---
phase: quick
plan: 260405-pva
subsystem: testing
tags: [vitest, jsdom, localStorage, node25, postgres, fk-constraints, test-setup]

requires: []
provides:
  - "UI test suite runs cleanly under Node.js 25 with jsdom environment and localStorage support"
  - "heartbeat-timeout-recovery.test.ts committed and passing with FK-safe teardown"
affects: [ui-testing, server-testing]

tech-stack:
  added: []
  patterns:
    - "test-setup.ts: patch window.localStorage in jsdom environment when Node.js 25 stubs it without .clear()"
    - "afterAll cleanup pattern: delete in FK-safe order before tempDb.cleanup() to handle async service writes"

key-files:
  created:
    - ui/src/test-setup.ts
    - server/src/__tests__/heartbeat-timeout-recovery.test.ts
  modified:
    - ui/vitest.config.ts

key-decisions:
  - "Keep environment: node as UI vitest default; setupFiles patches localStorage only when window exists and .clear() is missing"
  - "Node.js 25 exposes global localStorage without .clear() unless --localstorage-file is set; vitest populateGlobal does not override it (localStorage not in KEYS list)"
  - "afterAll cleanup in heartbeat-timeout-recovery uses .catch(() => {}) to tolerate rows already deleted by afterEach"

requirements-completed: []

duration: 35min
completed: 2026-04-05
---

# Quick Task 260405-pva: Fix Three Upstream Test Failures Summary

**vitest UI test setup patched for Node.js 25 localStorage stub; heartbeat-timeout-recovery test added with FK-safe afterAll teardown**

## Performance

- **Duration:** ~35 min
- **Started:** 2026-04-05T18:35:00Z
- **Completed:** 2026-04-05T19:08:00Z
- **Tasks:** 2
- **Files modified/created:** 3

## Accomplishments

- Fixed `IssueDocumentsSection.test.tsx` and `Routines.test.tsx` localStorage.clear failures caused by Node.js 25's global localStorage stub (no `.clear()` without `--localstorage-file`)
- Added `ui/src/test-setup.ts` that patches `window.localStorage` in jsdom tests where Node.js's stub lacks `.clear()`
- Created and committed `server/src/__tests__/heartbeat-timeout-recovery.test.ts` with FK-safe `afterAll` cleanup preventing `agent_runtime_state_agent_id_agents_id_fk` constraint violation on embedded postgres teardown
- Full test suite: 197 test files, 1064 tests, 0 failures

## Task Commits

1. **Task 1: Fix UI vitest config so jsdom environment annotation works in project mode** - `27e26845` (fix)
2. **Task 2: Fix FK constraint in heartbeat-timeout-recovery test teardown** - `f2af6a99` (fix)

## Files Created/Modified

- `ui/vitest.config.ts` - Added `setupFiles: ["./src/test-setup.ts"]` to wire the localStorage patch
- `ui/src/test-setup.ts` - Patches `window.localStorage` when Node.js 25 shadows jsdom's instance with a stub that lacks `.clear()`
- `server/src/__tests__/heartbeat-timeout-recovery.test.ts` - New test file for Hermes timeout retry recovery; adds FK-safe `afterAll` cleanup before `tempDb.cleanup()`

## Decisions Made

- Kept `environment: "node"` as the UI vitest project default. Switching to `environment: "jsdom"` globally broke `mention-deletion.test.ts` (Sandpack CSS parsing fails in jsdom). The `setupFiles` approach runs the patch only when `window` exists (jsdom environment) and `.clear()` is missing (Node.js 25 stub).
- Node.js 25 adds a global `localStorage` object to `globalThis` but without `--localstorage-file` the object has `undefined` for `.clear()`. vitest's `populateGlobal` only overrides globals listed in its `KEYS` array; `localStorage` is not in that list, so jsdom's fully-functional instance never replaces Node's stub.
- `afterAll` cleanup in the heartbeat test uses `.catch(() => {})` on each delete so it tolerates rows that were already removed by `afterEach`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Root cause was not the environmentMatchGlobs pattern but Node.js 25 localStorage stub**
- **Found during:** Task 1 investigation
- **Issue:** Plan proposed adding `environmentMatchGlobs: [["src/**/*.test.{ts,tsx}", "jsdom"]]` believing the `// @vitest-environment jsdom` annotation was not taking effect. In practice the annotation WAS taking effect (test ran in jsdom) but Node.js 25's global `localStorage` shadowed jsdom's implementation. Additionally, `environmentMatchGlobs` is deprecated in vitest 3.2.4 and applying it to all test files broke `mention-deletion.test.ts` (runs fine in node but fails in jsdom due to Sandpack CSS parsing).
- **Fix:** Kept `environment: "node"` as default and added `setupFiles: ["./src/test-setup.ts"]` which patches `window.localStorage` only in jsdom environments (when `window` is defined). This is narrower and does not affect node-only tests.
- **Files modified:** `ui/vitest.config.ts`, `ui/src/test-setup.ts`
- **Verification:** All 34 UI test files pass including `mention-deletion.test.ts` (2 tests) and `inbox.test.ts` (20 tests, uses node environment with manual localStorage mock)
- **Committed in:** `27e26845`

---

**Total deviations:** 1 auto-fixed (Rule 1 - root cause correction)
**Impact on plan:** Fix is narrower and more correct than the plan's proposed approach. No scope creep.

## Issues Encountered

- `mention-deletion.test.ts` breaks in jsdom environment due to `@codesandbox/sandpack-react` CSS parsing; confirmed by testing with `environment: "jsdom"` globally before reverting to the `setupFiles` approach.
- The `heartbeat-timeout-recovery.test.ts` test does not exist in the worktree (`worktree-agent-aa3e2f62`, upstream master). It was created and fixed in the main project (`local/jason` branch) which has the `shouldAutoRetryTimedOutRun` heartbeat service logic the test exercises.

## Known Stubs

None - all test infrastructure is fully functional.

## Next Phase Readiness

- Test suite is green (197/197 files, 1064/1065 tests, 1 skip)
- Safe to continue development on `local/jason` branch

## Self-Check: PASSED

- FOUND: `ui/vitest.config.ts`
- FOUND: `ui/src/test-setup.ts`
- FOUND: `server/src/__tests__/heartbeat-timeout-recovery.test.ts`
- FOUND commit `27e26845`
- FOUND commit `f2af6a99`

---
*Phase: quick*
*Completed: 2026-04-05*
