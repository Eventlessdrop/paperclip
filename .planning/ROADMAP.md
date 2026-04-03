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

### Phase 13: Upstream Merge

**Goal:** Merge 212 commits from upstream/master (v2026.325.0) into local/jason without breaking fork extensions
**Depends on:** v2.1 complete
**Plans:** 2/2 plans complete

**Strategy (from dry-run analysis):**
1. Remove our 0044_agent_health_state.sql migration + snapshot (keep schema .ts files)
2. Merge upstream/master (their 0044/0045 land cleanly)
3. Resolve 3 conflicts: cli/src/index.ts (both imports), _journal.json (entries), 0044_snapshot.json (accept upstream)
4. Run `pnpm db:generate` to regenerate our schema additions (agent_health_state, agent_learnings, company_skills) as 0046+
5. Verify: `pnpm typecheck`, `pnpm db:generate` produces no errors, `pnpm test:run`

**Conflict analysis (from dry-run):**
- `cli/src/index.ts` -- both sides added an import (keep both)
- `packages/db/src/migrations/meta/0044_snapshot.json` -- add/add (accept upstream, regenerate ours)
- `packages/db/src/migrations/meta/_journal.json` -- both added entries (accept upstream 0044/0045, regenerate ours)
- `heartbeat.ts`, `AgentDetail.tsx`, `app.ts` -- auto-merged cleanly

**Notable upstream changes:**
- Inbox "Mine" tab + archive flow (PAP-878)
- Board API keys + CLI auth challenges (new schema)
- Worktree reliability improvements
- Embedded Postgres bootstrap fixes
- OpenCode headless prompts (new adapter)
- UI polish (workspace cards, mention pills)
- Release automation + docs refresh

Plans:
- [x] 13-01-PLAN.md -- Pre-merge cleanup and execute upstream merge with conflict resolution
- [x] 13-02-PLAN.md -- Post-merge recovery: dependencies, migration regeneration, full verification

### Phase 14: Agent Reliability II -- Crash Recovery, Loop Hardening, and CoS Pipeline Fix

**Goal:** Drop overnight failure rate from 37% to under 10% by fixing crash recovery, loop detection gaps, and the CoS pipeline bottleneck
**Depends on:** v2.1 complete (independent of Phase 13)
**Plans:** 3/3 plans complete

**Root causes identified (from 5 parallel debug investigations):**

| Root Cause | Failures | Category |
|-----------|---------|----------|
| Concurrent model crash (concurrency=2) | 19 (50%) | FIXED (reverted to 1) |
| tsx watch restarts (dev commits) | 8 (21%) | Operational -- run without watch mode |
| Endpoint-rep loops (unblocked path) | 5-6 (15%) | Code fix needed |
| CoS permanent backoff (MAX_RETRIES=2) | 9 (CoS) | Code fix needed |
| LM Studio thinking mode memory | 5 (CoS) | Config fix needed |
| Fingerprint loop evasion (A/B alternation) | 1 (3%) | Code fix needed |

**Planned work areas:**
1. **Backoff policy fix** -- server_restart excluded from failure count, MAX_RETRIES 2->4
2. **Crash cooldown** -- Verified: existing 5-min global sentinel is sufficient (no code change)
3. **Endpoint-rep blocking** -- move checkEndpointRepetition() before executeTool()
4. **CoS config** -- suppressThinking=true, maxContextTokens=96K
5. **Summary API** -- agents?view=summary to reduce CoS context consumption
6. **Structured truncation** -- list endpoints show summary header before truncating

**Debug evidence:**
- `.planning/debug/lmstudio-api-error-overnight.md`
- `.planning/debug/cos-90pct-failure-root-cause.md`
- `.planning/debug/stuck-loop-despite-phase12.md`
- `.planning/debug/server-restart-failures.md`

**Success criteria:**
1. Overnight failure rate below 10% (down from 37%)
2. CoS creates at least 1 issue per overnight session
3. Zero stuck_loop from endpoint-repetition path
4. Zero permanent backoff from server_restart events

Plans:
- [x] 14-01-PLAN.md -- Backoff policy fix (MAX_RETRIES 2->4, server_restart clean exit) + CoS config patch
- [x] 14-02-PLAN.md -- Endpoint repetition pre-execution blocking (move before executeTool, lower threshold to 4)
- [x] 14-03-PLAN.md -- Summary API (?view=summary) + structured truncation field hints

