# Codebase Structure

**Analysis Date:** 2026-03-21

## Directory Layout

```
paperclip/
├── packages/                    # Core shared packages (pnpm workspaces)
│   ├── db/                      # Drizzle ORM schema & migrations
│   ├── shared/                  # Shared types & validators (explicit index.ts re-exports)
│   ├── adapter-utils/           # Shared utilities for adapter implementations
│   ├── adapters/                # Per-LLM adapter modules
│   │   ├── claude-local/
│   │   ├── lmstudio-direct/
│   │   ├── gemini-local/
│   │   ├── codex-local/
│   │   ├── cursor-local/
│   │   ├── opencode-local/
│   │   ├── pi-local/
│   │   └── openclaw-gateway/
│   └── plugins/                 # Plugin SDK & examples
│       ├── sdk/
│       ├── create-paperclip-plugin/
│       └── examples/
├── server/                      # Express API server
│   └── src/
│       ├── routes/              # HTTP endpoint handlers (24 route files)
│       ├── services/            # Domain logic layer (40+ service files)
│       ├── middleware/          # Express middleware (auth, logging, guards)
│       ├── adapters/            # Adapter registry & runtime
│       ├── realtime/            # WebSocket live events
│       ├── storage/             # File storage abstraction (S3, local, etc.)
│       ├── auth/                # Authentication providers
│       ├── app.ts              # Express app factory
│       └── index.ts            # Server entrypoint
├── ui/                          # React + Vite SPA
│   └── src/
│       ├── pages/               # Route page components (50+ pages)
│       ├── components/          # Reusable React components
│       ├── context/             # React Context providers (9 providers)
│       ├── api/                 # API client layer (25+ API modules)
│       ├── hooks/               # Custom React hooks
│       ├── lib/                 # Utilities (routing, query keys, helpers)
│       ├── office/              # 3D office interface (sprites, engine, editor)
│       ├── adapters/            # UI adapter-specific config
│       ├── plugins/             # Plugin UI integration
│       ├── fixtures/            # Mock data for dev
│       └── main.tsx            # React entry point
├── cli/                         # @paperclipai/cli command-line tool
│   └── src/
├── skills/                      # Built-in Claude Code skills
│   ├── paperclip/
│   ├── paperclip-create-agent/
│   ├── paperclip-create-plugin/
│   └── para-memory-files/
├── tests/                       # E2E & release smoke tests
│   ├── e2e/                     # Playwright test suite
│   └── release-smoke/
├── doc/                         # Platform documentation
│   ├── spec/                    # Specification docs
│   ├── plugins/                 # Plugin development guides
│   └── experimental/
├── .planning/codebase/          # GSD analysis documents (this file lives here)
├── .agents/                     # Agent instruction bundles
└── vitest.config.ts            # Test configuration with project list
```

## Directory Purposes

**`packages/db/`:**
- Purpose: PostgreSQL schema definitions and migrations
- Contains: Drizzle ORM table definitions (companies, agents, issues, goals, learnings, etc.), migration files
- Key files: `src/schema/` (24+ table files), `src/client.ts` (Drizzle client setup), `src/migrations/` (timestamped migration files)

**`packages/shared/`:**
- Purpose: Type definitions and validators shared across server, UI, CLI
- Contains: TypeScript types (Company, Agent, Issue, Goal, etc.), zod validators, constants
- Important: Exports are explicit via `src/index.ts` - must be manually added when adding new exports

**`packages/adapter-utils/`:**
- Purpose: Shared utilities and types for adapter implementations
- Contains: Base types for `AdapterExecutionContext`, `AdapterExecutionResult`, session compression utilities

**`packages/adapters/*/`:**
- Purpose: Per-provider LLM adapters (one directory per LLM)
- Contains: Adapter-specific `execute()` function, model registry, session codec, integration with provider SDKs
- Pattern: Each adapter is independently buildable and testable

**`server/src/routes/`:**
- Purpose: Express HTTP endpoint definitions
- Contains: 24 route handlers: companies.ts, agents.ts, issues.ts, goals.ts, projects.ts, approvals.ts, agent-learnings.ts, etc.
- Pattern: Each route file exports a default function `(db: Db, ...deps?) => Router` that returns an Express Router
- Key routes: `/api/companies/*`, `/api/agents/*`, `/api/issues/*`, `/api/approvals/*`, `/api/heartbeat/*`

