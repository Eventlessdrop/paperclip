# Phase 15: MoneyDaruma Social Community Lead Activation - Research

**Researched:** 2026-03-28
**Domain:** Paperclip agent configuration, lmstudio_direct adapter, n8n webhook, heartbeat scheduling
**Confidence:** HIGH -- all findings from live system inspection and source code review

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Social Community Lead uses lmstudio_direct adapter (same as RenAI agents)
- **D-02:** suppressThinking=true (learned from Phase 14 CoS debug -- thinking mode causes invisible memory pressure)
- **D-03:** maxContextTokens=98304 (96K -- conservative limit learned from CoS failures)
- **D-04:** maxTurnsPerRun=25 (learned from Phase 14 research -- no successful run needs >21 turns)
- **D-05:** Company ID: c41a54b8-88f8-49f4-88e3-22b7377a76ab (MoneyDaruma)
- **D-06:** HEARTBEAT.md at ~/Projects/MoneyDaruma/agents/social-community-lead/HEARTBEAT.md -- replace with content from handoff spec Section 1
- **D-07:** SOUL.md at ~/Projects/MoneyDaruma/agents/social-community-lead/SOUL.md -- replace with content from handoff spec Section 2
- **D-08:** TOOLS.md at ~/Projects/MoneyDaruma/agents/social-community-lead/TOOLS.md -- append content from handoff spec Section 3
- **D-09:** AGENTS.md at ~/Projects/MoneyDaruma/agents/social-community-lead/AGENTS.md -- keep as-is
- **D-10:** Daily timer heartbeat at 05:00 JST (agent generates posts before the first 08:00 slot)
- **D-11:** intervalSec=86400 (24 hours) on the Paperclip heartbeat config
- **D-12:** Working hours window: 04:00-07:00 JST (narrow window, agent runs once)
- **D-13:** 5 posts per day at 08:00, 12:00, 15:00, 18:00, 21:00 JST
- **D-14:** Content mix: 70% educational, 20% relatable, 10% personal
- **D-15:** Shadow mode (first 2 weeks): all posts set draft=true in Publer
- **D-16:** Topic queue at ~/Projects/content-engine-n8n/data/topic-queue.json -- 243 topics seeded
- **D-17:** n8n webhook at http://localhost:5678/webhook/threads-schedule
- **D-18:** Create "Threads Daily Generation Log" issue assigned to the agent
- **D-19:** Agent comments on this issue with each day's generation results (audit trail)
- **D-20:** If webhook fails or LM Studio is down, agent comments with error and sets issue to "blocked"

### Claude's Discretion

- Exact adapterConfig fields beyond those specified (cwd, env vars, model selection)
- How to handle the instructionsFilePath pointing to ~/Projects/MoneyDaruma/agents/social-community-lead/
- Whether to create the agent fresh or repurpose an existing MoneyDaruma agent slot

### Deferred Ideas (OUT OF SCOPE)

- Autonomous mode (draft=false) -- after 2 weeks of shadow mode validation
- Topic queue replenishment workflow -- when queue drops below 35 topics
- Engagement analytics (Threads API read access for metrics)
- Cross-posting to other platforms (X, LinkedIn)
- MoneyDaruma CEO agent activation -- separate phase
</user_constraints>

---

## Summary

The Social Community Lead agent already exists in Paperclip's MoneyDaruma company with ID `a602358f-f235-4cbf-bf4b-d3dfe388d521`. It is currently paused, uses lmstudio_direct, and has the correct instructions root path configured (`~/Projects/MoneyDaruma/agents/social-community-lead`). No agent creation is needed -- this phase is a pure configuration update plus instruction file replacement.

The n8n webhook workflow (`Threads Webhook Scheduler (Publer)`, id: `WzcPN4zM6IaoQEf1`) exists locally but is INACTIVE. It must be activated before the first agent run or the POST to `http://localhost:5678/webhook/threads-schedule` will return a 404 error. The topic queue is healthy: 243 topics available (0 used), yielding approximately 48 days of content at 5 posts/day.

There is one critical scheduling constraint: working hours enforcement is GLOBAL, not per-agent. The current global window is 23:00-06:00 JST. D-12 specifies a 04:00-07:00 window, but 07:00 is outside the current global limit. The D-10 target of 05:00 JST falls naturally within the current global window when paired with intervalSec=86400. Additionally, the idle agent check will cause the agent to silently skip runs unless the "Threads Daily Generation Log" issue (D-18) exists in an active status (in_progress, todo, blocked). This issue is the heartbeat trigger mechanism.

