---
phase: 05-content-pipeline
plan: "01"
subsystem: agent-instructions
tags: [heartbeat, japanese-qa, content-writer, renai, content-pipeline]

# Dependency graph
requires:
  - phase: 04-foundation-fixes
    provides: Phase N COMPLETE markers, CoS issue template, agent UUIDs in ROSTER.md
provides:
  - Japanese QA Phase 2 in_review discovery fix (JPQA-01)
  - Japanese QA 10-category scoring workflow with approve/reject decision branch (JPQA-02, JPQA-03, JPQA-04)
  - Content Writer draft/revision cycle detection via QA rejection comments (CNTW-04)
  - Content Writer 4 mandatory reference reads before writing (CNTW-02)
  - Content Writer article creation at explicit file paths via write_file (CNTW-01)
  - Content Writer QA submission via in_review + QA UUID reassignment (CNTW-03)
  - End-to-end content review loop: Writer -> QA -> Writer (revision) -> QA -> done
affects: [05-content-pipeline, agent-execution, japanese-qa, content-writer]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Step-by-step Phase 3 workflow with numbered steps (CoS gold standard format)"
    - "Cross-agent handoff via status transitions + UUID reassignment"
    - "in_review as QA-owned status -- Content Writer never queries it in Phase 2"
    - "Verdict: REJECT comment marker for revision cycle detection"
    - "Structured 10-category QA scoring table with per-category line citations"

key-files:
  created: []
  modified:
    - ~/Projects/renai/agents/japanese-qa/HEARTBEAT.md
    - ~/Projects/renai/agents/content-writer/HEARTBEAT.md

key-decisions:
  - "QA Phase 2 queries in_review -- the missing status was a discovery gap preventing QA from ever finding submitted articles"
  - "Content Writer Phase 2 excludes in_review -- these belong exclusively to QA during review cycle"
  - "10-category qa-japanese-llm-patterns.md rubric replaces old 4-dimension rubric -- the old rubric (Naturalness/Cultural/Helpfulness/Tone) was too vague to produce actionable rejection feedback"
  - "Glossary enforcement integrated into category 6 (Katakana Buzzwords) rather than a separate step -- avoids double-counting and keeps scoring coherent"
  - "APPROVE threshold: overall >= 80 AND no single category below 5 -- prevents narrow high scores masking critical failures"
  - "Content Types and Standards section removed from Content Writer -- duplicated brand-guidelines.md content and would diverge over time"

patterns-established:
  - "Pattern 1: Agent handoff via PATCH status + assigneeAgentId -- both directions documented in receiving agent's Phase 2 and Phase 3"
  - "Pattern 2: Revision cycle detection via GET /api/issues/{id}/comments + Verdict: REJECT marker -- avoids creating duplicate files"
  - "Pattern 3: Issue Parameters section contains File path -- agents use the path from the issue, never invent their own"

requirements-completed: [JPQA-01, JPQA-02, JPQA-03, JPQA-04, CNTW-01, CNTW-02, CNTW-03, CNTW-04]

# Metrics
duration: 2min
completed: 2026-03-23
---

# Phase 5 Plan 1: Content Pipeline Agent Instructions Summary

**Content review pipeline wired end-to-end: QA discovers in_review articles via fixed Phase 2 status query, scores with 10-category qa-japanese-llm-patterns.md rubric, and routes to done or back to Content Writer; Content Writer detects revision cycles via QA rejection comments and submits to QA with in_review status transition.**

## Performance

- **Duration:** 2 min
- **Started:** 2026-03-23T04:29:17Z
- **Completed:** 2026-03-23T04:31:17Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- Fixed the critical QA discovery gap: `in_review` added to Japanese QA Phase 2 status query filter so submitted articles are found on the next heartbeat
- Replaced both agents' vague Phase 3 placeholders with concrete numbered-step workflows matching CoS gold standard specificity
- Established the complete content review loop: Content Writer submits via `in_review` + QA UUID reassignment; QA scores and either approves (`done`) or rejects (`in_progress` + Content Writer UUID reassignment); Content Writer detects rejection via `Verdict: REJECT` in comments

## Task Commits

Each task was committed atomically in the renai repo (`~/Projects/renai`):

1. **Task 1: Enrich Japanese QA HEARTBEAT.md with in_review discovery and 10-category scoring workflow** - `939c539` (feat)
2. **Task 2: Enrich Content Writer HEARTBEAT.md with draft/revision workflow and QA submission** - `324b1b9` (feat)

## Files Created/Modified

- `~/Projects/renai/agents/japanese-qa/HEARTBEAT.md` - Phase 2 in_review fix; Phase 3 replaced with 6-step review workflow: checkout, read article, read 3 reference files, score all 10 categories in structured table, glossary enforcement in category 6, approve/reject decision branch with UUID reassignment
- `~/Projects/renai/agents/content-writer/HEARTBEAT.md` - Phase 3 replaced with 5-step workflow: checkout, revision detection via comments, 4 mandatory reference reads, write/revise article via write_file at issue-specified path, QA submission via in_review + QA UUID reassignment; removed Content Types and Standards and Content Pipeline sections

## Decisions Made

- Old 4-dimension QA rubric (Naturalness/Cultural appropriateness/Helpfulness/Tone) replaced with the 10-category qa-japanese-llm-patterns.md categories -- the old rubric produced scores without actionable line-level feedback; the 10-category table forces citation of specific violations
- Glossary enforcement is integrated into category 6 (Katakana Buzzwords) scoring -- enforcing it as a separate step would create redundant evaluation work and the glossary banned terms overlap directly with that category
- APPROVE threshold set at overall score >= 80 AND no single category below 5 -- prevents an agent gaming a high average while having a critical individual failure
- Content Writer "When Nothing Assigned" bullet 1 ("Review existing drafts in in_review") removed -- this was Pitfall 6 from research: Content Writer touching in_review issues while QA owns them causes status conflicts

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Content review pipeline is instruction-complete. Both agents can execute end-to-end: CoS creates issue -> Content Writer drafts -> submits to QA -> QA scores -> approves or rejects with feedback -> Content Writer revises.
- Blocker from STATE.md remains: NOTE_EMAIL/NOTE_PASSWORD/NOTE_USER_ID env var injection for publish-note.py is unverified. Publishing is intentionally excluded from this workflow (guardrail in Content Writer Phase 3).
- Phase 05-02 (CMO content calendar) can proceed independently.

---

## Self-Check: PASSED

Files verified to exist:
- ~/Projects/renai/agents/japanese-qa/HEARTBEAT.md: FOUND
- ~/Projects/renai/agents/content-writer/HEARTBEAT.md: FOUND

Commits verified:
- 939c539: FOUND
- 324b1b9: FOUND

---
*Phase: 05-content-pipeline*
*Completed: 2026-03-23*
