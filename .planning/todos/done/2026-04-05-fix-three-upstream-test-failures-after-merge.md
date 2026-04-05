---
created: 2026-04-05T09:31:52.795Z
title: Fix three upstream test failures after merge
area: testing
files:
  - ui/src/components/IssueDocumentsSection.test.tsx:224
  - ui/src/pages/Routines.test.tsx:307
  - server/src/__tests__/heartbeat-timeout-recovery.test.ts
  - ui/vitest.config.ts
---

## Problem

After merging upstream/master into local/jason, `pnpm test:run` has 3 failing test files:

**1. `ui/src/components/IssueDocumentsSection.test.tsx` (2 failures)**
Error: `window.localStorage.clear is not a function`
The test has `// @vitest-environment jsdom` annotation but `localStorage.clear()` is not available. Root cause: `ui/vitest.config.ts` sets `environment: "node"`, and the per-file annotation does not appear to be overriding it cleanly in vitest project mode.

**2. `ui/src/pages/Routines.test.tsx` (2 failures)**
Same `localStorage.clear()` issue at line 307 -- also has `// @vitest-environment jsdom` annotation.

**3. `server/src/__tests__/heartbeat-timeout-recovery.test.ts` (1 failure)**
Error: `update or delete on table "agents" violates foreign key constraint "agent_runtime_state_agent_id_agents_id_fk"`
This is an untracked file (never committed). The test teardown tries to delete agents without first deleting from `agent_runtime_state`. Classic FK deletion order bug in test cleanup.

Note: These failures are NOT caused by our conflict resolutions. Typecheck passes clean. The `heartbeat-timeout-recovery.test.ts` file is untracked -- it needs to be fixed AND committed.

## Solution

**For #1 and #2 (localStorage in jsdom):**
Option A: Add `vitest-environment` override support to `ui/vitest.config.ts` (bump to `environmentMatchGlobs` or remove the `environment: "node"` default so jsdom annotation works).
Option B: Add a `localStorage` mock to the vitest setup file for those specific tests.
Check if upstream passes these -- if so, the issue is our `ui/vitest.config.ts` override.

**For #3 (FK constraint in heartbeat-timeout-recovery.test.ts):**
Fix the test teardown to delete from `agent_runtime_state` before deleting agents (same pattern used in `heartbeat-process-recovery.test.ts`). Then commit the file.
