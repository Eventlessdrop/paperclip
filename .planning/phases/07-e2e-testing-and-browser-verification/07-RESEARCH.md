# Phase 7: E2E Testing and Browser Verification - Research

**Researched:** 2026-03-24
**Domain:** Playwright E2E testing + post-execution browser smoke testing
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Playwright E2E Tests (Option B)**
- Tests go in `tests/e2e/` alongside the existing `onboarding.spec.ts`
- Use the existing `playwright.config.ts` (Chromium headless, base URL localhost:3100, 60s timeout)
- Tests need a running server -- the config already starts one via `pnpm paperclipai run`
- Tests should work with the existing embedded postgres (no external DB required)
- Tests should create their own test data (company, agent) or use the RenAI company if it exists
- Skip LLM-dependent assertions by default (matching existing `PAPERCLIP_E2E_SKIP_LLM` pattern)

**Post-Execution Browser Smoke Test (Option A)**
- Use the Playwright MCP tools (`browser_navigate`, `browser_snapshot`, `browser_click`) available in the Docker MCP gateway
- Smoke test script that navigates to key pages and verifies no crash/error states
- Can be invoked manually after phase execution or wired into a GSD post-execute hook
- Keep it simple: navigate to 3-5 key URLs, check for error states, screenshot for verification

**What NOT to do**
- Don't rewrite the existing onboarding test
- Don't add complex multi-step workflow tests (save for later)
- Don't require LM Studio to be running for tests
- Don't add tests for features that are still in flux

### Claude's Discretion
- Exact test structure (one file per flow vs grouped)
- Whether to use page objects or inline selectors
- Whether the smoke test is a shell script, a Playwright spec, or a GSD skill

### Deferred Ideas (OUT OF SCOPE)
- Full agent workflow E2E (create agent, invoke, wait for completion, verify run log)
- Multi-company E2E tests
- Performance benchmarks (page load times)
- Visual regression testing (screenshot comparison)
- CI integration (these are local-only for now)
</user_constraints>

---

## Summary

Phase 7 adds two testing artifacts: a Playwright E2E test suite covering critical agent UI flows, and a post-execution browser smoke test. The existing infrastructure is already in good shape -- `tests/e2e/playwright.config.ts` sets up Chromium headless with a 60s timeout, starts the server via `pnpm paperclipai run` (which handles both embedded postgres and server startup automatically), and `onboarding.spec.ts` provides a solid reference pattern for how to create test data via API calls within the test itself.

The main implementation challenge is that the UI has zero `data-testid` attributes. All selectors must be written against Playwright's recommended semantic locators: `getByRole`, `getByText`, `getByLabel`, and text-matching `locator()`. The AgentDetail page's `RunButton` renders with label text "Run Heartbeat" (hidden on mobile, visible on sm+ via `hidden sm:inline` span), which is accessible by `getByRole("button", { name: "Run Heartbeat" })`. The "No runs yet." text is a literal string that can be tested against.

The post-execution smoke test is straightforwardly implementable using Playwright MCP tools (`browser_navigate`, `browser_snapshot`) directly within a Claude Code session. The simplest form is a documented manual procedure -- navigate to 3-5 key URLs after phase completion and verify no crash states appear. If wired as a skill or script, it should check for React error boundaries, blank white pages, and JavaScript console errors.

**Primary recommendation:** Write two new spec files -- `tests/e2e/agent-detail.spec.ts` (agent page loads, runs tab, invoke button) and `tests/e2e/smoke.spec.ts` (dashboard, agents list, morning review page loads). Both files follow the exact pattern of `onboarding.spec.ts`: use `page.request` for API setup, use role/text locators, skip LLM assertions by default.

---

## Standard Stack

### Core (already in repo -- no new installs required)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@playwright/test` | ^1.58.2 | E2E browser automation | Already installed, config already exists |
| `chromium` | bundled with Playwright | Browser for tests | Already configured in `playwright.config.ts` |

### Supporting (no new packages needed)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Playwright MCP (Docker gateway) | latest | Browser smoke testing in Claude Code sessions | Post-execution manual smoke testing |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `page.request` for API setup | supertest | `page.request` reuses the browser context and auth cookies; better for E2E |
| Role locators | `data-testid` attributes | Role locators test user-visible behavior; testid requires UI changes first |

