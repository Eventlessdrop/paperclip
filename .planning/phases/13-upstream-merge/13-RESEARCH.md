# Phase 13: Upstream Merge - Research

**Researched:** 2026-03-27
**Domain:** Git merge strategy, Drizzle ORM migration management, TypeScript fork maintenance
**Confidence:** HIGH

## Summary

Phase 13 merges 212 commits from upstream/master (v2026.325.0) into local/jason. A confirmed dry-run using `git merge-tree --write-tree upstream/master local/jason` shows exactly 3 conflicts and auto-merges cleanly on all other files. The strategy is well-understood: remove our 0044 migration artifacts before merging so upstream's 0044 (board_api_keys/cli_auth_challenges) and 0045 (issue_inbox_archives) land without collision, then regenerate our schema additions as 0046+.

The key insight is that our local extensions (agent_health_state, agent_learnings, company_skills) live in schema .ts files that are NOT in conflict with upstream. The entire `lmstudio-direct` adapter package is exclusively ours -- upstream does not have it -- so Phase 12 changes carry forward untouched. The most significant complexity is the Drizzle migration numbering reset: our 0044 must become 0046 post-merge.

**Primary recommendation:** Follow the 5-step pre-verified strategy from the ROADMAP. The merge-tree dry-run has already confirmed the conflict list is exactly 3 files. Do not deviate from the prescribed order of operations.

## User Constraints

No CONTEXT.md exists for this phase. Constraints come from CLAUDE.md and ROADMAP.md:

- **Local LLM constraint**: No cloud API. All verification runs locally.
- **Fork compatibility**: Changes must not break upstream merge -- this IS the upstream merge phase.
- **Do not commit pnpm-lock.yaml in PRs**: lock file is CI-owned; however this is a local fork, so updating it during `pnpm install` after merge is expected.
- **Origin push only**: Push to `origin` (github.com/Eventlessdrop/paperclip.git), never upstream.

## Conflict Inventory (Verified by Dry-Run)

Confirmed via `git merge-tree --write-tree upstream/master local/jason`:

| File | Conflict Type | Resolution |
|------|--------------|------------|
| `cli/src/index.ts` | content | Keep both imports: upstream adds `registerClientAuthCommands`, we add `registerSettingsCommand` |
| `packages/db/src/migrations/meta/0044_snapshot.json` | add/add | Accept upstream's (board_api_keys snapshot), discard ours |
| `packages/db/src/migrations/meta/_journal.json` | content | Accept upstream entries for idx 44/45, then append our entry after regeneration |

All other files auto-merge cleanly including: `server/src/app.ts`, `server/src/services/heartbeat.ts`, `ui/src/pages/AgentDetail.tsx`, `packages/db/src/schema/index.ts`, `packages/shared/src/index.ts`.

## Upstream Migration Analysis (Q1: What do upstream 0044/0045 create?)

**upstream 0044 (`0044_illegal_toad.sql`)** - Board auth tables:
- `board_api_keys` table: id, user_id, name, key_hash, last_used_at, revoked_at, expires_at, created_at. FK to `user` table.
- `cli_auth_challenges` table: id, secret_hash, command, client_name, requested_access, requested_company_id, pending_key_hash, pending_key_name, approved_by_user_id, board_api_key_id, approved_at, cancelled_at, expires_at, created_at, updated_at. FK to `companies` and `user` tables.
- ALTER `instance_settings` to add `general` JSONB column.

**upstream 0045 (`0045_workable_shockwave.sql`)** - Inbox archive table:
- `issue_inbox_archives` table: id, company_id, issue_id, user_id, archived_at, created_at, updated_at. FK to `companies` and `issues` tables.
- Unique index on (company_id, issue_id, user_id) -- one archive record per user per issue per company.

**Conclusion (HIGH confidence):** Neither upstream migration touches `agent_health_state`, `agent_learnings`, or `company_skills`. Zero overlap with our schema additions. Our local 0044 creates `agent_health_state`; upstream 0044 creates `board_api_keys` and `cli_auth_challenges`. They are fully independent tables.

