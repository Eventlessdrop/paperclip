---
phase: 7
reviewers: [codex]
reviewed_at: 2026-03-24T02:15:00Z
plans_reviewed: [07-01-PLAN.md, 07-02-PLAN.md]
---

# Cross-AI Plan Review -- Phase 7

## Codex Review (OpenAI o4-mini via @openai/codex exec)

**Plan 07-01**

**Summary**
This plan is well-scoped around the highest-value UI regression surface and it is grounded in the real route/API shape. The main problem is that two of the most important assertions are either skipped by default or only verified indirectly, so the plan as written can report success while still missing the exact regressions Phase 7 is supposed to catch.

**Strengths**
- Reuses the established Playwright pattern from the existing onboarding test instead of inventing a second test style.
- Uses company-prefixed routes, which matches the real router shape in ui/src/App.tsx.
- Uses API setup instead of UI setup, which keeps the tests focused on the agent-detail behavior.
- Correctly targets the real invoke flow: the UI navigates to a run URL on success and shows a skip error otherwise.

**Concerns**
- HIGH: The plan says to create companies with `{ name, prefix? }`, but the actual create-company schema does not accept `prefix`; the server auto-generates `issuePrefix`. That part of the plan is already inconsistent with the code.
- HIGH: The invoke-button test is skipped by default via `SKIP_LLM`, but the behavior being tested is run creation/navigation, not LLM output. The backend returns a run or `{status:"skipped"}` immediately. Skipping this by default removes one of the core phase goals from normal runs.
- HIGH: E2ET-03 is not really covered. The plan verifies run status via API, but the requirement is about status icon rendering. An API-only assertion will not catch a broken icon map or wrong icon/color wiring.
- MEDIUM: The setup allows `beforeAll` shared data. That makes the empty-state test and the invoke/runs tests order-dependent if they reuse the same agent.
- MEDIUM: Test 4 allows `skipped` to short-circuit coverage. For a newly created idle agent, a skipped invoke should usually be treated as failure, not as an acceptable branch.
- LOW: The plan requires a summary file, but that output is not reflected in `files_modified` or the acceptance criteria.

**Suggestions**
- Make company creation match the actual API: send only `{ name }`, then read `company.issuePrefix` from the response.
- Do not guard the invoke/navigation test with `SKIP_LLM`. Guard only assertions that depend on transcript content or successful model completion.
- Require isolated test data per test, or at minimum create a fresh agent per test case within one shared company.
- Treat `{ status: "skipped" }` as a failure for the fresh-agent invoke path after verifying the agent is idle.
- Use `expect.poll` for run appearance instead of assuming the runs list is immediately queryable.

**Risk Assessment**
HIGH. The plan can pass without exercising the default invoke path and without actually validating the status-icon requirement.

---

**Plan 07-02**

**Summary**
This plan is directionally good for cheap page-load regression coverage, but it conflates two different deliverables: an automated Playwright smoke spec and the separate post-execution MCP/live-app smoke check. It also uses crash heuristics that are too generic for this UI.

**Strengths**
- Focuses on the right cheap pages: dashboard, agents list, and morning review.
- Uses company-prefixed routes that match the real board routes.
- Adding `pageerror` listeners is worthwhile for catching uncaught runtime exceptions.
- Keeps assertions intentionally shallow, which is appropriate for smoke coverage.

**Concerns**
- HIGH: The plan does not actually cover the separate "post-execution browser smoke test using Playwright MCP on the live app" deliverable.
- HIGH: The proposed error-boundary assertions are too generic for this codebase. Dashboard and Agents render raw query error messages, not a standard boundary string. A generic "Something went wrong" check will miss many real failures.
- MEDIUM: `pageerror` alone is not enough for esbuild/dev-server failures. Those often surface as console errors or failed requests rather than uncaught exceptions.
- MEDIUM: "body is not empty" is a very weak signal because the app shell can render while page content is broken.
- MEDIUM: Allowing redirects from prefixed routes as "still valid" weakens the test.

**Suggestions**
- Split the deliverable explicitly: `tests/e2e/smoke.spec.ts` for automated coverage, plus a separate documented procedure or agent-browser script for post-execution live-app checks.
- Add `page.on("console")` filtering for `error` messages and `page.on("requestfailed")` alongside `pageerror`.
- Use page-specific failure checks instead of generic boundary text:
  - Dashboard: assert a stable signal like `Agents Enabled` or the empty-state copy
  - Agents: assert `New Agent` or the empty-state copy
  - Morning Review: assert the `Morning Review` heading, fail on `Failed to load morning review data.`
- Do not treat unexpected redirects on prefixed routes as acceptable.

**Risk Assessment**
HIGH. The page-load spec is useful, but the plan does not fully satisfy the phase's second deliverable, and the proposed assertions are too weak to reliably catch "compiles but crashes" regressions.

---

## Consensus Summary

(Single reviewer -- no cross-reviewer consensus possible. Codex findings stand alone.)

### Key Concerns (Priority Order)

1. **Invoke test skipped by default** -- The `SKIP_LLM` guard hides the invoke-button test, but the behavior being tested (run creation, URL navigation) doesn't require LLM. This defeats the purpose.
2. **Company creation schema mismatch** -- Plan says `{ name, prefix? }` but API doesn't accept `prefix`. Tests will fail or silently ignore the prefix.
3. **Post-execution live-app smoke test missing** -- Plan 07-02 covers automated Playwright specs but doesn't address the separate deliverable of checking the already-running app via agent-browser/MCP.
4. **Generic error assertions too weak** -- "Something went wrong" text check won't catch most real failures in this codebase.
5. **Status icon rendering untested** -- E2ET-03 verified via API only, not via actual icon rendering in DOM.

### Actionable Fixes for Replanning

- Remove `SKIP_LLM` guard from invoke test (it doesn't need LLM)
- Fix company creation to use `{ name }` only, read `issuePrefix` from response
- Add a third plan (07-03) for agent-browser post-execution smoke script
- Use page-specific assertions instead of generic error boundary text
- Add `page.on("console")` and `page.on("requestfailed")` listeners
