# Project Research Summary

**Project:** Paperclip -- Overnight Autonomous Agent Reliability
**Domain:** AI agent orchestration reliability for local LLM (unattended multi-agent operation)
**Researched:** 2026-03-21
**Confidence:** HIGH

## Executive Summary

This milestone closes the gap between "Paperclip works in demos" and "Paperclip runs 7 RenAI agents overnight without human intervention." The platform already has substantial reliability infrastructure -- orphan reaping, crash capture, HTTP retries, concurrency caps, session compaction policies -- but several critical gaps make unattended overnight operation unsafe. The three biggest risks are: (1) in-memory agent locks that evaporate on server restart, leaving runs permanently orphaned; (2) no pre-flight context token budget check, meaning agents silently degrade or crash when they hit the 32K Qwen3 window; and (3) no semantic loop detection, meaning a stuck agent burns through all 25 turns calling the same tool before anyone notices.

The recommended approach is entirely additive. The codebase's existing `heartbeat.ts` orchestrator and `lmstudio-direct/execute.ts` adapter are the right foundations -- they must not be refactored. Instead, four focused modules plug in at four well-defined hook points: a context budget guard before each run, a loop detector inside the agentic loop, a DB-backed health state service after run completion, and a run digest writer for morning review. The total change surface is approximately 5 new files plus targeted wiring in `execute.ts` and two places in `heartbeat.ts`. No new external dependencies are required for core reliability.

The implementation phases are ordered by dependency and restart risk. Phase A (loop detector + context guard wired into `execute.ts`) has zero DB migration risk and is fully reversible. Phase B (DB-backed health state with backoff) requires one migration and enables the backoff gate. Phase C (run digests + morning review UI) builds on Phase B. This ordering means the overnight stability improvements land before the observability layer, which is the right priority sequence. CEO/CoS orchestration simplification is a parallel thread that can proceed alongside Phase A/B without blocking either.

---

## Key Findings

### Recommended Stack

No new packages are required for the core reliability work. All patterns implement in existing files using Node.js, TypeScript, Drizzle ORM, and PostgreSQL already present in the platform. The only potential addition is `gpt-tokenizer` for more accurate token counting, but the 4-chars-per-token heuristic is sufficient for the safety margins in question.

