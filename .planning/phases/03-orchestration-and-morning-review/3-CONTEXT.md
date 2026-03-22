# Phase 3: Orchestration and Morning Review - Context

**Gathered:** 2026-03-22
**Status:** Ready for planning

<domain>
## Phase Boundary

CEO and Chief of Staff heartbeats complete reliably within context limits and produce real work (goal reviews, issue creation, delegation). Jason gets a per-company morning review UI page showing all overnight agent activity in under 2 minutes. Validate the model upgrade (Qwen3 32B dense) works with existing heartbeat instructions before modifying prompts.

</domain>

<decisions>
## Implementation Decisions

### CEO/CoS validation strategy
- **D-01:** Test existing heartbeat instructions on the new 32B dense model BEFORE rewriting prompts. The CEO HEARTBEAT.md and CoS HEARTBEAT.md at ~/Projects/renai/agents/ are already well-structured -- the original problems (looping, not completing) were caused by the 3B-active MoE model, not the instructions.
- **D-02:** Run one manual CEO heartbeat and one manual CoS heartbeat as validation tasks. Check: does CEO complete all 6 steps? Does CoS find idle workers and create issues?
- **D-03:** Only modify heartbeat prompts if validation reveals specific issues with the 32B model. No preemptive rewrites.

### Exit contract (CEOX-02)
- **D-04:** The 6-step checklist structure in HEARTBEAT.md IS the exit contract. The 32B dense model is strong enough to follow explicit numbered steps without a special tool call mechanism.
- **D-05:** Add a structured `heartbeat_summary` event emitted by the adapter on clean exit (not a HEARTBEAT.md change -- an adapter-level event). This lets the morning review distinguish "completed all steps" from "hit maxTurns".
- **D-06:** maxTurns remains as a safety net (default 25), not the primary exit mechanism. A well-behaved heartbeat should exit in 10-15 turns.

### CEO heartbeat improvements (if validation fails)
- **D-07:** If the CEO loops on goal review, reduce scope: review only active goals, skip achieved/planned.
- **D-08:** If the CEO exceeds context on dashboard data, add a pre-filter: only include goals with open issues.
- **D-09:** Goal progress summary should be posted as a comment on the "Launch RenAI MVP" umbrella goal, not a standalone issue.

### CoS delegation improvements (if validation fails)
- **D-10:** If the CoS creates too many issues per heartbeat, enforce the existing "max 3 new issues per heartbeat" rule more explicitly.
- **D-11:** If the CoS assigns issues to wrong agents, add a role-capability mapping to the HEARTBEAT.md instructions.
- **D-12:** If the CoS can't find idle workers reliably, simplify the idle detection to: "agents with 0 todo or in_progress issues."

### Morning review UI
- **D-13:** New per-company page at a route like `/:companyPrefix/morning-review` in the Paperclip UI
- **D-14:** Shows all heartbeat runs from the last 24 hours, grouped by agent
- **D-15:** Each agent row shows: agent name, run count, last run status, issues completed, issues created, total turns, errors
- **D-16:** Error runs are expandable inline -- show error code, last assistant message, turn count without reading full transcripts
- **D-17:** Server-side API endpoint aggregates run data from existing heartbeat_runs and heartbeat_run_events tables -- no new `run_digests` table needed for v1
- **D-18:** Page auto-refreshes or has a refresh button for checking throughout the morning

### Claude's Discretion
- Exact React component structure for the morning review page
- Whether to use TanStack Query polling or manual refresh button
- Specific Tailwind styling for agent status cards
- Whether the `heartbeat_summary` event goes in the existing event types or gets a new one
- How to handle companies with no overnight runs (empty state)

</decisions>

<specifics>
## Specific Ideas

- User wants the morning review to be per-company -- each of the three companies (ChocFin, MoneyDaruma, RenAI) would have their own view
- "2-minute morning review" is the target -- scan all agents, spot errors, understand what happened overnight
- The CEO/CoS instructions at ~/Projects/renai/agents/ were written for the 30B A3B model. With 32B dense, they should work better out of the box.
- Phase 4 (after this milestone) will focus on RenAI-specific agent design and optimization -- keep Phase 3 focused on platform-level orchestration and the review UI

</specifics>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Agent instruction files (RenAI)
- `~/Projects/renai/agents/ceo/HEARTBEAT.md` -- CEO heartbeat checklist (6 steps)
- `~/Projects/renai/agents/chief-of-staff/HEARTBEAT.md` -- CoS heartbeat checklist (6 steps)
- `~/Projects/renai/agents/ROSTER.md` -- Agent roster and capabilities

### Heartbeat execution
- `server/src/services/heartbeat.ts` -- Main heartbeat engine, `finalizeAgentStatus`, `enqueueWakeup`, `executeRun`
- `packages/adapters/lmstudio-direct/src/server/execute.ts` -- Adapter execution loop with context budget and loop detection

### Existing UI patterns
- `ui/src/pages/` -- Existing page components (follow naming/structure patterns)
- `server/src/routes/dashboard.ts` -- Existing dashboard API endpoint
- `ui/src/lib/status-colors.ts` -- Status color mappings (includes "backoff" from Phase 2)

### Database
- `packages/db/src/schema/` -- Existing schema for heartbeat_runs, heartbeat_run_events, issues
- `server/src/services/agent-health-state.ts` -- Phase 2 backoff service (morning review should show backoff state)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- Dashboard API (`/api/companies/:companyId/dashboard`) -- already aggregates company-level stats
- `heartbeat_runs` table -- has all run data (agent, status, error code, usage, timestamps)
- `heartbeat_run_events` table -- has per-event data within runs
- TanStack Query patterns throughout the UI -- follow for the morning review page
- `StatusBadge` component -- already handles "backoff" amber status from Phase 2
- `emitEvent()` in execute.ts -- use for the heartbeat_summary event

### Established Patterns
- UI pages follow `ui/src/pages/{PageName}.tsx` naming
- Routes use React Router DOM with company prefix
- API endpoints in `server/src/routes/` with service layer in `server/src/services/`
- TanStack Query for all server state management in UI

### Integration Points
- Morning review API: new route in `server/src/routes/` querying heartbeat_runs
- Morning review UI: new page in `ui/src/pages/` with route registration
- heartbeat_summary event: emitted in `execute.ts` alongside existing result events
- Validation runs: triggered via `pnpm paperclipai heartbeat run --agent-id`

</code_context>

<deferred>
## Deferred Ideas

- Phase 4: RenAI-specific agent design -- optimize individual agent instructions, capabilities, and workflows for the 7 RenAI agents to achieve product goals (LINE bot, content pipeline, coaching engine)
- CEO/CoS reunification -- if the 32B model handles full org-state planning, the CEO/CoS split may become unnecessary. Evaluate after validation runs.
- Automated overnight scheduling -- currently manual. Future: cron-based heartbeat triggers.
- Cross-company morning review -- single view across all 3 companies. Start with per-company.

</deferred>

---

*Phase: 03-orchestration-and-morning-review*
*Context gathered: 2026-03-22*
