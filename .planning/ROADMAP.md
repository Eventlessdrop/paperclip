# Roadmap: Paperclip -- AI Agent Orchestration Platform

## Milestones

- ✅ **v1.0 Overnight Reliability** - Phases 1-3 (shipped 2026-03-22)
- 🚧 **v2.0 RenAI Agent Enablement** - Phases 4-6 (in progress)

## Phases

<details>
<summary>✅ v1.0 Overnight Reliability (Phases 1-3) - SHIPPED 2026-03-22</summary>

- [x] **Phase 1: Adapter Guards and Startup Cleanup** - Context budget enforcement, loop detection, and orphan reaping on restart (completed 2026-03-21)
- [x] **Phase 2: Platform Stability** - DB-backed per-agent error backoff that survives server restarts (completed 2026-03-22)
- [x] **Phase 3: Orchestration and Morning Review** - CEO/CoS heartbeat contracts and run digest for morning review (completed 2026-03-22)

### Phase 1: Adapter Guards and Startup Cleanup
**Goal**: Agents stop crashing from context overflow and infinite loops; server restarts no longer permanently orphan running agents
**Depends on**: Nothing (first phase)
**Requirements**: CTXM-01, CTXM-02, CTXM-03, CTXM-04, LOOP-01, LOOP-02, LOOP-03, LOOP-04, RECV-01, RECV-02, RECV-03, IDLE-01, IDLE-02, IDLE-03
**Success Criteria** (what must be TRUE):
  1. An agent approaching 31K tokens aborts the run with a summary of work done rather than crashing or silently degrading
  2. An agent calling the same tool with the same args 3+ consecutive times gets its run killed with a "stuck_loop" error code
  3. After a server restart, no runs remain in "running" status and no issues remain checked out to dead runs
  4. An idle agent with no assigned issues exits the heartbeat without consuming an LM Studio slot
**Plans**: 3/3 complete

Plans:
- [x] 01-01-PLAN.md -- Context budget guard
- [x] 01-02-PLAN.md -- Loop detector
- [x] 01-03-PLAN.md -- Startup orphan reap and idle pre-check

### Phase 2: Platform Stability
**Goal**: Per-agent error backoff is persisted to DB so a crashed agent backs off automatically and does not consume LM Studio slots on retry
**Depends on**: Phase 1
**Requirements**: RERR-01, RERR-02, RERR-03, RERR-04
**Success Criteria** (what must be TRUE):
  1. An agent that crashes twice within 10 minutes is automatically held in backoff for 5 minutes before its next heartbeat attempt
  2. An agent in error state after max retries appears in a "reviewable" state in the UI rather than stuck as "running"
  3. One agent crashing does not delay or block other agents from running their heartbeats
  4. An LM Studio ECONNREFUSED triggers a single global backoff rather than 7 simultaneous error runs filling run history
**Plans**: 2/2 complete

Plans:
- [x] 02-01-PLAN.md -- Schema and service
- [x] 02-02-PLAN.md -- Heartbeat wiring and UI

### Phase 3: Orchestration and Morning Review
**Goal**: CEO and Chief of Staff heartbeats complete reliably within context limits and produce work; Jason gets a 2-minute morning review of all overnight activity
**Depends on**: Phase 2
**Requirements**: CEOX-01, CEOX-02, CEOX-03, COSD-01, COSD-02, COSD-03, COSD-04, MREV-01, MREV-02, MREV-03, MREV-04
**Success Criteria** (what must be TRUE):
  1. CEO heartbeat completes within 15 turns with a structured exit signal rather than running to maxTurns
  2. Chief of Staff creates at least one actionable issue per heartbeat when goal gaps exist, assigns it to the correct worker agent
  3. Morning review page shows all overnight runs for all 7 RenAI agents with error highlights and turn counts without opening individual transcripts
  4. Idle agents with no work log a lightweight status rather than a full run record
**Plans**: 2/2 complete

Plans:
- [x] 03-01-PLAN.md -- heartbeat_summary event and CEO/CoS validation
- [x] 03-02-PLAN.md -- Morning review API and UI

</details>

### v2.0 RenAI Agent Enablement (In Progress)

**Milestone Goal:** All 7 RenAI agents can receive a Paperclip issue and produce real domain output autonomously, with end-to-end pipeline completing overnight without human intervention.

- [x] **Phase 4: Foundation Fixes** - CEO/CoS refinement and structural cleanup so orchestration agents reliably assign well-formed work (completed 2026-03-23)
- [x] **Phase 5: Content Pipeline** - Japanese QA, Content Writer, and CMO enabled so content flows from editorial calendar to draft to QA approval (completed 2026-03-23)
- [x] **Phase 5.5: Content Pipeline Hardening** *(INSERTED)* - Chinese character detection, Note.com direct publishing, CMO outline-from-calendar, Content Writer QA red flag reminders (completed 2026-03-23)
- [x] **Phase 6: Code Pipeline + End-to-End** - Founding Engineer and Coaching Designer enabled, followed by overnight validation of the full 7-agent system (completed 2026-03-23)