**Installation:** No new packages required. `@playwright/test` is already in `devDependencies`. Playwright browsers are installed via:
```bash
npx playwright install chromium
```

**Version verification:** `@playwright/test@1.58.2` confirmed in `package.json` devDependencies.

---

## Architecture Patterns

### Existing Project Structure (confirmed by file reading)

```
tests/e2e/
  playwright.config.ts      # Chromium, baseURL localhost:3100, webServer pnpm paperclipai run
  onboarding.spec.ts        # Only existing spec -- the reference pattern
  test-results/             # Playwright output dir (gitignored)
  playwright-report/        # HTML reporter output (gitignored)
```

### New files this phase adds

```
tests/e2e/
  agent-detail.spec.ts      # Agent page loads, runs tab, invoke button behavior
  smoke.spec.ts             # Page load smoke tests: dashboard, agents list, morning review
```

### Pattern 1: Test data setup via `page.request` (from onboarding.spec.ts)

**What:** Create company and agent via API calls inside the test, then navigate the UI.
**When to use:** Any test that needs fresh test data without touching the UI wizard.

```typescript
// Source: tests/e2e/onboarding.spec.ts (confirmed pattern)
const baseUrl = page.url().split("/").slice(0, 3).join("/");

const companiesRes = await page.request.get(`${baseUrl}/api/companies`);
const companies = await companiesRes.json();
const company = companies.find((c: { name: string }) => c.name === COMPANY_NAME);
```

For tests that need a company+agent pre-created, use POST endpoints directly:

```typescript
// Pattern for test setup -- create via API, not through wizard UI
const companyRes = await page.request.post(`${baseUrl}/api/companies`, {
  data: { name: `E2E-Agent-${Date.now()}`, prefix: "TST" }
});
const company = await companyRes.json();

const agentRes = await page.request.post(`${baseUrl}/api/companies/${company.id}/agents`, {
  data: {
    name: "Test Agent",
    role: "worker",
    adapterType: "lmstudio_direct"
  }
});
const agent = await agentRes.json();
```

**Note on prefix field:** The companies API requires a unique prefix (3-4 uppercase letters). Tests must use a different prefix each run to avoid collisions. Using `TST` as a fixed prefix will conflict on re-runs. Append a counter or timestamp suffix, or check if the company already exists first.

### Pattern 2: SKIP_LLM guard (from onboarding.spec.ts)

**What:** Environment variable controls whether LLM-dependent assertions run.
**When to use:** Any assertion that requires an actual LLM response (run completion, transcript content).

```typescript
// Source: tests/e2e/onboarding.spec.ts
const SKIP_LLM = process.env.PAPERCLIP_E2E_SKIP_LLM !== "false";

// ... in test body:
if (!SKIP_LLM) {
  await expect(async () => {
    const res = await page.request.get(`${baseUrl}/api/issues/${task.id}`);
    const issue = await res.json();
    expect(["in_progress", "done"]).toContain(issue.status);
  }).toPass({ timeout: 120_000, intervals: [5_000] });
}
```

### Pattern 3: Locating UI elements without data-testid

**Critical finding:** The entire UI codebase has zero `data-testid` attributes (confirmed by grep). All selectors must use Playwright's semantic locators.

Key locators for the flows we need to test:

```typescript
// Agent detail page -- tab navigation
page.getByRole("tab", { name: "Runs" })

// Run Heartbeat button (label text from AgentActionButtons.tsx)
// NOTE: span has "hidden sm:inline" -- Playwright can still match on accessible name
page.getByRole("button", { name: "Run Heartbeat" })

// "No runs yet." text (from AgentDetail.tsx line 2740)
page.locator("text=No runs yet.")

// Run status icons are rendered via Lucide icons with color classes
// Best assertion: check for run list items appearing (not their icons)
page.locator(".border-border").first()  // run list container

// Runs tab navigation (tab bar)
page.getByRole("tab", { name: "Runs" })

// Morning review -- page heading area
page.locator("text=Morning Review")  // or breadcrumb

// Dashboard metric cards
page.locator("text=Agents Enabled")

// Agent list page -- agent rows exist
page.locator("text=agents")  // the "N agents" count text
```