**Primary recommendation:** Update agent config via PATCH merge (never replace), set model to `qwen3-32b` (the loaded model), activate the n8n workflow, replace instruction files, create the audit issue in `in_progress` status, then resume the agent.

---

## Standard Stack

### Core
| Component | Current State | Purpose |
|-----------|---------------|---------|
| Social Community Lead agent | ID: `a602358f-f235-4cbf-bf4b-d3dfe388d521`, status: paused | Existing agent to configure |
| lmstudio_direct adapter | Fully functional (Phase 12+14 fixes applied) | LLM execution |
| Qwen3-32B model | Loaded at localhost:1234 as `qwen3-32b` | Content generation |
| n8n webhook workflow | id: `WzcPN4zM6IaoQEf1`, INACTIVE -- must activate | Publer scheduling |
| Topic queue | 243 available topics | Content source |

### Supporting
| Component | Location | Purpose |
|-----------|----------|---------|
| System prompt | `/Users/jasoneveraert/Projects/content-engine-n8n/prompts/moneydaruma-threads-system.md` | Voice + format rules (526 lines) |
| Post-type playbook | `/Users/jasoneveraert/Projects/content-engine-n8n/reference/post-type-playbook.md` | 12 post types |
| Hook strategies | `/Users/jasoneveraert/Projects/content-engine-n8n/reference/hook-strategies.md` | 11 strategies |
| Scheduling matrix | `/Users/jasoneveraert/Projects/content-engine-n8n/reference/scheduling-matrix.md` | Time slot mapping |
| Example library | `/Users/jasoneveraert/Projects/content-engine-n8n/reference/example-library.json` | 50 few-shot examples |
| Heartbeat scheduler | `server/src/index.ts` setInterval at 30,000ms | Ticker frequency |

---

## Architecture Patterns

### Recommended Configuration Flow

```
PATCH /api/agents/a602358f-f235-4cbf-bf4b-d3dfe388d521
  adapterConfig (merged over existing):
    model: "qwen3-32b"
    suppressThinking: true
    maxContextTokens: 98304
    maxTurnsPerRun: 25
  runtimeConfig (merged):
    heartbeat:
      enabled: true
      intervalSec: 86400
      wakeOnDemand: true
      maxConcurrentRuns: 1
  status: "idle"  (resume from paused)
```

### How the Daily 05:00 Timer Works

The heartbeat scheduler ticks every 30 seconds (configurable, default 30000ms). On each tick it:

1. Checks global working hours gate (23:00-06:00 JST). If outside window, all agents are skipped.
2. For each agent: checks `elapsedMs >= intervalSec * 1000` since `lastHeartbeatAt`.
3. If elapsed: enqueues a "timer" wakeup.

With `intervalSec=86400` and the agent completing its run at ~05:00 JST, the next elapsed window opens at exactly 05:00 JST the following morning -- naturally achieving the D-10 target without any cron job needed.

**D-12 conflict:** The working hours window in D-12 (04:00-07:00 JST) differs from the global setting (23:00-06:00 JST). Working hours is a GLOBAL platform gate -- there is no per-agent working hours setting. The 05:00 JST target falls within the existing 23:00-06:00 window, so no global settings change is needed. The "04:00-07:00" specification in D-12 appears to describe the intended firing window conceptually, not a new platform setting. Do not change global working hours -- this would disrupt RenAI overnight agents.

### The Idle Skip Problem (Critical)

The heartbeat service contains this logic for non-CEO, non-CoS agents on timer wakes:

```typescript
// heartbeat.ts line 2196-2239
if (run.invocationSource === "timer") {
  if (!isCeoOrCos) {
    const assignedIssueCount = await db.select(...)
      .where(inArray(issues.status, ACTIVE_ISSUE_STATUSES_FOR_PRECHECK))
      // Active statuses: backlog, todo, in_progress, in_review, blocked
    if (assignedIssueCount === 0) {
      // Sets run status to "succeeded" with errorCode: "no_work" and EXITS
      return;
    }
  }
}
```

"Social Community Lead" does NOT contain "ceo" or "cos" -- it will be subject to this check. The "Threads Daily Generation Log" issue (D-18) **must be created with `status: "in_progress"`** and assigned to this agent. If the issue is `done` or `cancelled`, the agent will silently skip every timer tick.

### Pattern: adapterConfig PATCH (Merge, Never Replace)

