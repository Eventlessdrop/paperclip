---
phase: 18-moneydaruma-threads-content-pipeline-v2
plan: 02
subsystem: moneydaruma-content-pipeline
tags: [voice, system-prompt, postgres, n8n, content-generation]
dependency_graph:
  requires: [18-01]
  provides: [voice-locked-system-prompt]
  affects: [n8n-workflow-kggR4uZQuBStBu3Z]
tech_stack:
  added: []
  patterns: [data-derived-prompting]
key_files:
  created: []
  modified:
    - moneydaruma_content.reference_content (system_prompt row, Postgres port 54329)
decisions:
  - "Use actual voice analysis stats (8.2 avg words, 49.7% emoji, 3.7x photo multiplier) instead of CONTEXT.md estimates"
  - "Include all 5 hook formulas ranked by avg views with exact view counts from Jason's 155-post data"
  - "Keep hashtag guidance but tighten to rare/under 10% (matching Jason's actual behavior)"
metrics:
  duration: "~8 minutes"
  completed: "2026-04-07T13:10:47Z"
  tasks_completed: 1
  files_changed: 0
---

# Phase 18 Plan 02: System Prompt Rewrite from Actual Voice Analysis Data Summary

**One-liner:** Voice-locked system prompt rebuilt from Jason's 155-post analysis -- DO NOT hook (290K views), real 8.2-word sentence avg, 5 ranked hook formulas with exact view counts, 4-post thread structure, Chinese char prohibition.

## What Was Done

Rewrote `reference_content.system_prompt` (5,659 chars) using the voice analysis JSON produced in Plan 01. The previous prompt (4,272 chars) was a reasonable start but used estimated stats from CONTEXT.md rather than actual measurements.

### Key changes from previous prompt

**Voice stats corrected from actual data:**
- Sentence length: CONTEXT.md said 5.4 words; JSON analysis shows 8.2 words actual average
- Emoji in first line: CONTEXT.md said 46.7%; actual is 49.7%
- Photo vs status multiplier: CONTEXT.md said 5.8x; actual is 3.7x

**Hook formulas ranked with real view counts:**
1. DO NOT warning -- 290,658 avg views (single post, massive outlier)
2. Hidden Cost / Trap -- 21,248 avg views
3. Family A/B Comparison -- 10,050 avg views
4. ¥ Amount Hook -- 2,796 avg views (32 posts, highest volume formula)
5. Urgency/Warning -- 2,235 avg views

**Explicit anti-recommendations added:**
- Question hooks: avg 552 views (actively call out to avoid)
- Numbered list hooks: avg 591 views (actively call out to avoid)

**Structural requirements tightened:**
- "EXACTLY 4 posts" for educational threads (was "4 posts")
- "NEVER generate 5 posts" (explicit prohibition)
- "NEVER add a disclaimer post" (explicit prohibition)
- Output format explicitly prohibits markdown fences and explanatory text before/after JSON

**Chinese character section strengthened:**
- Added "Qwen3.5 leaks them -- actively check your output" instruction
- Added specific wrong examples (资产 / 贷款)

## Verification Results

All checks passed:
- Length: 5,659 chars (within 3-6K target range)
- Updated within last hour: true
- Contains "post4": PASS
- Does NOT contain "post5": PASS
- Has ¥ formatting examples: PASS
- Mentions Chinese char prohibition: PASS
- Has "Stay Wealthy." sign-off: PASS
- Has standalone format: PASS

## Deviations from Plan

None -- plan executed exactly as written. The template in the plan was a guide; the actual prompt was written from the voice analysis JSON data directly.

Note: One discrepancy reconciled -- the plan template said "5.4 word average sentence length" (from CONTEXT.md estimates) but the JSON analysis shows 8.2 words. The actual measured value was used.

## Known Stubs

None. The system prompt is complete and references Jason's actual data throughout.

## Self-Check: PASSED

- FOUND: .planning/phases/18-moneydaruma-threads-content-pipeline-v2/18-02-SUMMARY.md
- VERIFIED: system_prompt in Postgres = 5,659 chars, updated within last hour
- No file-based artifacts to check (Postgres-only change)
