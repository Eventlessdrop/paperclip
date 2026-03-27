# Phase 11: Overnight Runtime Validation - Context

**Gathered:** 2026-03-27
**Status:** Ready for planning

<domain>
## Phase Boundary

Validation phase -- no new code. Deploy Phases 8-10 + 12 fixes, ensure all agents are healthy, run overnight 8+ hours, and verify the three E2EV success criteria in the morning. This closes the v2.1 milestone.

</domain>

<decisions>
## Implementation Decisions

### Pre-flight checks
- **D-01:** Before going to bed, verify all 7 RenAI agents are in `idle` status (not `error` or `paused`). Clear any error/backoff states.
- **D-02:** Verify the server is running with all Phase 8, 10, 12 code changes deployed (check git log for latest commits).
- **D-03:** Verify LM Studio is loaded with 128K context (`lms ps` should show 131072).
- **D-04:** Verify `globalMaxConcurrentRuns` is 2 (allows parallel execution).
- **D-05:** Verify working hours are disabled (`workingHoursEnabled: false`) so agents run overnight.

### Morning validation criteria
- **D-06:** E2EV-01: Check morning review for CoS activity -- did it assign at least one issue? Did at least one worker execute it?
- **D-07:** E2EV-02: Check if the CMO->Content Writer->QA pipeline produced at least one article. Query: issues with "article" or "Note.com" in title that went through todo->in_progress->done.
- **D-08:** E2EV-03: Check morning review page -- does it show meaningful activity (issue creation, status changes, file writes) for the overnight window?
- **D-09:** Also check: failure rate from Phase 12 (RELY-04 target: < 10%).

### What counts as "passing"
- **D-10:** All three E2EV criteria must pass in a SINGLE overnight run. Partial passes don't count.
- **D-11:** If any criterion fails, document why and determine if it's a platform bug (needs another phase) or an agent instruction issue (needs HEARTBEAT.md update).

### Claude's Discretion
- Whether to create a pre-flight checklist script or do it manually
- Whether to add a verification script that queries the API for the three criteria
- How to document the overnight results

</decisions>

<canonical_refs>
## Canonical References

### Morning review (where results are checked)
- `ui/src/pages/MorningReview.tsx` -- Morning review with CEO digest and agent cards
- `server/src/services/morning-review.ts` -- Morning review API

### Agent health
- `server/src/services/agent-health-state.ts` -- Backoff and health tracking
- `server/src/services/heartbeat.ts` -- Heartbeat engine

### Prior phases that must be deployed
- Phase 8: Scheduling fixes (heartbeat.ts)
- Phase 10: Observability UI (MorningReview.tsx, AgentDetail.tsx)
- Phase 12: Reliability hardening (tools.ts, execute.ts)

</canonical_refs>

<deferred>
## Deferred Ideas

None -- this is the final validation phase for v2.1.

</deferred>

---

*Phase: 11-overnight-runtime-validation*
*Context gathered: 2026-03-27*
