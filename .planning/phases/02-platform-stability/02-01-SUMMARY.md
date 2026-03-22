---
phase: 02-platform-stability
plan: "01"
subsystem: database
tags: [drizzle, postgres, backoff, error-recovery, agent-health]

requires: []
provides:
  - "agentHealthState pgTable with text agentId PK, consecutiveFailures, backoffUntil, lastErrorCode, maxRetriesExceeded"
  - "recordRunOutcome function with TDD-verified backoff schedule (1st: immediate, 2nd: 5min, 3rd+: permanent)"
  - "getBackoffGate, clearAgentBackoff, isMaxRetriesExceeded service functions"
  - "Global sentinel row pattern for lmstudio_connection_error (RERR-04)"
  - "0044_agent_health_state.sql migration applied to embedded PostgreSQL"
affects:
  - "02-02 (will wire recordRunOutcome and getBackoffGate into heartbeat.ts)"
  - "02-platform-stability (all plans that touch heartbeat and agent error handling)"

tech-stack:
  added: []
  patterns:
    - "agentId as text (not uuid) to support 'global' sentinel for LM Studio connection-level backoff"
    - "Two-step read-then-upsert for failure counting (read current consecutiveFailures, compute new value, upsert)"
    - "Manual SQL migration (0044) bypasses broken drizzle-kit generate caused by fork merge snapshot collision"

key-files:
  created:
    - packages/db/src/schema/agent_health_state.ts
    - packages/db/src/migrations/0044_agent_health_state.sql
    - server/src/services/agent-health-state.ts
    - server/src/services/agent-health-state.test.ts
  modified:
    - packages/db/src/schema/index.ts
    - packages/db/src/migrations/meta/_journal.json

key-decisions:
  - "Manual SQL migration created instead of drizzle-kit generate due to snapshot collision from local/jason fork merge with upstream (0031_snapshot.json and 0038_snapshot.json collision); journal entry added manually at idx 44"
  - "Two-step read-then-upsert for failure increment: read current row, compute new consecutiveFailures locally, then upsert with computed value (avoids SQL expression in onConflictDoUpdate set clause type complexity)"
  - "MAX_RETRIES=2 means 3rd failure triggers maxRetriesExceeded (1st: no backoff, 2nd: 5min backoff, 3rd+: permanent)"

patterns-established:
  - "Pattern: agentId as text PK for tables that need sentinel rows (non-UUID primary key exception)"
  - "Pattern: CLEAN_EXIT_CODES Set for filtering non-error outcomes before health state recording"

requirements-completed: [RERR-01, RERR-02, RERR-03, RERR-04]

duration: 4min
completed: 2026-03-22
---

# Phase 02 Plan 01: Agent Health State Schema and Backoff Service Summary

**Per-agent error backoff persisted in PostgreSQL via agentHealthState table with text PK supporting global LM Studio sentinel, 4 exported service functions, and 19 passing unit tests**

## Performance

- **Duration:** 4 min
- **Started:** 2026-03-22T05:51:23Z
- **Completed:** 2026-03-22T05:55:43Z
- **Tasks:** 1 (single task with TDD, schema, migration, and service)
- **Files modified:** 6

## Accomplishments
- Created agentHealthState Drizzle schema with text agentId PK (enables "global" sentinel for RERR-04)
- Generated and applied 0044_agent_health_state.sql migration to embedded PostgreSQL
- Implemented recordRunOutcome with correct backoff schedule: 1st failure = immediate retry, 2nd = 5min backoff, 3rd+ = permanent gate requiring human clearance
- Filtered clean exits (no_work, context_budget_abort) from failure counting
- Implemented global LM Studio sentinel row on lmstudio_connection_error
- 19 unit tests passing (mocked DB, testing all behavioral paths), typecheck clean

## Task Commits

Each task was committed atomically:

1. **Task 1: Schema, migration, service, and tests** - `cb9ecc6e` (feat)

**Plan metadata:** (docs commit follows)

_Note: TDD tasks may have multiple commits (test -> feat -> refactor). Both RED and GREEN happened before commit since test creation and implementation were done in single session._

## Files Created/Modified
- `packages/db/src/schema/agent_health_state.ts` - agentHealthState pgTable definition (text PK, backoff columns)
- `packages/db/src/schema/index.ts` - Added export for agentHealthState
- `packages/db/src/migrations/0044_agent_health_state.sql` - CREATE TABLE and index SQL
- `packages/db/src/migrations/meta/_journal.json` - Added idx 44 journal entry
- `server/src/services/agent-health-state.ts` - Backoff service with 4 exported functions + constants
- `server/src/services/agent-health-state.test.ts` - 19 unit tests covering all behavioral paths

## Decisions Made
- Used text (not uuid) for agentId PK so "global" sentinel string can be stored for LM Studio connection-level backoff
- Two-step read-then-upsert for failure counting rather than SQL expressions (cleaner TypeScript types)
- Created manual SQL migration (0044) instead of drizzle-kit generate due to fork merge snapshot collision where both 0031_snapshot.json and 0038_snapshot.json claim the same parent - this is a pre-existing merge artifact not caused by this plan

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Manual migration creation due to drizzle-kit snapshot collision**
- **Found during:** Task 1 (migration generation step)
- **Issue:** `drizzle-kit generate` failed with "0031_snapshot.json and 0038_snapshot.json are pointing to a parent snapshot that is a collision" - pre-existing fork merge conflict in migration metadata
- **Fix:** Wrote 0044_agent_health_state.sql manually with correct CREATE TABLE and index DDL; added journal entry at idx 44 manually; applied via `pnpm db:migrate` which succeeded (custom migrator in packages/db handles SQL files directly)
- **Files modified:** packages/db/src/migrations/0044_agent_health_state.sql, packages/db/src/migrations/meta/_journal.json
- **Verification:** `pnpm db:migrate` output "Applying 1 pending migration(s)... Migrations complete"; table confirmed in DB with correct schema
- **Committed in:** cb9ecc6e (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (blocking - drizzle-kit snapshot collision workaround)
**Impact on plan:** The manual migration achieves identical outcome to drizzle-kit generate. The snapshot collision is a pre-existing fork merge artifact (upstream 0038-0043 chain conflicts with local/jason 0031 chain). Migration applied cleanly.

## Issues Encountered
- drizzle-kit generate is broken due to local/jason fork snapshot collision - must use manual SQL migrations for all future migrations in this fork until collision is resolved. Created manually-named 0044_agent_health_state.sql as the pattern going forward.

## User Setup Required
None - migration applied automatically to the running embedded PostgreSQL instance.

## Next Phase Readiness
- agent_health_state table exists in PostgreSQL with all required columns
- All 4 service functions ready for Plan 02-02 to wire into heartbeat.ts
- recordRunOutcome, getBackoffGate, clearAgentBackoff, isMaxRetriesExceeded all exported from server/src/services/agent-health-state.ts
- Import path: `import { recordRunOutcome, getBackoffGate, clearAgentBackoff, isMaxRetriesExceeded } from "../services/agent-health-state.js"`
- Blocker note: drizzle-kit generate still broken for this fork - future migrations need manual SQL files

---
*Phase: 02-platform-stability*
*Completed: 2026-03-22*
