---
phase: 06-code-pipeline-end-to-end-validation
plan: "01"
subsystem: agent-instructions
tags: [renai, heartbeat, coaching, founding-engineer, coaching-designer, scenarios]

# Dependency graph
requires:
  - phase: 05.5-content-pipeline-hardening
    provides: "Content Writer and QA Phase 3 step patterns (numbered steps, evidence comments, anti-loop markers)"
provides:
  - "Founding Engineer Phase 3: 9-step code execution workflow with mandatory build gate"
  - "Coaching Designer Phase 3: 10-step scenario design workflow with FE issue delegation"
  - "Coaching Designer TOOLS.md: updated to scenarios/ directory instead of direct coaching.ts editing"
affects:
  - "06-02 (issue validation): FE and CD can now receive and execute issues end-to-end"
  - "RenAI agents: all instruction files now have consistent numbered step patterns"

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Numbered step sequences in HEARTBEAT.md Phase 3 (established in Phase 05)"
    - "PHASE N COMPLETE anti-loop markers preserved in all heartbeat files"
    - "Evidence comment format: build exit code + commit hash in FE; FE issue ID in CD"
    - "Scenarios directory pattern: src/lib/coaching/scenarios/{slug}.ts instead of inline coaching.ts array"

key-files:
  created: []
  modified:
    - "~/Projects/renai/agents/founding-engineer/HEARTBEAT.md"
    - "~/Projects/renai/agents/coaching-designer/HEARTBEAT.md"
    - "~/Projects/renai/agents/coaching-designer/TOOLS.md"

key-decisions:
  - "Founding Engineer Phase 3 has mandatory pnpm build gate before any git commit -- prevents type errors reaching repo"
  - "FE test step is conditional (only if .test.ts exists for changed module) with 8 pre-existing failure list -- prevents false positives"
  - "Coaching Designer delegates to FE via issue creation (step 8) rather than calling pnpm build itself -- correct division of labor"
  - "Scenarios stored in individual src/lib/coaching/scenarios/{slug}.ts files -- Coaching Designer writes, FE integrates into coaching.ts array"
  - "goalId and projectId lookup is step 3 in CD workflow -- required before FE issue creation in step 8"

patterns-established:
  - "Phase 3 build gate pattern: pnpm build exit code 0 required before git commit (FE-specific)"
  - "Cross-agent delegation pattern: CD creates FE issue with UUID + CoS template instead of doing integration itself"
  - "Directory creation pattern: mkdir -p guard in HEARTBEAT.md for new paths (scenarios/)"
  - "Pre-existing failure warning: enumerate specific failing test files to prevent agent confusion"

requirements-completed: [FENG-01, FENG-02, FENG-03, FENG-04, CDES-01, CDES-02, CDES-03]

# Metrics
duration: 5min
completed: 2026-03-23
---

# Phase 06 Plan 01: Agent Instruction Enrichment Summary

**Founding Engineer and Coaching Designer HEARTBEAT.md Phase 3 sections rewritten with 9-step and 10-step numbered code/scenario workflows, enabling autonomous end-to-end execution without human intervention**

## Performance

- **Duration:** 5 min
- **Started:** 2026-03-23T05:57:29Z
- **Completed:** 2026-03-23T06:02:00Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments

- Founding Engineer Phase 3 rewritten with 9-step workflow: checkout, read issue, read source, make changes, mandatory pnpm build gate (step 5), conditional pnpm test with 8 pre-existing failure warning (step 6), commit only after build passes (step 7), evidence comment with exit code + commit hash (step 8), status update (step 9)
- Coaching Designer Phase 3 rewritten with 10-step workflow: checkout, read issue, goal lookup, read onboarding-flow.md, read Scenario interface, design scenario, write TypeScript file to scenarios/ with mkdir -p, create FE issue with UUID 7fb8f0be and CoS template, evidence comment, status update
- Coaching Designer TOOLS.md updated: removed "Edit coaching files directly in coaching.ts", replaced with scenarios/ directory instruction with explicit guard against direct coaching.ts modification

## Task Commits

Each task was committed atomically to the renai repo:

1. **Task 1: Enrich Founding Engineer HEARTBEAT.md Phase 3** - `0f30040` (feat)
2. **Task 2: Enrich Coaching Designer HEARTBEAT.md Phase 3 and update TOOLS.md** - `e3f5de1` (feat)

## Files Created/Modified

- `~/Projects/renai/agents/founding-engineer/HEARTBEAT.md` - Phase 3 replaced with 9-step numbered code execution workflow (build gate, test conditional, commit, evidence comment)
- `~/Projects/renai/agents/coaching-designer/HEARTBEAT.md` - Phase 3 replaced with 10-step numbered scenario design workflow (goal lookup, FE UUID delegation); Coaching Design Focus section updated to scenarios/ path
- `~/Projects/renai/agents/coaching-designer/TOOLS.md` - Direct coaching.ts edit instruction replaced with scenarios/ directory pattern

## Decisions Made

- Mandatory pnpm build gate placed at step 5 (before commit) rather than at exit -- ensures no broken code reaches the repo even if agent exits early
- 8 pre-existing test failures enumerated by specific file path -- LLM agents need explicit lists, not "some tests fail" warnings
- CD delegates to FE via issue creation rather than running pnpm build itself -- CD role is design, not code integration
- goalId lookup (step 3) placed before file writing (step 7) -- ensures FE issue creation has all required fields when it executes in step 8
- mkdir -p included inline in step 7 rather than as a prerequisite -- agent executes it just before writing the file, handles first-time case

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Both agents now have concrete, numbered Phase 3 workflows suitable for autonomous execution
- Founding Engineer can receive a code task issue, read source, modify files, verify build, run targeted tests, commit, and report evidence
- Coaching Designer can receive a scenario task issue, read onboarding-flow.md, write a TypeScript file to scenarios/, create an FE integration issue with correct UUID, and report completion
- Ready for 06-02: end-to-end validation (creating test issues and observing agent execution)
- Known constraint: FE will need a real issue to validate the workflow runs correctly on Qwen3 32B

---

## Self-Check: PASSED

Files found:
- ~/Projects/renai/agents/founding-engineer/HEARTBEAT.md: FOUND (modified with 9-step Phase 3)
- ~/Projects/renai/agents/coaching-designer/HEARTBEAT.md: FOUND (modified with 10-step Phase 3)
- ~/Projects/renai/agents/coaching-designer/TOOLS.md: FOUND (updated scenarios/ path)

Commits found:
- 0f30040: FOUND in renai repo
- e3f5de1: FOUND in renai repo

---
*Phase: 06-code-pipeline-end-to-end-validation*
*Completed: 2026-03-23*