### Pattern 4: Invoke button behavior and assertions

**What the invoke button does (confirmed by code reading):**
1. Calls `POST /api/agents/:id/heartbeat/invoke`
2. If server returns a run object (202 + run with `id`): navigates to `/agents/:agentRef/runs/:runId`
3. If server returns `{ status: "skipped" }` (202 + no `id`): sets `actionError` = "Heartbeat skipped -- agent may be paused, already running, or blocked by budget"

The "skipped" message appears in the UI as a local state variable `actionError`. To test that invoke queues a run (not silently skips), the test must:
1. Verify the agent is idle (status = "idle" or "active") before invoking
2. Click the invoke button
3. Assert the URL changes to `/agents/:ref/runs/:id` (URL navigation is the success signal)

```typescript
// Assert successful invoke by URL navigation
await page.getByRole("button", { name: "Run Heartbeat" }).click();
// On success: navigates to /agents/:ref/runs/:runId
await expect(page).toHaveURL(/\/runs\//, { timeout: 10_000 });
// On failure (skipped): URL unchanged, error text appears
```

**SKIP_LLM consideration for invoke:** Clicking invoke starts a real LLM execution if the agent has a working adapter. For `lmstudio_direct` without LM Studio running, the run will be created as `queued` and immediately fail when the adapter tries to connect. The test can still assert the run was created (URL navigation happened) regardless of eventual run outcome.

### Pattern 5: Run status icon colors (confirmed in AgentDetail.tsx)

```typescript
// From AgentDetail.tsx lines 98-105:
const runStatusIcons = {
  succeeded: { icon: CheckCircle2, color: "text-green-600 dark:text-green-400" },
  failed:    { icon: XCircle,      color: "text-red-600 dark:text-red-400" },
  running:   { icon: Loader2,      color: "text-cyan-600 dark:text-cyan-400" },
  queued:    { icon: Clock,        color: "text-yellow-600 dark:text-yellow-400" },
  timed_out: { icon: Timer,        color: "text-orange-600 dark:text-orange-400" },
  cancelled: { icon: Slash,        color: "text-neutral-500 dark:text-neutral-400" },
};
```

Run status icons are Lucide icon components -- not text, not accessible names, just SVG elements. To assert a status icon appears, you cannot use `getByRole` or `getByText`. Options:
- Assert based on color class: `page.locator(".text-green-600")` (fragile)
- Assert based on run list item link to run detail URL
- Assert based on the run's status returned from the API, not the icon rendering

**Recommended approach for status icon tests:** Use API assertions to verify run status, not visual icon assertions. E.g., after creating a run via the invoke button, poll `GET /api/companies/:id/heartbeat-runs?agentId=X` and assert the status field. This is more reliable than asserting icon color classes.

### Pattern 6: Morning review route

The morning review page is at `/morning-review` (confirmed from `App.tsx` route: `<Route path="morning-review" element={<MorningReview />} />`). With company selection in the URL, the full path is something like `/companies/:id/morning-review` or navigated to via the sidebar. The simplest smoke test is:

```typescript
// Navigate directly and assert the page loaded (not crashed)
await page.goto("/morning-review");
// It may redirect if no company is selected -- check for Sunrise icon or heading
await expect(page.locator("text=Morning Review").or(
  page.locator("text=Select a company")
)).toBeVisible({ timeout: 10_000 });
```

### Anti-Patterns to Avoid

- **Asserting on Lucide icon SVGs:** Icons are SVG elements with no text content. Use API state or URL changes instead.
- **Hardcoding UUIDs:** Agent/company IDs change between test runs. Always derive from API responses.
- **Using `page.waitForTimeout()`:** Use `expect(...).toBeVisible()` with timeout or `expect(async () => ...).toPass()` instead.
- **Testing LLM output content:** Anything that requires reading run transcripts or LLM-generated text must be guarded with `SKIP_LLM`.
- **Assuming company exists:** The test server may start fresh with embedded postgres. Tests must create their own data or check existence first.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Browser automation | Custom fetch + DOM checks | Playwright `page.request` + `expect` | Playwright handles timing, retries, headless |
| API test data | Seeding via SQL | `page.request.post()` to REST API | Same auth path as UI, tests the real stack |
| Run polling | `setInterval` loop | `expect(async () => ...).toPass()` | Playwright's built-in retry with configurable timeout |
| Error detection | Manual console.error checks | Playwright `page.on("console")` + `page.on("pageerror")` | Catches runtime JS errors automatically |

