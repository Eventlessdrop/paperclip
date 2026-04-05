# Paperclip -- AI Agent Orchestration Platform (local/jason fork)

## What This Is

A personal fork of Paperclip extended for a three-company learning gradient toward full AI autonomy. 25 agents across ChocFin (human-assisted ops), MoneyDaruma (human-in-the-loop, paused), and RenAI (fully autonomous) all run on local LLM inference (Qwen3 32B dense, 128K context) at zero API cost. The platform manages companies, agents, heartbeats, issues, goals, learnings, and workspace execution -- orchestrating AI workers the way a company orchestrates employees.

All 7 RenAI agents are enabled with structured instruction workflows, covering content creation, code development, QA review, and strategic planning. Three milestones shipped: overnight reliability (v1.0), agent enablement (v2.0), and runtime validation with platform hardening (v2.1). The heartbeat scheduling bug is fixed, drizzle-kit migrations work, scheduling observability is in the UI, and agent failure rate root causes (shell quoting, context overflow, loop detection) are addressed.

## Core Value

Agents reliably execute work autonomously -- picking up issues, completing tasks, learning from mistakes, and reporting results -- without crashing, looping, or requiring human intervention.

## Current State (post v2.1)

**Shipped:** v2.1 Runtime Validation & Platform Hardening (2026-03-27)
- Heartbeat scheduling respects configured intervals (no more 2857x/24h over-firing)
- Stale issue detection prevents retry loops on done/cancelled issues
- drizzle-kit generate produces correct migrations from schema changes
- Pre-flight and morning validation scripts for overnight runtime assessment
- Scheduling observability in UI (SchedulingCard, enqueue metadata, color-coded morning review)
- Agent reliability hardening (env var expansion, 8K truncation, pre-execution loop blocking)

**Next:** Validate fixes with a real overnight run, then plan next milestone.

## Requirements

### Validated

<!-- Shipped and confirmed valuable. -->

