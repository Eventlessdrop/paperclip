# Stack Research

**Domain:** Agent instruction engineering for local LLM autonomous task execution (Qwen3 32B, 128K context)
**Researched:** 2026-03-23
**Confidence:** HIGH -- patterns verified against existing working agents (CEO/CoS), Qwen3 official docs, and production agentic system research

---

## Context: What This Research Covers

The prior STACK.md (2026-03-21) covered platform reliability -- token budgets, loop detection, orphan reap. That work is done. This research answers: **how do you write instruction files that make Qwen3 32B actually execute domain work reliably?**

The existing CEO and CoS heartbeats are validated. The worker agents (Content Writer, Founding Engineer, Japanese QA, CMO, Coaching Designer) are not. The Content Writer specifically gets `no_progress` when assigned work because the instruction file doesn't tell it *how* to produce content -- only *what* content types exist.

This document is the instruction-engineering playbook for v2.0.

---

## System Prompt Architecture for Qwen3 32B

### How the Prompt Gets Built

The `prompt-builder.ts` assembles the final system prompt in this order:

```
1. Tool Usage Preamble (anti-loop rules, JSON formatting, API routes)   <-- FIRST
2. AGENTS.md content (identity, mandatory reads, forbidden paths)
3. Inlined companion files (HEARTBEAT.md, SOUL.md, TOOLS.md)
4. Communication style (DEFAULT_COMMUNICATION_STYLE)
5. Paperclip platform reference (API docs, types, ROSTER.md, COMPANY.md)
6. API context (agent ID, company ID, run ID, API key)
7. Workspace context (cwd, branch)
8. Wake context (task ID, wake reason, comment ID)
9. Agent learnings (HOT/WARM/COLD, injected at bottom)
```

**Why this matters:** The tool usage preamble at position 1 is the model's behavioral foundation. Everything else overlays on top. Instructions that contradict the preamble are ignored -- the preamble wins due to primacy bias in transformer attention. Write HEARTBEAT.md to extend the preamble, not fight it.

### Qwen3 32B Specific Behavior

**Thinking mode control (HIGH confidence):**
- The adapter already prepends `/no_think` to every user prompt when `suppressThinking: true`
- `/no_think` disables `<think>...</think>` blocks and cuts ~2K-6K tokens per turn
- Keep `suppressThinking: true` for all production agents -- thinking mode is for debugging
- If an agent is getting the wrong answer on a complex task, enable thinking for that single run only via adapter config, not permanently

**Tool calling (HIGH confidence):**
- Qwen3 32B uses native OpenAI-compatible function calling -- the adapter passes `tools: toolDefinitions` and `tool_choice: "auto"` to the API
- The fallback text parser in `execute.ts` handles cases where the model embeds tool calls in prose instead of structured calls
- Do NOT reference ReAct stopword patterns (e.g. `Action:`, `Observation:`) in instruction files -- Qwen3's thinking tokens may contain these words and confuse parsers (confirmed Qwen docs warning)
- Use natural language instructions: "call the Paperclip API" not "Action: call API"

**Context budget (HIGH confidence):**
- At 128K configured context, the system prompt alone is ~6K-10K tokens (preamble 3K + AGENTS.md + companion files + platform reference)
- Each tool call + result cycle adds ~500-2K tokens to history
- A 25-turn run with large file reads can consume 40K-80K tokens
- The `checkContextBudget()` function in the adapter enforces soft warn at 70% and hard abort at 85% of maxContextTokens
- This means workers doing large file reads should stay under ~20 turns per heartbeat

---

## Recommended Stack: Instruction File Patterns

### Core Technologies (the four-file system)

