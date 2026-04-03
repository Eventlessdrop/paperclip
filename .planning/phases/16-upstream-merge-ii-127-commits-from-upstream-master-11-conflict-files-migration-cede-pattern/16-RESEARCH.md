# Phase 16: Upstream Merge II -- Research

**Researched:** 2026-04-03
**Domain:** Git merge, conflict resolution, TypeScript monorepo, database migration cede pattern
**Confidence:** HIGH

## Summary

The upstream commit count has grown since the context file was written. As of the fetch run during this research, there are **173 commits** ahead of the merge base (up from 127). The 46 additional commits landed the workspace runtime controls feature, telemetry implementation, feedback voting, and several QoL/inbox fixes. These new commits changed **2 things that matter**: (1) the conflict count grew from 11 to **13** (new conflict: `server/src/index.ts`), and (2) upstream now ships `hermes-paperclip-adapter ^0.2.0` in its lockfile while we already have `0.3.0` installed.

The good news: `hermes-paperclip-adapter@0.3.0` already has the `ctx.config` fix built in at execute.js:247. The pnpm patch workaround (D-25 in CONTEXT.md) is **not needed**. The installed version already exports `listSkills`, `syncSkills`, `detectModel`, and the correct `sessionCodec` -- all as static ES module exports (type: "module", `./server` maps to `./dist/server/index.js`). The dynamic import workaround in our registry.ts can be replaced with upstream's static import.

The migration cede pattern is slightly different this time: upstream has **4** new migrations since the merge base (0046, 0047, 0048 beyond what we originally expected). Our local `0046_lush_frog_thor.sql` (agent_health_state) needs to cede to ALL of upstream's migrations -- landing as **0049** after the merge.

**Primary recommendation:** Follow the Phase 13 two-plan structure exactly. Plan 01: remove our 0046 migration artifacts, then merge and resolve 13 conflicts. Plan 02: pnpm install, db:generate (produces 0049), db:migrate, typecheck, tests, human verify.

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Upstream is the foundation -- always accept their changes as the new baseline
- **D-02:** Our extensions layer on top -- keep all local/jason customizations (learnings, hermes adapter, orchestration, scheduling fixes)
- **D-03:** If upstream fixed something we also fixed -- prefer upstream's approach (less drift), adjust our code to work with it
- **D-04:** Minimal drift -- the goal is staying mergeable long-term, not building a divergent fork
- **D-05:** Remove our 0046_lush_frog_thor.sql (agent_health_state) + its snapshot before merge
- **D-06:** Accept upstream's 0046_smooth_sentinels.sql (document_revisions ALTER) at idx 0046
- **D-07:** After merge, run `pnpm db:generate` to regenerate agent_health_state as 0047 [UPDATED: now becomes 0049 -- upstream has 0046, 0047, 0048]
- **D-08:** Verify drizzle-kit delta excludes tables already in earlier migrations (agent_learnings in 0031, platform_settings in 0028)
- **D-09:** Upstream independently added the Hermes adapter -- this is NOT an add/add where upstream is empty
- **D-10:** Upstream has `hermes-paperclip-adapter ^0.2.0` -- we have `0.3.0`. Accept upstream's base, bump to 0.3.0 after merge
- **D-11:** Upstream's hermes config-fields.tsx only has instructions file field. Ours adds model dropdown, HERMES_HOME profile field, provider field, max turns. After accepting upstream base, add our extra fields back
- **D-12:** Upstream's registry.ts has hermesLocalAdapter WITHOUT listModels. Ours adds listHermesModels(). After accepting upstream base, add listModels back
- **D-13:** Upstream's adapter-utils types.ts already has detectModel -- no conflict on that field
- **D-14:** packages/adapter-utils/src/types.ts -- upstream already has our detectModel addition; accept upstream version
- **D-15:** packages/db/src/migrations/meta/0046_snapshot.json -- cede to upstream (accept theirs), regenerate ours as 0047 [UPDATED: ours regenerates as 0049]
- **D-16:** packages/db/src/migrations/meta/_journal.json -- accept upstream entries through idx 0048, regenerate ours as 0049
- **D-17:** server/package.json -- accept upstream deps, then bump hermes-paperclip-adapter to 0.3.0
- **D-18:** server/src/adapters/registry.ts -- accept upstream (has hermes adapter base), add back listHermesModels + listModels field
- **D-19:** server/src/adapters/utils.ts -- accept upstream workspace/session fixes, keep our additions
- **D-20:** server/src/services/heartbeat.ts -- accept upstream workspace/session fixes, keep our scheduling/orchestration extensions
- **D-21:** ui/src/adapters/hermes-local/config-fields.tsx -- accept upstream base (instructions file), add our extra fields
- **D-22:** ui/src/adapters/hermes-local/index.ts -- accept upstream version (functionally identical to ours)
- **D-23:** ui/src/components/AgentConfigForm.tsx -- accept upstream (has hermes_local in adapter types), verify our isLocal addition is preserved
- **D-24:** vitest.config.ts -- keep both test project additions
- **D-25:** The execute.js:247 patch WILL be lost after pnpm install. Re-apply or use `pnpm patch`. [UPDATED: NOT NEEDED -- hermes 0.3.0 already has ctx.config fix built in]