## Phase Details

### Phase 4: Foundation Fixes
**Goal**: Orchestration agents (CEO and CoS) run reliably overnight and create issues that workers can actually execute; all agents shed wasted turns from redundant file reads
**Depends on**: Phase 3
**Requirements**: STRC-01, STRC-02, STRC-03, STRC-04, CEOR-01, CEOR-02, COSD-01, COSD-02, COSD-03, COSD-04
**Success Criteria** (what must be TRUE):
  1. CEO heartbeat runs for 8+ hours overnight with no errors, and progress summary appears as an API comment on the issue (not assistant text)
  2. CoS heartbeat creates at least one issue per run when idle workers exist, and that issue body contains topic, keyword, word count, acceptance criteria, and relevant file paths
  3. No agent wastes turns reading HEARTBEAT.md, SOUL.md, TOOLS.md, or COMPANY.md as first actions -- all AGENTS.md files state that companion files are pre-loaded
  4. ROSTER.md contains actual UUIDs for all 7 RenAI agents so CEO and CoS API calls reference agents by ID without guessing
  5. Every HEARTBEAT.md contains numbered PHASE N COMPLETE markers used as anti-loop anchors
**Plans**: 3 plans

Plans:
- [x] 04-01-PLAN.md -- ROSTER.md UUID population and AGENTS.md/TOOLS.md structural cleanup
- [x] 04-02-PLAN.md -- HEARTBEAT.md phase markers and CoS issue quality template
- [x] 04-03-PLAN.md -- maxTurnsPerRun API update and overnight CEO+CoS validation

### Phase 5: Content Pipeline
**Goal**: The content quality gate (Japanese QA) is operational before content workers start producing; Content Writer can complete the full draft-to-approval cycle; CMO drives content creation from the editorial calendar
**Depends on**: Phase 4
**Requirements**: JPQA-01, JPQA-02, JPQA-03, JPQA-04, CNTW-01, CNTW-02, CNTW-03, CNTW-04, CMOE-01, CMOE-02, CMOE-03
**Success Criteria** (what must be TRUE):
  1. Japanese QA discovers pending reviews by querying issues in `in_review` status assigned to itself -- no manual intervention needed to trigger a review
  2. Japanese QA produces a structured feedback comment with cited quotes from the article, pattern category references from qa-japanese-llm-patterns.md, and an explicit accept or reject decision
  3. Content Writer writes article files to `content/articles/NNN-slug.md` using write_file, then sets the issue to `in_review` assigned to Japanese QA -- not `done` -- when draft is complete
  4. Content Writer reads brand-guidelines.md and glossary.md before writing and incorporates QA rejection feedback by revising and resubmitting on the next pass
  5. CMO reads editorial-calendar.md each heartbeat and creates Content Writer issues with topic, target keyword, word count, and deadline embedded in the description body
**Plans**: 2 plans

Plans:
- [x] 05-01-PLAN.md -- Japanese QA and Content Writer HEARTBEAT.md enrichment (review pipeline core)
- [x] 05-02-PLAN.md -- CMO HEARTBEAT.md enrichment and cross-agent pipeline coherence verification

### Phase 5.5: Content Pipeline Hardening *(INSERTED)*
**Goal**: Harden content pipeline for autonomous publishing -- CMO extracts outlines from calendar, Content Writer self-checks against QA red flags, Japanese QA has zero-tolerance Chinese character detection and publishes approved articles directly to Note.com
**Depends on**: Phase 5
**Requirements**: CPHR-01, CPHR-02, CPHR-03, CPHR-04, CPHR-05, CPHR-06
**Success Criteria** (what must be TRUE):
  1. CMO creates issues by extracting outlines from editorial-calendar.md -- not generating creative content from scratch
  2. Content Writer self-reviews against top 5 QA red flags (conjunction stacking, pronoun overuse, formality, hiragana, Chinese chars) before submitting
  3. Japanese QA rejects any article containing non-Japanese characters (simplified Chinese) before scoring -- zero tolerance language purity gate
  4. Japanese QA calls publish-note.py on approval -- article goes live on Note.com directly (no draft)
  5. If publish fails, issue is set to blocked with error details
**Plans**: 2 plans

Plans:
- [x] 05.5-01-PLAN.md -- CMO calendar extraction template and Content Writer self-review checklist
- [x] 05.5-02-PLAN.md -- Japanese QA language purity gate and Note.com publishing

