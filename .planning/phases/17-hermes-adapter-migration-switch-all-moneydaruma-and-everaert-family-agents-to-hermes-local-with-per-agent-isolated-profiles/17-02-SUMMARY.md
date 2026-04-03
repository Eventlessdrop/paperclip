---
phase: 17-hermes-adapter-migration
plan: 02
subsystem: infra
tags: [hermes_local, paperclip-api, adapter-migration, moneydaruma, everaert-family, lmstudio]

# Dependency graph
requires:
  - phase: 17-01
    provides: Hermes profiles scaffolded at ~/.hermes/profiles/{slug} for all 15 agents

provides:
  - "All 12 MoneyDaruma agents: adapterType=hermes_local, HERMES_HOME set, provider=auto, model=qwen3.5-27b"
  - "All 3 Everaert Family agents: adapterType=hermes_local, HERMES_HOME set, provider=auto, instructionsBundleMode=managed"
  - "Zero agents routing to OpenRouter (all have provider=auto)"
  - "Migration files 0028-0031 committed to git to match journal"

affects: [phase-18, hermes-local-adapter, heartbeat-engine]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "instructionsBundleMode=managed is derived by syncInstructionsBundleConfigFromFilePath from the instructionsFilePath location -- cannot be set directly without a file path"
    - "replaceAdapterConfig=true clears ALL fields then applies payload (instructionsBundleMode is stripped if no instructionsFilePath)"
    - "hermes_local is not in DEFAULT_MANAGED_INSTRUCTIONS_ADAPTER_TYPES -- no automatic managed bundle materialization"

key-files:
  created:
    - "packages/db/src/migrations/0028_harsh_goliath.sql"
    - "packages/db/src/migrations/0029_plugin_tables.sql"
    - "packages/db/src/migrations/0030_rich_magneto.sql"
    - "packages/db/src/migrations/0031_zippy_magma.sql"
  modified: []

key-decisions:
  - "EV CEO instructionsBundleMode managed derived from instructionsFilePath -- must include instructionsFilePath in PATCH payload pointing to ~/.paperclip/.../{agent-id}/instructions/AGENTS.md"
  - "replaceAdapterConfig=true strips instructionsBundleMode unless instructionsFilePath is also in payload -- follow-up PATCH with file path is safer than replaceAdapterConfig for managed agents"
  - "Migration DB fix: inserted hashes for new 0028-0031 files into drizzle.__drizzle_migrations to prevent re-application of already-applied tables"

patterns-established:
  - "Pattern: For hermes_local managed agents, always include instructionsFilePath in PATCH payload; bundle mode is derived from path, not set directly"
  - "Pattern: Embedded postgres shared memory conflict resolution -- kill server, start postgres manually, restart server with DATABASE_URL"

requirements-completed: []

# Metrics
duration: 6min
completed: 2026-04-04
---

# Phase 17 Plan 02: API PATCH All 15 Agents to hermes_local Summary

**15 agents (12 MoneyDaruma + 3 Everaert Family) migrated to hermes_local adapter via Paperclip REST API PATCH, with HERMES_HOME env bindings, provider=auto, and preserved instruction bundle configurations**

## Performance

- **Duration:** ~35 min (including DB migration fix and server restart troubleshooting)
- **Started:** 2026-04-04T13:57:13Z
- **Completed:** 2026-04-04T14:04:05Z
- **Tasks:** 2
- **Files modified:** 8 (migration SQL files only -- API-only changes for agents)

## Accomplishments

- All 12 MoneyDaruma agents switched from `lmstudio_direct` to `hermes_local` with correct HERMES_HOME, provider=auto, model=qwen3.5-27b, and external instruction bundle paths preserved
- All 3 Everaert Family agents switched (EV CEO fixed, EA/FA migrated from codex_local) with managed instruction bundle mode
- EV CEO stale fields (`OPENAI_API_KEY` env, `mode`, `effort`, `variant`, `modelReasoningEffort`) removed via replaceAdapterConfig
- Migration journal/DB inconsistency fixed: new upstream migration files 0028-0031 committed to git and hashes inserted into drizzle.__drizzle_migrations

## Task Commits

1. **Task 1: PATCH 12 MoneyDaruma agents** - API-only (no git artifact), deviation fix `092413b2` (chore: migration files)
2. **Task 2: PATCH 3 Everaert Family agents** - API-only (no git artifact)

**Plan metadata:** (see final commit)

## Files Created/Modified

