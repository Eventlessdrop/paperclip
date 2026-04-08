# Phase 20: Meta Threads API Integration - Context

**Gathered:** 2026-04-08
**Status:** Ready for planning
**Source:** PRD Express Path (plan file + user session)

<domain>
## Phase Boundary

Replace Publer for Threads posting with the Meta Threads API. Enables native threaded posts (reply_to_id chaining), engagement analytics (views/likes/replies/reposts), and a Paperclip human review gate before publishing.

**Delivers:**
1. Long-lived Meta API token + auto-refresh cron
2. n8n "Threads Direct Publisher" workflow (4-post threads via reply_to_id)
3. n8n "Threads Analytics Pull" workflow (daily metrics into post_log)
4. Paperclip human review gate (daily review issue, approve/reject per post)
5. Schema migration 004 (threads_id, permalink, views, likes, replies, reposts, quotes)
6. Generator workflow rewired to review gate instead of Publer scheduler

</domain>

<decisions>
## Implementation Decisions

### Credentials
- All stored in macOS Keychain (already done): threads-meta-app-id, threads-app-id, threads-app-secret, threads-access-token
- Retrieve via: `security find-generic-password -a "$USER" -s "threads-access-token" -w`

### Token Strategy
- Exchange test token for long-lived (60 days) immediately
- Auto-refresh cron every 50 days (10-day buffer)
- Store refreshed token back in Keychain

### Threaded Posting
- Meta API two-step: create container + publish
- 4-post thread = 8 API calls (create+publish x 4, with reply_to_id chaining)
- Rate limit: 250 posts/24h (we use ~20-40/day)
- Standalone posts: 2 API calls (create+publish, no reply_to_id)

### Human Review Gate
- n8n generates content -> post_log with review_status='pending'
- Creates Paperclip issue with full thread preview
- Jason approves/rejects per post via issue comments
- SCL agent detects approval -> triggers Threads Direct Publisher
- Replaces "post directly to Publer as draft" flow

### Analytics
- Daily pull via cron or n8n scheduled workflow
- Metrics: views, likes, replies, reposts, quotes
- 24h lag on insights data (Meta's documented delay)
- UPDATE post_log with metrics, track metrics_pulled_at

### Publer Role
- Becomes optional calendar view only
- No longer the posting mechanism
- Existing Publer scheduler workflow (WzcPN4zM6IaoQEf1) remains but is not called by default

### Claude's Discretion
- Exact n8n node structure for the publisher workflow
- Whether analytics pull is an n8n workflow or a standalone script
- Review issue formatting details
- How the SCL agent parses approve/reject comments

</decisions>

<canonical_refs>
## Canonical References

### Credentials (macOS Keychain)
- `threads-meta-app-id`, `threads-app-id`, `threads-app-secret`, `threads-access-token`

### Meta Threads API
- Base: `https://graph.threads.net/v1.0`
- Create: `POST /me/threads` (text, media_type=TEXT, reply_to_id)
- Publish: `POST /me/threads_publish` (creation_id)
- Insights: `GET /{id}/insights?metric=views,likes,replies,reposts,quotes`
- List: `GET /me/threads?fields=id,text,timestamp,permalink`
- Profile: `GET /me?fields=id,username`
- Token exchange: `GET /access_token?grant_type=th_exchange_token`
- Token refresh: `GET /refresh_access_token?grant_type=th_refresh_token`

### Existing Infrastructure
- n8n Generator: workflow kggR4uZQuBStBu3Z (21 nodes, active)
- n8n Publer Scheduler: workflow WzcPN4zM6IaoQEf1 (DO NOT DELETE, keep as optional)
- Postgres: moneydaruma_content on port 54329
- SCL agent: a602358f, HEARTBEAT.md at ~/Projects/MoneyDaruma/agents/social-community-lead/
- Paperclip API: http://127.0.0.1:3100

</canonical_refs>

<deferred>
## Deferred Ideas

- Image/carousel posting via Threads API (media_type=IMAGE)
- Threads keyword search for trend detection
- Auto-publish mode (skip review after 200+ error-free posts)
- Cross-posting to Instagram via threads_share_to_instagram

</deferred>

---

*Phase: 20-meta-threads-api-integration*
*Context gathered: 2026-04-08 via PRD Express Path*
