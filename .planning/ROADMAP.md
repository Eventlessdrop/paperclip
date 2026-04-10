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
| 13. Upstream Merge | -- | 2/2 | Complete | 2026-03-28 |
| 14. Agent Reliability II | -- | 3/3 | Complete | 2026-03-30 |
| 15. MoneyDaruma SCL Activation | -- | 2/2 | Complete | 2026-04-01 |
| 15.1. Pipeline Resilience | -- | 2/2 | Complete | 2026-04-02 |
| 16. Upstream Merge II | -- | 1/1 | Complete | 2026-04-04 |
| 17. Hermes Adapter Migration | -- | 3/3 | Complete | 2026-04-05 |
| 18. Threads Content Pipeline v2 | -- | 4/4 | Complete | 2026-04-07 |
| 19. Pipeline Hardening | -- | 2/2 | Complete | 2026-04-08 |
| **20. Meta Threads API** | -- | 0/? | **Next** | -- |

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

### Phase 16: Upstream Merge II -- 173 commits from upstream/master, 13 conflict files

**Goal:** Merge 173 upstream commits into local/jason without breaking fork extensions, resolving 13 conflicts including complex hermes adapter overlap where upstream independently built the same feature
**Depends on:** Phase 15.1 complete
**Plans:** 2/2 plans complete

**Strategy (proven Phase 13 pattern + research updates):**
1. Remove our 0046 migration artifacts (cede pattern from Phase 13)
2. Merge upstream/master (their 0046/0047/0048 migrations land cleanly)
3. Resolve 13 conflicts -- hermes adapter overlap is the most complex (both sides built it independently)
4. Run `pnpm db:generate` to regenerate local schema as 0049
5. Verify: `pnpm typecheck`, `pnpm db:generate`, `pnpm test:run`

**Conflict analysis (from `git merge-tree` dry-run, research 2026-04-03):**
| File | Type | Strategy |
|------|------|----------|
| packages/adapter-utils/src/types.ts | content | Accept upstream (both have detectModel) |
| packages/db/src/migrations/meta/0046_snapshot.json | add/add | Cede to upstream, regenerate as 0049 |
| packages/db/src/migrations/meta/_journal.json | content | Accept upstream entries through idx 0048 |
| server/package.json | content | Accept upstream, bump hermes to 0.3.0 |
| server/src/adapters/registry.ts | content | COMPLEX -- upstream base + our lmstudio + listHermesModels |
| server/src/adapters/utils.ts | content | Accept upstream restructure + our pid tracking |
| server/src/index.ts | content | Both imports + our startup recovery + upstream shutdown |
| server/src/services/heartbeat.ts | content | LARGEST -- upstream workspace + our scheduling |
| ui/src/adapters/hermes-local/config-fields.tsx | add/add | Upstream instructions file + our model/HERMES_HOME fields |
| ui/src/adapters/hermes-local/index.ts | add/add | Accept upstream (functionally identical) |
| ui/src/components/AgentConfigForm.tsx | content | Accept upstream base + our lmstudio/openclaw additions |
| cli/src/index.ts | content | Keep both imports |
| vitest.config.ts | content | Keep both test project additions |

**Notable upstream changes (since Phase 13 merge):**
- Heartbeat session reuse + workspace runtime controls
- Feedback service + telemetry
- Docker image improvements
- Document revisions feature (PAP-881)
- Env var plain-to-secret data loss fix
- Project slug collision fix
- Routine variables column
- Hermes adapter (independently built -- overlaps with our integration)

Plans:
- [x] 16-01-PLAN.md -- Pre-merge cleanup, execute merge, resolve all 13 conflicts
- [x] 16-02-PLAN.md -- Post-merge recovery: dependencies, migration 0049, typecheck, tests, human verify

### Phase 17: Hermes Adapter Migration -- MoneyDaruma + Everaert Family

**Goal:** Switch all MoneyDaruma (21) and Everaert Family (3) agents from lmstudio_direct/codex_local to hermes_local with per-agent isolated Hermes profiles, giving every agent self-improvement capabilities (memory, skills, session history) at zero API cost

**Depends on:** Phase 15.1 complete (independent of Phase 16 upstream merge)
**Plans:** 3/3 plans complete

