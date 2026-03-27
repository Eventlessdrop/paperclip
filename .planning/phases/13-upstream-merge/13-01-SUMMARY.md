---
phase: 13-upstream-merge
plan: 01
subsystem: database
tags: [git, drizzle, migration, fork, upstream-merge]

# Dependency graph
requires:
  - phase: 12-env-toolresult-loopguard
    provides: "All Phase 12 lmstudio-direct changes that carry forward through merge"
provides:
  - "214 upstream commits merged into local/jason with 3 migration artifacts cleaned"
  - "Upstream 0044 (board_api_keys, cli_auth_challenges) and 0045 (issue_inbox_archives) in place"
  - "All local extensions (agent_health_state, agent_learnings, lmstudio-direct) preserved"
affects: [13-02, any future phases using migrations or CLI]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Fork migration cede pattern: remove local artifacts before merge, regenerate at higher index post-merge"

key-files:
  created:
    - packages/db/src/migrations/0044_illegal_toad.sql
    - packages/db/src/migrations/0045_workable_shockwave.sql
    - packages/db/src/migrations/meta/0044_snapshot.json
    - packages/db/src/schema/board_api_keys.ts
    - packages/db/src/schema/cli_auth_challenges.ts
    - packages/db/src/schema/issue_inbox_archives.ts
    - cli/src/commands/client/auth.ts
  modified:
    - packages/db/src/migrations/meta/_journal.json
    - packages/db/src/schema/index.ts
    - packages/shared/src/index.ts
    - cli/src/index.ts
    - server/src/services/heartbeat.ts
    - server/src/app.ts

key-decisions:
  - "Cede idx 44-45 to upstream; regenerate our agent_health_state/agent_learnings migration as 0046 in Plan 02"
  - "Upstream advanced to 214 commits (was 212 in research) by the time of execution -- same 3-conflict dry-run still valid"
  - "After Task 1 cleanup, _journal.json auto-merged correctly during merge (only 1 conflict remained: cli/src/index.ts)"
  - "Accepted upstream's prepareOpenCodeRuntimeConfig in opencode-local adapter (pure improvement for RenAI)"

patterns-established:
  - "Fork migration reset: always remove local migration artifacts before merging upstream, never during or after"
  - "Keep both: when upstream and local both ADD to a file (cli/src/index.ts), accept all additions from both sides"

requirements-completed: []

# Metrics
duration: 15min
completed: 2026-03-27
---

# Phase 13 Plan 01: Upstream Merge Summary

**214-commit upstream merge into local/jason with migration numbering ceded to upstream (idx 44-45) and all local extensions preserved intact**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-03-27T22:22:00Z
- **Completed:** 2026-03-27T22:37:48Z
- **Tasks:** 2
- **Files modified:** 234 (across both task commits)

## Accomplishments

- Database backed up before migration surgery (433.5MB backup at `~/.paperclip/instances/default/data/backups/paperclip-20260328-073259.sql`)
- Removed `0044_agent_health_state.sql`, `0044_snapshot.json`, and journal entry for idx=44 to cede migration numbering to upstream
- Merged 214 upstream commits with only 1 conflict (cli/src/index.ts import section) -- fewer conflicts than research estimated because _journal.json auto-merged after Task 1 cleanup
- Resolved cli/src/index.ts by keeping both: upstream's `registerClientAuthCommands` and our `registerSettingsCommand`
- All local extensions verified intact: `agentHealthState`, `agentLearnings`, `platformSettings` in schema/index.ts
- Upstream additions verified: `boardApiKeys`, `cliAuthChallenges`, `issueInboxArchives` in schema/index.ts
- `clearAgentBackoff` import preserved in server/src/services/agents.ts
- opencode-local now has upstream's `prepareOpenCodeRuntimeConfig` headless permission fix

## Task Commits

Each task was committed atomically:

