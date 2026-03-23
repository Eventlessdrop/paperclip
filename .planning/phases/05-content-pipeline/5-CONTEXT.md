# Phase 5: Content Pipeline - Context

**Gathered:** 2026-03-23
**Status:** Ready for planning

<domain>
## Phase Boundary

Enable the content pipeline: Japanese QA gate, Content Writer production workflow, and CMO editorial calendar execution. Content flows from editorial calendar (CMO creates issues) to draft (Content Writer writes article files) to review (Japanese QA approves/rejects) to done. All work is HEARTBEAT.md instruction enrichment in ~/Projects/renai/agents/.

</domain>

<decisions>
## Implementation Decisions

### Content Writer workflow
- **D-01:** Content Writer creates article files at `content/articles/NNN-slug.md` following the existing naming pattern (001-matching-is-the-beginning.md, 002-love-practice.md, etc.)
- **D-02:** Before writing, Content Writer MUST read 4 reference files in this order: brand-guidelines.md, glossary.md, qa-japanese-llm-patterns.md, seo-keywords.md
- **D-03:** Article structure follows existing format: Japanese title, emotional hook opening, structured sections with headers, LINE CTA at end
- **D-04:** After writing the file via `write_file`, Content Writer sets issue to `in_review` and reassigns to Japanese QA agent (UUID `39405f69-96be-4bc2-b214-e4718f42238d`)
- **D-05:** Content Writer handles revision cycles: when assigned an `in_progress` issue that has QA rejection comments, it reads the rejection feedback, revises the article file, and resubmits for QA
- **D-06:** Publishing via publish-note.py is deferred (v2 requirement ADVN-02) -- Content Writer only creates/revises article files for now
- **D-07:** Content Writer HEARTBEAT.md needs a concrete Phase 3 (Work) section with: read references -> determine next article number -> write file -> update issue status

### Japanese QA review workflow
- **D-08:** Japanese QA discovers pending reviews by checking its own assigned issues with `in_review` status: `GET /api/companies/{companyId}/issues?assigneeAgentId=39405f69-96be-4bc2-b214-e4718f42238d&status=in_review`
- **D-09:** QA reads the article file referenced in the issue description (from CoS/CMO-created issue's Reference Files section)
- **D-10:** QA scores using the qa-japanese-llm-patterns.md rubric (10 categories) and posts structured feedback as an issue comment with:
  - Score per category (1-10)
  - Cited quotes for any violations
  - Overall verdict: APPROVE or REJECT
- **D-11:** On APPROVE: QA sets issue to `done` with approval comment
- **D-12:** On REJECT: QA sets issue to `in_progress`, reassigns to Content Writer (`6778e2d2-824c-43e1-b503-a8b74b432fac`), posts specific revision requests
- **D-13:** QA also checks content against glossary.md for terminology enforcement (e.g., approved vs unapproved Japanese terms)

### CMO editorial calendar execution
- **D-14:** CMO reads `content/editorial-calendar.md` each heartbeat to identify planned but not-yet-drafted articles
- **D-15:** CMO creates Content Writer issues directly (not through CoS) -- CMO is the content strategy authority
- **D-16:** Issue descriptions follow the CoS template format (Context, Task, Acceptance Criteria, Reference Files, Parameters) with content-specific parameters: topic, target keyword, word count, editorial calendar week reference
- **D-17:** CMO also checks status of existing content issues and can update the editorial calendar status markers
- **D-18:** CMO reads seo-keywords.md to align content planning with SEO strategy

### Pipeline status transitions
- **D-19:** The pipeline uses Paperclip issue status transitions as coordination:
  - `todo` -> Content Writer picks up
  - `in_progress` -> Content Writer is drafting
  - `in_review` -> Submitted to Japanese QA (reassigned to QA agent)
  - `done` -> QA approved
  - `in_progress` (after review) -> QA rejected, back to Content Writer for revision
- **D-20:** No new Paperclip platform code needed -- `in_review` status already exists and agent reassignment via API works

### Claude's Discretion
- Exact format of the QA scoring comment (table vs list vs prose)
- Whether CMO should also create X/Twitter content issues or just Note.com articles
- How Content Writer determines the next article number (scan existing files vs hardcode in issue)
- Whether to add a "revision count" tracker in issue comments

</decisions>

<specifics>
## Specific Ideas

- 10+ articles already exist in content/articles/ with established naming and format patterns
- Editorial calendar is detailed with specific weeks, articles, target keywords, word counts, and status markers
- publish-note.py exists but requires NOTE_EMAIL/PASSWORD env vars -- defer actual publishing to v2
- qa-japanese-llm-patterns.md has 10 scoring categories -- QA should reference specific categories in feedback
- Brand voice test from brand-guidelines.md: "Would a 25-year-old guy in Tokyo send this to his friend?"

</specifics>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Content domain assets
- `~/Projects/renai/content/brand-guidelines.md` -- voice, tone, content rules, brand voice test
- `~/Projects/renai/content/qa-japanese-llm-patterns.md` -- 10-category LLM-ism detection scoring rubric
- `~/Projects/renai/content/glossary.md` -- approved Japanese terminology
- `~/Projects/renai/content/seo-keywords.md` -- target keywords for SEO
- `~/Projects/renai/content/editorial-calendar.md` -- monthly content plan with articles, keywords, statuses
- `~/Projects/renai/content/articles/` -- existing articles (naming pattern, format reference)

### Agent instruction files (to be enriched)
- `~/Projects/renai/agents/content-writer/HEARTBEAT.md` -- needs Phase 3 (Work) enrichment
- `~/Projects/renai/agents/japanese-qa/HEARTBEAT.md` -- needs review discovery and feedback workflow
- `~/Projects/renai/agents/cmo/HEARTBEAT.md` -- needs editorial calendar execution workflow

### Publishing infrastructure
- `~/Projects/renai/scripts/publish-note.py` -- Note.com publisher (deferred to v2, but reference for future)

### Paperclip API
- `PATCH /api/issues/{id}` with `assigneeAgentId` for handoffs between agents
- Issue status values: `todo`, `in_progress`, `in_review`, `done`, `blocked`

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- Phase 4 CoS issue template -- CMO should follow same format when creating Content Writer issues
- PHASE COMPLETE markers -- already in all HEARTBEAT.md files from Phase 4
- ROSTER.md with UUIDs -- agents can reference each other by UUID for reassignment

### Established Patterns
- Agent instruction files: 4-file structure, HEARTBEAT.md is the execution checklist
- Issue-based coordination: agents communicate through issue status transitions and comments
- File operations: `write_file` tool for creating article files, `read_file` for reading references

### Integration Points
- Content Writer -> Japanese QA: issue reassignment + status change to `in_review`
- Japanese QA -> Content Writer: issue reassignment + status change to `in_progress` (rejection) or `done` (approval)
- CMO -> Content Writer: issue creation with editorial calendar parameters
- All agents reference content/ directory for domain assets

</code_context>

<deferred>
## Deferred Ideas

- Auto-publishing to Note.com via publish-note.py (v2 ADVN-02 -- requires env var setup)
- X/Twitter content creation and posting via n8n (v2 ADVN-01)
- CMO performance tracking (article metrics, SEO rankings)
- Content Writer learning from QA feedback patterns (agent learnings system)

</deferred>

---

*Phase: 05-content-pipeline*
*Context gathered: 2026-03-23*
