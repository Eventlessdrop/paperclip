# Codebase Concerns

**Analysis Date:** 2026-03-21

## Tech Debt

**Large monolithic components:**
- Issue: `ui/src/pages/AgentDetail.tsx` (3988 lines) and `server/src/services/heartbeat.ts` (3964 lines) are complex mega-files difficult to test, understand, and maintain
- Files: `ui/src/pages/AgentDetail.tsx`, `server/src/services/heartbeat.ts`, `server/src/services/company-portability.ts` (3266 lines)
- Impact: Slow developer iteration, high risk of regression bugs, difficult to add features without breaking existing functionality
- Fix approach: Break these into smaller, focused modules. AgentDetail could separate tab components, form sections, transcript handling into individual files. Heartbeat service should extract orchestration logic, workspace management, and error handling into dedicated services.

**Type escaping with `any` and `@ts-ignore`:**
- Issue: 138 instances of `as any`, `as unknown`, `@ts-ignore`, or `@ts-expect-error` found across server and UI codebase
- Files: Scattered across `server/src/services/`, `server/src/routes/`, `ui/src/`
- Impact: Type safety is circumvented in production code. These indicate unresolved typing issues that could mask real bugs.
- Fix approach: Prioritize high-impact escapes. Create typed wrapper functions instead of type assertions. For adapter integration points, define proper discriminated unions.

**Experimental UI feature disabled:**
- Issue: `ui/src/adapters/runtime-json-fields.tsx` has `SHOW_EXPERIMENTAL_ISSUE_WORKTREE_UI = false` with TODO comment
- Files: `ui/src/adapters/runtime-json-fields.tsx`
- Impact: Dead code path, confusing for future developers
- Fix approach: Either implement the feature properly or remove the code. Document why it's blocked if still pending.

**Global state management with Map locks:**
- Issue: `server/src/services/heartbeat.ts` line 67 uses `startLocksByAgent = new Map()` as global mutable state to serialize heartbeat runs per agent
- Files: `server/src/services/heartbeat.ts`
- Impact: In-memory state doesn't survive process restarts. Multiple server instances would have race conditions. Not suitable for distributed deployments.
- Fix approach: Move agent start serialization to database-backed lock mechanism or distributed lock service (e.g., Redis).

## Known Bugs

**Incomplete error handling in retry logic:**
- Symptoms: Retry logic in `packages/adapters/lmstudio-direct/src/server/execute.ts` catches network errors but may not catch all failure modes (timeouts, partial responses)
- Files: `packages/adapters/lmstudio-direct/src/server/execute.ts` lines 62-100
- Trigger: When LM Studio is slow or network is unstable
- Workaround: Manually restart agent runs. Consider adding circuit breaker pattern.

**Adapter config PATCH overwrites entire object:**
- Symptoms: Partial updates to `adapterConfig` via PATCH endpoint replace the entire config instead of merging
- Files: Related to `server/src/routes/` API endpoints that handle agent config updates
- Trigger: When updating individual adapter config fields via UI
- Workaround: Documented in CLAUDE.md - always fetch current config, merge changes, then PATCH the merged result. This is error-prone.

## Security Considerations

**Environment variables and secrets scattered:**
- Risk: 950 occurrences of `process.env` access across codebase indicate secrets may be read directly without centralized validation
- Files: `server/src/routes/access.ts` (130 occurrences), plus `server/src/auth/`, `server/src/services/secrets.ts`, etc.
- Current mitigation: Secret service exists (`secretService`) but may not be consistently used for all env access
- Recommendations: Audit all `process.env` access. Use secret service wrapper for all sensitive values. Consider dotenv validation schema.

**API key and token handling:**
- Risk: Agent API keys and invite tokens are hashed with SHA-256 but timing-safe comparison is used inconsistently
- Files: `server/src/routes/access.ts` (hashToken, timingSafeEqual functions)
- Current mitigation: Timing-safe comparison implemented in token validation
- Recommendations: Ensure all token comparisons use timing-safe comparison, not `===`. Add rate limiting to token validation endpoints.

**Workspace sandbox integrity:**
- Risk: Agents execute code in managed workspaces via adapters. Command injection or path traversal could escape sandbox.
- Files: `server/src/services/heartbeat.ts` (workspace execution), `packages/adapters/lmstudio-direct/src/server/execute.ts` (tool execution)
- Current mitigation: `ensureAbsoluteDirectory` and redaction in place
- Recommendations: Validate all file paths to prevent `../` traversal. Run adapter processes with minimal privileges. Validate tool arguments before execution.

