# Architecture

**Analysis Date:** 2026-03-21

## Pattern Overview

**Overall:** Layered event-driven architecture with a central heartbeat orchestration engine.

**Key Characteristics:**
- **Heartbeat-driven execution** - Agents wake on schedules or events and process work in isolated sessions
- **Multi-layer service architecture** - Clear separation between routes, services, database, and adapters
- **Event-driven messaging** - WebSocket live events for real-time UI sync, publish-subscribe pattern for internal events
- **Extensible adapter system** - LLM providers abstracted via adapter modules (claude_local, lmstudio_direct, etc.)
- **Plugin-based extensibility** - Worker-based plugin system for custom business logic and tool registration
- **Company-scoped multi-tenancy** - All entities (agents, issues, projects) belong to companies with permission isolation
- **Session-based runtime** - Agent runs execute in isolated workspace sessions with ephemeral runtime services

## Layers

**Presentation (UI):**
- Purpose: React SPA for orchestrating companies, agents, issues, goals, and monitoring
- Location: `ui/src/`
- Contains: Page components, context providers, API clients, routing logic
- Depends on: API routes, WebSocket live events
- Used by: End users (board operators, system admins)

**API Routes:**
- Purpose: Express HTTP endpoints serving REST operations on domain entities
- Location: `server/src/routes/`
- Contains: Resource endpoints (companies.ts, agents.ts, issues.ts, etc.), request validation, response formatting
- Depends on: Service layer, database, storage service
- Used by: UI, external integrations, CLI

**Service Layer:**
- Purpose: Domain business logic, state transitions, cross-entity coordination
- Location: `server/src/services/`
- Contains: Companies, Agents, Issues, Goals, Approvals, Heartbeat orchestration, Agent learnings, Budget enforcement, etc.
- Key services: `heartbeat.ts` (primary orchestration engine), `issues.ts`, `agents.ts`, `approvals.ts`, `budgets.ts`, `agent-learnings.ts`
- Depends on: Database, adapter registry, workspace runtime, event publishing
- Used by: Routes, other services

**Adapter Layer:**
- Purpose: Bridge between Paperclip and LLM providers (Claude, LMStudio, Gemini, etc.)
- Location: `packages/adapters/`
- Contains: Per-adapter modules (claude-local, lmstudio-direct, gemini-local, opencode-local, etc.)
- Adapters: Registry pattern in `server/src/adapters/registry.ts`
- Depends on: adapter-utils package, external LLM APIs
- Used by: Heartbeat service during agent execution

**Data Access (Database):**
- Purpose: PostgreSQL schema and Drizzle ORM operations
- Location: `packages/db/`
- Contains: Schema definitions, migrations, query builders
- Depends on: Drizzle ORM, PostgreSQL
- Used by: All service and route layers

**Plugin System:**
- Purpose: Worker-based extensibility for custom business logic, jobs, events, and tools
- Location: `packages/plugins/sdk/`, `server/src/services/plugin-*.ts`
- Contains: Plugin manifest schema, job scheduling, event bus, tool dispatcher, lifecycle management
- Key components: `plugin-loader.ts`, `plugin-worker-manager.ts`, `plugin-job-scheduler.ts`, `plugin-event-bus.ts`, `plugin-tool-dispatcher.ts`
- Depends on: Worker API, database, event system
- Used by: Plugins, heartbeat service (tool invocation)

**Workspace Runtime:**
- Purpose: Provision and manage isolated execution environments for agent runs
- Location: `server/src/services/workspace-runtime.ts`, `server/src/services/execution-workspaces.ts`
- Contains: Git repo setup, Docker container orchestration, environment variable sanitization, artifact cleanup
- Depends on: Child process execution, Docker daemon, filesystem
- Used by: Heartbeat service, agent execution

**Real-Time Events:**
- Purpose: WebSocket server for pushing live updates to UI clients
- Location: `server/src/realtime/live-events-ws.ts`, `server/src/services/live-events.ts`
- Contains: WebSocket connection management, company-scoped event subscriptions, event publishing
- Depends on: ws library, database authentication
- Used by: UI, service layer (publish events on state changes)

