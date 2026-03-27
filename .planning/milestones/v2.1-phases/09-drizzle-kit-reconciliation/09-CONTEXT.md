# Phase 9: drizzle-kit Reconciliation - Context

**Gathered:** 2026-03-26
**Status:** Ready for planning

<domain>
## Phase Boundary

Restore working `pnpm db:generate` by reconciling the drizzle-kit snapshot chain after fork divergence. The fork (local/jason) merged upstream migrations 0032-0037 but didn't update the journal or fix the snapshot parent chain, causing a collision where both 0031 and 0038 claim the same prevId. Additionally, manually-written migrations 0042-0044 lack snapshot files entirely.

No schema changes. No new migrations. Pure tooling/metadata reconciliation.

</domain>

<decisions>
## Implementation Decisions

### Root cause: snapshot chain fork (DRKIT-01)
- **D-01:** The collision is: `0031_snapshot.json` and `0038_snapshot.json` both have `prevId: 8ff38d89-6a83-4736-a198-8960c880739c`. drizzle-kit sees this as two branches diverging from the same parent and refuses to generate.
- **D-02:** The journal (`_journal.json`) has entries for idx 0-31, then jumps to 38-44, skipping 32-37. The SQL files and snapshot files for 0032-0037 exist on disk but are not registered in the journal.
- **D-03:** Fix by adding the 6 missing journal entries for 0032-0037 and updating 0038_snapshot.json's `prevId` to point to 0037's id instead of 0031's parent. This stitches the chain: ... -> 0031 -> 0032 -> ... -> 0037 -> 0038 -> ...

### Missing snapshots for manual migrations (DRKIT-02)
- **D-04:** Migrations 0042, 0043, 0044 have SQL files but no corresponding snapshot JSON files. drizzle-kit needs these to maintain its internal state model.
- **D-05:** Generate the missing snapshots by running `drizzle-kit generate --custom` or by reconstructing them from the cumulative schema state after each migration. The snapshot is a JSON representation of the full schema state at that migration point.
- **D-06:** Alternative: use `drizzle-kit introspect` against the current database to capture the final schema state, then work backwards. This is simpler but requires a running database with all migrations applied.

### Other missing snapshots
- **D-07:** In addition to 0042-0044, snapshots are also missing for 0004, 0015, 0016, 0022, 0026. However, since these are older and drizzle-kit only walks the chain from the latest snapshot, they likely don't need to be recreated. Focus on 0042-0044 first. If `db:generate` still fails after fixing the chain and adding 0042-0044, address the older missing ones.

### Approach: introspect-based reconciliation
- **D-08:** The safest approach is:
  1. Fix the journal to include all 45 entries (0000-0044) in order
  2. Fix 0038's prevId to chain from 0037
  3. Run `drizzle-kit introspect` to capture current schema as a snapshot
  4. Use that as 0044_snapshot.json (the latest)
  5. Generate 0042 and 0043 snapshots by applying migrations incrementally, or by copying 0041's snapshot and manually applying the SQL delta
  6. Test: run `pnpm db:generate` with a trivial schema change to verify it produces valid output

### Verification strategy (DRKIT-01, DRKIT-02)
- **D-09:** Verification is the success criteria itself: `pnpm db:generate` must complete without errors. Additionally, make a test schema change (e.g., add a dummy column), verify the generated SQL is correct, then revert.
- **D-10:** Do NOT apply the test migration to the production database. Generate, inspect, verify, delete.

### Claude's Discretion
- Whether to reconstruct intermediate snapshots (0042, 0043) by manual SQL diff or by progressive introspection
- Exact format of journal entries for 0032-0037 (copy pattern from existing entries)
- Whether to add missing older snapshots (0004, 0015, 0016, 0022, 0026) if they block generation

</decisions>

<specifics>
## Specific Ideas

- The snapshot collision was caused by merging upstream Paperclip (which added 0032-0037) into the local/jason fork (which had already added 0038+ from a different point in the chain).
- Migration 0042 = `spotty_the_renegades`, 0043 = `reflective_captain_universe`, 0044 = `agent_health_state`. These were written manually on the fork for the learnings system and agent health state features.
- The journal gap (31 -> 38) strongly suggests the upstream merge brought SQL and snapshot files but the journal wasn't merged or was manually edited to skip them.
- drizzle-kit version is 0.31.9. The `--custom` flag for custom SQL migrations was added in 0.28+.

</specifics>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### drizzle-kit configuration
- `packages/db/drizzle.config.ts` -- Config: schema from dist/schema/*.js, output to src/migrations/
- `packages/db/src/migrations/meta/_journal.json` -- Journal with 39 entries (gap at 32-37)
- `packages/db/src/migrations/meta/0031_snapshot.json` -- Last snapshot before the fork divergence
- `packages/db/src/migrations/meta/0037_snapshot.json` -- Last upstream snapshot (has same id as 0031's id, confirming they were generated independently)
- `packages/db/src/migrations/meta/0038_snapshot.json` -- First fork snapshot (has conflicting prevId)

### Migration files needing snapshots
- `packages/db/src/migrations/0042_spotty_the_renegades.sql` -- Manual migration, no snapshot
- `packages/db/src/migrations/0043_reflective_captain_universe.sql` -- Manual migration, no snapshot
- `packages/db/src/migrations/0044_agent_health_state.sql` -- Manual migration, no snapshot

### Schema definitions (needed to generate snapshots)
- `packages/db/src/schema/` -- All schema files (source of truth for current state)
- `packages/db/src/schema/agent_learnings.ts` -- Added by 0042
- `packages/db/src/schema/agent_health_state.ts` -- Added by 0044

### Prior phase context
- `.planning/phases/08-scheduling-stale-issue-fixes/08-CONTEXT.md` -- Previous phase identified this as a blocker

</canonical_refs>

<deferred>
## Deferred Ideas

- Automated snapshot validation in CI (prevent this class of bug in the future)
- Migration test that verifies all SQL files have corresponding snapshots
- Script to detect journal gaps on server startup

</deferred>

---

*Phase: 09-drizzle-kit-reconciliation*
*Context gathered: 2026-03-26*
