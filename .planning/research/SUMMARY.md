# Project Research Summary

**Project:** RenAI v2.0 -- Agent Enablement Milestone
**Domain:** Autonomous AI agent instruction engineering for local LLM (Qwen3 32B)
**Researched:** 2026-03-23
**Confidence:** HIGH

## Executive Summary

RenAI v2.0 is an agent enablement milestone: the Paperclip platform is stable, 7 agents exist with heartbeat schedules and valid API access, but none of the worker agents (Content Writer, Founding Engineer, Coaching Designer, CMO, Japanese QA) produce reliable domain output. The root cause is consistent across all five: instruction files describe roles and constraints but omit concrete execution procedures. The platform's prompt builder already inlines HEARTBEAT.md, SOUL.md, and TOOLS.md into every system prompt -- making "mandatory first actions to read these files" a waste of 3 turns per heartbeat (12% of the 25-turn max). The fix is not more platform work; it is surgical rewriting of each agent's HEARTBEAT.md to include numbered phases with PHASE N COMPLETE markers, explicit output file paths and formats, and hard exit criteria.

The recommended approach is a staged enablement sequence: fix CEO/CoS first (they control work assignment for everyone), then enable Japanese QA (the quality gate every content agent depends on), then Content Writer (highest value, highest confirmed failure rate), then CMO, Founding Engineer, and Coaching Designer. Each stage should be validated with a single observed heartbeat before the next agent is enabled. The one confirmed production bug -- Content Writer gets no_progress because HEARTBEAT.md tells it what references to read but never says "write the article to this file at this path" -- is representative of the gap throughout the system. Every worker agent has the same structural problem.

The primary risk is the multi-agent coordination surface: four agents (Content Writer, Japanese QA, CMO, Coaching Designer) share a content pipeline with no defined handoff protocol. Content Writer has no instruction for how to submit to QA; QA has no reliable mechanism to discover pending reviews; Coaching Designer produces prose designs that Founding Engineer must translate to code. Without explicit pipeline stage conventions (issue status transitions and agent reassignment), the pipeline will never complete end-to-end. The mitigation is entirely instruction-file based -- no platform changes needed -- but every handoff point must be defined before any worker is enabled overnight.

## Key Findings

### Recommended Stack

The instruction engineering stack for Qwen3 32B is the four-file system (AGENTS.md, HEARTBEAT.md, SOUL.md, TOOLS.md) assembled by the lmstudio-direct prompt builder. The preamble is injected at position 1 and wins all conflicts via primacy bias -- instruction files must extend the preamble, not fight it. The `/no_think` mode is already active on all agents via `suppressThinking: true` and saves 2K-6K tokens per turn. Native OpenAI-compatible function calling is active; ReAct stopword patterns (Action:/Observation:) must NOT appear in instruction files because Qwen3's thinking tokens may contain them and confuse the fallback parser.

**Core technologies:**
- Qwen3 32B dense (128K context) -- LLM backbone, `/no_think` mode active, function calling via OpenAI-compatible API
- lmstudio-direct adapter -- prompt assembly, tool execution, context budget enforcement (warn 70%, abort 85%)
- Four-file instruction system (AGENTS.md/HEARTBEAT.md/SOUL.md/TOOLS.md) -- auto-inlined by prompt-builder.ts at positions 2-5 in system prompt
- Issue status transitions -- multi-agent pipeline coordination mechanism (no direct agent-to-agent calls)
- `write_file`/`edit_file`/`run_command` tool set -- all content production and code output goes through these, never via response text

**Critical constraints:** AGENTS.md must be under 200 lines; HEARTBEAT.md under 120 lines; system prompt at startup is ~6K-10K tokens leaving ~90K-100K tokens for execution history. Do NOT instruct agents to re-read HEARTBEAT.md, SOUL.md, TOOLS.md, COMPANY.md, or ROSTER.md -- all are pre-loaded.

### Expected Features

The features research is grounded in direct analysis of all 7 agent instruction files and confirmed production failures from PROJECT.md.

