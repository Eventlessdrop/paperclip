# Phase 19: Threads Pipeline Hardening - Context

**Gathered:** 2026-04-08
**Status:** Ready for planning
**Source:** Phase 18 architect review + background agent partial completions

<domain>
## Phase Boundary

Close all operational reliability gaps identified in the Phase 18 architect review. Wire existing infrastructure (fact_reference table, needs_review column, migration system) into the live pipeline. Add auto-classification for Flow 2 and permanent tooling for CSV imports.

Phase 18 built the foundation. Phase 19 connects the wiring.

**Delivers:**
1. Fact-checking validation in the n8n Parse+Validate node (using existing fact_reference table)
2. Auto-classification for Flow 2 ad-hoc ideas (CMO agent sends just an idea)
3. Permanent CSV import scripts with --dry-run
4. Schema migration tracking (record applied versions)
5. Low-queue alert as Paperclip issue comment
6. n8n workflow backup to git
7. omlx health check before generation
8. flow_source tracking in post_log

</domain>

<decisions>
## Implementation Decisions

### Fact-Checking (from architect review)
- Rule-based validation against fact_reference table (NOT a second LLM call -- same model confirms its own hallucinations)
- Extract ¥ amounts from generated text via regex
- Check against known facts by keyword proximity (e.g., "NISA" near ¥ amount -> check NISA limits)
- Flag mismatches with needs_review=true and "[REVIEW]" prefix in Publer draft title
- Validation runs in n8n JavaScript (microseconds, zero omlx calls)
- Tolerance band: 10% default (configurable per fact in fact_reference.tolerance_pct)

### Auto-Classification (from architect review)
- Default content_mix = 'educational' when not provided (70% of content)
- Auto-detect post_type from idea text via regex heuristics:
  - Warning keywords -> value_delivery
  - Comparison keywords -> binary_choice
  - List keywords -> bullet_list
  - Emotion keywords -> empathy_venting (also sets content_mix='relatable')
  - Fallback -> value_delivery
- Caller override: if content_mix/post_type provided, use those

### CSV Import
- Manual Python scripts (not n8n workflow -- too complex for CSV edge cases)
- Permanent location: ~/Projects/MoneyDaruma/scripts/
- --dry-run flag shows what would be inserted
- Uses psql subprocess (no psycopg2 dependency in hermes env)

### Operational Reliability
- Move "mark topic used" already done in Phase 18 (Mark Topic Used node in n8n)
- Low-queue threshold: 35 topics (7 days warning at 5/day)
- Workflow backup: save JSON to git before any PUT modification
- omlx check: curl health endpoint before webhook processing

### Claude's Discretion
- Exact regex patterns for ¥ amount extraction and keyword proximity matching
- How to handle tolerance_pct edge cases (e.g., 0% tolerance for exact matches like tax rates)
- Whether to add the omlx health check as a Code node at the start of the workflow or as a separate pre-flight in the webhook handler

</decisions>

<canonical_refs>
## Canonical References

### Phase 18 Artifacts (reuse, don't re-research)
- `.planning/phases/18-moneydaruma-threads-content-pipeline-v2/18-RESEARCH.md` -- full system audit, all node code, connection graph
- `.planning/phases/18-moneydaruma-threads-content-pipeline-v2/18-CONTEXT.md` -- architecture decisions
- `.planning/phases/18-moneydaruma-threads-content-pipeline-v2/jason_voice_analysis.json` -- voice analysis data

### Existing Infrastructure (created by Phase 18 background agents)
- Postgres `fact_reference` table: 20 Japan finance facts (moneydaruma_content, port 54329)
- Postgres `post_log.needs_review` column: exists, boolean default false
- Postgres `post_log.review_reasons` column: exists, text array
- `~/Projects/MoneyDaruma/migrations/001_initial_schema.sql`
- `~/Projects/MoneyDaruma/migrations/002_phase18_source_columns.sql`
- `~/Projects/MoneyDaruma/scripts/run-migrations.sh`
- `~/Projects/MoneyDaruma/scripts/backup-content-db.sh`

### n8n Workflow (current state)
- Workflow `kggR4uZQuBStBu3Z`: 21 nodes, ACTIVE
- Parse+Validate node: 3171 chars, does NOT yet reference fact_reference
- Build Adhoc Topic node: exists but no auto-classification
- Mark Topic Used node: exists (P0 fix from this session)

</canonical_refs>

<specifics>
## Specific Ideas

### Fact-Check Validation Logic (from architect review)
The Parse+Validate node should:
1. After existing QA checks (Chinese chars, Y= fix, emoji, em-dash)
2. Extract yen amounts: `/¥([\d,.]+)\s*(万|億|M|K|k)?/g`
3. Parse to raw number (handle 万=10000, M=1000000, K=1000)
4. For each amount, check keyword proximity:
   - "NISA" within 100 chars of amount -> check against nisa_* facts
   - "iDeCo" -> check ideco_* facts
   - "capital gains" or "譲渡所得" -> check capital_gains_tax_rate
   - "inheritance" or "相続" -> check inheritance_basic_deduction
5. If amount differs from fact_value by more than tolerance_pct, flag
6. Set needs_review=true and add reason to review_reasons
7. Prefix post1 with "[REVIEW] " for Publer visibility

### Since Code nodes can't query Postgres directly
Either: hardcode the 20 facts inline in the Code node (simplest, update annually)
Or: add a "Load Fact Reference" Postgres node at the start of the loop, carry the facts through
Recommend: hardcode -- 20 facts change once a year, and it avoids an extra DB call per post

</specifics>

<deferred>
## Deferred Ideas

- Topic recycling (reuse topics after 90-day cooldown) -- Phase 20
- CMO agent autonomous topic replenishment -- Phase 20
- Auto-publish mode (removing draft:true after 200+ error-free posts) -- future
- GenSpark/FLUX image generation for Photo-type posts -- future

</deferred>

---

*Phase: 19-threads-pipeline-hardening*
*Context gathered: 2026-04-08 via architect review synthesis*
