# Milestones

## v2.1 Runtime Validation & Platform Hardening (Shipped: 2026-03-27)

**Phases completed:** 5 phases, 10 plans, 20 tasks
**Timeline:** 3 days (2026-03-24 to 2026-03-27), 64 commits, 66 files changed (+43,670 / -157 lines)
**Archive:** [milestones/v2.1-ROADMAP.md](milestones/v2.1-ROADMAP.md)

**Key accomplishments:**

- Duplicate enqueue guard + enqueue-time lastHeartbeatAt in tickTimers prevents CMO 2857x/24h over-firing bug
- Terminal issue guard + documented status whitelist prevents agents from re-executing done/cancelled issues like REN-66
- Fixed drizzle-kit snapshot collision by correcting 0031 prevId from 0037 to 0030, fixing 0039 chain break, and adding 6 missing journal entries (idx 32-37)
- Generated missing snapshots 0042-0044 with correct prevId chain and verified pnpm db:generate produces clean single-column ALTER TABLE from test schema changes
- Enriched three API surfaces with scheduling diagnostics (queuedRunCount, enqueue metadata, noWorkCount/expectedRuns) and fixed no_work/failure conflation in morning review
- Bash pre-flight script checking 6 runtime conditions via Paperclip REST API, with agent error recovery and settings correction
- Reusable bash script checking 3 E2EV criteria (CoS delegation, content pipeline, activity breadth) via morning review and issues APIs with MILESTONE COMPLETE verdict
- 8K char tool result truncation preventing context overflow + pre-execution duplicate call blocking saving one inference round per loop iteration

### Known Gaps

- **Phase 12 failure rate target**: 10% failure rate target needs empirical 24-hour overnight measurement (code fixes verified, aggregate target unvalidated)
- **Phase 12 requirements**: RELY-01 through RELY-04 defined in ROADMAP success criteria but not tracked in REQUIREMENTS.md traceability (documentation gap)

---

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
