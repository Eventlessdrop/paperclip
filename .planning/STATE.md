---
gsd_state_version: 1.0
milestone: v1.0
milestone_name: milestone
status: Phase complete — ready for verification
stopped_at: "Completed 20-04-PLAN.md (checkpoint: awaiting E2E human verify)"
last_updated: "2026-04-10T07:36:54.718Z"
last_activity: 2026-04-10
progress:
  total_phases: 9
  completed_phases: 8
  total_plans: 25
  completed_plans: 24
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-03-27)

**Core value:** Agents reliably execute work autonomously without crashing, looping, or requiring human intervention.
**Current focus:** Phase 20 — meta-threads-api-integration

## Current Position

Phase: 20 (meta-threads-api-integration) — EXECUTING
Plan: 4 of 4
Milestone v2.1 complete. All 5 phases (8-12) shipped, 10 plans executed, 13 requirements satisfied.

## Performance Metrics

**By Milestone:**

| Milestone | Phases | Plans | Timeline | Commits |
|-----------|--------|-------|----------|---------|
| v1.0 Overnight Reliability | 3 | 7 | 2026-03-20 to 2026-03-22 | ~40 |
| v2.0 RenAI Agent Enablement | 6 | 16 | 2026-03-22 to 2026-03-24 | 79 |
| v2.1 Runtime Validation & Platform Hardening | 5 | 10 | 2026-03-24 to 2026-03-27 | 64 |

**Totals:** 14 phases, 33 plans, ~183 commits across 3 milestones in 7 days
| Phase 13-upstream-merge P01 | 15 | 2 tasks | 234 files |
| Phase 13-upstream-merge P02 | 41 | 2 tasks | 9 files |
| Phase 14 P01 | 5 | 2 tasks | 2 files |
| Phase 14 P02 | 15 | 2 tasks | 3 files |
| Phase 14-agent-reliability-ii P03 | 12 | 2 tasks | 2 files |
| Phase 15-moneydaruma-social-community-lead-activation P01 | 6 | 2 tasks | 3 files |
| Phase 15-moneydaruma-social-community-lead-activation P02 | 7 | 1 tasks | 0 files |
| Phase 15.1-pipeline-resilience-standing-issues-and-dynamic-backoff-gate-fix P02 | 3 | 2 tasks | 4 files |
| Phase 15.1-pipeline-resilience-standing-issues-and-dynamic-backoff-gate-fix P01 | 8 | 2 tasks | 4 files |
| Phase 16 P01 | 35 | 1 tasks | 240 files |
| Phase 17 P01 | 4 | 2 tasks | 22 files |
| Phase 17-hermes-adapter-migration P02 | 35 | 2 tasks | 8 files |
| Phase 17 P03 | 30 | 2 tasks | 16 files |
| Phase 18 P01 | 35 | 2 tasks | 3 files |
| Phase 18-moneydaruma-threads-content-pipeline-v2 P02 | 8 | 1 tasks | 0 files |
| Phase 18-moneydaruma-threads-content-pipeline-v2 P03 | 35 | 2 tasks | 2 files |
| Phase 18-moneydaruma-threads-content-pipeline-v2 P04 | 7 | 2 tasks | 1 files |
| Phase 20-meta-threads-api-integration P01 | 3m | 2 tasks | 3 files |
| Phase 20-meta-threads-api-integration P02 | 35 minutes | 1 tasks | 2 files |
| Phase 20-meta-threads-api-integration P03 | 15 minutes | 2 tasks | 4 files |
| Phase 20-meta-threads-api-integration P04 | 2 min | 1 tasks | 2 files |

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.

