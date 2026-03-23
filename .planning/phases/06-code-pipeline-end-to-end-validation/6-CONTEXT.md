# Phase 6: Code Pipeline + End-to-End Validation - Context

**Gathered:** 2026-03-23
**Status:** Ready for planning

<domain>
## Phase Boundary

Enable Founding Engineer and Coaching Designer for code work in ~/Projects/renai/. Then validate the full 7-agent system overnight: CoS assigns work, Content Writer drafts, QA reviews and publishes to Note.com, Founding Engineer writes code, morning review shows real activity. All instruction file work in ~/Projects/renai/agents/.

</domain>

<decisions>
## Implementation Decisions

### Founding Engineer workflow
- **D-01:** Founding Engineer works in ~/Projects/renai/src/ (Next.js 15 app with app router)
- **D-02:** After any code change, MUST run `pnpm build` as a hard verification gate -- paste exit code in issue comment as evidence
- **D-03:** After verified changes, commit with descriptive message using `run_command` with `git add` + `git commit`
- **D-04:** Run `pnpm test` when test files exist for modified components
- **D-05:** HEARTBEAT.md Phase 3 needs concrete steps: read issue -> checkout -> read relevant source files -> make changes -> build -> test -> commit -> comment with evidence -> update status

### Coaching Designer workflow
- **D-06:** Coaching Designer creates conversation flow files as TypeScript interfaces at `src/lib/coaching/scenarios/`
- **D-07:** References `~/Projects/renai/agents/coaching-designer/onboarding-flow.md` for scenario structure
- **D-08:** Submits design artifacts by creating issues for Founding Engineer (not committing code directly)
- **D-09:** HEARTBEAT.md Phase 3 needs steps: read issue -> checkout -> design scenario -> write TypeScript file -> create Founding Engineer issue for implementation review -> comment -> update status

### End-to-end overnight validation
- **D-10:** Full 7-agent overnight run (8+ hours) with all agents active
- **D-11:** Pass criteria:
  - CEO posts progress summaries as API comments
  - CoS creates well-formed issues for idle workers
  - CMO creates Content Writer issues from editorial calendar
  - Content Writer drafts at least one article
  - Japanese QA reviews and publishes to Note.com (or rejects with feedback)
  - Founding Engineer executes at least one code task with build verification
  - Morning review shows real activity across agents
- **D-12:** This is a checkpoint task -- requires manual trigger and morning review
- **D-13:** If any agent fails, document the failure mode for future iteration

### Claude's Discretion
- Exact git commit message format for Founding Engineer
- Whether Coaching Designer TypeScript files need to compile (run tsc check)
- How to handle merge conflicts if Founding Engineer and other agents commit to the same repo
- Whether to run overnight validation with all agents from the start or staged (CEO/CoS first, then workers)

</decisions>

<specifics>
## Specific Ideas

- The RenAI Next.js app has: app router, components, lib, pages directories
- Coaching Designer's onboarding-flow.md defines the 5 scenario slots and conversation structure
- Serial execution (globalMaxConcurrentRuns=1) means no merge conflicts between agents
- Phase 5.5 hardens the content pipeline first -- Phase 6 validates the complete system including content publishing to Note.com

</specifics>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Agent instruction files
- `~/Projects/renai/agents/founding-engineer/HEARTBEAT.md` -- needs Phase 3 enrichment
- `~/Projects/renai/agents/coaching-designer/HEARTBEAT.md` -- needs Phase 3 enrichment
- `~/Projects/renai/agents/coaching-designer/onboarding-flow.md` -- scenario structure reference

### RenAI codebase
- `~/Projects/renai/src/` -- Next.js 15 app directory
- `~/Projects/renai/package.json` -- build/test scripts

### Prior phase artifacts
- `.planning/phases/05.5-content-pipeline-hardening/5.5-CONTEXT.md` -- content pipeline hardening (must be complete before E2E)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- Phase 4 structural cleanup already done for all HEARTBEAT.md files
- Phase 5 content pipeline is wired (CMO -> Writer -> QA)
- Phase 5.5 adds publishing, Chinese detection, outline-from-calendar

### Established Patterns
- All HEARTBEAT.md files have PHASE COMPLETE markers
- Issue-based coordination via status transitions
- Agent UUIDs in ROSTER.md

### Integration Points
- Founding Engineer: workspace access to ~/Projects/renai/ (already configured in adapterConfig.cwd)
- Coaching Designer: creates issues for Founding Engineer (cross-agent delegation)
- Overnight validation: all agents triggered via heartbeat routines

</code_context>

<deferred>
## Deferred Ideas

- Vercel deployment pipeline for Founding Engineer
- Automated testing infrastructure (currently manual pnpm test)
- LINE bot integration testing
- X/Twitter publishing via n8n

</deferred>

---

*Phase: 06-code-pipeline-end-to-end-validation*
*Context gathered: 2026-03-23*