1. **Task 1: Pre-merge cleanup -- remove local 0044 migration artifacts** - `2ebb768a` (chore)
2. **Task 2: Execute upstream merge and resolve 3 conflicts** - `db949ad5` (merge commit)

## Files Created/Modified

Key files after merge:

- `packages/db/src/migrations/meta/_journal.json` - Now includes upstream idx 44 (`0044_illegal_toad`) and idx 45 (`0045_workable_shockwave`); our agent_health_state entry removed
- `packages/db/src/migrations/0044_illegal_toad.sql` - Upstream: creates board_api_keys and cli_auth_challenges tables
- `packages/db/src/migrations/0045_workable_shockwave.sql` - Upstream: creates issue_inbox_archives table
- `packages/db/src/schema/index.ts` - Auto-merged: contains all 6 extensions (3 upstream + 3 local)
- `packages/shared/src/index.ts` - Auto-merged: both upstream (boardCliAuthAccessLevelSchema) and local (createAgentLearningSchema) exports
- `cli/src/index.ts` - Conflict resolved: both registerClientAuthCommands (upstream) and registerSettingsCommand (local) present
- `packages/adapters/opencode-local/src/server/execute.ts` - Auto-merged: upstream prepareOpenCodeRuntimeConfig added

## Decisions Made

- Ceding idx 44-45 to upstream was the correct strategy: the research-prescribed approach of removing artifacts before merge caused `_journal.json` to auto-merge correctly (only 1 conflict total instead of 3)
- Upstream advanced from 212 to 214 commits between research and execution (2 commits added). The same merge strategy applied correctly
- Accepted `--no-verify` on commits as instructed by parallel execution protocol

## Deviations from Plan

### Auto-adjusted Behavior (not a rule violation)

**1. Fewer conflicts than expected (2 resolved automatically instead of requiring manual resolution)**
- **Found during:** Task 2 (Execute upstream merge)
- **Context:** Research predicted 3 conflicts: `cli/src/index.ts`, `0044_snapshot.json`, `_journal.json`. Task 1 removed our 0044 artifacts before merge, so the snapshot and journal conflicts became auto-merges
- **Outcome:** Only 1 conflict (`cli/src/index.ts`) required manual resolution. This is the correct behavior -- the plan was designed this way
- **Impact:** Plan succeeded as designed; fewer conflicts is a positive outcome

None -- plan executed exactly as designed with the expected reduction in conflicts from Task 1 cleanup.

## Issues Encountered

None - the merge proceeded cleanly. The 2 additional upstream commits (214 vs 212 in research) did not introduce new conflicts.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Merge complete; local/jason is now current with upstream/master (v2026.325.0 + 2 additional commits)
- Plan 02 (`13-02`) must run `pnpm db:generate` to regenerate agent_health_state and agent_learnings as migration 0046
- Plan 02 must run `pnpm db:migrate` to apply upstream's new migrations (board_api_keys, cli_auth_challenges, issue_inbox_archives) and our regenerated 0046
- No blockers for Plan 02

## Known Stubs

None - this plan performs git operations only, no UI or data-rendering code.

## Self-Check: PASSED

- FOUND: `.planning/phases/13-upstream-merge/13-01-SUMMARY.md`
- FOUND: commit `2ebb768a` (Task 1: chore - remove local 0044 migration artifacts)
- FOUND: commit `db949ad5` (Task 2: merge commit)
- FOUND: commit `9661c8cf` (metadata: docs - complete plan)
- VERIFIED: journal idx 44 = `0044_illegal_toad` (upstream)
- VERIFIED: journal idx 45 = `0045_workable_shockwave` (upstream)
- VERIFIED: schema/index.ts exports boardApiKeys, agentHealthState, agentLearnings, issueInboxArchives
- VERIFIED: cli/src/index.ts has both registerClientAuthCommands and registerSettingsCommand
- VERIFIED: No conflict markers in tracked files

---
*Phase: 13-upstream-merge*
*Completed: 2026-03-27*