**JSONB field truncation may hide security issues:**
- Risk: Result JSON truncated to 500 chars per field in heartbeat summary SQL (heartbeat.ts lines 144-174). Sensitive data leakage could be hidden.
- Files: `server/src/services/heartbeat.ts` line 152-165
- Current mitigation: Truncation prevents unbounded growth
- Recommendations: Ensure all truncation happens after redaction, not before. Audit sensitive data handling in tool results.

## Performance Bottlenecks

**N+1 query patterns in company portability:**
- Problem: `server/src/services/company-portability.ts` builds org trees and exports manifests without visible query batching
- Files: `server/src/services/company-portability.ts` lines 52-94, export/import logic
- Cause: ORM queries may be executed in loops or callbacks without aggregation
- Improvement path: Profile with `EXPLAIN` on company export endpoints. Consider batch loading of related agents, projects, issues. Cache org tree structure.

**Heartbeat orchestration queries on every wake:**
- Problem: `server/src/services/heartbeat.ts` queries agent config, workspace state, and issue assignments on every heartbeat cycle
- Files: `server/src/services/heartbeat.ts` (full service)
- Cause: No query result caching between heartbeat wakes
- Improvement path: Cache agent config with invalidation on update. Batch-load pending issues. Use cursor-based pagination for large issue lists.

**Live event WebSocket connections per client:**
- Problem: `server/src/realtime/live-events-ws.ts` maintains per-client maps (cleanupByClient, aliveByClient)
- Files: `server/src/realtime/live-events-ws.ts`
- Cause: No connection pooling or fan-out optimization for multiple listeners on same event
- Improvement path: Implement event subscription groups. Use Redis pub/sub for multi-server deployments.

**Large file downloads without streaming:**
- Problem: Company export generates full manifests and file archives in memory before sending
- Files: `server/src/services/company-portability.ts`
- Cause: Exporting large companies with many projects/issues/assets may exhaust memory
- Improvement path: Stream export to disk first, then stream to client. Implement chunked export API.

## Fragile Areas

**Workspace execution and cleanup:**
- Files: `server/src/services/workspace-runtime.ts`, `server/src/services/heartbeat.ts`
- Why fragile: Complex state machine for workspace setup, execution, and teardown. Errors during git clone, tool execution, or cleanup can leave orphaned processes or workspace directories.
- Safe modification: Add comprehensive logging at each state transition. Test all error paths (git clone failure, process timeout, disk space exhaustion). Consider idempotent cleanup.
- Test coverage: Gaps in error scenarios and concurrent execution paths. See `server/src/__tests__/workspace-runtime.test.ts` for existing tests.

**Agent instruction bundle loading and file handling:**
- Files: `ui/src/pages/AgentDetail.tsx` (2000+ lines), `server/src/services/agent-instructions.ts`
- Why fragile: Bundle resolution has multiple modes (inline, external git, local directory). File tree state management in React with multiple sync points.
- Safe modification: Extract bundle loading logic into dedicated hook. Add validation for all file path inputs (prevent `../` traversal). Test all bundle modes independently.
- Test coverage: UI bundle tests minimal, server-side logic partially tested.

**Plugin worker lifecycle and IPC:**
- Files: `server/src/services/plugin-worker-manager.ts`, `server/src/services/plugin-host-services.ts`, `packages/plugins/sdk/src/worker-rpc-host.ts`
- Why fragile: Worker processes spawn as subprocesses with RPC message passing. Process crashes or message ordering issues could cause deadlocks or lost state.
- Safe modification: Add watchdog timers for worker health checks. Implement heartbeat messages between host and worker. Log all RPC messages at DEBUG level.
- Test coverage: Partial - missing failure scenarios (worker crash, hung process, message loss).

## Scaling Limits

**In-memory agent start locks:**
- Current capacity: Theoretically unlimited agents on single process, but Map grows unbounded
- Limit: Breaks on multi-server deployment. Process restart loses lock state.
- Scaling path: Move to distributed lock service (Redis SETNX or database row lock). Implement lock timeout and recovery.

**Live event subscription without pub/sub:**
- Current capacity: Reasonable for <100 concurrent connections on single server
- Limit: Each new event broadcast iterates all connections. Multiple servers have no event fanout.
- Scaling path: Implement Redis pub/sub or message queue for multi-server setups. Add event sampling/throttling for high-frequency events.

