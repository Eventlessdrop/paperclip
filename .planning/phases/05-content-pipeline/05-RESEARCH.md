# Phase 5: Content Pipeline - Research

**Researched:** 2026-03-23
**Domain:** RenAI agent instruction file enrichment -- content pipeline coordination
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Content Writer workflow**
- D-01: Content Writer creates article files at `content/articles/NNN-slug.md` following the existing naming pattern (001-matching-is-the-beginning.md, 002-love-practice.md, etc.)
- D-02: Before writing, Content Writer MUST read 4 reference files in this order: brand-guidelines.md, glossary.md, qa-japanese-llm-patterns.md, seo-keywords.md
- D-03: Article structure follows existing format: Japanese title, emotional hook opening, structured sections with headers, LINE CTA at end
- D-04: After writing the file via `write_file`, Content Writer sets issue to `in_review` and reassigns to Japanese QA agent (UUID `39405f69-96be-4bc2-b214-e4718f42238d`)
- D-05: Content Writer handles revision cycles: when assigned an `in_progress` issue that has QA rejection comments, it reads the rejection feedback, revises the article file, and resubmits for QA
- D-06: Publishing via publish-note.py is deferred (v2 requirement ADVN-02) -- Content Writer only creates/revises article files for now
- D-07: Content Writer HEARTBEAT.md needs a concrete Phase 3 (Work) section with: read references -> determine next article number -> write file -> update issue status

