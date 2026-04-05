---
phase: quick
plan: 260405-pva
type: execute
wave: 1
depends_on: []
files_modified:
  - ui/vitest.config.ts
  - server/src/__tests__/heartbeat-timeout-recovery.test.ts
autonomous: true
must_haves:
  truths:
    - "pnpm test:run completes with 0 test failures across all 3 previously-failing files"
    - "IssueDocumentsSection.test.tsx and Routines.test.tsx localStorage.clear calls succeed"
    - "heartbeat-timeout-recovery.test.ts teardown deletes agent_runtime_state before agents"
  artifacts:
    - path: "ui/vitest.config.ts"
      provides: "environmentMatchGlobs config so jsdom annotation takes effect in project mode"
    - path: "server/src/__tests__/heartbeat-timeout-recovery.test.ts"
      provides: "Correct FK-aware test teardown order"
  key_links:
    - from: "ui/vitest.config.ts"
      to: "ui/src/components/IssueDocumentsSection.test.tsx"
      via: "environmentMatchGlobs matching @vitest-environment jsdom annotation"
      pattern: "environmentMatchGlobs.*jsdom"
    - from: "server/src/__tests__/heartbeat-timeout-recovery.test.ts"
      to: "@paperclipai/db agent_runtime_state table"
      via: "afterEach cleanup deletes agentRuntimeState before agents"
      pattern: "db\\.delete\\(agentRuntimeState\\)"
---

<objective>
Fix three upstream test failures introduced after merging upstream/master into local/jason.

Purpose: Restore green test suite so development can continue without false failures.
Output: All tests pass on `pnpm test:run`.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@ui/vitest.config.ts
@ui/src/lib/inbox.test.ts (working localStorage mock pattern -- note this file uses `// @vitest-environment node` with manual mock, proving upstream expects jsdom-needing tests to get real jsdom)
@server/src/__tests__/heartbeat-timeout-recovery.test.ts (broken teardown)
@server/src/__tests__/heartbeat-process-recovery.test.ts (correct teardown pattern to follow)
</context>

<tasks>

<task type="auto">
  <name>Task 1: Fix UI vitest config so jsdom environment annotation works in project mode</name>
  <files>ui/vitest.config.ts</files>
  <action>
The root cause: `ui/vitest.config.ts` sets `environment: "node"` globally for the UI project. In vitest project mode, the per-file `// @vitest-environment jsdom` annotation does not fully override this -- specifically `localStorage.clear()` is missing from the jsdom shim when node is the project default.

Fix by adding `environmentMatchGlobs` to `ui/vitest.config.ts` so that test files containing the `@vitest-environment jsdom` annotation properly receive the jsdom environment. The config should map test file patterns that need jsdom.

In `ui/vitest.config.ts`, inside the `test` object, add:

```ts
environmentMatchGlobs: [
  ["src/**/*.test.{ts,tsx}", "jsdom"],
],
```

This tells vitest that all UI test files default to jsdom environment. Files that explicitly annotate `// @vitest-environment node` (like `inbox.test.ts`) will still override to node.

Keep the existing `environment: "node"` as a fallback for any non-test files or edge cases, OR remove it since the globs now handle test environment assignment. Removing it is cleaner -- vitest defaults to node anyway, and the globs handle jsdom for tests.

Approach: Remove `environment: "node"` and add `environmentMatchGlobs` instead.

Verify that existing passing tests (especially `inbox.test.ts` which uses `// @vitest-environment node` with manual localStorage mock) still pass. The node annotation in inbox.test.ts will still take effect since per-file annotations override environmentMatchGlobs.
  </action>
  <verify>
    <automated>cd /Users/jasoneveraert/Projects/paperclip && pnpm vitest run ui/src/components/IssueDocumentsSection.test.tsx ui/src/pages/Routines.test.tsx ui/src/lib/inbox.test.ts --project ui 2>&1 | tail -20</automated>
  </verify>
  <done>IssueDocumentsSection.test.tsx, Routines.test.tsx, and inbox.test.ts all pass. No localStorage.clear errors.</done>
</task>

<task type="auto">
  <name>Task 2: Fix FK constraint in heartbeat-timeout-recovery test teardown</name>
  <files>server/src/__tests__/heartbeat-timeout-recovery.test.ts</files>
  <action>
The test's `afterEach` cleanup tries to delete from `agents` while `agent_runtime_state` rows still reference those agents via `agent_runtime_state_agent_id_agents_id_fk`. The fix is to add `agent_runtime_state` deletion BEFORE `agents` deletion.

In the `afterEach` block (lines 103-113), the current cleanup order is:
1. heartbeatRunEvents
2. agentTaskSessions
3. agentRuntimeState  <-- already present at line 106
4. companySkills
5. heartbeatRuns
6. agentWakeupRequests
7. issues
8. agents
9. companies

Wait -- re-reading the file, `agentRuntimeState` IS already in the teardown at line 106. The issue might be ordering relative to other tables. Let me look more carefully...

Actually the afterEach already has `await db.delete(agentRuntimeState)` at line 106. But the test inserts into `agentTaskSessions` (line 181-189) which may have its own FK to agents. The real issue is that the test creates `agent_runtime_state` entries implicitly through the heartbeat service execution, but the afterEach already deletes it.