### Phase 15: MoneyDaruma Social Community Lead Activation

**Goal:** Activate the MoneyDaruma Social Community Lead agent to autonomously generate and schedule 5 Threads posts per day using the content engine pipeline (topic queue -> LM Studio -> n8n -> Publer)
**Depends on:** Phase 14 (reliability fixes for stable overnight operation)
**Plans:** 2/3 plans executed

**What already exists (from content-engine-n8n session):**
- 243 seeded topics (48 days / ~6 weeks of content at 5 posts/day)
- 12 post types with structural patterns and examples
- 526-line system prompt for Qwen3-32B voice/format
- 50 example posts for few-shot learning
- n8n webhook workflow for Publer scheduling (workflow WzcPN4zM6IaoQEf1)
- Agent instruction files (HEARTBEAT.md, SOUL.md, TOOLS.md, AGENTS.md) at ~/Projects/MoneyDaruma/agents/social-community-lead/

**What needs to happen in Paperclip:**
1. Create/configure Social Community Lead agent in Paperclip for MoneyDaruma company (c41a54b8)
2. Set adapterConfig (lmstudio_direct, suppressThinking=true, appropriate context/turns)
3. Update agent instruction files per handoff spec (content-engine-n8n/handoff/paperclip-social-lead-spec.md)
4. Create "Threads Daily" recurring issue for audit trail
5. Configure heartbeat schedule (daily at 05:00 JST)
6. Ensure lmstudio-direct adapter supports the content generation workflow (read external files, call LM Studio for generation, POST to n8n webhook)
7. Shadow mode: first 2 weeks all posts as draft=true for Jason to review in Publer

**Handoff spec:** `~/Projects/content-engine-n8n/handoff/paperclip-social-lead-spec.md`
**MoneyDaruma company ID:** c41a54b8-88f8-49f4-88e3-22b7377a76ab

**Success criteria:**
1. Social Community Lead agent runs daily heartbeat at 05:00 JST
2. Generates 5 Threads posts per heartbeat (matching content mix: 70% edu / 20% relatable / 10% personal)
3. Posts scheduled via n8n webhook to Publer as drafts (shadow mode)
4. Topic queue updated after each run (used topics marked)
5. Audit trail visible on Paperclip issue
6. Agent runs 3 consecutive days without failure

Plans:
- [x] 15-01-PLAN.md -- Instruction files + agent config + audit issue + n8n activation (agent stays paused)
- [x] 15-02-PLAN.md -- Manual smoke test + human verification + re-pause (prevents schedule drift)
- [ ] 15-03-PLAN.md -- Timer-path activation + 3-day soak monitoring

### Phase 15.1: Pipeline Resilience -- Standing Issues and Dynamic Backoff Gate Fix (INSERTED)

**Goal:** Eliminate the CoS single-point-of-failure that stalls the entire agent pipeline when CoS stops running
**Depends on:** Phase 14 (backoff fixes)
**Plans:** 2/2 plans complete

**Problem:** CoS is the only agent that creates and delegates work. When CoS goes down (sticky backoff flag, failures, etc.), all other agents run but exit no_work -- burning 26/50 runs on empty heartbeats. The overnight run showed 90% success rate but 0 issues created and 0 meaningful work done.

**Root causes identified:**
1. **Sticky backoff flag** (FIXED in this session) -- getBackoffGate() used a boolean DB flag instead of dynamic MAX_RETRIES comparison. Raising MAX_RETRIES didn't un-gate agents.
2. **No standing work for non-CEO agents** -- CMO, CW, CD, JQA all need assigned issues to pass the no_work pre-check. Without CoS delegating, they're idle.
3. **No backup delegation** -- CEO can't take over work creation when CoS is down.

**Planned work:**
1. **Standing issues** -- Create permanent "check for work" issues for key agents (CMO, CW, JQA, CD) so they always have an active issue and can self-direct within their domain
2. **HEARTBEAT.md updates** -- Add "self-directed work" phase to each agent's heartbeat for when no specific task is assigned
3. **CEO backup delegation** -- CEO detects CoS stall (no issues created in 24h) and creates issues directly
4. **Auto-clear stale backoff** -- If backoffUntil is >12h old, auto-clear on next tick

