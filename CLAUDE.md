# Paperclip -- AI Agent Orchestration Platform

Fork maintained on `local/jason` branch with extensions for proactive orchestration, self-improving agent learnings, and multi-company management.

## Commands

```bash
pnpm dev              # Server + UI in watch mode (scripts/dev-runner.mjs)
pnpm dev:server       # Server only (tsx watch, auto-applies migrations)
pnpm dev:ui           # UI only (Vite dev server)
pnpm build            # Build all packages
pnpm typecheck        # Typecheck all packages
pnpm test             # Vitest watch mode
pnpm test:run         # All tests once
pnpm db:generate      # Generate Drizzle migration from schema changes
pnpm db:migrate       # Apply pending migrations
pnpm db:backup        # Backup database
```

## Environment

```bash
cp .env.example .env
# Required: DATABASE_URL (default: postgres://paperclip:paperclip@localhost:5432/paperclip)
# Optional: PORT (default: 3100), SERVE_UI (default: false)
# Postgres must be running (docker compose up -d or native)
```

## Architecture

```
paperclip/
  packages/
    db/              # Drizzle schema, migrations, seed
    shared/          # Types, validators, constants (explicit re-exports in index.ts)
    adapter-utils/   # Shared adapter helpers
    adapters/        # Per-LLM adapters (claude-local, lmstudio-direct, codex-local, ...)
    plugins/         # Plugin SDK and examples
  server/            # Express API (routes, services, heartbeat engine)
  ui/                # React + Vite (TanStack Router + Query)
  cli/               # CLI tool (@paperclipai/cli)
  skills/            # Built-in Claude Code skills
  scripts/           # Dev runner, release, backup
  tests/             # E2E (Playwright)
  doc/               # Platform docs (spec, deployment, releasing)
```

## Testing

- Framework: Vitest (vitest.config.ts)
- Test projects: packages/db, packages/adapters/opencode-local, server, ui, cli
- Single test: `pnpm vitest run server/src/__tests__/specific.test.ts`
- E2E: `pnpm test:e2e` (Playwright, needs running server)

## Git

- Branch: `local/jason` (fork with local extensions)
- origin: github.com/Eventlessdrop/paperclip.git (fork)
- upstream: github.com/paperclipai/paperclip.git (official)
- Do not commit pnpm-lock.yaml in PRs (CI owns it)

## Key Concepts

- **Company** -- top-level container with its own agents, goals, issues, projects. Board approval gates govern high-impact decisions.
- **Agent** -- AI worker with role, adapter config, heartbeat schedule. Statuses: idle, running, paused, error, terminated.
- **Heartbeat** -- periodic wake cycle where agent checks for work, executes tasks, reports back.
- **Adapter** -- bridge between Paperclip and LLM provider (lmstudio_direct, claude_local, codex_local, gemini_local, etc.).
- **Goal** -- hierarchical objectives (company -> team). Issues link to goals.
- **Issue** -- unit of work assigned to an agent, linked to a goal and project.
- **Learnings** -- self-improving knowledge captured from agent runs, injected into future prompts (local/jason extension).

## Companies (localhost:3100)

Jason runs four companies as a learning gradient toward full AI autonomy:

| Company | Prefix | Agents | Adapter | Automation | Project Repo |
|---------|--------|--------|---------|------------|-------------|
| **Chocolate Finance Japan** | CHO | 7 (paused) | claude_local | Human-assisted | None (ops only) |
| **MoneyDaruma** | MON | 12 (idle) | hermes_local | Human-in-the-loop | ~/Projects/MoneyDaruma/ |
| **Everaert Family** | EV | 3 (idle) | hermes_local | Personal AI team | None (family ops) |
| **RenAI** | REN | 6 (4 idle, 2 error) | lmstudio_direct | Fully autonomous | ~/Projects/renai/ |

**ChocFin:** Learning ground. Agents do operational work (ticket triage, status reports, knowledge lookups) backed by N8N workflows. Jason stays in the loop for all decisions.