Per CLAUDE.md: always GET current config, merge changes, then PATCH the merged result. The route supports this: when `replaceAdapterConfig` is not set, the API merges the sent `adapterConfig` over the existing one.

```bash
# Step 1: GET current config
CURRENT=$(curl -s http://localhost:3100/api/agents/a602358f-f235-4cbf-bf4b-d3dfe388d521)

# Step 2: Merge and PATCH
curl -s -X PATCH http://localhost:3100/api/agents/a602358f-f235-4cbf-bf4b-d3dfe388d521 \
  -H "Content-Type: application/json" \
  -d '{
    "adapterConfig": {
      "model": "qwen3-32b",
      "suppressThinking": true,
      "maxContextTokens": 98304,
      "maxTurnsPerRun": 25
    },
    "runtimeConfig": {
      "heartbeat": {
        "enabled": true,
        "intervalSec": 86400,
        "wakeOnDemand": true,
        "maxConcurrentRuns": 1
      }
    }
  }'
```

### Anti-Patterns to Avoid

- **Sending `replaceAdapterConfig: true`:** Wipes existing instructionsRootPath, instructionsBundleMode, cwd, and all other fields. Always use merge (no replaceAdapterConfig flag).
- **Creating a new agent:** The Social Community Lead already exists. Creating a duplicate would leave the original paused slot sitting idle.
- **Using a cron job instead of Paperclip's timer:** The spec suggests a crontab approach, but the agent already has Paperclip heartbeat scheduling. Use `intervalSec=86400` within Paperclip -- this is idiomatic and keeps audit trails in Paperclip.
- **Setting `status: "in_progress"` on the audit issue then marking it `done`:** If the issue reaches a terminal status, the agent silently stops running. Keep the issue permanently in `in_progress` or `blocked` (never `done`).
- **Using model name `qwen/qwen3-30b-a3b-2507`:** All MoneyDaruma agents currently have this model name but LM Studio is loaded with `qwen3-32b`. The model name must match what LM Studio exposes.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead |
|---------|-------------|-------------|
| Daily scheduling | OS cron job | Paperclip `intervalSec=86400` (already has heartbeat infrastructure) |
| Post scheduling to Threads | Direct Publer API calls | n8n webhook workflow `WzcPN4zM6IaoQEf1` (already built) |
| Model auto-detection | Custom model picker | LM Studio `/v1/models` endpoint (already in HEARTBEAT.md spec) |
| Content generation | Custom text pipeline | Qwen3-32B via LM Studio at localhost:1234 (already running) |
| Topic state management | Database table | `topic-queue.json` file (already exists with 243 entries) |

---

## Runtime State Inventory

This is an ACTIVATION phase (not a rename/refactor), but runtime state matters because the agent must be in the correct state before it can run.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Agent in Paperclip | Social Community Lead (`a602358f`), status=paused, intervalSec=25200, model=qwen3-30b-a3b-2507 | PATCH to update model, suppressThinking, maxContextTokens, maxTurnsPerRun, intervalSec=86400; resume |
| Instruction files | HEARTBEAT.md: generic (4-line checklist). SOUL.md: generic (no MoneyDaruma specifics). TOOLS.md: Paperclip-only (no LM Studio/webhook entries). AGENTS.md: correct (keep) | Replace HEARTBEAT.md + SOUL.md; append to TOOLS.md per handoff spec |
| n8n workflow | `WzcPN4zM6IaoQEf1` Threads Webhook Scheduler: exists but INACTIVE | Activate via n8n UI or API before first agent run |
| Topic queue | 243 topics, all status=available | None -- healthy, 48 days runway |
| Paperclip issues | 0 active issues assigned to Social Community Lead. All 7 MoneyDaruma issues are `done` | Create "Threads Daily Generation Log" issue in `in_progress` status assigned to agent |
| LM Studio model | `qwen3-32b` loaded (NOT `qwen3-30b-a3b-2507` which is in current agent config) | PATCH agent model field to `qwen3-32b` |
| Global working hours | 23:00-06:00 JST -- covers the 05:00 JST target | No change needed |
| Schedule log | `/Users/jasoneveraert/Projects/content-engine-n8n/data/schedule-log.jsonl` | Written by n8n workflow -- agent reads only. No action needed |

---

## Common Pitfalls

