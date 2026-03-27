# Project Retrospective

*A living document updated after each milestone. Lessons feed forward into future planning.*

## Milestone: v1.0 -- Overnight Reliability

**Shipped:** 2026-03-22
**Phases:** 3 | **Plans:** 7

### What Was Built
- Context budget guard and loop detection circuit breaker
- DB-backed per-agent error backoff surviving server restarts
- Startup orphan reap and idle agent pre-check
- Morning review UI page

### What Worked
- Strangler fig pattern -- adding alongside heartbeat.ts avoided risky rewrites
- Model upgrade from 30B A3B to 32B dense was transformational (3B vs 32B active params)

### What Was Inefficient
- Initial model choice (30B A3B MoE) wasted a full day of debugging before realizing the model itself was the problem
- VRAM was heavily underutilized at 24.8GB out of 128GB available

### Patterns Established
- Strangler fig for platform changes
- Serial execution with globalMaxConcurrentRuns=1
- Morning review as operator feedback loop

### Key Lessons
1. MoE models with low active parameter count cannot handle multi-step agentic workflows -- always check active vs total params
2. Context budget guard must scale with maxContextTokens, not be hardcoded

---

## Milestone: v2.0 -- RenAI Agent Enablement

**Shipped:** 2026-03-24
**Phases:** 6 | **Plans:** 16 | **Sessions:** ~5

### What Was Built
- All 7 RenAI agent HEARTBEAT.md workflows with structured numbered phases
- Content pipeline: CMO -> Content Writer -> Japanese QA -> Note.com publishing
- Code pipeline: Coaching Designer -> Founding Engineer with pnpm build gate
- 6 heartbeat stability bug fixes (exit codes, zombie reaping, env vars, UI queries)
- Playwright E2E test suite + bash browser smoke scripts

### What Worked
- Instruction-file-only approach: all agent enablement done outside Paperclip codebase (~/Projects/renai/agents/)
- Phase insertion (5.5, 6.1) handled urgent work without disrupting numbering
- GSD workflow kept 16 plans across 6 phases organized with clear discuss -> plan -> execute -> verify progression
- Parallel subagent execution (worktrees) for independent E2E test plans
- Cross-AI review (Codex) caught plan quality issues before execution

### What Was Inefficient
- Phase 6 overnight validation (E2EV-01/02/03) failed due to scheduling bugs that should have been caught earlier -- the pre-flight check validated agent state but not scheduling behavior
- CMO ran 2857 times in 24h instead of ~24 -- heartbeat scheduling bug caused massive wasted compute
- Content Writer stuck on already-completed REN-66 -- stale issue state not detected
- Some SUMMARY.md files had empty one-liners, requiring manual cleanup during milestone archival

### Patterns Established
- Safe adapterConfig PATCH: always GET current, merge, then PATCH full object
- Phase N COMPLETE markers as LLM-readable anti-loop anchors
- CMO as calendar executor (verbatim extraction), not creative strategist
- Content Writer self-review (5 rules inline) before QA submission
- Zero-tolerance Chinese character detection for Qwen3 Japanese output
- CD delegates to FE via issue creation (correct division of labor)
- data-run-status DOM attribute for E2E-testable UI state

### Key Lessons
1. Agent instruction quality is the bottleneck, not platform code -- thin issue descriptions cause universal no_progress
2. Pre-flight checks must validate scheduling behavior, not just agent state (idle/error)
3. Stale issue state (completed but not marked done) can trap agents in infinite retry loops
4. Chinese character leakage from Qwen3 is a real risk requiring explicit detection
5. adapterConfig PATCH is destructive by default -- partial objects silently drop fields

### Cost Observations
- Model mix: 100% local Qwen3 32B dense (zero cloud API cost)
- Sessions: ~5 Claude Code sessions over 2 days
- Notable: Entire v2.0 milestone (16 plans, 88 files, 13K+ lines) completed in 2 calendar days

---

## Milestone: v2.1 -- Runtime Validation & Platform Hardening

**Shipped:** 2026-03-27
**Phases:** 5 | **Plans:** 10