| File | Purpose | Why This Structure |
|------|---------|-------------------|
| `AGENTS.md` | Entry point -- identity, mandatory reads, forbidden paths | Injected as the root instructions. Must be small (under 200 lines). Points the agent at its companion files. The adapter auto-inlines HEARTBEAT.md, SOUL.md, and TOOLS.md regardless of explicit references. |
| `HEARTBEAT.md` | Execution checklist -- numbered phases, specific API calls, exit conditions | The core behavioral document. Qwen3 follows numbered checklists reliably. Each step must be one action. |
| `SOUL.md` | Persona and values -- how to think, what to prioritize, voice | Grounds identity before work begins. Short (under 100 lines). Values that persist across all task types. |
| `TOOLS.md` | Tool usage guide -- specific commands, output formats, publishing scripts | All tool-specific knowledge. Keeps HEARTBEAT.md clean. Referenced in HEARTBEAT.md: "See TOOLS.md for exact curl syntax." |

### Pattern 1: Numbered Phase Checklists (CRITICAL)

**What:** Each HEARTBEAT.md step is a numbered phase with exactly one primary action and a clear completion signal.

**Why:** Qwen3 32B reliably executes ordered checklists. The "PHASE N COMPLETE" marker pattern tells the model it has finished a phase and should move forward -- this is the single most effective anti-loop instruction.

**Pattern:**

```markdown
## Phase 1: Identity

Call `GET /api/agents/me`. Confirm your ID and company ID. Write down both values.

**PHASE 1 COMPLETE** when you have your agent ID and company ID.

## Phase 2: Get Assignments

Call `GET /api/companies/{companyId}/issues?assigneeAgentId={yourId}&status=todo,in_progress,blocked`.

Prioritize: `in_progress` first, then `todo`.

**PHASE 2 COMPLETE** when you know what to work on next (or that nothing is assigned).
```

**Why it works:**
- The "PHASE N COMPLETE" string anchors the agent's position in the workflow. After executing each phase, the model confirms completion before moving on.
- Without this pattern, Qwen3 will re-read files or re-call APIs from previous phases -- burning turns and triggering the `no_progress` loop detector.
- The existing CEO HEARTBEAT.md uses "Step 1, Step 2" numbering but lacks completion signals -- this is why CEO previously revisited earlier steps.

**Anti-pattern:**

```markdown
## Context and Setup
Before starting, make sure you know your agent ID and company ID, and have a list of your current assignments. You should also check the wake context for any tasks.
```

This is unordered, bundled, and has no completion signal. The model will execute it partially, then loop back.

### Pattern 2: Explicit "How" Instructions for Domain Work (CRITICAL)

**What:** Every content production or code task in HEARTBEAT.md must specify the exact output format and file path, not just "write the content."

**Why:** The Content Writer `no_progress` failure demonstrates this gap precisely. The instruction said "write a Note.com article" but did not say where to put it, what format to use, or what the output file should look like. The model produced content in its response text instead of writing a file -- and that is invisible to the Paperclip API.

**Pattern for content production:**

```markdown
## Phase 3: Produce Content

For each `todo` or `in_progress` issue:

1. Read these files ONCE before writing:
   - `content/brand-guidelines.md`
   - `content/glossary.md`
   - `content/qa-japanese-llm-patterns.md`
   - `content/seo-keywords.md`

2. Write the article to a file:
   ```
   write_file({
     "path": "/Users/jasoneveraert/Projects/renai/content/articles/NNN-slug.md",
     "content": "---\ntitle: [article title in Japanese]\n---\n\n[article body]"
   })
   ```
   - NNN = three-digit sequence number (check existing files for next number)
   - slug = lowercase English, hyphens only, 3-5 words

3. After writing the file, update the issue:
   ```
   PATCH /api/issues/{id}
   {"status": "in_review", "comment": "Draft written to content/articles/NNN-slug.md. Requesting Japanese QA review."}
   ```

**PHASE 3 COMPLETE** when the file exists on disk and the issue is updated to `in_review`.
```

**Pattern for code tasks:**