### Claude's Discretion
- Exact conflict resolution mechanics (3-way merge vs manual edits)
- Order of operations within each plan
- Whether to split into 2 plans or 3 plans

### Deferred Ideas (OUT OF SCOPE)
None -- discussion stayed within phase scope
</user_constraints>

---

## Critical Updates from Research

> These findings SUPERSEDE the CONTEXT.md where they differ.

### Update 1: Commit count is 173, not 127
The merge base has 173 commits ahead since context was written 46 more were added. The phase name says 127 -- this is now stale. Plans should say 173.

### Update 2: Conflict count is 13, not 11
New conflict: `server/src/index.ts` (content conflict). Both sides modified the import block and startup recovery section. Resolution: accept upstream's new imports (feedbackService, initTelemetry, getTelemetryClient, createFeedbackTraceShareClientFromConfig), add back our imports (agentLearningService, reapOrphanedProcesses, inArray, heartbeatRuns, issues). Accept upstream's refactored shutdown block (telemetry flush + broader process.exit scope). Keep our startup orphan reap and pid tracking code.

### Update 3: Migration cede lands at 0049, not 0047
Upstream has 4 migrations since merge base:
- `0046_smooth_sentinels.sql` -- ALTER document_revisions
- `0047_overjoyed_groot.sql` -- CREATE feedback_exports table
- `0048_flashy_marrow.sql` -- ALTER routines ADD variables column

Our `0046_lush_frog_thor.sql` must cede to all three. After merge, `pnpm db:generate` will produce `0049_*.sql`.

### Update 4: execute.js:247 patch is NOT needed
`hermes-paperclip-adapter@0.3.0` (already installed) has `ctx.config ?? ctx.agent?.adapterConfig ?? {}` at line 247 -- the fix is upstream in the package itself. D-25 from CONTEXT.md is obsolete. No pnpm patch required.

### Update 5: Hermes 0.3.0 supports static imports
The package is `type: "module"` and exports `./server` as `./dist/server/index.js`. Upstream's static import pattern `import { execute, ... } from "hermes-paperclip-adapter/server"` works with 0.3.0. Our dynamic import workaround can be replaced.

### Update 6: registry.ts conflict is larger than expected
Our registry.ts removed `getAdapterSessionManagement` calls and added lmstudio_direct adapter. Upstream added openCodeModels, hermesListSkills, hermesSyncSkills, detectModelFromHermes, and `detectAdapterModel()` exported function. Both sides overlap heavily on the hermes adapter block and the import section. Manual merge required -- not a simple "accept theirs then add ours."

---

## Conflict Inventory (All 13)

### 1. `cli/src/index.ts` -- content conflict
**Base change:** Both sides independently added imports after `registerClientAuthCommands`.

| Side | What Was Added |
|------|---------------|
| Upstream | registerRoutineCommands, registerFeedbackCommands, initTelemetryFromConfigFile, flushTelemetry, cliVersion, `.version(cliVersion)` instead of `"0.2.7"`, telemetry hooks |
| Ours | `registerSettingsCommand` import + `registerSettingsCommand(program)` call |

**Resolution:** Accept upstream's full set of additions. Add back our `registerSettingsCommand` import and registration call. Keep both. Upstream's `.version(cliVersion)` replaces the hardcoded string -- keep that too.

### 2. `packages/adapter-utils/src/types.ts` -- content conflict
**Nature:** Both sides added `detectModel?` to `ServerAdapterModule` interface. Upstream adds after `getQuotaWindows`. Ours adds after `getQuotaWindows`. Same interface extension, slightly different JSDoc wording.

**Resolution:** Accept upstream version (D-14 confirmed valid). Both have the same `() => Promise<{ model: string; provider: string; source: string } | null>` signature.

