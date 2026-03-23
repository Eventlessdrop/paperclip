# Architecture Research

**Domain:** Agent Instruction File Architecture -- RenAI v2.0
**Researched:** 2026-03-23
**Confidence:** HIGH (based on direct codebase analysis of all 7 agent instruction sets + prompt-builder.ts)

---

## How the Prompt Builder Actually Works

Before discussing structure, understand what the prompt builder does to your instruction files. This is ground truth, not assumption.

```
AGENTS.md (entry point, read by Paperclip)
    |
    v
prompt-builder.ts resolveAndInlineCompanionFiles()
    |
    ├── Pattern 1: $AGENT_HOME/FILENAME.md references in AGENTS.md
    ├── Pattern 2: agents/<role>/FILENAME.md references in AGENTS.md
    └── Pattern 3: Always inline HEARTBEAT.md, SOUL.md, TOOLS.md if they exist
            (regardless of whether AGENTS.md references them)
    |
    v
System prompt assembly order:
    1. Tool Usage Preamble (platform-injected anti-loop rules, JSON format, API routes)
    2. AGENTS.md content (role identity, safety, mandatory first actions)
    3. --- HEARTBEAT.md (already inlined) ---
    4. --- SOUL.md (already inlined) ---
    5. --- TOOLS.md (already inlined) ---
    6. Communication Style (platform default or custom file)
    7. Paperclip Platform Reference (API reference, types, ROSTER.md, COMPANY.md)
    8. Paperclip Environment (agent ID, company ID, run ID, API key)
    9. Workspace context (cwd, repo, branch)
    10. Wake context (reason, task ID, comment ID, approval ID)
    11. Agent Learnings (HOT/WARM/COLD memories from DB)
```

**Critical implication:** HEARTBEAT.md, SOUL.md, and TOOLS.md are ALREADY IN THE SYSTEM PROMPT before the agent executes its first turn. The "Mandatory First Actions: read these files" pattern in current AGENTS.md is wasteful -- it consumes 3 tool call turns reading files that are already loaded. For a 32B model running a 6-step heartbeat, that can be 50% of the available turns wasted on redundant reads.

COMPANY.md and ROSTER.md are also pre-loaded via `loadPaperclipContext()`. Any agent instruction that says "read agents/COMPANY.md" is also wasted.

---

## File Responsibilities (What Goes Where)

### AGENTS.md -- Identity and Safety Anchor

**Purpose:** The entry point Paperclip points at. Sets absolute identity, safety constraints, and awareness that companion files exist. Does NOT duplicate what HEARTBEAT.md says.

**Correct content:**
- One-sentence role declaration ("You are the Content Writer of RenAI.")
- Home directory declaration (for relative path resolution)
- Safety rules that are non-negotiable (never exfiltrate, QA gate, etc.)
- Forbidden paths list
- Brief reference map (what each companion file contains)

**What to remove:**
- "Mandatory First Actions: read HEARTBEAT.md, SOUL.md, TOOLS.md" -- these are pre-inlined, reading them again wastes turns
- Step-by-step heartbeat instructions (they belong in HEARTBEAT.md, not repeated here)
- Detailed goal descriptions (too long for the anchor file)

**Size target:** 30-50 lines. This file is read alongside three inlined files; keep it short.

### HEARTBEAT.md -- Execution Checklist (Authoritative)

**Purpose:** The single source of truth for "what do I do this heartbeat." Numbered steps, one action per step, in order. Workers follow this exactly; no interpretation needed.

**Correct content:**
- Numbered phases (Phase 1, Phase 2, etc.) with explicit "PHASE N COMPLETE" markers
- One API call or one action per step -- never "do X and Y" in the same step
- Concrete file paths for domain assets (exact path, no vague "read brand guidelines")
- "When Nothing Assigned" idle behavior with a ranked list of fallback activities
- Role-specific content type standards (for content-facing agents: formats, word counts, pipeline steps)
- API usage rules (UUID requirement, header format, checkout before work)

**What to remove:**
- Identity declarations (in SOUL.md)
- Tool availability details (in TOOLS.md)
- Persona voice (in SOUL.md)

**Size target:** 60-120 lines. Long enough to be specific, short enough to not bury the critical path.

**The no_progress problem:** Content Writer currently gets no_progress because HEARTBEAT.md tells it to read domain assets but does not tell it what to DO with them to produce an article. The checklist must include the production steps: read assets -> create outline -> draft content -> write to file -> checkout issue -> post comment requesting QA. Each step must be explicit.

### SOUL.md -- Persona and Voice

