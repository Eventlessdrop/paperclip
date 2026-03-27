# Roadmap: Paperclip -- AI Agent Orchestration Platform

## Milestones

- [x] **v1.0 Overnight Reliability** -- Phases 1-3 (shipped 2026-03-22)
- [x] **v2.0 RenAI Agent Enablement** -- Phases 4-7 (shipped 2026-03-24)
- [x] **v2.1 Runtime Validation & Platform Hardening** -- Phases 8-12 (shipped 2026-03-27)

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

<details>
<summary>v2.1 Runtime Validation & Platform Hardening (Phases 8-12) -- SHIPPED 2026-03-27</summary>

- [x] Phase 8: Scheduling & Stale Issue Fixes (2/2 plans) -- completed 2026-03-25
- [x] Phase 9: drizzle-kit Reconciliation (2/2 plans) -- completed 2026-03-26
- [x] Phase 10: Scheduling Observability (2/2 plans) -- completed 2026-03-26
- [x] Phase 11: Overnight Runtime Validation (2/2 plans) -- completed 2026-03-27
- [x] Phase 12: Agent Reliability Hardening (2/2 plans) -- completed 2026-03-27

Full details: [milestones/v2.1-ROADMAP.md](milestones/v2.1-ROADMAP.md)

</details>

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
| 8. Scheduling & Stale Issue Fixes | v2.1 | 2/2 | Complete | 2026-03-25 |
| 9. drizzle-kit Reconciliation | v2.1 | 2/2 | Complete | 2026-03-26 |
| 10. Scheduling Observability | v2.1 | 2/2 | Complete | 2026-03-26 |
| 11. Overnight Runtime Validation | v2.1 | 2/2 | Complete | 2026-03-27 |
| 12. Agent Reliability Hardening | v2.1 | 2/2 | Complete | 2026-03-27 |

## Backlog

### Phase 999.1: Upstream Merge Reconciliation (BACKLOG)

**Goal:** Merge 212 upstream/master commits (v2026.325.0) into local/jason without breaking fork extensions
**Requirements:** TBD
**Plans:** 0 plans

Notable upstream changes:
- Inbox "Mine" tab + archive flow (PAP-878)
- Worktree reliability improvements
- Embedded Postgres bootstrap fixes
- OpenCode headless prompts (new adapter)
- UI polish (workspace cards, mention pills)
- Release automation + docs refresh

Pre-work: dry-run conflict check needed before attempting.

Plans:
- [ ] TBD (promote with /gsd:review-backlog when ready)