### 3. `packages/db/src/migrations/meta/0046_snapshot.json` -- add/add conflict
**Nature:** We created 0046 snapshot for agent_health_state. Upstream created 0046 snapshot for document_revisions. Both sides added the same filename.

**Resolution:** Accept upstream's version (`git checkout --theirs`). Our schema regenerates at 0049.

### 4. `packages/db/src/migrations/meta/_journal.json` -- content conflict
**Upstream journal state:** 49 entries, indices 0-48. Last 4: idx 45 = `0045_workable_shockwave`, idx 46 = `0046_smooth_sentinels`, idx 47 = `0047_overjoyed_groot`, idx 48 = `0048_flashy_marrow`.

**Our journal state:** 47 entries, indices 0-46. Last entry: idx 46 = `0046_lush_frog_thor`.

**Resolution:** Pre-merge: remove our idx 46 entry from journal (and delete the SQL + snapshot). Post-merge: journal has upstream's 0-48. After `pnpm db:generate`: 0-49.

### 5. `server/package.json` -- content conflict
**Both sides changed the hermes version line** (upstream: `^0.2.0`, ours: `0.3.0`) **and** we added `@paperclipai/adapter-lmstudio-direct` as a new dependency. Upstream also added `preflight:workspace-links` scripts.

**Resolution:** Accept upstream's scripts (preflight:workspace-links). For dependencies: take upstream's full dep block, add back `@paperclipai/adapter-lmstudio-direct: "workspace:^"`, set `hermes-paperclip-adapter` to `0.3.0` (not `^0.2.0`).

### 6. `server/src/adapters/registry.ts` -- content conflict (COMPLEX)
**Upstream adds:**
- `openCodeModels` import from opencode adapter
- `hermesListSkills`, `hermesSyncSkills`, `detectModelFromHermes` from `"hermes-paperclip-adapter/server"` (static import)
- `detectAdapterModel()` exported function
- `listSkills`/`syncSkills`/`detectModel` on hermesLocalAdapter
- `openCodeModels` on openCodeLocalAdapter (replaces `models: []`)
- Removes `getAdapterSessionManagement` usage for multiple adapters
- Adds `getAdapterSessionManagement` import still present for `opencode_local`

**We add:**
- Dynamic import workaround for hermes (can now be replaced with static)
- `listHermesModels()` local function
- `listModels: listHermesModels` on hermesLocalAdapter
- lmstudio_direct adapter (full block with execute, testEnvironment, etc.)
- `lmStudioDirectAdapter` registration in adaptersByType
- `listClaudeModels` import from `./claude-models.js`
- Removed `getAdapterSessionManagement` for claude, codex, cursor, gemini, pi, opencode
- Removed `getQuotaWindows` for claude and codex

**Resolution strategy (based on D-18 and D-03):**
Start from upstream version (which has cleaner static imports). Then add back:
1. lmstudio_direct adapter (our addition -- not in upstream at all)
2. `listModels: listHermesModels` on hermesLocalAdapter (upstream has listSkills/syncSkills/detectModel but NOT listModels)
3. `listClaudeModels` import (for claude adapter listModels support)
4. `listModels: listClaudeModels` on claudeLocalAdapter
5. Registration of `lmStudioDirectAdapter` in adaptersByType map

Note: Our dynamic import workaround is now obsolete. Use upstream's static import pattern. The `getAdapterSessionManagement` removal is also in upstream -- no conflict there.

### 7. `server/src/adapters/utils.ts` -- content conflict
**Upstream changes:** Rewrites from `export { ... } from "..."` to explicit `export const X = serverUtils.X` pattern. Adds `buildInvocationEnvForLogs()` function. Adds `resolveCommandForLogs` export. Imports ChildProcess type.

**Our changes:** Adds `trackPid`/`untrackPid` imports. Adds `onChildSpawned` callback to `runChildProcess()`. Adds `void untrackPid(runId)` after call.

**Resolution:** Accept upstream's restructured export pattern. Add back our pid-tracking additions:
- `import { trackPid, untrackPid } from "../services/pid-tracker.js"` at top
- `onChildSpawned: (pid) => { void trackPid(runId, pid); }` in opts
- `void untrackPid(runId)` after the call and before return

### 8. `server/src/index.ts` -- content conflict (NEW -- not in CONTEXT.md)
**Upstream changes:**
- Expands single-line `heartbeatService` import to multi-line with `feedbackService` added
- Adds `createFeedbackTraceShareClientFromConfig` import
- Adds `initTelemetry, getTelemetryClient` import
- `initTelemetry({ enabled: config.telemetryEnabled })` call at server start
- `feedback` service instantiation and `feedbackExportService: feedback` passed to `createApp`
- Refactors shutdown handler: removes `if (embeddedPostgres && embeddedPostgresStartedByThisProcess)` guard, wraps in unconditional block, adds telemetry flush before postgres stop

