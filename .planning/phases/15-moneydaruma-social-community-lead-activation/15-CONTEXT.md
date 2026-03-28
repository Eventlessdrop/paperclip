# Phase 15: MoneyDaruma Social Community Lead Activation - Context

**Gathered:** 2026-03-28
**Status:** Ready for planning
**Source:** PRD Express Path (content-engine-n8n/handoff/paperclip-social-lead-spec.md)

<domain>
## Phase Boundary

Activate the MoneyDaruma Social Community Lead agent to autonomously generate and schedule 5 Threads posts per day. The content engine infrastructure (topic queue, system prompt, post-type playbook, n8n webhook, Publer integration) already exists. This phase wires it into Paperclip so the agent runs on a daily heartbeat.

This is an AGENT ACTIVATION phase, not a platform code phase. The primary deliverable is a working agent configuration in Paperclip + updated instruction files, not new platform features.

</domain>

<decisions>
## Implementation Decisions

### Agent Configuration
- **D-01:** Social Community Lead uses lmstudio_direct adapter (same as RenAI agents)
- **D-02:** suppressThinking=true (learned from Phase 14 CoS debug -- thinking mode causes invisible memory pressure)
- **D-03:** maxContextTokens=98304 (96K -- conservative limit learned from CoS failures)
- **D-04:** maxTurnsPerRun=25 (learned from Phase 14 research -- no successful run needs >21 turns)
- **D-05:** Company ID: c41a54b8-88f8-49f4-88e3-22b7377a76ab (MoneyDaruma)

### Instruction Files
- **D-06:** HEARTBEAT.md at ~/Projects/MoneyDaruma/agents/social-community-lead/HEARTBEAT.md -- replace with content from handoff spec Section 1
- **D-07:** SOUL.md at ~/Projects/MoneyDaruma/agents/social-community-lead/SOUL.md -- replace with content from handoff spec Section 2
- **D-08:** TOOLS.md at ~/Projects/MoneyDaruma/agents/social-community-lead/TOOLS.md -- append content from handoff spec Section 3
- **D-09:** AGENTS.md at ~/Projects/MoneyDaruma/agents/social-community-lead/AGENTS.md -- keep as-is

### Heartbeat Schedule
- **D-10:** Daily timer heartbeat at 05:00 JST (agent generates posts before the first 08:00 slot)
- **D-11:** intervalSec=86400 (24 hours) on the Paperclip heartbeat config
- **D-12:** Working hours window: 04:00-07:00 JST (narrow window, agent runs once)

### Content Pipeline
- **D-13:** 5 posts per day at 08:00, 12:00, 15:00, 18:00, 21:00 JST
- **D-14:** Content mix: 70% educational, 20% relatable, 10% personal
- **D-15:** Shadow mode (first 2 weeks): all posts set draft=true in Publer
- **D-16:** Topic queue at ~/Projects/content-engine-n8n/data/topic-queue.json -- 243 topics seeded
- **D-17:** n8n webhook at http://localhost:5678/webhook/threads-schedule

### Issue Management
- **D-18:** Create "Threads Daily Generation Log" issue assigned to the agent
- **D-19:** Agent comments on this issue with each day's generation results (audit trail)
- **D-20:** If webhook fails or LM Studio is down, agent comments with error and sets issue to "blocked"

### Claude's Discretion
- Exact adapterConfig fields beyond those specified (cwd, env vars, model selection)
- How to handle the instructionsFilePath pointing to ~/Projects/MoneyDaruma/agents/social-community-lead/
- Whether to create the agent fresh or repurpose an existing MoneyDaruma agent slot

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Handoff Spec (PRIMARY)
- `~/Projects/content-engine-n8n/handoff/paperclip-social-lead-spec.md` -- Complete agent setup specification with exact HEARTBEAT.md, SOUL.md, TOOLS.md content, API calls, and testing checklist

### Agent Instruction Files (to be modified)
- `~/Projects/MoneyDaruma/agents/social-community-lead/HEARTBEAT.md` -- Daily workflow (replace per spec)
- `~/Projects/MoneyDaruma/agents/social-community-lead/SOUL.md` -- Persona (replace per spec)
- `~/Projects/MoneyDaruma/agents/social-community-lead/TOOLS.md` -- Tools (append per spec)
- `~/Projects/MoneyDaruma/agents/social-community-lead/AGENTS.md` -- Role (keep as-is)

### Content Engine Reference (read-only context)
- `~/Projects/content-engine-n8n/prompts/moneydaruma-threads-system.md` -- 526-line voice/format rules
- `~/Projects/content-engine-n8n/reference/post-type-playbook.md` -- 12 post types
- `~/Projects/content-engine-n8n/reference/scheduling-matrix.md` -- Time slot mapping
- `~/Projects/content-engine-n8n/reference/hook-strategies.md` -- 11 hook strategies
- `~/Projects/content-engine-n8n/reference/example-library.json` -- 50 example posts
- `~/Projects/content-engine-n8n/data/topic-queue.json` -- 243 seeded topics

### Platform Reference
- `CLAUDE.md` -- Paperclip conventions, adapterConfig PATCH safety rules
- `server/src/routes/agents.ts` -- Agent API for creating/configuring agents
- `server/src/services/heartbeat.ts` -- Heartbeat scheduling (Phase 8 fixes apply)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- MoneyDaruma company already exists in Paperclip (c41a54b8) with 12 agents (all currently off)
- lmstudio_direct adapter fully functional with Phase 12+14 reliability fixes
- Heartbeat scheduling system with Phase 8 interval guards
- Agent instruction file loading via instructionsFilePath in adapterConfig

### Established Patterns
- Agent creation: POST /api/companies/{id}/agents with role, adapterConfig, heartbeat config
- adapterConfig PATCH: always GET current, merge, then PATCH full object (CLAUDE.md safety rule)
- Instruction files live in project repos (~/Projects/MoneyDaruma/agents/), not in Paperclip

### Integration Points
- Paperclip heartbeat triggers agent -> agent reads instruction files -> calls LM Studio -> calls n8n webhook
- n8n webhook -> Publer API -> Threads (external, already configured)
- Agent comments on Paperclip issue for audit trail

</code_context>

<specifics>
## Specific Ideas

- The content-engine-n8n session already created all content assets -- this phase is purely Paperclip wiring
- Shadow mode (draft=true) is critical -- first 2 weeks Jason reviews every post before it goes live
- The agent should NOT be running RenAI's model config -- MoneyDaruma has its own context
- Topic queue has 243 topics = 48 days of runway at 5 posts/day

</specifics>

<deferred>
## Deferred Ideas

- Autonomous mode (draft=false) -- after 2 weeks of shadow mode validation
- Topic queue replenishment workflow -- when queue drops below 35 topics
- Engagement analytics (Threads API read access for metrics)
- Cross-posting to other platforms (X, LinkedIn)
- MoneyDaruma CEO agent activation -- separate phase

</deferred>

---

*Phase: 15-moneydaruma-social-community-lead-activation*
*Context gathered: 2026-03-28 via PRD Express Path*
