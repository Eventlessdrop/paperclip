# Feature Research

**Domain:** AI agent orchestration reliability -- overnight autonomous operation
**Researched:** 2026-03-21
**Confidence:** HIGH (codebase analysis + cross-verified external sources)

---

## Context

This research answers a specific milestone question: what does the Paperclip platform need to run 7 RenAI agents overnight unattended on a local Qwen3 30B A3B model with a 32K context window and 5 concurrent slots?

The platform already exists. Many reliability primitives are already shipped (see Validated in PROJECT.md). This research identifies the delta -- what gaps remain between "works in demos" and "runs 8 hours without human intervention."

---

## Feature Landscape

### Table Stakes (Agents crash or stall without these)

Features where absence causes the overnight run to fail silently, hang, or require manual recovery.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Agent error recovery with auto-retry | A crashed agent that stays in "error" state blocks its queue permanently. Overnight = unrecoverable without this. | MEDIUM | Platform has crash capture (try/catch + errorCode). Missing: automatic retry after configurable backoff. Agent stays in error state until manual reset. Known gap from PROJECT.md. |
| Per-agent turn budget (maxTurnsPerRun) | 32K context fills in ~15-20 tool calls on Qwen3 30B. An agent that runs past budget hits a context overflow mid-loop, producing garbled output or a hard crash. | LOW | `maxTurnsPerRun` config exists in lmstudio-direct execute.ts (line 207, default 25). Gap: no warning event when approaching limit, no graceful handoff at limit. |
| Context token budget awareness | Without context tracking, agents sail past 32K and the model either truncates input silently (losing system prompt) or returns a hard error. Either is unrecoverable without restart. | MEDIUM | Token count is tracked per-turn (totalInputTokens, totalOutputTokens). Gap: no pre-flight check that current message history size + system prompt fits within 32K before calling LM Studio. |
| Deadlock/loop detection and circuit breaker | A stuck agent consumes an LM Studio slot indefinitely. With only 3 slots for Paperclip, one hung agent starves the other 6. | MEDIUM | Current code has `consecutiveMalformed` counter (3 strikes -> system nudge). Gap: no semantic loop detection (repeated identical tool calls), no circuit breaker that kills a run after N repeated no-progress turns. |
| In-memory start lock persistence across restart | Server restart clears `startLocksByAgent` Map (line 68 in heartbeat.ts). An agent mid-run at restart time becomes orphaned -- the run record stays "running" forever, blocking new runs for that agent. | MEDIUM | Known issue from PROJECT.md. The fix is a DB-backed lock or a startup sweep that marks stale "running" runs as failed. |
| Heartbeat scheduler restart safety | If the server crashes and restarts, scheduled heartbeats must resume. Stale runs in "running" state must be detected and cleaned up, otherwise agents never wake again. | MEDIUM | Related to start-lock issue. Needs a startup cleanup job that transitions old "running" runs to "failed" with reason "server_restart". |
| LM Studio connection failure handling | If LM Studio is unavailable (model unloaded, server restart), all 7 agents will fail simultaneously with ECONNREFUSED. The platform should back off and retry rather than generating 7 error runs at once. | MEDIUM | `fetchWithRetry` handles transient 5xx errors (3 retries, exponential backoff). Gap: no global health check before dispatching concurrent runs when LM Studio is unreachable. |
| Concurrent run slot enforcement | 5 LM Studio slots total (3 for Paperclip, 2 for n8n). Exceeding this causes LM Studio to queue or reject requests, causing timeout errors that look like crashes. | LOW | `globalMaxConcurrentRuns` config exists. Gap: verify it's being enforced globally across all agents, not per-agent. A system with 7 agents each configured for 1 concurrent run will correctly limit per-agent but could still spike to 7 concurrent globally. |
| Run transcript storage with error tagging | Morning review is the primary oversight mechanism for overnight runs. If run logs don't capture error context, crashes are undiagnosable. | LOW | Log storage exists (logStore, logRef, logBytes). `emitEvent` with `type: "result", subtype: "error_crash"` is present. Gap: no error severity tagging in list view, no easy way to filter "runs that need review" vs routine completions. |

### Differentiators (Improve quality of autonomous operation, not blocking)