**Our changes:**
- Adds `inArray` to drizzle import
- Adds `heartbeatRuns`, `issues` to `@paperclipai/db` imports
- Adds `agentLearningService` and `reapOrphanedProcesses` imports
- Replaces old startup recovery (single void chain) with our enhanced orphan reap, server_restart tagging, checkoutRunId clearing
- Calls `agentLearningService(db).decayStale()` periodically

**Resolution:** Conflicts occur at 2 regions:
1. Import block (lines 28-35): Take upstream's expanded import, add back our `inArray`, `heartbeatRuns`, `issues`, `agentLearningService`, `reapOrphanedProcesses`
2. Startup recovery block: Keep our enhanced startup recovery. Accept upstream's shutdown block restructuring (telemetry flush).

The two sides modify different regions within server startup: upstream modifies imports + shutdown, we modify imports + startup recovery. The import overlap is the conflict trigger.

### 9. `server/src/services/heartbeat.ts` -- content conflict (LARGE)
**Upstream changes (+216/-65):** Adds workspace session continuity functions (`applyPersistedExecutionWorkspaceConfig`, `buildRealizedExecutionWorkspaceFromPersisted`, `buildExecutionWorkspaceConfigSnapshot`), type imports (`ExecutionWorkspace`, `ExecutionWorkspaceConfig`, `ExecutionWorkspaceInput`, `RealizedExecutionWorkspace`), telemetry imports (`trackAgentFirstHeartbeat`, `getTelemetryClient`), `mergeExecutionWorkspaceConfig` import from execution-workspaces.

**Our changes (+459/-16):** Adds `untrackPid`, `isNull`, `platformSettings` imports. Adds `agentLearningService` import. Adds our exported functions (`shouldReapHeartbeatRunAsOrphan`, `shouldSkipAgentEnqueue`, constants). Adds `recordRunOutcome`, `getBackoffGate`, `isMaxRetriesExceeded`, `clearStaleTransientBackoff` from agent-health-state. Adds priority scheduling, working hours gate, stale backoff clearing, learning extraction.

**Key finding:** The two sides modify different regions. Upstream modifies the workspace management functions added near the top of the file and imports around lines 4-50. Our modifications are also in the import area AND throughout the function body (scheduling, learning). The import section overlap drives the conflict.

**Resolution:** Accept upstream's workspace and telemetry additions. Keep all our scheduling/orchestration/learning extensions. The regions can be combined with careful manual merge. The `reapOrphanedRuns` function signature in upstream is `opts?: { staleThresholdMs?: number }` while ours extends to `{ staleThresholdMs?, includeRunning?, excludeQueued? }` -- keep our extended version.

### 10. `ui/src/adapters/hermes-local/config-fields.tsx` -- add/add conflict
**Upstream version:** Only has "Agent instructions file" field with `ChoosePathButton`. Uses `hideInstructionsFile` prop guard. Does NOT have model dropdown, HERMES_HOME, provider, or max turns.

**Our version:** Has model dropdown from LM Studio, HERMES_HOME profile field, provider field, max turns. Does NOT have the instructions file field or `ChoosePathButton`.

**Resolution (D-21):** Build merged version: Start from upstream (instructions file + ChoosePathButton). Add back our model dropdown, HERMES_HOME, provider, and max turns fields. The instructions file field was in our Phase 13 hermes integration but our quick-work session accidentally dropped it -- this is a genuine add-back. Both sets of fields belong in the final component.

### 11. `ui/src/adapters/hermes-local/index.ts` -- add/add conflict
**Both versions are functionally identical.** Only difference is import order: upstream puts `buildHermesConfig` before `HermesLocalConfigFields`, ours swaps them. Exports are the same object.

**Resolution (D-22):** Accept upstream version.

### 12. `ui/src/components/AgentConfigForm.tsx` -- content conflict
**Upstream changes:** Adds `xhigh` thinking effort option for codex and opencode. Adds adapter-agnostic key preservation when switching adapter types. Adds `hermes_local` to `isLocal` check and `isHermesLocal` flag. Adds `detectedModel` query and model auto-detection UI for hermes. Updates `ENABLED_ADAPTER_TYPES` to add `hermes_local` (but NOT lmstudio_direct or openclaw_gateway). Adds `emittingRef` to prevent re-sync feedback loops.

