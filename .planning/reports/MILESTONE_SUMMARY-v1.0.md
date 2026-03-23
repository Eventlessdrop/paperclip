# Milestone v1.0 -- Project Summary

**Generated:** 2026-03-23
**Purpose:** Team onboarding and project review

---

## 1. Project Overview

Paperclip is a personal fork of the [paperclipai/paperclip](https://github.com/paperclipai/paperclip) AI agent orchestration platform, maintained on the `local/jason` branch. It orchestrates 25 AI agents across three companies as a learning gradient toward full AI autonomy:

- **ChocFin** (human-assisted) -- operational support, Jira triage, status reports
- **MoneyDaruma** (human-in-the-loop, paused) -- code, content, outreach with approval gates
- **RenAI** (fully autonomous) -- LINE-based relationship readiness coach for Japanese men (18-30)

**Core value:** Agents reliably execute work autonomously -- picking up issues, completing tasks, learning from mistakes, and reporting results -- without crashing, looping, or requiring human intervention.

**Milestone 1 goal:** Make RenAI's 7 agents (CEO, Chief of Staff, CMO, Content Writer, Founding Engineer, Japanese QA, Coaching Designer) run overnight (8+ hours) unattended on local LLM inference.

**Key discovery:** The original model (Qwen3 30B A3B) had only **3 billion active parameters per token** despite being labeled "30B" (it's a Mixture of Experts architecture). Upgrading to Qwen3 32B dense (32B active, 128K context) was the single most impactful change -- CEO heartbeats went from looping to maxTurns (25 turns) to completing cleanly in 5 turns.

---

## 2. Architecture & Technical Decisions

All changes follow the **strangler fig pattern** -- new modules added alongside the existing heartbeat.ts (~4000 lines), never modifying its internals. This preserves upstream merge compatibility.

- **Context budget guard** (`packages/adapters/lmstudio-direct/src/server/context-budget.ts`)
  - Why: LM Studio's contextOverflowPolicy API is broken (issue #532). Paperclip must enforce context limits itself.
  - Phase: 1. Warns at 87.5% of context window, aborts at 96.875% with session save.
  - Scales dynamically via `maxContextTokens` adapter config (default 128K).

- **Loop detection circuit breaker** (`packages/adapters/lmstudio-direct/src/server/loop-detector.ts`)
  - Why: Stuck agents consume LM Studio slots indefinitely. With serial execution, one stuck agent blocks all others.
  - Phase: 1. SHA-256 fingerprinting of tool calls (3 identical = kill) + no-progress tracking (5 idle turns = kill).

- **Startup orphan reap** (wired into `server/src/index.ts`)
  - Why: In-memory start locks (`startLocksByAgent` Map) vanish on server restart, leaving orphaned "running" runs.
  - Phase: 1. Awaited before first scheduler tick, tags with "server_restart", clears checkoutRunId on issues.

- **Idle agent pre-check** (wired into `server/src/services/heartbeat.ts`)
  - Why: Agents with no assigned issues were wasting LM Studio slots on no-op heartbeats.
  - Phase: 1. DB query before adapter invocation. CEO/CoS exempted (they generate their own work).

- **DB-backed error backoff** (`server/src/services/agent-health-state.ts`, new `agent_health_state` table)
  - Why: In-memory retry state vanishes on restart. Crashed agents need persistent backoff.
  - Phase: 2. Per-agent backoff (2 retries, 5min intervals) + "global" sentinel for LM Studio ECONNREFUSED.

- **Model upgrade** (Qwen3 30B A3B -> Qwen3 32B dense 8-bit MLX)
  - Why: "A3B" = 3B active params per token. 32B dense = 10x more compute. 128K context (4x previous 32K).
  - Phase: 2. All RenAI agents updated via API. Serial execution (globalMaxConcurrentRuns=1).

- **heartbeat_summary event** (wired into `execute.ts` clean exit path)
  - Why: Morning review needs to distinguish "agent completed all steps" from "hit maxTurns."
  - Phase: 3. `exit_reason: "clean" | "max_turns"` with turn count and final text.

- **Morning review UI** (`server/src/services/morning-review.ts`, `ui/src/pages/MorningReview.tsx`)
  - Why: Jason needs a 2-minute scan of all overnight activity without reading individual transcripts.
  - Phase: 3. Per-company page with agent cards, error highlights, issues completed/created counts.

---

## 3. Phases Delivered

| Phase | Name | Status | Summary |
|-------|------|--------|---------|
| 1 | Adapter Guards & Startup Cleanup | Complete | Context budget (128K-aware), loop detector (SHA-256 fingerprinting), startup orphan reap, idle pre-check. 27 unit tests. |
| 2 | Platform Stability | Complete | DB-backed per-agent error backoff, global LM Studio connection backoff, amber "backoff" UI badge, model upgrade to 32B dense. 19 unit tests. |
| 3 | Orchestration & Morning Review | Complete (with gaps) | heartbeat_summary event, CEO/CoS validation on 32B model, per-company morning review UI page. CEO passed (5 turns, clean exit). CoS needs re-validation (instruction fix applied). |

---

## 4. Requirements Coverage

**29 total requirements. 22 complete, 7 pending (Phase 3 validation gaps).**

### Complete (22/29)

- RECV-01..03: Startup orphan cleanup (Phase 1)
- CTXM-01..04: Context budget enforcement (Phase 1)
- LOOP-01..04: Loop detection circuit breaker (Phase 1)
- IDLE-01..03: Idle agent pre-check (Phase 1)
- RERR-01..04: Error recovery with auto-retry (Phase 2)
- MREV-01..04: Morning review digest (Phase 3)

### Pending (7/29) -- Platform code complete, agent instruction validation remaining

- CEOX-01: CEO heartbeat completes within context limits -- CEO validated (5 turns), but requirement not formally marked
- CEOX-02: Deterministic exit contract -- heartbeat_summary event shipped and confirmed working
- CEOX-03: CEO produces reviewable goal progress summary -- CEO wrote summary but didn't POST it to API (instruction fix applied)
- COSD-01..04: CoS goal gap identification, issue creation, assignment, idle detection -- Steps 1-3 passed, Step 4 (checkout) failed due to GET/POST method error (instruction fix applied, needs re-run)

---

## 5. Key Decisions Log

| Decision | Rationale | Phase | Outcome |
|----------|-----------|-------|---------|
| Fork, not contribute upstream | Building for personal needs, faster iteration | Project | Good -- no PR overhead |
| Local LLM over cloud API | Zero cost for 25 agents, Anthropic ToS concerns | Project | Good -- Qwen3 32B dense works well |
| Qwen3 32B dense over 30B A3B | 30B A3B only had 3B active params (MoE). 32B dense = 10x more compute | Phase 2 | Transformational -- CEO 5 turns vs 25 |
| Serial execution (globalMaxConcurrentRuns=1) | Bigger model needs full VRAM. Serial turns = full attention per agent | Phase 2 | Good -- no slot contention |
| CEO/CoS split | 30B model couldn't track full org state. May be unnecessary with 32B | Project | Pending re-evaluation |
| Strangler fig pattern | Add alongside heartbeat.ts, never rewrite internals. Preserves upstream mergeability | Phase 1 | Good -- clean module boundaries |
| No new DB table for morning review | Query existing heartbeat_runs directly. Simpler, no migration risk | Phase 3 | Good -- 6-query aggregation works |
| Linear backoff (not exponential) | Serial execution = no thundering herd. Exponential would create 30+ min gaps | Phase 2 | Good -- 5min intervals appropriate |
| "global" sentinel in agent_health_state | Reuse same table for per-agent and LM Studio connection backoff | Phase 2 | Good -- elegant, no extra table |

---

## 6. Tech Debt & Deferred Items

### Known Gaps

- **CoS heartbeat Step 4 needs re-validation** -- instruction fix applied (explicit `-X POST` for checkout), but not yet re-run
- **CEO progress summary not persisted to API** -- writes as assistant text instead of POSTing as comment. Instruction fix applied (search-based issue lookup instead of placeholder ID)
- **drizzle-kit generate broken** -- upstream merge snapshot collision (0031/0038 parent conflict). Migrations must be created manually. Affects all future schema changes.

### Deferred to Future Milestones

- **Phase 4: RenAI-specific agent design** -- optimize individual agent instructions for the 7 RenAI agents to achieve product goals (LINE bot, content pipeline, coaching engine)
- **CEO/CoS reunification** -- evaluate if the 32B model handles full org-state planning without the split
- **Context compaction** -- mid-run summarization when approaching context limit. Not needed at 128K.
- **MoneyDaruma agent activation** -- paused until RenAI proves the pattern
- **Cross-company morning review** -- single view across all 3 companies
- **Automated overnight scheduling** -- cron-based heartbeat triggers

### Observations

- The `no_work` idle pre-check initially set run status to "failed" which triggered red error toasts. Fixed to use "completed" status -- UX matters even for infrastructure features.
- Company IDs in CLAUDE.md were incorrect (RenAI and ChocFin IDs were swapped). Model upgrade was initially applied to wrong company. Always verify via API, never assume.

---

## 7. Getting Started

### Run the project

```bash
cd ~/Projects/paperclip
pnpm dev              # Server + UI in watch mode
# Visit http://localhost:3100
```

### Key directories

| Path | Purpose |
|------|---------|
| `packages/adapters/lmstudio-direct/src/server/` | LM Studio adapter (context-budget.ts, loop-detector.ts, execute.ts) |
| `server/src/services/heartbeat.ts` | Heartbeat orchestration engine (~4000 lines) |
| `server/src/services/agent-health-state.ts` | Phase 2 error backoff service |
| `server/src/services/morning-review.ts` | Phase 3 morning review aggregation |
| `ui/src/pages/MorningReview.tsx` | Morning review UI page |
| `packages/db/src/schema/` | Drizzle ORM schema definitions |
| `~/Projects/renai/agents/` | RenAI agent instruction files (HEARTBEAT.md, etc.) |

### Tests

```bash
pnpm test:run                    # All tests
pnpm vitest run packages/adapters/lmstudio-direct  # Adapter tests (context-budget, loop-detector)
pnpm vitest run server           # Server tests (agent-health-state)
```

### LM Studio setup

```bash
lms load qwen3-32b --context-length 131072   # Load model with 128K context
lms ps                                        # Verify loaded
```

### Morning review

Visit `http://localhost:3100/REN/morning-review` (or `CHO`, `MON` for other companies).

### Trigger a heartbeat

```bash
pnpm paperclipai heartbeat run --agent-id <agent-id>
```

RenAI agent IDs:
- CEO: `b9ecf192-f621-4629-9778-286beeff532d`
- Chief of Staff: `f022cc6f-1fd1-41e8-89a5-185a9b507615`
- Founding Engineer: `7fb8f0be-94eb-4fa2-a92c-bd97f333f69a`
- CMO: `ccaa8135-ae46-435f-bac3-3ba02191c3cf`
- Content Writer: `6778e2d2-824c-43e1-b503-a8b74b432fac`
- Japanese QA: `39405f69-96be-4bc2-b214-e4718f42238d`
- Coaching Designer: `d1e0736f-535b-4680-97d7-58a7bf0f6be3`

---

## Stats

- **Timeline:** 2026-03-21 -> 2026-03-23 (3 days)
- **Phases:** 3/3 complete
- **Plans:** 7/7 executed
- **Commits:** 53
- **Files changed:** 324 (+97,756 / -4,011)
- **Unit tests added:** 46 (27 Phase 1 + 19 Phase 2)
- **Verification:** Phase 1 (13/13), Phase 2 (18/18), Phase 3 (9/11)
- **Contributors:** Jason Everaert + Claude Opus 4.6