---

## Common Pitfalls

### Pitfall 1: `pnpm paperclipai run` requires prior onboarding
**What goes wrong:** If `~/.paperclip/` has no config file, `paperclipai run` enters an interactive onboarding wizard and hangs (requires TTY). The E2E server startup times out after 120s.
**Why it happens:** `cli/src/commands/run.ts` calls `configExists(configPath)` and if false + non-TTY, exits with error. In CI or fresh environments, there may be no config.
**How to avoid:** The existing `playwright.config.ts` uses `reuseExistingServer: !process.env.CI`. Locally, run `pnpm paperclipai run` once manually to set up config, then tests reuse the running server. For CI, the config must exist before tests run.
**Warning signs:** Test hangs for 120s then fails with timeout on `/api/health`.

### Pitfall 2: Company prefix collision
**What goes wrong:** Tests that POST to `/api/companies` with a fixed prefix (e.g., `"TST"`) will conflict if the test database persists between runs (embedded postgres persists at `~/.paperclip/db`).
**Why it happens:** The `issuePrefix` column has a unique constraint. Second run tries to create `TST` again and gets a 409.
**How to avoid:** Use `Date.now()` in company names AND check for a unique prefix each time. Pattern: `prefix: \`T${String(Date.now()).slice(-3)}\`` gives a 3-char prefix that changes each run. Or look for existing E2E companies and clean them up in `beforeAll`.
**Warning signs:** 409 Conflict response from `POST /api/companies`.

### Pitfall 3: invoke returns "skipped" for non-idle agents
**What goes wrong:** `POST /api/agents/:id/heartbeat/invoke` returns `{ status: "skipped" }` (HTTP 202, no `id`) if the agent is running, queued, paused, or blocked by budget. The UI shows "Heartbeat skipped -- agent may be paused...". A test that clicks invoke and asserts URL navigation will fail.
**Why it happens:** `heartbeat.invoke()` returns null when the agent cannot be invoked, and the route returns `{ status: "skipped" }` instead of a run object.
**How to avoid:** In the test setup, verify the agent's status is `"idle"` or `"active"` before clicking invoke. Poll `GET /api/agents/:id` and wait for idle status first.
**Warning signs:** URL does not change after clicking invoke, `actionError` text appears.

### Pitfall 4: "Run Heartbeat" button text hidden on small viewports
**What goes wrong:** `getByRole("button", { name: "Run Heartbeat" })` fails because the span containing "Run Heartbeat" has class `hidden sm:inline`, which means at small viewport widths it is CSS-hidden. Playwright's accessible name calculation may or may not pick up hidden text depending on browser behavior.
**Why it happens:** The RunButton component renders `<span className="hidden sm:inline">{label}</span>` alongside a Lucide Play icon. The accessible name is derived from the visible text + ARIA.
**How to avoid:** The Playwright config uses default viewport. Ensure viewport is at `sm` breakpoint (640px+ wide). Default Playwright viewport is 1280x720 -- well above 640px -- so this should not be an issue in practice. Alternatively use `page.locator("button:has(.lucide-play)").first()` as a fallback.
**Warning signs:** `getByRole("button", { name: "Run Heartbeat" })` times out.

### Pitfall 5: AgentDetail page requires a company to be selected in context
**What goes wrong:** Navigating directly to `/agents/:ref` without a company selected in the UI's `CompanyContext` may render "Select a company" instead of the agent detail.
**Why it happens:** `CompanyContext` reads `selectedCompanyId` from localStorage or URL params. Direct URL navigation may not set the context.
**How to avoid:** Navigate through the company URL path. The routing uses a company-scoped path. Check the actual URL structure from `App.tsx` routing -- the agents page may be at `/companies/:id/agents` or globally at `/agents` with company selection via sidebar. The onboarding spec navigates to `/` and lets the UI redirect, which is the safest pattern.
**Warning signs:** Page shows "Select a company to view agents" instead of agent list.

---

## Code Examples