**Database N+1 patterns in list endpoints:**
- Current capacity: Depends on dataset size. Likely breaks at >1000 agents per company
- Limit: Query performance degrades linearly with company size
- Scaling path: Implement cursor pagination. Add database indexes on (companyId, status). Use query result caching with invalidation.

**Single PostgreSQL instance:**
- Current capacity: Depends on connection pool size (default: reasonable for single server)
- Limit: Read-heavy endpoints (agent list, heartbeat queries) contend with write load
- Scaling path: Add read replicas. Implement query caching layer (Redis). Consider connection pooling service (pgBouncer).

## Dependencies at Risk

**Drizzle ORM migrations:**
- Risk: 17 migration files with manual SQL. Schema changes could be fragile if not tested in reverse.
- Impact: Rolling back failed deployments could lose data if migrations are not idempotent
- Migration plan: Ensure all migrations have rollback equivalents. Test rollback on staging before production. Consider zero-downtime migration patterns (e.g., add column, backfill, drop old column in separate migration).

**LM Studio adapter direct HTTP dependency:**
- Risk: Direct HTTP fetch to LM Studio API without service discovery. Hardcoded retry logic.
- Impact: If LM Studio becomes unavailable or moves, all lmstudio_direct agents fail immediately
- Migration plan: Implement service registry or configuration endpoint for adapter endpoints. Add circuit breaker pattern. Support HTTP proxy configuration.

**Node version lock:**
- Risk: `package.json` specifies `"node": ">=20"` but no upper bound
- Impact: Breaking changes in Node 21+ could affect adapters or plugins
- Migration plan: Test on Node 21/22 LTS before they become stable. Add upper bound if breaking changes detected.

**TypeScript version at 5.7.3:**
- Risk: No version constraint on other packages that depend on older TypeScript behavior
- Impact: Type checking could fail unexpectedly across packages
- Migration plan: Regularly audit `pnpm outdated`. Test TypeScript upgrades in CI before merging.

## Missing Critical Features

**Admin audit trail:**
- Problem: No centralized audit log for sensitive operations (adding agents, modifying budgets, accessing secrets)
- Blocks: Compliance requirements, incident investigation, security monitoring
- Priority: High (compliance-critical)

**Multi-company data isolation enforcement:**
- Problem: Company access checks are spread across routes. No centralized middleware to enforce isolation.
- Blocks: Risk of cross-company data leaks if authorization check missed in new endpoint
- Priority: High (security-critical)

**Process recovery after crash:**
- Problem: Long-running heartbeat processes killed by OOM or system shutdown don't resume work cleanly
- Blocks: Production reliability
- Priority: Medium (reliability)

**Graceful degradation when adapters fail:**
- Problem: If adapter config is invalid or adapter crashes, no fallback behavior
- Blocks: Resilience in production
- Priority: Medium (stability)

## Test Coverage Gaps

**Heartbeat orchestration edge cases:**
- What's not tested: Process timeout recovery, concurrent heartbeat runs for same agent, workspace cleanup failure handling, adapter session compaction
- Files: `server/src/services/heartbeat.ts`
- Risk: Crashes in production when edge cases occur
- Priority: High

**UI state synchronization:**
- What's not tested: Rapid state changes (editing agent config, deleting agent, canceling run), concurrent WebSocket updates conflicting with UI optimistic updates
- Files: `ui/src/pages/AgentDetail.tsx`, `ui/src/context/LiveUpdatesProvider.tsx`
- Risk: UI corruption or data loss on network hiccups
- Priority: High

**Company import/export round-trip:**
- What's not tested: Large company export/import (>1000 issues), agent skill injection during import, collision resolution strategies
- Files: `server/src/services/company-portability.ts`, `server/src/__tests__/company-portability.test.ts`
- Risk: Data loss or corruption when moving companies between instances
- Priority: Medium

**Authorization in deeply nested resources:**
- What's not tested: Permission checks on project workspaces, issue approvals, plugin webhooks when user has limited company access
- Files: `server/src/routes/`, `server/src/middleware/auth.ts`
- Risk: Privilege escalation if check missed
- Priority: Medium

**Adapter environment variable validation:**
- What's not tested: Invalid or missing adapter config, unsupported model names, incompatible environment variables for different adapters
- Files: `packages/adapters/*/src/server/` (all adapters)
- Risk: Confusing error messages or silent failures when adapter is misconfigured
- Priority: Low

---

*Concerns audit: 2026-03-21*
