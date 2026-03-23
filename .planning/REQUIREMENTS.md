# Requirements: RenAI Agent Enablement (v2.0)

**Defined:** 2026-03-23
**Core Value:** Each RenAI agent can receive a Paperclip issue and produce real domain output autonomously.

## v1 Requirements

### Structural Cleanup

- [x] **STRC-01**: Remove redundant "read HEARTBEAT.md/SOUL.md/TOOLS.md" instructions from all AGENTS.md files (prompt builder already inlines them)
- [x] **STRC-02**: Remove redundant "read COMPANY.md" from all TOOLS.md files (prompt builder already inlines it)
- [x] **STRC-03**: Populate ROSTER.md with agent UUIDs so CEO/CoS can reference agents by ID in API calls
- [x] **STRC-04**: Add "PHASE N COMPLETE" markers to all HEARTBEAT.md files for anti-loop anchoring

### CEO Refinement

- [x] **CEOR-01**: CEO Step 5 posts progress summary via API comment (not assistant text) using search-based issue lookup
- [x] **CEOR-02**: CEO heartbeat validated for 8+ hour overnight run without errors

### CoS Delegation Quality

- [x] **COSD-01**: CoS creates issues with structured descriptions (context, acceptance criteria, expected output format, relevant file paths)
- [x] **COSD-02**: CoS includes domain parameters in issue descriptions (topic, target keyword, word count for content; component name, file path for code)
- [x] **COSD-03**: CoS uses explicit POST/PATCH methods in all mutating API calls
- [x] **COSD-04**: CoS heartbeat validated -- creates at least one well-formed issue per run when idle workers exist

### Japanese QA Enablement

- [x] **JPQA-01**: Japanese QA discovers pending reviews by querying issues in `in_review` status assigned to QA agent
- [x] **JPQA-02**: Japanese QA produces structured feedback using the qa-japanese-llm-patterns.md scoring rubric with cited quotes
- [x] **JPQA-03**: Japanese QA approves (sets issue to `done` with approval comment) or rejects (sets to `in_progress` with specific revision requests)
- [x] **JPQA-04**: Japanese QA checks content against glossary.md for terminology enforcement

### Content Writer Enablement

- [x] **CNTW-01**: Content Writer creates article files at explicit paths (`content/articles/NNN-slug.md`) using write_file tool
- [x] **CNTW-02**: Content Writer follows brand-guidelines.md voice and tone for all output
- [x] **CNTW-03**: Content Writer submits completed drafts for QA by setting issue status to `in_review` and reassigning to Japanese QA agent
- [x] **CNTW-04**: Content Writer incorporates QA feedback on rejected articles (reads rejection comments, revises, resubmits)

### CMO Enablement

- [x] **CMOE-01**: CMO reads editorial calendar and creates Content Writer issues with topic, keyword, word count, and deadline
- [x] **CMOE-02**: CMO tracks published vs planned content and updates calendar status
- [x] **CMOE-03**: CMO executes SEO keyword strategy from seo-keywords.md in content planning

### Founding Engineer Enablement

- [x] **FENG-01**: Founding Engineer reads and modifies files in ~/Projects/renai/src/ using write_file and run_command tools
- [x] **FENG-02**: Founding Engineer runs `pnpm build` after every code change as a hard verification gate
- [x] **FENG-03**: Founding Engineer commits changes with descriptive messages using git via run_command
- [x] **FENG-04**: Founding Engineer runs `pnpm test` when test files exist for modified components

### Coaching Designer Enablement

- [x] **CDES-01**: Coaching Designer creates conversation flow files as TypeScript interfaces at explicit paths
- [x] **CDES-02**: Coaching Designer references onboarding-flow.md for scenario structure
- [x] **CDES-03**: Coaching Designer submits design artifacts for review by creating issues for Founding Engineer

### End-to-End Validation

- [ ] **E2EV-01**: Full overnight run (8+ hours): CoS assigns work, workers execute, QA reviews content
- [ ] **E2EV-02**: At least one article passes through the complete pipeline (Content Writer draft -> QA review -> approval)
- [ ] **E2EV-03**: Morning review page shows meaningful activity (not just no_work completions)

