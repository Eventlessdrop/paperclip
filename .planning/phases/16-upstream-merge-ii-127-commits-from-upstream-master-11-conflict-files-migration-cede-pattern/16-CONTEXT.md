# Phase 16: Upstream Merge II -- Context

**Gathered:** 2026-04-03
**Status:** Ready for planning

<domain>
## Phase Boundary

Merge 127 commits from upstream/master into local/jason without breaking fork extensions. This is the second upstream merge (Phase 13 handled the first 212-commit merge). The goal is staying mergeable long-term with minimal drift from upstream.

</domain>

<decisions>
## Implementation Decisions

### Merge Philosophy
- **D-01:** Upstream is the foundation -- always accept their changes as the new baseline
- **D-02:** Our extensions layer on top -- keep all local/jason customizations (learnings, hermes adapter, orchestration, scheduling fixes)
- **D-03:** If upstream fixed something we also fixed -- prefer upstream's approach (less drift), adjust our code to work with it
- **D-04:** Minimal drift -- the goal is staying mergeable long-term, not building a divergent fork

### Migration Cede Strategy (same pattern as Phase 13)
- **D-05:** Remove our 0046_lush_frog_thor.sql (agent_health_state) + its snapshot before merge
- **D-06:** Accept upstream's 0046_smooth_sentinels.sql (document_revisions ALTER) at idx 0046
- **D-07:** After merge, run `pnpm db:generate` to regenerate agent_health_state as 0047
- **D-08:** Verify drizzle-kit delta excludes tables already in earlier migrations (agent_learnings in 0031, platform_settings in 0028)

### Hermes Adapter Conflict Resolution (CRITICAL FINDING)
- **D-09:** Upstream independently added the Hermes adapter (commits 1583a2d6, 582f4cea) -- this is NOT an add/add where upstream is empty
- **D-10:** Upstream has `hermes-paperclip-adapter ^0.2.0` -- we have `0.3.0`. Accept upstream's base, bump to 0.3.0 after merge
- **D-11:** Upstream's hermes config-fields.tsx only has instructions file field. Ours adds: model dropdown (from LM Studio), HERMES_HOME profile field, provider field, max turns. After accepting upstream base, add our extra fields back
- **D-12:** Upstream's registry.ts has hermesLocalAdapter WITHOUT listModels. Ours adds listHermesModels(). After accepting upstream base, add listModels back
- **D-13:** Upstream's adapter-utils types.ts already has detectModel -- no conflict on that field

### Conflict Resolution Strategy (per file)
- **D-14:** packages/adapter-utils/src/types.ts -- upstream already has our detectModel addition; accept upstream version
- **D-15:** packages/db/src/migrations/meta/0046_snapshot.json -- cede to upstream (accept theirs), regenerate ours as 0047
- **D-16:** packages/db/src/migrations/meta/_journal.json -- accept upstream entries through idx 0046, regenerate ours as 0047
- **D-17:** server/package.json -- accept upstream deps, then bump hermes-paperclip-adapter to 0.3.0
- **D-18:** server/src/adapters/registry.ts -- accept upstream (has hermes adapter base), add back listHermesModels + listModels field
- **D-19:** server/src/adapters/utils.ts -- accept upstream workspace/session fixes, keep our additions
- **D-20:** server/src/services/heartbeat.ts -- accept upstream workspace/session fixes (+205/-63), keep our scheduling/orchestration extensions (+459/-16). Different code regions, minimal overlap
- **D-21:** ui/src/adapters/hermes-local/config-fields.tsx -- accept upstream base (instructions file), add our extra fields (model dropdown, HERMES_HOME, provider, max turns)
- **D-22:** ui/src/adapters/hermes-local/index.ts -- accept upstream version (functionally identical to ours)
- **D-23:** ui/src/components/AgentConfigForm.tsx -- accept upstream (has hermes_local in adapter types), verify our isLocal addition is preserved
- **D-24:** vitest.config.ts -- keep both test project additions

### node_modules Patch
- **D-25:** The execute.js:247 patch (ctx.config fix) WILL be lost after pnpm install during merge. Re-apply it after pnpm install, or use `pnpm patch` to make it permanent. Prefer pnpm patch.

### Claude's Discretion
- Exact conflict resolution mechanics (3-way merge vs manual edits)
- Order of operations within each plan
- Whether to split into 2 plans (pre-merge cleanup + merge+resolve) or 3 plans (cleanup, merge, post-merge verify)

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 13 (Prior Merge -- Pattern Reference)
- `.planning/phases/13-upstream-merge/13-01-PLAN.md` -- Pre-merge cleanup and conflict resolution plan (the EXACT pattern to follow)
- `.planning/phases/13-upstream-merge/13-02-PLAN.md` -- Post-merge recovery: dependencies, migration regeneration, verification

### Hermes Adapter Integration
- `.planning/quick/260402-emt-hermes-local-adapter-integration/SUMMARY.md` -- Full hermes_local integration session summary
- `.planning/quick/260402-emt-hermes-local-adapter-integration/NEXT-SESSION-INVESTIGATION.md` -- Known issues and performance investigation queue

### Current State
- `.planning/STATE.md` -- Project state and accumulated decisions
- `.planning/ROADMAP.md` -- Phase 16 section has full conflict analysis table

### Upstream Changes
- `git log $(git merge-base HEAD upstream/master)..upstream/master --oneline` -- Full 127-commit history

</canonical_refs>

<code_context>
## Existing Code Insights

### Migration Cede Pattern (proven in Phase 13)
- Remove local migration SQL + snapshot before merge (git rm)
- Merge upstream (their migration lands cleanly at the ceded index)
- Run `pnpm db:generate` to regenerate local schema as next index
- Verify delta excludes already-migrated tables

### Hermes Adapter (both sides have it now)
- Upstream: basic hermes adapter with instructions file config field only
- Ours: richer with model dropdown, HERMES_HOME profile, provider, max turns, listHermesModels()
- Strategy: accept upstream base, layer our additions

### Heartbeat.ts (largest conflict file)
- Upstream: workspace reuse, session continuity (+205/-63 from merge base)
- Ours: priority scheduling, stale backoff clearing, scheduling metadata (+459/-16 from merge base)
- Different code regions -- workspace management vs scheduling/orchestration

### Integration Points
- `pnpm install` after merge resolves dependency changes
- `pnpm db:generate` after merge produces migration delta
- `pnpm typecheck` validates all TypeScript compiles
- `pnpm test:run` validates runtime behavior

</code_context>

<specifics>
## Specific Ideas

- Follow Phase 13 plan structure exactly (it worked well for the 212-commit merge)
- The hermes adapter overlap is the most interesting conflict -- upstream built the same feature independently
- Use `pnpm patch` for the execute.js:247 fix instead of re-patching node_modules manually

</specifics>

<deferred>
## Deferred Ideas

None -- discussion stayed within phase scope

</deferred>

---

*Phase: 16-upstream-merge-ii*
*Context gathered: 2026-04-03*