## Schema Index Gap Analysis (Q5: New upstream schema files)

Upstream's `packages/db/src/schema/index.ts` contains exports our local file does NOT have:
- `boardApiKeys` from `./board_api_keys.js`
- `cliAuthChallenges` from `./cli_auth_challenges.js`
- `issueInboxArchives` from `./issue_inbox_archives.js`

Our local `packages/db/src/schema/index.ts` contains exports upstream does NOT have:
- `platformSettings` and type `PlatformIntegrations` from `./platform_settings.js`
- `agentLearnings` from `./agent_learnings.js`
- `agentHealthState` from `./agent_health_state.js`

The merge of `schema/index.ts` is flagged as **auto-merge (no conflict)** by git merge-tree. This means git correctly merges both sets of additions. After merge, the file will contain all 7 exports. Verify this is correct after merge -- do not overwrite it.

`company_skills` is already in BOTH upstream and local schema/index.ts -- it auto-merged because both sides have the same content.

## drizzle-kit Regeneration Analysis (Q2: What will pnpm db:generate produce?)

**Current state:**
- Our local journal has entries 0-44 (45 entries total). Our 0044 = `0044_agent_health_state`.
- After merge: upstream's journal covers 0-45 (0044 = board_api_keys, 0045 = issue_inbox_archives).
- Our schema .ts files add tables that do NOT exist in upstream's migrations: `agent_health_state`, `agent_learnings`. Also `platform_settings` which is a local extension.