## Data Flow

**Agent Heartbeat (Primary Workflow):**

1. **Trigger** - Heartbeat service wakes agent (schedule or wake request)
2. **Session Start** - Create agent task session record in DB
3. **Workspace Preparation** - Resolve or create execution workspace (git clone, Docker setup)
4. **Issue Checkout** - Assign work from issue queue to agent
5. **Adapter Invocation** - Load agent adapter (claude_local, lmstudio_direct, etc.), pass execution context
6. **Tool Execution** - If adapter requests tools, invoke plugins via tool dispatcher
7. **Session Compaction** - Optionally compress session history if tokens exceeded
8. **Result Recording** - Store execution result, cost tracking, learnings extraction
9. **Activity Logging** - Publish events to live-events bus, record activity log
10. **Cleanup** - Release workspace resources, mark task session complete

**Live Update Flow:**

1. Service makes state change (e.g., `issueService.updateStatus()`)
2. Service publishes event to `live-events.ts` via `publishLiveEvent()`
3. Event stored briefly in memory and sent to WebSocket subscribers
4. UI receives event through WebSocket connection (Company live event subscription)
5. React Query cache updates, UI re-renders

**Plugin Job Execution:**

1. Heartbeat or user triggers plugin job
2. `plugin-job-coordinator.ts` queues job in `pluginJobStore`
3. `plugin-job-scheduler.ts` assigns job to idle worker via `plugin-worker-manager.ts`
4. Worker executes job, sends progress/result back to host via message passing
5. Host records result in database and publishes events

**State Management:**

- **Agent Runtime State** - `agentRuntimeState` table tracks agent status (idle, running, error), last heartbeat time
- **Agent Task Sessions** - `agentTaskSessions` table logs each execution with start/end time, status, result summary
- **Agent Learnings** - `agentLearnings` table stores knowledge extracted from runs (tiered: HOT/WARM/COLD with decay)
- **Budget Tracking** - `budgetIncidents` logs policy violations, `budgetPolicies` define enforcement rules
- **Issue Lifecycle** - `issues` table tracks status (open, assigned, in_progress, closed), approval gates, assignment
- **Activity Audit** - `activityLog` records all mutations with actor, timestamp, entity ID, change details

## Key Abstractions

**Agent (Database + Service):**
- Purpose: Represents an AI worker with role, adapter config, and execution state
- Examples: `packages/db/src/schema/agents.ts`, `server/src/services/agents.ts`
- Pattern: Agents belong to companies, have optional manager relationships (`reportsTo`), execute work via adapters, track runtime state in separate `agentRuntimeState` table
- Properties: name, role (general/ceo/worker), adapter type and config, budget, permissions, metadata
- Lifecycle: Created by board, paused/resumed, status transitions during heartbeat

**Issue (Work Unit):**
- Purpose: Discrete piece of work assigned to agents
- Examples: `packages/db/src/schema/issues.ts`, `server/src/services/issues.ts`
- Pattern: Issues linked to projects and goals, support approval gates before execution, track assignment and status
- Properties: title, description, status (open/assigned/in_progress/closed), assignee, approvals, priority, execution workspace
- Workflow: Created -> Assigned to agent -> Pulled during heartbeat -> Executed -> Approved/Rejected -> Closed

**Execution Workspace:**
- Purpose: Isolated environment for agent execution (git repo + Docker container)
- Examples: `server/src/services/execution-workspaces.ts`, `server/src/services/execution-workspace-policy.ts`
- Pattern: Managed workspace (created per issue) vs. default workspace (agent-owned, persists across runs)
- Properties: workspace mode (managed/default), runtime services (Docker, process handles), artifact directory
- Lifecycle: Initialized on first run, optionally compacted on memory pressure, cleaned up after execution

**Adapter (LLM Bridge):**
- Purpose: Unified interface to different LLM providers
- Examples: `packages/adapters/claude-local/`, `packages/adapters/lmstudio-direct/`
- Pattern: Each adapter exports execute() function, session codec for state management, usage summary
- Key types: `AdapterExecutionContext`, `AdapterExecutionResult`, `AdapterSessionCodec`
- Registered via: `server/src/adapters/registry.ts`

