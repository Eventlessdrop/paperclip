# Phase 4: Foundation Fixes - Context

**Gathered:** 2026-03-23
**Status:** Ready for planning

<domain>
## Phase Boundary

Fix structural waste in all 7 agent instruction files, refine CEO/CoS heartbeats for reliable overnight operation, increase maxTurns to 50, and validate CEO+CoS with an 8+ hour overnight run. All work is in ~/Projects/renai/agents/ instruction files and Paperclip agent config (maxTurns via API), not platform code.

</domain>

<decisions>
## Implementation Decisions

### maxTurns increase
- **D-01:** Increase maxTurnsPerRun from 25 to 50 for all 7 RenAI agents via Paperclip API
- **D-02:** With 128K context and Phase 1 loop protection (3 identical calls, 5 no-progress turns), 50 turns is safe -- workers need headroom for multi-step workflows
- **D-03:** Update via API: `PATCH /api/agents/{id}` with `adapterConfig.maxTurnsPerRun: 50`

### Structural cleanup (all 7 agents)
- **D-04:** Remove "Mandatory First Actions" from all AGENTS.md -- the prompt builder already inlines HEARTBEAT.md, SOUL.md, TOOLS.md before execution. Telling agents to re-read these wastes 3 turns.
- **D-05:** Remove "read agents/COMPANY.md" from all TOOLS.md -- COMPANY.md is loaded by `loadPaperclipContext()` automatically
- **D-06:** Add "PHASE N COMPLETE" markers after each step in all HEARTBEAT.md files -- anchors the model's position and prevents re-reading completed steps
- **D-07:** Add a note to all AGENTS.md: "Your companion files (HEARTBEAT.md, SOUL.md, TOOLS.md) are pre-loaded into your context. Do NOT read them again."

### ROSTER.md UUID population
- **D-08:** Populate ~/Projects/renai/agents/ROSTER.md with actual agent UUIDs from `GET /api/companies/{companyId}/agents`
- **D-09:** Include agent name, UUID, role, and capabilities so CEO/CoS can reference agents by ID in API calls
- **D-10:** Format as a lookup table that CEO/CoS can scan quickly

### CEO refinement
- **D-11:** CEO HEARTBEAT.md Step 5 already fixed (search-based issue lookup for progress summary) -- verify it works on next run
- **D-12:** Add "PHASE N COMPLETE" markers to CEO HEARTBEAT.md after each of the 6 steps
- **D-13:** CEO overnight validation: 8+ hours with heartbeat routine triggering. Success = progress summaries posted as API comments, no stuck_loop or no_progress errors.

### CoS issue quality
- **D-14:** CoS HEARTBEAT.md Step 4 must create issues with structured descriptions following this template:
  ```
  ## Context
  [What goal this serves, why this work matters]

  ## Task
  [Specific work to be done]

  ## Acceptance Criteria
  - [What "done" looks like, measurable]

  ## Reference Files
  - [Relevant files the worker should read]

  ## Parameters
  - Topic: [for content]
  - Target keyword: [for SEO content]
  - Word count: [for articles]
  - File path: [for code tasks]
  ```
- **D-15:** CoS must include domain parameters relevant to the worker's role (content parameters for Content Writer, code parameters for Founding Engineer)
- **D-16:** CoS Step 4 POST method fix already applied -- include explicit `-X POST` examples
- **D-17:** CoS overnight validation: creates well-formed issues for idle workers, no 409 conflicts, no no_progress errors

### Overnight validation criteria
- **D-18:** CEO + CoS only for Phase 4 validation (workers are Phase 5-6)
- **D-19:** Duration: 8+ hours with heartbeat routines triggering on their schedule
- **D-20:** Pass criteria: CEO posts progress summaries as API comments, CoS creates at least 1 well-formed issue per run when idle workers exist, no stuck_loop/no_progress/timeout errors
- **D-21:** This is a checkpoint task -- requires manual heartbeat trigger and morning review

### Claude's Discretion
- Exact wording of the "companion files are pre-loaded" note in AGENTS.md
- ROSTER.md format (table vs list vs YAML)
- Whether to add a "## What You Do NOT Do" section to AGENTS.md for role boundaries
- Exact PHASE COMPLETE marker format (e.g. "--- PHASE 1 COMPLETE ---" vs "## PHASE 1 COMPLETE")

</decisions>

<specifics>
## Specific Ideas

- User wants maxTurns at 50 (up from 25) because "5 turns is not enough for the local model" -- the CEO did 5 turns but workers will need more for multi-step workflows
- Loop protection (Phase 1) is the safety net -- no risk of runaway at 50 turns
- 128K context means agents can handle long conversations without budget issues
- The overnight validation is CEO+CoS only -- workers get validated in Phase 5-6 after their instruction files are enriched

</specifics>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Agent instruction files (all need editing)
- `~/Projects/renai/agents/ceo/AGENTS.md` -- remove redundant file reads
- `~/Projects/renai/agents/ceo/HEARTBEAT.md` -- add PHASE COMPLETE markers, verify Step 5 fix
- `~/Projects/renai/agents/chief-of-staff/AGENTS.md` -- remove redundant file reads
- `~/Projects/renai/agents/chief-of-staff/HEARTBEAT.md` -- add issue quality template, PHASE COMPLETE markers
- `~/Projects/renai/agents/*/AGENTS.md` -- all 7 need structural cleanup (D-04, D-07)
- `~/Projects/renai/agents/*/TOOLS.md` -- all need COMPANY.md reference removed (D-05)
- `~/Projects/renai/agents/ROSTER.md` -- populate with UUIDs

### Paperclip adapter config
- Agent API: `PATCH /api/agents/{id}` for maxTurnsPerRun update
- Company agents: `GET /api/companies/0d95d5f0-4ccf-4d8f-bb92-2c409a20f264/agents` for UUID lookup

### Research findings
- `.planning/research/ARCHITECTURE.md` -- prompt builder analysis, redundant reads finding
- `.planning/research/FEATURES.md` -- CoS issue quality as root cause of worker failures
- `.planning/research/STACK.md` -- PHASE COMPLETE pattern, file size discipline
- `.planning/research/PITFALLS.md` -- specification-coordination failures (MAST taxonomy)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `buildSystemPrompt()` in prompt-builder.ts -- already inlines companion files
- `loadPaperclipContext()` -- already loads COMPANY.md and ROSTER.md
- CEO HEARTBEAT.md Step 5 fix (search-based lookup) -- already applied in Phase 3
- CoS HEARTBEAT.md Step 4 POST method fix -- already applied in Phase 3

### Established Patterns
- Agent instruction files follow 4-file structure: AGENTS.md, HEARTBEAT.md, SOUL.md, TOOLS.md
- HEARTBEAT.md is the primary execution checklist (numbered steps)
- TOOLS.md contains tool-specific instructions and examples
- SOUL.md contains personality and role identity

### Integration Points
- maxTurnsPerRun: set via `adapterConfig` in Paperclip agent API (PATCH /api/agents/{id})
- ROSTER.md: read by prompt builder and injected into agent context
- Overnight validation: trigger via heartbeat routines or manual `pnpm paperclipai heartbeat run`

</code_context>

<deferred>
## Deferred Ideas

- Worker agent instruction enrichment (Content Writer, CMO, etc.) -- Phase 5
- Founding Engineer code workflow -- Phase 6
- Context compaction for very long heartbeat sessions -- future milestone
- CEO/CoS reunification evaluation -- deferred until overnight validation proves current split works

</deferred>

---

*Phase: 04-foundation-fixes*
*Context gathered: 2026-03-23*
