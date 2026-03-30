# Agent Operations Runbook

Everything needed to set up a company with reliable autonomous agents on Paperclip + LM Studio.
Learned from 3 milestones of production debugging across RenAI, MoneyDaruma, and ChocFin.

---

## 1. LM Studio Setup

### Model Loading
```bash
# Load model with full context support
lms load <model-id> -c 131072 --gpu max

# Verify
lms ps
# Should show: CONTEXT = 131072
```

### Required Settings
| Setting | Value | Why |
|---------|-------|-----|
| Context Length | 131072 | Agent system prompts are 30-40K tokens. 40K default kills agents after 3 turns. |
| Max Concurrency | 2 | 1 for Paperclip agents (serial), 1 spare for interactive tools (OpenClaw, etc.) |
| KV Cache Quantization | OFF | Double compression (model already quantized) degrades instruction following. |
| Seed | Random | Deterministic seeds cause identical failure loops. |

### Model Config Fix (MLX models only)
Some MLX quantizations ship with low `max_position_embeddings`. Fix permanently:
```bash
# Find and patch config.json
python3 -c "
import json
path = '$HOME/.lmstudio/models/<publisher>/<model>/config.json'
with open(path) as f: cfg = json.load(f)
cfg['max_position_embeddings'] = 131072
with open(path, 'w') as f: json.dump(cfg, f, indent=2)
"
```
GGUF models with native 128K support (e.g. `unsloth/Qwen3.5-27B-GGUF`) don't need this.

---

## 2. Paperclip Platform Settings

### Via API
```bash
curl -X PATCH http://localhost:3100/api/settings \
  -H "Content-Type: application/json" \
  -d '{
    "globalMaxConcurrentRuns": 1,
    "workingHoursEnabled": true,
    "workingHoursStart": "23:00",
    "workingHoursEnd": "06:00",
    "workingHoursTimezone": "Asia/Tokyo"
  }'
```

### Key Settings
| Setting | Recommended | Why |
|---------|-------------|-----|
| globalMaxConcurrentRuns | 1 | Two concurrent inferences crash llama.cpp on single-GPU. 26.5% crash rate at 2 vs 5.9% at 1. |
| workingHoursEnabled | true | Prevents agents from running during dev hours when you're editing code. |
| localMode | true | Enables working hours UI and sequential scheduling. |

---

## 3. Agent Configuration Checklist

For each agent, PATCH these via API:

### adapterConfig
```bash
curl -X PATCH http://localhost:3100/api/agents/<agent-id> \
  -H "Content-Type: application/json" \
  -d '{
    "adapterConfig": {
      "model": "<model-id-from-lms-ps>",
      "suppressThinking": false,
      "maxContextTokens": 98304,
      "maxTurnsPerRun": 25,
      "cwd": "/path/to/project",
      "instructionsRootPath": "/path/to/project/agents/<agent-name>",
      "instructionsBundleMode": "sibling_files"
    }
  }'
```

| Field | Default | Notes |
|-------|---------|-------|
| model | -- | Must match `lms ps` identifier exactly |
| suppressThinking | false | Set true for high-context agents like CoS to reduce memory pressure |
| maxContextTokens | 98304 (96K) | Safety margin below 128K physical limit. Context budget aborts before LM Studio crashes. |
| maxTurnsPerRun | 25 | No successful run needs >21 turns. Prevents runaway context accumulation. |

### runtimeConfig (heartbeat schedule)
```bash
curl -X PATCH http://localhost:3100/api/agents/<agent-id> \
  -H "Content-Type: application/json" \
  -d '{
    "runtimeConfig": {
      "heartbeat": {
        "enabled": true,
        "intervalSec": 7200
      }
    }
  }'
```

| Role | intervalSec | Rationale |
|------|-------------|-----------|
| CEO | 14400 (4h) | Strategic oversight, runs 1-2x per night |
| CoS / Workers | 7200 (2h) | Operational work, runs 3-4x per night |
| MoneyDaruma Social Lead | 86400 (24h) | Daily content generation, runs once |