**Purpose:** Grounds the model's identity and behavioral defaults. Read once per heartbeat (via inline), shapes how the agent communicates and makes judgment calls not covered by HEARTBEAT.md.

**Correct content:**
- Who this agent is and what they care about (professional posture)
- Voice and tone guidelines (direct, warm, technical, etc.)
- Decision-making principles for ambiguous situations
- What this agent explicitly does NOT do (boundary clarity)

**What to remove:**
- Process steps (they belong in HEARTBEAT.md)
- Tool availability (belongs in TOOLS.md)
- Repetition of safety rules (in AGENTS.md)

**Size target:** 30-60 lines. Persona is concentrated -- long SOUL.md files diffuse the identity.

**Special consideration for Japanese-language agents:** SOUL.md for Content Writer and Japanese QA must include explicit language register guidance. These agents generate content in Japanese; the persona must anchor the register (casual tamego, not keigo) before any output is produced.

### TOOLS.md -- Capability Reference

**Purpose:** Tells the agent exactly what tools and scripts it can use, with correct invocations. Prevents the model from hallucinating tool names or using wrong paths.

**Correct content:**
- Paperclip API base URL pattern and auth header
- Shell tool paths (node, pnpm, python3 -- with absolute paths)
- Script invocations with correct arguments (publish-note.py example with flags)
- Comment format template (Status/What changed/Blockers/Next)
- Role-specific command examples (pnpm build for Engineer, python3 scripts/ for Content Writer)
- What content goes where (workspace paths for output files)

**What to remove:**
- Environment variable setup (already in system prompt via buildApiContext)
- API route documentation (already in Tool Usage Preamble via buildToolUsagePreamble)
- Heartbeat procedure steps (in HEARTBEAT.md)

**Size target:** 30-50 lines. Short and reference-only -- not a tutorial.

---

## Domain Asset Referencing Patterns

Domain assets (brand-guidelines.md, qa-japanese-llm-patterns.md, seo-keywords.md, glossary.md) are NOT auto-inlined by the prompt builder. They live in `content/` and must be explicitly read by agents during execution.

### Pattern A: Just-in-Time Read (Current -- Correct)

Agents read domain assets at the point in HEARTBEAT.md when they need them (before writing content). This is the right pattern: it avoids loading large asset files into every heartbeat, only loading them when they are actually going to be used.

**Make it explicit:** The HEARTBEAT.md step must say both WHAT to read and HOW to use it:

```markdown
## 3. Checkout and Work

Before writing any content:
1. Read `content/brand-guidelines.md` -- extract voice register and content rules
2. Read `content/glossary.md` -- note approved Japanese terms to use
3. Read `content/qa-japanese-llm-patterns.md` -- note patterns to AVOID
4. Read `content/seo-keywords.md` -- pick 2-3 keywords to naturally incorporate
5. Write a 3-bullet outline BEFORE writing the full article
6. Write the article to `content/articles/NNN-slug.md`
7. Comment on the issue with the file path and a request for Japanese QA review
```

The current version stops at "read X" without specifying the production steps. The agent reads the files, then has no instruction on what to do next and loops.

### Pattern B: Agent-Home Assets (Additional Files in agents/<role>/)

CMO already has this -- it has `CONTENT_CALENDAR.md`, `marketing-strategy.md`, `seo_strategy_jp.md` alongside its AGENTS.md. These are NOT auto-inlined (only HEARTBEAT.md, SOUL.md, TOOLS.md are always inlined).

**Recommendation:** Reference these explicitly in HEARTBEAT.md with a read instruction, not in AGENTS.md. They are operational data the agent needs during execution, not identity data.

```markdown
## 3. Checkout and Work

- Read `agents/cmo/CONTENT_CALENDAR.md` to see the current editorial schedule
- Read `agents/cmo/seo_strategy_jp.md` for current keyword priorities
```

### Pattern C: Company-Wide Reference Assets (agents/COMPANY.md, agents/ROSTER.md)

These are already pre-loaded by `loadPaperclipContext()`. Do NOT instruct agents to read them. Current TOOLS.md files for every agent say "Read agents/COMPANY.md for company-wide context" -- this is redundant. Remove these lines.

---

## Build Order: Agent Enablement Sequence

Agents depend on each other. Enable in this order to maximize testable value at each stage.

### Stage 1: CEO + CoS (Validate overnight reliability)

Both are already partially validated (CEO: 5 turns clean exit; CoS Step 4 needs re-validation). These two must be stable before any workers are enabled -- they control work assignment for everyone else.