### Pitfall 1: Agent Silently Skips Every Run (no_work)
**What goes wrong:** Agent is resumed, heartbeat fires at 05:00 JST, but the run completes instantly with `errorCode: no_work`. No posts are generated.
**Why it happens:** The idle agent pre-check (heartbeat.ts line 2196) sees zero active issues assigned to the agent. The audit trail issue either was never created, was marked `done`, or was assigned to a different agent.
**How to avoid:** Create the "Threads Daily Generation Log" issue with `status: "in_progress"` and `assigneeAgentId: "a602358f-f235-4cbf-bf4b-d3dfe388d521"`. Never change this issue's status to `done` or `cancelled`.
**Warning signs:** Run completes in under 5 seconds with `succeeded`/`no_work` in heartbeat run logs.

### Pitfall 2: n8n Webhook Returns 404
**What goes wrong:** Agent POSTs to `http://localhost:5678/webhook/threads-schedule` and gets `{"code":404,"message":"The requested webhook is not registered."}`.
**Why it happens:** The n8n workflow exists but is INACTIVE. Confirmed live: GET returns 404 with the exact message above.
**How to avoid:** Activate workflow `WzcPN4zM6IaoQEf1` in n8n BEFORE the first agent run. Activation creates the live webhook listener.
**Warning signs:** The agent's HEARTBEAT.md says to comment on issue and exit if webhook fails -- the first manual test will catch this.

### Pitfall 3: Wrong Model Name Causes LM Studio Rejection
**What goes wrong:** LM Studio returns a 404 or model-not-found error. Agent logs show `lmstudio_api_error`.
**Why it happens:** All MoneyDaruma agents currently have `model: "qwen/qwen3-30b-a3b-2507"` in adapterConfig. But LM Studio is loaded with `qwen3-32b` (confirmed live via `/v1/models`). The model IDs must match.
**How to avoid:** Set `model: "qwen3-32b"` in the PATCH. The HEARTBEAT.md spec has auto-detection logic (queries `/v1/models` and picks largest non-embed model) -- this self-heals, but explicit model name is cleaner.
**Warning signs:** Agent starts a run but immediately fails with LM Studio connection or model error.

### Pitfall 4: adapterConfig Wipe via replace
**What goes wrong:** instructionsRootPath, instructionsBundleMode, instructionsEntryFile, cwd are all gone after the PATCH.
**Why it happens:** Someone sends `replaceAdapterConfig: true` or restructures the entire adapterConfig without reading the current value first.
**How to avoid:** Always GET the agent first. Use merge PATCH (omit `replaceAdapterConfig`). Verify the response still contains `instructionsRootPath`, `cwd`, etc.
**Warning signs:** Agent runs but can't read instruction files. Heartbeat run shows empty system prompt or falls back to default behavior.

### Pitfall 5: Working Hours Conflict
**What goes wrong:** Agent never fires because D-12 was interpreted as "set global working hours to 04:00-07:00 JST", breaking the existing 23:00-06:00 window and locking out all other agents.
**Why it happens:** D-12 says "04:00-07:00 JST" but working hours is a global platform gate -- changing it affects RenAI's overnight agents.
**How to avoid:** Do NOT change global working hours. The 05:00 JST target (D-10) naturally falls within the existing 23:00-06:00 window. Leave platform settings unchanged.
**Warning signs:** RenAI agents stop running overnight.

### Pitfall 6: Posts Publish Immediately Instead of as Drafts
**What goes wrong:** Posts go live to Threads immediately, bypassing Jason's review.
**Why it happens:** `"draft": false` is sent to the n8n webhook, or the n8n workflow ignores the draft flag.
**How to avoid:** HEARTBEAT.md spec explicitly states `"draft": true` for shadow mode. Verify the n8n workflow's Build Publer Payload node passes `isDraft` correctly. The n8n code: `const isDraft = post.draft === true;`.
**Warning signs:** Posts appear in Threads Threads feed without Jason's approval.

---

## Code Examples

Verified from live system inspection:

### Current Social Community Lead Agent Config (live, from API)
```json
{
  "id": "a602358f-f235-4cbf-bf4b-d3dfe388d521",
  "name": "Social Community Lead",
  "role": "general",
  "status": "paused",
  "adapterType": "lmstudio_direct",
  "adapterConfig": {
    "cwd": "/Users/jasoneveraert/Projects/MoneyDaruma",
    "model": "qwen/qwen3-30b-a3b-2507",
    "baseUrl": "http://localhost:1234",
    "timeoutSec": 600,
    "temperature": 0.7,
    "instructionsFilePath": "/Users/jasoneveraert/Projects/MoneyDaruma/agents/social-community-lead/AGENTS.md",
    "instructionsRootPath": "/Users/jasoneveraert/Projects/MoneyDaruma/agents/social-community-lead",
    "instructionsEntryFile": "AGENTS.md",
    "instructionsBundleMode": "external"
  },
  "runtimeConfig": {
    "heartbeat": {
      "enabled": true,
      "intervalSec": 25200,
      "wakeOnDemand": true,
      "maxConcurrentRuns": 1
    }
  }
}
```