**Our changes:** Adds `settingsApi` import and `platformSettings` query for working hours awareness. Adds `hermes_local` to `isLocal` check. Adds `lmstudio_direct` to `isLocal` check. Updates `ENABLED_ADAPTER_TYPES` to add `hermes_local`, `lmstudio_direct`, `openclaw_gateway`.

**Resolution (D-23):** Accept upstream as base. Add back:
- `settingsApi` import
- `platformSettings` query + `platformWorkingHoursActive`
- `lmstudio_direct` in `isLocal` check (upstream only has `hermes_local`)
- `lmstudio_direct` and `openclaw_gateway` in `ENABLED_ADAPTER_TYPES`

### 13. `vitest.config.ts` -- content conflict
**Upstream adds:** `packages/adapters/codex-local` (codex-local has vitest.config.ts in upstream)
**We add:** `packages/adapters/lmstudio-direct` (lmstudio-direct has vitest.config.ts confirmed)

**Resolution (D-24):** Include all additions:
```typescript
projects: [
  "packages/db",
  "packages/adapters/codex-local",
  "packages/adapters/opencode-local",
  "packages/adapters/lmstudio-direct",
  "server",
  "ui",
  "cli",
]
```

---

## Migration Cede Pattern (Phase 16 specific)

### Pre-merge removal
Remove before executing `git merge upstream/master`:
```bash
rm packages/db/src/migrations/0046_lush_frog_thor.sql
rm packages/db/src/migrations/meta/0046_snapshot.json
# Edit _journal.json: remove the entry with "idx": 46 and "tag": "0046_lush_frog_thor"
# Journal should end at idx 45 after removal
```

### After merge: upstream's 3 new migrations land cleanly
- idx 46: `0046_smooth_sentinels.sql` (ALTER document_revisions)
- idx 47: `0047_overjoyed_groot.sql` (CREATE feedback_exports)
- idx 48: `0048_flashy_marrow.sql` (ALTER routines ADD variables)

### After `pnpm db:generate`
Produces `0049_*.sql` containing:
- CREATE TABLE IF NOT EXISTS "agent_health_state"
- CREATE INDEX ON agent_health_state

**Must NOT contain:** board_api_keys, issue_inbox_archives, feedback_exports, feedback_votes, agent_learnings (already in 0031), platform_settings (already in 0028).

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Conflict markers removal | Manual sed/awk | `git checkout --theirs FILE` for pure add/add | Exact binary diff, no human error |
| Merge verification | Manual file inspection | `git grep -l "<<<<<<" -- "*.ts" "*.json" "*.sql"` | Catches missed markers |
| Migration content check | Manual SQL read | `grep "agent_health_state" packages/db/src/migrations/0049_*.sql` | Exact string match |
| Schema drift check | Manual comparison | `pnpm db:generate` with zero output = in sync | Drizzle computes exact delta |

---

## Auto-Merged Files Requiring Post-Merge Verification

These files auto-merge but must be checked after merge to confirm both upstream AND our extensions landed correctly:

| File | Upstream Addition | Our Addition | Risk |
|------|------------------|--------------|------|
| `server/src/services/index.ts` | `feedbackService`, `restartDesiredRuntimeServicesOnStartup` | `agentLearningService` | Check that our export at end of file survives |
| `packages/shared/src/constants.ts` | `gemini_local` in AGENT_ADAPTER_TYPES, new inbox/routine constants | `lmstudio_direct` in AGENT_ADAPTER_TYPES, LEARNING_* constants | Different positions -- should be safe |
| `packages/db/src/schema/index.ts` | `feedbackVotes`, `feedbackExports` | (no change) | Verify our agentHealthState, agentLearnings, platformSettings still exported |
| `ui/src/adapters/registry.ts` | `hermesLocalUIAdapter` | `lmStudioDirectUIAdapter`, `hermesLocalUIAdapter` | Both sides add hermes -- could double-register if auto-merge is naive |
| `ui/src/api/agents.ts` | `detectModel` endpoint, `AgentWakeupResponse` type | `workspaceFiles` endpoint | Different sections -- should be safe |
| `packages/shared/src/index.ts` | Many new type exports | Our learning exports | Both append to end -- verify all exports present |

**Special attention -- ui/src/adapters/registry.ts:**
Both sides add `hermesLocalUIAdapter`. The auto-merge sees this as a conflict candidate. The merge-tree output shows it as `Auto-merging` (not CONFLICT), but verify post-merge that hermesLocalUIAdapter appears only once and lmStudioDirectUIAdapter is also present.

---

## Architecture Patterns

