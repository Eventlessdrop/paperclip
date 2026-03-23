# Paperclip -- AI Agent Orchestration Platform (local/jason fork)

## What This Is

A personal fork of Paperclip extended for a three-company learning gradient toward full AI autonomy. 25 agents across ChocFin (human-assisted ops), MoneyDaruma (human-in-the-loop, paused), and RenAI (fully autonomous) all run on local LLM inference (Qwen3 32B dense, 128K context) at zero API cost. The platform manages companies, agents, heartbeats, issues, goals, learnings, and workspace execution -- orchestrating AI workers the way a company orchestrates employees.

## Core Value

Agents reliably execute work autonomously -- picking up issues, completing tasks, learning from mistakes, and reporting results -- without crashing, looping, or requiring human intervention.

## Current Milestone: v2.0 RenAI Agent Enablement

**Goal:** Make all 7 RenAI agents capable of executing their domain work autonomously -- from receiving a Paperclip issue to producing real output (code, content, QA reviews, conversation designs).

**Target features:**
- CEO/CoS refinement and overnight validation
- Founding Engineer can read/write Next.js code, run builds, commit
- Content Writer can produce Note.com articles, use publish script, submit for QA
- CMO can execute content calendar, manage SEO strategy
- Japanese QA can review content against LLM-ism checklist with structured feedback
- Coaching Designer can design conversation flows and scenario scripts
- End-to-end: CoS assigns work, workers execute, QA reviews, content publishes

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

### Active

<!-- Milestone 2: RenAI Agent Enablement -->

- [ ] CEO/CoS overnight validation -- both complete full heartbeat cycles reliably for 8+ hours
- [ ] Founding Engineer executes code tasks -- reads codebase, writes Next.js code, runs builds, commits
- [ ] Content Writer produces Note.com articles -- follows brand voice, uses publish script, submits for QA
- [ ] CMO executes content strategy -- manages editorial calendar, SEO keywords, campaign planning
- [ ] Japanese QA reviews content -- scores against LLM-ism checklist, provides structured accept/reject feedback
- [ ] Coaching Designer creates conversation flows -- designs scenarios for the coaching engine
- [ ] End-to-end agent loop -- CoS assigns, workers execute, QA reviews, output published

### Out of Scope

- Upstream contributions -- personal fork, not contributing back
- MoneyDaruma agent activation -- paused until RenAI proves the pattern
- ChocFin agent migration -- staying paused, operational focus only
- Distributed deployment -- single-machine localhost
- Multi-user auth -- Jason is the only operator
- Platform code changes -- v2.0 focuses on agent instructions, not Paperclip codebase (except minor fixes)

## Context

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

**Local LLM setup:**
- Model: Qwen3 32B dense 8-bit MLX (34.83GB)
- Context: 128K tokens
- Parallel slots: 1 (serial execution)
- Concurrency: globalMaxConcurrentRuns=1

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
- drizzle-kit generate broken (upstream merge snapshot collision) -- manual migrations
- CoS Step 4 needs re-validation after instruction fix
- CEO progress summary posts as text, not API comment (instruction fix applied)
- Content Writer gets no_progress when assigned work (doesn't know HOW to produce content)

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
| Agent enablement via instruction files | ~/Projects/renai/agents/ not Paperclip code | -- Pending |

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
*Last updated: 2026-03-23 after v2.0 milestone initialization (RenAI Agent Enablement)*
