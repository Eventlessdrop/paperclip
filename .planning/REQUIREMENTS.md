# Requirements: Paperclip Overnight Reliability

**Defined:** 2026-03-21
**Core Value:** Agents reliably execute work autonomously without crashing, looping, or requiring human intervention.

## v1 Requirements

Requirements for Milestone 1: Agents Run Overnight. RenAI (7 agents on Qwen3 30B A3B, 32K context) is the test case.

### Startup Recovery

- [x] **RECV-01**: Server restart marks all orphaned "running" runs as failed with reason "server_restart"
- [x] **RECV-02**: Server restart releases issue checkouts (checkoutRunId) pointing to dead runs
- [x] **RECV-03**: Startup reap completes before first heartbeat scheduler tick

### Error Recovery

- [x] **RERR-01**: Crashed agent auto-retries after configurable backoff (default: 2 retries, 5min intervals)
- [x] **RERR-02**: Agent in error state after max retries transitions to a reviewable state (not stuck in "running")
- [x] **RERR-03**: Error backoff is per-agent (one failing agent doesn't block others)
- [x] **RERR-04**: LM Studio connection failure (ECONNREFUSED) triggers global backoff rather than 7 simultaneous error runs

### Context Management

- [x] **CTXM-01**: Pre-flight token budget check before each LM Studio API call (estimate message history + system prompt size)
- [x] **CTXM-02**: Warning logged at 28K tokens consumed
- [x] **CTXM-03**: Run aborted gracefully at 31K tokens with summary of work done (not a hard crash)
- [x] **CTXM-04**: Token estimation uses 4 chars/token heuristic (validated for Qwen3)

### Loop Detection

- [x] **LOOP-01**: Detect N consecutive turns with identical tool calls (fingerprint-based)
- [x] **LOOP-02**: Detect N consecutive turns with no issue state change (no API calls, no status updates)
- [x] **LOOP-03**: Circuit breaker kills run after detection, emits "stuck_loop" error code
- [x] **LOOP-04**: Loop-killed run is eligible for auto-retry (RERR-01) with a different seed/approach

### CEO Orchestration

- [ ] **CEOX-01**: CEO heartbeat completes planning cycle within 32K context (focused prompts, not full org-state analysis)
- [ ] **CEOX-02**: CEO heartbeat has deterministic exit contract (structured completion marker or exit tool call)
- [ ] **CEOX-03**: CEO produces reviewable goal progress summary on each heartbeat

### Chief of Staff Delegation

- [ ] **COSD-01**: Chief of Staff identifies goal gaps from current issue/goal state
- [ ] **COSD-02**: Chief of Staff creates specific actionable issues from identified gaps
- [ ] **COSD-03**: Chief of Staff assigns issues to appropriate worker agents based on role
- [ ] **COSD-04**: Chief of Staff detects idle workers and ensures they have assigned work

### Idle Agent Efficiency

- [x] **IDLE-01**: Heartbeat pre-check exits early if agent has no assigned issues and no goal gaps
- [x] **IDLE-02**: Early exit does not consume an LM Studio slot (check happens before API call)
- [x] **IDLE-03**: Idle agents log a lightweight "no_work" status (not a full run record)

### Morning Review

- [x] **MREV-01**: Morning digest summarizes all overnight agent activity (issues completed, created, errors)
- [x] **MREV-02**: Digest highlights runs needing human review (errors, stuck loops, unusual patterns)
- [x] **MREV-03**: Digest is accessible without reading individual run transcripts
- [x] **MREV-04**: Digest covers all 7 RenAI agents in a single view

## v2 Requirements

Deferred until overnight reliability is proven and validated.

### Observability

- **OBSV-01**: Error severity tagging in run list view (filter "needs review" vs routine completions)
- **OBSV-02**: Per-run token metrics (input/output tokens, turn count) in UI list view
- **OBSV-03**: Agent health dashboard (last run time, status, next scheduled, consecutive error count)

### Context Compaction

- **CPCT-01**: Mid-run context compaction when approaching 32K (summarize and continue)
- **CPCT-02**: Single-layer compaction only (never compress a summary of a summary)
- **CPCT-03**: Compacted sessions hand off cleanly to next heartbeat

### Multi-Company

- **MCMP-01**: MoneyDaruma agents activated with human-in-the-loop approval gates
- **MCMP-02**: ChocFin agents reactivated with N8N workflow backend
- **MCMP-03**: Cross-company resource allocation (LM Studio slot priority)

### Model Scaling

- **MODL-01**: Evaluate larger model (up to 50GB VRAM on M5 Max) if 30B proves insufficient
- **MODL-02**: Per-company model routing (different model sizes for different autonomy levels)

## Out of Scope

| Feature | Reason |
|---------|--------|
| Durable execution (checkpoint/replay) | Zero API cost makes full retry from scratch cheap. Weeks of complexity for marginal gain. |
| Agent-to-agent real-time messaging | Creates circular dependency risk with 30B model. Async issue-based handoffs are better for local LLM constraints. |
| External observability stack (OpenTelemetry, Langfuse) | Single operator. Run log storage + morning digest achieves the same goal at zero infra cost. |
| Human approval gates for worker actions | Defeats overnight unattended goal. Board approvals reserved for company-level decisions only. |
| Multi-machine distribution | Single MacBook constraint. Optimize single-machine execution path. |
| Real-time streaming UI | No operator watching overnight. Post-run transcript review is sufficient. |
| Upstream contributions | Personal fork, not contributing back to paperclipai/paperclip. |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| RECV-01 | Phase 1 | Complete |
| RECV-02 | Phase 1 | Complete |
| RECV-03 | Phase 1 | Complete |
| RERR-01 | Phase 2 | Complete |
| RERR-02 | Phase 2 | Complete |
| RERR-03 | Phase 2 | Complete |
| RERR-04 | Phase 2 | Complete |
| CTXM-01 | Phase 1 | Complete |
| CTXM-02 | Phase 1 | Complete |
| CTXM-03 | Phase 1 | Complete |
| CTXM-04 | Phase 1 | Complete |
| LOOP-01 | Phase 1 | Complete |
| LOOP-02 | Phase 1 | Complete |
| LOOP-03 | Phase 1 | Complete |
| LOOP-04 | Phase 1 | Complete |
| CEOX-01 | Phase 3 | Pending |
| CEOX-02 | Phase 3 | Pending |
| CEOX-03 | Phase 3 | Pending |
| COSD-01 | Phase 3 | Pending |
| COSD-02 | Phase 3 | Pending |
| COSD-03 | Phase 3 | Pending |
| COSD-04 | Phase 3 | Pending |
| IDLE-01 | Phase 1 | Complete |
| IDLE-02 | Phase 1 | Complete |
| IDLE-03 | Phase 1 | Complete |
| MREV-01 | Phase 3 | Complete |
| MREV-02 | Phase 3 | Complete |
| MREV-03 | Phase 3 | Complete |
| MREV-04 | Phase 3 | Complete |

**Coverage:**
- v1 requirements: 29 total
- Mapped to phases: 29
- Unmapped: 0

---
*Requirements defined: 2026-03-21*
*Last updated: 2026-03-21 after roadmap creation*
