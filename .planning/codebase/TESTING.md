# Testing Patterns

**Analysis Date:** 2026-03-21

## Test Framework

**Runner:**
- Vitest 3.0.5
- Config: `vitest.config.ts` (root), package-specific `vitest.config.ts` files
- Multiple test projects defined: `packages/db`, `packages/adapters/opencode-local`, `server`, `ui`, `cli`

**Assertion Library:**
- Vitest built-in expect() API (no separate library)

**Run Commands:**
```bash
pnpm test              # Watch mode
pnpm test:run          # All tests once
pnpm test:e2e          # Playwright E2E tests
pnpm test:e2e:headed   # E2E with visible browser
```

## Test File Organization

**Location:**
- Co-located with source code in same directory
- Example: `ui/src/lib/company-selection.test.ts` alongside `ui/src/lib/company-selection.ts`
- Example: `server/src/__tests__/log-redaction.test.ts` in dedicated `__tests__` directory
- E2E tests: `tests/e2e/` directory (separate from source)

**Naming:**
- `.test.ts` suffix for unit tests
- `.test.tsx` for React component tests
- `.spec.ts` pattern also supported but `.test.ts` preferred

**Structure:**
```
server/src/__tests__/           # Server unit tests
├── log-redaction.test.ts
├── monthly-spend-service.test.ts
├── ui-branding.test.ts
└── opencode-local-skill-sync.test.ts

ui/src/lib/
├── company-selection.ts
├── company-selection.test.ts
└── inbox.test.ts

tests/e2e/                      # End-to-end Playwright tests
└── playwright.config.ts
```

## Test Structure

**Suite Organization:**

From `ui/src/lib/company-selection.test.ts`:
```typescript
import { describe, expect, it } from "vitest";
import { shouldSyncCompanySelectionFromRoute } from "./company-selection";

describe("shouldSyncCompanySelectionFromRoute", () => {
  it("does not resync when selection already matches the route", () => {
    expect(
      shouldSyncCompanySelectionFromRoute({
        selectionSource: "route_sync",
        selectedCompanyId: "pap",
        routeCompanyId: "pap",
      }),
    ).toBe(false);
  });

  it("defers route sync while a manual company switch is in flight", () => {
    expect(
      shouldSyncCompanySelectionFromRoute({
        selectionSource: "manual",
        selectedCompanyId: "pap",
        routeCompanyId: "ret",
      }),
    ).toBe(false);
  });
});
```

**Patterns:**
- One `describe()` block per function/component
- Each `it()` tests one specific behavior
- Test names describe the scenario clearly: "does not resync when...", "defers route sync while..."
- Descriptive names replace comments (self-documenting tests)

## Mocking

**Framework:** Vitest's `vi` module

**Patterns:**

From `server/src/__tests__/monthly-spend-service.test.ts`:
```typescript
import { beforeEach, describe, expect, it, vi } from "vitest";

function createSelectSequenceDb(results: unknown[]) {
  const pending = [...results];
  const chain = {
    from: vi.fn(() => chain),
    where: vi.fn(() => chain),
    leftJoin: vi.fn(() => chain),
    groupBy: vi.fn(() => chain),
    then: vi.fn((resolve: (value: unknown[]) => unknown) =>
      Promise.resolve(resolve(pending.shift() ?? []))
    ),
  };

  return {
    db: {
      select: vi.fn(() => chain),
    },
  };
}

describe("monthly spend hydration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("recomputes company spentMonthlyCents from current utc month", async () => {
    const dbStub = createSelectSequenceDb([
      [{ id: "company-1", spentMonthlyCents: 999999, ... }],
      [{ companyId: "company-1", spentMonthlyCents: 420 }],
    ]);

    const companies = companyService(dbStub.db as any);
    const [company] = await companies.list();

    expect(company.spentMonthlyCents).toBe(420);
  });
});
```

**What to Mock:**
- Database queries (create stubs that return test data)
- External service calls (API clients, webhooks)
- React Query `useQuery` in component tests
- Event handlers and callbacks

**What NOT to Mock:**
- Core business logic functions
- Utility/helper functions
- Data structures and formatters
- TypeScript type validation

## Fixtures and Factories

**Test Data:**

From `ui/src/lib/inbox.test.ts`:
```typescript
function makeApproval(status: Approval["status"]): Approval {
  return {
    id: `approval-${status}`,
    companyId: "company-1",
    type: "hire_agent",
    requestedByAgentId: null,
    requestedByUserId: null,
    status,
    payload: {},
    decisionNote: null,
    decidedByUserId: null,
    decidedAt: null,
    createdAt: new Date("2026-03-11T00:00:00.000Z"),
    updatedAt: new Date("2026-03-11T00:00:00.000Z"),
  };
}

function makeApprovalWithTimestamps(
  id: string,
  status: Approval["status"],
  updatedAt: string,
): Approval {
  return {
    ...makeApproval(status),
    id,
    createdAt: new Date(updatedAt),
    updatedAt: new Date(updatedAt),
  };
}

function makeIssue(id: string, isUnreadForMe: boolean): Issue {
  return { id, companyId: "company-1", ... };
}
```