---

## 4. Agent Instruction Files

### Required Files (per agent)
```
<project>/agents/<agent-name>/
  HEARTBEAT.md   # Daily workflow (CRITICAL -- see best practices below)
  SOUL.md        # Persona, voice, operating posture
  TOOLS.md       # Available tools, API endpoints, reference files
  AGENTS.md      # Role definition, team relationships
```

### HEARTBEAT.md Best Practices

**Lead with the mission, not conditions:**
```markdown
# HEARTBEAT.md -- Agent Name

## Your Task
[Imperative statement of what the agent does. Start immediately.]

## 1. Context Check
- GET /api/agents/me
- If WAKE_REASON is "assignment": handle the assigned issue, then STOP.
- Otherwise: proceed to step 2.

## 2. Main Work
[Steps...]
```

**Why:** Qwen models treat conditional logic at the top as decision points where "do nothing" is valid. Leading with the mission makes execution unconditional.

**Standing Domain Check (for worker agents):**
```markdown
## 3. Work Selection
- If you have a specific assigned issue (not a [Standing] issue): work on it.
- If your only issue is your [Standing] domain check:
  - [Agent-specific self-directed work instructions]
  - Check for unassigned issues in your domain
  - Review pending items, audit quality, etc.
```

### API Reference File (CRITICAL)
Every project must have `docs/paperclip-agent-api-reference.md` in the project root. The prompt builder inlines this into every agent's system prompt. Without it, agents guess at API formats and hit 400 errors.

Key endpoints to document:
- POST /issues/{id}/comments -- `{"body": "text"}` (most common error: sending raw string)
- PATCH /issues/{id} -- partial object with fields to update
- PATCH /issues/{id}/checkout -- `{}` empty object
- PATCH /issues/{id}/release -- `{"status": "done"}`

---

## 5. Standing Issues Pattern

Worker agents exit with `no_work` if they have zero assigned active issues. Create permanent standing issues so agents always pass the pre-check:

```bash
curl -X POST http://localhost:3100/api/companies/<company-id>/issues \
  -H "Content-Type: application/json" \
  -d '{
    "title": "[Standing] <Agent Role> Domain Check -- <Description>",
    "description": "Permanent issue. Agent self-directs when this is the only active assignment.",
    "assigneeAgentId": "<agent-id>",
    "status": "in_progress",
    "priority": "low"
  }'
```

**Rules:**
- One per worker agent (CMO, Content Writer, QA, Designer, etc.)
- Status: `in_progress` (must be in ACTIVE_ISSUE_STATUSES_FOR_PRECHECK)
- Never close these issues
- CEO and CoS are exempt from the no_work pre-check (they always run)

---

## 6. Priority Scheduling

The heartbeat tick loop runs CEO and CoS first, then workers. This ensures:
- CEO sets strategy before workers run
- CoS delegates issues before workers check for work

No configuration needed -- built into `heartbeat.ts` `tickTimers()`.

---

## 7. Backoff and Recovery

### How Backoff Works
| Consecutive Failures | Behavior |
|---------------------|----------|
| 1-4 | 5-minute backoff, then retry |
| 5+ | Permanently gated (dynamic: `consecutiveFailures > MAX_RETRIES`) |

### Clean Exit Codes (don't count as failures)
- `no_work` -- agent had nothing to do
- `context_budget_abort` -- context limit reached, clean exit
- `server_restart` -- infrastructure event, not agent bug

### Auto-Clear Stale Backoff
Transient LM Studio errors (`lmstudio_api_error`, `lmstudio_connection_error`) auto-clear after 12 hours. Non-transient errors (`stuck_loop`, `endpoint_repetition`) require investigation.

### Manual Backoff Clear
```bash
# Pause then resume to clear backoff
curl -X PATCH http://localhost:3100/api/agents/<id> \
  -H "Content-Type: application/json" -d '{"status": "paused"}'
curl -X POST http://localhost:3100/api/agents/<id>/resume \
  -H "Content-Type: application/json"
```

