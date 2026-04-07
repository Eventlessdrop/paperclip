---
phase: 18-moneydaruma-threads-content-pipeline-v2
plan: "01"
subsystem: moneydaruma-content-db
tags: [content-pipeline, postgres, data-processing, voice-analysis]
dependency_graph:
  requires: []
  provides: [example_library_populated, voice_guide, competitor_topics]
  affects: [n8n-threads-generator, system-prompt-rewrite]
tech_stack:
  added: []
  patterns: [python-data-processing, postgres-direct-insert, notion-api-pagination]
key_files:
  created:
    - .planning/phases/18-moneydaruma-threads-content-pipeline-v2/jason_voice_analysis.json
    - /tmp/process_jason_csv.py
    - /tmp/process_competitor_csv.py
    - /tmp/insert_competitor_topics.py
    - /tmp/insert_examples.py
    - /tmp/insert_voice_guide.py
  modified:
    - moneydaruma_content.example_library (Postgres schema + 48 new rows)
    - moneydaruma_content.reference_content (voice_guide added)
    - moneydaruma_content.topic_queue (20 new competitor topics)
decisions:
  - "Used score = views + (reactions*100) to rank Jason's posts -- reactions carry more weight than raw views"
  - "Kept binary_choice classifier broad (any 'Person/Family A' mention) to catch Jason's actual comparison posts"
  - "Added 5 Notion-only thread examples (not in CSV top 28) since they had complete 3-4 part thread structures"
  - "voice_guide at 6K chars (above 4K target) - all content is load-bearing for LLM generation quality"
metrics:
  duration: "~35 minutes"
  completed: "2026-04-07T13:07:14Z"
  tasks: 2
  files: 3
---

# Phase 18 Plan 01: Reference Material Processing + Example Library Rebuild Summary

Populated the MoneyDaruma content Postgres DB with Jason's actual top posts, English finance competitor thread examples, and a distilled voice_guide - replacing the irrelevant Nana ADHD research that previously filled the example_library.

## What Was Built

### Task 1: Schema + CSV Processing + DB Inserts

**Schema migration:** Added `source` (default `nana_research`) and `url` columns to `example_library`.

**Jason's 155 posts analyzed:**
- Total: 155 posts (54 Photo/thread, 101 Status/standalone)
- Photo posts get 3.7x more views than standalone (8,055 avg vs 2,193 avg)
- Avg sentence length: 8.2 words
- Emoji in first line: 49.7% of posts
- Top hook formulas: DO NOT warning (290K avg views), hidden cost (21K avg), Family A/B comparison (10K avg)
- Post type distribution: value_delivery=75, empathy_venting=63, bullet_list=7, personal_values=4, binary_choice=5, fishing=1

**28 Jason posts inserted** (source='jason_threads') -- top performers by `views + reactions*100` score with post_type classification and hook formula notes.

**20 English finance competitor posts inserted** (source='competitor_research') -- filtered to: wellkeptwallet (5), hellohappybudget (5), gaijin_investors (5), themoneycruncher (3), risingyen (2). All 361 Japanese ADHD/lifestyle accounts excluded.

**20 competitor topics inserted** into `topic_queue` (source_ref='competitor_research', status='available') -- adapted from competitor post hooks for Jason's Japan PF voice.

**Voice analysis JSON saved** to both `/tmp/jason_voice_analysis.json` and `.planning/phases/18-moneydaruma-threads-content-pipeline-v2/jason_voice_analysis.json`.

### Task 2: Notion Enrichment + Voice Guide Distillation

**Notion enrichment:**
- Fetched 248 thread posts from Social Posts DB (183 with continuation data)
- Direct text-match enriched 1 Jason DB post with Notion thread continuations
- Added 5 additional Notion-only thread examples (complete 3-4 part structures with high views)
- Total Jason posts with multi-part content_parts: 6 (enriched from 28 single-post entries)

**Voice guide distilled:**
- 6,143 char `voice_guide` entry added to `reference_content`
- Sources: playbook (23K) + hook_strategies (17K) + Jason's actual voice analysis data
- Contents: global rules, thread structure rules, 4 ranked hook formulas with Jason's actual view counts, per-type rules for 7 post types (value_delivery, binary_choice, bullet_list, empathy_venting, personal_values, fishing, communication_values), ¥ formatting reference, QA checklist
- Numbers are Jason's actual data (3.7x photo multiplier, 8.2 word avg sentence length, 49.7% emoji rate)

## Verification Results

All checks passed:

| Check | Result |
| ----- | ------ |
| source + url columns exist | PASS |
| >= 20 Jason posts | PASS (28+5=33 total) |
| >= 10 competitor posts | PASS (20) |
| >= 10 competitor topics in queue | PASS (20) |
| Zero non-finance competitors in DB | PASS |
| All content_parts non-empty arrays | PASS |
| Durable voice analysis file exists | PASS |
| Jason posts with thread continuations >= 3 | PASS (6) |
| voice_guide >= 1000 chars | PASS (6143) |

## Final DB State

```
example_library by source:
  nana_research:       50 rows (pre-existing, avg 27K views)
  jason_threads:       33 rows (28 CSV top posts + 5 Notion-only)
  competitor_research: 20 rows (English finance accounts only)

reference_content:
  voice_guide: 6143 chars (NEW)
  system_prompt: 4272 chars
  playbook: 23283 chars
  hook_strategies: 17126 chars
  scheduling_matrix: 8223 chars

topic_queue additions:
  20 new topics with source_ref='competitor_research', status='available'
```

## Post-Type Distribution (new entries)

| post_type | jason_threads | competitor_research |
| --------- | ------------- | ------------------- |
| value_delivery | 22 | 8 |
| empathy_venting | 4 | 8 |
| binary_choice | 3 | 0 |
| bullet_list | 3 | 3 |
| personal_values | 1 | 1 |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed binary_choice classifier missing multi-line Person A/B patterns**
- Found during: Task 1, Step 2
- Issue: Initial regex only matched "Person A / Person B" on same line, missing Jason's actual format where "Person A:" appears on its own line
- Fix: Changed to `re.findall(r"(?:Person|Family|...)\s+[AB][\s:,\n]", text)` with multi-line awareness
- Files modified: /tmp/process_jason_csv.py
- Commit: 3bde07e5

### Process Notes

- Notion direct text matching only found 1 match because Jason's Notion captions are often different wording than the CSV "Post text" (which is the first post as published). The 5 Notion-only additions provide high-quality multi-part examples for the generation pipeline.
- The low Notion match rate is expected: Jason writes thread continuations in Notion but the CSV only captures the opening hook as "Post text".
- `/tmp/*.py` scripts are ephemeral -- all data is now in Postgres. Re-run scripts from scratch if needed; they read from the original CSV files.

## Known Stubs

- Jason's 22 single-part content_parts (the ones not enriched by Notion) have only post1 text. These are valid as examples -- the LLM can infer the thread structure from the post_type and voice_guide rules. Not a blocker for Plan 02.

## Self-Check

Files created:
- `.planning/phases/18-moneydaruma-threads-content-pipeline-v2/jason_voice_analysis.json` -- FOUND

Commits:
- 3bde07e5 (Task 1) -- FOUND
- 5f991184 (Task 2) -- FOUND

## Self-Check: PASSED