- `packages/db/src/migrations/0028_harsh_goliath.sql` - Upstream migration: document_revisions, documents tables (committed to match journal)
- `packages/db/src/migrations/0029_plugin_tables.sql` - Upstream migration: plugin tables (committed to match journal)
- `packages/db/src/migrations/0030_rich_magneto.sql` - Upstream migration: company_logos table (committed to match journal)
- `packages/db/src/migrations/0031_zippy_magma.sql` - Upstream migration: finance_events, finance_projections tables (committed to match journal)
- ~~`packages/db/src/migrations/0028_loud_colossus.sql`~~ - Removed (old local-fork name, replaced by upstream equivalent)
- ~~`packages/db/src/migrations/0029_narrow_the_stranger.sql`~~ - Removed
- ~~`packages/db/src/migrations/0030_superb_leper_queen.sql`~~ - Removed
- ~~`packages/db/src/migrations/0031_redundant_wasp.sql`~~ - Removed

## Decisions Made

**instructionsBundleMode derivation for managed agents:** The `syncInstructionsBundleConfigFromFilePath` function derives `instructionsBundleMode: "managed"` from the `instructionsFilePath` value -- specifically checking if the path starts with the Paperclip-managed directory (`~/.paperclip/.../agents/{id}/instructions/`). Setting `instructionsBundleMode` directly without `instructionsFilePath` does nothing -- the function strips it. Fix: always include `instructionsFilePath` pointing to the managed AGENTS.md in PATCH payloads for Everaert agents.

**replaceAdapterConfig with managed agents:** Using `replaceAdapterConfig: true` clears all fields and applies only the payload. Since `instructionsBundleMode` is derived (not stored directly), a `replaceAdapterConfig` PATCH without `instructionsFilePath` results in no bundle mode being set. Follow-up PATCH with `instructionsFilePath` is required.

**Migration DB fix:** Server startup failed because the journal referenced new file names (0028_harsh_goliath etc.) that weren't in `drizzle.__drizzle_migrations`. Tables already existed from prior upstream merge. Fix: computed SHA256 hashes of new file content, inserted into `drizzle.__drizzle_migrations` with journal timestamps, committed new file names to git.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Server startup failed due to migration hash mismatch**
- **Found during:** Pre-task 1 (server startup)
- **Issue:** Paperclip server failed to start. The migration journal (fixed in Phase 16) referenced new upstream file names (0028_harsh_goliath, 0029_plugin_tables, 0030_rich_magneto, 0031_zippy_magma) but those files were untracked in git and their content hashes were not in `drizzle.__drizzle_migrations`. Server tried to re-apply them, hitting "relation already exists" error.
- **Fix:** Started embedded postgres manually, computed SHA256 hashes for new migration files, inserted 4 hashes into `drizzle.__drizzle_migrations` to mark them applied, committed new SQL files + removed old-named files from git, restarted server with DATABASE_URL.
- **Files modified:** 8 migration SQL files (4 added, 4 removed)
- **Verification:** Server started successfully, `GET /api/companies` returned data
- **Committed in:** `092413b2`

**2. [Rule 1 - Bug] EV CEO instructionsBundleMode stripped by replaceAdapterConfig**
- **Found during:** Task 2 (EV CEO PATCH)
- **Issue:** `replaceAdapterConfig: true` cleared all fields. `instructionsBundleMode: "managed"` in payload was not persisted because `syncInstructionsBundleConfigFromFilePath` strips it when no `instructionsFilePath` is present.
- **Fix:** Follow-up PATCH adding `instructionsFilePath` pointing to the managed AGENTS.md at `~/.paperclip/instances/default/companies/{company-id}/agents/{agent-id}/instructions/AGENTS.md`. The server then derived `instructionsBundleMode: "managed"` correctly.
- **Files modified:** None (API only)
- **Verification:** GET confirmed `instructionsBundleMode: managed` and HERMES_HOME intact

---

**Total deviations:** 2 auto-fixed (1 blocking, 1 bug)
**Impact on plan:** Both fixes required for successful execution. No scope creep.

## Issues Encountered

- **Embedded postgres shared memory conflict:** When manually starting postgres to fix the migration DB, then starting the server (which tries to start its own postgres), a shared memory collision occurred. Resolved by using `DATABASE_URL` env var to point the server at our running postgres instance.
- **hermes_local not in DEFAULT_MANAGED_INSTRUCTIONS_ADAPTER_TYPES:** The server does not auto-materialize managed instruction bundles for hermes_local agents. Everaert agents already had bundles (from prior codex_local config), so this was not a blocker.

## Known Stubs

None. All 15 agents have complete adapter configs with real HERMES_HOME paths and verified instruction file paths.

## Next Phase Readiness

- All 15 agents ready for hermes_local heartbeat execution
- MoneyDaruma agents can be unpaused to test with Qwen3.5-27B
- Everaert Family CEO and EA can be activated
- Phase 17 Plan 03 (SOUL.md final review and activation smoke test) can proceed

---
*Phase: 17-hermes-adapter-migration*
*Completed: 2026-04-04*