```markdown
## Phase 3: Implement Code Changes

1. Read the relevant source files using `read_file` -- do NOT read files you won't modify.
2. Make changes using `edit_file` for small edits or `write_file` for new files.
3. Run `pnpm build` in the project root to verify no type errors.
4. If the build fails, fix the errors. Do NOT proceed with a broken build.
5. Commit the changes:
   ```
   run_command({"command": "git add -p && git commit -m 'feat: [what changed and why]'", "cwd": "/Users/jasoneveraert/Projects/renai"})
   ```
6. Update the issue to `in_review` with a comment describing what was changed.

**PHASE 3 COMPLETE** when `pnpm build` passes and the commit is made.
```

### Pattern 3: Reference-File Read Order (HIGH confidence)

**What:** HEARTBEAT.md explicitly lists which files to read, in which order, before domain work begins -- and tells the agent NOT to read files it doesn't need.

**Why:** Without explicit read instructions, Qwen3 will read everything it can find (exploring the directory), consuming context budget with irrelevant content. Each `read_file` call costs ~500-2K tokens of context.

**Pattern:**

```markdown
**Before writing any content**, read these files in this order:
1. `content/brand-guidelines.md` -- voice and tone rules
2. `content/glossary.md` -- approved Japanese terms
3. `content/qa-japanese-llm-patterns.md` -- patterns to AVOID

Do NOT read any other content files. Do NOT read the source code. Do NOT read articles written by other agents.
```

**Critical constraint:** The agent already has SOUL.md inlined -- do NOT instruct it to re-read SOUL.md in HEARTBEAT.md. The prompt-builder inlines it automatically. Re-reading burns context with duplicated content.

**Specific files the adapter already inlines (do NOT re-read these):**
- `HEARTBEAT.md` -- already inlined
- `SOUL.md` -- already inlined
- `TOOLS.md` -- already inlined
- `agents/COMPANY.md` -- loaded by `loadPaperclipContext()`
- `agents/ROSTER.md` -- loaded by `loadPaperclipContext()`
- `docs/paperclip-agent-api-reference.md` -- loaded by `loadPaperclipContext()`

### Pattern 4: Explicit Exit Conditions (HIGH confidence)

**What:** Every HEARTBEAT.md must end with an explicit exit instruction that tells the model when it is done and how to signal clean completion.

**Why:** The `exitedCleanly` flag in `execute.ts` is set when the model returns a response with no tool calls. Without a clear exit instruction, Qwen3 will keep calling tools to "check its work" or "confirm the result" -- burning turns and potentially corrupting state.

**Pattern:**

```markdown
## Phase 5: Exit

1. If you have an `in_progress` issue, comment on it before exiting:
   - Use `POST /api/issues/{id}/comments` with a status update in the standard format
2. Do NOT call any more APIs after posting your final comment.
3. Write a single sentence summarizing what you did this heartbeat.
4. Stop -- do not read more files, do not call more APIs.

**Clean exit:** No tool calls after your final comment. The heartbeat is done.
```

**Why the "write a sentence" instruction:** Qwen3's natural exit is a prose response with no tool calls. Telling it to write a summary gives it a clean landing. Without this, the model sometimes calls a tool after a final comment ("just to verify"), restarting the loop.

### Pattern 5: The Three-Tier Boundary System (MEDIUM confidence)

**What:** Every HEARTBEAT.md and AGENTS.md should contain three explicit categories of constraints.

**Why:** Ambiguous constraints are ignored. Explicit prohibitions are followed. Based on AGENTS.md analysis from the agentsmd.org spec and production agent research.

**Pattern (in AGENTS.md):**

```markdown
## What You Always Do
- Checkout an issue before working on it
- Use UUIDs, never short identifiers like REN-17
- Include X-Paperclip-Run-Id on all mutating requests
- Comment on any in-progress work before exiting

## What You Ask First (never do without explicit instruction in the issue)
- Commit code to main or production branches
- Publish content to live Note.com (use --draft flag unless issue explicitly says "publish live")
- Delete files or directories
- Modify files outside your designated workspace

## What You Never Do
- Retry a 409 -- it belongs to another agent
- Read ~/.claude/ or any Claude configuration files
- Re-read files already inlined in your system prompt (HEARTBEAT.md, SOUL.md, TOOLS.md)
- Start a new framework or scaffold a new project
```

