import { test, expect } from "@playwright/test";

/**
 * E2E: Smoke tests for critical pages (dashboard, agents list, morning review).
 *
 * These tests catch "code compiles but app crashes" regressions -- e.g. esbuild
 * cache/transform errors that pass typecheck but crash the browser.
 *
 * Each test:
 *   - Captures JS runtime errors (pageerror)
 *   - Captures console error messages
 *   - Captures failed network requests
 *   - Asserts a page-specific success signal (not generic text)
 *   - Treats unexpected redirects on prefixed routes as failures
 */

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
    const failedRequests: string[] = [];

    page.on("pageerror", (error) => jsErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("requestfailed", (request) => {
      failedRequests.push(
        `${request.method()} ${request.url()} - ${request.failure()?.errorText}`
      );
    });

    await page.goto(`/${companyPrefix}/dashboard`);

    // No unexpected redirect -- URL must still contain the expected path.
    await expect(page).toHaveURL(new RegExp(`/${companyPrefix}/dashboard`), {
      timeout: 10_000,
    });

    // Page-specific success signal: "Agents Enabled" metric card.
    await expect(page.locator("text=Agents Enabled")).toBeVisible({
      timeout: 10_000,
    });

    // Wrong page content check -- morning review error on dashboard indicates routing error.
    await expect(
      page.locator("text=Failed to load morning review data.")
    ).toHaveCount(0);

    expect(jsErrors, `JS errors: ${jsErrors.join(", ")}`).toEqual([]);
    expect(
      consoleErrors,
      `Console errors: ${consoleErrors.join(", ")}`
    ).toEqual([]);
    expect(
      failedRequests,
      `Failed requests: ${failedRequests.join(", ")}`
    ).toEqual([]);
  });

  test("agents list page loads without errors", async ({ page }) => {
    const jsErrors: string[] = [];
    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];

    page.on("pageerror", (error) => jsErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("requestfailed", (request) => {
      failedRequests.push(
        `${request.method()} ${request.url()} - ${request.failure()?.errorText}`
      );
    });

    await page.goto(`/${companyPrefix}/agents/all`);

    // No unexpected redirect -- URL must still contain the expected path.
    await expect(page).toHaveURL(new RegExp(`/${companyPrefix}/agents/all`), {
      timeout: 10_000,
    });

    // Page-specific success signal: "New Agent" button.
    await expect(page.locator("text=New Agent").first()).toBeVisible({
      timeout: 10_000,
    });

    expect(jsErrors, `JS errors: ${jsErrors.join(", ")}`).toEqual([]);
    expect(
      consoleErrors,
      `Console errors: ${consoleErrors.join(", ")}`
    ).toEqual([]);
    expect(
      failedRequests,
      `Failed requests: ${failedRequests.join(", ")}`
    ).toEqual([]);
  });

  test("morning review page loads without errors", async ({ page }) => {
    const jsErrors: string[] = [];
    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];

    page.on("pageerror", (error) => jsErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("requestfailed", (request) => {
      failedRequests.push(
        `${request.method()} ${request.url()} - ${request.failure()?.errorText}`
      );
    });

    await page.goto(`/${companyPrefix}/morning-review`);

    // No unexpected redirect -- URL must still contain the expected path.
    await expect(page).toHaveURL(
      new RegExp(`/${companyPrefix}/morning-review`),
      { timeout: 10_000 }
    );

    // Page-specific success signal: "Morning Review" heading.
    await expect(page.locator("h1", { hasText: "Morning Review" })).toBeVisible(
      { timeout: 10_000 }
    );

    // Data loading failure check -- this error message indicates the morning review
    // API returned an error. Absence confirms successful data load.
    await expect(
      page.locator("text=Failed to load morning review data.")
    ).toHaveCount(0);

    expect(jsErrors, `JS errors: ${jsErrors.join(", ")}`).toEqual([]);
    expect(
      consoleErrors,
      `Console errors: ${consoleErrors.join(", ")}`
    ).toEqual([]);
    expect(
      failedRequests,
      `Failed requests: ${failedRequests.join(", ")}`
    ).toEqual([]);
  });
});