**Background -- hermes_local adapter (built in prior session, committed 17b4bdfa):**

The hermes_local adapter was integrated into Paperclip in a prior session (documented in `.planning/quick/260402-emt-hermes-local-adapter-integration/`). The full execution path is:

```
Paperclip heartbeat (localhost:3100)
  -> hermes_local adapter v0.3.0 (hermes-paperclip-adapter NPM package)
    -> spawns: hermes chat -m qwen3.5-27b -Q -q "task..."
    -> HERMES_HOME env var isolates each agent's profile
    -> Hermes CLI loads profile: SOUL.md (personality), memories/, skills/, sessions/
    -> Calls LM Studio (localhost:1234) via OpenAI-compatible API
    -> Qwen3.5-27B (dense, 128K context) processes the request
    -> Multi-turn tool loop (terminal, file, memory, web, vision -- 40+ tools)
    -> Results flow back to Paperclip
```

Key design: Hermes Agent (the CLI framework) is decoupled from the model. Hermes-4.3-36B was tested but quality was lacking -- switched back to Qwen3.5-27B which runs through the same Hermes tool loop. This gives Qwen3's quality + Hermes's self-improvement (memory accumulation, skill auto-generation, FTS5 session search).

**Paperclip code changes already in place (no new code needed):**
- `server/src/adapters/registry.ts` -- hermesLocalAdapter registered with execute, testEnvironment, sessionCodec, listSkills, syncSkills, detectModel, listModels (queries LM Studio /v1/models)
- `packages/adapter-utils/src/types.ts` -- detectModel field added to ServerAdapterModule
- `ui/src/adapters/hermes-local/` -- UI adapter with model dropdown (from LM Studio), HERMES_HOME profile field, provider field, max turns
- `ui/src/components/AgentConfigForm.tsx` -- hermes_local in isLocal check + ENABLED_ADAPTER_TYPES
- `ui/src/components/agent-config-primitives.tsx` -- "Hermes Agent" label
- `ui/public/sw.js` -- cache v3 (busted after hermes UI was added)

**Bug fixes applied (carry forward for new agents):**
1. hermes-paperclip-adapter v0.3.0 (not v0.1.1 which passes --provider auto triggering OpenRouter)
2. `node_modules/hermes-paperclip-adapter/dist/server/execute.js:247` patched: `ctx.config ?? ctx.agent?.adapterConfig ?? {}` (will be lost on pnpm install -- needs permanent fix)
3. `OPENAI_API_KEY=placeholder` in `~/.hermes/.env` prevents OpenRouter routing (Hermes auth.py checks env before config.yaml)
4. `HERMES_STREAM_READ_TIMEOUT=300` in all profile .env files (default 60s too short for local Q8 prefill)
5. Custom provider "Local (localhost:1234)" registered in config.yaml with `api_key: lm-studio`

**Known issues to carry forward:**
- node_modules patch (execute.js line 247) will be lost on `pnpm install` -- needs `pnpm patch` or upstream PR
- "preparing terminal" appears per tool call within a single heartbeat -- may be re-initializing vs just logging (investigation pending in NEXT-SESSION-INVESTIGATION.md)
- Ghost/zombie runs: Paperclip doesn't always detect when hermes child process dies

