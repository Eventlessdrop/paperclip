# Roadmap: Paperclip -- AI Agent Orchestration Platform

## Milestones

- [x] **v1.0 Overnight Reliability** -- Phases 1-3 (shipped 2026-03-22)
- [x] **v2.0 RenAI Agent Enablement** -- Phases 4-7 (shipped 2026-03-24)
- [ ] **v2.1 Runtime Validation & Platform Hardening** -- Phases 8-11 (in progress)

## Phases

<details>
<summary>v1.0 Overnight Reliability (Phases 1-3) -- SHIPPED 2026-03-22</summary>

- [x] Phase 1: Adapter Guards and Startup Cleanup (3/3 plans) -- completed 2026-03-21
- [x] Phase 2: Platform Stability (2/2 plans) -- completed 2026-03-22
- [x] Phase 3: Orchestration and Morning Review (2/2 plans) -- completed 2026-03-22

Full details: [milestones/v1.0-ROADMAP.md](milestones/v1.0-ROADMAP.md)

</details>

<details>
<summary>v2.0 RenAI Agent Enablement (Phases 4-7) -- SHIPPED 2026-03-24</summary>

- [x] Phase 4: Foundation Fixes (3/3 plans) -- completed 2026-03-23
- [x] Phase 5: Content Pipeline (2/2 plans) -- completed 2026-03-23
- [x] Phase 5.5: Content Pipeline Hardening (2/2 plans, INSERTED) -- completed 2026-03-23
- [x] Phase 6: Code Pipeline + End-to-End Validation (2/2 plans) -- completed 2026-03-23
- [x] Phase 6.1: Heartbeat Stability Fixes (3/3 plans, INSERTED) -- completed 2026-03-24
- [x] Phase 7: E2E Testing and Browser Verification (4/4 plans) -- completed 2026-03-24

Full details: [milestones/v2.0-ROADMAP.md](milestones/v2.0-ROADMAP.md)

</details>

### v2.1 Runtime Validation & Platform Hardening (In Progress)

**Milestone Goal:** Fix the heartbeat scheduling bug and platform rough edges so the 7-agent RenAI pipeline produces real overnight output, closing the 3 deferred E2EV gaps from v2.0.

- [ ] **Phase 8: Scheduling & Stale Issue Fixes** - Fix heartbeat over-firing and stale issue retry loops in heartbeat.ts
- [ ] **Phase 9: drizzle-kit Reconciliation** - Restore working migration generation by reconciling snapshot state
- [x] **Phase 10: Scheduling Observability** - Add scheduling diagnostics to agent UI and enrich heartbeat run logs (completed 2026-03-26)
- [x] **Phase 11: Overnight Runtime Validation** - Deploy fixes and validate real overnight agent activity satisfies E2EV-01/02/03 (completed 2026-03-27)
- [x] **Phase 12: Agent Reliability Hardening** - Fix shell quoting, context overflow, and loop recovery to reduce 41% failure rate to under 10% (completed 2026-03-27)

## Phase Details

### Phase 8: Scheduling & Stale Issue Fixes
**Goal**: Agents fire at their configured interval and never retry already-completed work
**Depends on**: Phase 7 (v2.0 complete)
**Requirements**: SCHED-01, SCHED-02, SCHED-04, STALE-01, STALE-02
**Success Criteria** (what must be TRUE):
  1. An agent with intervalSec=3600 fires at most 2 times per hour regardless of how many other agents are running
  2. tickTimers does not enqueue a second run for an agent that already has a queued or running run
  3. lastHeartbeatAt is written at enqueue time so the interval is measured from when the run was queued, not when it finished
  4. An agent assigned to a done or closed issue exits with no_work instead of attempting to re-execute that issue
  5. The no_work pre-check query excludes done and closed statuses from the assigned issue count
**Plans:** 2 plans
Plans:
- [x] 08-01-PLAN.md -- Fix tickTimers scheduling: duplicate enqueue guard + enqueue-time lastHeartbeatAt + over-firing test
- [x] 08-02-PLAN.md -- Stale issue detection: verify pre-check whitelist + terminal status guard + tests

### Phase 9: drizzle-kit Reconciliation
**Goal**: Running `pnpm db:generate` after a schema change produces a correct migration without errors
**Depends on**: Phase 7 (independent -- can run alongside Phase 10)
**Requirements**: DRKIT-01, DRKIT-02
**Success Criteria** (what must be TRUE):
  1. `pnpm db:generate` completes without snapshot collision errors after any schema change
  2. Snapshot files (meta/00NN_snapshot.json) exist for all migrations including manually-written ones (0042-0044)
  3. A test schema change produces a valid SQL migration file that applies cleanly with `pnpm db:migrate`
**Plans:** 2 plans
Plans:
- [x] 09-01-PLAN.md -- Fix snapshot collision (0031 prevId) and journal gap (add 0032-0037 entries)
- [x] 09-02-PLAN.md -- Generate missing snapshots for 0042-0044 and verify db:generate end-to-end