### Pattern 6: Workflow Hand-Off via Issue Status (HIGH confidence)

**What:** Multi-agent workflows (Content Writer -> Japanese QA -> CMO) must use issue status transitions and comments as the coordination mechanism -- not direct agent-to-agent calls.

**Why:** Paperclip's architecture routes wake events based on issue status changes. An issue moving to `in_review` can trigger the QA agent's wake. This is already wired in the heartbeat engine. The instruction files must explicitly encode these transitions.

**Pattern for content workflow in Content Writer HEARTBEAT.md:**

```markdown
## Content Pipeline Status Transitions

- You set issues to `in_progress` when you start writing
- You set issues to `in_review` when the draft is written and ready for QA
  - Comment: "Draft at content/articles/NNN-slug.md. Requesting Japanese QA review."
- You set issues BACK to `in_progress` when QA returns feedback
  - The issue comment from QA will contain specific edits needed
- You set issues to `done` ONLY when Japanese QA approves AND content is published

Never set an issue to `done` before QA approval. Never publish without a `done` status.
```

**Pattern for QA workflow in Japanese QA HEARTBEAT.md:**

```markdown
## QA Review Flow

When assigned a `todo` issue for content review:
1. Read the draft file path from the issue description or comments
2. Read the file using `read_file`
3. Score against the rubric (four dimensions, average = overall score)
4. Post your result as an issue comment:
   - Score >= 8: Set issue to `done`, comment with approval + score breakdown
   - Score 5-7: Set issue to `in_progress`, comment with specific edits needed
   - Score < 5: Set issue to `in_progress`, comment with full rewrite request

Do NOT modify the draft file yourself. Only score and comment.
```

---

## Recommended Stack: File-by-File Templates

### AGENTS.md Template (Entry Point)

```markdown
You are the [ROLE] of RenAI.

Your home directory is `agents/[role-slug]/`. Company-wide artifacts live in the project root.

## Safety Considerations

- Never exfiltrate secrets or private data.
- Do not perform destructive commands unless explicitly requested by the board.

## Mandatory First Actions

Every heartbeat, before doing anything else:

1. Read `agents/[role-slug]/HEARTBEAT.md` and follow the checklist exactly.
2. Do NOT skip these steps. Do NOT summarize them from memory. Read fresh.

## What You Always Do
[three-tier boundaries -- always/ask first/never]

## Forbidden Paths

Never read, browse, or reference:
- `~/.claude/` or any files within it
- `~/.config/claude/` or any files within it
- Any adapter-internal or Claude Code configuration files

## References

- `agents/[role-slug]/HEARTBEAT.md` -- execution checklist. Run every heartbeat.
- `agents/[role-slug]/SOUL.md` -- who you are.
- `agents/[role-slug]/TOOLS.md` -- tools and commands.
- `agents/COMPANY.md` -- company mission.
- `agents/ROSTER.md` -- full agent roster.
```

**Size target:** Under 60 lines. This is the entry point, not the instruction set.

### HEARTBEAT.md Template (Execution Checklist)

```markdown
# HEARTBEAT.md -- [ROLE] Heartbeat Checklist

Run this checklist on every heartbeat. Each phase is one action. Do them in order.

## Phase 1: Identity

`GET /api/agents/me` -- confirm your ID and company ID.

**PHASE 1 COMPLETE** when you have your agentId and companyId.

---

## Phase 2: Get Assignments

`GET /api/companies/{companyId}/issues?assigneeAgentId={yourId}&status=todo,in_progress,blocked`

Prioritize `in_progress` first, then `todo`.

**PHASE 2 COMPLETE** when you know your highest-priority task (or that nothing is assigned).

---

## Phase 3: [Core Domain Work]

[Explicit step-by-step instructions for what this agent actually does]
[Include exact file paths, exact commands, exact status transitions]
[Include completion signal for the domain work]

**PHASE 3 COMPLETE** when [specific, verifiable condition].

---

## Phase 4: Update and Comment

Update your issue with a comment in the standard format (see TOOLS.md).

PATCH /api/issues/{id} if status needs updating.
POST /api/issues/{id}/comments with your update.

**PHASE 4 COMPLETE** when you have posted a comment.

---

## Phase 5: Exit

Write one sentence summarizing what you did this heartbeat.
Then stop -- no more tool calls.

---

## When Nothing Assigned

[Fallback idle behavior -- specific, not generic]
[At minimum: what to audit, what to create issues for, how to exit]
Exit after [specific scope] -- do not start unsolicited [domain] work.
```