### Two-Plan Structure (from Phase 13, proven)

**Plan 01: Pre-merge cleanup + merge + conflict resolution**
- Task 1: Remove 0046 migration artifacts, commit
- Task 2: `git merge upstream/master`, resolve 13 conflicts, complete merge commit
- Task 3: Post-merge verification of auto-merged files

**Plan 02: Post-merge recovery + verification**
- Task 1: `pnpm install`, `pnpm db:generate` (verify 0049), `pnpm db:migrate`, commit
- Task 2: `pnpm typecheck`, `pnpm test:run`, server boot verification
- Task 3: Human verification checkpoint

### Conflict Resolution Order (within Task 2)

Resolve in this order to minimize dependency issues:
1. `packages/db/src/migrations/meta/0046_snapshot.json` -- `git checkout --theirs` (pure accept)
2. `packages/db/src/migrations/meta/_journal.json` -- manual edit (accept upstream idx 0-48, remove our idx 46 entry)
3. `packages/adapter-utils/src/types.ts` -- `git checkout --theirs` (pure accept, D-14)
4. `ui/src/adapters/hermes-local/index.ts` -- `git checkout --theirs` (functionally identical, D-22)
5. `vitest.config.ts` -- manual merge (keep both additions)
6. `cli/src/index.ts` -- manual merge (upstream base + our `registerSettingsCommand`)
7. `server/package.json` -- manual merge (upstream scripts, our lmstudio-direct dep, 0.3.0 hermes)
8. `ui/src/adapters/hermes-local/config-fields.tsx` -- manual merge (upstream instructions field + our fields)
9. `ui/src/components/AgentConfigForm.tsx` -- manual merge (upstream base + our additions)
10. `server/src/adapters/utils.ts` -- manual merge (upstream restructure + our pid tracking)
11. `server/src/index.ts` -- manual merge (both import sets + our startup recovery + upstream shutdown)
12. `server/src/adapters/registry.ts` -- manual merge (COMPLEX -- upstream base + our lmstudio + listHermesModels)
13. `server/src/services/heartbeat.ts` -- manual merge (LARGEST -- upstream workspace types + our scheduling)

---

## Code Examples

### Migration journal removal (pre-merge)
```bash
# Verify journal state before removal
python3 -c "
import json
j = json.load(open('packages/db/src/migrations/meta/_journal.json'))
print(f'Entries: {len(j[\"entries\"])}, last idx: {j[\"entries\"][-1][\"idx\"]}')
"
# Expected: Entries: 47, last idx: 46

# Remove our migration artifacts
rm packages/db/src/migrations/0046_lush_frog_thor.sql
rm packages/db/src/migrations/meta/0046_snapshot.json
# Edit _journal.json to remove {"idx": 46, "tag": "0046_lush_frog_thor", ...} entry
# Journal should then end at idx 45

git add -u packages/db/src/migrations/0046_lush_frog_thor.sql
git add -u packages/db/src/migrations/meta/0046_snapshot.json
git add packages/db/src/migrations/meta/_journal.json
git commit -m "chore(16-01): remove local 0046 migration artifacts before upstream merge"
```

### Verify journal post-removal
```bash
python3 -c "
import json
j = json.load(open('packages/db/src/migrations/meta/_journal.json'))
last = j['entries'][-1]
print(f'Last entry: idx={last[\"idx\"]}, tag={last[\"tag\"]}')
assert last['idx'] == 45, f'Expected idx 45, got {last[\"idx\"]}'
assert '0046_lush_frog_thor' not in str(j), 'Old entry still present'
print('PASS')
"
```

### Execute merge
```bash
git fetch upstream
git merge upstream/master --no-edit
# Expected: 13 conflicts, do NOT abort
```

### Post-merge conflict marker check
```bash
git grep -l "<<<<<<" -- "*.ts" "*.tsx" "*.json" "*.sql"
# Must return empty -- if any files listed, they still have unresolved markers
```

### Migration verify after pnpm db:generate
```bash
# Find the generated file
MIGRATION=$(ls packages/db/src/migrations/0049_*.sql 2>/dev/null | head -1)
echo "Generated: $MIGRATION"

# Verify content
grep "agent_health_state" "$MIGRATION" && echo "PASS: agent_health_state present"

# Verify no upstream tables leaked in
! grep -q "board_api_keys\|issue_inbox_archives\|feedback_exports\|feedback_votes" "$MIGRATION" && echo "PASS: no upstream tables in our migration"
! grep -q "agent_learnings" "$MIGRATION" && echo "PASS: agent_learnings not duplicated (already in 0031)"
```