The critical external constraint is LM Studio: its `contextOverflowPolicy` API parameter is broken (GitHub issue #532 -- string enum values fail validation), meaning context overflow cannot be delegated to the inference server. The per-request timeout is hard-capped at 300 seconds (GitHub issues #570, #944), meaning `timeoutSec` must be set to 280 for worker agents and 180 for planning agents. These are not bugs to wait on upstream -- they must be worked around in Paperclip.

**Core technologies:**
- Qwen3-30B-A3B-Instruct-2507 (MLX 6-bit, 32K context configured): primary inference -- already running, 2507 variant has extended context vs. original
- LM Studio 0.3.x: local inference server -- hard 300s request timeout, broken `contextOverflowPolicy`, both require in-process workarounds
- PostgreSQL via Drizzle ORM: state persistence -- `db.transaction()` is already used correctly for run state transitions, new tables extend this pattern
- Node.js 20 + TypeScript: platform runtime -- async event loop handles concurrent agent coordination without threads

### Expected Features

The feature set is defined by what the overnight operation scenario requires, not by external market research. Research cross-validated against production agentic deployments (1,200+ case ZenML study, Anthropic context engineering guidance, multi-agent reliability literature) confirms the priority ordering.

**Must have (table stakes -- Phase A/B):**
- Stale run cleanup on server restart -- one server restart currently orphans all mid-run agents permanently
- Pre-flight context token budget check -- agents silently degrade approaching 32K without this
- Semantic loop detection circuit breaker -- identical repeated tool calls consume turns with zero progress
- Global concurrent run enforcement validation -- 7 agents, 3 LM Studio slots, current per-agent caps don't prevent global overrun
- Per-agent error backoff -- crashed agents retrying at full rate thrash LM Studio slots and fill run history with noise

**Should have (Phase B/C -- once core is stable):**
- CEO planning cycle simplification -- focused 3-5 phase planning heartbeat that exits cleanly vs. monolithic 32K analysis
- Chief of Staff issue gap detection -- reliable issue creation and assignment from goal analysis
- Run list error tagging -- quick-filter for "runs needing review" vs. routine completions (reduces morning review from 10 min to 2 min)
- Idle agent no-op throttling -- agents with no work exit early without consuming an LM Studio slot

**Defer (v2+):**
- Context compaction (summary of summaries across heartbeats) -- complex, only needed when tasks exceed ~20 tool calls; prove stability first
- Morning digest report -- a digest of no-ops or crashes is not useful; build after worker reliability is proven
- Per-run token metrics in UI -- useful for debugging context bloat but not blocking overnight operation
- Agent health dashboard enhancements -- valuable for ongoing ops, not for the initial overnight test

**Explicitly not building:**
- Full durable execution (checkpoint/replay) -- local model runs are cheap; retry from scratch is simpler and equally effective
- Agent-to-agent real-time messaging -- async issue-based handoffs are better suited to 30B local LLM constraints
- OpenTelemetry / external observability stack -- single operator, run log storage achieves the same at zero infrastructure cost
- Human approval gates for worker-level decisions -- defeats the overnight unattended goal

### Architecture Approach

The architecture decision is: add alongside, do not modify `heartbeat.ts` internals. The service is ~4000 lines with 138+ type escapes and 70+ nested async functions sharing closure state. Its four natural hook points (before `executeRun`, inside the adapter loop, after `setRunStatus` to failed, at server startup) are clean insertion points for the reliability modules. Touching internals would increase upstream merge conflict surface and risk regressions in working code.

The new files map directly to the four patterns identified in research: `context-budget.ts` hooks into the pre-run gate, `loop-detector.ts` hooks into the agentic loop inside `execute.ts`, `agent-health-state.ts` hooks into run completion and wakeup enqueue, and `run-digest.ts` hooks into run finalization. One new DB table (`agent_health_state`) is required for Phase B; a second (`run_digests`) for Phase C.

**Major components:**
1. `context-budget.ts` (new) -- estimates session token count before run starts; returns `{ shouldReset, estimatedTokens, reason }`; triggers session reset via existing path in heartbeat.ts when session exceeds 24K tokens
2. `loop-detector.ts` (new) -- rolling fingerprint of last 6 tool calls; fires when same `(tool_name, first_arg_hash)` appears 3+ times; injects hard-stop system message
3. `agent-health-state.ts` (new) -- DB-backed consecutive failure counter with graduated backoff (3 fails = 5 min, 5 fails = 30 min, 8+ = 2 hours); checked in `enqueueWakeup()` before creating a run
4. `run-digest.ts` (new) -- structured post-run record (turn count, tool call summary, token count, outcome) written to `run_digests` table; queryable for morning review
5. `lmstudio-direct/execute.ts` (modify) -- wire in context budget check and loop detector at defined points inside the agentic loop
6. `heartbeat.ts` (minimal wiring only) -- add 3 call sites: `isAgentInBackoff()` in enqueueWakeup, `recordRunOutcome()` after setRunStatus, `writeRunDigest()` in finalization path

### Critical Pitfalls

1. **In-memory locks don't survive restarts** -- `startLocksByAgent` Map and `activeRunExecutions` Set are process-local. After any restart, agents mid-run become permanently orphaned in "running" DB status. Fix: call `reapOrphanedRuns({ includeRunning: true })` synchronously before `tickTimers` starts. Also: release issue `checkoutRunId` held by orphaned runs before marking them failed, or the next agent gets a 409 on pickup.

2. **Context window fills silently, model quality degrades without indication** -- Qwen3 30B system prompt already consumes 4K-8K tokens before the first turn. A CEO heartbeat reviewing 10 issues and 5 goals can reach 20K+ tokens by turn 10. At 28K+ tokens the model produces shorter, more repetitive output and is more likely to hallucinate success. LM Studio's `contextOverflowPolicy` fix is broken. Prevention: pre-turn estimate at `JSON.stringify(messages).length / 4`; break at 28K with a clean handoff.

3. **CEO/coordinator agent loops with no exit contract** -- Without an explicit "HEARTBEAT COMPLETE" contract, a 30B planning agent continues looping through phases it already completed, re-calling the same API endpoints. Runs hit `maxTurns` (25) rather than completing on their own. Fix: define a hard 3-5 phase checklist, set `maxTurns=15` for CEO/CoS, enforce the loop detector.

4. **Qwen3 30B tool call format unreliability** -- Qwen3 30B A3B frequently omits the opening `<tool_call>` tag after producing textual content, especially in the non-Coder variant. LM Studio's Coder chat template has the worst format issues. The existing fallback parser handles some cases. Prevention: verify the correct chat template is selected in LM Studio; keep `suppressThinking: true` (`/no_think`) to reduce textual preambles; set temperature 0.3-0.5 for tool-heavy agents.

5. **Silent task fabrication -- agent claims success without evidence** -- LLMs trained to be helpful will report task completion even when the underlying work failed silently. An issue patched to "done" with no file write or API write in the transcript is suspect. The `safeParseArgs` fallback returns `{}` on empty args, meaning some tool calls execute with no args and succeed (doing nothing), which the model treats as completion. Prevention: require a verification step in heartbeat procedure; audit runs where status changed to "done" without substantive tool output.

---

## Implications for Roadmap

Based on combined research, three implementation phases are recommended. The ordering is driven by dependency constraints (loop detection has no DB requirement; health state requires a migration; morning review requires health state data for context) and restart risk (Phase A is fully reversible, Phase B/C are additive).

### Phase A: Adapter-Level Reliability (no DB changes required)

**Rationale:** Loop detection and context budget enforcement are pure adapter concerns -- they live entirely inside `lmstudio-direct/execute.ts` and new modules with no DB dependency. This phase can be implemented, tested, and rolled back without touching any DB migration. It addresses the two most common overnight failure modes (context overflow crash, identical-tool loop) with minimal blast radius. This is the right first phase because it produces tangible improvement -- fewer crashed/stuck runs -- before the more invasive health state work in Phase B.

**Delivers:** Agents stop running past their context limit. Agents break their own loops after 3 repeated tool calls. Error codes are structured and actionable for triage. Timeout values are calibrated to Qwen3 30B actual generation speed.

**Addresses:** Pre-flight context size check (P1), loop detection circuit breaker (P1), global concurrent run validation (P1)

**Avoids:** Context window fills silently (Pitfall 3), CEO/coordinator agent loops (Pitfall 2), Qwen3 tool call format unreliability (Pitfall 4)

**Research flag:** No research-phase needed -- all patterns are well-documented in `execute.ts` itself and STACK.md has working TypeScript implementations for both.

### Phase B: Platform-Level Stability (requires DB migration)

**Rationale:** Once adapter-level guards are in place, the next layer is platform-level state correctness: startup cleanup so orphaned runs don't block agents, per-agent backoff so error-looping agents stop consuming slots, and issue checkout release so a dead run doesn't lock a task forever. This phase requires a new `agent_health_state` table and wiring in `heartbeat.ts`. It addresses the remaining P1 features that depend on cross-restart state.

**Delivers:** Server restarts no longer orphan agents. Error-looping agents back off automatically with graduated delays. Issues held by dead runs are released on startup. Global concurrency is correctly enforced across all 7 RenAI agents.

**Addresses:** Stale run cleanup on server restart (P1), per-agent error backoff (P1), in-memory start lock persistence (P1), concurrent issue checkout conflict prevention (Pitfall 6)

**Avoids:** In-memory locks don't survive restarts (Pitfall 1), orphaned runs blocking issue checkouts (Pitfall 7), concurrent agents conflict on the same issue (Pitfall 6)

**Research flag:** No research-phase needed -- architecture is clear from ARCHITECTURE.md, DB schema pattern follows existing `agent_runtime_state` table.

### Phase C: CEO/CoS Orchestration and Morning Observability

**Rationale:** With the platform stable enough for overnight runs, Phase C improves the quality of what agents accomplish and the quality of morning review. CEO planning simplification and CoS issue gap detection address the highest-complexity P2 features -- they require prompt engineering and validation against Qwen3 30B behavior, not just code changes. The run digest system gives Jason a 2-minute morning review instead of reading 40+ transcripts. This phase is placed third because a digest of broken overnight runs is not useful -- the runs need to mostly succeed before the digest is worth building.

**Delivers:** CEO heartbeat completes in <15 turns without looping. CoS reliably identifies goal gaps and creates actionable issues. Morning review page shows all overnight runs with error tags, turn counts, token counts, and tool call summaries filtered by time range.

**Addresses:** CEO planning cycle simplification (P2), CoS issue gap detection (P2), run list error tagging (P2), idle agent no-op throttling (P2), run digest for morning review (P3)

**Avoids:** Silent task fabrication (Pitfall 5), CEO/coordinator agent loops (Pitfall 2 -- reinforced at the prompt layer)

**Research flag:** CEO/CoS prompt engineering needs a short `/gsd:research-phase` -- specifically around structured heartbeat completion contracts and the CEO/CoS separation pattern for Qwen3 30B. The platform code is clear; the prompt design has less documentation to draw from.

### Phase Ordering Rationale

- Phase A before Phase B: loop detection and context guards work without any DB state; safer to ship first and observe behavior before adding the migration
- Phase B before Phase C: health state data (consecutive failures, backoff windows) adds useful context to run digests; building the digest query without health state produces an incomplete picture
- CEO/CoS work in Phase C: depends on Phase A/B being stable enough that the CEO can actually complete heartbeats reliably (context guard and loop detector reduce noise in CEO runs)
- Anti-features defer correctly: compaction, multi-machine distribution, real-time streaming are all explicitly excluded as over-engineering for the single-MacBook local-LLM scenario

### Research Flags

Phases likely needing deeper research during planning:
- **Phase C (CEO/CoS prompt design):** The platform code is clear but the prompt engineering for structured heartbeat completion contracts with Qwen3 30B 30B has sparse documentation. Needs validation against actual model behavior before committing to a specific format.

Phases with standard patterns (skip research-phase):
- **Phase A:** All patterns are implemented-as-pseudocode in STACK.md. Direct to implementation.
- **Phase B:** DB schema follows existing Drizzle patterns in the codebase. Hook points are documented in ARCHITECTURE.md with exact function signatures.

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | Core stack is existing codebase -- no choices to make. LM Studio timeout and context overflow bugs verified against bug tracker. Token estimation heuristic well-established. |
| Features | HIGH | Derived from direct codebase gap analysis + cross-validated against ZenML 1,200-deployment study, Anthropic context engineering guidance, and nibzard agentic handbook. Priority ordering has strong multi-source consensus. |
| Architecture | HIGH | Based on direct read of `heartbeat.ts` (3964 lines), `execute.ts`, `pid-tracker.ts`, and DB schema. Integration points are exact, not speculative. Anti-patterns documented from codebase structure. |
| Pitfalls | HIGH | 6 of 7 pitfalls are grounded in specific code line references. External sources (ZenML, Galileo, Qwen3 GitHub issues) independently confirm the categories. |

**Overall confidence:** HIGH

### Gaps to Address

- **Qwen3 30B tool call temperature sensitivity:** Research recommends temperature 0.3-0.5 for tool-heavy agents, but the current LM Studio adapter does not expose per-agent temperature in `adapterConfig`. Verify whether LM Studio server temperature can be set per-request or only globally in the server config. If per-request: wire it through `adapterConfig`. If global: set 0.4 as the LM Studio server default and document the constraint.

- **Working hours gate verification:** PITFALLS.md flags that `workingHoursEnabled` must be verified before the first overnight run -- specifically that the gate stops ticking at 06:00 and resumes at the correct time. This is a pre-flight check, not an implementation gap.

- **LM Studio chat template for Qwen3-30B-A3B-Instruct-2507:** Must be manually verified in LM Studio UI before overnight runs. The 2507 variant is not the same as Qwen3-Coder-30B. If the wrong template is selected, tool call format errors will be pervasive regardless of what Paperclip does.

- **CEO exit contract format:** Phase C requires deciding whether the exit contract is a structured `run_command` API call (e.g., `POST /api/heartbeat-complete`) or a text pattern in `lastAssistantText`. The former is more robust but requires an API endpoint. Validate with a manual CEO run before committing to format.

---

## Sources

### Primary (HIGH confidence)
- Codebase analysis: `server/src/services/heartbeat.ts` (3964 lines) -- orphan reaping, concurrency, session management
- Codebase analysis: `packages/adapters/lmstudio-direct/src/server/execute.ts` -- agentic loop, retry logic, malformed counter
- Codebase analysis: `packages/adapters/lmstudio-direct/src/server/prompt-builder.ts` -- system prompt assembly, context sections
- Codebase analysis: `packages/db/src/schema/` -- existing table patterns for new schema design
- [LM Studio context overflow policy bug #532](https://github.com/lmstudio-ai/lmstudio-bug-tracker/issues/532) -- broken `contextOverflowPolicy` API param
- [LM Studio 300s timeout issue #944](https://github.com/lmstudio-ai/lmstudio-bug-tracker/issues/944) -- confirmed hard request timeout
- [Qwen3-30B-A3B-Instruct-2507 model card](https://huggingface.co/Qwen/Qwen3-30B-A3B-Instruct-2507) -- native context and config guidance
- [Anthropic: Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) -- context as finite resource, just-in-time loading
- [Qwen3 Coder 30B tool call format issue #825 -- LM Studio](https://github.com/lmstudio-ai/lmstudio-bug-tracker/issues/825) -- XML format mismatch
- [Unreliable native function calling Qwen3 Coder 30B -- QwenLM #475](https://github.com/QwenLM/Qwen3-Coder/issues/475) -- training-level missing `<tool_call>` tag

### Secondary (MEDIUM confidence)
- [ZenML: The Agent Deployment Gap](https://www.zenml.io/blog/the-agent-deployment-gap-why-your-llm-loop-isnt-production-ready-and-what-to-do-about-it) -- state persistence across restarts most common production gap
- [ZenML: What 1,200 Production Deployments Reveal](https://www.zenml.io/blog/what-1200-production-deployments-reveal-about-llmops-in-2025) -- observability is most-cited success factor
- [Multi-agent system reliability patterns -- getmaxim.ai](https://www.getmaxim.ai/articles/multi-agent-system-reliability-failure-patterns-root-causes-and-production-validation-strategies/) -- failure categories and isolation
- [LLM tool-calling infinite loop failure mode -- Medium, Jan 2026](https://medium.com/@komalbaparmar007/llm-tool-calling-in-production-rate-limits-retries-and-the-infinite-loop-failure-mode-you-must-2a1e2a1e84c8) -- identical repeated tool calls as loop definition
- [Google ADK context compaction docs](https://google.github.io/adk-docs/context/compaction/) -- sliding window compaction pattern
- [nibzard: The Agentic AI Handbook](https://www.nibzard.com/agentic-handbook) -- loop prevention as most common production failure mode
- [Galileo: Why multi-agent LLM systems fail](https://galileo.ai/blog/multi-agent-llm-systems-fail) -- state management, cross-check between executor and reporter
- [Amp: handoff vs. compaction](https://tessl.io/blog/amp-retires-compaction-for-a-cleaner-handoff-in-the-coding-agent-context-race/) -- why recursive summaries degrade

### Tertiary (LOW confidence)
- [Factory.ai: The Context Window Problem](https://factory.ai/news/context-window-problem) -- performance degrades before limit, not at it (single source, unverified)
- [AI agents horror stories -- $47,000 loop](https://techstartups.com/2025/11/14/ai-agents-horror-stories-how-a-47000-failure-exposed-the-hype-and-hidden-risks-of-multi-agent-systems/) -- mutual agent communication loop for 11 days (illustrative, not prescriptive)

---
*Research completed: 2026-03-21*
*Ready for roadmap: yes*
