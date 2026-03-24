import { test, expect } from "@playwright/test";

/**
 * E2E: Agent detail page critical flows.
 *
 * Covers the most problematic page in the UI:
 *   - Page load and agent name rendering
 *   - Runs tab shows "No runs yet." for a fresh agent
 *   - Invoke button queues a run and navigates to run detail URL
 *   - Runs list shows runs after invoke (verified via API)
 *
 * Test data is created via REST API in beforeAll to avoid depending on the
 * onboarding wizard. Company and agent are freshly created per test run.
 *
 * The invoke test is not guarded by an LLM flag -- the endpoint returns a run
 * object immediately without waiting for LLM completion. The constant below is
 * declared for parity with onboarding.spec.ts and future LLM-dependent tests.
 */

const SKIP_LLM = process.env.PAPERCLIP_E2E_SKIP_LLM !== "false";

const COMPANY_NAME = `E2E-AgentDetail-${Date.now()}`;

test.describe("Agent detail page", () => {
  let baseUrl: string;
  let company: { id: string; issuePrefix: string; name: string };
  let agent: { id: string; urlKey?: string; name: string };

  test.beforeAll(async ({ browser }) => {
    // Use a separate page for setup so individual tests get their own contexts
    const page = await browser.newPage();

    // Navigate to root to boot the app and get the base URL
    await page.goto("/");

    const newCompanyBtn = page.getByRole("button", { name: "New Company" });
    const anyLink = page.locator("a[href]").first();
    await expect(newCompanyBtn.or(anyLink)).toBeVisible({ timeout: 15_000 });

    baseUrl = page.url().split("/").slice(0, 3).join("/");

    // Create test company -- send ONLY { name }; server auto-generates issuePrefix
    const companyRes = await page.request.post(`${baseUrl}/api/companies`, {
      data: { name: COMPANY_NAME },
    });
    expect(companyRes.ok()).toBe(true);
    company = await companyRes.json();
    expect(company.id).toBeTruthy();
    expect(company.issuePrefix).toBeTruthy();

    // Create test agent using lmstudio_direct (no API keys required)
    const agentRes = await page.request.post(
      `${baseUrl}/api/companies/${company.id}/agents`,
      {
        data: {
          name: "E2E Test Agent",
          role: "general",
          adapterType: "lmstudio_direct",
        },
      }
    );
    expect(agentRes.ok()).toBe(true);
    agent = await agentRes.json();
    expect(agent.id).toBeTruthy();

    await page.close();
  });

  test("agent detail page loads and shows agent name", async ({ page }) => {
    const agentRef = agent.urlKey ?? agent.id;
    await page.goto(`/${company.issuePrefix}/agents/${agentRef}`);

    // Agent name must appear in an h2 element
    await expect(
      page.locator("h2", { hasText: "E2E Test Agent" })
    ).toBeVisible({ timeout: 10_000 });

    // No React error boundary text should be visible
    await expect(page.locator("text=Something went wrong")).toHaveCount(0);
    await expect(page.locator("text=Application Error")).toHaveCount(0);
  });

  test("runs tab shows no runs for fresh agent", async ({ page }) => {
    const agentRef = agent.urlKey ?? agent.id;
    await page.goto(`/${company.issuePrefix}/agents/${agentRef}`);

    // Wait for the agent name to confirm the page loaded
    await expect(
      page.locator("h2", { hasText: "E2E Test Agent" })
    ).toBeVisible({ timeout: 10_000 });

    // Click the Runs tab if it exists (it may be the default active tab)
    const runsTab = page.getByRole("tab", { name: "Runs" });
    const tabVisible = await runsTab.isVisible().catch(() => false);
    if (tabVisible) {
      await runsTab.click();
    }

    // A fresh agent with no heartbeat invocations must show "No runs yet."
    await expect(page.locator("text=No runs yet.")).toBeVisible({
      timeout: 5_000,
    });
  });

  test("invoke button queues a run and navigates to run detail URL", async ({
    page,
  }) => {
    // Verify agent is idle before invoking -- a non-idle agent returns { status: "skipped" }
    const apiBase = `http://127.0.0.1:${process.env.PAPERCLIP_E2E_PORT ?? 3100}`;
    const statusRes = await page.request.get(`${apiBase}/api/agents/${agent.id}`);
    expect(statusRes.ok()).toBe(true);
    const agentState = await statusRes.json();
    // runtimeState.status may be null for brand-new agents -- treat null/idle as invokable
    const currentStatus = agentState.runtimeState?.status ?? "idle";
    if (currentStatus !== "idle" && currentStatus !== "active") {
      test.skip(true, `Agent is ${currentStatus}, not idle -- cannot invoke`);
      return;
    }

    const agentRef = agent.urlKey ?? agent.id;
    await page.goto(`/${company.issuePrefix}/agents/${agentRef}`);

    // Wait for page to load
    await expect(
      page.locator("h2", { hasText: "E2E Test Agent" })
    ).toBeVisible({ timeout: 10_000 });

    // Click the invoke button
    await page.getByRole("button", { name: "Run Heartbeat" }).click();

    // On successful invoke: URL navigates to /agents/:ref/runs/:runId
    // Invoke returns run object immediately (no LLM execution required)
    await expect(page).toHaveURL(/\/runs\//, { timeout: 10_000 });
  });

  test("runs list shows runs via API verification after invoke", async ({
    page,
  }) => {
    const apiBase = `http://127.0.0.1:${process.env.PAPERCLIP_E2E_PORT ?? 3100}`;

    // Trigger a heartbeat invocation directly via API (bypasses UI click timing)
    const invokeRes = await page.request.post(
      `${apiBase}/api/agents/${agent.id}/heartbeat/invoke`
    );
    expect(invokeRes.status()).toBe(202);
    const invokeBody = await invokeRes.json();

    // If invoke was skipped (agent busy from prior test), that is acceptable
    if (!invokeBody.id && invokeBody.status === "skipped") {
      test.skip(true, "Agent busy from prior invoke -- skipping run list check");
      return;
    }

    // Verify run was created: GET heartbeat-runs returns at least one run
    const runsRes = await page.request.get(
      `${apiBase}/api/companies/${company.id}/heartbeat-runs?agentId=${agent.id}&limit=10`
    );
    expect(runsRes.ok()).toBe(true);
    const runs = await runsRes.json();
    expect(runs.length).toBeGreaterThanOrEqual(1);

    // Run must have a valid status field
    const latestRun = runs[0];
    expect(latestRun).toBeDefined();
    expect([
      "queued",
      "running",
      "succeeded",
      "failed",
      "timed_out",
      "cancelled",
    ]).toContain(latestRun.status);

    // Navigate to the agent detail page and verify the UI shows runs (not "No runs yet.")
    const agentRef = agent.urlKey ?? agent.id;
    await page.goto(`/${company.issuePrefix}/agents/${agentRef}`);

    await expect(
      page.locator("h2", { hasText: "E2E Test Agent" })
    ).toBeVisible({ timeout: 10_000 });

    const runsTab = page.getByRole("tab", { name: "Runs" });
    const tabVisible = await runsTab.isVisible().catch(() => false);
    if (tabVisible) {
      await runsTab.click();
    }

    // "No runs yet." must NOT be visible after a run has been created
    await expect(page.locator("text=No runs yet.")).toHaveCount(0);

    // E2ET-03: Assert run status is rendered in the DOM (not just API)
    const runRow = page.locator("[data-run-status]").first();
    await expect(runRow).toBeVisible({ timeout: 5_000 });
    const status = await runRow.getAttribute("data-run-status");
    expect([
      "queued", "running", "succeeded", "failed", "timed_out", "cancelled",
    ]).toContain(status);
  });
});
