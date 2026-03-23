# Roadmap: Paperclip Overnight Reliability

## Overview

Three phases take the RenAI 7-agent cluster from "works in demos" to "runs 8+ hours unattended." Phase 1 adds adapter-level guards (context budget, loop detection) and startup cleanup -- the reversible, no-migration changes that stop the most common crash modes. Phase 2 adds DB-backed per-agent health state so error backoff survives server restarts. Phase 3 improves what agents actually accomplish (CEO/CoS orchestration) and gives Jason a usable morning review. Each phase is additive -- no rewrites of heartbeat.ts, all changes wire in at documented hook points.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Adapter Guards and Startup Cleanup** - Context budget enforcement, loop detection, and orphan reaping on restart -- zero DB migration risk (completed 2026-03-21)
- [x] **Phase 2: Platform Stability** - DB-backed per-agent error backoff that survives server restarts (completed 2026-03-22)
- [x] **Phase 3: Orchestration and Morning Review** - CEO/CoS heartbeat contracts and run digest for Jason's morning review (completed 2026-03-22)

## Phase Details

### Phase 1: Adapter Guards and Startup Cleanup
**Goal**: Agents stop crashing from context overflow and infinite loops; server restarts no longer permanently orphan running agents
**Depends on**: Nothing (first phase)
**Requirements**: CTXM-01, CTXM-02, CTXM-03, CTXM-04, LOOP-01, LOOP-02, LOOP-03, LOOP-04, RECV-01, RECV-02, RECV-03, IDLE-01, IDLE-02, IDLE-03
**Success Criteria** (what must be TRUE):
  1. An agent approaching 31K tokens aborts the run with a summary of work done rather than crashing or silently degrading
  2. An agent calling the same tool with the same args 3+ consecutive times gets its run killed with a "stuck_loop" error code
  3. After a server restart, no runs remain in "running" status and no issues remain checked out to dead runs
  4. An idle agent with no assigned issues exits the heartbeat without consuming an LM Studio slot
**Plans:** 3/3 plans complete

Plans:
- [x] 01-01-PLAN.md -- Context budget guard (CTXM-01..04): new context-budget.ts module wired into execute.ts pre-turn check
- [x] 01-02-PLAN.md -- Loop detector (LOOP-01..04): new loop-detector.ts module wired into execute.ts agentic loop
- [x] 01-03-PLAN.md -- Startup orphan reap and idle pre-check (RECV-01..03, IDLE-01..03): startup cleanup in server init + heartbeat pre-check before LM Studio call

### Phase 2: Platform Stability
**Goal**: Per-agent error backoff is persisted to DB so a crashed agent backs off automatically and does not consume LM Studio slots on retry
**Depends on**: Phase 1
**Requirements**: RERR-01, RERR-02, RERR-03, RERR-04
**Success Criteria** (what must be TRUE):
  1. An agent that crashes twice within 10 minutes is automatically held in backoff for 5 minutes before its next heartbeat attempt
  2. An agent in error state after max retries appears in a "reviewable" state in the UI rather than stuck as "running"
  3. One agent crashing does not delay or block other agents from running their heartbeats
  4. An LM Studio ECONNREFUSED triggers a single global backoff rather than 7 simultaneous error runs filling run history
**Plans:** 2/2 plans complete

Plans:
- [x] 02-01-PLAN.md -- Schema and service (RERR-01..04): agent_health_state DB table, Drizzle migration, agent-health-state.ts service with recordRunOutcome/getBackoffGate/clearAgentBackoff/isMaxRetriesExceeded
- [x] 02-02-PLAN.md -- Heartbeat wiring and UI (RERR-01..04): wire backoff gate into enqueueWakeup, record outcomes in finalizeAgentStatus, add "backoff" status to UI colors, clear-backoff on agent resume

### Phase 3: Orchestration and Morning Review
**Goal**: CEO and Chief of Staff heartbeats complete reliably within context limits and produce work; Jason gets a 2-minute morning review of all overnight activity
**Depends on**: Phase 2
**Requirements**: CEOX-01, CEOX-02, CEOX-03, COSD-01, COSD-02, COSD-03, COSD-04, MREV-01, MREV-02, MREV-03, MREV-04
**Success Criteria** (what must be TRUE):
  1. CEO heartbeat completes within 15 turns with a structured exit signal rather than running to maxTurns
  2. Chief of Staff creates at least one actionable issue per heartbeat when goal gaps exist, assigns it to the correct worker agent
  3. Morning review page shows all overnight runs for all 7 RenAI agents with error highlights and turn counts without opening individual transcripts
  4. Idle agents with no work log a lightweight status rather than a full run record
**Plans:** 1/2 plans executed

Plans:
- [x] 03-01-PLAN.md -- heartbeat_summary event + CEO/CoS validation (CEOX-01..03, COSD-01..04): add heartbeat_summary event to adapter clean exit path, validate CEO and CoS heartbeats on Qwen3 32B dense model
- [x] 03-02-PLAN.md -- Morning review API and UI (MREV-01..04): aggregation service, Express route, React page with per-agent cards, sidebar navigation link

## Progress

**Execution Order:**
Phases execute in numeric order: 1 -> 2 -> 3

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Adapter Guards and Startup Cleanup | 3/3 | Complete   | 2026-03-21 |
| 2. Platform Stability | 2/2 | Complete   | 2026-03-22 |
| 3. Orchestration and Morning Review | 1/2 | In Progress|  |