### Verify merged registry.ts
```bash
# Upstream additions preserved
grep -q "hermesListSkills" server/src/adapters/registry.ts && echo "PASS: hermesListSkills present"
grep -q "detectAdapterModel" server/src/adapters/registry.ts && echo "PASS: detectAdapterModel exported"

# Our additions preserved
grep -q "lmStudioDirectAdapter" server/src/adapters/registry.ts && echo "PASS: lmstudio adapter present"
grep -q "listHermesModels" server/src/adapters/registry.ts && echo "PASS: listHermesModels present"
grep -q "listModels: listHermesModels" server/src/adapters/registry.ts && echo "PASS: listModels wired"
```

### Verify merged heartbeat.ts
```bash
# Our scheduling extensions
grep -q "shouldSkipAgentEnqueue" server/src/services/heartbeat.ts && echo "PASS"
grep -q "agentLearningService" server/src/services/heartbeat.ts && echo "PASS"
grep -q "clearStaleTransientBackoff" server/src/services/heartbeat.ts && echo "PASS"
grep -q "getPlatformSettings" server/src/services/heartbeat.ts && echo "PASS"

# Upstream workspace continuity additions
grep -q "applyPersistedExecutionWorkspaceConfig" server/src/services/heartbeat.ts && echo "PASS"
grep -q "trackAgentFirstHeartbeat" server/src/services/heartbeat.ts && echo "PASS"
```

### Verify hermes config-fields.tsx merged correctly
```bash
# Upstream's instructions file field
grep -q "ChoosePathButton" ui/src/adapters/hermes-local/config-fields.tsx && echo "PASS: instructions file present"

# Our model dropdown
grep -q "HERMES_HOME" ui/src/adapters/hermes-local/config-fields.tsx && echo "PASS: HERMES_HOME field present"
grep -q "maxTurnsPerRun" ui/src/adapters/hermes-local/config-fields.tsx && echo "PASS: maxTurns field present"
```

---

## Common Pitfalls

### Pitfall 1: Forgetting the extra upstream migrations (0047, 0048)
**What goes wrong:** Executor removes 0046 artifacts and expects journal to end at idx 45, but does not account for upstream having 3 new migrations. After merge, db:generate targets the wrong base snapshot.
**Why it happens:** CONTEXT.md was written when upstream had 0046 as the last migration. Two more were added.
**How to avoid:** Journal ends at idx 45 after pre-merge cleanup. After merge: journal has idx 0-48. `pnpm db:generate` produces 0049.
**Warning signs:** If db:generate produces a file at index other than 49, something is wrong.

### Pitfall 2: Double-applying agent_learnings or platform_settings
**What goes wrong:** `pnpm db:generate` produces 0049 that includes `CREATE TABLE agent_learnings` or `CREATE TABLE platform_settings`.
**Why it happens:** Snapshot mismatch after merge. Drizzle computes delta from wrong snapshot.
**How to avoid:** Verify 0049 content BEFORE running db:migrate. These tables are in 0031 and 0028 respectively -- they must not appear in 0049.
**Warning signs:** 0049 SQL file contains "agent_learnings" or "platform_settings".

### Pitfall 3: Hermes double-registration in ui/src/adapters/registry.ts
**What goes wrong:** Both sides add `hermesLocalUIAdapter` -- auto-merge produces two registrations.
**Why it happens:** Git auto-merges both additions without knowing they're duplicates.
**How to avoid:** After merge, check that `hermesLocalUIAdapter` appears exactly once in the uiAdapters array. `lmStudioDirectUIAdapter` should appear once.
**Warning signs:** `grep -c "hermesLocalUIAdapter" ui/src/adapters/registry.ts` returns more than 2 (import + array entry).

### Pitfall 4: Dynamic hermes import persisting after merge
**What goes wrong:** Our old dynamic import workaround (`const hermesServer = await import("hermes-paperclip-adapter/server")`) conflicts with upstream's static import pattern.
**Why it happens:** We added the dynamic workaround because tsx had trouble with static ESM imports of this package. Upstream uses static imports.
**How to avoid:** In registry.ts, switch to upstream's static import pattern. Hermes 0.3.0 is a proper ESM module -- static imports work.
**Warning signs:** Two different import styles for hermes-paperclip-adapter/server in the same file.