## v2 Requirements

### Content Pipeline Hardening

- [x] **CPHR-01**: CMO extracts article outlines from editorial-calendar.md (not generates from scratch)
- [x] **CPHR-02**: Content Writer self-reviews against top 5 QA red flags before submitting (conjunction stacking, pronoun overuse, formality, hiragana, Chinese chars)
- [x] **CPHR-03**: Japanese QA has zero-tolerance Chinese character detection as mandatory first check before scoring
- [x] **CPHR-04**: Japanese QA publishes approved articles directly to Note.com via publish-note.py (no draft flag)
- [x] **CPHR-05**: Content Writer includes brand voice test inline ("Would a 25-year-old guy in Tokyo send this to his friend?")
- [x] **CPHR-06**: If Note.com publish fails, QA sets issue to blocked with error details

## v2 Requirements

### Advanced Capabilities

- **ADVN-01**: CMO executes n8n workflows for social media posting (requires n8n workflow mapping)
- **ADVN-03**: Founding Engineer deploys to Vercel (requires Vercel CLI or git-based deploy setup)
- **ADVN-04**: Japanese QA calibration -- validate that QA scoring on 32B model matches human judgment

## Out of Scope

| Feature | Reason |
|---------|--------|
| Platform code changes | v2.0 is instruction files only. Paperclip codebase stable from v1.0 |
| MoneyDaruma/ChocFin agents | Focus on RenAI. Other companies wait. |
| Agent-to-agent direct messaging | Async issue-based handoffs via status transitions |
| Real-time content preview | Agents write files. Jason reviews in morning. |
| Automated deployment pipeline | Manual deploy after overnight review for now |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| STRC-01 | Phase 4 | Complete |
| STRC-02 | Phase 4 | Complete |
| STRC-03 | Phase 4 | Complete |
| STRC-04 | Phase 4 | Complete |
| CEOR-01 | Phase 4 | Complete |
| CEOR-02 | Phase 4 | Complete |
| COSD-01 | Phase 4 | Complete |
| COSD-02 | Phase 4 | Complete |
| COSD-03 | Phase 4 | Complete |
| COSD-04 | Phase 4 | Complete |
| JPQA-01 | Phase 5 | Complete |
| JPQA-02 | Phase 5 | Complete |
| JPQA-03 | Phase 5 | Complete |
| JPQA-04 | Phase 5 | Complete |
| CNTW-01 | Phase 5 | Complete |
| CNTW-02 | Phase 5 | Complete |
| CNTW-03 | Phase 5 | Complete |
| CNTW-04 | Phase 5 | Complete |
| CMOE-01 | Phase 5 | Complete |
| CMOE-02 | Phase 5 | Complete |
| CMOE-03 | Phase 5 | Complete |
| FENG-01 | Phase 6 | Complete |
| FENG-02 | Phase 6 | Complete |
| FENG-03 | Phase 6 | Complete |
| FENG-04 | Phase 6 | Complete |
| CDES-01 | Phase 6 | Complete |
| CDES-02 | Phase 6 | Complete |
| CDES-03 | Phase 6 | Complete |
| E2EV-01 | Phase 6 | Pending |
| E2EV-02 | Phase 6 | Pending |
| E2EV-03 | Phase 6 | Pending |
| CPHR-01 | Phase 5.5 | Complete |
| CPHR-02 | Phase 5.5 | Complete |
| CPHR-03 | Phase 5.5 | Complete |
| CPHR-04 | Phase 5.5 | Complete |
| CPHR-05 | Phase 5.5 | Complete |
| CPHR-06 | Phase 5.5 | Complete |

**Coverage:**
- v1 requirements: 37 total
- Mapped to phases: 31
- Unmapped: 0

---
*Requirements defined: 2026-03-23*
*Last updated: 2026-03-23 -- traceability mapped to phases 4-6*