### Phase 10: Scheduling Observability
**Goal**: Operator can diagnose scheduling and over-firing issues without reading raw database queries
**Depends on**: Phase 7 (independent -- UI work, can run alongside Phase 9)
**Requirements**: SCHED-03, OBSV-01, OBSV-02
**Success Criteria** (what must be TRUE):
  1. Agent detail page shows scheduling diagnostics: lastHeartbeatAt, intervalSec, next eligible fire time, and queued run count
  2. Heartbeat run log entries include enqueue metadata: enqueue reason, time elapsed since last heartbeat, and queue depth at enqueue time
  3. Morning review page shows per-agent run counts for the review window so an over-firing agent is immediately visible without manual counting
**Plans:** 2/2 plans complete
Plans:
- [x] 10-01-PLAN.md -- Server API enrichment: queuedRunCount on agent detail, enqueue metadata in contextSnapshot, noWorkCount + expectedRuns on morning review
- [ ] 10-02-PLAN.md -- UI: SchedulingCard on agent detail Dashboard + color-coded expected-vs-actual run counts on morning review

### Phase 11: Overnight Runtime Validation
**Goal**: The 7-agent RenAI pipeline completes real work overnight, closing E2EV-01, E2EV-02, and E2EV-03
**Depends on**: Phase 8, Phase 9, Phase 10
**Requirements**: RVAL-01, RVAL-02, RVAL-03
**Success Criteria** (what must be TRUE):
  1. After an 8+ hour overnight run, the CoS has assigned at least one issue and at least one worker agent has executed it (E2EV-01)
  2. At least one article has completed the full CMO->CW->QA pipeline overnight with a QA review record in the database (E2EV-02)
  3. Morning review page shows meaningful agent activity -- issue creation, status transitions, and file writes -- for the overnight window (E2EV-03)
**Plans:** 2/2 plans complete
Plans:
- [x] 11-01-PLAN.md -- Pre-flight checklist: verify agents idle, server deployed, LM Studio context, concurrency, working hours
- [x] 11-02-PLAN.md -- Morning validation: check E2EV-01/02/03 criteria via API queries and report pass/fail

### Phase 12: Agent Reliability Hardening
**Goal:** Reduce agent failure rate from 41% to under 10% by fixing the three root causes identified in debug analysis
**Depends on:** Phase 10 (independent of Phase 11 -- can run now)
**Requirements:** RELY-01, RELY-02, RELY-03, RELY-04
**Success Criteria** (what must be TRUE):
  1. Agents using run_command with single-quoted `$PAPERCLIP_*` env vars no longer fail -- env vars are pre-expanded before shell execution
  2. Tool results exceeding 8000 chars are truncated before being fed back to the model, preventing context overflow
  3. The loop detector blocks execution on the 2nd identical call (not just replaces the result), forcing a different code path
  4. Agent failure rate drops below 10% over a 24-hour measurement window
**Plans:** 2/2 plans complete
Plans:
- [x] 12-01-PLAN.md -- Pre-expand PAPERCLIP_* env vars in run_command + steer agents toward http_request
- [x] 12-02-PLAN.md -- Truncate tool results to 8K chars + block duplicate call execution before tool runs
**Debug evidence:**
  - `.planning/debug/cos-failure-analysis.md` -- CoS: LM Studio crashes from 100K+ token context
  - `.planning/debug/cmo-failure-analysis.md` -- CMO: 60% stuck_loop from re-fetching, 33% LM Studio crashes
  - `.planning/debug/content-writer-failure-analysis.md` -- CW: 80% stuck_loop from shell quoting errors

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Adapter Guards and Startup Cleanup | v1.0 | 3/3 | Complete | 2026-03-21 |
| 2. Platform Stability | v1.0 | 2/2 | Complete | 2026-03-22 |
| 3. Orchestration and Morning Review | v1.0 | 2/2 | Complete | 2026-03-22 |
| 4. Foundation Fixes | v2.0 | 3/3 | Complete | 2026-03-23 |
| 5. Content Pipeline | v2.0 | 2/2 | Complete | 2026-03-23 |
| 5.5. Content Pipeline Hardening | v2.0 | 2/2 | Complete | 2026-03-23 |
| 6. Code Pipeline + End-to-End | v2.0 | 2/2 | Complete | 2026-03-23 |
| 6.1. Heartbeat Stability Fixes | v2.0 | 3/3 | Complete | 2026-03-24 |
| 7. E2E Testing and Browser Verification | v2.0 | 4/4 | Complete | 2026-03-24 |
| 8. Scheduling & Stale Issue Fixes | v2.1 | 2/2 | Complete | - |
| 9. drizzle-kit Reconciliation | v2.1 | 2/2 | Complete | - |
| 10. Scheduling Observability | v2.1 | 1/2 | Complete    | 2026-03-26 |
| 11. Overnight Runtime Validation | v2.1 | 2/2 | Complete   | 2026-03-27 |
| 12. Agent Reliability Hardening | v2.1 | 2/2 | Complete    | 2026-03-27 |

## Backlog

(Empty)
