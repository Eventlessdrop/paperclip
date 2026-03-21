# Coding Conventions

**Analysis Date:** 2026-03-21

## Naming Patterns

**Files:**
- Services: `services/[name].ts` (e.g., `services/companies.ts`, `services/agents.ts`)
- Tests: `[name].test.ts` or `[name].spec.ts` (co-located with source)
- Hooks: `hooks/use[Name].ts` (e.g., `hooks/useAutosaveIndicator.ts`, `hooks/useCompanyPageMemory.ts`)
- Components: `components/[Name].tsx` (PascalCase, file matches export name)
- Pages: `pages/[Name].tsx` (PascalCase, e.g., `pages/Dashboard.tsx`, `pages/CompanySettings.tsx`)
- Utilities: `lib/[name].ts` (camelCase, e.g., `lib/queryKeys.ts`, `lib/inbox.ts`)
- Constants: Named UPPER_SNAKE_CASE within files (e.g., `PRESET_LABELS`, `STORAGE_KEY`, `PRESET_KEYS`)

**Functions:**
- camelCase for all exported functions
- Service functions follow factory pattern: `export function companyService(db: Db) { return { list, getById, create, ... } }`
- Hook functions: `use[Name]` pattern (e.g., `useAutosaveIndicator`, `useCompanyPageMemory`, `useDismissedInboxItems`)
- Internal helper functions: descriptive camelCase names
- Example from `services/companies.ts`: `enrichCompany()`, `currentUtcMonthWindow()`, `deriveIssuePrefixBase()`, `isIssuePrefixConflict()`

**Variables:**
- camelCase throughout
- Boolean variables often prefixed with `is`, `has`, `should` (e.g., `isIssuePrefixConflict`, `hasActiveInvite`)
- Refs use `Ref` suffix: `saveIdRef`, `savingTimerRef`, `prevCompanyId` (see `useAutosaveIndicator`, `useCompanyPageMemory`)
- Storage keys: `STORAGE_KEY` (e.g., `localStorage.getItem(STORAGE_KEY)`)

**Types:**
- PascalCase for interfaces, types, classes (e.g., `AutosaveState`, `DatePreset`, `BetterAuthSessionUser`)
- Type names exported from shared packages: `CompanyStatus`, `AgentStatus`, `IssueStatus`, `Approval`, `HeartbeatRun`, `Issue`
- Union types for literals: `type AutosaveState = "idle" | "saving" | "saved" | "error"`

## Code Style

**Formatting:**
- TypeScript strict mode enabled (`"strict": true` in tsconfig.base.json)
- ES2023 target, NodeNext module resolution
- No explicit formatter configured (eslint/prettier not found in root)
- Files use consistent spacing: 2-space indentation observed

**Linting:**
- No `.eslintrc` or `.prettierrc` at root
- Type safety enforced at compile time only

## Import Organization

**Order (observed):**
1. Node standard library: `import { ... } from "node:fs"`
2. Third-party libraries: `import { ... } from "express"`, `import { z } from "zod"`
3. Drizzle ORM: `import { and, eq, ... } from "drizzle-orm"`
4. Local workspace packages: `import type { Db } from "@paperclipai/db"`
5. Relative local imports: `import { notFound, unprocessable } from "../errors.js"`
6. React/UI imports (if applicable): `import { useQuery } from "@tanstack/react-query"`

**Path Aliases:**
- `@/` prefix used in UI layer for absolute paths to `src/`
- Examples: `@/lib/router`, `@/components/ui/button`, `@/lib/queryKeys`
- Workspace packages referenced with `@paperclipai/` prefix: `@paperclipai/db`, `@paperclipai/shared`, `@paperclipai/server`

**File extensions:**
- `.ts` for TypeScript source files
- `.tsx` for React components
- `.js` used in import paths when needed (e.g., `"../errors.js"`)

## Error Handling

**Patterns:**
- Custom `HttpError` class with status codes: `export class HttpError extends Error { status: number; details?: unknown }`
- Named error helpers: `notFound(message)`, `badRequest(message, details?)`, `unauthorized()`, `forbidden()`, `conflict(message, details?)`, `unprocessable(message, details?)`
- Used in services: `if (!row) throw notFound("Company not found after creation")`
- Database errors caught by constraint name: `if (!isIssuePrefixConflict(error)) throw error`
- Async handlers wrap service calls and let errors propagate for Express middleware handling