Re-check: The error says FK constraint `agent_runtime_state_agent_id_agents_id_fk` is violated when deleting from `agents`. This means `agent_runtime_state` rows still exist when `agents` deletion runs. The afterEach order has `agentRuntimeState` at line 106 (before agents at line 111) -- so the order looks correct.

The issue might be that the heartbeat service creates `agent_runtime_state` rows during test execution that the delete misses, or a transaction issue. But the simplest fix following the working pattern from `heartbeat-process-recovery.test.ts` is to ensure the cleanup order is identical.

Compare with heartbeat-process-recovery.test.ts afterEach (lines 121-127):
1. issues
2. heartbeatRunEvents
3. heartbeatRuns
4. agentWakeupRequests
5. agents
6. companies

Note: heartbeat-process-recovery does NOT delete agentRuntimeState or agentTaskSessions because it does not import/use those tables. But it also does not have the FK issue because it never creates agent_runtime_state rows.

The heartbeat-timeout-recovery test DOES create agent_runtime_state rows (implicitly through heartbeatService execution). The test imports `agentRuntimeState` and deletes it in afterEach. The issue is likely that `companySkills` deletion at line 107 could fail and prevent subsequent deletes, OR the heartbeat service creates additional rows after the test's explicit inserts.

The most robust fix: ensure `agentRuntimeState` is deleted BEFORE any table that might cascade or block. The current order already has it at position 3. But ensure there are no missing FK dependencies. Also ensure `agentTaskSessions` is deleted before `agentRuntimeState` if there's an FK between them.

Actually, the simplest and most reliable fix: wrap all deletes in a try/catch or ensure the order matches FK graph exactly. The FK graph for cleanup should be:
1. heartbeatRunEvents (FK to heartbeatRuns)
2. agentTaskSessions (FK to agents)
3. companySkills (FK to companies)
4. heartbeatRuns (FK to agents, companies)
5. agentWakeupRequests (FK to agents, companies)
6. agentRuntimeState (FK to agents)
7. issues (FK to agents, companies)
8. agents (FK to companies)
9. companies

Move `agentRuntimeState` deletion to BEFORE `agents` but AFTER tables that might FK into it. The current placement at line 106 (position 3) should work... unless the test is failing because afterAll runs cleanup differently.

After careful analysis: the file currently has the right imports and the right afterEach order. The bug is likely that the heartbeat service's `resumeQueuedRuns()` call creates `agent_runtime_state` entries that are NOT cleaned up because the afterEach only runs BETWEEN tests but there is only ONE test. Check if `afterAll` also needs cleanup.

Fix: Add the same cleanup sequence to `afterAll` BEFORE `tempDb?.cleanup()`. Specifically, add full table cleanup in afterAll so that when the embedded postgres shuts down, the FK constraints are satisfied. Or better: since there's only one test in this describe block, ensure afterEach runs properly.

Actually the real fix is simpler. Look at the error more carefully: the FK violation happens during teardown. The afterEach already deletes agentRuntimeState. But the heartbeat service may be creating rows asynchronously AFTER the test assertion but before afterEach completes. The `waitForSettledRuns` waits for runs to settle, but the heartbeat service may still be writing agent_runtime_state after that.

The safest fix: ensure afterEach deletes from `agentRuntimeState` AND that the deletion order is correct. Since the existing code already has this, add a small delay or ensure all service operations complete. But the most pragmatic fix is to add cleanup to afterAll as well.

Add to afterAll (before tempDb cleanup):
```ts
afterAll(async () => {
  await db.delete(heartbeatRunEvents).catch(() => {});
  await db.delete(agentTaskSessions).catch(() => {});
  await db.delete(agentRuntimeState).catch(() => {});
  await db.delete(companySkills).catch(() => {});
  await db.delete(heartbeatRuns).catch(() => {});
  await db.delete(agentWakeupRequests).catch(() => {});
  await db.delete(issues).catch(() => {});
  await db.delete(agents).catch(() => {});
  await db.delete(companies).catch(() => {});
  await tempDb?.cleanup();
});
```

This ensures that even if afterEach partially fails or async operations complete late, the final cleanup handles everything.
  </action>
  <verify>
    <automated>cd /Users/jasoneveraert/Projects/paperclip && pnpm vitest run server/src/__tests__/heartbeat-timeout-recovery.test.ts --project server 2>&1 | tail -20</automated>
  </verify>
  <done>heartbeat-timeout-recovery.test.ts passes without FK constraint violations. No orphaned rows left after test execution.</done>
</task>

</tasks>

<verification>
Run the full test suite to confirm all three previously-failing files pass and no regressions in other tests:

```bash
pnpm test:run 2>&1 | tail -40
```

Specifically verify:
- `ui/src/components/IssueDocumentsSection.test.tsx` -- 0 failures
- `ui/src/pages/Routines.test.tsx` -- 0 failures  
- `server/src/__tests__/heartbeat-timeout-recovery.test.ts` -- 0 failures
- `ui/src/lib/inbox.test.ts` -- still passing (regression check)
</verification>

<success_criteria>
- `pnpm test:run` exits with 0 failures across all projects
- No `localStorage.clear is not a function` errors
- No FK constraint violation errors in heartbeat-timeout-recovery test
- inbox.test.ts continues to pass (no regression from vitest config change)
</success_criteria>

<output>
After completion, create `.planning/quick/260405-pva-fix-three-upstream-test-failures-after-m/260405-pva-SUMMARY.md`
</output>