**`server/src/services/`:**
- Purpose: Domain business logic and state management
- Contains: 45+ services organized by entity
- Key services:
  - `heartbeat.ts` - Primary orchestration engine (largest file, ~2000 LOC)
  - `agents.ts`, `issues.ts`, `companies.ts` - Entity CRUD and state transitions
  - `approvals.ts` - Board approval workflow
  - `agent-learnings.ts` - Tiered memory management
  - `budgets.ts` - Cost enforcement and policy gates
  - `execution-workspaces.ts` - Workspace lifecycle management
  - `plugin-*.ts` - Plugin loading, job scheduling, event dispatch

**`server/src/middleware/`:**
- Purpose: Express middleware
- Files: `auth.ts` (JWT/session verification), `logger.ts` (Winston setup), `error-handler.ts`, `validate.ts` (schema validation), `board-mutation-guard.ts`, `private-hostname-guard.ts`

**`server/src/adapters/`:**
- Purpose: Adapter loading and registry
- Files: `registry.ts` (adapter discovery and loading), `utils.ts` (shared adapter utilities)

**`server/src/realtime/`:**
- Purpose: WebSocket real-time events
- Files: `live-events-ws.ts` (WebSocket connection upgrade, authentication), `live-events.ts` (event publishing)

**`server/src/storage/`:**
- Purpose: File storage abstraction
- Contains: S3 client, local filesystem adapter, upload/download handlers

**`server/src/auth/`:**
- Purpose: Authentication provider integrations
- Files: `better-auth.ts` (BetterAuth setup for authenticated deployments)

**`ui/src/pages/`:**
- Purpose: Route page components
- Files: Dashboard.tsx, Companies.tsx, Agents.tsx, AgentDetail.tsx, Issues.tsx, IssueDetail.tsx, Goals.tsx, ApprovalDetail.tsx, ExecutionWorkspaceDetail.tsx, Settings pages, etc.
- Pattern: One file per main route, typically exports default component

**`ui/src/components/`:**
- Purpose: Reusable React components
- Contains: `ui/` (Shadcn UI components), `transcript/` (chat/execution transcript components), other shared UI elements

**`ui/src/context/`:**
- Purpose: React Context providers for global state
- Files: CompanyContext.tsx, LiveUpdatesProvider.tsx, ThemeContext.tsx, DialogContext.tsx, ToastContext.tsx, etc.
- Pattern: Provider exports context + custom hook (`useContext()`)

**`ui/src/api/`:**
- Purpose: API client layer wrapping `/api` endpoints
- Files: companies.ts, agents.ts, issues.ts, goals.ts, approvals.ts, heartbeats.ts, etc.
- Pattern: Each file exports API object with methods (list, create, update, delete, etc.)

**`ui/src/lib/`:**
- Purpose: Utilities and helpers
- Files: `router.tsx` (company-aware routing wrappers), `queryKeys.ts` (React Query key factory), `company-routes.ts` (URL helpers), `company-selection.ts` (selection logic), etc.

**`ui/src/office/`:**
- Purpose: 3D isometric office visualization
- Contains: `engine/` (physics/rendering), `sprites/` (sprite sheets), `components/` (office UI), `editor/` (visual builder), `layout/` (grid system)

**`cli/src/`:**
- Purpose: Command-line tool for Paperclip operations
- Contains: Command implementations (company create, agent config, etc.)

**`skills/`:**
- Purpose: Built-in Claude Code skills for Paperclip automation
- Contains: Skills for creating agents, companies, and managing plugin development

**`tests/e2e/`:**
- Purpose: End-to-end tests using Playwright
- Contains: Test scenarios for UI workflows, API integration

**`.planning/codebase/`:**
- Purpose: GSD codebase analysis documents
- Contains: ARCHITECTURE.md, STRUCTURE.md, CONVENTIONS.md, TESTING.md, CONCERNS.md, STACK.md, INTEGRATIONS.md

## Key File Locations

**Entry Points:**
- `server/src/index.ts` - Server main (startServer function)
- `ui/src/main.tsx` - UI React root
- `cli/src/index.ts` - CLI entry