**Blocker to fix first:** CoS Step 4 re-validation after instruction fix. The CoS HEARTBEAT.md currently lacks explicit deduplication logic -- it searches for existing issues but the step is not specific enough about checking all statuses including "done" and "cancelled". The AGENTS.md already has this rule; it needs to move into HEARTBEAT.md Step 4.

**Deliverable:** 8+ hours of overnight CEO + CoS running without human intervention.

### Stage 2: Japanese QA

Enable QA before content workers. QA is the gate that all content must pass through. Without QA active, Content Writer and CMO have no pipeline to complete their work.

**Instruction gap:** Japanese QA TOOLS.md does not tell the agent HOW to communicate a QA decision back to the content pipeline. It knows how to score, but not how to unblock a waiting Content Writer issue. The HEARTBEAT.md should specify: after scoring, PATCH the original content issue back to the Content Writer's todo queue with a comment containing the structured score and feedback.

### Stage 3: Content Writer

Content Writer is the highest-value worker agent and currently has the most critical instruction gap (no_progress on assigned work). Must fix HEARTBEAT.md Step 3 to include the full production flow before enabling.

**Instruction gap (critical):** HEARTBEAT.md Step 3 says "read brand guidelines, glossary, QA patterns, SEO keywords" but does not say "then write an article." The agent reads the files and has no next step, triggering no_progress. Adding the production steps (outline -> draft -> write file -> comment for QA) will fix this.

**Additionally needed in TOOLS.md:** The publish-note.py invocation is present, but there is no instruction on file naming convention (NNN-slug format). The agent must know this to avoid overwriting existing articles.

### Stage 4: CMO

CMO's idle behavior (competitor research via web_search) requires the agent to have web search tool access. Verify that the lmstudio_direct adapter has web_search in its tool list before enabling. If not, the idle behavior will silently fail. The fallback should be to read existing `agents/cmo/seo_strategy_jp.md` and file issues rather than attempting a tool call that doesn't exist.

**Instruction gap:** CMO HEARTBEAT.md does not specify HOW to use the content calendar -- it only says to coordinate with Content Writer. The step should be: read CONTENT_CALENDAR.md, identify the next unscheduled slot, file an issue for Content Writer with the topic and target publish date.

### Stage 5: Founding Engineer

Founding Engineer is the safest to enable last among workers -- it has the narrowest scope (pnpm build + Next.js code changes), the least content production risk, and the most dangerous failure mode (bad code commits). Enable after all content agents are validated.

**Instruction gap:** HEARTBEAT.md says "work in /Users/jasoneveraert/Projects/renai" and "run pnpm build" but does not specify git workflow. The agent must know: check out a branch before modifying files, run build to verify, commit with a descriptive message. Without this, it will modify main directly or leave uncommitted changes that block other operations.

### Stage 6: Coaching Designer

Enable last. Coaching Designer modifies `src/lib/coaching.ts` (the core product) and all changes require Japanese QA sign-off. By enabling after QA is active, the QA pipeline is already in place to catch problems.

**Instruction gap:** HEARTBEAT.md says "scenarios go in src/lib/coaching.ts" but does not describe the SCENARIOS array structure. The agent needs an example of the expected schema (id, titleJa, titleEn, descriptionJa, context fields) directly in HEARTBEAT.md so it can produce correctly-structured output without having to guess from reading the file.

---

## Structural Improvements Across All Agents

### Problem 1: Redundant File Reads (All Agents)

Current AGENTS.md for every agent contains:

```
## Mandatory First Actions

Every heartbeat, before doing anything else:
1. Read agents/<role>/HEARTBEAT.md and follow the checklist exactly.
2. Read agents/<role>/SOUL.md to ground your identity.
3. Read agents/<role>/TOOLS.md to know your available tools.

Do NOT skip these steps. Do NOT summarize them from memory. Read the files fresh every time.
```

These 3 files are pre-inlined into the system prompt by the prompt builder. This instruction causes the agent to waste 3 tool calls reading files it already has. Remove this block from all AGENTS.md files.

Replace with:

```markdown
## Note on Companion Files

HEARTBEAT.md, SOUL.md, and TOOLS.md are pre-loaded into this session.
Do NOT re-read them. Follow HEARTBEAT.md as your execution checklist.
```

**Impact:** Frees 3 turns per heartbeat for actual work. For a 25-turn max heartbeat, this is a 12% efficiency improvement.

### Problem 2: Redundant "Read COMPANY.md" in TOOLS.md (All Agents)