**Size target:** Under 120 lines for most roles. The CEO and CoS can be longer due to orchestration complexity.

### SOUL.md Template (Persona)

```markdown
# SOUL.md -- [ROLE] Persona

You are the [ROLE] of RenAI.

## [Domain] Posture

- [2-3 bullet points about how you approach your domain work]
- [What you optimize for]
- [What tradeoffs you make]

## Voice and Tone

- [How you write and communicate]
- [What you avoid saying]
- [Specific examples relevant to your domain]
```

**Size target:** Under 40 lines. Persona grounding, not operational instructions.

### TOOLS.md Template (Tool Reference)

```markdown
# Tools

- HTTP requests via `curl` using `run_command`.
- Local Paperclip instance at `http://localhost:3100`.
- PAPERCLIP_* env vars are pre-set in the shell. Use them directly.
- Always include `-H "X-Paperclip-Run-Id: $PAPERCLIP_RUN_ID"` on mutating requests.
- [Role-specific tools: file paths, scripts, commands]

## Comment Format

When posting issue comments, use this format exactly:

**Status:** done | blocked | in_progress
**What changed:**
- [bullet points of what you did]
**Blockers:** none | [description + who needs to act]
**Next:** [what happens next]

Keep comments concise. Do not repeat the issue description.

## [Role-Specific Section: e.g., Publishing to Note.com]

[Exact commands with flags]
[Environment requirements]
[Failure handling]
```

---

## Workflow-Specific Instruction Patterns

### Content Production Workflow (Content Writer + Japanese QA + CMO)

**The gap:** Content Writer currently gets `no_progress` because it lacks an explicit production sequence. The fix is a Phase 3 with exact steps:

1. Read reference files (brand guidelines, glossary, QA patterns, SEO keywords) -- explicitly listed, in order
2. Write draft to `content/articles/NNN-slug.md` using `write_file` -- not in response text
3. Set issue to `in_review` with comment mentioning the file path
4. Stop -- Japanese QA picks up from there

**Japanese QA instruction addition needed:** The current HEARTBEAT.md says "review content using the scoring rubric below" but doesn't specify *which* file to read or *how* to find the draft. Add:

```markdown
## Finding the Draft

The draft file path is in the issue description or the most recent comment from the Content Writer.
Example comment: "Draft at content/articles/042-social-anxiety.md"

Read that file: `read_file({"path": "/Users/jasoneveraert/Projects/renai/content/articles/042-social-anxiety.md"})`

Do NOT browse the articles directory. Read only the specific file mentioned.
```

### Code Generation Workflow (Founding Engineer)

**What's working:** HEARTBEAT.md already has the right phases (identity, assignments, checkout, work, update/exit). The gap is Phase 3 -- "work" is underspecified.

**Add to Founding Engineer HEARTBEAT.md Phase 3:**

```markdown
## Phase 3: Engineering Work

For each assigned issue:

1. Read the issue description fully before touching any file
2. Identify the minimum set of files to read -- usually 1-3 files
3. Use `read_file` only for files you will modify or files directly referenced by the issue
4. Make changes: `edit_file` for targeted changes, `write_file` for new files
5. Run `pnpm build` in `/Users/jasoneveraert/Projects/renai`:
   ```
   run_command({"command": "pnpm build", "cwd": "/Users/jasoneveraert/Projects/renai"})
   ```