**Must have (table stakes) -- agents cannot function without these:**
- Concrete content creation instructions in HEARTBEAT.md: file path convention (`content/articles/NNN-slug.md`), naming rules, first action after checkout
- Git commit workflow for code agents (Founding Engineer, Coaching Designer): branch policy, commit message format, push instruction
- Issue description quality standard for CoS-created tasks: topic, keyword, word count, acceptance criteria embedded in description at creation time
- Submit-for-QA handoff protocol: Content Writer sets status `in_review`, reassigns issue to Japanese QA UUID (`39405f69`)
- QA blocked-feedback format: structured comment with cited quotes, pattern category references, specific lines to fix
- Agent UUIDs in ROSTER.md: CoS and CEO need actual UUIDs for API calls, not role-name inferences
- CEO progress summary via POST /api/issues/{id}/comments (not file write) -- confirmed broken production bug
- TypeScript Scenario interface documentation for Coaching Designer: exact fields (id, titleJa, titleEn, descriptionJa, context)
- `content/articles/` path in Japanese QA TOOLS.md: QA cannot find drafts without knowing where they are written

**Should have (differentiators) -- improve quality, not blocking:**
- CMO n8n workflow trigger instructions with actual workflow IDs and curl commands
- Heartbeat output limit for Content Writer (max 1-2 articles per session)
- Coaching Designer design-to-engineering handoff (create Paperclip issue from design artifact)
- Founding Engineer Vercel deploy verification step
- QA tweet-length content scoring guidance (adapted rubric for shorter format)
- CMO calendar file authority clarified (content/editorial-calendar.md is canonical)

**Defer (v2+):**
- X/Twitter direct publishing mechanism (requires CMO + n8n/Make.com integration, compliance risk)
- QA coaching scenario rubric (specialized for roleplay language register)
- CEO empty-goals and all-goals-achieved fallback behaviors

**Anti-features (do not build):**
- Agent-to-agent direct API calls -- heartbeat lag is acceptable, direct calls cause cascading context blocks
- Auto-approve on QA score 8+ -- removes the final human check that catches systematic prompt drift
- CoS assigning 3+ issues per idle worker -- serial execution means this creates a backlog faster than workers can clear it

### Architecture Approach

The prompt builder assembles the system prompt in a fixed 11-position order, with the Tool Usage Preamble at position 1 (highest primacy) and Agent Learnings at position 11 (lowest). HEARTBEAT.md, SOUL.md, and TOOLS.md are auto-inlined at positions 3-5 regardless of whether AGENTS.md references them. COMPANY.md and ROSTER.md are pre-loaded by `loadPaperclipContext()` at position 7. Domain assets (brand-guidelines.md, qa-japanese-llm-patterns.md, etc.) are NOT pre-loaded and must be read just-in-time during execution.

**Major components:**
1. AGENTS.md -- identity anchor, safety constraints, forbidden paths (30-50 lines; must NOT instruct re-reads of pre-inlined files)
2. HEARTBEAT.md -- execution checklist, numbered phases with PHASE N COMPLETE markers, one action per step, explicit output paths (60-120 lines)
3. SOUL.md -- persona and voice, decision defaults for ambiguous situations, language register for Japanese agents (30-60 lines)
4. TOOLS.md -- tool invocations, comment format template, role-specific command examples, workspace output paths (30-50 lines)
5. Domain assets (content/) -- read just-in-time during execution, explicitly listed in HEARTBEAT.md with read order and usage intent
6. Issue status transitions -- the only coordination mechanism between agents; pipeline stages (todo -> in_progress -> in_review -> done) must be documented in each agent's HEARTBEAT.md

**Build order:** CEO/CoS (Stage 1) -> Japanese QA (Stage 2) -> Content Writer (Stage 3) -> CMO (Stage 4) -> Founding Engineer (Stage 5) -> Coaching Designer (Stage 6).

### Critical Pitfalls

1. **No execution template for worker agents** -- the confirmed Content Writer no_progress failure. Every artifact-producing agent needs a worked example in HEARTBEAT.md: exact file path, file structure, first command after checkout. Without this, agents read reference files and then stall because they cannot confidently produce output they have never been shown.

2. **Issue description is the sole domain context** -- CoS creates issues with titles only, no domain parameters. Workers receive "write a Note.com article" without topic, keyword, word count, or file path hint. Fix: CoS HEARTBEAT.md must read `content/editorial-calendar.md` before creating content issues and embed all domain parameters in the description.

3. **Multi-agent pipeline has undefined handoffs** -- Content Writer does not know how to signal QA; QA does not know how to discover pending reviews; Coaching Designer produces prose designs Founding Engineer must translate. All three gaps are fixable with instruction additions only (issue status transitions + agent UUID assignment). No platform changes needed.