- ✓ Company model with multi-tenant isolation -- existing
- ✓ Agent lifecycle (create, configure, start, pause, terminate) -- existing
- ✓ Heartbeat engine with schedule-based and event-triggered wakes -- existing
- ✓ Adapter system (claude_local, lmstudio_direct, codex_local, gemini_local, etc.) -- existing
- ✓ Issue management with assignment, status tracking, and goal linkage -- existing
- ✓ Goal hierarchy (company-level and team-level objectives) -- existing
- ✓ React UI with company/agent/issue dashboards -- existing
- ✓ WebSocket live events for real-time UI updates -- existing
- ✓ Plugin system with worker-based extensibility -- existing
- ✓ Workspace runtime with isolated execution environments -- existing
- ✓ Board approval gates for governance -- existing
- ✓ Budget enforcement per agent and company -- existing
- ✓ CLI tool for onboarding and management -- existing
- ✓ Agent learnings system (tiered HOT/WARM/COLD memory with decay and promotion) -- local/jason
- ✓ Fresh session detection for lmstudio_direct -- local/jason
- ✓ Workspace guardrails (fallback detection, tool sandboxing) -- local/jason
- ✓ Prompt preamble injection (API cheat sheet, anti-loop rules) -- local/jason
- ✓ Agentic loop crash capture -- local/jason
- ✓ Proactive heartbeat orchestration -- local/jason
- ✓ Context budget guard (scales with maxContextTokens, default 128K) -- v1.0 Phase 1
- ✓ Loop detection circuit breaker (fingerprint + no-progress) -- v1.0 Phase 1
- ✓ Startup orphan reap (await, server_restart tag, checkoutRunId clearing) -- v1.0 Phase 1
- ✓ Idle agent pre-check (skip LM Studio when no assigned issues) -- v1.0 Phase 1
- ✓ DB-backed per-agent error backoff (2 retries, 5min, survives restarts) -- v1.0 Phase 2
- ✓ Global LM Studio connection backoff -- v1.0 Phase 2
- ✓ "Backoff" reviewable status in UI -- v1.0 Phase 2
- ✓ Model upgrade to Qwen3 32B dense (32B active, 128K context) -- v1.0 Phase 2
- ✓ heartbeat_summary event for clean exit detection -- v1.0 Phase 3
- ✓ Morning review UI page (per-company, agent cards, expandable errors) -- v1.0 Phase 3
- ✓ CEO heartbeat validated (5 turns, clean exit on 32B dense) -- v1.0 Phase 3
- ✓ CEO/CoS overnight orchestration with structured issue quality templates -- v2.0 Phase 4
- ✓ ROSTER.md UUID population for all 7 agents (API-referenceable) -- v2.0 Phase 4
- ✓ Anti-loop PHASE N COMPLETE markers in all HEARTBEAT.md files -- v2.0 Phase 4
- ✓ maxTurnsPerRun=50 for all agents via safe adapterConfig PATCH -- v2.0 Phase 4
- ✓ Content review pipeline (CW draft -> QA 10-category rubric -> accept/reject) -- v2.0 Phase 5
- ✓ CMO editorial calendar execution with pre-assigned file paths -- v2.0 Phase 5
- ✓ Japanese QA structured feedback with cited quotes -- v2.0 Phase 5
- ✓ CMO calendar-verbatim extraction (not creative generation) -- v2.0 Phase 5.5
- ✓ Content Writer 5-rule self-review before submission -- v2.0 Phase 5.5
- ✓ Zero-tolerance Chinese character detection in QA -- v2.0 Phase 5.5
- ✓ Note.com direct publishing via publish-note.py -- v2.0 Phase 5.5
- ✓ Founding Engineer pnpm build gate before commits -- v2.0 Phase 6
- ✓ Coaching Designer scenario workflow with FE delegation -- v2.0 Phase 6
- ✓ no_progress exit code fix (exitCode 0, errorMessage null) -- v2.0 Phase 6.1
- ✓ Zombie run reaper catches queued + running on restart -- v2.0 Phase 6.1
- ✓ http_request env var expansion with runtimeEnv priority -- v2.0 Phase 6.1
- ✓ UI heartbeat list queries capped at 50 -- v2.0 Phase 6.1
- ✓ Playwright E2E tests for agent detail page -- v2.0 Phase 7
- ✓ Smoke tests for dashboard, agents, morning review -- v2.0 Phase 7
- ✓ Browser smoke script using agent-browser CLI -- v2.0 Phase 7
- ✓ Heartbeat scheduling respects configured interval (duplicate enqueue guard + enqueue-time lastHeartbeatAt) -- v2.1 Phase 8
- ✓ Stale issue detection prevents agents from retrying done/cancelled work -- v2.1 Phase 8
- ✓ drizzle-kit generate produces correct migrations from schema changes -- v2.1 Phase 9
- ✓ Scheduling observability (SchedulingCard, enqueue metadata, color-coded morning review) -- v2.1 Phase 10
- ✓ Pre-flight and morning validation scripts for E2EV criteria assessment -- v2.1 Phase 11
- ✓ PAPERCLIP_* env var pre-expansion in run_command -- v2.1 Phase 12
- ✓ 8K tool result truncation preventing context overflow -- v2.1 Phase 12
- ✓ Pre-execution duplicate call blocking in loop detector -- v2.1 Phase 12

### Active

<!-- Next milestone requirements go here -->

### Out of Scope

- Upstream contributions -- personal fork, not contributing back
- MoneyDaruma agent activation -- paused until RenAI proves the pattern
- ChocFin agent migration -- staying paused, operational focus only
- Distributed deployment -- single-machine localhost
- Multi-user auth -- Jason is the only operator
- CMO n8n/Make.com workflow integration -- no documented workflow IDs; CMO limited to strategy/issue creation
- Automated deployment pipeline -- manual deploy after overnight review

## Context

