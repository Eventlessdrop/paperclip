import { test, expect } from "@playwright/test";

/**
 * E2E: Smoke tests for critical pages (dashboard, agents list, morning review).
 *
 * These tests catch "code compiles but app crashes" regressions -- e.g. esbuild
 * cache/transform errors that pass typecheck but crash the browser.
 *
 * Each test:
 *   - Captures JS runtime errors (pageerror) -- these are always bugs
 *   - Captures console error messages that indicate page-level failures
 *   - Asserts a page-specific success signal (not generic text)
 *   - Treats unexpected redirects on prefixed routes as failures
 *
 * Note: Browser "Failed to load resource" console messages from background API
 * calls (e.g. instance/settings, scheduler) are filtered out because they are
 * server-side issues unrelated to whether the page renders correctly.
 */

// Known background API paths that may 404/500 but don't affect page rendering.
// These are server-side issues tracked separately, not page regressions.
const KNOWN_BACKGROUND_ERRORS = [
  "instance/settings",
  "scheduler-heartbeats",
  "Failed to load resource",
];

function isKnownBackgroundError(text: string): boolean {
  return KNOWN_BACKGROUND_ERRORS.some((pattern) => text.includes(pattern));
}

let companyPrefix: string;

test.beforeAll(async ({ request }) => {
  // Fetch existing companies, or create one if none exist.
  const listRes = await request.get("/api/companies");
  expect(listRes.ok()).toBe(true);
  const companies = await listRes.json();

  if (companies.length > 0) {
    companyPrefix = companies[0].issuePrefix;
  } else {
    const createRes = await request.post("/api/companies", {
      data: { name: `E2E-Smoke-${Date.now()}` },
    });
    expect(createRes.ok()).toBe(true);
    const company = await createRes.json();
    companyPrefix = company.issuePrefix;
  }

  expect(companyPrefix).toBeTruthy();
});

test.describe("Smoke tests", () => {
  test("dashboard page loads without errors", async ({ page }) => {
    const jsErrors: string[] = [];
    const consoleErrors: string[] = [];

    page.on("pageerror", (error) => jsErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error" && !isKnownBackgroundError(msg.text())) {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto(`/${companyPrefix}/dashboard`);

    await expect(page).toHaveURL(new RegExp(`/${companyPrefix}/dashboard`), {
      timeout: 10_000,
    });

    await expect(page.locator("text=Agents Enabled")).toBeVisible({
      timeout: 10_000,
    });

    await expect(
      page.locator("text=Failed to load morning review data.")
    ).toHaveCount(0);

    expect(jsErrors, `JS errors: ${jsErrors.join(", ")}`).toEqual([]);
    expect(
      consoleErrors,
      `Console errors: ${consoleErrors.join(", ")}`
    ).toEqual([]);
  });

  test("agents list page loads without errors", async ({ page }) => {
    const jsErrors: string[] = [];
    const consoleErrors: string[] = [];

    page.on("pageerror", (error) => jsErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error" && !isKnownBackgroundError(msg.text())) {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto(`/${companyPrefix}/agents/all`);

    await expect(page).toHaveURL(new RegExp(`/${companyPrefix}/agents/all`), {
      timeout: 10_000,
    });

    await expect(page.locator("text=New Agent").first()).toBeVisible({
      timeout: 10_000,
    });

    expect(jsErrors, `JS errors: ${jsErrors.join(", ")}`).toEqual([]);
    expect(
      consoleErrors,
      `Console errors: ${consoleErrors.join(", ")}`
    ).toEqual([]);
  });

  test("morning review page loads without errors", async ({ page }) => {
    const jsErrors: string[] = [];
    const consoleErrors: string[] = [];

    page.on("pageerror", (error) => jsErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error" && !isKnownBackgroundError(msg.text())) {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto(`/${companyPrefix}/morning-review`);

    await expect(page).toHaveURL(
      new RegExp(`/${companyPrefix}/morning-review`),
      { timeout: 10_000 }
    );

    // Use getByRole to target a single heading -- avoids strict mode violation
    // from sidebar h1 + main content h1 both containing "Morning Review"
    await expect(
      page.getByRole("heading", { name: "Morning Review" }).first()
    ).toBeVisible({ timeout: 10_000 });

    await expect(
      page.locator("text=Failed to load morning review data.")
    ).toHaveCount(0);

    expect(jsErrors, `JS errors: ${jsErrors.join(", ")}`).toEqual([]);
    expect(
      consoleErrors,
      `Console errors: ${consoleErrors.join(", ")}`
    ).toEqual([]);
  });
});