### Target adapterConfig PATCH (changes only -- API merges over existing)
```json
{
  "adapterConfig": {
    "model": "qwen3-32b",
    "suppressThinking": true,
    "maxContextTokens": 98304,
    "maxTurnsPerRun": 25
  },
  "runtimeConfig": {
    "heartbeat": {
      "enabled": true,
      "intervalSec": 86400,
      "wakeOnDemand": true,
      "maxConcurrentRuns": 1
    }
  },
  "status": "idle"
}
```

### Reference: CoS (Chief of Staff) Config with suppressThinking (from live RenAI)
```json
{
  "model": "qwen3-32b",
  "suppressThinking": true,
  "maxContextTokens": 98304,
  "maxTurnsPerRun": 50,
  "instructionsRootPath": "/Users/jasoneveraert/Projects/renai/agents/chief-of-staff"
}
```

### Create Audit Issue (POST /api/companies/{id}/issues)
```bash
curl -s -X POST http://localhost:3100/api/companies/c41a54b8-88f8-49f4-88e3-22b7377a76ab/issues \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Threads Daily Generation Log",
    "description": "Recurring audit trail for daily Threads content generation. Social Community Lead comments here with each day'\''s results. Keep this issue in in_progress -- it drives the daily heartbeat.",
    "assigneeAgentId": "a602358f-f235-4cbf-bf4b-d3dfe388d521",
    "status": "in_progress"
  }'
```

### Activate n8n Workflow via API
```bash
# Using the n8n API key from platform settings
N8N_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
curl -s -X PATCH http://localhost:5678/api/v1/workflows/WzcPN4zM6IaoQEf1 \
  -H "X-N8N-API-KEY: $N8N_KEY" \
  -H "Content-Type: application/json" \
  -d '{"active": true}'
```

### Manual Agent Heartbeat Trigger (for testing)
```bash
# Wake on demand (skips interval check)
curl -s -X POST http://localhost:3100/api/agents/a602358f-f235-4cbf-bf4b-d3dfe388d521/heartbeat \
  -H "Content-Type: application/json" \
  -d '{"reason": "manual_test"}'
```

### n8n Webhook Payload Format (confirmed from workflow source)
```json
{
  "posts": [
    {
      "text": "<first post text>",
      "time_jst": "2026-03-28T08:00:00+09:00",
      "is_thread": true,
      "thread_posts": ["<post1>", "<post2>", "<post3>", "<post4>", "<post5>"],
      "post_type": "value_delivery",
      "content_mix": "educational",
      "draft": true
    },
    {
      "text": "<standalone text>",
      "time_jst": "2026-03-28T18:00:00+09:00",
      "is_thread": false,
      "thread_posts": [],
      "post_type": "empathy_venting",
      "content_mix": "relatable",
      "draft": true
    }
  ]
}
```

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Paperclip server | Agent API, heartbeat trigger | Yes | Running at localhost:3100 | -- |
| LM Studio | Content generation | Yes | localhost:1234, model: qwen3-32b | -- |
| n8n local instance | Post scheduling | Yes | localhost:5678 | -- |
| n8n webhook workflow `WzcPN4zM6IaoQEf1` | Post scheduling | Exists but INACTIVE | -- | Must activate before first run |
| Topic queue JSON | Topic selection | Yes | 243 topics available | -- |
| Reference docs (system prompt, playbook, etc.) | Content generation | Yes | All files present in content-engine-n8n | -- |
| MoneyDaruma/agents/social-community-lead/ | Instruction files | Yes | HEARTBEAT.md + SOUL.md need replacement | -- |
| Publer API | Post publishing | Unknown (n8n handles it) | -- | n8n workflow manages Publer auth |

**Missing dependencies with no fallback:**
- n8n workflow must be ACTIVATED -- not just present. Without activation, POST to the webhook returns 404 and the agent exits on first run.

**Missing dependencies with fallback:**
- None beyond the n8n workflow activation.

---

## Open Questions