Features that make the overnight session more productive and reduce morning debugging time, but don't prevent the session from running.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Morning digest report | A single human-readable summary of what all 7 agents did overnight -- issues completed, issues created, errors encountered -- eliminates the need to open 7 individual run transcripts. | MEDIUM | No equivalent currently. Would be a scheduled heartbeat for a "reporter" agent or a server-side cron that queries recent run summaries and formats a digest. Can be implemented as a CEO task rather than platform feature. |
| Context compaction at threshold | Instead of failing when approaching 32K, the agent summarizes conversation history into a compact handoff and continues in a fresh message window. This allows multi-turn work sessions that span more than ~15 tool calls. | HIGH | Session compaction infrastructure exists (resolveSessionCompactionPolicy, hasSessionCompactionThresholds in heartbeat.ts). Gap: the lmstudio_direct adapter doesn't implement the compaction logic -- it would need to detect approaching limit, call a summarize pass, then reinitialize messages. |
| Idle agent behavior (no-op heartbeat throttling) | Agents with nothing to do (no assigned issues, no pending goals) should skip their heartbeat or throttle to a longer interval rather than waking, doing nothing, and consuming a context slot. | LOW | Proactive orchestration exists (local/jason extension). Gap: agents with nothing to do still wake on schedule. Need a quick "is there work?" pre-check that exits early without consuming an LM Studio slot. |
| CEO planning simplification | The CEO heartbeat currently tries to do goal review + progress analysis + gap detection + delegation in one 32K context run. This regularly fails or loops on Qwen3 30B. Splitting into smaller, focused planning steps increases completion rate. | HIGH | This is the primary active requirement from PROJECT.md. The CEO/CoS split decision was made but not yet validated. Research from Anthropic context engineering confirms sub-agent architectures with focused context windows outperform monolithic agents on complex reasoning tasks. |
| Chief of Staff issue creation from goal gaps | CoS reads goal status, identifies gaps, creates specific actionable issues and assigns them to the right worker agent. Without this, workers sit idle even when strategic gaps exist. | HIGH | Existing but unreliable (per PROJECT.md active requirements). Core mechanism is in place; the reliability gap is that Qwen3 30B hallucinates issue assignments or creates circular dependencies. |
| Per-run resource metrics in list view | Showing input tokens, output tokens, and turn count per run in the UI lets the operator quickly spot context bloat without reading full transcripts. | LOW | usageJson exists on heartbeatRuns. Needs surfacing in the list view columns. |
| Agent status health dashboard | At-a-glance view of all 7 agents: last run time, last run status, next scheduled run, consecutive error count. Replaces the need to manually check each agent's history. | MEDIUM | Dashboard route exists. Gap: no per-agent "consecutive errors" counter or "last successful run" column for quick health assessment. |
| Structured issue completion reporting | When a worker agent marks an issue done, it should write a brief completion note (what was done, files changed, outcome). This creates a reviewable audit trail without requiring full transcript analysis. | LOW | Issue comments system exists. Workers can post comments via API. Gap: this is a HEARTBEAT.md convention, not a platform feature. Can be addressed in agent instructions rather than platform code. |

### Anti-Features (Explicitly not building for this milestone)

| Anti-Feature | Why Requested | Why Problematic | Alternative |
|--------------|---------------|-----------------|-------------|
| Full durable execution (checkpoint/replay) | Production agentic systems (Restate, LangGraph) use this for crash recovery -- resume from last step rather than restart. | 30B local model doesn't benefit: each step is cheap (zero API cost), and replaying a partial LLM conversation produces different results anyway (non-deterministic). Implementation complexity is weeks of work for marginal gain. | Auto-retry the full run from scratch. Cheap locally. |
| Agent-to-agent real-time messaging | Multi-agent coordination protocols (A2A, MCP) enable agents to call each other directly. Eliminates latency in orchestration chains. | Creates circular dependency risk with a 30B model. If CEO calls CoS which calls a worker which reports back to CEO, context grows across all three in ways that are hard to debug. Current heartbeat-based async model is better suited to local LLM constraints. | Async issue-based handoffs (create issue, next heartbeat picks it up). Proven pattern. |
| OpenTelemetry / external observability stack | Arize, Langfuse, etc. provide agent tracing dashboards with semantic search, token budgets, drift detection. | Jason is the only operator. External observability infrastructure (dashboards, data pipelines, retention policies) is overhead for a 7-agent local system. Morning review of run logs achieves the same goal at zero infra cost. | Run log storage + morning digest. Already in place or low-complexity to add. |
| Human approval gates for every agent action | Enterprise agentic platforms require approvals for high-impact actions. RenAI is a "fully autonomous" test case. | Defeats the overnight unattended goal. Every approval gate is a synchronous human dependency that blocks progress until morning. | Reserve board approvals for company-level decisions (budget over X, public messaging). Worker-level code and content decisions should not require gates. |
| Multi-machine distribution | Run agents across multiple machines for scale. | Single MacBook is the constraint. Distributed deployment introduces network partitions, shared LM Studio endpoints, and coordination complexity that doesn't apply here. | Optimize the single-machine execution path. |
| Real-time streaming UI for agent runs | Watch agent thinking in real-time as it runs. | Overnight runs have no operator watching. Real-time streaming adds WebSocket connection management complexity for zero benefit during unattended operation. | Post-run transcript review. Run events are already stored in logRef. |

