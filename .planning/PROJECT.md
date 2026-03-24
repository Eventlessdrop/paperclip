# Paperclip -- AI Agent Orchestration Platform (local/jason fork)

## What This Is

A personal fork of Paperclip extended for a three-company learning gradient toward full AI autonomy. 25 agents across ChocFin (human-assisted ops), MoneyDaruma (human-in-the-loop, paused), and RenAI (fully autonomous) all run on local LLM inference (Qwen3 32B dense, 128K context) at zero API cost. The platform manages companies, agents, heartbeats, issues, goals, learnings, and workspace execution -- orchestrating AI workers the way a company orchestrates employees.

All 7 RenAI agents are now enabled with structured instruction workflows, covering content creation, code development, QA review, and strategic planning. The platform includes E2E test coverage and heartbeat stability fixes from two shipped milestones.

## Core Value

Agents reliably execute work autonomously -- picking up issues, completing tasks, learning from mistakes, and reporting results -- without crashing, looping, or requiring human intervention.

## Current Milestone: v2.1 Runtime Validation & Platform Hardening

**Goal:** Fix the heartbeat scheduling bug and platform rough edges so the 7-agent RenAI pipeline produces real overnight output, closing the 3 deferred E2EV gaps from v2.0.

**Target features:**
- Heartbeat scheduling fix (agents respect interval, no over-firing)
- Stale issue detection (agents don't get stuck on already-completed work)
- drizzle-kit generate reconciliation (auto-generated migrations working again)
- Overnight runtime validation (E2EV-01/02/03 satisfied with real activity)
- Observability improvements (operator can diagnose scheduling/run issues faster)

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

### Active

<!-- v2.1: Runtime Validation & Platform Hardening -->

- [ ] Heartbeat scheduling respects configured interval for all exit types (no_work, succeeded, failed)
- [ ] Stale issue detection prevents agents from retrying completed/done work
- [ ] drizzle-kit generate produces correct migrations from schema changes
- [ ] Full overnight run: CoS assigns work, workers execute, QA reviews content (E2EV-01)
- [ ] At least one article completes CMO->CW->QA pipeline overnight (E2EV-02)
- [ ] Morning review shows meaningful agent activity (E2EV-03)
- [ ] Operator can see scheduling diagnostics (interval, next fire time, over-fire detection)

### Out of Scope

- Upstream contributions -- personal fork, not contributing back
- MoneyDaruma agent activation -- paused until RenAI proves the pattern
- ChocFin agent migration -- staying paused, operational focus only
- Distributed deployment -- single-machine localhost
- Multi-user auth -- Jason is the only operator
- CMO n8n/Make.com workflow integration -- no documented workflow IDs; CMO limited to strategy/issue creation
- Automated deployment pipeline -- manual deploy after overnight review

## Context

**Current state (post v2.0):**
- 2 milestones shipped (v1.0, v2.0), 9 phases, 23 plans total
- 79 commits in v2.0 alone, 88 files changed (+13.4K lines)
- Platform code: TypeScript monorepo (Express + React + Drizzle ORM + PostgreSQL)
- Local LLM: Qwen3 32B dense 8-bit MLX (34.83GB VRAM), 128K context, serial execution
- All 7 RenAI agents have structured HEARTBEAT.md workflows
- E2E test suite (Playwright) covers critical UI flows
- 3 runtime validation requirements deferred (E2EV-01/02/03) -- need clean overnight run post-stability fixes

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
- drizzle-kit generate broken (upstream merge snapshot collision) -- manual migrations
- E2EV-01/02/03 runtime validation needs clean overnight run after Phase 6.1 fixes
- Heartbeat scheduling may still over-fire for some agents (CMO ran 2857x in 24h, should be ~24)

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
| Phase N COMPLETE markers as anti-loop anchors | LLM-readable format prevents agents from repeating completed phases | ✓ Good |
| Content Writer self-review before QA submission | 5 inline rules catch common LLM-isms before QA round-trip | ✓ Good |
| Zero-tolerance Chinese char detection | Qwen3 is Chinese-developed, may inject simplified Chinese into Japanese | ✓ Good (language purity) |
| FE pnpm build gate before git commit | Prevents type errors reaching repo | ✓ Good |
| CD delegates to FE via issue creation | Correct division of labor (CD designs, FE builds) | ✓ Good |
| no_progress -> succeeded (not completed) | Aligns with UI runStatusIcons map | ✓ Good |
| Defensive finally in heartbeat engine | Prevents zombie runs when catch block DB writes fail | ✓ Good |
| data-run-status on RunListItem Link element | Outermost DOM node per run row, cleanest E2E selector target | ✓ Good |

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
*Last updated: 2026-03-24 after v2.1 milestone initialization (Runtime Validation & Platform Hardening)*