**Current state (post v2.1):**
- 3 milestones shipped (v1.0, v2.0, v2.1), 14 phases, 33 plans total
- 64 commits in v2.1, 66 files changed (+43.7K lines)
- Platform code: TypeScript monorepo (Express + React + Drizzle ORM + PostgreSQL)
- Local LLM: Qwen3 32B dense 8-bit MLX (34.83GB VRAM), 128K context, serial execution
- All 7 RenAI agents have structured HEARTBEAT.md workflows
- E2E test suite (Playwright) covers critical UI flows
- Heartbeat scheduling bug fixed (no more 2857x/day over-firing)
- drizzle-kit migration generation restored (snapshot chain 0-44 clean)
- Agent failure root causes addressed (shell quoting, context overflow, loop detection)
- Scheduling observability in UI (SchedulingCard, enqueue metadata, morning review run counts)
- Pre-flight + morning validation scripts ready for overnight runs

**Fork relationship:**
- origin: github.com/Eventlessdrop/paperclip.git (Jason's fork -- push here)
- upstream: github.com/paperclipai/paperclip.git (official -- pull from, never push to)
- Branch: local/jason with extensions for proactive orchestration and learnings

**Three-company gradient:**

| Company | Automation | Agents | Model | Project Repo |
|---------|-----------|--------|-------|-------------|
| ChocFin | Human-assisted | 7 (paused) | qwen/qwen3-8b | None (ops, sandbox cwd) |
| MoneyDaruma | Human-in-the-loop | 12 (off) | qwen/qwen3-30b-a3b-2507 | ~/Projects/MoneyDaruma/ |
| RenAI | Fully autonomous | 7 (active) | qwen3-32b (128K) | ~/Projects/renai/ |

**RenAI agent structure:**
- CEO (`b9ecf192`) -- strategic oversight, goal reviews, progress summaries
- Chief of Staff (`f022cc6f`) -- operational coordination, idle detection, task creation, delegation
- Founding Engineer (`7fb8f0be`) -- build LINE bot, coaching scenarios, infrastructure
- CMO (`ccaa8135`) -- SEO, content strategy, outreach
- Content Writer (`6778e2d2`) -- Note.com articles, social content
- Japanese QA (`39405f69`) -- language review, cultural accuracy, LLM-ism detection
- Coaching Designer (`d1e0736f`) -- conversation flows, scenario design

**RenAI domain assets (~/Projects/renai/):**
- `content/brand-guidelines.md` -- voice, tone, visual identity
- `content/qa-japanese-llm-patterns.md` -- 10-category LLM-ism detection checklist
- `content/seo-keywords.md` -- male-primary target keywords
- `content/glossary.md` -- approved Japanese terminology
- `content/editorial-calendar.md` -- content calendar
- `scripts/publish-note.py` -- Note.com auto-publishing
- `agents/` -- per-agent instruction files (HEARTBEAT.md, SOUL.md, TOOLS.md, AGENTS.md)
- `src/` -- Next.js 15 app (app router, components, lib, pages)

**Known issues:**
- Agent failure rate <10% target needs empirical overnight validation (code fixes shipped, measurement pending)
- Pre-existing migration snapshot gaps at indices 4, 15, 16, 22, 26 (upstream, does not affect db:generate)
- preflight-check.sh warns on globalMaxConcurrentRuns=1 (the documented production setting)

## Constraints

- **Local LLM**: Qwen3 32B dense with 128K context -- no cloud API fallback
- **Single machine**: M5 Max 128GB running Paperclip + LM Studio + n8n
- **Fork compatibility**: Changes should not break upstream merge
- **Agent instruction files**: Live in ~/Projects/renai/agents/, not in Paperclip repo
- **Serial execution**: globalMaxConcurrentRuns=1, agents take turns

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Fork rather than contribute upstream | Building for personal needs, faster iteration | ✓ Good |
| Local LLM over cloud API | Zero cost for 25 agents | ✓ Good |
| Qwen3 32B dense over 30B A3B | 30B A3B had only 3B active params (MoE). 32B dense = 10x compute | ✓ Good |
| Serial execution (globalMaxConcurrentRuns=1) | Bigger model needs full VRAM per turn | ✓ Good |
| CEO/CoS split | Split strategic from operational work | ✓ Good (validated on 32B) |
| RenAI as primary test case | Fully autonomous = highest stress test | ✓ Good |
| Strangler fig pattern for platform changes | Add alongside heartbeat.ts, never rewrite | ✓ Good |
| Agent enablement via instruction files only | ~/Projects/renai/agents/ not Paperclip code | ✓ Good (all 7 agents enabled) |
| CMO as calendar executor not creative strategist | Extracts Hook, Key Points, Structure verbatim from calendar | ✓ Good |
| 10-category QA rubric over 4-dimension scoring | Produces actionable line-level rejection feedback | ✓ Good |
| maxTurnsPerRun=50 with NO_PROGRESS_THRESHOLD=5 | Headroom for 8-12 turn workflows + safety ceiling | ✓ Good |
| Safe adapterConfig PATCH (GET-merge-PATCH) | PATCH with partial object silently drops all other fields | ✓ Good (critical safety) |
| Hermes runtime is two-tier: Paperclip DB + HERMES_HOME profile config | Updating `adapterConfig.model` alone does not change runtime backend when each agent profile has its own `config.yaml` | ✓ Important (2026-04-04) |
| Local oMLX default selected by overnight bakeoff | `Qwen3.5-27B-8bit` beat Gemma and two alternate Qwen variants on weighted coding, legal, ops, and content quality with no hard first-pass failures | ✓ Important (2026-04-05) |
| Phase N COMPLETE markers as anti-loop anchors | LLM-readable format prevents agents from repeating completed phases | ✓ Good |
| Content Writer self-review before QA submission | 5 inline rules catch common LLM-isms before QA round-trip | ✓ Good |
| Zero-tolerance Chinese char detection | Qwen3 is Chinese-developed, may inject simplified Chinese into Japanese | ✓ Good (language purity) |
| FE pnpm build gate before git commit | Prevents type errors reaching repo | ✓ Good |
| CD delegates to FE via issue creation | Correct division of labor (CD designs, FE builds) | ✓ Good |
| no_progress -> succeeded (not completed) | Aligns with UI runStatusIcons map | ✓ Good |
| Defensive finally in heartbeat engine | Prevents zombie runs when catch block DB writes fail | ✓ Good |
| data-run-status on RunListItem Link element | Outermost DOM node per run row, cleanest E2E selector target | ✓ Good |
| Inline queued/running guard in tickTimers (strangler fig) | Adds alongside existing code, no rewrite risk | ✓ Good |
| lastHeartbeatAt at enqueue time, not completion | Interval measured from last fire, not last finish | ✓ Good |
| Pure function extraction (shouldSkipAgentEnqueue, isTerminalIssueStatus) | Testable without DB mocks | ✓ Good |
| Fix 0031 prevId, not 0038 | 0031 was the actual collision source | ✓ Good |
| drizzle-kit generate output as 0044 snapshot body | Authoritative schema state from the tool itself | ✓ Good |
| PAPERCLIP-only regex for env var expansion | Expand PAPERCLIP_* only, not $HOME/$PATH | ✓ Good |
| Soft prompt steer toward http_request | Recommendation not enforcement -- curl now works too | ✓ Good |
| Fingerprint check before executeTool() | Blocks 2nd identical call without wasting inference | ✓ Good |
| 8000 char tool result truncation | JSON array item counting preserves structure awareness | ✓ Good |
| noWorkCount excluded from failure rate math | Accurate real-failure percentage in morning review | ✓ Good |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd:transition`):
1. Requirements invalidated? -- Move to Out of Scope with reason
2. Requirements validated? -- Move to Validated with phase reference
3. New requirements emerged? -- Add to Active
4. Decisions to log? -- Add to Key Decisions
5. "What This Is" still accurate? -- Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check -- still the right priority?
3. Audit Out of Scope -- reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-03-27 after v2.1 milestone completion (Runtime Validation & Platform Hardening)*