Verified patterns from source code reading:

### Test file skeleton (following onboarding.spec.ts pattern)

```typescript
// Source: tests/e2e/onboarding.spec.ts (confirmed pattern)
import { test, expect } from "@playwright/test";

const SKIP_LLM = process.env.PAPERCLIP_E2E_SKIP_LLM !== "false";
const COMPANY_NAME = `E2E-Agent-${Date.now()}`;

test.describe("Agent detail page", () => {
  test("loads and displays runs tab", async ({ page }) => {
    // 1. Navigate to root to ensure company context is loaded
    await page.goto("/");

    // 2. Wait for app to be interactive
    const newCompanyBtn = page.getByRole("button", { name: "New Company" });
    const agentsLink = page.getByRole("link", { name: /agents/i });
    await expect(newCompanyBtn.or(agentsLink)).toBeVisible({ timeout: 15_000 });

    // 3. Create test data via API
    const baseUrl = page.url().split("/").slice(0, 3).join("/");
    // ... POST company, POST agent ...

    // 4. Navigate to agent detail page
    await page.goto(`/agents/${agent.urlKey ?? agent.id}`);

    // 5. Assert agent name visible
    await expect(page.locator("h2", { hasText: agent.name })).toBeVisible({ timeout: 10_000 });

    // 6. Click Runs tab
    await page.getByRole("tab", { name: "Runs" }).click();

    // 7. Assert "No runs yet." (fresh agent, no runs)
    await expect(page.locator("text=No runs yet.")).toBeVisible({ timeout: 5_000 });
  });
});
```

### Invoke button test pattern

```typescript
// Source: AgentDetail.tsx mutation onSuccess handler (confirmed behavior)
// On success: navigates to /agents/:ref/runs/:runId
// On skip: sets actionError state, URL unchanged

await page.getByRole("button", { name: "Run Heartbeat" }).click();

// Assert: either navigated to run detail (success) or error text appeared (skipped)
const runNavigated = page.url().match(/\/runs\//);
const skippedError = page.locator("text=Heartbeat skipped");

await expect(
  page.waitForURL(/\/runs\//).then(() => true).catch(() => false)
  // or
  // skippedError.toBeVisible()
);
```

### Status icon verification via API (recommended over visual assertion)

```typescript
// Source: heartbeats API endpoint GET /companies/:id/heartbeat-runs
const runsRes = await page.request.get(
  `${baseUrl}/api/companies/${company.id}/heartbeat-runs?agentId=${agent.id}&limit=10`
);
const runs = await runsRes.json();
// Assert run was created with expected status
const latestRun = runs[0];
expect(latestRun).toBeDefined();
expect(["queued", "running", "succeeded", "failed"]).toContain(latestRun.status);
```

### Smoke test page load verification

