# Milestones

## v1.0 Overnight Reliability (Shipped: 2026-03-22)

**Phases completed:** 3 phases, 7 plans
**Archive:** [milestones/v1.0-ROADMAP.md](milestones/v1.0-ROADMAP.md)

**Key accomplishments:**
- Context budget guard scales with maxContextTokens (128K default), loop detection circuit breaker with fingerprint + no-progress threshold
- DB-backed per-agent error backoff (2 retries, 5min) survives server restarts; global LM Studio connection backoff prevents stampede
- Startup orphan reap clears zombie runs; idle agent pre-check skips LM Studio when no assigned issues
- Morning review UI page with per-company agent cards and expandable error details
- Model upgrade from Qwen3 30B A3B (3B active MoE) to 32B dense (32B active) fixed all agent heartbeats

---

## v2.0 RenAI Agent Enablement (Shipped: 2026-03-24)

**Phases completed:** 6 phases, 16 plans, 22 tasks
**Timeline:** 2 days (2026-03-22 to 2026-03-24), 79 commits, 88 files changed (+13,414 / -1,193 lines)
**Archive:** [milestones/v2.0-ROADMAP.md](milestones/v2.0-ROADMAP.md)

**Key accomplishments:**
- All 7 RenAI agents enabled with structured HEARTBEAT.md workflows (CEO, CoS, Content Writer, Japanese QA, CMO, Founding Engineer, Coaching Designer)
- Content pipeline wired end-to-end: CMO extracts from editorial calendar, Content Writer drafts with 5-rule self-review, Japanese QA scores with 10-category rubric and publishes to Note.com
- Code pipeline: Founding Engineer and Coaching Designer execute with mandatory pnpm build gate before commits
- 6 heartbeat stability bugs fixed: no_progress exit codes, zombie run reaping, env var expansion, UI query limits
- Playwright E2E test suite and bash browser smoke scripts catching regressions before overnight runs
- Zero-tolerance Chinese character detection gate in Japanese QA for language purity

### Known Gaps
- **E2EV-01**: Full overnight CoS delegation not yet validated (scheduling bugs fixed in Phase 6.1, needs re-run)
- **E2EV-02**: No article completed full CMO->CW->QA->Note.com pipeline overnight (CMO scheduling bug caused 2857 no_work runs)
- **E2EV-03**: Morning review showed no meaningful activity during overnight window (consequence of E2EV-01/02)

---