---

## 8. Common Errors and Fixes

| Error | Cause | Fix |
|-------|-------|-----|
| `lmstudio_api_error` | Model crash (memory), concurrent requests | Set concurrency to 1, reduce maxContextTokens |
| `stuck_loop` (endpoint repetition) | Agent queries same endpoint with different params | Fixed: query params now included in endpoint key |
| `stuck_loop` (fingerprint) | Agent makes identical tool call repeatedly | Working as designed -- agent instruction issue |
| `no_progress` | Agent did 5 turns without any tool call | Fixed: now counts all tool usage, not just Paperclip API |
| `Agent authentication required` | Adapter missing `supportsLocalAgentJwt` | Fixed: lmstudio_direct now exports it |
| `Validation error: body required` | Missing Content-Type header on POST/PATCH | Fixed: auto-set Content-Type when body present |
| `server_restart` | tsx watch restarted due to file changes | Run without watch mode for overnight, or use built server |
| `process_lost` | Orphan reaper killed active run | Ensure single server instance, avoid dual-instance |

---

## 9. Overnight Run Checklist

### Before Starting
1. Only ONE Paperclip server running (`lsof -i :3100 -i :3101 | grep LISTEN`)
2. LM Studio loaded with correct model and 128K context (`lms ps`)
3. All agents idle (`GET /api/companies/<id>/agents` -- no error/backoff)
4. Standing issues exist for worker agents
5. Working hours configured (23:00-06:00 JST)
6. globalMaxConcurrentRuns = 1

### Starting the Server (non-watch mode for stability)
```bash
PAPERCLIP_MIGRATION_PROMPT=never \
PAPERCLIP_MIGRATION_AUTO_APPLY=true \
SERVE_UI=true \
/opt/homebrew/Cellar/node@22/22.22.1_3/bin/node \
  --import /path/to/tsx/dist/loader.mjs \
  server/src/index.ts
```

### Morning Review
Check http://localhost:3100 > Morning Review:
- **Failure rate target:** <10%
- **Issues created:** >0 (CoS is working)
- **no_work count:** should be 0 (standing issues working)
- **Consecutive failures:** watch for agents approaching MAX_RETRIES (4)

---

## 10. New Company Setup Checklist

1. Create company via Paperclip UI or API
2. Create agents with correct adapterConfig (model, context, turns)
3. Set heartbeat intervals per role
4. Create agent instruction files in project repo (HEARTBEAT.md, SOUL.md, TOOLS.md, AGENTS.md)
5. Create `docs/paperclip-agent-api-reference.md` in project root
6. Create standing issues for each worker agent
7. Create ROSTER.md with agent UUIDs
8. Test each agent with a manual wakeup before enabling timers
9. Clear any backoff state before first overnight run
10. Monitor morning review for 3 consecutive days

---

## 11. Key Decisions Log

| Decision | Rationale | Validated |
|----------|-----------|-----------|
| Serial execution (concurrency=1) | 26.5% crash rate at concurrency=2 | v2.1 debug |
| suppressThinking=true for CoS | Invisible memory pressure from /think chains | Phase 14 debug |
| maxContextTokens=96K (not 128K) | Safety margin before LM Studio memory limit | Phase 14 research |
| maxTurnsPerRun=25 | No successful run needs >21 turns | Phase 14 research |
| Standing issues for workers | Prevents no_work exits when CoS is down | Phase 15.1 |
| Dynamic MAX_RETRIES gate | Sticky boolean flag caused 2-day CoS stall | Phase 15.1 debug |
| Priority scheduling (CEO first) | Strategic work before worker heartbeats | Phase 15.1 |
| API reference file required | Agents guess at API formats without it | Overnight debug |
| Content-Type auto-set | Models never include it, Express needs it | Overnight debug |
| Query params in endpoint-rep key | CoS legitimately queries /issues with different filters | Overnight debug |

---

*Last updated: 2026-03-30*
*Covers: v1.0 through Phase 15.1 operational learnings*