4. **Coding agent skips build verification** -- Founding Engineer modifies TypeScript and marks the issue done without running `pnpm build`. Fix: make build verification a hard exit criterion with the exit code pasted into the issue comment as evidence.

5. **Redundant pre-inlined file reads waste 12% of available turns** -- all 7 AGENTS.md files currently instruct agents to read HEARTBEAT.md, SOUL.md, and TOOLS.md as their first three actions. These files are already in the system prompt. Remove this block and replace with a note that companion files are pre-loaded.

## Implications for Roadmap

Based on combined research, the recommended phase structure has 6 discrete phases, each validatable with a single observed heartbeat before the next agent is enabled.

### Phase 1: Foundation Fixes (Orchestration Layer)

**Rationale:** CEO and CoS control work assignment for all downstream agents. Any bug in their instructions becomes a system-wide bug. CEO has one confirmed broken behavior (progress summary writes to file). CoS has a critical capability gap (thin issue descriptions cause worker no_progress). Fix both before enabling any worker. This phase also includes cross-cutting fixes that benefit all agents: remove redundant file reads from all AGENTS.md files, add PHASE N COMPLETE markers to all HEARTBEAT.md files, and populate ROSTER.md with agent UUIDs.

**Delivers:** 8+ hours of reliable overnight CEO + CoS operation; CoS creates issues with embedded domain parameters that workers can act on; ROSTER.md contains agent UUIDs for API calls.

**Addresses:** CEO progress summary API fix (P1), agent UUIDs in ROSTER.md (P1), CoS issue description standard (P1), CoS capability map for role assignment, cross-cutting AGENTS.md redundancy removal.

**Avoids:** Wrong role assignment (Pitfall 6), issue description lacks domain context (Pitfall 2), redundant pre-inlined file reads (Architecture Problem 1).

### Phase 2: Quality Gate Activation (Japanese QA)

**Rationale:** Japanese QA is the gate all content must pass through. Enable QA before content workers so the quality pipeline is operational when Content Writer starts producing output. QA's broken handoff (no way to discover pending reviews) and weak feedback format (no cited quotes) would block the entire content pipeline if discovered after Content Writer is running.

**Delivers:** QA agent that reliably discovers pending reviews, scores against the 4-dimension rubric with cited violations, and returns structured feedback via issue comment with correct status transition back to Content Writer.

**Addresses:** QA content discovery mechanism (P1), QA blocked-feedback format with quoted violations (P1), content/articles/ path in TOOLS.md (P1).

**Avoids:** QA scores without citing violations (Pitfall 4), undefined pipeline handoffs (Pitfall 3).

### Phase 3: Content Pipeline End-to-End (Content Writer)

**Rationale:** Content Writer is the highest-value worker and has the highest confirmed failure rate. With CEO/CoS and QA stable, enabling Content Writer tests the full content pipeline: CoS creates issue -> Content Writer drafts -> QA reviews -> Content Writer revises (if needed) -> publish. This is the first observable end-to-end test.

**Delivers:** At least one complete content article cycle -- issue created with domain parameters, draft written to correct file path, QA review completed, approval comment on issue.

**Addresses:** Content Writer "how to start" instruction (P1), submit-for-QA handoff protocol (P1), QA result return to writer (P1), file path convention and naming (P1), heartbeat output limit (P2).

**Avoids:** No execution template (Pitfall 1, the primary confirmed failure), reference files skipped (Pitfall 3), premature "done" status (Pitfall 7), reasoning-action mismatch on file writes (Pitfall 10).

### Phase 4: Content Strategy Layer (CMO)

**Rationale:** CMO enables strategic content direction -- it reads the editorial calendar, creates Content Writer issues with full domain parameters, and owns the content scheduling pipeline. Enable after Content Writer is validated so the CMO's issue creation feeds a proven execution pipeline. If CMO runs before the pipeline is validated, strategy artifacts pile up with no execution.

**Delivers:** CMO heartbeats that read `content/editorial-calendar.md` and create Content Writer issues with topic, keyword, word count, and linked calendar entry. No more CoS-guessed content topics.

**Addresses:** CMO calendar file authority (P2), CMO editorial-calendar-to-issue handoff (P2), CMO n8n workflow instructions (P2, partial).