**Japanese QA review workflow**
- D-08: Japanese QA discovers pending reviews by checking its own assigned issues with `in_review` status: `GET /api/companies/{companyId}/issues?assigneeAgentId=39405f69-96be-4bc2-b214-e4718f42238d&status=in_review`
- D-09: QA reads the article file referenced in the issue description (from CoS/CMO-created issue's Reference Files section)
- D-10: QA scores using the qa-japanese-llm-patterns.md rubric (10 categories) and posts structured feedback as an issue comment with score per category (1-10), cited quotes for violations, overall verdict: APPROVE or REJECT
- D-11: On APPROVE: QA sets issue to `done` with approval comment
- D-12: On REJECT: QA sets issue to `in_progress`, reassigns to Content Writer (`6778e2d2-824c-43e1-b503-a8b74b432fac`), posts specific revision requests
- D-13: QA also checks content against glossary.md for terminology enforcement (e.g., approved vs unapproved Japanese terms)

**CMO editorial calendar execution**
- D-14: CMO reads `content/editorial-calendar.md` each heartbeat to identify planned but not-yet-drafted articles
- D-15: CMO creates Content Writer issues directly (not through CoS) -- CMO is the content strategy authority
- D-16: Issue descriptions follow the CoS template format (Context, Task, Acceptance Criteria, Reference Files, Parameters) with content-specific parameters: topic, target keyword, word count, editorial calendar week reference
- D-17: CMO also checks status of existing content issues and can update the editorial calendar status markers
- D-18: CMO reads seo-keywords.md to align content planning with SEO strategy

**Pipeline status transitions**
- D-19: todo -> Content Writer picks up; in_progress -> Content Writer is drafting; in_review -> Submitted to Japanese QA (reassigned to QA agent); done -> QA approved; in_progress (after review) -> QA rejected, back to Content Writer for revision
- D-20: No new Paperclip platform code needed -- `in_review` status already exists and agent reassignment via API works

### Claude's Discretion
- Exact format of the QA scoring comment (table vs list vs prose)
- Whether CMO should also create X/Twitter content issues or just Note.com articles
- How Content Writer determines the next article number (scan existing files vs hardcode in issue)
- Whether to add a "revision count" tracker in issue comments

### Deferred Ideas (OUT OF SCOPE)
- Auto-publishing to Note.com via publish-note.py (v2 ADVN-02 -- requires env var setup)
- X/Twitter content creation and posting via n8n (v2 ADVN-01)
- CMO performance tracking (article metrics, SEO rankings)
- Content Writer learning from QA feedback patterns (agent learnings system)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| JPQA-01 | Japanese QA discovers pending reviews by querying issues in `in_review` status assigned to QA agent | Verified: `in_review` is a real status in ISSUE_STATUSES constant. API query pattern confirmed from CoS HEARTBEAT.md. QA UUID is `39405f69-96be-4bc2-b214-e4718f42238d` from ROSTER.md. |
| JPQA-02 | Japanese QA produces structured feedback using the qa-japanese-llm-patterns.md scoring rubric with cited quotes | qa-japanese-llm-patterns.md has 10 named categories. Current QA HEARTBEAT.md has a simpler 4-dimension rubric -- needs replacement with the 10-category rubric from the file. |
| JPQA-03 | Japanese QA approves (sets issue to `done` with approval comment) or rejects (sets to `in_progress` with specific revision requests) | `done` and `in_progress` both confirmed in ISSUE_STATUSES. Reassignment via PATCH /api/issues/{id} with assigneeAgentId confirmed from CoS patterns. |
| JPQA-04 | Japanese QA checks content against glossary.md for terminology enforcement | glossary.md exists at ~/Projects/renai/content/glossary.md. Specific forbidden terms (e.g., コミュニケーションスキル, モチベーション, フィードバック) are in qa-japanese-llm-patterns.md section 6 and glossary.md. |
| CNTW-01 | Content Writer creates article files at explicit paths (`content/articles/NNN-slug.md`) using write_file tool | 14 files exist in content/articles/. Naming pattern: NNN-slug.md (padded 3 digits). Next number is 008. Both numbered (001-007) and unnumbered files exist -- Content Writer should follow the numbered pattern for new work. |
| CNTW-02 | Content Writer follows brand-guidelines.md voice and tone for all output | brand-guidelines.md is fully documented with Voice/Tone tables, Content Rules, Brand Voice Test, and a "Never" list including em dashes. Article format is established in 001/002 examples. |
| CNTW-03 | Content Writer submits completed drafts for QA by setting issue status to `in_review` and reassigning to Japanese QA agent | Status transition verified. QA agent UUID confirmed: `39405f69-96be-4bc2-b214-e4718f42238d`. PATCH body: `{"status": "in_review", "assigneeAgentId": "39405f69-96be-4bc2-b214-e4718f42238d"}`. |
| CNTW-04 | Content Writer incorporates QA feedback on rejected articles (reads rejection comments, revises, resubmits) | Revision cycle: QA sets status back to `in_progress` and reassigns to Content Writer (`6778e2d2-824c-43e1-b503-a8b74b432fac`). Content Writer detects this by checking Phase 2 query (in_progress issues assigned to it). |
| CMOE-01 | CMO reads editorial calendar and creates Content Writer issues with topic, keyword, word count, and deadline | editorial-calendar.md has 8 planned articles (weeks 1-4) with Target Keywords, Target Length (1500-2000 words), Structure, and Status. Most articles show "Drafting" status -- CMO needs to detect which have no corresponding Paperclip issue. |
| CMOE-02 | CMO tracks published vs planned content and updates calendar status | editorial-calendar.md has a Content Calendar Table with Status column (Published, Awaiting QA, Drafting). CMO can read this file and update status markers using write_file. |
| CMOE-03 | CMO executes SEO keyword strategy from seo-keywords.md in content planning | seo-keywords.md documents 7 priority keywords with search volumes, competition levels, content ideas, and male-specific angles. CMO should embed the target keyword from seo-keywords.md into each Content Writer issue's Parameters section. |
</phase_requirements>

## Summary

Phase 5 is entirely about enriching three HEARTBEAT.md instruction files in `~/Projects/renai/agents/` to enable an end-to-end content pipeline. No Paperclip platform code changes are required. The pipeline uses Paperclip's existing issue status transitions (`todo` -> `in_progress` -> `in_review` -> `done`) and agent reassignment API as its coordination mechanism.

The three files to enrich are all currently thin skeletons. Content Writer's Phase 3 has placeholder instructions with no concrete file path or status-transition steps. Japanese QA's Phase 3 tells the agent to "review content" but provides no discovery mechanism (how to find `in_review` issues) and uses a simpler 4-dimension rubric rather than the 10-category qa-japanese-llm-patterns.md rubric. CMO's Phase 3 says "coordinate with Content Writer" with no calendar-reading or issue-creation steps.

All three agents have the correct Phase 1/2/4 scaffolding from Phase 4. The work is targeted enrichment of Phase 3 in each file, plus adjustments to Phase 2 for QA (which needs to query `in_review` status, not just `todo` and `in_progress`).

**Primary recommendation:** For each agent, treat Phase 3 as a complete replacement -- write concrete, step-by-step instructions with actual API calls, file paths, and decision branches. The CoS HEARTBEAT.md from Phase 4 is the gold standard for specificity level.

## Standard Stack

### Core

| Asset | Location | Purpose | Status |
|-------|----------|---------|--------|
| Content Writer HEARTBEAT.md | `~/Projects/renai/agents/content-writer/HEARTBEAT.md` | Primary execution checklist for content production | Exists, Phase 3 is placeholder |
| Japanese QA HEARTBEAT.md | `~/Projects/renai/agents/japanese-qa/HEARTBEAT.md` | Primary execution checklist for content review | Exists, Phase 2 and Phase 3 are incomplete |
| CMO HEARTBEAT.md | `~/Projects/renai/agents/cmo/HEARTBEAT.md` | Primary execution checklist for editorial calendar execution | Exists, Phase 3 is placeholder |

### Domain Assets (READ-ONLY reference for agents)

| Asset | Location | Contents |
|-------|----------|---------|
| brand-guidelines.md | `~/Projects/renai/content/brand-guidelines.md` | Voice/tone, content rules, brand voice test, never list |
| qa-japanese-llm-patterns.md | `~/Projects/renai/content/qa-japanese-llm-patterns.md` | 10 LLM-ism detection categories with examples and fixes |
| glossary.md | `~/Projects/renai/content/glossary.md` | Approved Japanese terminology, banned katakana terms |
| seo-keywords.md | `~/Projects/renai/content/seo-keywords.md` | 7 target keywords, search volumes, male-specific content angles |
| editorial-calendar.md | `~/Projects/renai/content/editorial-calendar.md` | 8 planned articles (weeks 1-4) with keywords, word counts, statuses |
| articles/ | `~/Projects/renai/content/articles/` | 14 existing articles as format reference |

### Agent UUIDs (from ROSTER.md)

| Agent | UUID |
|-------|------|
| Content Writer | `6778e2d2-824c-43e1-b503-a8b74b432fac` |
| Japanese QA | `39405f69-96be-4bc2-b214-e4718f42238d` |
| CMO | `ccaa8135-ae46-435f-bac3-3ba02191c3cf` |

### Verified Paperclip Issue Statuses

From `packages/shared/src/constants.ts` (confirmed HIGH confidence):

```
"backlog" | "todo" | "in_progress" | "in_review" | "done" | "blocked" | "cancelled"
```

All status values used in the pipeline (`todo`, `in_progress`, `in_review`, `done`) are confirmed real values. `in_review` is NOT a fallback -- it exists natively.

## Architecture Patterns

### Pattern 1: Phase 3 Concrete Work Checklist

The CoS HEARTBEAT.md established the gold standard for Phase 3 instruction specificity. Each step must:
- State exactly ONE action
- Include the full API endpoint or file path
- Include the decision branch (if X then Y, else Z)
- Never leave any action underspecified

**What exists in CoS Phase 3 that should be replicated:**
- Explicit API call with full URL template
- Max items per heartbeat guard (max 3 new issues)
- Issue Description Template embedded directly in the HEARTBEAT
- Header requirements on mutating requests
- A "skip to" instruction for the no-work case

### Pattern 2: Phase 2 Query for QA Discovery

Current QA Phase 2 only queries `todo,in_progress,blocked`. QA needs to also query `in_review` -- or alternatively, Phase 2 stays unchanged and a dedicated Phase 2.5 queries `in_review` issues assigned to the QA agent.

The cleanest approach is: replace the `status=todo,in_progress,blocked` query with `status=todo,in_progress,in_review,blocked` AND add a detection step that identifies whether an `in_progress` issue means "I should write" or "I should check if there are QA rejection comments."

Actually, per D-08, QA discovers pending reviews through a specific query: `GET /api/companies/{companyId}/issues?assigneeAgentId={qaMagentId}&status=in_review`. This is separate from the standard Phase 2 assignment query. The cleanest approach is to add this as a QA-specific Phase 2.5 or modify Phase 2 to include `in_review` in the status filter.

### Pattern 3: Content Writer Revision Detection

When Content Writer runs Phase 2 and finds an `in_progress` issue assigned to it, it needs to distinguish:
- Fresh assignment (no QA comments) -- first draft
- QA-rejected assignment (has rejection comments from QA) -- revision cycle

The distinction: check issue comments via `GET /api/issues/{id}/comments`. If the most recent comment contains "REJECT" from the QA agent, it is a revision. If no QA comments exist, it is a first draft.

### Pattern 4: CMO Calendar Gap Detection

CMO reads `content/editorial-calendar.md` to identify articles with "Drafting" or no status. Then it cross-references with existing Paperclip issues via `GET /api/companies/{companyId}/issues?q={article-keyword}` to see if a Paperclip issue already exists for that article. If not, create one.

This prevents CMO from creating duplicate issues for articles already in the Paperclip backlog.

### Pattern 5: Next Article Number Determination

14 files exist in `content/articles/`. The numbered ones go up to 007 (001 through 007 exist in the numbered format). Next is 008. The cleanest approach: CMO or Content Writer scans `content/articles/` via `list_files` or `read_dir` to find the highest existing number, then adds 1. Alternatively (simpler): CMO embeds the target article number directly in the issue description's Parameters section, so Content Writer never needs to compute it.

**Recommendation (Claude's Discretion):** CMO sets the article number in the issue Parameters. This eliminates a file scan step and prevents collisions if two Content Writer issues are created before either is written. Example: `**File path:** content/articles/008-love-practice-necessity.md`.

### Recommended Structure for Each Enriched HEARTBEAT.md

```
## Phase 1: Identity and Context  [unchanged]
## Phase 2: Get Assignments       [QA needs in_review added; others unchanged]
## Phase 3: Checkout and Work     [FULL REPLACEMENT with concrete steps]
## Phase 4: Update and Exit       [unchanged]
## When Nothing Assigned          [unchanged]
```

### QA Scoring Comment Format

Claude's Discretion: table format is recommended for the 10-category rubric because it is machine-readable (future tooling) and human-scannable. Example:

```
## QA Review: [Article Title]

| Category | Score (1-10) | Violation / Note |
|----------|--------------|-----------------|
| 1. Conjunction Stacking | 8 | Minor: one instance of まず...次に...最後に on line 3 |
| 2. Pronoun Overuse | 10 | No violations |
| 3. Unnatural Formality | 9 | One ということです found, cut recommended |
| 4. Perfect Grammar | 7 | All sentences end in です/ます, no fragments |
| 5. Kanji Over-Usage | 10 | No violations |
| 6. Katakana Buzzwords | 9 | コミュニケーションスキル appears once -- use 会話力 |
| 7. List-Heavy Structure | 8 | One list used (within limit) |
| 8. Summary Paragraph | 10 | No まとめ section |
| 9. Emoji Patterns | 10 | No violations |
| 10. Opening Pattern | 10 | Opens with specific moment, not rhetorical question |

**Overall Score:** 91/100
**Verdict:** APPROVE

Approved for publishing. No revisions needed.
```

For REJECT, follow with:

```
**Verdict:** REJECT

**Required revisions:**
1. Line 3: Remove ordinal enumeration (まず...次に...最後に...). Break into separate sentences.
2. Line 12: Change コミュニケーションスキル to 会話力 (per glossary.md)
3. Lines 8-15: All sentence endings are です. Introduce fragments or だよ/ね endings for variety.
```

### Anti-Patterns to Avoid

- **Vague Phase 3 steps:** "coordinate with Content Writer" with no API call is the current state and is the exact failure mode we're fixing
- **Wrong Phase 2 query for QA:** Querying only `todo,in_progress` means QA never discovers `in_review` issues -- the pipeline stalls
- **First-draft-vs-revision confusion:** Content Writer must check for QA rejection comments before deciding whether to write a new article or revise an existing one
- **Duplicate issue creation by CMO:** CMO creating the same article twice floods the backlog -- cross-reference by title/keyword before creating
- **Using `blocked` instead of `in_review`:** CONTEXT.md confirmed `in_review` is native. Do not fall back to `blocked` with comment prefix.
- **Missing X-Paperclip-Run-Id header:** All mutating API calls must include this header (established pattern from CoS)
- **Checking out an `in_review` issue without knowing its state:** Content Writer must not checkout an `in_review` issue -- those belong to QA. Phase 2 query for Content Writer should only return `todo` and `in_progress`.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Issue status coordination | Custom messaging between agents | Paperclip issue status + PATCH /api/issues/{id} | Already works; `in_review` is native |
| Agent handoff | New API routes or notification system | assigneeAgentId in PATCH body | Phase 4 CoS already uses this pattern successfully |
| QA scoring rubric | New scoring system | qa-japanese-llm-patterns.md 10 categories | The rubric is already designed; just reference it |
| Article file naming | Complex number-generation logic | CMO pre-assigns file path in issue Parameters | Simpler, prevents race conditions |
| Review discovery | Polling loop or webhook | Phase 2 query with status=in_review | One API call on each heartbeat is sufficient |

**Key insight:** Every coordination problem in this pipeline has an existing solution in Paperclip's issue system. The entire phase is instruction file enrichment, not platform development.

## Common Pitfalls

### Pitfall 1: QA Discovery Gap (Critical)
**What goes wrong:** Japanese QA's Phase 2 currently queries `todo,in_progress,blocked`. When Content Writer sets an issue to `in_review` and reassigns to QA, that issue has status `in_review`, which is NOT in QA's current Phase 2 filter. QA runs, finds nothing assigned (because it queries wrong statuses), and exits. Pipeline stalls.
**Why it happens:** Phase 2 was written generically for all agents. QA is the only agent whose work arrives in `in_review` status.
**How to avoid:** QA's Phase 2 query must include `in_review` in the status filter: `status=todo,in_progress,in_review,blocked`. OR add a QA-specific Phase 2.5 that queries `in_review` issues assigned to the QA UUID.
**Warning signs:** QA heartbeat shows "no assignments found" while Content Writer has submitted articles.

### Pitfall 2: Revision Cycle Confusion (Critical)
**What goes wrong:** Content Writer Phase 2 finds an `in_progress` issue assigned to it. If Phase 3 always writes a new article, it will overwrite a previously-submitted draft that QA rejected, potentially losing partial revisions or resetting content.
**Why it happens:** `in_progress` is used both for "fresh assignment" and "QA-rejected, needs revision."
**How to avoid:** Content Writer Phase 3 must check issue comments when an `in_progress` issue is found. If the last comment is a QA REJECT verdict, read the feedback and revise the existing file. Only write a new file for issues with no QA comments.
**Warning signs:** Content Writer rewrites entire articles that were partially approved by QA.

### Pitfall 3: CMO Duplicate Issue Creation
**What goes wrong:** CMO reads editorial-calendar.md, sees "Drafting" for Article 3, and creates a Content Writer issue. On the next heartbeat, it reads the calendar again, still sees "Drafting" (because the Paperclip issue is `todo` not yet acted on), and creates a second identical issue.
**Why it happens:** CMO's only ground truth is the calendar file status, but the calendar is not updated atomically with issue creation.
**How to avoid:** CMO must either (a) search Paperclip issues by keyword before creating (`GET /api/companies/{id}/issues?q={article-slug}`) to check if an issue already exists, OR (b) update the calendar file status to "Issue Created" immediately after posting the Paperclip issue via write_file.
**Recommendation:** Option (b) -- update calendar immediately after issue creation. This also satisfies CMOE-02.
**Warning signs:** Multiple identical Content Writer issues in the backlog.

### Pitfall 4: QA Scoring Against Wrong Rubric
**What goes wrong:** Japanese QA HEARTBEAT.md currently has a 4-dimension rubric (Naturalness, Cultural appropriateness, Helpfulness, Tone). The CONTEXT.md and REQUIREMENTS.md require QA to use the 10-category rubric from qa-japanese-llm-patterns.md. If Phase 3 is written to use the embedded 4-dimension rubric, QA will miss LLM-ism detection.
**Why it happens:** The current HEARTBEAT.md has its own rubric that conflicts with the canonical file.
**How to avoid:** Phase 3 must instruct QA to READ qa-japanese-llm-patterns.md first and score against all 10 categories, not the embedded 4-dimension rubric. The embedded rubric section should either be removed or marked as secondary context.
**Warning signs:** QA approves content that contains conjunction stacking or unnatural formality.

### Pitfall 5: Missing Reference File Path in CMO Issues
**What goes wrong:** CMO creates a Content Writer issue but omits the article file path in the Parameters section. Content Writer then has to determine the file name itself -- which risks naming collisions or using an unnumbered slug like `fear-of-confession.md` (several unnumbered files already exist in articles/).
**Why it happens:** CMO issue template doesn't mandate a File Path field.
**How to avoid:** CMO's issue Parameters section MUST include `**File path:** content/articles/NNN-slug.md` with the full path pre-determined by CMO based on existing article count.
**Warning signs:** New articles created with non-standard names (no leading NNN number).

### Pitfall 6: checkout Before In_review Issues
**What goes wrong:** Content Writer finds an `in_review` issue still technically assigned to it (briefly, before QA reassignment) and checks it out. Checkout on a non-`todo`/`in_progress` issue may fail or cause unexpected behavior.
**Why it happens:** Phase 2 filter may catch `in_review` issues if status list is too broad.
**How to avoid:** Content Writer Phase 2 must query ONLY `status=todo,in_progress`. Never include `in_review` in Content Writer's status filter.
**Warning signs:** 409 checkout errors or unexpected issue state changes.

## Code Examples

Verified patterns from existing HEARTBEAT.md files and ROSTER.md:

### Content Writer: Submit for QA (CNTW-03)
```bash
# Set status to in_review and reassign to Japanese QA
curl -s -X PATCH "$PAPERCLIP_API_URL/api/issues/{issueId}" \
  -H "Authorization: Bearer $PAPERCLIP_API_KEY" \
  -H "X-Paperclip-Run-Id: $PAPERCLIP_RUN_ID" \
  -H "Content-Type: application/json" \
  -d '{"status": "in_review", "assigneeAgentId": "39405f69-96be-4bc2-b214-e4718f42238d"}'
```

### Content Writer: Post submission comment
```bash
curl -s -X POST "$PAPERCLIP_API_URL/api/issues/{issueId}/comments" \
  -H "Authorization: Bearer $PAPERCLIP_API_KEY" \
  -H "X-Paperclip-Run-Id: $PAPERCLIP_RUN_ID" \
  -H "Content-Type: application/json" \
  -d '{"body": "Draft submitted for QA review.\n\n**File:** content/articles/NNN-slug.md\n**Word count:** [N]\n**References read:** brand-guidelines.md, glossary.md, qa-japanese-llm-patterns.md, seo-keywords.md"}'
```

### Japanese QA: Discover in_review issues (JPQA-01)
```bash
# QA-specific Phase 2 query - includes in_review
curl -s "$PAPERCLIP_API_URL/api/companies/{companyId}/issues?assigneeAgentId=39405f69-96be-4bc2-b214-e4718f42238d&status=in_review" \
  -H "Authorization: Bearer $PAPERCLIP_API_KEY"
```

### Japanese QA: Approve an article (JPQA-03)
```bash
curl -s -X PATCH "$PAPERCLIP_API_URL/api/issues/{issueId}" \
  -H "Authorization: Bearer $PAPERCLIP_API_KEY" \
  -H "X-Paperclip-Run-Id: $PAPERCLIP_RUN_ID" \
  -H "Content-Type: application/json" \
  -d '{"status": "done"}'
```

### Japanese QA: Reject and reassign to Content Writer (JPQA-03)
```bash
curl -s -X PATCH "$PAPERCLIP_API_URL/api/issues/{issueId}" \
  -H "Authorization: Bearer $PAPERCLIP_API_KEY" \
  -H "X-Paperclip-Run-Id: $PAPERCLIP_RUN_ID" \
  -H "Content-Type: application/json" \
  -d '{"status": "in_progress", "assigneeAgentId": "6778e2d2-824c-43e1-b503-a8b74b432fac"}'
```

### CMO: Check for existing issue before creating (CMOE-01 duplicate prevention)
```bash
# Search by article slug keyword before creating
curl -s "$PAPERCLIP_API_URL/api/companies/{companyId}/issues?q=komusho-renai-meiru&status=todo,in_progress,in_review,done" \
  -H "Authorization: Bearer $PAPERCLIP_API_KEY"
```

### CMO: Create Content Writer issue (CMOE-01)
```bash
# Source: CoS HEARTBEAT.md Phase 4 template (established pattern)
curl -s -X POST "$PAPERCLIP_API_URL/api/companies/{companyId}/issues" \
  -H "Authorization: Bearer $PAPERCLIP_API_KEY" \
  -H "X-Paperclip-Run-Id: $PAPERCLIP_RUN_ID" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Write Note.com article: コミュ障が恋愛を妨げる3つの仕組み",
    "description": "## Context\n[editorial calendar week reference]\n\n## Task\n[specific article to write]\n\n## Acceptance Criteria\n- Article file exists at content/articles/NNN-slug.md\n- Passes QA review (APPROVE verdict)\n\n## Reference Files\n- content/brand-guidelines.md\n- content/glossary.md\n- content/qa-japanese-llm-patterns.md\n- content/seo-keywords.md\n- content/editorial-calendar.md\n\n## Parameters\n- **Topic:** コミュ障が恋愛を妨げる3つの仕組み\n- **Target keyword:** コミュ障 克服, 恋愛 練習\n- **Word count:** 1500-2000 words\n- **File path:** content/articles/008-social-anxiety-hinders-love.md\n- **Editorial calendar:** Week 2, Article 3",
    "assigneeAgentId": "6778e2d2-824c-43e1-b503-a8b74b432fac",
    "goalId": "{contentGoalId}",
    "projectId": "{contentProjectId}",
    "status": "todo"
  }'
```

### Content Writer: Detect revision vs new draft (CNTW-04)
```bash
# Check comments on an in_progress issue to detect QA rejection
curl -s "$PAPERCLIP_API_URL/api/issues/{issueId}/comments" \
  -H "Authorization: Bearer $PAPERCLIP_API_KEY"
# If response contains "Verdict: REJECT" from QA agent -> revision cycle
# If no QA comments -> fresh draft
```

## Existing State Analysis

### What Phase 4 Delivered (Confirmed Complete)

- All HEARTBEAT.md files have Phase N COMPLETE markers (anti-loop anchoring)
- ROSTER.md has all agent UUIDs
- CoS HEARTBEAT.md has the established issue description template
- Agent instruction files follow the 4-file structure (HEARTBEAT.md, SOUL.md, TOOLS.md, AGENTS.md)

### Current Gap in Each File

**Content Writer HEARTBEAT.md (lines 20-31):**
Phase 3 currently reads: "Always checkout before working... All content must go through Japanese QA... BEFORE writing read [4 files]" -- but stops there. It has no steps for: determining the article number, writing to a specific file path, setting `in_review`, or reassigning to QA. The four reference files to read are listed but there is no "then do X" step after reading them.

**Japanese QA HEARTBEAT.md (lines 20-30):**
Phase 3 says "Review content using the scoring rubric below." The embedded rubric below (Naturalness, Cultural appropriateness, Helpfulness, Tone) is a 4-dimension rubric that contradicts the required 10-category rubric from qa-japanese-llm-patterns.md. Phase 2 does not include `in_review` in its status query, which means QA will never find submitted articles.

**CMO HEARTBEAT.md (lines 20-27):**
Phase 3 says "Always checkout before working... Coordinate with Content Writer... Send all Japanese content through Japanese QA." Zero concrete steps -- no file reading, no issue creation, no calendar gap detection.

### Article Naming State

Current numbered articles: 001 through 007 (with 007 being `how-to-get-a-girl.md`). Several unnumbered articles exist (`fear-of-confession.md`, `first-date-conversation-topics.md`, etc.) -- these appear to be drafts outside the canonical pipeline. Next canonical number is 008.

Editorial calendar articles 1-8 map to weeks 1-4. Article 1 (`001-matching-is-the-beginning.md`) is published. Articles 2-8 need Content Writer issues created by CMO.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|-----------------|--------------|--------|
| Generic "coordinate with agent" instructions | Concrete API calls with exact endpoints and decision branches | Phase 4 (CoS enrichment) | Agents no longer guess what to do; issue creation rate went from 0 to measurable |
| Separate QA notification step | Issue reassignment + status change in one PATCH | Phase 5 design | Eliminates need for separate notification mechanism |
| Content Writer determines file name | CMO pre-assigns file path in issue Parameters | Phase 5 design | Prevents naming collisions |

## Open Questions

1. **Goals and Project IDs for CMO issue creation**
   - What we know: CMO must include goalId and projectId when creating Content Writer issues (per CoS established pattern). ROSTER.md has agent UUIDs but not goal/project IDs.
   - What's unclear: The specific UUIDs for RenAI's "Content & Marketing" goal and corresponding project.
   - Recommendation: During execution, the planner should add a step for CMO to query `GET /api/companies/{companyId}/goals` and `GET /api/companies/{companyId}/projects` to discover the correct IDs, then embed them in the issue creation call. OR the HEARTBEAT.md can instruct CMO to fetch these on every heartbeat before issue creation.

2. **Comment API endpoint for issue comments**
   - What we know: Issue comments are referenced throughout (QA posts feedback, Content Writer posts submission status). The CoS HEARTBEAT uses `POST /api/issues/{id}/comments` implicitly.
   - What's unclear: Whether the comment body field is `body` or `content`.
   - Recommendation: The planner should verify the comment endpoint shape from `server/src/routes/issues.ts` during execution. Likely `{"body": "..."}` based on Paperclip conventions.

3. **read_file vs curl for article files**
   - What we know: Content Writer uses `write_file` tool to create articles. Japanese QA needs to read those files to review them.
   - What's unclear: Whether agents use a `read_file` tool or `curl` to read local filesystem files. The CONTEXT.md says `read_file` for reading references.
   - Recommendation: Instructions should use `read_file` tool calls for local content files and `curl` for API calls. This matches the existing pattern where Content Writer "reads" brand-guidelines.md but the mechanism isn't specified in the current HEARTBEAT.

## Sources

### Primary (HIGH confidence)
- `/Users/jasoneveraert/Projects/paperclip/packages/shared/src/constants.ts` -- ISSUE_STATUSES enum (all 7 status values confirmed)
- `/Users/jasoneveraert/Projects/paperclip/packages/db/src/schema/issues.ts` -- `in_review` confirmed in DB constraint
- `/Users/jasoneveraert/Projects/renai/agents/ROSTER.md` -- agent UUIDs confirmed
- `/Users/jasoneveraert/Projects/renai/agents/chief-of-staff/HEARTBEAT.md` -- CoS template pattern (Phase 4 gold standard)
- `/Users/jasoneveraert/Projects/renai/content/qa-japanese-llm-patterns.md` -- 10 QA categories with examples
- `/Users/jasoneveraert/Projects/renai/content/brand-guidelines.md` -- voice, tone, content rules
- `/Users/jasoneveraert/Projects/renai/content/editorial-calendar.md` -- 8 planned articles, current statuses
- `/Users/jasoneveraert/Projects/renai/content/articles/` -- 14 existing articles, naming pattern

### Secondary (MEDIUM confidence)
- CONTEXT.md D-08 through D-20 -- architecture decisions already validated in discussion
- STATE.md blocker note -- `in_review` availability verified (now confirmed HIGH)

## Metadata

**Confidence breakdown:**
- Standard stack (file locations, UUIDs, status values): HIGH -- read directly from source files
- Architecture patterns (Phase 3 enrichment approach): HIGH -- based on CoS HEARTBEAT.md gold standard
- Pitfalls: HIGH -- derived from direct inspection of current HEARTBEAT.md gaps
- Open questions: LOW -- not investigated, flagged for planning verification

**Research date:** 2026-03-23
**Valid until:** Stable -- agent instruction files change only via GSD phases