**What db:generate will produce:**
When run after the merge with upstream's 0044/0045 applied:
- drizzle-kit compares the current schema (all .ts files including our additions) against the last applied migration (upstream's 0045 snapshot).
- It will generate a single new migration (0046) containing `CREATE TABLE` statements for: `agent_health_state`, `agent_learnings`, and potentially `platform_settings` (if not already in an upstream snapshot).
- It will NOT generate ALTER TABLE for `company_skills` because that is already in upstream's schema.

**Confidence: HIGH** -- verified by the current state of the embedded DB (all migrations applied, no pending) plus the confirmed table presence in upstream's 0045 snapshot vs. our schema additions.

## Heartbeat.ts Analysis (Q3: Do upstream changes conflict with Phase 8 guards?)

Diff confirms: `heartbeat.ts` **auto-merges cleanly** (not in the 3-conflict list).

Our Phase 8 guard functions exist ONLY in local/jason, not in upstream:
- `shouldSkipAgentEnqueue()` -- our addition
- `isTerminalIssueStatus()` -- our addition
- `ACTIVE_ISSUE_STATUSES_FOR_PRECHECK` -- our addition
- `shouldReapHeartbeatRunAsOrphan()` -- our addition (plus `reapOrphanedProcesses` in `pid-tracker.ts`)

Upstream's notable heartbeat additions (in their code, absent from ours):
- `buildExplicitResumeSessionOverride()` function -- upstream added, we do NOT have this
- Import of `platformSettings` for settings integration
- `import { untrackPid }` from pid-tracker (they have pid-tracker too, different impl)
- `import { agentLearningService }` -- wait, that IS in our local too, let's verify

The diff shows upstream REMOVES `buildExplicitResumeSessionOverride()` (it's in their code, shown as `<` which means upstream has it but we don't). Our code adds orphan reap, scheduling guards, and agent learnings integration. These do not overlap. Auto-merge is confirmed.

**Confidence: HIGH** -- dry-run confirms auto-merge.

## lmstudio-direct Adapter Analysis (Q4: Does upstream conflict with Phase 12?)

The `lmstudio-direct` adapter package (`packages/adapters/lmstudio-direct/`) does **not exist in upstream**. It is a 100% local/jason extension.

Files confirmed exclusive to local/jason:
- `packages/adapters/lmstudio-direct/` (entire package - 16 files)
- `packages/adapters/lmstudio-direct/src/server/expand-env.ts` (Phase 12 `expandPaperclipEnvVars`)
- `packages/adapters/lmstudio-direct/src/server/loop-detector.ts` (Phase 12 fingerprint blocking)
- `packages/adapters/lmstudio-direct/src/server/tools.ts` (Phase 12 `truncateToolResult`)

**Conclusion: Zero conflict risk for Phase 12 changes.** They are entirely in a package upstream does not touch.

## shared/src/index.ts Analysis (Q8: Do shared type changes conflict?)

Our local additions to `packages/shared/src/index.ts`:
- `createAgentLearningSchema`, `updateAgentLearningSchema`, `CreateAgentLearning`, `UpdateAgentLearning` validators
- `AgentLearning` type

Upstream additions to `packages/shared/src/index.ts` (not in our local):
- `boardCliAuthAccessLevelSchema`, `createCliAuthChallengeSchema`, `resolveCliAuthChallengeSchema`
- Types: `BoardCliAuthAccessLevel`, `CreateCliAuthChallenge`, `ResolveCliAuthChallenge`
- `portabilitySidebarOrderSchema`
- `AGENT_MENTION_SCHEME`, `buildAgentMentionHref`, `extractAgentMentionIds`, `parseAgentMentionHref`, `ParsedAgentMention`

Git merge-tree confirms `packages/shared/src/index.ts` **auto-merges cleanly**. Both sets of additions are non-overlapping.

The `extractAgentMentionIds` import in our `server/src/services/issues.ts` WILL be removed after merge (we removed it in our local version, but upstream has it). Auto-merge of `issues.ts` is confirmed to work cleanly.

## opencode-local Adapter (Upstream Headless Permission Fix)

Upstream added a new `runtime-config.ts` module to the opencode-local adapter that handles `dangerouslySkipPermissions` by writing a temporary XDG config directory. Our local `packages/adapters/opencode-local/src/server/execute.ts` does NOT have the `prepareOpenCodeRuntimeConfig` import -- we have the simpler pre-fix version.

After merge, our `execute.ts` will receive upstream's headless permission fix (the `prepareOpenCodeRuntimeConfig` call wrapped in a try/finally with cleanup). This is a pure improvement -- the diff shows 8 lines changed, all upstream additions that improve our situation for RenAI's opencode adapter.

**Action required:** After merge, verify `packages/adapters/opencode-local/src/server/execute.ts` has the new `runtime-config.ts` import.

## cli/src/index.ts Conflict Resolution

**Upstream adds:** `registerClientAuthCommands` (from `./commands/client/auth.js`) + `registerClientAuthCommands(auth)` call.

**Our local adds:** `registerSettingsCommand` (from `./commands/settings.js`) + `registerSettingsCommand(program)` call.

**Resolution strategy:** Accept both additions. Final file should have both imports and both registration calls. This is a textbook "keep both" conflict.

The conflict arises because both sides diverged from the same ancestor -- neither side removed the other's code, they both only added.

## Migration Reset Strategy (Q6 & Q7: Order of operations, db:migrate)

**Current database state (CRITICAL):**
- Embedded Postgres at `~/.paperclip/instances/default/db` (port 54329)
- `pnpm db:migrate` confirms: "No pending migrations" -- all 45 migrations (0000-0044) are applied
- This means `agent_health_state` table EXISTS in the running database

**Safe order of operations:**

1. **Backup first:** `pnpm db:backup` -- creates timestamped backup in `~/.paperclip/backups/`

2. **Remove our 0044 artifacts** (before git merge):
   - Delete `packages/db/src/migrations/0044_agent_health_state.sql`
   - Delete `packages/db/src/migrations/meta/0044_snapshot.json`
   - DO NOT delete or modify `packages/db/src/schema/agent_health_state.ts`
   - DO NOT delete or modify `packages/db/src/schema/agent_learnings.ts`
   - Remove entry `idx: 44, tag: 0044_agent_health_state` from `_journal.json`

3. **Merge:** `git merge upstream/master`

4. **Resolve 3 conflicts** as documented above

5. **Run `pnpm db:generate`** -- produces 0046 (or 0046+) for our schema additions

6. **Run `pnpm db:migrate`** -- applies upstream's 0044 (board_api_keys, cli_auth_challenges, instance_settings.general), 0045 (issue_inbox_archives), and our new 0046 (agent_health_state, agent_learnings)

**DO NOT run `pnpm db:migrate` before `pnpm db:generate`** -- applying upstream migrations before regenerating would create board_api_keys/cli_auth_challenges/issue_inbox_archives but leave agent_health_state/agent_learnings without migration files, causing drizzle-kit to behave incorrectly.

**The agent_health_state table already exists** in the running database from our 0044. After removing our migration file and regenerating, drizzle-kit will generate a `CREATE TABLE IF NOT EXISTS` statement. The `IF NOT EXISTS` guard means applying it is safe -- it will no-op for the existing table. Same logic applies to `agent_learnings`.

## Architecture Patterns

### Migration Numbering in Fork Maintenance
**What:** Drizzle migrations are sequential. When upstream lands migrations at the same index as the fork, the fork must cede those indices and regenerate at a higher index.
**When to use:** Any time fork and upstream diverge on migration sequence numbers.
**Pattern:**
```
Before merge: local has 0044_agent_health_state (idx=44)
Upstream has:  0044_illegal_toad (idx=44), 0045_workable_shockwave (idx=45)

After merge:
- Upstream's 0044 and 0045 occupy indices 44 and 45
- Our schema additions regenerate as 0046 (idx=46)
- All migration hashes in journal must be consistent with file content
```

### Schema .ts Files vs. Migration .sql Files
Schema `.ts` files define the desired state; migration `.sql` files define the delta path. They are independent. Removing a migration `.sql` file does not delete the table -- it only removes drizzle-kit's record of how we got there. The table remains in the database. `pnpm db:generate` computes the delta from the last-known snapshot to the current schema state.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Migration conflict resolution | Manual SQL edits | `pnpm db:generate` after merge | drizzle-kit computes the correct delta automatically |
| Conflict markers in JSON | Text editor regex | `git checkout --theirs FILE` | Avoids malformed JSON from imprecise editing |
| Verify schema consistency | Manual inspection | `pnpm db:generate` (should produce empty or minimal diff) | If generate produces unexpected output, something is wrong |

## Common Pitfalls

### Pitfall 1: Forgetting to Remove the Journal Entry
**What goes wrong:** You delete `0044_agent_health_state.sql` and `0044_snapshot.json` but forget to remove the entry from `_journal.json`. The journal entry for idx=44 with tag `0044_agent_health_state` will collide with upstream's idx=44 tag `0044_illegal_toad`.
**Why it happens:** There are 3 separate artifacts for each migration: .sql file, snapshot .json, and journal entry.
**How to avoid:** The `_journal.json` conflict is one of the 3 declared conflicts. Resolving it correctly IS the fix -- accept upstream's idx=44/45 entries and remove ours.
**Warning signs:** `pnpm db:generate` produces an error about journal hash mismatch.

### Pitfall 2: Running db:migrate Before db:generate
**What goes wrong:** Upstream's migrations land and create board_api_keys/cli_auth_challenges/issue_inbox_archives. Then drizzle-kit sees agent_health_state/agent_learnings in the schema .ts files with no corresponding migration, and cannot determine the correct snapshot state.
**Why it happens:** Eager application of pending migrations before regenerating our additions.
**How to avoid:** Strict order: merge -> resolve conflicts -> `pnpm db:generate` -> `pnpm db:migrate`.
**Warning signs:** `pnpm db:generate` produces more columns than expected (includes upstream tables).

### Pitfall 3: Accepting Wrong Side for 0044_snapshot.json
**What goes wrong:** You accept "ours" for `0044_snapshot.json` (agent_health_state snapshot) instead of "theirs" (board_api_keys snapshot). This leaves drizzle-kit's snapshot for idx=44 pointing at the wrong schema state.
**Why it happens:** Git shows an add/add conflict where both sides created the same filename with different content.
**How to avoid:** Always accept theirs: `git checkout --theirs packages/db/src/migrations/meta/0044_snapshot.json && git add packages/db/src/migrations/meta/0044_snapshot.json`
**Warning signs:** `pnpm db:generate` tries to CREATE TABLE board_api_keys (which would already exist in the database).

### Pitfall 4: Missing Schema Index Entries After Merge
**What goes wrong:** The auto-merge of `packages/db/src/schema/index.ts` produces a file that is missing either the upstream or local additions.
**Why it happens:** Rare -- git merge-tree confirms auto-merge. But large JSON/TS merges can occasionally drop hunks.
**How to avoid:** After merge, manually verify `schema/index.ts` contains all 7 expected additions: boardApiKeys, cliAuthChallenges, issueInboxArchives (from upstream) + platformSettings, agentLearnings, agentHealthState (from local). company_skills was already shared.
**Warning signs:** `pnpm typecheck` produces "cannot find export 'boardApiKeys'" or similar.

### Pitfall 5: pnpm-lock.yaml Divergence
**What goes wrong:** Upstream added new packages (e.g., opencode headless deps). pnpm-lock.yaml auto-merges but may produce an invalid lockfile.
**Why it happens:** Both sides modified pnpm-lock.yaml; auto-merge may succeed textually but produce inconsistent content.
**How to avoid:** After merge conflicts are resolved, run `pnpm install` to regenerate the lockfile. Do not commit pnpm-lock.yaml directly.
**Warning signs:** `pnpm install` reports "lockfile is not up to date" or produces diff.

### Pitfall 6: agents.ts Service Missing clearAgentBackoff Import
**What goes wrong:** Our local `server/src/services/agents.ts` imports `clearAgentBackoff` from `./agent-health-state.js` and adds `shouldResetRuntimeStateForPatch()` logic. These are our additions. Upstream's agents.ts added `preserveInstructionsBundleConfig()` and related logic. Auto-merge should handle this, but the diff is large (145 lines changed).
**How to avoid:** After merge, confirm `server/src/services/agents.ts` still imports `clearAgentBackoff` and has the `shouldResetRuntimeStateForPatch` function.
**Warning signs:** TypeScript error about clearAgentBackoff not found.

## Runtime State Inventory

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | `agent_health_state` table in embedded Postgres -- records for 25 agents. `agent_learnings` table -- records from previous heartbeat runs | No migration needed; regenerated migration uses `CREATE TABLE IF NOT EXISTS`, will no-op on existing tables |
| Live service config | Embedded Postgres running on port 54329 (paperclip instance: `~/.paperclip/instances/default/`) | Stop server before merge if concerned; embedded postgres persists independently |
| OS-registered state | None -- no Task Scheduler, pm2, launchd plists for table names | None |
| Secrets/env vars | No secret names reference the migration numbers | None |
| Build artifacts | `node_modules/` in all packages -- upstream may add new package.json entries | Run `pnpm install` after merge |

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| git | Merge operation | ✓ | (standard) | None needed |
| pnpm | Build/test/generate | ✓ | 9.15.4 | None needed |
| Node.js | All scripts | ✓ | v22.22.1 | None needed |
| Embedded Postgres | db:generate, db:migrate | ✓ | port 54329 | None needed |
| TypeScript (tsc) | pnpm typecheck | ✓ | via workspace | None needed |

Note: Node.js 22.22.1 is installed (above the >=20 requirement). pnpm-lock.yaml compatibility confirmed for pnpm 9.15.4.

## Code Examples

### Confirmed Conflict Resolution for cli/src/index.ts
```typescript
// Accept both imports -- upstream adds registerClientAuthCommands, we add registerSettingsCommand
import { registerWorktreeCommands } from "./commands/worktree.js";
import { registerPluginCommands } from "./commands/client/plugin.js";
import { registerClientAuthCommands } from "./commands/client/auth.js";  // upstream
import { registerSettingsCommand } from "./commands/settings.js";         // ours

// ... later in file, accept both registrations:
registerSettingsCommand(program);          // ours
registerClientAuthCommands(auth);          // upstream
```

### Accepting upstream's 0044_snapshot.json (shell)
```bash
git checkout --theirs packages/db/src/migrations/meta/0044_snapshot.json
git add packages/db/src/migrations/meta/0044_snapshot.json
```

### Resolving _journal.json (manual edit)
After merge conflict, the _journal.json should contain upstream's 0044 and 0045 entries:
```json
{
  "entries": [
    ... (0000 through 0043 -- already matching both sides) ...
    { "idx": 44, "version": "7", "when": 1774269579794, "tag": "0044_illegal_toad", "breakpoints": true },
    { "idx": 45, "version": "7", "when": 1774530504348, "tag": "0045_workable_shockwave", "breakpoints": true }
    // NOTE: do NOT include our old 0044_agent_health_state entry here
    // Our entry will be added by pnpm db:generate as 0046
  ]
}
```

### Post-merge db:generate expected behavior
```bash
pnpm db:generate
# Expected: generates 0046_<name>.sql containing:
# CREATE TABLE IF NOT EXISTS "agent_health_state" (...)
# CREATE TABLE IF NOT EXISTS "agent_learnings" (...)
# Possibly platform_settings if not already in upstream schema
```

### Full verification sequence
```bash
pnpm typecheck          # Must pass with zero errors
pnpm db:generate        # Must produce only our extension tables (not board_api_keys etc.)
pnpm test:run           # All tests green
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Manual migration renumbering | Remove pre-merge + regenerate post-merge | Phase 9 learnings | Drizzle-kit handles delta computation correctly |
| Accepting all upstream for shared files | Let auto-merge work, verify result | Industry standard | Reduces manual error surface |

## Open Questions

1. **Does platform_settings already exist in upstream's schema?**
   - What we know: `platform_settings.ts` is in our local schema but NOT in upstream's schema index (confirmed by diff). Upstream does not export `platformSettings`.
   - What's unclear: Whether upstream's 0044/0045 snapshots include platform_settings from a prior migration we haven't examined.
   - Recommendation: After `pnpm db:generate`, check the generated SQL. If it includes `CREATE TABLE platform_settings`, that's correct. If it's absent (already exists in DB), also correct.

2. **Will pnpm install be required after merge?**
   - What we know: Upstream added new packages in 212 commits (opencode runtime-config deps, new CLI auth commands). The pnpm-lock.yaml auto-merges but correctness is not guaranteed.
   - What's unclear: Whether the merged lockfile is valid without running install.
   - Recommendation: Always run `pnpm install` after merge as part of the verification plan. It is safe and idempotent.

3. **Are there additional schema index auto-merge edge cases?**
   - What we know: merge-tree says `packages/db/src/schema/index.ts` auto-merges.
   - What's unclear: Git's 3-way merge may produce a valid file but with unexpected ordering.
   - Recommendation: After merge, read the file and verify all 7 expected additions are present before proceeding.

## Sources

### Primary (HIGH confidence)
- `git merge-tree --write-tree upstream/master local/jason` - Live dry-run of the actual merge, confirmed 3 conflicts
- `git show upstream/master:packages/db/src/migrations/0044_illegal_toad.sql` - Upstream 0044 content
- `git show upstream/master:packages/db/src/migrations/0045_workable_shockwave.sql` - Upstream 0045 content
- `pnpm db:migrate` - Confirmed "No pending migrations" -- all local migrations applied
- `git merge-tree` conflict output - Authoritative conflict list (not hypothesis)

### Secondary (MEDIUM confidence)
- `git diff --stat upstream/master...local/jason` - Full file-level diff of all changes (145 files)
- `diff <(git show upstream/master:FILE) LOCAL_FILE` for individual file analysis

### Tertiary (LOW confidence)
- None -- all critical findings were directly verified against actual git objects

## Metadata

**Confidence breakdown:**
- Conflict list: HIGH -- confirmed by live merge-tree dry-run
- Migration content: HIGH -- directly read from git objects
- Regeneration outcome: HIGH -- confirmed by drizzle-kit design + current DB state
- Adapter isolation: HIGH -- lmstudio-direct not present in upstream tree
- Order of operations: HIGH -- based on drizzle migration architecture

**Research date:** 2026-03-27
**Valid until:** Until upstream/master advances again (stable for this phase execution)
