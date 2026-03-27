---
phase: 13-upstream-merge
plan: 02
subsystem: database
tags: [drizzle, migration, tests, post-merge, recovery]

# Dependency graph
requires:
  - phase: 13-upstream-merge
    plan: 01
    provides: "214 upstream commits merged into local/jason"
provides:
  - "Migration 0046 regenerated for agent_health_state only (agent_learnings/platform_settings in earlier migrations)"
  - "All 146 test files passing (767 tests green) after 4 post-merge test fixes"
  - "Server boots successfully at port 3101 with all migrations applied"
affects: [14-agent-reliability-ii]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Drizzle thenable protocol: db query chain .then() must call onFulfilled directly, not via mockResolvedValue"
    - "CLI formatEnvValue: paths with only safe chars [A-Za-z0-9_./:@-] are written unquoted in .env files"
    - "Post-merge migration delta: drizzle-kit computes 0046 delta from upstream's 0045 snapshot -- tables already in earlier migrations must be excluded from 0046"

key-files:
  created:
    - packages/db/src/migrations/0046_lush_frog_thor.sql
    - packages/db/src/migrations/meta/0046_snapshot.json
  modified:
    - packages/db/src/migrations/meta/_journal.json
    - packages/db/src/migrations/meta/0044_snapshot.json
    - server/src/__tests__/heartbeat-process-recovery.test.ts
    - server/src/__tests__/workspace-runtime.test.ts
    - server/src/__tests__/agent-permissions-routes.test.ts
    - ui/src/pages/InstancePlatformSettings.tsx

key-decisions:
  - "Migration 0046 contains only agent_health_state -- agent_learnings is in 0031, platform_settings in 0028; regenerating both would cause double-apply errors"
  - "Snapshot chain collision fixed by updating 0044 prevId from c49c6ac1 (our 0041 id) to 249dd74c (our 0043 id)"
  - "Test fixes are Rule 1 auto-fixes: tests were written for upstream code but local extensions changed behavior"

patterns-established:
  - "After upstream merge: drizzle-kit generate computes delta from upstream's latest snapshot. Check that tables already in earlier local migrations are not re-included in the new migration."
  - "Vitest db stubs: use proper thenable protocol -- fn that calls Promise.resolve(value).then(onFulfilled) -- not mockResolvedValue which ignores callback args"

requirements-completed: []

# Metrics
duration: 41min
completed: 2026-03-27
---

# Phase 13 Plan 02: Post-Merge Recovery Summary

**Migration 0046 regenerated for agent_health_state, 4 post-merge test failures fixed, full platform verified: 146 test files green, server boots clean**

## Performance

- **Duration:** ~41 min
- **Started:** 2026-03-27T22:40Z
- **Completed:** 2026-03-27T23:29Z
- **Tasks:** 2 automated + 1 pending human verify
- **Files modified:** 9

## Accomplishments

- Fixed drizzle-kit snapshot chain collision: upstream's 0044_snapshot.json had `prevId` pointing to our 0041's id. Updated to point to 0043's id, making the chain linear (0041 -> 0042 -> 0043 -> 0044 -> 0045 -> 0046).
- Generated migration 0046 (`0046_lush_frog_thor.sql`) containing only `agent_health_state` table creation. `agent_learnings` was already in migration 0031 and `platform_settings` was in migration 0028 -- including them in 0046 caused double-apply errors.
- Fixed 4 post-merge test failures across 3 test files (all Rule 1 auto-fixes).
- Full test suite: 146 test files, 767 tests passing, 1 skipped (embedded-postgres unsupported skips).
- Server boots successfully: "Server listening on 127.0.0.1:3101", "Migrations already applied".
- All key integrations verified: shouldSkipAgentEnqueue, LoopDetector class, prepareOpenCodeRuntimeConfig, issueInboxArchives.

## Task Commits

1. **Task 1: Install dependencies, regenerate migration, apply migrations** - `e19d3348` (chore)
2. **Task 2: Post-merge test fixes and verification** - `79e52283` (fix)
3. **Task 3: Human verification** - pending

## Deviations from Plan

### Auto-fixed Issues (Rule 1)