1. **Does D-12 (04:00-07:00 JST window) require a global working hours change?**
   - What we know: Working hours is global. Current window is 23:00-06:00 JST. D-10 target of 05:00 JST is inside the current window.
   - What's unclear: Whether D-12 is descriptive (how the 86400 interval naturally behaves) or prescriptive (a required platform settings change to 04:00-07:00).
   - Recommendation: Treat D-12 as descriptive. The 05:00 trigger works within the existing window. Do not change global working hours -- this risks disrupting RenAI overnight runs. If Jason explicitly wants 04:00-07:00 as the platform window, that's a separate decision.

2. **Should the audit issue be a recurring issue or a single long-running one?**
   - What we know: The issue must stay in an active status indefinitely for the idle check to pass. D-18 says "Threads Daily Generation Log" singular.
   - What's unclear: Does Jason want a new issue each day (more granular), or one long-running issue with daily comments?
   - Recommendation: Single long-running issue in `in_progress` per the handoff spec. Daily comments provide the audit trail without issue management overhead.

3. **Publer API credentials in n8n workflow -- are they configured?**
   - What we know: The n8n workflow references `publer_api_key` and `publer_workspace_id` from a config node. The workflow was built in a previous session.
   - What's unclear: Whether Publer credentials are actually set in the n8n workflow's config node.
   - Recommendation: Verify the n8n workflow config node has real credentials before the first run. This is a testing checklist item, not a planning concern.

---

## Agent File Change Summary

| File | Current State | Required Change |
|------|--------------|----------------|
| `HEARTBEAT.md` | Generic 4-step checklist (no Threads workflow) | REPLACE with handoff spec Section 1 (full daily generation workflow) |
| `SOUL.md` | Generic social media posture | REPLACE with handoff spec Section 2 (MoneyDaruma-specific voice + Threads strategy) |
| `TOOLS.md` | Paperclip API basics only | APPEND handoff spec Section 3 (LM Studio, n8n webhook, reference file paths) |
| `AGENTS.md` | Correct role definition | Keep as-is (D-09) |

**Change size:** HEARTBEAT.md is a full replacement (current: 28 lines, new: ~250 lines). SOUL.md is a full replacement (current: 15 lines, new: ~35 lines). TOOLS.md appends ~25 lines.

---

## Validation Architecture

Section skipped -- `nyquist_validation` is explicitly `false` in `.planning/config.json`.

---

## Sources

### Primary (HIGH confidence)
- Live Paperclip API `GET /api/companies/c41a54b8-88f8-49f4-88e3-22b7377a76ab/agents` -- agent IDs, current config
- `server/src/services/heartbeat.ts` lines 1736-1800, 2194-2240, 4180-4240 -- scheduling mechanics
- `packages/db/src/schema/platform_settings.ts` -- working hours schema (global only)
- `server/src/index.ts` lines 618-650 -- ticker interval (30,000ms default)
- Live Paperclip API `GET /api/settings` -- current platform settings (23:00-06:00 JST, workingHoursEnabled=true)
- Live LM Studio `GET localhost:1234/v1/models` -- model ID is `qwen3-32b`
- Live n8n GET webhook test -- confirmed 404 (workflow inactive)
- Live n8n API `GET localhost:5678/api/v1/workflows` -- workflow `WzcPN4zM6IaoQEf1` exists, active=false
- `~/Projects/content-engine-n8n/handoff/paperclip-social-lead-spec.md` -- canonical spec
- `~/Projects/content-engine-n8n/data/topic-queue.json` -- 243 topics, all available
- `packages/adapters/lmstudio-direct/src/server/execute.ts` lines 264, 272-273 -- suppressThinking + maxContextTokens fields confirmed

### Secondary (MEDIUM confidence)
- Live RenAI CoS adapterConfig via API -- reference for suppressThinking=true, maxContextTokens=98304 pattern
- `server/src/routes/agents.ts` lines 1777-1845 -- PATCH merge behavior confirmed

---

## Metadata

**Confidence breakdown:**
- Agent IDs and current config: HIGH -- verified from live API
- Working hours constraint: HIGH -- verified from platform_settings schema and heartbeat.ts source
- Idle agent skip logic: HIGH -- verified from heartbeat.ts source code
- n8n workflow status: HIGH -- verified from live n8n API (inactive)
- LM Studio model name: HIGH -- verified from live /v1/models endpoint
- Instruction file change scope: HIGH -- current files read directly
- Topic queue health: HIGH -- read directly from file (243 available)

**Research date:** 2026-03-28
**Valid until:** 2026-04-28 (stable platform, 30-day window)