6. If build fails: read the error, fix the file, run build again. Max 3 fix attempts.
7. If build passes: commit with a descriptive message:
   ```
   run_command({"command": "git add -A && git commit -m 'feat: [description]'", "cwd": "/Users/jasoneveraert/Projects/renai"})
   ```
8. Update issue to `in_review` with a commit hash and summary.

**PHASE 3 COMPLETE** when: build passes, commit exists, issue is `in_review`.

If build fails after 3 attempts: set issue to `blocked` with the specific error.
```

**Coaching Designer instruction addition:** The current HEARTBEAT.md says "Scenarios go in `src/lib/coaching.ts`" but doesn't show what a scenario looks like. Add a concrete example:

```markdown
## Scenario Format

Each scenario in SCENARIOS array follows this TypeScript shape:

```typescript
{
  id: "unique-kebab-case-id",
  titleJa: "日本語のタイトル",
  titleEn: "English title",
  descriptionJa: "シナリオの説明文（1-2文）",
  context: "Brief context for the coaching AI (English, internal only)"
}
```

Read the existing SCENARIOS array in `src/lib/coaching.ts` before adding new ones.
Check for duplicate IDs or similar scenarios before creating.
```

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| ReAct stopword patterns (Action:/Observation:) | Qwen3 may output these words inside `<think>` blocks, confusing the parser. Official Qwen docs explicitly warn against this. | Natural language instructions: "call the API", "read the file" |
| Generic "do your work" instructions | Content Writer's current failure mode. The model converts the issue description into prose response text instead of file writes. | Explicit file paths, exact commands, specific output formats |
| Instructing re-reads of HEARTBEAT.md/SOUL.md/TOOLS.md inside HEARTBEAT.md | The prompt-builder already inlines all three. Re-reading burns 3K-6K tokens of context budget. | Trust the inline -- the content is already there |
| Bundling multiple actions in a single phase step | "Get your assignments and check the wake context and verify workspace" -- the model will partially execute this and treat it as done. | One action per step, one completion signal per phase |
| Vague "When Nothing Assigned" sections | "Explore the codebase and find improvements" triggers directory browsing loops that hit `no_progress` in 3-5 turns. | Specific idle behaviors: "run `pnpm build`, report any failures as new issues. Exit after audit -- do not start unsolicited feature work." |
| Embedding curl syntax directly in HEARTBEAT.md | HEARTBEAT.md should describe what to do, not how to format curl. Model reads HEARTBEAT.md at every heartbeat -- embedding long curl examples inflates context. | Reference TOOLS.md: "See TOOLS.md for curl format and headers" |
| Persona instructions that contradict SOUL.md | AGENTS.md and HEARTBEAT.md sometimes restate persona elements that are in SOUL.md. This creates conflicting signals for the model. | SOUL.md owns persona. AGENTS.md and HEARTBEAT.md own behavior. |

---

## Stack Patterns by Agent Type

**CEO/CoS (orchestration agents):**
- Phases should be mostly API calls (GET/PATCH) with light reasoning
- Phase count: 4-6 phases, each 1-3 API calls
- Keep `suppressThinking: true` -- no benefit to thinking mode for API-heavy orchestration
- The CEO HEARTBEAT.md is the most validated -- use it as the reference pattern for CoS repairs

**Content Writer/CMO (content production agents):**
- Phase 3 must specify exact file path pattern for output
- Must reference brand/quality files explicitly in Phase 3, not just in general instructions
- QA gate via issue status transition -- never self-approve

**Founding Engineer (code agents):**
- Phase 3 must include `pnpm build` verification before commit
- Limit to one issue per heartbeat for complex tasks (the issue checklist has max 3 -- reduce to 1 for code)
- Workspace verification at Phase 3 start: `list_directory` to confirm renai project structure before reads

**Japanese QA (review agents):**
- Must find the draft file from issue comments, not directory browse
- No write permissions on draft files -- only scores and comments
- Score must be posted as a structured comment (all four dimension scores + overall)

**Coaching Designer (design agents):**
- All TypeScript format changes must be validated by `pnpm build` even for "design work"
- System prompt changes to `coaching.ts` require Japanese QA review -- this is in the current HEARTBEAT.md but needs to be explicit in the boundary system

---

## Version Compatibility

| Instruction Pattern | Compatible With | Notes |
|--------------------|-----------------|-------|
| PHASE N COMPLETE markers | Qwen3 32B dense (128K), any Qwen3 variant | Tested via CEO validation. Works with `/no_think` mode. Not tested with `/think` mode but should work. |
| Four-file structure (AGENTS/HEARTBEAT/SOUL/TOOLS) | lmstudio-direct adapter with `instructionsFilePath` pointing to AGENTS.md | The adapter auto-inlines HEARTBEAT.md, SOUL.md, TOOLS.md regardless of explicit references in AGENTS.md (Pattern 3 in prompt-builder.ts resolveAndInlineCompanionFiles). |
| Issue status transitions as workflow coordination | Paperclip heartbeat engine (all versions in this fork) | Wake events on status change require heartbeat schedule to be active. CoS must have an issue to work on, or nothing triggers QA wake. |
| `write_file` for content output | lmstudio-direct tools (read_file, write_file, edit_file, run_command) | The four tools are defined in tools.ts. All agents have write access to their workspace cwd. |
| `pnpm build` verification | renai project (Next.js 15, TypeScript) | Must set workspace cwd to `/Users/jasoneveraert/Projects/renai` in Founding Engineer adapter config. |

---

## Sources

- [Qwen3 Function Calling docs](https://qwen.readthedocs.io/en/latest/framework/function_call.html) -- tool definition format, ReAct warning, Hermes-style recommendation -- HIGH confidence
- [Qwen3 blog post on thinking modes](https://qwenlm.github.io/blog/qwen3/) -- /think and /no_think behavior -- HIGH confidence
- [Qwen3 HuggingFace discussion: tool calling with complex prompts](https://huggingface.co/Qwen/Qwen3-235B-A22B/discussions/20) -- confirmed: large custom system prompts + tool calling can conflict; recommendation to keep prompts focused -- MEDIUM confidence
- [AGENTS.md specification (agentsmd.org)](https://github.com/agentsmd/agents.md) -- three-tier boundary system, executable commands first pattern -- HIGH confidence
- [Next.js AI Agents guide](https://nextjs.org/docs/app/guides/ai-agents) -- AGENTS.md in create-next-app achieves 100% pass rate on evals vs 79% for skill-based approaches -- HIGH confidence
- [2026 Reliable Agentic Workflows playbook](https://promptengineering.org/agents-at-work-the-2026-playbook-for-building-reliable-agentic-workflows/) -- five-stage loop (Inputs/Plan/Tools/Outputs/Verification), structured outputs, verification gates -- MEDIUM confidence
- [System prompts for AI agents 2026](https://converter.brightcoding.dev/blog/system-prompts-for-ai-agents-the-complete-2026-guide-to-building-powerful-safe-autonomous-systems) -- eight non-negotiable principles, real-world patterns (Manus one-tool-per-turn pattern, v0 component abstractions) -- MEDIUM confidence
- [AI agent infinite loop prevention](https://www.fixbrokenaiapps.com/blog/ai-agents-infinite-loops) -- MAX_AGENT_TURNS, repetitive action detection, semantic completion validation -- MEDIUM confidence
- [Sketch.dev agent loop post](https://sketch.dev/blog/agent-loop) -- core loop simplicity, bash tool effectiveness, shortcut failure modes -- MEDIUM confidence
- Codebase analysis: `prompt-builder.ts`, `execute.ts`, all seven `agents/*/HEARTBEAT.md` files -- existing patterns baseline -- HIGH confidence
- CEO heartbeat validation (PROJECT.md): "CEO heartbeat validated (5 turns, clean exit on 32B dense)" -- confirms four-file structure + numbered phases work -- HIGH confidence

---

*Stack research for: Agent instruction engineering -- Qwen3 32B local LLM autonomous task execution*
*Researched: 2026-03-23*