### Pitfall 5: Missing execute.js patch after pnpm install
**What goes wrong:** Executor applies pnpm patch for execute.js:247 as specified in D-25, but this is WRONG for 0.3.0.
**Why it happens:** D-25 was written before we confirmed 0.3.0 already has the fix.
**How to avoid:** Do NOT apply any hermes patch. Line 247 in 0.3.0 already reads `const config = (ctx.config ?? ctx.agent?.adapterConfig ?? {})`.
**Warning signs:** None needed -- the patch is simply not required.

### Pitfall 6: Conflict markers in JSON files
**What goes wrong:** JSON conflict markers are easy to miss in `_journal.json` because the file is large and editors may not highlight JSON syntax errors.
**Why it happens:** JSON files with conflict markers cause silent parse failures at runtime.
**How to avoid:** After resolving `_journal.json`, run `python3 -m json.tool packages/db/src/migrations/meta/_journal.json > /dev/null && echo "valid JSON"` before git add.

---

## State of the Art

| Old Pattern | Current Pattern | When Changed | Impact |
|-------------|-----------------|--------------|--------|
| Static hermes import broken (tsx ESM issue) | Static import works (hermes 0.3.0 is proper ESM) | hermes 0.3.0 | Remove dynamic import workaround in registry.ts |
| execute.js:247 uses `ctx.adapterConfig` | execute.js:247 uses `ctx.config ?? ctx.agent?.adapterConfig` | hermes 0.3.0 | No patch needed |
| `getAdapterSessionManagement` used per adapter | Removed from individual adapter definitions | Upstream PR | Accept upstream removal |
| Hardcoded CLI version `"0.2.7"` | `cliVersion` imported from `./version.js` | Upstream canary | Accept upstream change |

---

## Environment Availability

> This phase is purely git merge + TypeScript compilation. No external dependencies beyond what's already installed.

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| git | merge execution | ✓ | (system) | -- |
| node / pnpm | pnpm install, build | ✓ | 20+ / 9.15.4 | -- |
| hermes-paperclip-adapter | pnpm install resolves | ✓ | 0.3.0 installed | -- |
| PostgreSQL | db:migrate, server start | ✓ | embedded-postgres | -- |

**No blocking dependencies.**

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 3.0.5 |
| Config file | `vitest.config.ts` (root) |
| Quick run command | `pnpm vitest run server/src/__tests__/heartbeat-process-recovery.test.ts` |
| Full suite command | `pnpm test:run` |

### Phase Gate Tests

| Area | Test Command | File Exists? |
|------|-------------|-------------|
| No conflict markers | `git grep -l "<<<<<<" -- "*.ts" "*.tsx" "*.json" "*.sql"` | N/A (shell check) |
| Migration content | `grep "agent_health_state" packages/db/src/migrations/0049_*.sql` | After generate |
| TypeScript | `pnpm typecheck` | Existing |
| Full test suite | `pnpm test:run` | Existing |
| Server boot | `timeout 15 pnpm dev:server 2>&1 \| grep -q "listen"` | N/A (runtime) |

### Sampling Rate
- **After Task 2 (conflict resolution):** `git grep -l "<<<<<<" -- "*.ts" "*.tsx" "*.json" "*.sql"` must be empty
- **After Task 1 Plan 02 (db:generate):** Migration file exists at 0049, content verified
- **Phase gate (Plan 02 Task 2):** `pnpm typecheck && pnpm test:run` both green

---

## Sources

### Primary (HIGH confidence)
- Live git analysis: `git merge-tree --write-tree upstream/master HEAD` -- current conflict list
- Live git diff: `git diff $MERGE_BASE upstream/master -- <file>` for each conflict file
- `hermes-paperclip-adapter@0.3.0` installed package examination (`node_modules/hermes-paperclip-adapter/`)
- Phase 13 plans (`.planning/phases/13-upstream-merge/13-01-PLAN.md`, `13-02-PLAN.md`) -- proven pattern

### Secondary (MEDIUM confidence)
- `git log $MERGE_BASE..upstream/master --oneline` -- upstream commit history

### Tertiary (LOW confidence)
- None required -- all findings are from direct code inspection

---

## Metadata

**Confidence breakdown:**
- Conflict inventory: HIGH -- verified by live `git merge-tree` run
- Migration cede target (0049): HIGH -- verified upstream journal has 49 entries ending at idx 48
- Hermes 0.3.0 static import: HIGH -- verified `package.json exports` and `dist/server/index.js`
- Execute.js patch not needed: HIGH -- verified line 247 in installed 0.3.0 already has the fix
- Auto-merge file safety: MEDIUM -- merge-tree confirms auto-merging but content not verified until post-merge

**Research date:** 2026-04-03
**Valid until:** 2026-04-10 (upstream moves fast -- refetch before execution)
