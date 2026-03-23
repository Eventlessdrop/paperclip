---
phase: 05-content-pipeline
plan: 02
subsystem: agent-instructions
tags: [content-pipeline, cmo, heartbeat, editorial-calendar, issue-creation, renaI]

requires:
  - phase: 04-foundation-fixes
    provides: CoS issue template format, phase marker pattern, API usage rules

provides:
  - CMO editorial calendar execution workflow -- reads calendar, detects gaps, creates Content Writer issues
  - Duplicate prevention via GET issues search before creating new ones
  - Calendar status update (Issue Created) after issue creation to prevent re-runs
  - End-to-end pipeline coherence verified: CMO -> Content Writer -> QA -> Content Writer revision loop

affects:
  - phase-05 runtime: CMO agents now have concrete Phase 3 instructions to execute

tech-stack:
  added: []
  patterns:
    - "CMO editorial calendar execution: read calendar + SEO keywords, check duplicates, create max-2 issues per heartbeat, update calendar status"
    - "Issue description template with mandatory File path parameter so Content Writer has explicit write target"

key-files:
  created: []
  modified:
    - ~/Projects/renai/agents/cmo/HEARTBEAT.md

key-decisions:
  - "CMO creates Content Writer issues directly (not through CoS) -- CMO is the content strategy authority"
  - "Max 2 new issues per heartbeat to avoid flooding the Content Writer backlog"
  - "Calendar status updated to 'Issue Created' immediately after issue creation -- prevents duplicate issues on next heartbeat"
  - "File path pre-assigned in issue Parameters by CMO -- Content Writer must use this exact path, not invent one"

patterns-established:
  - "Editorial calendar as the source of truth for content pipeline state -- status field drives CMO behavior"
  - "Duplicate check via GET issues before POST -- query by article slug keyword, check existing todo/in_progress/in_review/done"

requirements-completed: [CMOE-01, CMOE-02, CMOE-03]

duration: 3min
completed: 2026-03-23
---

# Phase 05 Plan 02: CMO Editorial Calendar Execution Summary

**CMO HEARTBEAT.md enriched with 9-step editorial calendar execution workflow: reads calendar and SEO keywords, creates structured Content Writer issues with pre-assigned file paths, updates calendar status to prevent duplicates, and pipeline coherence verified end-to-end across all 3 agents.**

## Performance

- **Duration:** 3 min
- **Started:** 2026-03-23T04:29:19Z
- **Completed:** 2026-03-23T04:32:05Z
- **Tasks:** 2
- **Files modified:** 1

## Accomplishments

- Replaced CMO Phase 3 "coordinate with Content Writer" placeholder with a concrete 9-step editorial calendar execution workflow (CMOE-01 through CMOE-03)
- Added duplicate prevention: CMO queries existing issues before creating to avoid flooding the backlog
- Added calendar status update (`Issue Created`) immediately after issue creation -- prevents duplicate issues on next heartbeat
- Verified end-to-end pipeline coherence: CMO creates todo issues -> Content Writer finds and drafts -> submits in_review to QA -> QA approves (done) or rejects (in_progress back to CW) -- all 6 pipeline status transitions confirmed
- Removed legacy "CMO Focus Areas" section that conflicted with concrete Phase 3 steps
- Added API usage rules footer (UUIDs, X-Paperclip-Run-Id, Authorization header)

## Task Commits

Each task was committed atomically:

1. **Task 1: Enrich CMO HEARTBEAT.md -- editorial calendar execution and issue creation workflow** - `d81a82a` (feat)
2. **Task 2: Cross-agent pipeline coherence verification** - No commit required (verification-only, no issues found)

## Files Created/Modified

- `~/Projects/renai/agents/cmo/HEARTBEAT.md` - Phase 3 replaced with 9-step editorial calendar execution: read calendar, read SEO keywords, check duplicates, determine article number, create Content Writer issues (max 2/heartbeat) with full CoS-format description template, update calendar status

## Decisions Made

- CMO creates issues for Content Writer directly (not through CoS) -- content strategy is CMO's domain
- Max 2 new issues per heartbeat to avoid flooding the Content Writer queue
- Calendar status changed to "Issue Created" immediately after issue creation -- the calendar is the source of truth for pipeline state
- File path pre-assigned by CMO in issue Parameters (e.g., `content/articles/008-slug.md`) -- Content Writer uses this path verbatim, does not invent its own

## Deviations from Plan

None - plan executed exactly as written. Task 2 found no coherence issues to fix (content-writer/HEARTBEAT.md was already enriched by Plan 05-01 running in parallel before this plan's Task 2 ran).

## Issues Encountered

None. Content Writer HEARTBEAT.md was already enriched by plan 05-01 (commit `324b1b9`) before Task 2 ran the coherence check. All 9 acceptance criteria for Task 2 passed on first check.

## Known Stubs

None - all pipeline links are concrete API calls with real UUIDs and status values.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- CMO is ready to execute the editorial calendar autonomously on its next heartbeat
- All 3 content pipeline agents (CMO, Content Writer, Japanese QA) have concrete step-by-step Phase 3 instructions
- Pipeline is coherent: CMO creates -> CW drafts -> QA reviews -> approval/rejection loop all wired up
- Article numbering: next article should be 008 (007 is the highest numbered file in content/articles/)
- No blockers for content pipeline execution

---
*Phase: 05-content-pipeline*
*Completed: 2026-03-23*