**Database transactions:**
- Used for multi-step mutations: `db.transaction(async (tx) => { ... })`
- Rollback on error is automatic
- Example from `services/companies.ts` `update()` and `remove()` methods

## Logging

**Framework:** console and pino (from package.json)

**Patterns:**
- Log redaction: functions in `log-redaction.ts` handle PII (usernames, home directories)
- `maskUserNameForLogs()`, `redactCurrentUserText()`, `redactCurrentUserValue()` for sensitive text
- Used to sanitize logs before storage/output

## Comments

**When to Comment:**
- Implementation details that aren't obvious from code
- Database constraint explanations (e.g., "Delete from child tables in dependency order")
- Example from `services/companies.ts`: `remove()` method documents deletion order
- Test setup comments sparse; test names are descriptive

**JSDoc/TSDoc:**
- Not heavily used in services (minimal documentation on methods)
- Type definitions prioritized over comments
- React components have prop types via TypeScript

## Function Design

**Size:** Functions range from 5-50 lines; longer operations decomposed into smaller helpers

**Parameters:**
- Named parameters preferred (e.g., `{ companyId, pathname, fallbackCompanyId }` in `getRememberedPathOwnerCompanyId()`)
- Optional parameters with defaults: `now = new Date()` in `currentUtcMonthWindow()`
- Database dependency injection: `database: Pick<Db, "select"> = db` allows testing with mocks

**Return Values:**
- Async functions return Promises: `async function getMonthlySpendByCompanyIds(...): Promise<Map<string, number>>`
- Nullable returns for queries: `.then((rows) => rows[0] ?? null)`
- Null coalescing used: `?? 0`, `?? []`, `?? {}`

**Service Factory Pattern:**
```typescript
export function companyService(db: Db) {
  // Private helpers
  function enrichCompany<T extends { logoAssetId: string | null }>(company: T) {
    return { ...company, logoUrl: ... };
  }

  // Public API
  return {
    list: async () => { ... },
    getById: async (id: string) => { ... },
    create: async (data: ...) => { ... },
  };
}
```

## Module Design

**Exports:**
- Named exports preferred: `export function companyService(db: Db) { ... }`
- Barrel file pattern in `services/index.ts`: explicit re-exports of all services
- All workspace packages export via `packages/shared/src/index.ts` with explicit re-exports (no wildcard imports)

**Barrel Files:**
- `services/index.ts` lists all exported services
- `packages/shared/src/index.ts` explicitly re-exports constants, types, and validators

**Service methods return objects:**
```typescript
return {
  list: () => { ... },
  getById: (id: string) => { ... },
  create: (data: ...) => { ... },
  update: (id: string, data: ...) => { ... },
  remove: (id: string) => { ... },
  stats: () => { ... },
};
```

## React Patterns

**Component files:**
- Default export the component: `export { Button, buttonVariants }`
- Props via TypeScript: `React.ComponentProps<"button"> & VariantProps<typeof buttonVariants>`
- Component names match filename (e.g., `Button.tsx` exports `Button`)

**Hooks:**
- Follow React hooks rules
- Return typed state and functions
- Example: `useAutosaveIndicator()` returns state + control functions (`reset`, `markDirty`, `runSave`)
- Storage-based hooks mock localStorage in tests (see `useInboxBadge.test.ts`)

**Query keys:**
- Centralized in `lib/queryKeys.ts`
- Hierarchical structure: `queryKeys.issues.list(companyId)`, `queryKeys.agents.detail(id)`
- Returned as const tuples for TanStack Query
- Pattern: `["entity-type", param1, param2]` as const

## Validation

**Framework:** Zod for runtime validation

**Patterns:**
- Config schemas: `configMetaSchema = z.object({ version: z.literal(1), ... })`
- Schema composition: `storageConfigSchema = z.discriminatedUnion("type", [storageLocalDiskConfigSchema, storageS3ConfigSchema])`
- Used in `packages/shared/src/config-schema.ts` for all configuration validation
- Database schemas defined via Drizzle ORM in `packages/db/src/schema/`

## Error Recovery

**Retry logic:**
- Example: `createCompanyWithUniquePrefix()` retries with suffix on constraint violation
- Loop with attempt counter: `while (suffix < 10000) { try { ... } catch (error) { if (!isIssuePrefixConflict(error)) throw error; } }`
- Fallback values in queries: `spendByCompanyId.get(row.id) ?? 0`

---

*Convention analysis: 2026-03-21*