**Avoids:** CMO strategy not translated to executable issues (Pitfall 9).

**Research flag:** CMO's n8n/Make.com workflow integration is underdeveloped -- actual workflow IDs and trigger commands are not documented anywhere in the codebase. This phase may need a sub-task to document or create the n8n workflows before the CMO TOOLS.md can be updated. Alternatively, scope CMO to strategy-only (issue creation) for v2.0 and defer automation execution.

### Phase 5: Code Pipeline (Founding Engineer)

**Rationale:** Enable last among core workers -- code changes are the most dangerous failure mode (bad commits block all downstream agents). Enable after content pipeline is validated, giving the Founding Engineer a proven model to follow for build-verify-commit discipline.

**Delivers:** Founding Engineer that reads an assigned issue, makes targeted TypeScript changes, verifies with `pnpm build` (pasting exit code as evidence), commits to current branch with descriptive message, and sets issue to `in_review`.

**Addresses:** Git commit workflow (P1), build verification as hard exit criterion (P1), Vercel deploy verification (P2).

**Avoids:** Coding agent skips build verification (Pitfall 5), code changes volatile until committed (Features P1 gap).

### Phase 6: Product Design Layer (Coaching Designer)

**Rationale:** Enable last. Coaching Designer modifies `src/lib/coaching.ts` (core product) and all changes require Japanese QA sign-off. By Phase 6, QA is validated and the code pipeline is proven, so the full Coaching Designer loop (design -> TypeScript edit -> build verify -> QA review) is supportable.

**Delivers:** Coaching Designer that writes TypeScript-compatible JSON scenario entries directly to `src/lib/coaching.ts`, verifies with `pnpm build`, and creates a Paperclip issue for QA review rather than writing prose designs to issue comments.

**Addresses:** Coaching Designer TypeScript interface documentation (P1), design-to-engineering handoff (P2).

**Avoids:** Coaching Designer produces prose not code (Pitfall 8), Coaching Designer writes invalid TypeScript fields breaking pnpm build.

### Phase Ordering Rationale

- Orchestration agents (CEO/CoS) come first because they create work for all workers. A broken CoS creates broken issues that cause all workers to fail with no progress.
- Quality gate (Japanese QA) comes before content workers because without QA active, the content pipeline has no exit condition -- Content Writer would draft forever with no pipeline completion.
- Content Writer before CMO because the CMO's primary output is Content Writer issues; validating the execution pipeline first means CMO's created issues will actually be executed.
- Founding Engineer before Coaching Designer because Coaching Designer's TypeScript edits require build verification that uses the same `pnpm build` infrastructure as Founding Engineer -- validating that infrastructure first reduces Coaching Designer's failure surface.
- Each phase is a single agent with a single observable heartbeat as the validation gate. Do not proceed to the next phase until the current agent runs clean.

### Research Flags

Phases likely needing deeper investigation during planning:
- **Phase 4 (CMO):** n8n/Make.com workflow integration is underdocumented. CMO TOOLS.md claims automation is available but no workflow IDs or trigger commands exist. Need to either document existing workflows or decide CMO is strategy-only for v2.0.
- **Phase 3 (Content Writer):** NOTE_EMAIL, NOTE_PASSWORD, NOTE_USER_ID environment variable injection into the Paperclip agent environment is unverified. The publish step cannot be tested until these variables are confirmed available in the agent shell environment.

Phases with standard well-understood patterns (skip deep research):
- **Phase 1 (CEO/CoS):** Fixes are all instruction edits -- specific, low-risk, well-understood from CEO validation run history.
- **Phase 2 (Japanese QA):** QA scoring rubric and qa-japanese-llm-patterns.md are comprehensive. The gap is instruction-only (handoff protocol + output template).
- **Phase 5 (Founding Engineer):** Git workflow and `pnpm build` verification are standard patterns. The gap is omission, not complexity.
- **Phase 6 (Coaching Designer):** TypeScript Scenario interface is defined in coaching.ts and just needs to be documented. The gap is documentation, not design.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | Instruction file patterns verified against CEO validation run (5 turns, clean exit). Qwen3 behavior confirmed from official docs and direct codebase analysis of prompt-builder.ts. |
| Features | HIGH | Based on direct analysis of all 7 agent instruction files plus two confirmed production bugs from PROJECT.md. No speculative features -- all gaps observed directly. |
| Architecture | HIGH | Based on direct codebase analysis of prompt-builder.ts and all 7 agent instruction sets. Assembly order and auto-inline behavior are ground truth, not inference. |
| Pitfalls | HIGH | 10 pitfalls identified: 1 confirmed in production (Content Writer no_progress), remainder grounded in MAST failure taxonomy (UC Berkeley 2025) and direct codebase observation. |