**1. [Rule 1 - Bug] Migration 0046 contained agent_learnings and platform_settings causing double-apply errors**
- **Found during:** Task 1
- **Issue:** `pnpm db:generate` computed delta from upstream's 0045 snapshot which had no knowledge of our earlier migrations (0031, 0028). Result: 0046 included agent_learnings and platform_settings that already existed in the DB.
- **Fix:** Rewrote 0046 to contain only `agent_health_state` -- the only table truly new at idx 46. Added `IF NOT EXISTS` guards for safety.
- **Files modified:** `packages/db/src/migrations/0046_lush_frog_thor.sql`
- **Commit:** `e19d3348`

**2. [Rule 1 - Bug] Snapshot chain fork collision blocked drizzle-kit generate**
- **Found during:** Task 1
- **Issue:** Upstream's `0044_snapshot.json` had `prevId = c49c6ac1` (our 0041's snapshot id). Our `0042_snapshot.json` also pointed to that same prevId. Two snapshots pointing to same parent = collision error.
- **Fix:** Updated `0044_snapshot.json` prevId from `c49c6ac1` to `249dd74c` (our 0043's id), creating a linear chain.
- **Files modified:** `packages/db/src/migrations/meta/0044_snapshot.json`
- **Commit:** `e19d3348`

**3. [Rule 1 - Bug] heartbeat-process-recovery tests failing: reapOrphanedRuns() with no args missed running status**
- **Found during:** Task 2
- **Issue:** Tests seed runs with `status: "running"` (default fixture). Our local `reapOrphanedRuns` added `includeRunning: false` as default (local extension changed default from upstream). Production code always calls `{ includeRunning: true }`.
- **Fix:** Added `{ includeRunning: true }` to all 3 `reapOrphanedRuns()` calls in the test.
- **Files modified:** `server/src/__tests__/heartbeat-process-recovery.test.ts`
- **Commit:** `79e52283`

**4. [Rule 1 - Bug] workspace-runtime test: env value quoting expectation mismatch**
- **Found during:** Task 2
- **Issue:** Test used `JSON.stringify(path)` to expect quoted values like `PAPERCLIP_HOME="/var/..."`. But the CLI's `formatEnvValue` only adds quotes for values with special characters -- plain paths are written unquoted.
- **Fix:** Changed test assertions from `JSON.stringify(value)` to `value` directly for path/id assertions.
- **Files modified:** `server/src/__tests__/workspace-runtime.test.ts`
- **Commit:** `79e52283`

**5. [Rule 1 - Bug] agent-permissions-routes tests timing out: db stub thenable protocol broken**
- **Found during:** Task 2
- **Issue:** Phase 10 added `queuedRunCount` query to `buildAgentDetail` via `db.select(...).from(heartbeatRuns).where(...)`. The test's db stub used `then: vi.fn().mockResolvedValue([...])` which ignores the callback args passed to `.then()` and returns a new Promise -- so the original `await` never resolves. Tests timed out at 5000ms.
- **Fix:** Replaced mock's `then` with a proper thenable: `(onFulfilled, onRejected) => Promise.resolve([{ count: 0 }]).then(onFulfilled, onRejected)`.
- **Files modified:** `server/src/__tests__/agent-permissions-routes.test.ts`
- **Commit:** `79e52283`

## Issues Encountered

None beyond the auto-fixed deviations above.

## Known Stubs

None -- this plan performs migration/verification work only, no UI or data-rendering code.

## Next Phase Readiness

- Phase 13 complete after human verification at Task 3 checkpoint
- Phase 14 (`14-agent-reliability-ii`) can proceed: all tests green, server boots, full platform verified
- No blockers

## Self-Check: PASSED

- FOUND: `packages/db/src/migrations/0046_lush_frog_thor.sql`
- FOUND: `packages/db/src/migrations/meta/0046_snapshot.json`
- FOUND: commit `e19d3348` (Task 1: chore - regenerate local migrations)
- FOUND: commit `79e52283` (Task 2: fix - post-merge test failures)
- VERIFIED: 0046.sql contains "agent_health_state"
- VERIFIED: 0046.sql does NOT contain "board_api_keys" or "issue_inbox_archives"
- VERIFIED: _journal.json idx 46 = 0046_lush_frog_thor
- VERIFIED: all 146 test files pass (767 tests)
- VERIFIED: server reaches listening state
- VERIFIED: shouldSkipAgentEnqueue present in heartbeat.ts
- VERIFIED: LoopDetector class present in loop-detector.ts (function was refactored to class)
- VERIFIED: prepareOpenCodeRuntimeConfig present in opencode execute.ts
- VERIFIED: issueInboxArchives present in schema/index.ts

---
*Phase: 13-upstream-merge*
*Completed: 2026-03-27*