```typescript
// Source: pattern derived from onboarding.spec.ts + Dashboard.tsx + MorningReview route
const pagesToCheck = [
  { path: "/", expectedText: /Dashboard|Name your company|Select a company/ },
  { path: "/agents/all", expectedText: /agents|Select a company|Create your first agent/ },
  { path: "/morning-review", expectedText: /Morning Review|Select a company/ },
];

for (const { path, expectedText } of pagesToCheck) {
  await page.goto(path);
  // No crash = no React error boundary, no blank white page
  await expect(page.locator("body")).not.toBeEmpty();
  await expect(page.locator("text=/Error|Something went wrong/i")).toHaveCount(0);
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Manual browser testing | Playwright E2E with webServer auto-start | Phase 7 (new) | Automated regression on key flows |
| No smoke testing | Playwright MCP post-execution check | Phase 7 (new) | Catches "compiles but crashes" bugs |

**No deprecated patterns:** The Playwright `@playwright/test` 1.58.2 API is stable. All methods used (getByRole, getByText, expect, toBeVisible, toHaveURL, toPass) are current stable API.

---

## Open Questions

1. **Company prefix strategy for test isolation**
   - What we know: Prefix must be unique (3-4 chars, unique constraint). Tests run against persistent embedded postgres at `~/.paperclip/db`.
   - What's unclear: Is there a test teardown convention to clean up E2E companies? The onboarding test creates companies but does not delete them.
   - Recommendation: Use `Date.now().toString(36).slice(-3).toUpperCase()` for a ~3-char prefix that changes each run. Accept that old companies accumulate in the test DB.

2. **Company context URL routing**
   - What we know: The app has company-scoped routing. Agents page at `/agents/all`, agent detail at `/agents/:ref`. The `CompanyContext` sets `selectedCompanyId` from somewhere.
   - What's unclear: Whether navigating directly to `/agents/:ref` without a prior page load will set the company context correctly, or whether the test needs to navigate first through `/` and let the app redirect.
   - Recommendation: Follow the onboarding spec pattern -- navigate to `/` first, let the app load and set company context, then navigate to the target page. This mirrors real user behavior.

3. **Post-execution smoke test format**
   - What we know: Playwright MCP tools (`browser_navigate`, `browser_snapshot`) are available in the Docker MCP gateway. These work within a Claude Code session.
   - What's unclear: Whether to implement as (a) a documented manual procedure, (b) a Playwright spec in `tests/e2e/smoke.spec.ts`, or (c) a GSD skill script.
   - Recommendation: Implement as a Playwright spec (`smoke.spec.ts`) first -- this is testable via `pnpm test:e2e` and documents the expected pages. The MCP-based approach is useful for ad-hoc post-execution checks but harder to run repeatably.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|-------------|-----------|---------|----------|
| Node.js | Playwright test runner | Yes | (project requirement: >=20) | -- |
| pnpm | `pnpm test:e2e` | Yes | 9.15.4 | -- |
| Chromium | Playwright browser | Check required | Installed with `npx playwright install chromium` | -- |
| `pnpm paperclipai run` | webServer in playwright.config.ts | Yes | (CLI exists, `cli/src/commands/run.ts`) | Reuse existing running server (reuseExistingServer=true locally) |
| Playwright MCP (Docker) | Post-execution smoke testing | Yes (in MCP gateway config) | Latest | Manual browser check |

**Check before executing:**
```bash
npx playwright install chromium --with-deps
```

If Chromium is already installed from a prior `pnpm test:e2e` run, this is a no-op.

---

## Sources

### Primary (HIGH confidence)
- `tests/e2e/playwright.config.ts` -- webServer config, base URL, timeout, reporter
- `tests/e2e/onboarding.spec.ts` -- canonical test pattern (full file read)
- `ui/src/pages/AgentDetail.tsx` -- RunButton location, runStatusIcons map, "No runs yet." string, invoke mutation behavior, RunsTab component
- `ui/src/pages/Agents.tsx` -- Agent list page structure, locators
- `ui/src/pages/Dashboard.tsx` -- Dashboard page structure
- `ui/src/pages/MorningReview.tsx` -- MorningReview component structure
- `ui/src/App.tsx` -- Route path for morning-review (`"morning-review"`)
- `ui/src/components/AgentActionButtons.tsx` -- RunButton renders "Run Heartbeat" label
- `server/src/routes/agents.ts` -- `/agents/:id/heartbeat/invoke` -- returns 202+run on success, 202+{status:"skipped"} on skip
- `cli/src/commands/run.ts` -- Server startup flow, onboarding gate, embedded postgres handling
- `package.json` -- `test:e2e` command (`npx playwright test --config tests/e2e/playwright.config.ts`)
- `.planning/config.json` -- `workflow.nyquist_validation: false` (validation architecture section skipped)

### Secondary (MEDIUM confidence)
- Grep for `data-testid` across `ui/src` -- returned 0 matches, confirming no testid attributes exist

---

## Metadata

**Confidence breakdown:**
- Existing infrastructure (playwright config, webServer): HIGH - read source files directly
- UI locator strategy (no data-testid): HIGH - confirmed by grep across entire ui/src
- Invoke button behavior (skipped vs navigates): HIGH - read mutation code and route handler
- Run status icons (Lucide, no text): HIGH - read runStatusIcons map in AgentDetail.tsx
- Post-execution MCP smoke test: MEDIUM - MCP tools confirmed available in gateway config, but exact tool call signatures not verified against live instance
- Company prefix collision pitfall: HIGH - read server route, prefix is required unique field

**Research date:** 2026-03-24
**Valid until:** 2026-05-01 (Playwright API is stable; UI locators may shift if components are refactored)