**Overall confidence:** HIGH

### Gaps to Address

- **n8n/Make.com CMO integration:** CMO TOOLS.md claims these tools are available but no workflow IDs or curl commands exist. During Phase 4 planning, decide: document existing n8n workflows, or scope CMO to strategy-only (issue creation) without automation execution for v2.0.
- **NOTE_EMAIL/PASSWORD/USER_ID env var injection:** The publish-note.py script requires these vars. Verify they are injected into the Paperclip agent shell environment before enabling the Content Writer's publish step. If not, the Content Writer can write drafts but cannot publish.
- **ROSTER.md UUID population:** UUIDs are available in the Paperclip DB via `GET /api/companies/{id}/agents`. This is a data entry task, not a design question. Must be completed in Phase 1 before CoS or CEO run overnight.
- **`in_review` status availability:** The research recommends using `in_review` as a pipeline handoff state. Verify this status exists in the Paperclip issues schema before writing it into Content Writer and QA instruction files. If it does not exist, use `blocked` with a `[AWAITING-QA]` prefix convention in comments.

## Sources

### Primary (HIGH confidence)
- Direct codebase analysis: `packages/adapters/lmstudio-direct/src/server/prompt-builder.ts` -- prompt assembly order, auto-inline behavior, companion file resolution patterns
- Direct codebase analysis: all 7 agent instruction file sets in `/Users/jasoneveraert/Projects/renai/agents/` -- baseline gap analysis
- CEO heartbeat validation (PROJECT.md): "CEO heartbeat validated (5 turns, clean exit on 32B dense)" -- confirms four-file structure + numbered phases work
- PROJECT.md known issues: "Content Writer gets no_progress when assigned work", "CEO progress summary posts as text" -- confirmed production failures
- [Qwen3 official function calling docs](https://qwen.readthedocs.io/en/latest/framework/function_call.html) -- tool definition format, ReAct warning
- [Qwen3 blog post on thinking modes](https://qwenlm.github.io/blog/qwen3/) -- /think and /no_think behavior, token savings
- [AGENTS.md specification (agentsmd.org)](https://github.com/agentsmd/agents.md) -- three-tier boundary system, executable commands first pattern

### Secondary (MEDIUM confidence)
- [Why do Multi-Agent LLM Systems Fail -- MAST taxonomy, UC Berkeley 2025](https://arxiv.org/abs/2503.13657) -- 14 failure modes; FM-1.2, FM-2.6, FM-3.1 directly applicable
- [How Do LLMs Fail in Agentic Scenarios (arxiv 2512.07497)](https://arxiv.org/html/2512.07497v1) -- premature action without grounding confirmed across Qwen-class models
- [Why Multi-Agent LLM Systems Fail -- Augment Code](https://www.augmentcode.com/guides/why-multi-agent-llm-systems-fail-and-how-to-fix-them) -- "79% of failures originate from specification and coordination issues"
- [2026 Reliable Agentic Workflows playbook](https://promptengineering.org/agents-at-work-the-2026-playbook-for-building-reliable-agentic-workflows/) -- five-stage loop, structured outputs, verification gates
- [Qwen3 HuggingFace discussion: tool calling with complex prompts](https://huggingface.co/Qwen/Qwen3-235B-A22B/discussions/20) -- large custom system prompts + tool calling can conflict

### Tertiary (LOW confidence)
- [AI agent infinite loop prevention](https://www.fixbrokenaiapps.com/blog/ai-agents-infinite-loops) -- MAX_AGENT_TURNS, repetitive action detection -- needs validation against specific lmstudio-direct implementation
- [5 AI Agent Failures in Production -- DEV Community](https://dev.to/nebulagg/5-ai-agent-failures-in-production-and-how-to-fix-them-2nm0) -- coding agent failure modes, intermediate test validation absence

---
*Research completed: 2026-03-23*
*Ready for roadmap: yes*
