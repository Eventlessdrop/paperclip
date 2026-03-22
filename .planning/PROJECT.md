# Paperclip -- AI Agent Orchestration Platform (local/jason fork)

## What This Is

A personal fork of Paperclip extended for a three-company learning gradient toward full AI autonomy. 25 agents across ChocFin (human-assisted ops), MoneyDaruma (human-in-the-loop, paused), and RenAI (fully autonomous) all run on local LLM inference (Qwen3 30B A3B) at zero API cost. The platform manages companies, agents, heartbeats, issues, goals, learnings, and workspace execution -- orchestrating AI workers the way a company orchestrates employees.

## Core Value

Agents reliably execute work autonomously -- picking up issues, completing tasks, learning from mistakes, and reporting results -- without crashing, looping, or requiring human intervention.

## Requirements

### Validated

<!-- Shipped and confirmed valuable. Inferred from existing codebase. -->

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
- ✓ Fresh session detection for lmstudio_direct (prevents token bloat) -- local/jason
- ✓ Workspace guardrails (fallback detection, tool sandboxing) -- local/jason
- ✓ Prompt preamble injection (API cheat sheet, anti-loop rules) -- local/jason
- ✓ Agentic loop crash capture (try/catch around tool loop) -- local/jason
- ✓ Proactive heartbeat orchestration (CEO planning loop) -- local/jason
- ✓ Context budget guard (warns 28K, aborts 31K with session save) -- Phase 1
- ✓ Loop detection circuit breaker (3 identical calls or 5 no-progress turns) -- Phase 1
- ✓ Startup orphan reap (await before tick, server_restart tag, checkoutRunId clearing) -- Phase 1
- ✓ Idle agent pre-check (skip LM Studio when no assigned issues) -- Phase 1
- ✓ DB-backed per-agent error backoff (2 retries, 5min intervals, survives restarts) -- Phase 2
- ✓ Global LM Studio connection backoff (ECONNREFUSED gates all agents) -- Phase 2
- ✓ "Backoff" reviewable status in UI (amber badge, resume clears backoff) -- Phase 2
- ✓ Model upgrade from Qwen3 30B A3B (3B active) to Qwen3 32B dense (32B active, 128K context) -- Phase 2
- ✓ heartbeat_summary event for clean exit detection -- Phase 3
- ✓ Morning review UI page (per-company, agent cards, error highlights, issues counts) -- Phase 3
- ✓ CEO heartbeat validated on 32B dense (5 turns, clean exit, all steps followed) -- Phase 3
- ✓ CoS/CEO instruction file fixes (POST for checkout, search-based issue lookup) -- Phase 3

### Active

<!-- Milestone 1: Agents Run Overnight. RenAI is the test case. -->

- [x] CEO heartbeat completes without looping -- Phase 3 (validated: 5 turns, clean exit on 32B dense)
- [~] Chief of Staff heartbeat creates and assigns issues based on goal gaps -- Phase 3 (Steps 1-3 pass, Step 4 needs re-validation after instruction fix)
- [ ] Worker agents reliably pick up assigned issues and execute them
- [x] Agent error recovery -- crashed agents get logged, retried, and don't block other agents -- Phase 2
- [x] Heartbeat execution stays within 128K context window on local LLM -- Phase 1 + model upgrade
- [x] Concurrent agent runs (serial, no conflict) -- Phase 2 (globalMaxConcurrentRuns=1)
- [x] Agent run transcripts capture enough detail for morning review -- Phase 3 (morning review UI)
- [ ] System runs 8+ hours unattended without manual intervention

### Out of Scope

- Upstream contributions -- this is a personal fork, not contributing back to paperclipai/paperclip
- MoneyDaruma agent activation -- paused until RenAI proves the pattern works
- ChocFin agent migration -- staying paused, operational focus only
- Distributed deployment -- single-machine localhost is fine for now
- Multi-user auth -- Jason is the only operator
- RenAI product code -- lives in ~/Projects/renai/, not in this repo
- MoneyDaruma product code -- lives in ~/Projects/MoneyDaruma/, not in this repo

## Context

**Fork relationship:**
- origin: github.com/Eventlessdrop/paperclip.git (Jason's fork -- push here)
- upstream: github.com/paperclipai/paperclip.git (official -- pull from, never push to)
- Branch: local/jason with extensions for proactive orchestration and learnings
- Merge strategy: pull upstream improvements when they're better than local customizations

**Three-company gradient:**

| Company | Automation | Agents | Adapter | Project Repo |
|---------|-----------|--------|---------|-------------|
| ChocFin | Human-assisted | 7 (paused) | lmstudio_direct (Qwen3-8B) | None (ops only) |
| MoneyDaruma | Human-in-the-loop | 12 (idle, off) | lmstudio_direct (Qwen3-30B) | ~/Projects/MoneyDaruma/ |
| RenAI | Fully autonomous | 7 (active test case) | lmstudio_direct (Qwen3-30B) | ~/Projects/renai/ |

**RenAI agent structure (the test case):**
- CEO -- strategic oversight, goal reviews, progress summaries
- Chief of Staff -- operational coordination, idle detection, task creation, delegation
- Founding Engineer -- build LINE bot, coaching scenarios, infrastructure
- CMO -- SEO, content strategy, outreach
- Content Writer -- Note.com articles, social content
- Japanese QA -- language review, cultural accuracy, LLM-ism detection
- Coaching Designer -- conversation flows, scenario design

**Local LLM setup:**
- Model: Qwen3 30B A3B 2507 (MLX 6-bit, 24.8GB)
- Context: 32K tokens
- Parallel slots: 5 (3 for Paperclip, 2 for n8n)
- Concurrency: globalMaxConcurrentRuns=5

**Known issues from codebase analysis:**
- heartbeat.ts is ~4000 lines (monolithic, hard to debug)
- 138 type escapes (as any, @ts-ignore) across codebase
- In-memory agent start locks don't survive restarts
- lmstudio_direct retry logic may miss timeouts and partial responses
- adapterConfig PATCH replaces entire object (must fetch-merge-write)

## Constraints

- **Local LLM**: Qwen3 30B A3B with 32K context -- agents must work within these limits, no cloud API fallback
- **Single machine**: MacBook running Paperclip server + LM Studio + n8n. RAM and GPU are shared resources
- **Fork compatibility**: Changes should not break ability to merge from upstream
- **Agent instruction files**: Live in per-project dirs (e.g., ~/Projects/renai/agents/ceo/HEARTBEAT.md), not in Paperclip repo

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Fork rather than contribute upstream | Building for personal needs, not community. Faster iteration, no PR overhead | -- Pending |
| Local LLM over cloud API | Zero cost for 25 agents, Anthropic ToS concerns with automated consumer usage | ✓ Good |
| CEO/CoS split | 30B model can't track full org state + plan + delegate in one heartbeat. Split strategic from operational | -- Pending |
| RenAI as primary test case | Fully autonomous = highest stress test. If it works here, ChocFin and MoneyDaruma are easy | -- Pending |
| Qwen3 30B A3B over 80B Coder-Next | Freed 40GB RAM, 30B handles agent work adequately | ✓ Good |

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
*Last updated: 2026-03-22 after Phase 3 completion (orchestration + morning review). Milestone 1 nearly complete -- CoS re-validation and overnight run remaining.*