**Success criteria:**
1. Zero no_work exits for CMO, CW, JQA when they have standing issues
2. Pipeline produces work even when CoS is down for 24h
3. Raising MAX_RETRIES dynamically un-gates agents (already fixed)

Plans:
- [x] 15.1-01-PLAN.md -- Standing issues for 4 agents + HEARTBEAT.md self-directed work updates
- [x] 15.1-02-PLAN.md -- Auto-clear stale transient backoff + CEO backup delegation

### Phase 16: Upstream Merge II -- 127 commits from upstream/master

**Goal:** Merge 127 commits from upstream/master into local/jason without breaking fork extensions
**Depends on:** Phase 15.1 complete
**Plans:** 0 plans

**Strategy (from dry-run conflict analysis):**
1. Remove our 0046 migration artifacts (cede pattern from Phase 13)
2. Merge upstream/master (their new migrations land cleanly)
3. Resolve 11 conflicts -- most are keep-both (different code regions)
4. Run `pnpm db:generate` to regenerate local schema extensions
5. Verify: `pnpm typecheck`, `pnpm db:generate`, `pnpm test:run`

**Conflict analysis (from `git merge-tree` dry-run):**
| File | Type | Strategy |
|------|------|----------|
| packages/adapter-utils/src/types.ts | content | Keep both (our detectModel + upstream) |
| packages/db/src/migrations/meta/0046_snapshot.json | add/add | Cede to upstream, regenerate |
| packages/db/src/migrations/meta/_journal.json | content | Accept upstream, regenerate |
| server/package.json | content | Keep both dep changes |
| server/src/adapters/registry.ts | content | Keep both adapter registrations |
| server/src/adapters/utils.ts | content | Keep both changes |
| server/src/services/heartbeat.ts | content | Upstream: workspace/session fixes (+205/-63). Ours: scheduling/orchestration (+459/-16). Minimal overlap. |
| ui/src/adapters/hermes-local/ (2 files) | add/add | Keep ours (upstream doesn't have hermes) |
| ui/src/components/AgentConfigForm.tsx | content | Keep both adapter additions |
| vitest.config.ts | content | Keep both test project additions |

**Notable upstream changes (since Phase 13 merge):**
- Heartbeat session reuse + workspace runtime controls
- Docker image improvements
- Document revisions feature (PAP-881)
- Env var plain-to-secret data loss fix
- Project slug collision fix
- Worktree auto-detect default branch
- Inbox ordering fix
- Agent capabilities in org chart
- Gemini local adapter type addition

Plans:
- [ ] TBD (run /gsd:plan-phase 16 to break down)

### Phase 17: Hermes Adapter Migration -- MoneyDaruma + Everaert Family

**Goal:** Switch all MoneyDaruma (21) and Everaert Family (3) agents from lmstudio_direct/codex_local to hermes_local with per-agent isolated Hermes profiles
**Depends on:** Phase 15.1 complete (independent of Phase 16 upstream merge)
**Plans:** 0 plans

**Current state:**
- RenAI: 7 agents already on hermes_local with profiles (working)
- MoneyDaruma: 4 profiles exist (mon-ceo, mon-cl, mon-cmo, mon-scl) but agents still on lmstudio_direct/codex_local
- Everaert Family: CEO on hermes_local but missing HERMES_HOME; 2 others on codex_local, no profiles
- All agents use qwen3.5-27b model (via LM Studio localhost:1234)

**Scope:**
1. Create 20 new Hermes profiles (scaffold from ren-* template, sync config.yaml + .env)
2. Write SOUL.md for each of 24 agents (role-appropriate personality)
3. Update 24 agents in DB: adapter_type -> hermes_local, set HERMES_HOME
4. Verify all agents can reach LM Studio through Hermes CLI

**Agent inventory (24 total):**
- Everaert Family (3): CEO, ExecutiveAssistant, FamilyAssistant
- MoneyDaruma (21): CEO, CMO, CFO, Content Lead, Social Community Lead, Backend Engineer, Brand Creative Lead, Customer Service Lead, Designer, Editorial Lead, Founding Engineer, Frontend Engineer, Growth Lead, LinkedIn Manager, Newsletter Editor, Product Manager, QA Engineer, X Threads Manager + 3 more

Plans:
- [ ] TBD (run /gsd:plan-phase 17 to break down)

## Backlog

(Empty)
