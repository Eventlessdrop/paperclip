---
phase: 04-foundation-fixes
plan: 02
subsystem: agent-instructions
tags: [heartbeat, renai, anti-loop, phase-markers, issue-template, cos]

requires: []
provides:
  - PHASE N COMPLETE anti-loop markers in all 7 RenAI agent HEARTBEAT.md files
  - CoS issue quality template with Context, Task, Acceptance Criteria, Reference Files, Parameters
  - Domain-specific parameter guidance for all 5 worker roles in CoS Phase 4
affects:
  - 04-03
  - 05-worker-enablement
  - CEO and CoS overnight validation runs

tech-stack:
  added: []
  patterns:
    - "Phase N headers with --- PHASE N COMPLETE --- markers as anti-loop checkpoints"
    - "Structured issue descriptions with Context/Task/Acceptance Criteria/Reference Files/Parameters"

key-files:
  created: []
  modified:
    - ~/Projects/renai/agents/ceo/HEARTBEAT.md
    - ~/Projects/renai/agents/chief-of-staff/HEARTBEAT.md
    - ~/Projects/renai/agents/cmo/HEARTBEAT.md
    - ~/Projects/renai/agents/content-writer/HEARTBEAT.md
    - ~/Projects/renai/agents/founding-engineer/HEARTBEAT.md
    - ~/Projects/renai/agents/japanese-qa/HEARTBEAT.md
    - ~/Projects/renai/agents/coaching-designer/HEARTBEAT.md

key-decisions:
  - "Phase marker format is --- PHASE N COMPLETE --- (with surrounding blank lines) for maximum clarity to LLM"
  - "Issue description template embedded in CoS Phase 4 rather than separate file -- keeps all context in one place"
  - "Reference sections (API Usage Rules, scoring rubrics, focus areas) are not phases -- no markers added to them"

patterns-established:
  - "Phase N header pattern: ## Phase N: Title"
  - "Phase end marker pattern: (blank line) --- PHASE N COMPLETE --- (blank line)"
  - "CoS issue template: Context / Task / Acceptance Criteria / Reference Files / Parameters (role-specific)"

requirements-completed:
  - STRC-04
  - COSD-01
  - COSD-02
  - COSD-03

duration: 3min
completed: 2026-03-23
---

# Phase 04 Plan 02: HEARTBEAT.md Phase Markers and CoS Issue Template Summary

**Phase N COMPLETE anti-loop markers added to all 7 RenAI HEARTBEAT.md files, and CoS Phase 4 enriched with a 5-section issue quality template including domain-specific worker parameters**

## Performance

- **Duration:** 3 min
- **Started:** 2026-03-23T03:06:42Z
- **Completed:** 2026-03-23T03:09:46Z
- **Tasks:** 2
- **Files modified:** 7

## Accomplishments

- All 7 HEARTBEAT.md files converted from "Step N" / numbered section format to "## Phase N:" headers with `--- PHASE N COMPLETE ---` markers
- CEO and CoS HEARTBEAT.md receive 6 phase markers each; all 5 worker agents receive 4 phase markers each
- CoS Phase 4 now includes a mandatory issue description template with Context, Task, Acceptance Criteria, Reference Files, and Parameters sections -- the critical fix for worker no_progress outcomes
- Domain-specific parameter guidance added for all 5 worker roles (Content Writer, Founding Engineer, CMO, Japanese QA, Coaching Designer)
- Existing CoS delegation logic preserved intact (search-first, [COS-PLANNED] tag, assignment vs creation, X-Paperclip-Run-Id header, POST/PATCH enforcement note)

## Task Commits

Each task was committed atomically in the renai repo (`/Users/jasoneveraert/Projects/renai`):

1. **Task 1: Add PHASE N COMPLETE markers to 6 HEARTBEAT.md files** - `2317b34` (feat)
2. **Task 2: Enrich CoS HEARTBEAT.md with issue quality template and phase markers** - `0ad74f8` (feat)

## Files Created/Modified

- `~/Projects/renai/agents/ceo/HEARTBEAT.md` - Step N headers renamed to Phase N, 6 PHASE COMPLETE markers added
- `~/Projects/renai/agents/chief-of-staff/HEARTBEAT.md` - Step N headers renamed to Phase N, 6 PHASE COMPLETE markers, issue description template with domain parameters in Phase 4
- `~/Projects/renai/agents/cmo/HEARTBEAT.md` - Numbered section headers renamed to Phase N, 4 PHASE COMPLETE markers
- `~/Projects/renai/agents/content-writer/HEARTBEAT.md` - Numbered section headers renamed to Phase N, 4 PHASE COMPLETE markers
- `~/Projects/renai/agents/founding-engineer/HEARTBEAT.md` - Numbered section headers renamed to Phase N, 4 PHASE COMPLETE markers
- `~/Projects/renai/agents/japanese-qa/HEARTBEAT.md` - Numbered section headers renamed to Phase N, 4 PHASE COMPLETE markers
- `~/Projects/renai/agents/coaching-designer/HEARTBEAT.md` - Numbered section headers renamed to Phase N, 4 PHASE COMPLETE markers

## Decisions Made

- Phase marker format `--- PHASE N COMPLETE ---` (with blank lines before and after) chosen as the clearest signal for the LLM to parse
- Issue description template embedded directly in CoS Phase 4 rather than as a separate reference file -- eliminates a tool call hop and keeps instructions co-located with the action they govern
- Reference sections (API Usage Rules, CMO Focus Areas, Scoring Rubric, etc.) excluded from phase markers since they are static reference material, not procedural steps

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- All 7 HEARTBEAT.md files are ready for overnight validation runs
- CoS will now create richly structured issues that give workers enough context to execute without no_progress outcomes
- Phase 04-03 (ROSTER.md UUID population) must complete before overnight CEO/CoS runs can begin
- Phase 05 worker enablement can proceed -- HEARTBEAT.md foundations are in place

---
*Phase: 04-foundation-fixes*
*Completed: 2026-03-23*