---

## Feature Dependencies

```
[Agent error recovery with auto-retry]
    └──requires──> [Stale run cleanup on restart]
                       └──requires──> [DB-backed run state (already exists)]

[Context compaction at threshold]
    └──requires──> [Context token budget awareness]
                       └──requires──> [Turn-level token tracking (already exists)]

[CEO planning simplification]
    └──enhances──> [Chief of Staff issue creation]
                       └──enhances──> [Worker agent issue execution]

[Morning digest report]
    └──requires──> [Run transcript storage with error tagging]
                       └──requires──> [Log storage (already exists)]

[Idle agent no-op throttling]
    └──enhances──> [Concurrent run slot enforcement]
    (fewer wakes = more slots available for agents with real work)

[Context compaction] ──conflicts──> [Session resume across heartbeats]
    (compaction resets message history; resumed sessions need to resume from compact summary, not raw messages)
```

### Dependency Notes

- **Auto-retry requires stale run cleanup:** If the server restarts and "running" runs are never marked failed, the auto-retry trigger (seeing a run in "failed" state) never fires. Stale run cleanup must ship first.
- **Context compaction requires token awareness:** You can't compact at the right threshold unless you know the current message history token count before the next LM Studio call.
- **CEO simplification enhances CoS reliability:** A CEO that completes its planning cycle reliably produces better goal gap analysis for the CoS to act on. These two features compose -- neither is strictly blocked by the other, but they reinforce.
- **Idle throttling enhances slot enforcement:** With 7 agents and 3 slots, an idle agent doing a no-op heartbeat wastes a slot for ~5-10 seconds. At high heartbeat frequency, this reduces throughput for agents with actual work.

---

## MVP Definition (this milestone)

### Must Ship (Required for overnight unattended operation)

- [ ] Stale run cleanup on server restart -- marks orphaned "running" runs as failed so agents can be retried. Without this, one server restart orphans all mid-run agents permanently.
- [ ] Auto-retry on crash/error -- crashed agents should auto-retry after backoff (suggest: 2 retries, 5min intervals) rather than staying in error state until morning.
- [ ] Pre-flight context size check -- before each LM Studio API call, estimate message history token count. If approaching 32K (suggest: warn at 28K, abort at 31K with graceful summary), avoid sending a request that will fail or corrupt the model's input.
- [ ] Loop detection circuit breaker -- detect N consecutive turns with no issue state change (no API calls, no issue status updates, same tool calls). Break the loop, emit a "stuck" error, allow retry.
- [ ] Global concurrent run enforcement validation -- confirm `globalMaxConcurrentRuns=3` actually caps across all 7 agents, not per-agent. One line of config verification but critical for slot management.

### Add Once Core is Stable

- [ ] CEO planning cycle simplification -- focused planning prompts that complete reliably within 32K rather than attempting full org-state analysis in one pass.
- [ ] Chief of Staff issue gap detection -- reliable issue creation and assignment from goal analysis.
- [ ] Run list error tagging -- quick-filter for "runs needing review" in the morning. Reduces time from 10+ minutes (read all transcripts) to 2 minutes (filter errors, read summaries).
- [ ] Idle agent no-op throttling -- exit heartbeat early if no work is assigned and no goal gaps are detected. Reduces LM Studio slot contention.

### Future Consideration (After overnight reliability is proven)

