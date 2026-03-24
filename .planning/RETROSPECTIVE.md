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

## Cross-Milestone Trends

| Metric | v1.0 | v2.0 |
|--------|------|------|
| Phases | 3 | 6 |
| Plans | 7 | 16 |
| Timeline | 2 days | 2 days |
| Inserted phases | 0 | 2 (5.5, 6.1) |
| Known gaps at ship | 0 | 3 (E2EV-*) |

**Velocity trend:** Plan throughput doubled (7 -> 16) in the same timeframe. Inserted phases (5.5, 6.1) accounted for 5 of 16 plans -- reactive work is ~31% of effort.

**Quality trend:** v1.0 shipped clean. v2.0 shipped with 3 runtime validation gaps -- all related to overnight scheduling behavior that wasn't testable in the development loop. Next milestone should include a scheduling validation phase early.