### What Was Built
- Heartbeat scheduling fix (duplicate enqueue guard + enqueue-time lastHeartbeatAt)
- Stale issue detection (terminal status guard + documented status whitelist)
- drizzle-kit migration chain reconciliation (snapshot 0031/0039 prevId fixes + 0042-0044 generation)
- Scheduling observability UI (SchedulingCard, enqueue metadata in run detail, color-coded morning review)
- Pre-flight and morning validation scripts for overnight runtime assessment
- Agent reliability hardening (env var expansion, 8K truncation, pre-execution loop blocking)

### What Worked
- v2.0's E2EV gap analysis directly drove v2.1 scope -- all 3 gaps (scheduling, stale issues, runtime validation) became phases
- Debug-driven development for Phase 12: analyzing actual failure logs (CoS crashes, CMO loops, CW quoting) identified exact root causes
- Cross-AI review (Codex reviewed Phase 10 plans) caught 5 action items before execution
- Pure function extraction pattern (shouldSkipAgentEnqueue, isTerminalIssueStatus) made heartbeat changes testable without DB mocks
- Strangler fig pattern continued to work -- all heartbeat.ts changes were additive, no rewrites

### What Was Inefficient
- Phase 11 (Overnight Runtime Validation) produced only scripts, not code changes -- the actual overnight run hasn't happened yet. The validation phase created the tools but couldn't execute them in the development loop.
- Phase 12 was added mid-milestone after debug analysis revealed 41% failure rate -- ideally this would have been scoped during initial planning
- ROADMAP.md had a stale checkbox for 10-02-PLAN.md (marked unchecked but was actually complete) -- minor housekeeping gap
- Phase 12 RELY-01 through RELY-04 requirements were never added to REQUIREMENTS.md traceability table -- added to ROADMAP success criteria only

### Patterns Established
- PAPERCLIP-only env var expansion (expand PAPERCLIP_* before sh -c, leave $HOME/$PATH alone)
- Pre-execution fingerprint blocking (check loop detector before running tool, not after)
- JSON-aware truncation (count array items in truncated tool results)
- Soft prompt steering (recommend http_request, don't enforce -- curl works too after env fix)
- noWorkCount excluded from failure math (no_work is not a failure)

### Key Lessons
1. Debug analysis of actual failure logs is more valuable than speculative hardening -- Phase 12 was scoped from real data
2. Validation phases (Phase 11) that produce scripts need an actual runtime pass to be meaningful -- scripts alone don't close E2EV gaps
3. Requirements traceability should be updated when phases are added mid-milestone, not left as ROADMAP-only
4. Pure function extraction from 4000+ line files is the key to testability without integration test infrastructure
5. The three root causes of agent failures (quoting, context overflow, loops) were all at the adapter level, not the platform level -- adapter reliability is the next frontier

### Cost Observations
- Model mix: 100% local Qwen3 32B dense (zero cloud API cost)
- Sessions: ~4 Claude Code sessions over 3 days
- Notable: 43K+ lines changed mostly from drizzle-kit snapshot generation (34K lines of JSON)

---

## Cross-Milestone Trends

| Metric | v1.0 | v2.0 | v2.1 |
|--------|------|------|------|
| Phases | 3 | 6 | 5 |
| Plans | 7 | 16 | 10 |
| Timeline | 2 days | 2 days | 3 days |
| Inserted phases | 0 | 2 (5.5, 6.1) | 1 (12, added mid-milestone) |
| Known gaps at ship | 0 | 3 (E2EV-*) | 1 (failure rate target) |
| Commits | ~40 | 79 | 64 |

**Velocity trend:** Steady throughput. v2.1 had fewer plans (10 vs 16) but each was more complex (scheduling logic, migration chain, adapter internals). Phase 12 insertion shows reactive work continues at ~20% of effort.

**Quality trend:** Improving. v2.0 shipped with 3 E2EV gaps; v2.1 closed all 3 at the tooling level (scripts ready) with only 1 remaining gap (empirical overnight measurement). Debug-driven scoping (Phase 12 from failure analysis) produced targeted fixes with verified coverage.

**Complexity trend:** Work is shifting from agent enablement (instruction files) to platform internals (heartbeat scheduling, adapter loop detection, migration tooling). Next milestone will likely be either runtime validation or feature development.
