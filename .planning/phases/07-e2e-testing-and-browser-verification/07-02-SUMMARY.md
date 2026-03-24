---
phase: 07-e2e-testing-and-browser-verification
plan: "02"
subsystem: tests/e2e
tags: [playwright, e2e, smoke-tests, browser-verification]
dependency_graph:
  requires: []
  provides: [smoke-test-suite]
  affects: [tests/e2e/smoke.spec.ts]
tech_stack:
  added: []
  patterns: [playwright-page-error-listeners, redirect-as-failure-assertions, page-specific-success-signals]
key_files:
  created:
    - tests/e2e/smoke.spec.ts
  modified: []
decisions:
  - "beforeAll fetches existing companies first to avoid duplicate E2E company creation on repeated runs"
  - "Used text=New Agent with .first() since Agents.tsx renders the text in two places (button and empty state)"
  - "Morning Review success signal uses h1 locator with hasText for precision over generic text= selector"
metrics:
  duration: "~1 minute"
  completed: "2026-03-24"
  tasks_completed: 1
  files_changed: 1
---

# Phase 07 Plan 02: Playwright Smoke Tests Summary

Playwright smoke test spec covering the three critical UI pages (dashboard, agents list, morning review). Each test uses three error capture listeners, page-specific assertions, and redirect-as-failure URL checks on prefixed routes.

## One-liner

Playwright smoke tests with pageerror/console/requestfailed listeners and page-specific assertions for dashboard (Agents Enabled), agents list (New Agent), and morning review (Morning Review heading).

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Create smoke.spec.ts with page-specific assertions and error listeners | 45075403 | tests/e2e/smoke.spec.ts |

## What Was Built

`tests/e2e/smoke.spec.ts` -- a Playwright spec with three tests inside a `Smoke tests` describe block:

1. **dashboard page loads without errors** -- navigates to `/{prefix}/dashboard`, asserts URL still contains expected path, waits for "Agents Enabled" metric card text, checks morning review error text count is 0, then asserts all three error arrays are empty.

2. **agents list page loads without errors** -- navigates to `/{prefix}/agents/all`, asserts URL unchanged, waits for "New Agent" text, asserts all error arrays empty.

3. **morning review page loads without errors** -- navigates to `/{prefix}/morning-review`, asserts URL unchanged, waits for `h1` with "Morning Review" text, asserts "Failed to load morning review data." count is 0, asserts all error arrays empty.

**Shared setup (`beforeAll`):** Fetches existing companies via `GET /api/companies`. If any exist, uses `issuePrefix` from the first. If none exist, creates one via `POST /api/companies` with `{ name }` only and reads `issuePrefix` from the response.

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None. All three tests use real page navigation and real API calls with no hardcoded mock data.

## Self-Check: PASSED

- `tests/e2e/smoke.spec.ts` exists and has 165 lines (above 60-line minimum)
- `npx playwright test --list` returns 3 tests without parse errors
- Commit `45075403` verified in git log
