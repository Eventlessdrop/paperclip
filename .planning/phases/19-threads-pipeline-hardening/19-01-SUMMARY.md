# Plan 19-01 Summary: n8n Workflow Updates

**Status:** Complete
**Duration:** ~19 min (agent crashed on 529 after completing all work)

## What shipped

### n8n Workflow (kggR4uZQuBStBu3Z): 21 -> 23 nodes

1. **omlx Health Check + omlx Ready?** -- New HTTP Request + IF nodes at webhook entry. Checks omlx availability before processing. If down, returns error response immediately.

2. **Parse + Validate Post** -- Expanded from 3171 to 7312 chars. Now includes:
   - Fact-checking: 17 hardcoded Japan finance facts (NISA, iDeCo, tax rates, inheritance)
   - ¥ amount extraction via regex
   - Keyword proximity matching (100 char window)
   - `needs_review` flag + `review_reasons` array for mismatches
   - `[REVIEW]` prefix on post1 for Publer draft visibility

3. **Build Adhoc Topic** -- Auto-classification for Flow 2:
   - Warning keywords -> value_delivery
   - Comparison keywords -> binary_choice
   - List keywords -> bullet_list
   - Emotion keywords -> empathy_venting (sets content_mix='relatable')
   - Fallback -> value_delivery

4. **DB Insert Post** -- New column mappings:
   - `needs_review` (boolean)
   - `review_reasons` (text[] as Postgres array literal)
   - `flow_source` ('queue' or 'adhoc')

### Postgres
- `flow_source TEXT DEFAULT 'queue'` added to post_log

## Bugs found and fixed during execution
- `flow_source` field was getting lost between Route + Expand Input and downstream nodes (n8n doesn't propagate fields through Postgres query nodes)
- omlx Health Check HTTP Request node was replacing pipeline item context with its own response data

## Verification
- Workflow active with 23 nodes
- All new columns present in DB Insert mapping
- Parse+Validate includes fact-checking code
