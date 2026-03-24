# Phase 7: E2E Testing and Browser Verification - Context

**Gathered:** 2026-03-24
**Status:** Ready for planning
**Source:** Discussion about recurring UI/runtime bugs not caught by unit tests or typecheck

<domain>
## Phase Boundary

Two deliverables:

**A) Playwright E2E Test Suite** -- Write proper Playwright test specs in `tests/e2e/` covering the critical flows that have broken repeatedly:
- Agent detail page loads and displays runs
- Heartbeat invoke button queues a run (not silently skips)
- Run status icons render correctly for all statuses (succeeded, failed, queued, running, timed_out, cancelled)
- Runs list shows recent runs (not "No runs yet" when runs exist)
- Morning review page loads

**B) Post-Execution Browser Smoke Testing** -- After GSD phase execution, use Playwright MCP (browser_navigate, browser_snapshot) to smoke-test the live app at localhost:3100 before marking the phase complete. This catches "code compiles but app crashes" scenarios like the esbuild cache/transform error we hit today.

</domain>

<decisions>
## Implementation Decisions

### Playwright E2E Tests (Option B from discussion)
- Tests go in `tests/e2e/` alongside the existing `onboarding.spec.ts`
- Use the existing `playwright.config.ts` (Chromium headless, base URL localhost:3100, 60s timeout)
- Tests need a running server -- the config already starts one via `pnpm paperclipai run`
- Tests should work with the existing embedded postgres (no external DB required)
- Tests should create their own test data (company, agent) or use the RenAI company if it exists
- Skip LLM-dependent assertions by default (matching existing `PAPERCLIP_E2E_SKIP_LLM` pattern)

### Post-Execution Browser Smoke Test (Option A from discussion)
- Use the Playwright MCP tools (`browser_navigate`, `browser_snapshot`, `browser_click`) available in the Docker MCP gateway
- Smoke test script that navigates to key pages and verifies no crash/error states
- Can be invoked manually after phase execution or wired into a GSD post-execute hook
- Keep it simple: navigate to 3-5 key URLs, check for error states, screenshot for verification

### What NOT to do
- Don't rewrite the existing onboarding test
- Don't add complex multi-step workflow tests (save for later)
- Don't require LM Studio to be running for tests
- Don't add tests for features that are still in flux

### Claude's Discretion
- Exact test structure (one file per flow vs grouped)
- Whether to use page objects or inline selectors
- Whether the smoke test is a shell script, a Playwright spec, or a GSD skill

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Existing E2E Infrastructure
- `tests/e2e/playwright.config.ts` -- Current Playwright config (browser, base URL, server startup)
- `tests/e2e/onboarding.spec.ts` -- Only existing E2E test (pattern reference)

### UI Pages to Test
- `ui/src/pages/AgentDetail.tsx` -- Agent detail with runs tab (most problematic page)
- `ui/src/pages/Agents.tsx` -- Agent list page
- `ui/src/pages/Dashboard.tsx` -- Company dashboard
- `ui/src/pages/MorningReview.tsx` -- Morning review page

### API Endpoints Used by UI
- `GET /api/companies/:id/agents` -- Agent list
- `GET /api/companies/:id/heartbeat-runs?agentId=X&limit=50` -- Runs for an agent
- `POST /api/agents/:id/heartbeat/invoke` -- Trigger heartbeat

### Playwright MCP Tools (for smoke testing)
- `browser_navigate` -- Navigate to URL
- `browser_snapshot` -- Get page accessibility snapshot
- `browser_click` -- Click elements
- `browser_take_screenshot` -- Visual screenshot

</canonical_refs>

<specifics>
## Specific Ideas

- The bugs we've hit repeatedly: "No runs yet" when runs exist, server crash not detected by typecheck, agent page slow to load, invoke button doing nothing
- The existing onboarding.spec.ts is a good pattern -- it creates test data, navigates the wizard, and asserts API state
- The Playwright config already handles server startup (`pnpm paperclipai run`) and health checking (`/api/health`)

</specifics>

<deferred>
## Deferred Ideas

- Full agent workflow E2E (create agent, invoke, wait for completion, verify run log)
- Multi-company E2E tests
- Performance benchmarks (page load times)
- Visual regression testing (screenshot comparison)
- CI integration (these are local-only for now)

</deferred>

---

*Phase: 07-e2e-testing-and-browser-verification*
*Context gathered: 2026-03-24 via discussion*
