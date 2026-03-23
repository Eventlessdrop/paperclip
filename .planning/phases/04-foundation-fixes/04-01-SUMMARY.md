---
phase: 04-foundation-fixes
plan: 01
subsystem: agent-instructions
tags: [renai, agents, roster, heartbeat, lmstudio]

# Dependency graph
requires: []
provides:
  - ROSTER.md with 7 agent UUIDs enabling CEO/CoS to reference agents by ID in API calls
  - All 7 AGENTS.md files state companion files are pre-loaded (no redundant reads)
  - All 7 TOOLS.md files stripped of COMPANY.md and ROSTER.md read instructions
affects: [04-02, 04-03, agent-heartbeat-execution, cos-issue-creation]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Companion Files block replaces Mandatory First Actions in all AGENTS.md"
    - "ROSTER.md as single source of truth for agent UUIDs with scannable table format"

key-files:
  created: []
  modified:
    - ~/Projects/renai/agents/ROSTER.md
    - ~/Projects/renai/agents/ceo/AGENTS.md
    - ~/Projects/renai/agents/chief-of-staff/AGENTS.md
    - ~/Projects/renai/agents/cmo/AGENTS.md
    - ~/Projects/renai/agents/content-writer/AGENTS.md
    - ~/Projects/renai/agents/founding-engineer/AGENTS.md
    - ~/Projects/renai/agents/japanese-qa/AGENTS.md
    - ~/Projects/renai/agents/coaching-designer/AGENTS.md
    - ~/Projects/renai/agents/ceo/TOOLS.md
    - ~/Projects/renai/agents/chief-of-staff/TOOLS.md
    - ~/Projects/renai/agents/cmo/TOOLS.md
    - ~/Projects/renai/agents/content-writer/TOOLS.md
    - ~/Projects/renai/agents/founding-engineer/TOOLS.md
    - ~/Projects/renai/agents/japanese-qa/TOOLS.md
    - ~/Projects/renai/agents/coaching-designer/TOOLS.md

key-decisions:
  - "CoS AGENTS.md @ reference lines preserved -- removing them introduces unknown risk with Pattern 2 deduplication"
  - "UUID table format chosen over list -- scannable for CEO/CoS API call construction"
  - "Companion Files block placed where Mandatory First Actions was -- same position, same purpose, no extra scrolling"

patterns-established:
  - "AGENTS.md companion files note: platform pre-loads HEARTBEAT/SOUL/TOOLS, agents must not re-read them"
  - "TOOLS.md has no file-read instructions -- platform inlines COMPANY.md and ROSTER.md via loadPaperclipContext"
  - "ROSTER.md UUID table is the canonical source for agent IDs used in API calls"

requirements-completed: [STRC-01, STRC-02, STRC-03]

# Metrics
duration: 2min
completed: 2026-03-23
---

# Phase 04 Plan 01: Foundation Fixes - Agent Structure Summary

**ROSTER.md populated with all 7 agent UUIDs in scannable table, and all 14 instruction files stripped of redundant companion-file read instructions that wasted 3+ turns per heartbeat**

## Performance

- **Duration:** 2 min
- **Started:** 2026-03-23T03:06:48Z
- **Completed:** 2026-03-23T03:08:48Z
- **Tasks:** 2
- **Files modified:** 15 (1 ROSTER.md + 7 AGENTS.md + 7 TOOLS.md)

## Accomplishments

- ROSTER.md rewritten with UUID, role, track, reports-to, and capabilities columns for all 7 RenAI agents
- All 7 AGENTS.md files now state companion files are pre-loaded via the platform -- no redundant file reads
- All 7 TOOLS.md files stripped of COMPANY.md and ROSTER.md read instructions -- platform inlines both automatically
- Chief of Staff special case handled: @ reference lines preserved while gaining the Companion Files note

## Task Commits

Each task was committed atomically:

1. **Task 1: Populate ROSTER.md with agent UUIDs** - `842c7ac` (feat)
2. **Task 2: Remove redundant file-read instructions from all AGENTS.md and TOOLS.md** - `bb85208` (feat)

## Files Created/Modified

- `~/Projects/renai/agents/ROSTER.md` - UUID table with role, track, reports-to, capabilities columns; Tracks and Usage sections
- `~/Projects/renai/agents/ceo/AGENTS.md` - Replaced Mandatory First Actions with Companion Files block
- `~/Projects/renai/agents/chief-of-staff/AGENTS.md` - Added Companion Files block after intro paragraph; preserved @ lines
- `~/Projects/renai/agents/cmo/AGENTS.md` - Replaced Mandatory First Actions with Companion Files block
- `~/Projects/renai/agents/content-writer/AGENTS.md` - Replaced Mandatory First Actions with Companion Files block
- `~/Projects/renai/agents/founding-engineer/AGENTS.md` - Replaced Mandatory First Actions with Companion Files block
- `~/Projects/renai/agents/japanese-qa/AGENTS.md` - Replaced Mandatory First Actions with Companion Files block
- `~/Projects/renai/agents/coaching-designer/AGENTS.md` - Replaced Mandatory First Actions with Companion Files block
- `~/Projects/renai/agents/ceo/TOOLS.md` - Removed Read COMPANY.md and Read ROSTER.md lines
- `~/Projects/renai/agents/chief-of-staff/TOOLS.md` - Removed Read COMPANY.md line
- `~/Projects/renai/agents/cmo/TOOLS.md` - Removed Read COMPANY.md and Read ROSTER.md lines
- `~/Projects/renai/agents/content-writer/TOOLS.md` - Removed Read COMPANY.md line
- `~/Projects/renai/agents/founding-engineer/TOOLS.md` - Removed Read COMPANY.md line
- `~/Projects/renai/agents/japanese-qa/TOOLS.md` - Removed Read COMPANY.md line
- `~/Projects/renai/agents/coaching-designer/TOOLS.md` - Removed Read COMPANY.md line

## Decisions Made

- CoS AGENTS.md @ reference lines were preserved as-is. The plan notes these are handled via Pattern 2 in the prompt builder and deduplicated via a Set -- removing them is unnecessary risk for no benefit.
- The Companion Files block was placed in the same position as Mandatory First Actions to maintain the same reading order for agents.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- ROSTER.md UUID table is ready for CEO and CoS to use in API calls
- All agents will now start heartbeats without wasting turns re-reading already-inlined files
- Plan 04-02 (HEARTBEAT.md fixes) can now proceed -- those files reference the same agents
- Plan 04-03 (CoS issue creation rules) can reference agents by UUID from ROSTER.md

---
*Phase: 04-foundation-fixes*
*Completed: 2026-03-23*