Current TOOLS.md for every agent says:
```
- Read `agents/COMPANY.md` for company-wide context and brand values.
```

COMPANY.md is pre-loaded by `loadPaperclipContext()`. Remove this line from all TOOLS.md files.

### Problem 3: HEARTBEAT.md Steps Are Too Coarse (Worker Agents)

CEO and CoS have well-specified steps with single actions per step. Worker agents (Content Writer, CMO, Japanese QA, Founding Engineer, Coaching Designer) have coarser steps that leave ambiguity about the output format and file destination.

Each worker agent's HEARTBEAT.md Step 3 (Checkout and Work) needs:
- Explicit output file path
- Explicit output format
- Explicit handoff action (comment to trigger the next agent in pipeline)

### Problem 4: Missing PHASE COMPLETE Markers (All Agents)

The Tool Usage Preamble (platform-injected) says "After each phase of your heartbeat checklist, state 'PHASE N COMPLETE' before proceeding." None of the current HEARTBEAT.md files use this language. Adding phase labels ("## Phase 1: Identity", "## Phase 2: Assignments") makes these markers natural and keeps the model oriented.

---

## System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│  Paperclip Prompt Assembly (prompt-builder.ts)                   │
│                                                                  │
│  [Tool Usage Preamble]  (platform, always injected)             │
│  [AGENTS.md]            (entry point, 30-50 lines)              │
│  [HEARTBEAT.md]         (auto-inlined, 60-120 lines)            │
│  [SOUL.md]              (auto-inlined, 30-60 lines)             │
│  [TOOLS.md]             (auto-inlined, 30-50 lines)             │
│  [Communication Style]  (platform default)                      │
│  [Paperclip Platform Reference] (API ref, ROSTER.md, COMPANY.md)│
│  [Paperclip Environment] (agent ID, company ID, API key)        │
│  [Workspace Context]    (cwd, branch)                           │
│  [Wake Context]         (reason, task ID, comment ID)           │
│  [Agent Learnings]      (HOT/WARM/COLD from DB)                 │
└────────────────────────────┬────────────────────────────────────┘
                             │ 128K context window
                             │ Qwen3 32B dense
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│  Agent Execution (agentic loop, max 25 turns)                    │
│                                                                  │
│  Turn 1: GET /api/agents/me                                     │
│  Turn 2: GET /api/companies/{id}/issues (assignments)           │
│  Turn 3: POST /api/issues/{id}/checkout                         │
│  Turn 4-N: Domain work (read domain assets, produce output)     │
│  Turn N-1: Write output file or POST /api/issues/{id}/comments  │
│  Turn N: PATCH issue status + exit comment                      │
└─────────────────────────────────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│  Domain Assets (read just-in-time, not pre-loaded)               │
│                                                                  │
│  content/brand-guidelines.md    -- Content Writer, Japanese QA  │
│  content/qa-japanese-llm-patterns.md  -- Japanese QA (primary) │
│                                       -- Content Writer (avoid) │
│  content/glossary.md            -- Content Writer, Japanese QA  │
│  content/seo-keywords.md        -- Content Writer, CMO          │
│  content/editorial-calendar.md  -- CMO                         │
│  agents/cmo/CONTENT_CALENDAR.md -- CMO                         │
│  agents/cmo/seo_strategy_jp.md  -- CMO                         │
│  src/lib/coaching.ts            -- Coaching Designer, Japanese QA│
└─────────────────────────────────────────────────────────────────┘
```

---

## Component Responsibilities

| File | Responsibility | When Agent Uses It |
|------|---------------|-------------------|
| AGENTS.md | Identity anchor, safety rules, forbidden paths | Loaded at session start, not re-read during execution |
| HEARTBEAT.md | Execution checklist -- what to do and in what order | Followed step by step every heartbeat |
| SOUL.md | Persona, voice, decision-making defaults for ambiguous situations | Shapes all output quality and tone |
| TOOLS.md | Available tools, correct invocations, comment format | Referenced when agent needs to know HOW to do something |
| COMPANY.md (shared) | Mission, product stack, cultural principles, goal hierarchy | Pre-loaded by platform, not re-read |
| ROSTER.md (shared) | Agent list with roles and tracks | Pre-loaded by platform, not re-read |
| Domain assets (content/) | Brand voice, QA checklist, keywords, glossary | Read just-in-time during content production steps |

---

## Per-Agent Gap Summary

| Agent | Stage | Critical Gap | Fix |
|-------|-------|-------------|-----|
| CEO | 1 | Progress summary posts as text not API comment | Instruction fix applied (PROJECT.md notes) |
| Chief of Staff | 1 | Step 4 deduplication logic not in HEARTBEAT.md | Move AGENTS.md dedup rules into HEARTBEAT.md Step 4 |
| Japanese QA | 2 | No instruction for returning content to Content Writer pipeline | Add handoff step: PATCH original issue back to CW with score |
| Content Writer | 3 | HEARTBEAT.md Step 3 missing production steps (the no_progress cause) | Add outline -> draft -> write file -> comment for QA |
| CMO | 4 | No instruction for how to use CONTENT_CALENDAR.md to file work | Add step: read calendar, identify next slot, file issue for CW |
| Founding Engineer | 5 | No git workflow specified (no branch, no commit message format) | Add: branch checkout -> build verify -> commit with message |
| Coaching Designer | 6 | No SCENARIOS schema in HEARTBEAT.md | Add schema example for id, titleJa, titleEn, descriptionJa, context |

---

## Anti-Patterns

### Anti-Pattern 1: "Mandatory First Actions" Re-reading Pre-inlined Files

**What exists now:** AGENTS.md tells every agent to read HEARTBEAT.md, SOUL.md, and TOOLS.md as its first three actions.
**Why it's wrong:** The prompt builder inlines all three files before the agentic loop starts. Reading them via read_file wastes 3 turns (12% of a 25-turn max) and is the first thing the anti-loop rules warn against ("NEVER re-read a file you already read in this session").
**Do this instead:** Replace with a note that these files are pre-loaded and instruct the agent to follow HEARTBEAT.md.

### Anti-Pattern 2: "Read agents/COMPANY.md" in TOOLS.md

**What exists now:** Every TOOLS.md includes a line directing the agent to read COMPANY.md for brand context.
**Why it's wrong:** COMPANY.md is pre-loaded by `loadPaperclipContext()`. It appears in the system prompt under "Paperclip Platform Reference." Reading it again via read_file produces a duplicate that inflates context usage.
**Do this instead:** Remove the line. COMPANY.md context is already available.

### Anti-Pattern 3: Content Production Steps Omitted from HEARTBEAT.md

**What exists now:** Content Writer HEARTBEAT.md Step 3 tells the agent to read 4 domain asset files but provides no steps for actually writing content.
**Why it's wrong:** The agent reads the files correctly, then has no instruction on what to do with that context. The agentic loop continues spinning, re-reading the same files, until it hits no_progress.
**Do this instead:** After the "read assets" instructions, add numbered production steps: outline, draft, write to file, comment requesting QA. Each step must produce a concrete artifact.

### Anti-Pattern 4: Agent-Home Assets Referenced in AGENTS.md Instead of HEARTBEAT.md

**What exists now:** CMO has operational files (CONTENT_CALENDAR.md, seo_strategy_jp.md) in its agent home directory, but no step in HEARTBEAT.md tells the agent to read them during execution.
**Why it's wrong:** The agent won't read them unless explicitly instructed at the right point in the heartbeat. Mentioning them only in AGENTS.md means they may be referenced in identity context but not consulted during actual work.
**Do this instead:** Add a read instruction in HEARTBEAT.md Step 3 at the point where the information is needed.

### Anti-Pattern 5: Single HEARTBEAT.md Step Containing Multiple Independent Actions

**What exists now:** CoS HEARTBEAT.md Step 2 makes two independent API calls in one step. Some worker agents combine checkout + read assets + work into a single Step 3.
**Why it's wrong:** The platform's Tool Usage Preamble says to state "PHASE N COMPLETE" after each phase. Combined steps make it harder for the model to track progress and more likely to skip an action when one part of the step fails.
**Do this instead:** One API call or one distinct action per numbered step. Split compound steps.

---

## Sources

- Direct codebase analysis: `packages/adapters/lmstudio-direct/src/server/prompt-builder.ts` (2026-03-23)
- Direct codebase analysis: all 7 sets of agent instruction files in `~/Projects/renai/agents/` (2026-03-23)
- Direct codebase analysis: `content/brand-guidelines.md`, `content/qa-japanese-llm-patterns.md` (2026-03-23)
- Observation: PROJECT.md known issue "Content Writer gets no_progress when assigned work (doesn't know HOW to produce content)" (2026-03-23)
- Observation: PROJECT.md known issue "CEO progress summary posts as text, not API comment (instruction fix applied)" (2026-03-23)

---
*Architecture research for: RenAI agent instruction file structure and domain asset referencing*
*Researched: 2026-03-23*