- [Phase 13-upstream-merge]: Cede migration idx 44-45 to upstream by removing artifacts before merge; regenerate as 0046 in Plan 02
- [Phase 13-upstream-merge]: Fork migration cede pattern: remove local artifacts before merge so upstream's indices auto-merge cleanly
- [Phase 13-upstream-merge]: Migration 0046 contains only agent_health_state -- agent_learnings in 0031 and platform_settings in 0028 must be excluded to avoid double-apply
- [Phase 13-upstream-merge]: After upstream merge with local schema extensions, always verify drizzle-kit delta excludes tables already in earlier local migrations
- [Phase 14]: MAX_RETRIES=4: permanent gate fires on 5th failure (was 3rd), giving agents more headroom for transient LM Studio issues
- [Phase 14]: server_restart added to CLEAN_EXIT_CODES: tsx watch restarts during dev are infrastructure events, not agent bugs
- [Phase 14]: CoS suppressThinking=true and maxContextTokens=98304: eliminates invisible Qwen3 thinking token overhead and aborts context at 93K before LM Studio memory pressure
- [Phase 14]: Move checkEndpointRepetition before executeTool so zero API calls execute after detection; threshold lowered from 5 to 4
- [Phase 14-03]: Summary view bypasses actorCanReadConfigurationsForCompany -- safe because slim projection never includes sensitive fields
- [Phase 14-03]: Field hint slices to 6 keys from first array item -- enough LLM orientation without inflating truncation header
- [Phase 15-01]: n8n API key sourced from macOS keychain 'n8n-local-api-key' with public-api JWT audience; activation uses POST /activate not PATCH
- [Phase 15-01]: Audit issue (MON-8) in in_progress status required for non-CEO/CoS agents to pass heartbeat idle check; kept permanently in in_progress
- [Phase 15-02]: Smoke test failed: Qwen3-32B exits after step 1 context check (2 API calls) without proceeding to Daily Threads Generation; HEARTBEAT.md needs mandatory step 2 instruction
- [Phase 15-02]: Rollback applied: agent re-paused + n8n workflow WzcPN4zM6IaoQEf1 deactivated; Plan 03 blocked until smoke test passes
- [Phase 15.1]: Auto-clear only targets lmstudio_connection_error and lmstudio_api_error -- not stuck_loop or endpoint_repetition which indicate agent logic bugs
- [Phase 15.1]: CEO backup delegation capped at 3 assignments per heartbeat to prevent flooding when CoS is stalled
- [Phase 15.1]: Standing issues use in_progress status with [Standing] prefix: agents identify their fallback work and prioritize non-standing issues when available
- [Phase 16]: Cede migration idx 46-48 to upstream; agent_health_state regenerates as 0049 in Plan 02
- [Phase 16]: Replace dynamic hermes import workaround with upstream static import pattern (hermes 0.3.0 supports static imports)
- [Phase 16]: deriveTaskKeyWithHeartbeatFallback replaces deriveTaskKey at learnings injection point (upstream preferred function name)
- [Phase 17-01]: Scaffold 11 new profiles (not 14): plan count was arithmetic error; 4 existing mon-* profiles already had complete structure from prior session
- [Phase 17-01]: Existing 4 SOUL.md files (mon-ceo, mon-cl, mon-cmo, mon-scl) left untouched: all had complete 6-section structure matching template per D-05
- [Phase 17-02]: instructionsBundleMode managed for hermes_local requires instructionsFilePath in PATCH payload -- mode is derived from path location, not stored directly
- [Phase 17-02]: replaceAdapterConfig for managed agents: must include instructionsFilePath or bundle mode is stripped; two-PATCH approach safer (replace config, then add file path)
- [Phase 17-03]: SOUL.md Security section must not contain 'ignore previous instructions' -- Hermes prompt injection scanner blocks SOUL.md if this phrase appears; fixed in all 15 profiles with 'override your role' phrasing
- [Phase 17-03]: mon-ceo .env had ren-ceo personal tokens (Telegram, Discord, Gateway) despite scaffolding from ren-ceo template -- cleaned to minimal 3-line version; all other mon-*/ev-* profiles should be audited if personal tokens are a concern
- [Phase 18-01]: Score posts as views + reactions*100 (reactions carry more engagement weight than raw views)
- [Phase 18-01]: Binary_choice classifier uses multi-line regex since Jason's format puts "Person A:" on its own line
- [Phase 18-01]: voice_guide at 6K chars (above 4K target) -- all content load-bearing for LLM generation quality
- [Phase 18-01]: Notion direct text-match rate low (1 of 28) -- Jason's Notion captions differ in wording from CSV "Post text"; Notion-only entries added instead
- [Phase 18-02]: Use actual voice analysis stats (8.2 avg words, 49.7% emoji) instead of CONTEXT.md estimates -- corrects 5.4-word estimate that was off by 50%
- [Phase 18-02]: Include anti-recommendations for question hooks (552 avg views) and numbered list hooks (591 avg views) to actively steer omlx away from low-performers
- [Phase 18-moneydaruma-threads-content-pipeline-v2]: n8n workflow rename requires updating both node name field AND connections map key -- they are separate
- [Phase 18-moneydaruma-threads-content-pipeline-v2]: n8n PUT /api/v1/workflows/:id only accepts name, nodes, connections, settings -- strip all other fields
- [Phase 18-moneydaruma-threads-content-pipeline-v2]: adapterConfig PATCH used Python urllib (not jq) because promptTemplate has literal control chars that jq rejects
- [Phase 18-moneydaruma-threads-content-pipeline-v2]: Personal posts scheduled Mon/Wed/Fri via date +%u check in HEARTBEAT.md -- simpler than counter, self-corrects on restart
- [Phase 19-02]: flow_source DEFAULT 'queue' with explicit backfill UPDATE -- clarifies intent even though DEFAULT alone handles new rows
- [Phase 19-02]: Low-queue alert dedup via /tmp sentinel file (date-keyed) -- avoids DB dependency in HEARTBEAT.md bash, matches hermes agent environment constraints
- [Phase 19-02]: backup-n8n-workflow.sh reads API key from macOS keychain (security find-generic-password) -- consistent with existing backup-content-db.sh pattern
- [Phase 20-01]: Token was already long-lived -- refreshed via th_refresh_token instead of exchanging; exchange endpoint rejects long-lived tokens
- [Phase 20-01]: threads_delete permission requires Meta App Review -- delete step skipped; test post lives but not a blocker for downstream plans
- [Phase 20-01]: launchd runs day 1 and 21 of each month as ~50-day cadence approximation for 60-day token expiry
- [Phase 20-02]: helpers.httpRequest (not $helpers) in n8n Code sandbox; $('NodeName') to read upstream node output; SplitInBatches done output is {success:true}, use $('NodeName').all()
- [Phase 20-02]: 10s create-to-publish wait required for Threads API threading; 1s was too short, posts appeared unlinked; 5s between posts for rate limit
- [Phase 20-02]: Token kept on @everereraert test account until Plan 20-03 human review gate is live; do NOT switch to @moneydaruma production
- [Phase 20-03]: n8n PUT /api/v1/workflows/:id only accepts executionOrder in settings -- other settings fields cause 400 Bad Request
- [Phase 20-03]: Loop: Process Topics output[0] is the 'done' output connecting to Build Review Issue -- connection map rename is sufficient, no index changes needed
- [Phase 20-04]: Analytics workflow ID tJtGwO4nuDieceo7 -- refresh-threads-token.sh now loops over N8N_WORKFLOW_IDS array covering both Direct Publisher and Analytics Pull

### Roadmap Evolution

- Phase 13 added: Upstream Merge (212 commits from upstream/master)
- Backlog 999.1 superseded by Phase 13
- Phase 16 added: Upstream Merge II (127 commits from upstream/master, 11 conflict files)
- Phase 17 added: Hermes Adapter Migration for MoneyDaruma + Everaert Family (24 agents, 20 new profiles)

### Pending Todos

None.

### Blockers/Concerns

None -- all v2.1 blockers resolved.

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 260405-pva | Fix three upstream test failures after merge | 2026-04-05 | d55bb425 | [260405-pva-fix-three-upstream-test-failures-after-m](./quick/260405-pva-fix-three-upstream-test-failures-after-m/) |
| 260410-mt2 | Decouple SCL publishing to n8n Threads Scheduled Publisher | 2026-04-10 | c70600cc (MoneyDaruma) | [260410-mt2-fix-20-03-publishing-n8n-scheduled-publi](./quick/260410-mt2-fix-20-03-publishing-n8n-scheduled-publi/) |

## Session Continuity

Last activity: 2026-04-10
Last session: 2026-04-10T07:36:54.712Z
Stopped at: Completed 20-04-PLAN.md (checkpoint: awaiting E2E human verify)
Resume file: None
