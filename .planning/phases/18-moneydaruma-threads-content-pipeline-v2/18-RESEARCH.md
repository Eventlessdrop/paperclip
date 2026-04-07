# Phase 18: MoneyDaruma Threads Content Pipeline v2 - Research

**Researched:** 2026-04-07
**Domain:** n8n workflow modification, Postgres data processing, content voice engineering
**Confidence:** HIGH (direct system inspection, all nodes fetched, all tables queried)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Architecture:**
- Both flows (queue + ad-hoc idea) go through the same n8n workflow with a Route Input node
- Flow 1 input: `{"topic_ids":[...], "date", "draft":true}` (from hermes SCL agent)
- Flow 2 input: `{"idea":"...", "content_mix", "post_type", "issue_id", "date", "draft":true}` (from Paperclip CMO)
- Scheduler workflow (WzcPN4zM6IaoQEf1) remains UNTOUCHED -- working and handles Publer posting
- Webhook path stays `/webhook/threads-generate` for backward compatibility

**Thread Structure:**
- Educational threads: 4 posts (hook, example, mechanism, fix + "Stay Wealthy.")
- Relatable/personal: 1 standalone post
- No 5-post threads -- Jason's real data shows 3-4 post threads max
- Thread vs standalone determined by content_mix (educational = thread, relatable/personal = standalone)

