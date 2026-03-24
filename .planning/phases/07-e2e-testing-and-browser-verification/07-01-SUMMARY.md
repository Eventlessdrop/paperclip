---
phase: 07-e2e-testing-and-browser-verification
plan: "01"
subsystem: testing
tags: [playwright, e2e, agent-detail, regression]
dependency_graph:
  requires: []
  provides: [agent-detail-e2e-tests]
  affects: [tests/e2e/]
tech_stack:
  added: []
  patterns: [page.request API setup, role/text locators, beforeAll shared setup]
key_files:
  created:
    - tests/e2e/agent-detail.spec.ts
  modified: []
decisions:
  - "SKIP_LLM declared but not used as invoke guard -- invoke endpoint returns run immediately, no LLM needed"
  - "company creation sends { name } only -- issuePrefix is read from response, not passed as input"
  - "lmstudio_direct chosen as adapter type -- requires no API keys, fails gracefully when LM Studio not running"
  - "beforeAll shared setup pattern chosen over per-test setup -- avoids repeated company/agent creation"
  - "apiBase constructed from fixed port constant to avoid page.url() scope issues in test body"
metrics:
  duration: "3 minutes"
  completed: "2026-03-24"
  tasks_completed: 1
  files_changed: 1
---

# Phase 07 Plan 01: Agent Detail Page E2E Tests Summary

Playwright E2E spec for agent detail page with 4 test cases: page load, empty runs tab, invoke button URL navigation, and runs list API verification using page.request setup pattern and issuePrefix-based routing.

## What Was Built

`tests/e2e/agent-detail.spec.ts` -- 4 Playwright tests covering the agent detail page critical flows that have caused regressions (runs not showing, invoke silently skipping, status icons wrong).

**Test cases:**
1. "agent detail page loads and shows agent name" -- navigates to `/:issuePrefix/agents/:ref`, asserts h2 contains agent name, no error boundary
2. "runs tab shows no runs for fresh agent" -- asserts "No runs yet." visible for brand-new agent
3. "invoke button queues a run and navigates to run detail URL" -- clicks Run Heartbeat, asserts URL matches `/runs/` within 10s (not guarded by SKIP_LLM)
4. "runs list shows runs via API verification after invoke" -- POSTs invoke via page.request, verifies heartbeat-runs API returns a run, asserts "No runs yet." is gone

**Setup pattern:** `beforeAll` creates a fresh company (name only, no prefix) and a `lmstudio_direct` worker agent via REST API. Company `issuePrefix` is read from the response and used in all navigation URLs.

## Deviations from Plan

None - plan executed exactly as written.

The RESEARCH.md noted a potential pitfall about the `agentStatusRes` variable scope (Test 3 needed `apiBase` reconstructed from port constant, not from `page.url()` since page was at blank before navigation). Handled cleanly during implementation.

## Known Stubs

None. All tests make real API calls against the running server with no hardcoded or mocked data.

## Self-Check: PASSED

- tests/e2e/agent-detail.spec.ts: FOUND
- Commit 1c955383: FOUND (`git log --oneline | grep 1c955383`)
- `grep -c "test(" tests/e2e/agent-detail.spec.ts` = 4
- `grep -c "SKIP_LLM" tests/e2e/agent-detail.spec.ts` = 1
- `npx playwright test --config tests/e2e/playwright.config.ts agent-detail.spec.ts --list` = 4 tests listed, no errors