**Configuration:**
- `server/src/config.ts` - Server config loader (environment variables)
- `ui/vite.config.ts` - Vite build config
- `server/src/auth/better-auth.ts` - Auth provider setup
- `.env.example` - Environment variable template

**Core Logic:**
- `server/src/services/heartbeat.ts` - Heartbeat orchestration (1900+ lines)
- `server/src/app.ts` - Express app factory (400+ lines)
- `ui/src/context/CompanyContext.tsx` - Company state management
- `ui/src/lib/router.tsx` - Company-aware routing

**Database:**
- `packages/db/src/schema/` - All table definitions (companies.ts, agents.ts, issues.ts, etc.)
- `packages/db/src/client.ts` - Drizzle client creation

**Type Definitions:**
- `packages/shared/src/types/` - Entity types
- `packages/shared/src/index.ts` - Public API exports (must be updated manually)

**Testing:**
- `server/src/__tests__/` - Server unit tests
- `ui/src/__tests__/` - UI unit tests
- `tests/e2e/` - Playwright E2E tests
- `vitest.config.ts` - Vitest configuration with project list

## Naming Conventions

**Files:**
- Services: `{entity}.ts` (e.g., agents.ts, issues.ts)
- Routes: `{resource}.ts` (e.g., companies.ts, approvals.ts)
- Database tables: `{entity}.ts` in snake_case (e.g., agent_learnings.ts, company_skills.ts)
- React pages: `{PageName}.tsx` (PascalCase)
- React components: `{ComponentName}.tsx` (PascalCase)
- Utilities: `{functionPurpose}.ts` (camelCase)
- Tests: `{subject}.test.ts` or `{subject}.spec.ts`

**Directories:**
- Lowercase, hyphen-separated: `agent-learnings`, `plugin-sdk`, `execution-workspaces`
- Plural for collections: `pages`, `components`, `routes`, `services`, `middleware`

**Functions & Variables:**
- camelCase for functions and variables
- PascalCase for classes and React components
- UPPER_SNAKE_CASE for constants

## Where to Add New Code

**New API Endpoint:**
1. Create or update route file in `server/src/routes/{resource}.ts`
2. Export router from route handler function
3. Register in `server/src/app.ts` via `api.use()`
4. Add corresponding service method in `server/src/services/{entity}.ts`

**New Database Table:**
1. Create schema file in `packages/db/src/schema/{entity}.ts`
2. Generate migration: `pnpm db:generate`
3. Add exports to `packages/db/src/schema/index.ts`
4. Add type to `packages/shared/src/types/`
5. Add service in `server/src/services/{entity}.ts`

**New React Page:**
1. Create page component in `ui/src/pages/{PageName}.tsx`
2. Add route in main router (typically managed in `ui/src/lib/router.tsx`)
3. Add query keys in `ui/src/lib/queryKeys.ts` if using React Query
4. Create API client in `ui/src/api/{resource}.ts` if needed

**New Plugin:**
1. Use `create-paperclip-plugin` or clone `plugin-hello-world-example`
2. Implement `src/worker.ts` with `definePlugin()` call
3. Implement `src/ui/` if providing UI components
4. Package as npm module and install locally or via registry

**New Utility/Helper:**
1. If shared: `packages/shared/src/lib/{purpose}.ts` + export in `packages/shared/src/index.ts`
2. If UI only: `ui/src/lib/{purpose}.ts`
3. If server only: `server/src/lib/{purpose}.ts` or dedicated service

## Special Directories

**`node_modules/`:**
- Purpose: Dependency tree (pnpm)
- Generated: Yes
- Committed: No

**`dist/` (server, ui, cli):**
- Purpose: Built output
- Generated: Yes
- Committed: No

**`packages/db/src/migrations/`:**
- Purpose: Timestamped SQL migration files
- Generated: Yes (by `pnpm db:generate`)
- Committed: Yes

**`.agents/skills/`:**
- Purpose: Agent instruction bundles for Paperclip automation
- Generated: No
- Committed: Yes
- Manual: Added by users running Paperclip as orchestration platform

**`.claude/skills/`:**
- Purpose: Claude Code skills for development workflows
- Generated: No
- Committed: Yes

**`public/office/`:**
- Purpose: Static assets for 3D office visualization
- Generated: No
- Committed: Yes

---

*Structure analysis: 2026-03-21*