### Phase 6: Code Pipeline + End-to-End Validation
**Goal**: Founding Engineer and Coaching Designer can execute code tasks safely with build verification; a full overnight run proves the complete 7-agent pipeline works without human assistance
**Depends on**: Phase 5.5
**Requirements**: FENG-01, FENG-02, FENG-03, FENG-04, CDES-01, CDES-02, CDES-03, E2EV-01, E2EV-02, E2EV-03
**Success Criteria** (what must be TRUE):
  1. Founding Engineer reads an assigned issue, modifies files in `~/Projects/renai/src/`, runs `pnpm build`, pastes the exit code as evidence in the issue comment, and commits with a descriptive git message
  2. Coaching Designer writes TypeScript-compatible scenario entries using the correct Scenario interface fields and creates a Paperclip issue for Founding Engineer review -- not prose in a comment
  3. At least one article completes the full pipeline overnight -- Content Writer draft written to file, QA review comment posted, approval or revision instruction returned, issue reaches `done`
  4. Morning review page shows meaningful agent activity -- issue status transitions, file writes, build outputs -- not only no_work completions
  5. CoS-assigned work, worker execution, and QA review all appear in the same 8+ hour overnight run with no human action between heartbeats
**Plans**: 2 plans

Plans:
- [x] 06-01-PLAN.md -- Founding Engineer and Coaching Designer HEARTBEAT.md enrichment with code execution workflows
- [x] 06-02-PLAN.md -- Pre-flight check and overnight 7-agent validation run

## Progress

**Execution Order:** Phases execute in numeric order: 4 -> 5 -> 5.5 -> 6 -> 6.1 -> 7

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Adapter Guards and Startup Cleanup | v1.0 | 3/3 | Complete | 2026-03-21 |
| 2. Platform Stability | v1.0 | 2/2 | Complete | 2026-03-22 |
| 3. Orchestration and Morning Review | v1.0 | 2/2 | Complete | 2026-03-22 |
| 4. Foundation Fixes | v2.0 | 3/3 | Complete   | 2026-03-23 |
| 5. Content Pipeline | v2.0 | 2/2 | Complete   | 2026-03-23 |
| 5.5. Content Pipeline Hardening | v2.0 | 2/2 | Complete | 2026-03-23 |
| 6. Code Pipeline + End-to-End | v2.0 | 2/2 | Complete   | 2026-03-23 |
| 6.1. Heartbeat Stability Fixes | v2.0 | 0/3 | In Progress | - |

### Phase 06.1: Heartbeat Stability Fixes (INSERTED)

**Goal:** Fix 6 confirmed runtime bugs across the adapter, heartbeat engine, and UI layers that cause incorrect run statuses, zombie runs surviving restart, broken http_request auth, silent heartbeat button failures, and slow page loads
**Requirements**: HSF-01, HSF-02, HSF-03, HSF-04, HSF-05, HSF-06
**Depends on:** Phase 6
**Plans:** 3/3 plans complete

Plans:
- [x] 06.1-01-PLAN.md -- Adapter fixes: no_progress exit code and http_request env var expansion
- [x] 06.1-02-PLAN.md -- Heartbeat engine fixes: no_work status, reaper query, defensive finally
- [x] 06.1-03-PLAN.md -- UI fixes: invoke skip feedback and heartbeat list pagination

### Phase 7: E2E Testing and Browser Verification

**Goal:** Playwright E2E test suite covering critical agent detail page flows and smoke tests for all key pages -- catches "compiles but crashes" regressions before they reach overnight agent runs
**Requirements**: E2ET-01, E2ET-02, E2ET-03, E2ET-04, E2ET-05, E2ET-06
**Depends on:** Phase 6.1
**Plans:** 4/4 plans complete

Plans:
- [x] 07-01-PLAN.md -- Agent detail page E2E tests (page load, runs tab, invoke button, runs list)
- [x] 07-02-PLAN.md -- Smoke tests for dashboard, agents list, morning review (page-specific assertions + error listeners)
- [x] 07-03-PLAN.md -- Post-execution browser smoke script using agent-browser CLI
- [x] 07-04-PLAN.md -- Gap closure: add data-run-status DOM attribute and E2E assertion (E2ET-03)

## Backlog

### Phase 999.1: E2E Test Fixes and Server 500s (BACKLOG)

**Goal:** Fix test failures found during Phase 7 E2E execution -- the tests are correctly catching real issues
**Requirements:** TBD

Known issues:
1. **agent-detail.spec.ts** -- Uses `role: "worker"` but valid roles are: ceo, cto, cmo, cfo, engineer, designer, pm, qa, devops, researcher, general. Fix: change to `"general"`
2. **smoke.spec.ts (dashboard + agents)** -- Console error listener catches 500s from `/api/instance/settings` (404 -- missing route or migration) and scheduler endpoints. Server-side fix needed.
3. **smoke.spec.ts (morning review)** -- `h1` locator matches 2 elements (sidebar header + main content). Fix: use `.first()` or target `#main-content h1`
4. **onboarding.spec.ts** -- Pre-existing upstream test assumes fresh state (no companies). Fails when companies already exist. Not caused by our changes.

Plans:
- [ ] TBD (promote with /gsd:review-backlog when ready)