- [ ] Context compaction -- complex to implement correctly, and only needed when individual tasks exceed ~20 tool calls. Prove overnight stability first, then extend task complexity.
- [ ] Morning digest report -- valuable once agents are reliably completing work. A digest of no-op or crashed runs isn't useful. Build this after worker reliability is proven.
- [ ] Per-run token metrics in list view -- useful for debugging context bloat but not blocking.
- [ ] Agent health dashboard enhancements -- nice for ongoing operations, not for initial overnight test.

---

## Feature Prioritization Matrix

| Feature | Operator Value | Implementation Cost | Priority |
|---------|---------------|---------------------|----------|
| Stale run cleanup on restart | HIGH | LOW | P1 |
| Auto-retry on crash/error | HIGH | LOW | P1 |
| Pre-flight context size check | HIGH | LOW | P1 |
| Loop detection circuit breaker | HIGH | MEDIUM | P1 |
| Global concurrent run validation | HIGH | LOW | P1 |
| CEO planning simplification | HIGH | HIGH | P2 |
| CoS issue gap detection | HIGH | HIGH | P2 |
| Run list error tagging | MEDIUM | LOW | P2 |
| Idle agent no-op throttling | MEDIUM | LOW | P2 |
| Context compaction | MEDIUM | HIGH | P3 |
| Morning digest report | MEDIUM | MEDIUM | P3 |
| Per-run token metrics in UI | LOW | LOW | P3 |
| Agent health dashboard | LOW | MEDIUM | P3 |

**Priority key:**
- P1: Must have for overnight milestone
- P2: Add once P1 features are working, within this milestone
- P3: Future milestone

---

## What the Ecosystem Validates

External research confirms the priority ordering above. Key findings from production agentic deployments (2025-2026):

**Observability is the single most-cited success factor** for production agentic systems (Arize, IBM, ZenML analyses). For Paperclip's single-operator case, this reduces to run transcript quality and error tagging -- not a full observability stack.

**State persistence and recovery** is cited universally as a prerequisite for overnight operation. The specific pattern (Restate checkpoint/replay, LangGraph state machines, Dust.tt PostgreSQL audit log) varies by platform, but the principle is the same: a crash must not leave the system in an unrecoverable state. For Paperclip, this means cleaning up stale "running" runs on restart.

**Context management** at the 32K level is well-documented as a reliability cliff. Databricks found model correctness degrades sharply at the token limit. Anthropic's own research recommends proactive compaction, curated tool sets, and just-in-time retrieval. The pre-flight size check addresses the immediate crash risk; compaction addresses longer-term task completion depth.

**Loop prevention** is identified in multiple sources (nibzard agentic handbook, ZenML production cases) as one of the most common production failure modes. Semantic deadlock detection (monitoring similarity between consecutive outputs) is the recommended approach. For Qwen3 30B, a simpler proxy -- N turns without API state change -- is sufficient and easier to implement.

---

## Sources

- Codebase analysis: `/Users/jasoneveraert/Projects/paperclip/packages/adapters/lmstudio-direct/src/server/execute.ts`
- Codebase analysis: `/Users/jasoneveraert/Projects/paperclip/server/src/services/heartbeat.ts`
- Codebase analysis: `/Users/jasoneveraert/Projects/paperclip/.planning/PROJECT.md`
- [Anthropic: Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) -- HIGH confidence
- [ZenML: The Agent Deployment Gap](https://www.zenml.io/blog/the-agent-deployment-gap-why-your-llm-loop-isnt-production-ready-and-what-to-do-about-it) -- MEDIUM confidence
- [Restate: Durable AI Loops](https://www.restate.dev/blog/durable-ai-loops-fault-tolerance-across-frameworks-and-without-handcuffs) -- MEDIUM confidence
- [nibzard: The Agentic AI Handbook](https://www.nibzard.com/agentic-handbook) -- MEDIUM confidence
- [ZenML: What 1,200 Production Deployments Reveal](https://www.zenml.io/blog/what-1200-production-deployments-reveal-about-llmops-in-2025) -- MEDIUM confidence
- [Arize: Agent Observability](https://arize.com/ai-agents/agent-observability/) -- MEDIUM confidence
- [Factory.ai: The Context Window Problem](https://factory.ai/news/context-window-problem) -- LOW confidence (single source)

---

*Feature research for: AI agent orchestration reliability (overnight autonomous operation)*
*Researched: 2026-03-21*