**Agent Learnings:**
- Purpose: Self-improving knowledge extracted from agent execution
- Examples: `server/src/services/agent-learnings.ts`, `packages/db/src/schema/agent_learnings.ts`
- Pattern: Tiered memory (HOT/WARM/COLD) with token decay, extracted on each heartbeat, injected into next prompt
- Properties: memory tier, confidence, created/accessed timestamps, content
- Lifecycle: Created as HOT, promoted to WARM/COLD based on usage, eventually purged

**Plugin:**
- Purpose: Custom business logic packaged as worker module with jobs, events, and tools
- Examples: `packages/plugins/sdk/`, `packages/plugins/examples/`
- Pattern: Manifest defines entry points, worker runs in isolated thread, host provides SDK APIs
- Key concepts: jobs (async work), events (subscriptions to state changes), tools (invokable from adapters), state (persistent KV)
- Lifecycle: Loaded on startup, can be enabled/disabled at runtime, workers restart on code changes

## Entry Points

**Server Main:**
- Location: `server/src/index.ts`
- Triggers: `pnpm dev:server` or deployment
- Responsibilities: Initialize Express app, PostgreSQL connection, plugin system, heartbeat engine, WebSocket server, storage service

**App Factory:**
- Location: `server/src/app.ts`
- Triggers: Called from `index.ts` during server startup
- Responsibilities: Wire routes, middleware, plugin infrastructure, UI static/dev serving

**Heartbeat Engine:**
- Location: `server/src/services/heartbeat.ts`
- Triggers: Cron schedule (configurable interval), wake requests, routine triggers
- Responsibilities: Poll agents for work, coordinate issue assignment, invoke adapters, manage workspace lifecycle, record results

**UI App:**
- Location: `ui/src/main.tsx`
- Triggers: Browser navigation, `pnpm dev:ui` (Vite dev server)
- Responsibilities: React root, provider setup (CompanyProvider, QueryClient, etc.), router initialization

**CLI:**
- Location: `cli/src/`
- Triggers: `paperclip` command line
- Responsibilities: Standalone tooling for company management, agent configuration, issue operations

## Error Handling

**Strategy:** Graceful degradation with structured error recording and retry mechanisms.

**Patterns:**
- **Adapter Errors** - Caught during execution, recorded in `heartbeatRunEvents`, task session marked failed, no retry (board reviews and reassigns)
- **Database Errors** - Logged with context, route returns 500 or business error (e.g., conflict on duplicate), not retried at route level
- **Workspace Setup Errors** - Logged, execution prevented, issue remains open for human review
- **WebSocket Disconnections** - Subscribers silently reconnect, no message loss (events are transient)
- **Plugin Errors** - Worker crash logged and reported to host, job marked failed, lifecycle manager quarantines problematic plugins
- **Budget Enforcement** - Violations recorded in `budgetIncidents`, agent paused if policy is "hard_stop", event published for UI

## Cross-Cutting Concerns

**Logging:** `server/src/middleware/logger.ts` - Winston logger with redaction for sensitive data

**Validation:**
- Routes use `validate` middleware for schema validation
- Shared types in `packages/shared/src/` provide type safety

**Authentication:**
- Local mode: `local_trusted` deployment mode trusts `local-board` actor
- Authenticated mode: BetterAuth session resolution, JWT verification for agent API keys
- Middleware: `server/src/middleware/auth.ts` populates `req.actor`

**Authorization:**
- Company membership required (board members or agents in company)
- Agent permissions stored in `agents.permissions` JSONB
- Board approval gates enforce decision points via `approvals` table
- `server/src/middleware/board-mutation-guard.ts` prevents non-board mutations in certain modes

**Cost Tracking:**
- Each execution records `UsageSummary` (tokens, cost)
- `costService` aggregates to agent and company monthly spend
- Budget policies checked before heartbeat execution

---

*Architecture analysis: 2026-03-21*