**Profile isolation pattern (Claire Vo's "separate Mac Mini" in software):**
Each Paperclip agent gets its own `HERMES_HOME` at `~/.hermes/profiles/{prefix}-{slug}/`. This means:
- Isolated SOUL.md (agent personality for Hermes)
- Isolated memories/ (each agent accumulates its own learnings)
- Isolated skills/ (auto-generated skills unique to each agent's work patterns)
- Isolated sessions/ (conversation history doesn't cross-contaminate)
- Shared config.yaml + .env (all point to same LM Studio instance + same provider settings)

**Profile template (scaffold from existing ren-* profiles):**
Each profile directory contains: `.env`, `config.yaml`, `SOUL.md`, `memories/`, `sessions/`, `skills/`, `skins/`, `cron/`, `logs/`, `plans/`, `workspace/`
- config.yaml: model default qwen3.5-27b, provider "Local (localhost:1234)", persistent_shell: true, terminal backend: local, memory enabled, max_turns 150
- .env: OPENAI_API_KEY=placeholder, HERMES_STREAM_READ_TIMEOUT=300, HERMES_MAX_ITERATIONS=150

**Current state of agents:**

| Company | Agent | Current Adapter | Profile Exists | Profile Slug |
|---------|-------|----------------|---------------|-------------|
| **RenAI** (7) | All 7 | hermes_local | Yes | ren-{ceo,cos,cmo,cw,cd,fe,jqa} |
| **Everaert Family** | CEO | hermes_local (broken -- no HERMES_HOME) | No | ev-ceo |
| **Everaert Family** | ExecutiveAssistant | codex_local | No | ev-ea |
| **Everaert Family** | FamilyAssistant | codex_local | No | ev-fa |
| **MoneyDaruma** | CEO | lmstudio_direct | Yes (mon-ceo) | mon-ceo |
| **MoneyDaruma** | CMO | lmstudio_direct | Yes (mon-cmo) | mon-cmo |
| **MoneyDaruma** | Content Lead | lmstudio_direct | Yes (mon-cl) | mon-cl |
| **MoneyDaruma** | Social Community Lead | lmstudio_direct | Yes (mon-scl) | mon-scl |
| **MoneyDaruma** | CFO | lmstudio_direct | No | mon-cfo |
| **MoneyDaruma** | Backend Engineer | lmstudio_direct | No | mon-be |
| **MoneyDaruma** | Brand Creative Lead | codex_local (terminated) | No | mon-bcl |
| **MoneyDaruma** | Customer Service Lead | lmstudio_direct | No | mon-csl |
| **MoneyDaruma** | Designer | lmstudio_direct | No | mon-des |
| **MoneyDaruma** | Editorial Lead | codex_local (terminated) | No | mon-el |
| **MoneyDaruma** | Founding Engineer | lmstudio_direct | No | mon-fe |
| **MoneyDaruma** | Frontend Engineer | lmstudio_direct | No | mon-fre |
| **MoneyDaruma** | Growth Lead | codex_local (terminated) | No | mon-gl |
| **MoneyDaruma** | LinkedIn Manager | codex_local (terminated) | No | mon-lm |
| **MoneyDaruma** | Newsletter Editor | codex_local (terminated) | No | mon-ne |
| **MoneyDaruma** | Product Manager | lmstudio_direct | No | mon-pm |
| **MoneyDaruma** | QA Engineer | lmstudio_direct | No | mon-qa |
| **MoneyDaruma** | X Threads Manager | codex_local (terminated) | No | mon-xtm |

**Totals:** 24 agents to migrate, 4 profiles already exist, 20 new profiles needed, SOUL.md needed for all 20 new + review/update for 4 existing

**Scope:**
1. Scaffold 20 new Hermes profiles from template (config.yaml, .env, directory structure)
2. Write SOUL.md for each new agent (role-appropriate personality, company context, security, self-improvement instructions)
3. Review and update 4 existing MoneyDaruma SOUL.md files for consistency
4. Update all 24 agents in Paperclip DB: adapter_type -> hermes_local, model -> qwen3.5-27b, env.HERMES_HOME -> profile path
5. Fix Everaert Family CEO (already hermes_local but missing HERMES_HOME)
6. Verify: each agent can reach LM Studio through Hermes CLI (`hermes chat -m qwen3.5-27b -Q -q "hello"` with HERMES_HOME set)

**Success criteria:**
1. All 24 agents show adapter_type=hermes_local in Paperclip DB
2. All 24 agents have HERMES_HOME pointing to valid profile directory
3. All profiles have SOUL.md, config.yaml, .env with correct settings
4. At least one test heartbeat completes successfully per company via hermes_local
5. No agents routing to OpenRouter (OPENAI_API_KEY=placeholder in all .env files)

**LM Studio settings (shared across all agents):**
- Model: qwen3.5-27b (dense, 128K context)
- Temperature: 0.6, Top K: 20, Top P: 0.95
- Max Concurrent Predictions: 1 (agents are serial via globalMaxConcurrentRuns=1)
- Flash Attention: ON, K/V Cache: Q8_0, Context Length: 131072

**Reference docs:**
- `.planning/quick/260402-emt-hermes-local-adapter-integration/SUMMARY.md` -- full session summary
- `.planning/quick/260402-emt-hermes-local-adapter-integration/NEXT-SESSION-INVESTIGATION.md` -- performance investigation queue
- Obsidian: hermes-local-setup-guide.md, hermes-research-and-three-way-comparison.md

Plans:
- [x] 17-01-PLAN.md -- Scaffold 11 new Hermes profiles + write SOUL.md for all 15 agents
- [x] 17-02-PLAN.md -- PATCH all 15 agents to hermes_local via Paperclip API
- [x] 17-03-PLAN.md -- Hermes CLI smoke test (MoneyDaruma CEO + Everaert Family CEO) + UI verification

### Phase 18: MoneyDaruma Threads Content Pipeline v2

**Goal:** Rebuild the Threads content generation pipeline with Jason's real voice, proper reference material processing, unified input (daily queue + ad-hoc Paperclip issues), and a QA gate for Chinese character detection and ¥ formatting
**Depends on:** Phase 17 complete (hermes_local adapter migration)

**Scope:**
1. Deep reference material processing: analyze Jason's 155 real posts (voice patterns, hook formulas, thread structure), process 361 competitor posts with full thread continuations, distill Nana's framework (playbook + hook strategies + scheduling matrix), ingest Notion content
2. Rebuild example_library: replace Nana's ADHD research examples with Jason's top posts and relevant finance competitor threads
3. Rewrite system prompt: voice-locked to Jason's actual writing style, per-post-type guidance, explicit ¥ and Japanese character rules
4. Unified n8n workflow input: Flow 1 (hermes agent sends topic_ids from queue) and Flow 2 (Paperclip CMO agent sends single idea from issue, result commented back on issue) through the same pipeline
5. QA validation gate: auto-fix Y= to ¥, detect simplified Chinese characters, strip formulaic disclaimers, enforce 4-post thread structure
6. Trending topic ingestion path: add competitor threads to topic_queue for adaptation

**Key data sources:**
- Jason's Threads analytics CSV (155 posts, 290K top views)
- Competitor analysis CSV (361 posts, 40 accounts, with full thread continuations 投稿文1-5)
- Partner scheduling template CSV (weekly cadence, post type rotation)
- Notion: Nana Threads analysis, social posts board
- Existing Postgres: topic_queue (243), example_library (49), reference_content (playbook/hooks/schedule/prompt)

**Success criteria:**
1. Generated posts match Jason's voice (short sentences, ¥ formatting, comparison hooks, no Chinese chars)
2. Both Flow 1 and Flow 2 produce drafts on Publer through the same webhook
3. Flow 2 comments results back on the triggering Paperclip issue
4. QA gate catches and auto-fixes Y= formatting, blocks Chinese character leakage
5. example_library contains Jason's top 20+ posts and 10+ finance competitor threads with full structure
6. System prompt incorporates distilled playbook rules per post_type

Plans:
- [x] 18-01-PLAN.md -- Reference material processing: Jason's 155 posts, competitor threads, Notion ingestion, voice_guide distillation
- [x] 18-02-PLAN.md -- System prompt rewrite from actual voice analysis data
- [x] 18-03-PLAN.md -- n8n workflow modifications: 8 modified + 4 new nodes, unified input routing, QA gate
- [x] 18-04-PLAN.md -- HEARTBEAT.md fixes, agent config PATCH, full integration test with human verification

### Phase 19: Threads Pipeline Hardening -- Fact-Check, Auto-Classification, Operational Reliability

**Goal:** Wire the fact-checking system into the n8n pipeline, add auto-classification for Flow 2, create permanent CSV import tooling, and close all operational reliability gaps identified in the Phase 18 architect review
**Depends on:** Phase 18 complete

**Scope:**
1. Wire fact_reference validation into n8n Parse+Validate node (table exists with 20 facts, needs integration)
2. Add Flow 2 auto-classification to Build Adhoc Topic node (CMO agent just sends idea, no taxonomy knowledge needed)
3. Create permanent CSV import scripts with --dry-run (import-jason-posts.py, import-competitor-threads.py)
4. Record schema migrations (001, 002 exist but not tracked in schema_migrations table)
5. Convert low-queue alert to Paperclip issue comment (not just echo in HEARTBEAT.md)
6. Back up n8n workflow JSON to git after each modification
7. Add omlx pre-flight health check to n8n workflow
8. Add flow_source column to post_log for tracking which flow produces better content

**Prerequisites from Phase 18:**
- fact_reference table: 20 Japan finance facts (NISA limits, iDeCo caps, tax rates, etc.)
- needs_review column: exists on post_log
- review_reasons column: exists on post_log
- Migrations directory: ~/Projects/MoneyDaruma/migrations/ (001, 002 created)
- run-migrations.sh: created
- Architect review: `.planning/phases/18-moneydaruma-threads-content-pipeline-v2/18-RESEARCH.md` (full system audit)

**Success criteria:**
1. Posts with ¥ amounts near NISA/iDeCo/tax thresholds get flagged needs_review=true with "[REVIEW]" in Publer title
2. Flow 2 accepts {"idea":"..."} without content_mix/post_type and auto-classifies correctly
3. CSV import scripts exist at ~/Projects/MoneyDaruma/scripts/ with --dry-run support
4. schema_migrations table tracks all applied migrations
5. Low-queue warning posts a comment on MON-8 issue
6. n8n workflow JSON backed up to git before modifications

Plans: 2 plans
- [x] 19-01-PLAN.md -- n8n workflow: fact-check validation, auto-classification, omlx health check, flow_source tracking
- [x] 19-02-PLAN.md -- Operational tooling: migration 003, n8n backup script, low-queue Paperclip alert

### Phase 20: Meta Threads API Integration -- Threading, Analytics, Human Review

**Goal:** Replace Publer for posting with Meta Threads API (native threading via reply_to_id), add engagement analytics pull (views/likes/replies/reposts), and implement a Paperclip human review gate for content approval before publishing
**Depends on:** Phase 19 complete

**Scope:**
1. Store Meta Threads API credentials in macOS Keychain (done -- app-id, app-secret, access-token stored)
2. Exchange test token for long-lived token (60 days) + set up auto-refresh cron (every 50 days)
3. Build n8n "Threads Direct Publisher" workflow -- posts 4-post threads natively via Meta API with reply_to_id chaining
4. Build n8n "Threads Analytics Pull" workflow -- daily/weekly pull of views, likes, replies, reposts, quotes per post
5. Implement Paperclip human review gate -- daily review issue with full thread preview, approve/reject per post
6. Schema migration 004: add threads_id, threads_permalink, views, likes, replies, reposts, quotes, metrics_pulled_at to post_log
7. Update SCL agent HEARTBEAT.md to create review issues instead of posting directly
8. Wire Generator workflow to route through review gate instead of Publer scheduler

**Meta Threads API credentials (in macOS Keychain):**
- `threads-meta-app-id`: Meta developer app ID
- `threads-app-id`: Threads-specific app ID
- `threads-app-secret`: Threads app secret
- `threads-access-token`: User access token (test, needs exchange for long-lived)

**Threads API permissions available:**
- threads_content_publish, threads_manage_insights, threads_read_replies
- threads_manage_replies, threads_manage_mentions, threads_keyword_search
- threads_profile_discovery, threads_delete, threads_share_to_instagram

**Human review flow:**
1. n8n generates 5 threads -> post_log with review_status='pending'
2. Creates Paperclip issue: "Threads for [date] -- 5 posts ready"
3. Jason reviews in Paperclip UI, comments approve/reject per post
4. SCL agent detects approval -> calls Threads Direct Publisher
5. Rejected posts marked in post_log, review issue closed

**Success criteria:**
1. 4-post threads post natively on Threads (visible as threaded replies)
2. Analytics pull populates views/likes/replies/reposts in post_log within 24h of posting
3. Per-post-type performance report generated weekly
4. Human review gate prevents any post from publishing without Jason's approval
5. Long-lived token auto-refreshes before expiration
6. Publer remains available as optional calendar view

Plans: 4 plans
- [x] 20-01-PLAN.md -- Token exchange, API verification, migration 004, refresh script
- [x] 20-02-PLAN.md -- n8n Threads Direct Publisher workflow (reply_to_id threading)
- [x] 20-03-PLAN.md -- Human review gate + Generator rewire
- [ ] 20-04-PLAN.md -- Analytics pull workflow + full E2E integration test

## Backlog

(Empty)