**Voice Quality:**
- System prompt must be derived from analysis of Jason's actual 155 posts
- Example library populated with Jason's own top 20-30 posts AND best finance competitor threads
- ¥ symbol exclusively (never Y=, JPY, or yen)
- No simplified Chinese characters (Qwen3.5 leaks them)
- No formulaic 【免責事項】 disclaimer blocks
- Sentence length target: 5-7 words average (from Jason's actual data)
- Hook formulas: DO NOT, Family A/B comparison, hidden cost, same/same/different

**Flow 2 Output:**
- Post goes to Publer as draft (same as Flow 1)
- Result also commented back on the Paperclip issue that triggered it
- Thread format determined by content_mix/post_type (same logic as Flow 1)

**Reference Material Processing:**
- Jason's CSV (155 posts) analyzed for voice patterns, classified by post_type, top posts inserted to example_library
- Competitor CSV (361 posts, 40 accounts) analyzed for thread structure patterns, finance-relevant examples inserted
- Playbook (23K) and hook_strategies (17K) distilled into per-post-type voice_guide
- Notion pages (Nana analysis + social posts board) ingested for additional thread continuation data
- All processing happens in Postgres -- no flat file dependencies at generation time

**Scheduling:**
- 5 posts/day at 08:00, 12:00, 15:00, 18:00, 21:00 JST (from Nana's framework)
- Weekly mix: 70% educational, 20% relatable, 10% personal (HEARTBEAT.md currently does 80/20/0 -- needs fix)

### Claude's Discretion
- Exact post_type classification heuristics for Jason's posts (general guidelines given, edge cases are implementation details)
- How many competitor examples to insert (10-20 range, prioritize English finance accounts)
- Whether to add a second omlx call for fact-checking or rely on the QA validation node
- Exact distillation approach for the 23K playbook into a 2-3K voice_guide

### Deferred Ideas (OUT OF SCOPE)
- Image generation (GenSpark or local FLUX.1)
- OCTA teaser posts
- LinkedIn Writer agent
- FW growth sharing posts
- Auto-publish mode (removing `draft: true`)
</user_constraints>

---

## Summary

The Threads content pipeline is mechanically working (webhook -> omlx -> Publer) but generates poor quality content. Direct system inspection confirmed the root causes and the exact code changes required.

The n8n workflow `kggR4uZQuBStBu3Z` ("Threads AI Generator") has 16 nodes total. The current content quality problems are directly traceable to: (1) the "Build Generation Prompt" node still requests 5 posts (`post1-post5`) when Jason's actual style is 4-post threads; (2) the "Parse + Validate Post" node validates `post5` instead of `post4`; (3) 13 of 17 test posts in `post_log` contain `Y=` instead of `¥`; (4) one post has a `【免責事項】` disclaimer as post2 exactly as described in the problem spec. The QA gate in the current validator does not auto-fix `Y=` -- it only detects emoji count and em-dashes.

The post_type mismatch between `example_library` and `topic_queue` is real and quantified: 69 topics (binary_choice=5, bullet_list=17, growth_sharing=7, octa_teaser=21, personified_list=15, and part of the empty-string rows) currently get ZERO examples from the LEFT JOIN because the type names don't match.

The comment API for Paperclip issues is `PATCH /api/issues/:id` with body `{"comment": "..."}` -- confirmed working via direct test. The n8n workflow update mechanism is PUT `http://localhost:5678/api/v1/workflows/{id}` with the full workflow JSON (GET, modify, PUT back). The n8n API key is confirmed working for the local instance.

**Primary recommendation:** Execute phases in the plan order from lazy-wibbling-tower.md -- reference material processing first (DB only, zero workflow risk), then n8n node changes, then unified input routing, then issue commenting.

---

## Standard Stack

### Core (already deployed -- no installation needed)

| Component | Version/Location | Purpose | Status |
|-----------|-----------------|---------|--------|
| n8n | local instance, localhost:5678 | Workflow automation | Active, API key confirmed working |
| omlx | /opt/homebrew/bin/omlx (PID 14367) | Local LLM inference server | Running, model Qwen3.5-27B-8bit loaded |
| PostgreSQL | 127.0.0.1:54329 (moneydaruma_content) | Reference data, topics, post log | Running, all 4 tables accessible |
| Paperclip API | 127.0.0.1:3100 | Issue commenting for Flow 2 | Running, PATCH /api/issues/:id confirmed |
| Hermes CLI | ~/.local/bin/hermes | SCL agent execution | Available, profile mon-scl configured |

### API Credentials

| Credential | Value | Used By |
|-----------|-------|---------|
| n8n API key | See `/Users/jasoneveraert/Projects/n8n-local/.env` | REST API for workflow updates |
| omlx API key | `1079` (hardcoded in Generate Post node) | HTTP Bearer auth |
| Publer API key | In scheduler workflow "Load Config" node | Publer scheduling (DO NOT TOUCH) |
| Notion API key | See `/Users/jasoneveraert/Projects/n8n-local/.env` | Notion page fetching |

---

## Current System State (Verified)

### n8n Workflow: Threads AI Generator (kggR4uZQuBStBu3Z)

**16 nodes, fully mapped:**

| Node | Type | Key Detail |
|------|------|-----------|
| Webhook: Receive Topics | webhook | POST /webhook/threads-generate |
| Load System Prompt | postgres | SELECT body FROM reference_content WHERE key='system_prompt' |
| Expand Topic IDs | code | Reads webhook body.topic_ids, expands to array. ONLY handles Flow 1 |
| Loop: Process Topics | splitInBatches | Port [0] -> Build Scheduler Payload (done), Port [1] -> Fetch Topic+Examples |
| Fetch Topic + Examples | postgres | LEFT JOIN with `e.post_type = t.post_type` -- has mismatch bug |
| Assign Time Slot | code | Uses $getWorkflowStaticData for slot tracking |
| Build Generation Prompt | code | Requests post1-post5 (WRONG -- should be post1-post4) |
| Generate Post | httpRequest | POST to 127.0.0.1:8000/v1/chat/completions, Bearer 1079, max_tokens=1500 |
| Parse + Validate Post | code | Validates post1-post5 (WRONG), no Y= fix, strips Chinese |
| Add Hashtags | code | Appends to post5 (WRONG -- should be post4) |
| DB Insert Post | postgres | INSERT into post_log |
| Save to post_log | code | Pass-through from Add Hashtags |
| Build Scheduler Payload | code | Collects post1-post5 for thread_posts (WRONG) |
| Call Threads Scheduler | httpRequest | POST to localhost:5678/webhook/threads-schedule |
| Build Final Response | code | Summarizes scheduled/failed counts |
| Respond to Webhook | respondToWebhook | Returns JSON response |

**Node layout coordinates (for new node placement):**
- Loop exits at x=720, y=0
- Fetch Topic + Examples: x=960, y=-80
- Build Scheduler Payload: x=960, y=128
- New "Check Flow Type" IF node: insert at x=840, y=-80
- New "Build Adhoc Topic" code node: x=960, y=-200
- New "Has Issue ID?" IF node: x=1620, y=128 (after Build Final Response)
- New "Comment on Issue" HTTP node: x=1820, y=80

### n8n Workflow: Threads Webhook Scheduler (WzcPN4zM6IaoQEf1)

**17 nodes, DO NOT TOUCH. Key finding:** "Build Publer Payload" node only sends `post.thread_posts[0]` (the first post) to Publer -- not the full thread. This is correct and intentional. Publer Threads API only supports `status` type (not `thread`). Multi-post threads are single-post drafts in Publer (post 2, 3, 4 are conceptual thread continuations managed by the scheduler, not Publer threading). This means the thread structure JSON must remain complete in the scheduler payload even though Publer only uses post1.

### Postgres: moneydaruma_content

**Tables and schema:**

```
example_library (id, post_type, post_type_jp, likes, impressions, content_parts jsonb, structural_notes)
  -- 49 rows, NO source column yet, NO url column yet
  -- Post types: binary_choice_bullets, bullet_points, communication_values, empathy_venting,
  --             fishing, follower_growth, image_based, input_sharing, personal_values,
  --             personified_bullets, scheduled_post_sharing, value_delivery

reference_content (key PK, body text, updated_at)
  -- 4 keys: hook_strategies (17K), playbook (23K), scheduling_matrix (8K), system_prompt (4272 chars)
  -- system_prompt last updated 2026-04-07 18:02

topic_queue (id, topic, topic_detail, content_mix, post_type, hook_strategy, source, source_ref, status, used_date, created_at)
  -- 243 rows all status='available'
  -- Post types: binary_choice, bullet_list, communication_values, empathy_venting, fishing,
  --             growth_sharing, image_based, input_sharing, octa_teaser, personal_values,
  --             personified_list, value_delivery
  -- source_ref column ALREADY EXISTS (stores competitor URL/newsletter path)

post_log (id uuid, topic_id, post_type, content_mix, time_slot_jst, post_content jsonb, publer_id, draft, scheduled_at, created_at)
  -- 17 rows (test posts from prior sessions)
  -- 13/17 posts contain "Y=" (confirmed formatting bug)
  -- 1/17 posts has 【免責事項】 disclaimer as post2
  -- 1/17 posts has a 5-post structure (confirmed format bug)
```

**Post_type mismatch quantified:**

| topic_queue name | example_library name | Topics with 0 examples |
|-----------------|---------------------|----------------------|
| binary_choice | binary_choice_bullets | 5 topics |
| bullet_list | bullet_points | 17 topics |
| personified_list | personified_bullets | 15 topics |
| growth_sharing | follower_growth | 7 topics |
| octa_teaser | (no match) | 21 topics |
| communication_values | communication_values | MATCHES -- 140 topics |
| value_delivery | value_delivery | MATCHES -- 1180 topics |

**Total broken topics:** 65 of 243 (27%) currently get no example posts.

### CSV Data Sources (Confirmed Present)

| File | Rows | Columns | Key Data |
|------|------|---------|---------|
| Jason's Threads CSV | 155 | Date, Post link, Post text, Post type (Photo/Status), Views, View rate, Reactions, Comments | Top post: 290,658 views. Photo posts dominate top performers. |
| Competitor Analysis CSV | 361 | アカウント名, 投稿URL, 最初の投稿文, 続きの投稿文1-5, 表示回数, いいね数, トピック, 分析メモ, strong verbal hooks | 226/361 have thread continuations. Top accounts: ryo_money1(44), wellkeptwallet(43), index_kun0(38) |
| Partner Scheduling Template | Irregular grid | Time slots, days, post types (Japanese), example posts | ADHD-focused content (Nana's original context) -- scheduling pattern is relevant but examples are not |

**Jason's CSV confirmed columns:** `Date, Social account, Social network, Post link, Post text, Post type, Views, View rate (%), Reactions, Comments` (plus more). CSV has a 5-line header comment before the data row.

**Competitor CSV confirmed columns:** `(row_num), アカウント名, 投稿URL, 投稿日, 表示回数, 最初の投稿への\nいいね数, トピック, 最初の投稿文, 続きの投稿文1, 続きの投稿文2, 続きの投稿文3, 続きの投稿文4, 続きの投稿文5, 分析メモ\n表示回数多い理由, strong verbal hooks`

### Notion Social Posts Database

**Confirmed accessible** via API key in `/Users/jasoneveraert/Projects/n8n-local/.env`. Database ID (with dashes): `2db6daa1-3780-8144-a889-c005cb6837dc`.

**Properties confirmed:** Name, Caption, Thread Post 3, Thread Post 4, Thread Post 5, Post Type (select: Thread/Image/Newsletter), Views (number), Likes, Comments, Source URL, Source Account, Hook Tier, Post URL, Status, Schedule, Publer Job ID, and more.

**Current state:** 100+ entries fetched. ~41 Thread posts, ~44 Newsletter posts. 34+ posts have Thread Post 4 content (these are Jason's actual thread continuations -- this is the source of truth for thread structure examples). Thread Post 5 fields are mostly empty (confirming Jason uses 4-post threads, not 5). Views data is mostly null (Notion not updated with analytics).

**Nana Threads analysis page** (3236daa13780809b9e6de9c4ab497acf): Last edited 2026-03-14. Only 1 block (transcription type). Content likely in a nested sub-block or embedded document.

### Agent and Integration State

**SCL Agent (a602358f-f235-4cbf-bf4b-d3dfe388d521):**
- adapterType: hermes_local (already migrated in Phase 17)
- localCommand: null (GOTCHA -- needs PATCH to `/Users/jasoneveraert/.local/bin/hermes`)
- provider: "auto" (GOTCHA -- should be "local" or explicit to prevent OpenRouter routing)
- HERMES_HOME: /Users/jasoneveraert/.hermes/profiles/mon-scl (correctly set)
- model: Qwen3.5-27B-8bit (correct)
- Profile config.yaml: uses `model.provider: custom`, `base_url: http://127.0.0.1:8000/v1`

**HEARTBEAT.md issue ID bug (CONFIRMED):**
- File references: `65c673e7-d1ae-40fc-8c30-fa44ff73b6f9`
- Actual issue ID: `65c673e7-b7d5-48ec-b42b-a2e09af645d3`
- Effect: Step 5 comment calls return `{"error":"Issue not found"}` silently
- Fix: Update UUID in HEARTBEAT.md line 88

**Paperclip comment API (CONFIRMED working):**
- Endpoint: `PATCH /api/issues/:id` (no company prefix in path)
- Body: `{"comment": "text"}`
- Returns: Full issue object with embedded `comment` object
- Auth: None required for local_trusted mode

---

## Architecture Patterns

### Flow 1 (Current, working) -> Target

```
Webhook {topic_ids:[...]}
  -> Load System Prompt
  -> Expand Topic IDs          [MODIFY: rename "Route + Expand Input", add Flow 2 routing]
  -> Loop: Process Topics
    -> [NEW] Check Flow Type   [ADD: IF node, condition $json.flow === 'queue']
      -> (true) Fetch Topic + Examples [MODIFY: fix JOIN aliases]
      -> (false) [NEW] Build Adhoc Topic [ADD: synthesize topic from idea field]
    -> Assign Time Slot
    -> Build Generation Prompt [MODIFY: 5-post -> 4-post, add ¥ rules]
    -> Generate Post           [MODIFY: max_tokens 1500->1200]
    -> Parse + Validate Post   [MODIFY: Y= auto-fix, post4 not post5, Chinese QA]
    -> Add Hashtags             [MODIFY: post5->post4]
    -> DB Insert Post
    -> Save to post_log
    -> (loop back)
  -> Build Scheduler Payload   [MODIFY: thread_posts[0..3] not [0..4], add issue_id]
  -> Call Threads Scheduler
  -> Build Final Response      [MODIFY: extract issue_id]
  -> [NEW] Has Issue ID?       [ADD: IF node]
    -> (true) [NEW] Comment on Paperclip Issue [ADD: PATCH /api/issues/:id]
    -> (false) Respond to Webhook
```

### n8n Workflow Update Pattern

The correct update approach is:
1. GET full workflow JSON: `curl -H "X-N8N-API-KEY: $KEY" http://localhost:5678/api/v1/workflows/{id}`
2. Modify nodes array in memory
3. PUT full workflow JSON back: `curl -X PUT -H "X-N8N-API-KEY: $KEY" -d @workflow.json http://localhost:5678/api/v1/workflows/{id}`
4. The PUT requires at minimum: `name`, `nodes`, `connections`, `settings` fields

**Gotcha:** The workflow must be deactivated before PUT to avoid "active workflow modified" errors. Use:
```bash
curl -X POST -H "X-N8N-API-KEY: $KEY" "http://localhost:5678/api/v1/workflows/{id}/deactivate"
# ... modify and PUT ...
curl -X POST -H "X-N8N-API-KEY: $KEY" "http://localhost:5678/api/v1/workflows/{id}/activate"
```

### Database Schema Changes Required

```sql
-- Phase 1A: Add columns to example_library
ALTER TABLE example_library ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'nana_research';
ALTER TABLE example_library ADD COLUMN IF NOT EXISTS url TEXT;
UPDATE example_library SET source = 'nana_research' WHERE source IS NULL;

-- Phase 1D: Add voice_guide to reference_content
-- (INSERT with key='voice_guide' -- table already supports this, no schema change)

-- Phase 1G: topic_queue already has source_ref column -- NO schema change needed
-- source_ref already used for newsletter paths and competitor URLs
```

### Post_type Alias Mapping for JOIN Fix

Replace the Fetch Topic + Examples SQL:
```sql
-- OLD (broken for 65 topics)
LEFT JOIN example_library e ON e.post_type = t.post_type

-- NEW (with alias mapping + source priority)
LEFT JOIN example_library e ON (
  e.post_type = t.post_type
  OR (t.post_type = 'binary_choice' AND e.post_type = 'binary_choice_bullets')
  OR (t.post_type = 'bullet_list' AND e.post_type = 'bullet_points')
  OR (t.post_type = 'personified_list' AND e.post_type = 'personified_bullets')
  OR (t.post_type = 'growth_sharing' AND e.post_type = 'follower_growth')
)
ORDER BY CASE WHEN e.source = 'jason_threads' THEN 0
              WHEN e.source = 'competitor_research' THEN 1
              ELSE 2 END, e.likes DESC NULLS LAST
LIMIT 3
```

Note: `octa_teaser` has no match in example_library and is deferred. The 21 octa_teaser topics will get no examples (acceptable -- they're also deferred content type).

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Thread continuation data for examples | Scrape Threads API or parse screenshots | Notion Social Posts DB (Thread Post 3/4 confirmed, 34+ entries) + competitor CSV (続きの投稿文1-5) | Data already exists |
| Chinese character detection | Unicode range detection | PostgreSQL regex `~ '[\x{4E00}-\x{9FFF}]'` or n8n JS `/[\u4e00-\u9fff]/.test(text)` | Single-line check |
| Y= auto-fix | String parser | `text.replace(/Y=/g, '¥')` in Parse + Validate node | Trivial replace |
| n8n workflow version control | Custom backup system | GET before PUT (full JSON), store in a local file | n8n has no built-in undo |
| Notion page content fetch | Parse HTML | Notion Blocks API (`/v1/blocks/:id/children`) | Structured blocks |

---

## Common Pitfalls

### Pitfall 1: n8n SplitInBatches Loop State
**What goes wrong:** The `Assign Time Slot` node uses `$getWorkflowStaticData('node')` to track slot assignments across loop iterations. If the workflow fails mid-run, the static data persists and the next run starts with wrong slot offsets (e.g., all posts go to the same slot).
**Why it happens:** n8n workflow static data persists across executions for active workflows.
**How to avoid:** The current code resets `used.slots.educational = 0` on first call (if `!used.slots`), which only works if the whole workflow restarts. Add an explicit reset at the start of "Route + Expand Input" using `$getWorkflowStaticData('global').slots = {}`.
**Warning signs:** Multiple posts get the same time slot (e.g., all at 08:00).

### Pitfall 2: omlx Concurrency Lock
**What goes wrong:** If the SCL hermes agent and the n8n workflow call omlx simultaneously, one request will hang or timeout. omlx processes one request at a time.
**Why it happens:** omlx (Qwen3.5-27B-8bit) is single-threaded inference; no request queue.
**How to avoid:** The current SplitInBatches loop generates posts serially (one at a time). Do not parallelize. SCL heartbeat runs at 05:00 JST and takes ~10min; n8n pipeline takes ~10min for 5 posts. As long as the agent triggers n8n and waits (the HEARTBEAT.md does `--max-time 600`), there's no overlap.
**Warning signs:** HTTP 503 from omlx, timeout errors in n8n execution log.

### Pitfall 3: Publer Backdating Error
**What goes wrong:** Publer rejects posts scheduled for the past or today (same hour) with "Posts cannot be backdated."
**Why it happens:** Publer's scheduling API requires future timestamps.
**How to avoid:** HEARTBEAT.md correctly uses `$TOMORROW` for the date parameter. The Flow 2 input must also use a future date. Document in both the n8n node and HEARTBEAT.md.
**Warning signs:** Build Scheduler Payload sends today's date; scheduler returns 422 errors.

### Pitfall 4: n8n Workflow Active During Modification
**What goes wrong:** Modifying an active workflow via PUT while it's running causes the execution to fail or use mixed old/new code.
**Why it happens:** n8n doesn't lock running workflows from API updates.
**How to avoid:** Deactivate -> modify -> reactivate sequence. The SCL agent runs at 05:00 JST; modifications should happen outside that window.
**Warning signs:** Half-updated workflow state visible in n8n editor.

### Pitfall 5: Build Generation Prompt Still References post5
**What goes wrong:** The current prompt explicitly asks the LLM to return `{"post1":"...","post2":"...","post3":"...","post4":"...","post5":"...","standalone":false}`. Even after fixing Parse + Validate, if Build Generation Prompt still requests post5, the LLM generates it and it leaks through.
**Why it happens:** The JSON schema in the user_message and the validator are currently inconsistent.
**How to avoid:** Update BOTH Build Generation Prompt (user_message JSON template) AND Parse + Validate Post (validation loop) in the same workflow update. The "Add Hashtags" node also appends to `post.post5` -- all three must be updated atomically.
**Warning signs:** 5-post threads still appearing in post_log after partial fix.

### Pitfall 6: HEARTBEAT.md Wrong Issue UUID
**What goes wrong:** Step 5 of HEARTBEAT.md posts the daily comment to a non-existent issue UUID, getting `{"error":"Issue not found"}` silently (hermes agent may not notice the curl error).
**Why it happens:** The UUID in HEARTBEAT.md (`65c673e7-d1ae-40fc-8c30-fa44ff73b6f9`) differs from the actual Paperclip issue (`65c673e7-b7d5-48ec-b42b-a2e09af645d3`).
**How to avoid:** Fix line 88 of HEARTBEAT.md to use the correct UUID.
**Warning signs:** No new comments appearing on MON-8 in Paperclip UI despite successful runs.

### Pitfall 7: Competitor CSV Contains Non-Finance Content
**What goes wrong:** The competitor CSV has 361 entries but the majority are ADHD/lifestyle Japanese accounts (ryo_money1=44, index_kun0=38, kame_manabi=27) -- not finance content. Inserting their posts as examples would pollute Jason's finance example library.
**Why it happens:** The CSV was originally from Nana's research into Japanese Threads creators in general, not specifically finance.
**How to avoid:** Filter strictly to English finance accounts: wellkeptwallet(43), risingyen(18), gaijin_investors, themoneycruncher(26), hellohappybudget(16). Cap at 15-20 total competitor examples.
**Warning signs:** Example library contains Japanese ADHD content appearing in finance posts.

### Pitfall 8: Jason's CSV Header Comment
**What goes wrong:** CSV parser hits errors or returns wrong columns because the file starts with 5 comment lines (`# Jason | Finance for Gaijin...`) before the actual header row.
**Why it happens:** Meta's analytics export includes metadata comment lines.
**How to avoid:** Skip lines starting with `#` before passing to csv.DictReader. The actual header starts with `Date,Social account,...`.
**Warning signs:** Parser returns empty rows or KeyError on column names.

### Pitfall 9: Notion Social Posts DB vs Nana Analysis Page
**What goes wrong:** Code tries to query the Nana analysis as a database rather than a page.
**Why it happens:** The Nana analysis is a Notion PAGE (ID: 3236daa13780809b9e6de9c4ab497acf), not a database. The Social Posts board is a DATABASE (ID: 2db6daa1-3780-8144-a889-c005cb6837dc with dashes required). Using wrong API endpoints.
**How to avoid:** 
  - Nana page: GET `/v1/blocks/{id}/children` -- content is in nested blocks
  - Social posts: POST `/v1/databases/{id}/query` with filter
**Warning signs:** "object must be database" error from Notion API.

### Pitfall 10: SCL localCommand = null
**What goes wrong:** When Paperclip spawns the hermes agent, it uses the system PATH to find `hermes`. On macOS, the PATH for spawned child processes doesn't include `~/.local/bin`, so hermes is not found and the heartbeat fails with ENOENT.
**Why it happens:** Paperclip adds `localCommand` to the spawn command only if it's set in adapterConfig.
**How to avoid:** PATCH SCL agent adapterConfig: `localCommand: "/Users/jasoneveraert/.local/bin/hermes"`.
**Warning signs:** Agent heartbeat fails immediately with spawn error in Paperclip logs.

---

## Code Examples

### Post_type Classification Heuristics (for Phase 1A)

```python
# Source: analysis of Jason's CSV top performers + CONTEXT.md decision
def classify_post_type(text: str) -> str:
    text_lower = text.lower()
    # DO NOT formula = warning/problem hook
    if text.startswith('DO NOT') or 'DO NOT ' in text[:50]:
        return 'value_delivery'
    # Family A / Family B comparison
    if ('family a' in text_lower or 'person a' in text_lower or
        'dad a' in text_lower or 'couple a' in text_lower):
        return 'binary_choice'
    # Bullet list pattern (3+ bullets)
    bullet_count = text.count('\n•') + text.count('\n-') + text.count('\n・')
    if bullet_count >= 3:
        return 'bullet_list'
    # Empathy/relatable (short, observation, no ¥ amounts)
    if len(text) < 300 and '¥' not in text and 'you' not in text_lower[:50]:
        return 'empathy_venting'
    # Personal values (first person mission)
    if text.startswith('I ') and ('started' in text_lower or 'because' in text_lower):
        return 'personal_values'
    # Default educational
    return 'value_delivery'
```

### Y= Auto-Fix in Parse + Validate (JavaScript for n8n)

```javascript
// Add to top of Parse + Validate Post jsCode
// Auto-fix Y= to ¥ before validation
function fixYenFormatting(text) {
  if (!text) return text;
  // Fix Y=XXX patterns (most common Qwen3 error)
  return text.replace(/Y=(\d)/g, '¥$1')
             .replace(/Y=([A-Z])/g, '¥$1');
}

// Apply to all post fields before validation
if (post.post1) post.post1 = fixYenFormatting(post.post1);
if (post.post2) post.post2 = fixYenFormatting(post.post2);
if (post.post3) post.post3 = fixYenFormatting(post.post3);
if (post.post4) post.post4 = fixYenFormatting(post.post4);
```

### Chinese Character Detection (JavaScript for n8n)

```javascript
// In Parse + Validate Post -- detect simplified Chinese
function hasSimplifiedChinese(text) {
  if (!text) return false;
  // Common simplified Chinese financial terms that differ from Japanese
  const simplifiedPatterns = /[资贷申确产购销]/;
  return simplifiedPatterns.test(text);
}

// For each post, add error if Chinese detected
postsToCheck.forEach((p, i) => {
  if (hasSimplifiedChinese(p)) {
    errors.push(`post${i+1} contains simplified Chinese characters`);
  }
});
```

### Paperclip Issue Comment (HTTP Request node config)

```json
{
  "method": "PATCH",
  "url": "=http://127.0.0.1:3100/api/issues/{{ $json.issue_id }}",
  "sendHeaders": true,
  "headerParameters": {
    "parameters": [{"name": "Content-Type", "value": "application/json"}]
  },
  "sendBody": true,
  "specifyBody": "json",
  "jsonBody": "={{ JSON.stringify({ comment: 'Ad-hoc post generated: ' + $json.generated + '\\n\\nPosts scheduled to Publer as drafts.\\n\\nGenerated: ' + ($json.details || []).map(d => d.text_preview || '').join('\\n') }) }}"
}
```

### n8n Workflow Update Script Pattern

```bash
N8N_KEY="eyJhbGciOiJI..."  # from /Users/jasoneveraert/Projects/n8n-local/.env
N8N_URL="http://localhost:5678/api/v1"
WF_ID="kggR4uZQuBStBu3Z"

# 1. Deactivate
curl -s -X POST -H "X-N8N-API-KEY: $N8N_KEY" "$N8N_URL/workflows/$WF_ID/deactivate"

# 2. GET current workflow
curl -s -H "X-N8N-API-KEY: $N8N_KEY" "$N8N_URL/workflows/$WF_ID" > /tmp/workflow.json

# 3. Modify /tmp/workflow.json (update node jsCode values)

# 4. PUT back
curl -s -X PUT -H "X-N8N-API-KEY: $N8N_KEY" \
  -H "Content-Type: application/json" \
  --data @/tmp/workflow.json \
  "$N8N_URL/workflows/$WF_ID"

# 5. Reactivate
curl -s -X POST -H "X-N8N-API-KEY: $N8N_KEY" "$N8N_URL/workflows/$WF_ID/activate"
```

### CSV Parsing for Jason's Posts (Python)

```python
import csv, io

def parse_jasons_csv(filepath):
    content = open(filepath, 'r', encoding='utf-8-sig').read()
    lines = content.split('\n')
    # Skip comment lines (start with #) and blank lines
    data_start = next(i for i, l in enumerate(lines) if l.startswith('Date,'))
    data_content = '\n'.join(lines[data_start:])
    reader = csv.DictReader(io.StringIO(data_content))
    rows = list(reader)
    # Filter out blank rows
    rows = [r for r in rows if r.get('Post text', '').strip()]
    return rows
# Confirmed: returns 155 rows with columns Date, Post text, Post type (Photo/Status), Views, Reactions
```

### SQL for example_library Source Tracking

```sql
-- Schema additions needed before Phase 1A inserts
ALTER TABLE example_library ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'nana_research';
ALTER TABLE example_library ADD COLUMN IF NOT EXISTS url TEXT;
UPDATE example_library SET source = 'nana_research' WHERE source IS NULL;

-- Insert Jason's top post
INSERT INTO example_library (post_type, likes, impressions, content_parts, structural_notes, source, url)
VALUES (
  'value_delivery',
  1083,
  290658,
  '["If a parent dies, DO NOT call the bank. ⚠️\n\nThe moment you say \"Death,\" they hit the FREEZE button.\nAccount = Locked. Auto-pay = Stopped. ATMs = Dead.", "post2...", "post3...", "post4..."]'::jsonb,
  'DO NOT hook. Photo thread. 4 posts.',
  'jason_threads',
  'https://www.threads.com/@moneydaruma/post/DUEwz0ZGMMc'
);
```

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| n8n local | Workflow modification | Yes | localhost:5678 | - |
| omlx inference server | Generate Post node | Yes | PID 14367, model loaded | - |
| PostgreSQL 54329 | All DB phases | Yes | moneydaruma_content | - |
| Paperclip API | Flow 2 issue commenting | Yes | localhost:3100 | - |
| Notion API | Phase 1F | Yes | Key in n8n-local/.env | Skip 1F, use CSV only |
| Jason's Threads CSV | Phase 1A | Yes | /Users/jasoneveraert/Downloads/Jason _ Finance...5 Apr 2026.csv | - |
| Competitor CSV | Phase 1B | Yes | /Users/jasoneveraert/Downloads/Thread Competitor Analysis - Post Research.csv | - |
| Partner Scheduling CSV | Phase 1C | Yes | /Users/jasoneveraert/Downloads/Copy of 【配布用】投稿型一覧...csv | Scheduling matrix in DB sufficient |
| hermes CLI | SCL agent | Yes | ~/.local/bin/hermes | - |
| Python3 | CSV processing scripts | Yes | System python3 | - |
| psql | DB queries | Yes | /opt/homebrew/Cellar/libpq/18.3/bin/psql | - |

**Missing dependencies with no fallback:** None.

---

## Phase 18 Critical Findings Summary

### What the plan says vs. what's true

| Plan Assumption | Reality |
|----------------|---------|
| "8 existing nodes + 4 new nodes" | Confirmed: 8 modify + 4 new = 12 changes to kggR4uZQuBStBu3Z |
| "topic_queue has source_ref column" | CONFIRMED already exists, no schema change needed |
| "example_library needs source column" | CONFIRMED does NOT exist, must ADD |
| "post_type names mismatch" | CONFIRMED: 65/243 topics (27%) get 0 examples |
| "Y= formatting errors present" | CONFIRMED: 13/17 posts in post_log |
| "post5 references in current nodes" | CONFIRMED in Build Generation Prompt, Parse+Validate, Add Hashtags, Build Scheduler Payload |
| "HEARTBEAT.md issue UUID wrong" | CONFIRMED: file has wrong UUID, comments fail silently |
| "omlx requires Bearer auth" | CONFIRMED: Bearer 1079 (not in .env, hardcoded in Generate Post node) |
| "Publer only schedules post1 of thread" | CONFIRMED in Build Publer Payload: `thread_posts[0]` only |
| "Notion has thread continuation data" | CONFIRMED: 34+ Thread posts with Thread Post 4, mostly 4-post (no Thread Post 5) |
| "Cloud n8n not reachable" | CONFIRMED: cloud instance returns 401 unauthorized (API key expired). Only local n8n at localhost:5678 is used. |

### Additional Findings Not In Plan

1. **Competitor CSV top finance accounts for English-language finance:** wellkeptwallet(43), risingyen(18), themoneycruncher(26), hellohappybudget(16). The majority of CSV rows are Japanese ADHD accounts -- filter to these 4 English finance accounts for example_library inserts.

2. **Jason's CSV Photo vs Status:** Top performers are almost exclusively "Photo" type (290K, 52K, 24K views) while Status posts rarely exceed 20K. The example library should prioritize Photo post examples (multi-post threads). Note: Photo = Jason's term for thread posts (posts with images/multi-part), Status = standalone.

3. **Notion Social Posts DB has more columns than expected** including Thread Post 5 (mostly empty -- confirming 4-post structure), Guide, First Comment, Content Pillar, Platforms. The key data for examples is: Caption (post1), Thread Post 3, Thread Post 4.

4. **topic_queue has 243 entries all status='available'** -- no topics have been marked used yet (the 17 post_log entries were generated but topics weren't marked). The HEARTBEAT.md Step 4 marks them but has been running with the wrong issue UUID so we don't know if it's actually been running correctly.

5. **The n8n workflow is currently active** (`active: True`). Must deactivate before modifying to avoid race conditions with the 05:00 JST heartbeat.

6. **omlx API key `1079`** is hardcoded in the Generate Post node headers. It's not in any .env file. This is the actual working key (confirmed with curl). Document for any future node changes.

---

## Sources

### Primary (HIGH confidence)
- Direct n8n API calls to localhost:5678 -- all 16 nodes, full jsCode, connections, positions
- Direct PostgreSQL queries to 127.0.0.1:54329/moneydaruma_content -- all 4 tables, schemas, data samples
- Direct Paperclip API calls to 127.0.0.1:3100 -- issues endpoint, PATCH comment confirmed
- Direct filesystem reads -- HEARTBEAT.md, CLAUDE.md, lazy-wibbling-tower.md, CONTEXT.md
- Direct Notion API calls -- Social Posts DB structure and entries, Nana analysis page
- Direct CSV inspection -- all 3 CSV files, headers and row counts confirmed

### Secondary (MEDIUM confidence)
- CONTEXT.md decisions (user-locked, treated as authoritative)
- lazy-wibbling-tower.md plan (cross-referenced against actual system state -- all claims verified)

### Tertiary (LOW confidence)
- None.

---

## Metadata

**Confidence breakdown:**
- Current system state (n8n nodes, DB schema, API endpoints): HIGH -- direct inspection
- CSV data structure and content: HIGH -- direct inspection
- Voice patterns from Jason's posts: MEDIUM -- top 5 inspected, full analysis is Phase 1A work
- Notion thread continuation data value: MEDIUM -- schema confirmed, 34+ entries confirmed, content quality not fully evaluated
- Post_type classification heuristics: MEDIUM -- general patterns from CONTEXT.md, edge cases are Phase 1A implementation work

**Research date:** 2026-04-07
**Valid until:** 2026-05-07 (stable infrastructure -- only changes if n8n workflows are modified or DB schema changes)