**MoneyDaruma:** Scale a one-person side project. Agents handle code, content, outreach, customer service. Jason reviews before anything goes public. Near-term: Publer API for social posting, automated weekly newsletter.

**RenAI:** Test a 100% AI-run company. CEO agent plans goals, delegates issues, workers execute and ship. Zero human gates. LINE-based social skills coach for Japanese young adults.

Gradient: CHO (learn) -> MON (scale with approval) -> REN (full autonomy). Platform improvements benefit all four.

## Local Inference Stack

| Component | Details |
|-----------|---------|
| **Inference server** | [omlx](https://github.com/jundot/omlx) -- installed via homebrew |
| **Server address** | `127.0.0.1:8000/v1` |
| **Model (hermes agents)** | `qwen3.5-27b-8bit` |
| **Hermes framework** | [hermes-agent](https://github.com/NousResearch/hermes-agent) by NousResearch |
| **Hermes adapter** | `hermes-paperclip-adapter@0.3.0` (patched via `patches/hermes-paperclip-adapter@0.3.0.patch`) |

[omlx](https://github.com/jundot/omlx) replaced LM Studio as the inference server. Hermes agents (MON + EV) run through the [hermes-agent](https://github.com/NousResearch/hermes-agent) CLI which calls [omlx](https://github.com/jundot/omlx) at `127.0.0.1:8000/v1`. RenAI agents still use `lmstudio_direct` adapter (on lmstudio_direct pointing to a separate local server if running). CHO uses `claude_local` (Claude Code CLI).

Per-agent Hermes profiles live at `~/.hermes/profiles/{slug}/` with isolated SOUL.md, config.yaml (pointing to [omlx](https://github.com/jundot/omlx)), and .env. The adapter config in Paperclip DB carries `HERMES_HOME` pointing to the agent's profile directory.

## Local Extensions (local/jason branch)

- Agent learnings system (self-improving knowledge in postgres, injected into prompts)
- Proactive heartbeat orchestration (CEO planning loop with goal tracking, issue delegation, gap analysis)
- Worker idle behaviors (agents find useful work when nothing assigned)
- goalId filter on issue list API
- Instructions tab in UI (shows agent HEARTBEAT.md, SOUL.md, TOOLS.md, AGENTS.md content)

## Documentation

Detailed docs in `doc/`:
- `DEVELOPING.md` -- dev setup, deployment modes, lockfile policy
- `SPEC.md` -- platform specification (company model, board governance, agents)
- `DATABASE.md` -- schema documentation
- `DOCKER.md` -- Docker deployment
- `RELEASING.md` -- release process
- `plugins/` -- plugin development

## Gotchas

- **adapterConfig PATCH replaces entire object** -- always fetch current config, merge changes, then PATCH the merged result
- **packages/shared uses explicit re-exports** in index.ts -- add new exports manually
- **Skill injection** only works for claude_local, codex_local, cursor -- not lmstudio_direct
- **Agent instruction files** live in per-project dirs (e.g., ~/Projects/renai/agents/ceo/HEARTBEAT.md), not in Paperclip
- **vitest.config.ts** lists test projects explicitly -- new packages must be added
- **Node >= 20, pnpm 9.15.4** (package.json)

<!-- GSD:project-start source:PROJECT.md -->
## Project

**Paperclip -- AI Agent Orchestration Platform (local/jason fork)**

A personal fork of Paperclip extended for a four-company learning gradient toward full AI autonomy. 28 agents across ChocFin (human-assisted ops), MoneyDaruma (human-in-the-loop), Everaert Family (personal AI team), and RenAI (fully autonomous) run on local LLM inference (qwen3.5-27b-8bit via omlx) at zero API cost. The platform manages companies, agents, heartbeats, issues, goals, learnings, and workspace execution -- orchestrating AI workers the way a company orchestrates employees.

**Core Value:** Agents reliably execute work autonomously -- picking up issues, completing tasks, learning from mistakes, and reporting results -- without crashing, looping, or requiring human intervention.

### Constraints

- **Local LLM**: qwen3.5-27b-8bit on omlx (127.0.0.1:8000/v1) -- no cloud API fallback
- **Single machine**: M5 Max 128GB running Paperclip + omlx + n8n
- **Fork compatibility**: Changes should not break upstream merge
- **Agent instruction files**: Live in ~/Projects/renai/agents/, not in Paperclip repo
- **Serial execution**: globalMaxConcurrentRuns=1, agents take turns
<!-- GSD:project-end -->

<!-- GSD:stack-start source:codebase/STACK.md -->
## Technology Stack

## Languages
- TypeScript 5.7.3 - All source code (server, UI, CLI, adapters, plugins, database)
- JavaScript (Node.js) - Runtime and tooling
- HTML/CSS (Tailwind CSS 4.x for UI styling)
- SQL - PostgreSQL database queries via Drizzle ORM
## Runtime
- Node.js 20+ (required)
- pnpm 9.15.4
- Lockfile: `pnpm-lock.yaml` (v9.0, auto-install-peers enabled)
## Frameworks
- Express 5.1.0 - Backend HTTP server and API routing
- React 19.2.4 - Frontend UI framework
- Vite 6.4.1 - UI build tool and dev server
- Drizzle ORM 0.38.4 - Type-safe SQL query builder and migrations
- PostgreSQL (native or embedded-postgres 18.1.0-beta.16)
- postgres 3.4.5 - PostgreSQL client library
- Tailwind CSS 4.1.18 - Utility-first CSS framework
- @tailwindcss/vite 4.1.18 - Vite integration
- @tailwindcss/typography 0.5.19 - Rich text styling
- Radix UI 1.4.3 - Accessible component primitives
- Lucide React 0.574.0 - Icon library
- cmdk 1.1.1 - Command palette UI
- React Router DOM 7.13.0 - Client-side routing
- TanStack Query 5.90.21 - Server state management
- @dnd-kit (core 6.3.1, sortable 10.0.0) - Drag-and-drop functionality
- react-markdown 10.1.0 - Markdown rendering
- remark-gfm 4.0.1 - GitHub Flavored Markdown
- @mdxeditor/editor 3.52.4 - Rich markdown editor
- better-auth 1.4.18 - Email/password auth with Drizzle adapter
- Drizzle adapter for better-auth - Database integration
- Vitest 3.0.5+ - Unit test runner
- @playwright/test 1.58.2 - E2E testing
- Supertest 7.2.2 - HTTP assertion library
- JSDOM 28.1.0 - DOM environment for unit tests
- TypeScript 5.7.3 - Compilation and type checking
- tsx 4.19.2+ - TypeScript execution for development and scripts
- esbuild 0.27.3 - JavaScript bundler (CLI build)
- tsc - TypeScript compiler
- drizzle-kit 0.31.9 - Migration and schema generation
## Key Dependencies
- `@paperclipai/db` (workspace) - Database schema, migrations, seeders
- `@paperclipai/shared` (workspace) - Shared types and validators (exports via `index.ts`)
- `@paperclipai/adapter-*` (workspace) - LLM adapters (claude-local, lmstudio-direct, gemini-local, codex-local, cursor-local, openclaw-gateway, opencode-local, pi-local)
- `@paperclipai/plugin-sdk` (workspace) - Plugin framework and public API
- `@paperclipai/adapter-utils` (workspace) - Shared adapter utilities
- `@aws-sdk/client-s3` 3.888.0 - S3 file storage support
- `ws` 8.19.0 - WebSocket server (live events)
- `multer` 2.0.2 - File upload handling
- `dompurify` 3.3.2 - HTML sanitization
- `sharp` 0.34.5 - Image processing
- `zod` 3.24.2+ - Schema validation
- `ajv` 8.18.0 - JSON schema validation
- `ajv-formats` 3.0.1 - AJV format extensions
- `dotenv` 17.0.1 - Environment variable loading
- `pino` 9.6.0 - Structured logging
- `pino-http` 10.4.0 - HTTP request logging
- `pino-pretty` 13.1.3 - Pretty-printed logs
- `chokidar` 4.0.3 - File watching
- `detect-port` 2.1.0 - Available port detection
- `open` 11.0.0 - Open URLs in browser
- `commander` 13.1.0 - CLI argument parsing
- `@clack/prompts` 0.10.0 - Interactive CLI prompts
- `picocolors` 1.1.1 - Terminal color output
- `class-variance-authority` 0.7.1 - Component variant generation
- `clsx` 2.1.1 - Conditional CSS class merging
- `tailwind-merge` 3.4.1 - Tailwind class merging
- `mermaid` 11.12.0 - Diagram rendering
- `cross-env` 10.1.0 - Cross-platform environment variables
- `hermes-paperclip-adapter` 0.1.1 - Custom adapter
## Configuration
- `.env` file (local development, see `.env.example`)
- `PAPERCLIP_ENV_FILE_PATH` - Loads from `~/.paperclip/.env` if not in cwd
- Environment overrides file config with `override: false` (env is secondary)
- `package.json` - Root workspace and per-package configs
- `tsconfig.json` - TypeScript project references
- `tsconfig.base.json` - Shared TypeScript base config
- `vitest.config.ts` - Unit test configuration (root and per-package)
- `vite.config.ts` - UI build and dev server config (`ui/`)
- `drizzle.config.ts` - Database schema and migration config (`packages/db/`)
- `playwright.config.ts` - E2E test configuration (in `tests/e2e/` and `tests/release-smoke/`)
- `.npmrc` - pnpm auto-install-peers enabled
## Platform Requirements
- Node.js >= 20
- pnpm 9.15.4
- PostgreSQL (local or embedded via embedded-postgres)
- macOS/Linux/Windows with bash/zsh shell support
- Deployment: Docker (docker-compose support)
- Express.js on Node.js 20+
- PostgreSQL or compatible database
- Optional: AWS S3 for file storage (defaults to local disk)
## Storage & Persistence
- PostgreSQL (embedded or external)
- Embedded PostgreSQL data directory: `~/.paperclip/db` (configurable via `PAPERCLIP_STORAGE_LOCAL_DIR`)
- Default: Local disk (`~/.paperclip/storage/`)
- Optional: AWS S3 (bucket, region, endpoint configurable)
- Default: Local encrypted (`local_encrypted`)
- Alternative: Custom secret providers via `PAPERCLIP_SECRETS_PROVIDER`
- Database backup enabled by default (hourly, 7-day retention)
- Backup directory: `~/.paperclip/backups/`
## Scripts
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions

## Naming Patterns
- Services: `services/[name].ts` (e.g., `services/companies.ts`, `services/agents.ts`)
- Tests: `[name].test.ts` or `[name].spec.ts` (co-located with source)
- Hooks: `hooks/use[Name].ts` (e.g., `hooks/useAutosaveIndicator.ts`, `hooks/useCompanyPageMemory.ts`)
- Components: `components/[Name].tsx` (PascalCase, file matches export name)
- Pages: `pages/[Name].tsx` (PascalCase, e.g., `pages/Dashboard.tsx`, `pages/CompanySettings.tsx`)
- Utilities: `lib/[name].ts` (camelCase, e.g., `lib/queryKeys.ts`, `lib/inbox.ts`)
- Constants: Named UPPER_SNAKE_CASE within files (e.g., `PRESET_LABELS`, `STORAGE_KEY`, `PRESET_KEYS`)
- camelCase for all exported functions
- Service functions follow factory pattern: `export function companyService(db: Db) { return { list, getById, create, ... } }`
- Hook functions: `use[Name]` pattern (e.g., `useAutosaveIndicator`, `useCompanyPageMemory`, `useDismissedInboxItems`)
- Internal helper functions: descriptive camelCase names
- Example from `services/companies.ts`: `enrichCompany()`, `currentUtcMonthWindow()`, `deriveIssuePrefixBase()`, `isIssuePrefixConflict()`
- camelCase throughout
- Boolean variables often prefixed with `is`, `has`, `should` (e.g., `isIssuePrefixConflict`, `hasActiveInvite`)
- Refs use `Ref` suffix: `saveIdRef`, `savingTimerRef`, `prevCompanyId` (see `useAutosaveIndicator`, `useCompanyPageMemory`)
- Storage keys: `STORAGE_KEY` (e.g., `localStorage.getItem(STORAGE_KEY)`)
- PascalCase for interfaces, types, classes (e.g., `AutosaveState`, `DatePreset`, `BetterAuthSessionUser`)
- Type names exported from shared packages: `CompanyStatus`, `AgentStatus`, `IssueStatus`, `Approval`, `HeartbeatRun`, `Issue`
- Union types for literals: `type AutosaveState = "idle" | "saving" | "saved" | "error"`
## Code Style
- TypeScript strict mode enabled (`"strict": true` in tsconfig.base.json)
- ES2023 target, NodeNext module resolution
- No explicit formatter configured (eslint/prettier not found in root)
- Files use consistent spacing: 2-space indentation observed
- No `.eslintrc` or `.prettierrc` at root
- Type safety enforced at compile time only
## Import Organization
- `@/` prefix used in UI layer for absolute paths to `src/`
- Examples: `@/lib/router`, `@/components/ui/button`, `@/lib/queryKeys`
- Workspace packages referenced with `@paperclipai/` prefix: `@paperclipai/db`, `@paperclipai/shared`, `@paperclipai/server`
- `.ts` for TypeScript source files
- `.tsx` for React components
- `.js` used in import paths when needed (e.g., `"../errors.js"`)
## Error Handling
- Custom `HttpError` class with status codes: `export class HttpError extends Error { status: number; details?: unknown }`
- Named error helpers: `notFound(message)`, `badRequest(message, details?)`, `unauthorized()`, `forbidden()`, `conflict(message, details?)`, `unprocessable(message, details?)`
- Used in services: `if (!row) throw notFound("Company not found after creation")`
- Database errors caught by constraint name: `if (!isIssuePrefixConflict(error)) throw error`
- Async handlers wrap service calls and let errors propagate for Express middleware handling
- Used for multi-step mutations: `db.transaction(async (tx) => { ... })`
- Rollback on error is automatic
- Example from `services/companies.ts` `update()` and `remove()` methods
## Logging
- Log redaction: functions in `log-redaction.ts` handle PII (usernames, home directories)
- `maskUserNameForLogs()`, `redactCurrentUserText()`, `redactCurrentUserValue()` for sensitive text
- Used to sanitize logs before storage/output
## Comments
- Implementation details that aren't obvious from code
- Database constraint explanations (e.g., "Delete from child tables in dependency order")
- Example from `services/companies.ts`: `remove()` method documents deletion order
- Test setup comments sparse; test names are descriptive
- Not heavily used in services (minimal documentation on methods)
- Type definitions prioritized over comments
- React components have prop types via TypeScript
## Function Design
- Named parameters preferred (e.g., `{ companyId, pathname, fallbackCompanyId }` in `getRememberedPathOwnerCompanyId()`)
- Optional parameters with defaults: `now = new Date()` in `currentUtcMonthWindow()`
- Database dependency injection: `database: Pick<Db, "select"> = db` allows testing with mocks
- Async functions return Promises: `async function getMonthlySpendByCompanyIds(...): Promise<Map<string, number>>`
- Nullable returns for queries: `.then((rows) => rows[0] ?? null)`
- Null coalescing used: `?? 0`, `?? []`, `?? {}`
## Module Design
- Named exports preferred: `export function companyService(db: Db) { ... }`
- Barrel file pattern in `services/index.ts`: explicit re-exports of all services
- All workspace packages export via `packages/shared/src/index.ts` with explicit re-exports (no wildcard imports)
- `services/index.ts` lists all exported services
- `packages/shared/src/index.ts` explicitly re-exports constants, types, and validators
## React Patterns
- Default export the component: `export { Button, buttonVariants }`
- Props via TypeScript: `React.ComponentProps<"button"> & VariantProps<typeof buttonVariants>`
- Component names match filename (e.g., `Button.tsx` exports `Button`)
- Follow React hooks rules
- Return typed state and functions
- Example: `useAutosaveIndicator()` returns state + control functions (`reset`, `markDirty`, `runSave`)
- Storage-based hooks mock localStorage in tests (see `useInboxBadge.test.ts`)
- Centralized in `lib/queryKeys.ts`
- Hierarchical structure: `queryKeys.issues.list(companyId)`, `queryKeys.agents.detail(id)`
- Returned as const tuples for TanStack Query
- Pattern: `["entity-type", param1, param2]` as const
## Validation
- Config schemas: `configMetaSchema = z.object({ version: z.literal(1), ... })`
- Schema composition: `storageConfigSchema = z.discriminatedUnion("type", [storageLocalDiskConfigSchema, storageS3ConfigSchema])`
- Used in `packages/shared/src/config-schema.ts` for all configuration validation
- Database schemas defined via Drizzle ORM in `packages/db/src/schema/`
## Error Recovery
- Example: `createCompanyWithUniquePrefix()` retries with suffix on constraint violation
- Loop with attempt counter: `while (suffix < 10000) { try { ... } catch (error) { if (!isIssuePrefixConflict(error)) throw error; } }`
- Fallback values in queries: `spendByCompanyId.get(row.id) ?? 0`
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture

## Pattern Overview
- **Heartbeat-driven execution** - Agents wake on schedules or events and process work in isolated sessions
- **Multi-layer service architecture** - Clear separation between routes, services, database, and adapters
- **Event-driven messaging** - WebSocket live events for real-time UI sync, publish-subscribe pattern for internal events
- **Extensible adapter system** - LLM providers abstracted via adapter modules (claude_local, lmstudio_direct, etc.)
- **Plugin-based extensibility** - Worker-based plugin system for custom business logic and tool registration
- **Company-scoped multi-tenancy** - All entities (agents, issues, projects) belong to companies with permission isolation
- **Session-based runtime** - Agent runs execute in isolated workspace sessions with ephemeral runtime services
## Layers
- Purpose: React SPA for orchestrating companies, agents, issues, goals, and monitoring
- Location: `ui/src/`
- Contains: Page components, context providers, API clients, routing logic
- Depends on: API routes, WebSocket live events
- Used by: End users (board operators, system admins)
- Purpose: Express HTTP endpoints serving REST operations on domain entities
- Location: `server/src/routes/`
- Contains: Resource endpoints (companies.ts, agents.ts, issues.ts, etc.), request validation, response formatting
- Depends on: Service layer, database, storage service
- Used by: UI, external integrations, CLI
- Purpose: Domain business logic, state transitions, cross-entity coordination
- Location: `server/src/services/`
- Contains: Companies, Agents, Issues, Goals, Approvals, Heartbeat orchestration, Agent learnings, Budget enforcement, etc.
- Key services: `heartbeat.ts` (primary orchestration engine), `issues.ts`, `agents.ts`, `approvals.ts`, `budgets.ts`, `agent-learnings.ts`
- Depends on: Database, adapter registry, workspace runtime, event publishing
- Used by: Routes, other services
- Purpose: Bridge between Paperclip and LLM providers (Claude, LMStudio, Gemini, etc.)
- Location: `packages/adapters/`
- Contains: Per-adapter modules (claude-local, lmstudio-direct, gemini-local, opencode-local, etc.)
- Adapters: Registry pattern in `server/src/adapters/registry.ts`
- Depends on: adapter-utils package, external LLM APIs
- Used by: Heartbeat service during agent execution
- Purpose: PostgreSQL schema and Drizzle ORM operations
- Location: `packages/db/`
- Contains: Schema definitions, migrations, query builders
- Depends on: Drizzle ORM, PostgreSQL
- Used by: All service and route layers
- Purpose: Worker-based extensibility for custom business logic, jobs, events, and tools
- Location: `packages/plugins/sdk/`, `server/src/services/plugin-*.ts`
- Contains: Plugin manifest schema, job scheduling, event bus, tool dispatcher, lifecycle management
- Key components: `plugin-loader.ts`, `plugin-worker-manager.ts`, `plugin-job-scheduler.ts`, `plugin-event-bus.ts`, `plugin-tool-dispatcher.ts`
- Depends on: Worker API, database, event system
- Used by: Plugins, heartbeat service (tool invocation)
- Purpose: Provision and manage isolated execution environments for agent runs
- Location: `server/src/services/workspace-runtime.ts`, `server/src/services/execution-workspaces.ts`
- Contains: Git repo setup, Docker container orchestration, environment variable sanitization, artifact cleanup
- Depends on: Child process execution, Docker daemon, filesystem
- Used by: Heartbeat service, agent execution
- Purpose: WebSocket server for pushing live updates to UI clients
- Location: `server/src/realtime/live-events-ws.ts`, `server/src/services/live-events.ts`
- Contains: WebSocket connection management, company-scoped event subscriptions, event publishing
- Depends on: ws library, database authentication
- Used by: UI, service layer (publish events on state changes)
## Data Flow
- **Agent Runtime State** - `agentRuntimeState` table tracks agent status (idle, running, error), last heartbeat time
- **Agent Task Sessions** - `agentTaskSessions` table logs each execution with start/end time, status, result summary
- **Agent Learnings** - `agentLearnings` table stores knowledge extracted from runs (tiered: HOT/WARM/COLD with decay)
- **Budget Tracking** - `budgetIncidents` logs policy violations, `budgetPolicies` define enforcement rules
- **Issue Lifecycle** - `issues` table tracks status (open, assigned, in_progress, closed), approval gates, assignment
- **Activity Audit** - `activityLog` records all mutations with actor, timestamp, entity ID, change details
## Key Abstractions
- Purpose: Represents an AI worker with role, adapter config, and execution state
- Examples: `packages/db/src/schema/agents.ts`, `server/src/services/agents.ts`
- Pattern: Agents belong to companies, have optional manager relationships (`reportsTo`), execute work via adapters, track runtime state in separate `agentRuntimeState` table
- Properties: name, role (general/ceo/worker), adapter type and config, budget, permissions, metadata
- Lifecycle: Created by board, paused/resumed, status transitions during heartbeat
- Purpose: Discrete piece of work assigned to agents
- Examples: `packages/db/src/schema/issues.ts`, `server/src/services/issues.ts`
- Pattern: Issues linked to projects and goals, support approval gates before execution, track assignment and status
- Properties: title, description, status (open/assigned/in_progress/closed), assignee, approvals, priority, execution workspace
- Workflow: Created -> Assigned to agent -> Pulled during heartbeat -> Executed -> Approved/Rejected -> Closed
- Purpose: Isolated environment for agent execution (git repo + Docker container)
- Examples: `server/src/services/execution-workspaces.ts`, `server/src/services/execution-workspace-policy.ts`
- Pattern: Managed workspace (created per issue) vs. default workspace (agent-owned, persists across runs)
- Properties: workspace mode (managed/default), runtime services (Docker, process handles), artifact directory
- Lifecycle: Initialized on first run, optionally compacted on memory pressure, cleaned up after execution
- Purpose: Unified interface to different LLM providers
- Examples: `packages/adapters/claude-local/`, `packages/adapters/lmstudio-direct/`
- Pattern: Each adapter exports execute() function, session codec for state management, usage summary
- Key types: `AdapterExecutionContext`, `AdapterExecutionResult`, `AdapterSessionCodec`
- Registered via: `server/src/adapters/registry.ts`
- Purpose: Self-improving knowledge extracted from agent execution
- Examples: `server/src/services/agent-learnings.ts`, `packages/db/src/schema/agent_learnings.ts`
- Pattern: Tiered memory (HOT/WARM/COLD) with token decay, extracted on each heartbeat, injected into next prompt
- Properties: memory tier, confidence, created/accessed timestamps, content
- Lifecycle: Created as HOT, promoted to WARM/COLD based on usage, eventually purged
- Purpose: Custom business logic packaged as worker module with jobs, events, and tools
- Examples: `packages/plugins/sdk/`, `packages/plugins/examples/`
- Pattern: Manifest defines entry points, worker runs in isolated thread, host provides SDK APIs
- Key concepts: jobs (async work), events (subscriptions to state changes), tools (invokable from adapters), state (persistent KV)
- Lifecycle: Loaded on startup, can be enabled/disabled at runtime, workers restart on code changes
## Entry Points
- Location: `server/src/index.ts`
- Triggers: `pnpm dev:server` or deployment
- Responsibilities: Initialize Express app, PostgreSQL connection, plugin system, heartbeat engine, WebSocket server, storage service
- Location: `server/src/app.ts`
- Triggers: Called from `index.ts` during server startup
- Responsibilities: Wire routes, middleware, plugin infrastructure, UI static/dev serving
- Location: `server/src/services/heartbeat.ts`
- Triggers: Cron schedule (configurable interval), wake requests, routine triggers
- Responsibilities: Poll agents for work, coordinate issue assignment, invoke adapters, manage workspace lifecycle, record results
- Location: `ui/src/main.tsx`
- Triggers: Browser navigation, `pnpm dev:ui` (Vite dev server)
- Responsibilities: React root, provider setup (CompanyProvider, QueryClient, etc.), router initialization
- Location: `cli/src/`
- Triggers: `paperclip` command line
- Responsibilities: Standalone tooling for company management, agent configuration, issue operations
## Error Handling
- **Adapter Errors** - Caught during execution, recorded in `heartbeatRunEvents`, task session marked failed, no retry (board reviews and reassigns)
- **Database Errors** - Logged with context, route returns 500 or business error (e.g., conflict on duplicate), not retried at route level
- **Workspace Setup Errors** - Logged, execution prevented, issue remains open for human review
- **WebSocket Disconnections** - Subscribers silently reconnect, no message loss (events are transient)
- **Plugin Errors** - Worker crash logged and reported to host, job marked failed, lifecycle manager quarantines problematic plugins
- **Budget Enforcement** - Violations recorded in `budgetIncidents`, agent paused if policy is "hard_stop", event published for UI
## Cross-Cutting Concerns
- Routes use `validate` middleware for schema validation
- Shared types in `packages/shared/src/` provide type safety
- Local mode: `local_trusted` deployment mode trusts `local-board` actor
- Authenticated mode: BetterAuth session resolution, JWT verification for agent API keys
- Middleware: `server/src/middleware/auth.ts` populates `req.actor`
- Company membership required (board members or agents in company)
- Agent permissions stored in `agents.permissions` JSONB
- Board approval gates enforce decision points via `approvals` table
- `server/src/middleware/board-mutation-guard.ts` prevents non-board mutations in certain modes
- Each execution records `UsageSummary` (tokens, cost)
- `costService` aggregates to agent and company monthly spend
- Budget policies checked before heartbeat execution
<!-- GSD:architecture-end -->

<!-- GSD:workflow-start source:GSD defaults -->
## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd:quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd:debug` for investigation and bug fixing
- `/gsd:execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->
## Developer Profile

> Profile not yet configured. Run `/gsd:profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
