# Phase 18: MoneyDaruma Threads Content Pipeline v2 - Context

**Gathered:** 2026-04-07
**Status:** Ready for planning
**Source:** PRD Express Path (lazy-wibbling-tower.md + interactive session)

<domain>
## Phase Boundary

Rebuild the MoneyDaruma Threads content generation pipeline to produce posts that match Jason's actual voice (290K+ views on top posts), properly process all reference material, unify two input flows through one n8n workflow, and add QA gates for quality control.

The pipeline is mechanically working (webhook -> omlx -> Publer drafts). This phase fixes content quality and adds features, not plumbing.

**Delivers:**
1. Properly processed reference material in Postgres (Jason's real posts, competitor thread structures, distilled playbook/hooks)
2. Voice-locked system prompt derived from actual post analysis
3. Unified n8n workflow accepting both daily queue (Flow 1) and ad-hoc Paperclip issues (Flow 2)
4. QA validation gate (Chinese chars, ¥ formatting, thread structure enforcement)
5. Trending topic ingestion path for ongoing content expansion

</domain>

<decisions>
## Implementation Decisions

### Architecture
- Both flows (queue + ad-hoc idea) go through the same n8n workflow with a Route Input node
- Flow 1 input: `{"topic_ids":[...], "date", "draft":true}` (from hermes SCL agent)
- Flow 2 input: `{"idea":"...", "content_mix", "post_type", "issue_id", "date", "draft":true}` (from Paperclip CMO)
- Scheduler workflow (WzcPN4zM6IaoQEf1) remains UNTOUCHED -- working and handles Publer posting
- Webhook path stays `/webhook/threads-generate` for backward compatibility

### Thread Structure
- Educational threads: 4 posts (hook, example, mechanism, fix + "Stay Wealthy.")
- Relatable/personal: 1 standalone post
- No 5-post threads -- Jason's real data shows 3-4 post threads max
- Thread vs standalone determined by content_mix (educational = thread, relatable/personal = standalone)

### Voice Quality
- System prompt must be derived from analysis of Jason's actual 155 posts
- Example library populated with Jason's own top 20-30 posts AND best finance competitor threads
- ¥ symbol exclusively (never Y=, JPY, or yen)
- No simplified Chinese characters (Qwen3.5 leaks them)
- No formulaic 【免責事項】 disclaimer blocks
- Sentence length target: 5-7 words average (from Jason's actual data)
- Hook formulas: DO NOT, Family A/B comparison, hidden cost, same/same/different

### Flow 2 Output
- Post goes to Publer as draft (same as Flow 1)
- Result also commented back on the Paperclip issue that triggered it
- Thread format determined by content_mix/post_type (same logic as Flow 1)

### Reference Material Processing
- Jason's CSV (155 posts) analyzed for voice patterns, classified by post_type, top posts inserted to example_library
- Competitor CSV (361 posts, 40 accounts) analyzed for thread structure patterns, finance-relevant examples inserted
- Playbook (23K) and hook_strategies (17K) distilled into per-post-type voice_guide
- Notion pages (Nana analysis + social posts board) ingested for additional thread continuation data
- All processing happens in Postgres -- no flat file dependencies at generation time

### Scheduling
- 5 posts/day at 08:00, 12:00, 15:00, 18:00, 21:00 JST (from Nana's framework)
- Weekly mix: 70% educational, 20% relatable, 10% personal (HEARTBEAT.md currently does 80/20/0 -- needs fix)

### Claude's Discretion
- Exact post_type classification heuristics for Jason's posts (general guidelines given, edge cases are implementation details)
- How many competitor examples to insert (10-20 range, prioritize English finance accounts)
- Whether to add a second omlx call for fact-checking or rely on the QA validation node
- Exact distillation approach for the 23K playbook into a 2-3K voice_guide

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Data Sources (read-only, not in repo)
- `/Users/jasoneveraert/Downloads/Jason _ Finance for Gaijin 🇯🇵 (Threads) ∙ Post Insights ∙ 6 Jan 2026 - 5 Apr 2026.csv` -- Jason's 155 real Threads posts with views/reactions/text
- `/Users/jasoneveraert/Downloads/Thread Competitor Analysis - Post Research.csv` -- 361 competitor posts with full thread continuations (投稿文1-5)
- `/Users/jasoneveraert/Downloads/Copy of 【配布用】投稿型一覧（コピーして使用） - 投稿スケジューリング.csv` -- Partner scheduling template

### Postgres (moneydaruma_content on port 54329)
- `reference_content.system_prompt` -- current 4K system prompt (already rewritten, needs Phase 1E update)
- `reference_content.playbook` -- 23K post-type playbook from partner
- `reference_content.hook_strategies` -- 17K hook strategy guide from partner
- `reference_content.scheduling_matrix` -- 8K scheduling framework from partner
- `example_library` -- 49 current examples (Nana research, to be augmented with Jason's posts)
- `topic_queue` -- 243 available topics
- `post_log` -- 17 test posts from prior sessions

### n8n Workflows
- Workflow `kggR4uZQuBStBu3Z` -- "Threads AI Generator" (MODIFY: 8 existing nodes + 4 new nodes)
- Workflow `WzcPN4zM6IaoQEf1` -- "Threads Webhook Scheduler (Publer)" (DO NOT TOUCH)

### Agent Files
- `/Users/jasoneveraert/Projects/MoneyDaruma/agents/social-community-lead/HEARTBEAT.md` -- SCL agent daily heartbeat script
- Paperclip agent `a602358f-f235-4cbf-bf4b-d3dfe388d521` -- SCL agent config

### Notion (via Notion MCP)
- Nana Threads analysis: `https://www.notion.so/money-daruma/Nana-Threads-3236daa13780809b9e6de9c4ab497acf`
- Social posts board: `https://www.notion.so/money-daruma/Notionsocial-Posts-2db6daa1378081d69897d59391ffe82d`

### Plan Detail
- `/Users/jasoneveraert/.claude-work/plans/lazy-wibbling-tower.md` -- full architecture, node-by-node changes, execution order

</canonical_refs>

<specifics>
## Specific Ideas

### Post_type Name Mismatch
The example_library uses names like `binary_choice_bullets`, `bullet_points`, `personified_bullets` while topic_queue uses `binary_choice`, `bullet_list`, `personified_list`. The Fetch Topic + Examples SQL JOIN needs alias mapping.

### Publer Threading Limitation
Publer API only supports "status" type for Threads (not "thread"). Multi-post threads are conceptual (they appear as thread continuations to the reader) but are scheduled as individual status posts at staggered times. The workflow handles this correctly already.

### omlx Concurrency
omlx (Qwen3.5-27B-8bit) processes one request at a time. The hermes agent and n8n workflow cannot call omlx simultaneously without timeout. The current SplitInBatches loop handles this correctly (serial generation).

### Jason's Voice Fingerprint (from CSV analysis)
- Average sentence length: 5.4 words
- Top hook formula by views: Problem/Warning (10/30 top posts)
- Photo (thread) posts get 5.8x more views than Status (standalone)
- ¥ formatting: ¥200M / ¥4.5M / ¥25万 / ¥600,000 (consistent)
- Emoji usage: 46.7% of posts have emoji in first line
- Hashtags used in only 10% of top posts
- "Stay Wealthy." sign-off with period

</specifics>

<deferred>
## Deferred Ideas

- **Image generation**: GenSpark or local FLUX.1 for post images (Nana uses AI images, ~$200/month cloud). Deferred until content quality is proven.
- **OCTA teaser posts**: "Dropping at 6:18pm" preview posts. Deferred -- not in Jason's top performers.
- **LinkedIn Writer agent** (Plan 04): blocked on Jason providing LinkedIn template. Separate workflow entirely.
- **FW growth sharing posts**: follower milestone announcements. Deferred until follower growth is measurable.
- **Auto-publish mode**: Removing `draft: true` for proven-quality posts. Deferred for at least 2 weeks of shadow mode review.

</deferred>

---

*Phase: 18-moneydaruma-threads-content-pipeline-v2*
*Context gathered: 2026-04-07 via PRD Express Path*