**Location:**
- Test-local helper functions within test files (not shared)
- No separate fixture/factory files observed
- Factories follow `make[Type]()` naming: `makeApproval()`, `makeIssue()`, `makeRun()`

**Pattern:**
- Factories return complete, valid objects
- Override parameters for test-specific values
- Spread defaults then override: `{ ...makeApproval(status), id, ... }`

## Setup and Teardown

**Setup:**

From `server/src/__tests__/log-redaction.test.ts`:
```typescript
describe("log redaction", () => {
  it("redacts the active username inside home-directory paths", () => {
    const userName = "paperclipuser";
    const maskedUserName = maskUserNameForLogs(userName);
    const input = [
      `cwd=/Users/${userName}/paperclip`,
      `home=/home/${userName}/workspace`,
    ].join("\n");
    // test body
  });
});
```

From `server/src/__tests__/monthly-spend-service.test.ts`:
```typescript
describe("monthly spend hydration", () => {
  beforeEach(() => {
    vi.clearAllMocks();  // Reset all mocks before each test
  });

  it("recomputes company spentMonthlyCents...", async () => {
    // test body
  });
});
```

**Patterns:**
- `beforeEach(() => { vi.clearAllMocks() })` to reset mock state
- Test-local setup (no global beforeAll/afterAll observed)
- localStorage mocked at module level in UI tests (see `inbox.test.ts`)

## Coverage

**Requirements:** None enforced (no coverage config)

**View Coverage:**
Not configured; would run:
```bash
pnpm vitest run --coverage
```

## Test Types

**Unit Tests:**
- Scope: Single function or service method
- Approach: Pure function testing with mocked dependencies
- Examples: `shouldSyncCompanySelectionFromRoute()`, `maskUserNameForLogs()`, `computeInboxBadgeData()`
- Input/output focused: pass params, check return value

**Integration Tests:**
- Scope: Service methods with database operations
- Approach: Mock database layer with stub implementations
- Example: `monthly-spend-service.test.ts` tests `companyService.list()` with mocked Drizzle queries
- Multiple steps: fetch data, transform, return result

**E2E Tests:**
- Framework: Playwright (`tests/e2e/playwright.config.ts`)
- Run: `pnpm test:e2e` (headless) or `pnpm test:e2e:headed` (visible)
- Scope: Full application flow (user interactions, API calls, UI state)
- Examples: OAuth flow, board claim, onboarding wizard

## Common Patterns

**Async Testing:**

From `server/src/__tests__/monthly-spend-service.test.ts`:
```typescript
it("recomputes company spentMonthlyCents from the current utc month", async () => {
  const dbStub = createSelectSequenceDb([
    [{ id: "company-1", ... }],
    [{ companyId: "company-1", spentMonthlyCents: 420 }],
  ]);

  const companies = companyService(dbStub.db as any);
  const [company] = await companies.list();  // await the async call

  expect(company.spentMonthlyCents).toBe(420);
});
```

**Patterns:**
- `async` keyword on test function
- `await` Promise-returning calls
- Vitest handles async test completion automatically

**Error Testing:**

From `server/src/__tests__/log-redaction.test.ts`:
```typescript
it("recursively redacts nested event payloads", () => {
  const result = redactCurrentUserValue({
    cwd: `/Users/${userName}/paperclip`,
    nested: { author: userName },
  }, { userNames: [userName], homeDirs: [/Users/${userName}`] });

  expect(result).toEqual({
    cwd: `/Users/${maskedUserName}/paperclip`,
    nested: { author: maskedUserName },
  });
});

it("skips redaction when disabled", () => {
  const input = "cwd=/Users/paperclipuser/paperclip";
  expect(redactCurrentUserText(input, { enabled: false })).toBe(input);
});
```

**Patterns:**
- Test both error conditions (invalid input) and success paths
- Use `toEqual()` for deep object comparison
- Test feature toggles and edge cases

**React Component Testing:**

From `ui/src/context/LiveUpdatesProvider.test.ts`:
```typescript
// @vitest-environment node

describe("LiveUpdatesProvider issue invalidation", () => {
  it("refreshes touched inbox queries for issue activity", () => {
    const invalidations: unknown[] = [];
    const queryClient = {
      invalidateQueries: (input: unknown) => {
        invalidations.push(input);
      },
      getQueryData: () => undefined,
    };

    __liveUpdatesTestUtils.invalidateActivityQueries(
      queryClient as never,
      "company-1",
      {
        entityType: "issue",
        entityId: "issue-1",
        details: null,
      },
    );

    expect(invalidations).toContainEqual({
      queryKey: queryKeys.issues.listTouchedByMe("company-1"),
    });
  });
});
```

**Patterns:**
- Mock React Query client to verify query invalidations
- Test utils exposed for testing (see `__liveUpdatesTestUtils`)
- Test node environment specified: `// @vitest-environment node`

## Environment Configuration

**Server tests:**
- `server/vitest.config.ts`: `{ test: { environment: "node" } }`

**UI tests:**
- Default browser environment (jsdom)
- Node environment specified per-test when needed: `// @vitest-environment node`

**Database tests:**
- `packages/db/vitest.config.ts`: `{ test: { environment: "node" } }`

---

*Testing analysis: 2026-03-21*
