# Phase 2: Platform Stability - Context

**Gathered:** 2026-03-22
**Status:** Ready for planning

<domain>
## Phase Boundary

Upgrade from Qwen3 30B A3B (24.8GB, 32K context) to a stronger model that leverages the 128GB M5 Max hardware. Adjust concurrency from 5 parallel slots to 1-2 serial slots for better per-agent quality. Build DB-backed per-agent error backoff as a safety net for overnight runs. Validate the upgrade with manual agent tests before proceeding to Phase 3 orchestration work.

</domain>

<decisions>
## Implementation Decisions

### Model upgrade
- **D-01:** Upgrade to the largest Qwen3 model that fits in ~60-70GB VRAM, leaving 50-60GB for OS, KV cache, n8n, and LM Studio overhead
- **D-02:** Primary candidate: Qwen3 235B A22B (4-bit MLX, ~50GB) -- MoE with 22B active params means fast inference despite size, 128K native context
- **D-03:** Fallback candidate: Qwen3 32B full (8-bit, ~35GB) -- not MoE, stronger per-param than 30B A3B, 128K context
- **D-04:** Model selection requires manual verification in LM Studio catalog -- check what's available, download, test tool-call formatting before committing
- **D-05:** Update all RenAI agent configs in Paperclip: model name, context window size (32K -> 128K), and any adapter-specific settings
- **D-06:** ChocFin agents can stay on Qwen3 8B (paused, low priority). MoneyDaruma agents match RenAI's model when activated.

### Concurrency configuration
- **D-07:** Drop `globalMaxConcurrentRuns` from 5 to 1 (serial heartbeat execution)
- **D-08:** LM Studio parallel slots: 1 for Paperclip agents, 1 for n8n workflows
- **D-09:** Serial execution means agents take turns -- each gets full model attention and VRAM
- **D-10:** The Phase 1 idle pre-check becomes critical -- no wasted serial turns on agents with no work
- **D-11:** Update any per-agent concurrency settings that reference the old 5-slot config

### Error backoff (RERR-01..04)
- **D-12:** New `agent_health_state` DB table tracking consecutive failures, last error time, and backoff status per agent
- **D-13:** Crashed agent auto-retries after configurable backoff (default: 2 retries, 5min intervals)
- **D-14:** After max retries, agent transitions to a reviewable "backoff" state visible in UI (not stuck as "running")
- **D-15:** Per-agent backoff -- one failing agent doesn't block others from their serial turn
- **D-16:** LM Studio ECONNREFUSED triggers global backoff -- all agents pause rather than 7 sequential error runs
- **D-17:** Manual agent restart (via UI) clears backoff state immediately (human override)
- **D-18:** This is a safety net -- with a stronger model, error backoff triggers less often, but it's still needed for overnight resilience

### Validation protocol
- **D-19:** After model switch, run 3 manual validation tests before any overnight attempt:
  1. CEO heartbeat: completes planning cycle without looping, produces goal summary
  2. CoS heartbeat: identifies a goal gap, creates an issue, assigns to correct worker
  3. Worker heartbeat: picks up assigned issue, executes work, reports completion
- **D-20:** If any validation fails, iterate on model selection or agent instructions before proceeding
- **D-21:** Only after all 3 pass: attempt 8+ hour overnight run with all 7 RenAI agents

### Claude's Discretion
- Exact Drizzle schema for `agent_health_state` table (columns, types, indexes)
- Whether backoff intervals are linear or exponential
- How to surface backoff state in the UI (badge, column, or separate view)
- Whether to add a `maxContextTokens` field to adapter config for the 128K upgrade
- Migration strategy for the schema change (Drizzle generate + migrate)

</decisions>

<specifics>
## Specific Ideas

- User previously ran Qwen3 Coder-Next 6-bit (~60GB) but dropped to 30B A3B for concurrency. With the decision to prioritize quality over concurrency, revisiting a larger model is now the right call.
- 128GB M5 Max with 40 GPU cores is severely under-utilized at 24.8GB model size
- User explicitly said "a weak model with a small context window is borderline useless for the workflows we are trying to run"
- Phase 1 guards (context budget, loop detection) were built as compensating mechanisms -- with a stronger model and 128K context, they become safety nets rather than primary defenses
- The CEO/CoS split (Phase 3 concern) may become unnecessary if a stronger model can handle full org-state planning in one heartbeat

</specifics>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Adapter configuration
- `packages/adapters/lmstudio-direct/src/server/execute.ts` -- Main execution loop, already has context budget and loop detection from Phase 1
- `packages/adapters/lmstudio-direct/src/server/prompt-builder.ts` -- System prompt construction, may need maxContextTokens adjustment

### Heartbeat and error handling
- `server/src/services/heartbeat.ts` -- `enqueueWakeup()` at line ~3077 where backoff gate should wire in, `executeRun()` where idle pre-check already runs
- `server/src/index.ts` -- Server startup where orphan reap runs (Phase 1)

### Database schema
- `packages/db/src/schema/` -- Existing schema files, new `agent_health_state` table goes here
- `packages/db/drizzle.config.ts` -- Migration generation config

### Research findings
- `.planning/research/STACK.md` -- LM Studio timeout constraints (still relevant)
- `.planning/research/FEATURES.md` -- Error recovery feature analysis
- `.planning/research/ARCHITECTURE.md` -- Strangler fig pattern for new modules

### Phase 1 context (completed)
- `.planning/phases/01-adapter-guards-and-startup-cleanup/1-CONTEXT.md` -- Decisions that Phase 2 builds on

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `context-budget.ts` (Phase 1) -- Token estimation, will need threshold updates if context window changes from 32K to 128K
- `loop-detector.ts` (Phase 1) -- Loop detection, thresholds may need tuning for a stronger model (it may legitimately retry more)
- Startup orphan reap (Phase 1) -- Already handles run cleanup on restart
- `emitEvent()` pattern in execute.ts -- Use for backoff-related events

### Established Patterns
- New service modules follow strangler fig pattern (add alongside heartbeat.ts)
- DB schema changes use Drizzle generate + migrate workflow
- Agent config stored in `adapterConfig` JSONB field (remember: PATCH replaces entire object)

### Integration Points
- `enqueueWakeup()` in heartbeat.ts -- Backoff gate checks here before scheduling
- `agent_health_state` table -- New, tracks per-agent failure history
- Agent config API -- Update model name and context window settings

</code_context>

<deferred>
## Deferred Ideas

- CEO/CoS reunification (if stronger model handles full planning cycle) -- evaluate after model upgrade validation, potentially simplifies Phase 3
- Context budget threshold update (28K/31K -> higher values for 128K context) -- quick config change after model switch confirmed
- Loop detection threshold tuning for stronger model -- may need fewer strikes before kill

</deferred>

---

*Phase: 02-platform-stability*
*Context gathered: 2026-03-22*
