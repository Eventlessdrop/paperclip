# Requirements: Runtime Validation & Platform Hardening (v2.1)

**Defined:** 2026-03-24
**Core Value:** Agents reliably execute work autonomously without crashing, looping, or requiring human intervention.

## v1 Requirements

### Heartbeat Scheduling

- [x] **SCHED-01**: tickTimers skips agents that already have a queued or running run (prevents duplicate enqueuing on every 30s tick)
- [x] **SCHED-02**: lastHeartbeatAt is updated at enqueue time, not only at completion time, so the interval is measured from last enqueue
- [x] **SCHED-03**: Operator can see scheduling diagnostics per agent (lastHeartbeatAt, intervalSec, next eligible time, queued run count) in the UI agent detail page
- [x] **SCHED-04**: An agent with intervalSec=3600 fires at most 2x per hour even under serial execution contention (no 2857x/day over-firing)

### Stale Issue Detection

- [x] **STALE-01**: Agent skips issues already in done/closed status when checking for assigned work (prevents retry loops on completed issues like REN-66)
- [x] **STALE-02**: no_work pre-check query excludes done and closed statuses from the assigned issue count

### drizzle-kit Reconciliation

- [x] **DRKIT-01**: Running `pnpm db:generate` after a schema change produces a correct migration SQL file without snapshot errors
- [x] **DRKIT-02**: Migration snapshots (meta/00NN_snapshot.json) exist for all migrations including manually-written ones (0042-0044)

### Runtime Validation (carried from v2.0)

- [x] **RVAL-01**: Full overnight run (8+ hours): CoS assigns at least one issue, at least one worker executes it (satisfies E2EV-01)
- [x] **RVAL-02**: At least one article completes the CMO->CW->QA pipeline overnight with QA review posted (satisfies E2EV-02)
- [x] **RVAL-03**: Morning review page shows meaningful agent activity -- issue creation, status transitions, file writes (satisfies E2EV-03)

### Observability

- [x] **OBSV-01**: Heartbeat run log includes scheduling metadata (enqueue reason, time since last heartbeat, queue depth at enqueue)
- [x] **OBSV-02**: Morning review page shows per-agent run counts for the review window so over-firing is immediately visible

## v2 Requirements

### Advanced Observability

- **OBSV-03**: Historical scheduling chart showing runs-per-hour per agent over 24h
- **OBSV-04**: Alert when any agent exceeds 2x its configured heartbeat frequency in a rolling hour

## Out of Scope

| Feature | Reason |
|---------|--------|
| MoneyDaruma agent activation | RenAI must validate first |
| New agent capabilities (n8n, Vercel deploy) | Hardening milestone, not feature milestone |
| Parallel execution (multiple agents at once) | Requires more VRAM than single M5 Max can provide at 32B |
| Upstream merge reconciliation | Fork compatibility maintained but not actively merging |
| UI redesign of morning review | Functional improvements only (run counts), no visual overhaul |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| SCHED-01 | Phase 8 | Complete |
| SCHED-02 | Phase 8 | Complete |
| SCHED-04 | Phase 8 | Complete |
| STALE-01 | Phase 8 | Complete |
| STALE-02 | Phase 8 | Complete |
| DRKIT-01 | Phase 9 | Complete |
| DRKIT-02 | Phase 9 | Complete |
| SCHED-03 | Phase 10 | Complete |
| OBSV-01 | Phase 10 | Complete |
| OBSV-02 | Phase 10 | Complete |
| RVAL-01 | Phase 11 | Complete |
| RVAL-02 | Phase 11 | Complete |
| RVAL-03 | Phase 11 | Complete |

**Coverage:**
- v1 requirements: 13 total
- Mapped to phases: 13
- Unmapped: 0

---
*Requirements defined: 2026-03-24*
*Last updated: 2026-03-24 after roadmap creation (v2.1 phases 8-11)*
