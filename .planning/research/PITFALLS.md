# Pitfalls Research

**Domain:** Local LLM agent domain work -- content generation, coding, QA review, planning (RenAI v2.0)
**Researched:** 2026-03-23
**Confidence:** HIGH -- grounded in observed failures (Content Writer no_progress), codebase analysis, and corroborated by 2025 multi-agent failure research

> **Note:** This file covers domain work pitfalls specific to v2.0 (agent enablement milestone). For platform stability pitfalls (orphan reaps, loop detection, context budget, tool call format) see the original PITFALLS.md entries which remain valid -- those were researched during v1.0 and are not repeated here.

---

## Critical Pitfalls

### Pitfall 1: Task Receives an Issue But Agent Has No Execution Template

**What goes wrong:**
The agent picks up an assigned issue, checks it out, reads its HEARTBEAT.md, and then stalls. It does not write any content, does not read reference files, and does not post output -- it exits or triggers no_progress. This is the **confirmed failure mode** for the Content Writer in the current state: "Content Writer gets no_progress when assigned work (doesn't know HOW to produce content)."

The HEARTBEAT.md tells the agent *what kinds of content to write* and *what references to read*, but does not give it a concrete execution procedure for a specific task. When the issue description is vague (e.g., "write a Note.com article about social confidence"), the agent has no schema for how to translate that into action: what file to create, what to put in it, how long it should be, what structure it should follow, what the first line of the file should look like.

**Why it happens:**
Instruction files describe roles and standards, not procedures. The agent reads its SOUL.md (persona), its TOOLS.md (what curl commands to use), and its HEARTBEAT.md (what to prioritize) -- but none of these files contain an example of what a completed work artifact looks like. Without a template or worked example, the model defaults to planning mode or exits because it can't confidently produce "correct" output it has never been shown.

Research confirms this pattern: agents can't infer context during execution, and every ambiguous instruction becomes a stall point. The model's "helpfulness" training makes it reluctant to produce uncertain output -- it would rather do nothing than produce something wrong.

**How to avoid:**
Every worker agent that produces output artifacts (Content Writer, Founding Engineer, Coaching Designer) needs a concrete execution template in HEARTBEAT.md or TOOLS.md:

- A worked example showing the exact file structure and content
- A minimum viable output definition ("a Note.com article is a markdown file with a title, intro, 3-5 sections, and a closing CTA")
- The first command to run when starting a new task (e.g., `cat content/brand-guidelines.md` then `cat content/editorial-calendar.md` to orient before writing)
- An explicit "If the issue description is unclear, post a comment asking for clarification and set status to blocked" escape hatch

**Warning signs:**
- Agent runs that reach checkout but produce no tool calls to `cat`, `write_file`, or filesystem operations
- Runs that post "in_progress" comment but immediately post "blocked" with no intermediate work
- no_progress termination after checkout without any file writes
- Run transcripts that contain only API calls (GET issues, POST checkout, PATCH status) with no filesystem operations

**Phase to address:** Phase 1 (Content Writer enablement) -- this is the primary blocker for the first worker agent.

---

### Pitfall 2: Issue Description Is the Only Context -- No Domain Scaffolding

**What goes wrong:**
The CoS creates an issue like "Write a Note.com article for this week's editorial calendar slot." The Content Writer picks it up and has: the issue title, the issue description (a few sentences), and its instruction files. It does not automatically know what topic the editorial calendar has scheduled, what keywords to target, or what draft structure the brand guidelines specify. The agent guesses -- or stalls.

More broadly: the CoS assigns work by description only, but domain work requires domain context that must be either (a) included in the issue description at creation time or (b) reachable by the agent from known file paths. If the CoS does not embed that context and the agent's instruction files do not specify where to find it, the agent is flying blind.

**Why it happens:**
The CoS heartbeat focuses on idle detection and work assignment -- it creates issues based on goals, not domain expertise. It does not know what the editorial calendar says this week or what the brand guidelines require. Task decomposition failure is a top cause of multi-agent system failure: "the planner slices work into unusable fragments."

**How to avoid:**
- CoS HEARTBEAT.md must instruct it to read `content/editorial-calendar.md` before creating content issues, and to embed the specific scheduled topic, target keyword, and word count into the issue description
- Worker instruction files must list the authoritative file paths to read before starting any task (Content Writer already has this in HEARTBEAT.md step 3 -- but the instruction is "BEFORE writing" with no enforcement that the agent actually reads them before checkout stalls)
- Add a required pre-work section to each worker's HEARTBEAT.md: "Before any work, confirm you have read: [list of files]. If you have not read them, read them first."

**Warning signs:**
- Issue descriptions that contain only a title with no domain parameters (no topic, no keyword, no word count, no file path)
- Worker agents creating issues asking for clarification that the CoS should have provided
- Multiple blocked issues citing "need more context from CoS"

**Phase to address:** Phase 1 (CoS validation) and Phase 1 (Content Writer) -- these two agents must be co-designed.

---

### Pitfall 3: Reference Files Are Listed But Never Read (Instruction-Read Gap)

**What goes wrong:**
The Content Writer's HEARTBEAT.md says "BEFORE writing any content, read these references: brand-guidelines.md, glossary.md, qa-japanese-llm-patterns.md, seo-keywords.md." This is correct as a policy statement, but the agent may skip these reads under two conditions: (1) context pressure -- the agent reads tool results and sees the issue description, then proceeds without the reference files to save time or because the turn budget is running low; or (2) the instruction says "before writing" but the agent checks out the issue and starts responding to the issue description before recognizing that it should read the references first.

The result: the agent produces content without brand voice alignment, uses non-approved terminology, or writes in a style the Japanese QA will immediately block. This creates a content pipeline that perpetually loops (write -> QA reject -> rewrite -> QA reject).

**Why it happens:**
Instruction file reads are not enforced by the platform -- they are discretionary steps the model is asked to follow. A local 32B model under context pressure or in a "be efficient" mode will skip preparatory reads it judges as optional. Research on LLM agents confirms "premature action without grounding" as a top failure archetype: models guess schemas rather than inspecting them.

**How to avoid:**
- Rewrite the instruction from "BEFORE writing, read these references" to "Step 1: Read reference files. This is mandatory and not optional." -- imperative framing with a numbered step and no qualifier
- Add the first reference read as the explicit first action after checkout: `cat ~/Projects/renai/content/brand-guidelines.md`
- Make the reference reads produce a brief summary the agent must include in its work comment: "Brand voice check: [one sentence from brand-guidelines confirming tone alignment]"

**Warning signs:**
- Content that uses generic self-help language ("just be yourself") that brand-guidelines.md explicitly prohibits
- Japanese content that fails LLM-ism patterns despite the qa-japanese-llm-patterns.md being available
- Agent transcripts where the first filesystem operation after checkout is a file write (not a reference read)

**Phase to address:** Phase 1 (Content Writer) -- instruction file rewrite is the first fix.

---

### Pitfall 4: QA Agent Scores Without Citing Specific Violations

**What goes wrong:**
The Japanese QA agent runs a review and produces a score with a generic verdict: "Score: 6/10. The content reads somewhat unnatural." This does not give the Content Writer actionable feedback. The Content Writer re-reads the feedback, writes a revised version making general improvements, and resubmits -- which may still fail because the specific LLM-ism patterns that caused the rejection were never named.

The result is a QA-reject loop that runs for multiple heartbeat cycles without convergence. Each cycle consumes LM Studio slots, and the content pipeline stalls.

**Why it happens:**
The Japanese QA HEARTBEAT.md specifies a scoring rubric (naturalness, cultural appropriateness, helpfulness, tone) and lists red flags, but does not require the QA to cite specific line quotes from the content being reviewed. The model produces holistic judgments naturally -- it is easier to say "reads unnatural" than to quote a specific sentence and name the pattern it violates.

**How to avoid:**
- Require the QA agent to cite at least one specific quote per failing dimension: "Naturalness (4/10): 'コミュニケーションスキルを向上させましょう' -- formal imperative form typical of textbook Japanese, not how young adults speak"
- Add an output template to the QA HEARTBEAT.md showing the exact format expected for a rejection comment
- Require the QA to reference the category number from qa-japanese-llm-patterns.md: "Violation: Pattern Category 3 (excessive formality)"

**Warning signs:**
- QA rejection comments shorter than 100 words
- Rejection comments that score without quoting any content
- The same content being rejected twice with similar generic feedback
- Content Writer posting a revision that changes tone globally but doesn't address the specific flagged lines

**Phase to address:** Phase 1 (Japanese QA) -- output template is required before the first QA-Content Writer handoff.

---

### Pitfall 5: Coding Agent Modifies Code Without Running Build Verification

**What goes wrong:**
The Founding Engineer reads an issue, writes a code change to `src/lib/coaching.ts` or another file, updates the issue to "done", and exits. The change contains a TypeScript type error or import mistake. The next `pnpm build` fails. Because the agent exited without running the build, no one knows the change is broken until Jason runs a build manually or the next CI check fires.

In a fully autonomous pipeline, a broken build blocks all downstream agents that depend on the code.

**Why it happens:**
The Founding Engineer HEARTBEAT.md says "Run `pnpm build` after changes to verify no type errors" -- this is listed in step 3 (Checkout and Work), but as a suggestion rather than a hard gate. The agent may skip it under context pressure or if it believes the change is "obviously correct." Local LLM agents do not have internal test feedback loops -- they reason about correctness rather than running it.

**How to avoid:**
- Make build verification a hard exit criterion: "Do NOT update issue status to done unless `pnpm build` exits with code 0. If the build fails, include the error output in the issue comment and set status to blocked."
- Add the build command as a numbered step after every code write, not a parenthetical suggestion
- Require the agent to paste the last 10 lines of `pnpm build` output into its issue comment as evidence

**Warning signs:**
- Issues marked done with no `pnpm build` output in the run transcript
- Founding Engineer transcripts that contain file writes but no shell command output following them
- Build failures discovered by Jason rather than by the agent

**Phase to address:** Phase 1 (Founding Engineer) -- build gate must be in place before any code changes are autonomous.

---

### Pitfall 6: Planning Agent Creates Work But Assigns to Wrong Role

**What goes wrong:**
The CoS detects that the Content Writer is idle and creates a new issue. Because the CoS must infer what kind of work each agent does from their role name and the goals listed, it sometimes creates issues that are mis-scoped: a coding task assigned to the CMO, a QA review assigned to the Content Writer, or a marketing strategy task assigned to the Founding Engineer. The receiving agent picks up the issue, reads it, recognizes it is not their domain, and either (a) attempts it anyway and produces low-quality output, or (b) marks it blocked -- creating noise.

**Why it happens:**
The CoS HEARTBEAT.md lists agent capabilities only by name (CEO, CMO, Content Writer, etc.), not by a capability map. The CoS must infer from agent names what each agent can do. For agents with overlapping domains (CMO vs. Content Writer, Coaching Designer vs. Founding Engineer for coaching.ts changes), the boundary is easy to violate.

Research confirms this as a top MAST failure mode (FM-1.2): agents disobey role specification. In multi-agent systems, 79% of failures originate from specification and coordination issues.

**How to avoid:**
- Add a capability map to the CoS HEARTBEAT.md that explicitly lists each agent's domain, with a one-line description of what they produce and what they do NOT handle:
  - "Content Writer: Note.com articles, X/Twitter posts, landing page copy. NOT code."
  - "Founding Engineer: Next.js code, TypeScript, builds. NOT content or marketing copy."
  - "Coaching Designer: coaching.ts scenario scripts, system prompts. NOT code architecture."
- Require the CoS to state the capability match when creating an issue: "Assigning to Content Writer because this is a Note.com article task."

**Warning signs:**
- Issues created by CoS that the assigned agent marks blocked citing "not my role"
- Founding Engineer transcripts showing attempts to write marketing copy
- CMO transcripts showing attempts to write TypeScript

**Phase to address:** Phase 1 (CoS validation) -- capability map must exist before CoS runs overnight.

---

### Pitfall 7: Agent Marks Issue Done When It Only Produced a Draft

**What goes wrong:**
The Content Writer writes a Note.com article and saves it to `content/articles/001-slug.md`. It then marks the issue as "done" and exits. But the pipeline requires: (1) Japanese QA review, (2) QA approval, (3) publish via the publish script. The agent conflated "I completed my part" with "the issue is done." The issue is now closed with no QA review triggered and no publication.

This is the **silent task fabrication** pattern (Pitfall 5 in the original v1.0 research) applied to multi-step pipelines. The agent's definition of "done" does not match the pipeline definition of "done."

**Why it happens:**
The Content Writer HEARTBEAT.md says "All content must go through Japanese QA before publishing" and the content pipeline is documented (draft -> QA -> CMO -> publish). But the pipeline description does not map to issue status transitions. The agent has no instruction for what status to set when its portion is complete but the pipeline is not.

**How to avoid:**
- Define issue statuses for each pipeline stage. Content issues should move: todo -> in_progress (Content Writer drafting) -> in_review (Content Writer done, QA not yet reviewed) -> done (only after QA approval and publication)
- Instruct the Content Writer to set status to `in_review` (not `done`) when a draft is complete, and to assign the issue to the Japanese QA agent
- Add a comment template that specifies the handoff: "Draft complete at `content/articles/001-slug.md`. @japanese-qa please review."

**Warning signs:**
- Issues moving directly from in_progress to done without any QA agent interaction in the transcript
- Published articles with no QA review comment in the issue history
- The publish script being called by the Content Writer without a preceding QA approval comment

**Phase to address:** Phase 1 (Content Writer + Japanese QA) -- pipeline status transitions must be defined before any content flows end-to-end.

---

### Pitfall 8: Coaching Designer Writes Prose Designs Instead of Code-Ready Artifacts

**What goes wrong:**
The Coaching Designer designs new coaching scenarios and posts them as free-form prose in an issue comment: "A scenario about asking someone out after a group activity. Tone should be encouraging. Show three ways to phrase the invitation." This is a design document, not a `coaching.ts` SCENARIO array entry. The Founding Engineer or Coaching Designer must then translate it to code, introducing a redundant step and potential accuracy loss.

**Why it happens:**
The Coaching Designer HEARTBEAT.md says "When Nothing Assigned, draft outlines for new coaching scenarios with titleJa, titleEn, descriptionJa, and context fields" -- this is the correct schema. But when working on an assigned task, the agent may produce a higher-level design document rather than a directly usable TypeScript artifact, because "design" is ambiguous between "prose specification" and "code-ready structure."

**How to avoid:**
- HEARTBEAT.md should specify that all scenario designs must be produced in TypeScript-compatible JSON format, not prose:
  ```json
  {
    "id": "group-event-invitation",
    "titleJa": "グループイベント後の誘い方",
    "titleEn": "Inviting after a group event",
    "descriptionJa": "...",
    "context": "..."
  }
  ```
- Require designs to be saved directly to a file in the workspace, not posted as issue comments
- Make the Coaching Designer the owner of `src/lib/coaching.ts` SCENARIOS array edits, not just the design

**Warning signs:**
- Coaching Designer run transcripts that contain only API calls (no file writes)
- Issue comments containing prose scenario descriptions without code structure
- Founding Engineer issues created to "implement" a coaching design that should have been directly implementable

**Phase to address:** Phase 1 (Coaching Designer) -- artifact format must be code-ready from the first run.

---

### Pitfall 9: CMO Creates Strategy Documents That Workers Cannot Execute

**What goes wrong:**
The CMO runs a heartbeat and produces: a marketing strategy document, a competitor analysis, and a content calendar update. These are valid outputs. But the Content Writer looks at the editorial calendar and finds it describes weekly themes at a high level ("Week 12: social confidence at work") without specific article titles, target keywords, or word counts. The Content Writer cannot translate "social confidence at work" into a concrete article without additional input -- triggering the Issue Description / No Domain Scaffolding pitfall (Pitfall 2).

**Why it happens:**
The CMO's role (strategy, calendar, SEO) and the Content Writer's role (execution) require a handoff protocol. The CMO produces strategy; the Content Writer needs execution specs. Without an explicit bridge, the CMO produces work that is internally valid but operationally incomplete.

**How to avoid:**
- CMO HEARTBEAT.md must include an "Issue Creation" section specifying: for every editorial calendar slot the CMO plans, create a corresponding Content Writer issue with: topic, target keyword, word count, linked calendar entry, and brand voice note
- The editorial-calendar.md format should be machine-parseable, not prose -- each entry should have a structured field for "issue created: YES/NO" so the CMO can track whether it has already created the corresponding work item
- Add a CoS check: before creating new content issues, verify the CMO has populated the required fields

**Warning signs:**
- CMO transcripts that update the editorial calendar without creating corresponding issues
- Content Writer issues with vague descriptions (topic only, no keyword or word count)
- Editorial calendar entries with dates past without a corresponding article in `content/articles/`

**Phase to address:** Phase 1 (CMO) -- the CMO output format is a prerequisite for the Content Writer's success.

---

### Pitfall 10: Agent Reasoning Contradicts Its Actions (Reasoning-Action Mismatch)

**What goes wrong:**
An agent transcript shows: "I need to write the article to `content/articles/001-slug.md`" followed by a `run_command` that runs `cat content/brand-guidelines.md`. Then: "Now I'll write the article" followed by a `run_command` that checks `ls content/articles/`. Then the agent exits without ever writing the file. The model reasons correctly but its tool calls do not match its stated intent.

This is MAST failure mode FM-2.6 (Reasoning-action mismatch) -- confirmed in production at high rates. It is especially common when the model is generating shell commands, because the mapping from "write a file" to `tee content/articles/001-slug.md << 'EOF'` requires the model to correctly translate intent to shell syntax, and Qwen3 32B is not immune to shell command errors.

**Why it happens:**
- The model may reason about writing a file and then produce a `cat` command instead (reads instead of writes)
- Shell heredoc syntax (`<< 'EOF'`) can confuse local LLMs that produce tool calls as structured JSON; the heredoc content may not survive the JSON serialization
- The model may plan to use `write_file` but call `run_command` with `echo > file` instead, which truncates on long content

**How to avoid:**
- TOOLS.md for content-producing agents must specify the exact shell command pattern for file creation, including the heredoc format, with a worked example showing how to write a multi-paragraph file
- Provide two patterns: heredoc for short files, and Python `open().write()` for long articles
- Require agents to verify the file was created: `ls -la content/articles/001-slug.md && wc -l content/articles/001-slug.md`

**Warning signs:**
- Agent transcripts showing "I will write the article" followed by only read commands
- Run transcripts where file creation commands appear followed by empty verification outputs
- Articles with zero bytes confirmed by `wc -c` in the transcript

**Phase to address:** Phase 1 (all worker agents) -- file write patterns must be explicitly taught before any artifact-producing agent runs autonomously.

---

## Technical Debt Patterns

Shortcuts that seem reasonable for v2.0 but create long-term problems.

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Prose instructions instead of numbered steps | Easy to write | Agent skips discretionary steps under context pressure | Never for critical path steps; only for background context |
| CoS infers agent capabilities from role names | No capability map to maintain | Wrong role assignment creates garbage work items and blocked issues | Never -- add explicit capability map to CoS instructions |
| Issue description as sole domain context | Simple for CoS to create | Worker agent cannot execute without domain parameters | Never for domain work; always embed topic/keyword/scope |
| QA feedback as free-text comment | Natural language is easy to write | Not machine-parseable, Content Writer can't reliably extract specific violations | Acceptable for MVP, but add structured format within first 3 iterations |
| Coaching Designer produces prose designs | Flexible | Requires translation step to code; accuracy degrades in translation | Never -- scenarios should be code-ready from day one |

---

## Integration Gotchas

Common mistakes when agents connect to RenAI domain services.

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|-----------------|
| Note.com publish script | Calling `publish-note.py` before QA approval | Content Writer must only call publish after QA posts an approval comment on the issue. Check for QA approval comment before running the script. |
| Note.com env vars | `NOTE_EMAIL`, `NOTE_PASSWORD`, `NOTE_USER_ID` not available in agent environment | Verify these vars are injected in the Paperclip agent environment before enabling the Content Writer's publish step |
| `pnpm build` verification | Running from wrong directory | Build must be run from `/Users/jasoneveraert/Projects/renai`, not from the current working directory. Use absolute path: `cd ~/Projects/renai && pnpm build` |
| `src/lib/coaching.ts` edits | Appending to SCENARIOS array with wrong TypeScript syntax | Require the Coaching Designer to read the existing SCENARIOS array first, then append a new entry matching the exact existing schema. Run `pnpm build` to verify. |
| Paperclip issue assignment for QA handoff | Content Writer leaves issue assigned to itself during QA | Content Writer must reassign the issue to the Japanese QA agent (UUID: `39405f69`) when setting status to `in_review` |

---

## Performance Traps

Patterns that work at small scale but fail as agent volume grows.

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| All agents read full reference files every heartbeat | 4+ reference reads per heartbeat = 4,000+ tokens overhead before any work | Cache reference reads in a HOT learning after first successful use; only re-read when files change | When 5+ agents are active and each reads 4 large reference files per run |
| CoS creates 3 issues per heartbeat for every idle worker | Issue backlog grows faster than workers can execute | Cap at 1 new issue per idle worker until the worker demonstrates successful execution of the first | When total issue count exceeds 30 unresolved items; creates noise for morning review |
| QA rejection loop runs indefinitely | Content Writer and Japanese QA cycle without convergence | After 2 rejections of the same article, route to human review (create issue for Jason) | Any time the same content is rejected twice without specific fix applied |

---

## "Looks Done But Isn't" Checklist

Things that appear complete but are missing critical pieces for domain work.

- [ ] **Content Writer draft:** File exists at correct path (`content/articles/NNN-slug.md`) -- verify with `ls -la` in transcript
- [ ] **Note.com publication:** Published URL confirmed in issue comment -- without the URL, "published" may mean "script ran" but not "published successfully"
- [ ] **QA approval:** Explicit approval comment from Japanese QA agent on the issue -- not just a high score, but a comment with "Approved for publishing"
- [ ] **Founding Engineer code change:** `pnpm build` output with exit code 0 appears in transcript -- without this, the change is unverified
- [ ] **Coaching Designer scenario:** TypeScript-compatible JSON structure saved to file -- not a prose design in a comment
- [ ] **CMO editorial calendar update:** Corresponding Content Writer issue was created -- the calendar entry alone is not actionable
- [ ] **CoS work assignment:** Issue description includes domain parameters (topic, keyword, scope) -- title alone is not sufficient
- [ ] **Pipeline handoff:** Issue reassigned to next-stage agent -- Content Writer must reassign to Japanese QA, not just comment

---

## Recovery Strategies

When these pitfalls occur despite prevention.

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Content Writer produced no_progress (no output) | LOW | Reopen issue, rewrite HEARTBEAT.md with concrete execution template, rerun |
| QA reject loop (same article rejected 3+ times) | MEDIUM | Create issue for Jason: "Content needs human edit before resubmission. QA feedback: [paste]" |
| Issue assigned to wrong agent role | LOW | CoS or Jason manually reassign via `PATCH /api/issues/{id}` with correct `assigneeAgentId` |
| Coaching Designer produced prose instead of code | LOW | Assign follow-up issue to same agent with explicit instruction: "Convert this design to TypeScript JSON format" |
| Build broken by Founding Engineer change | MEDIUM | Create issue: "Fix build failure introduced in [commit]". Paste error. Assign to Founding Engineer. |
| Content published without QA approval | HIGH | Unpublish manually from Note.com. Create issue documenting the bypass. Add pre-publish QA check to instruction files. |
| CMO calendar not translated to CoS issues | LOW | CoS manually reads editorial calendar on next heartbeat and creates the missing issues |

---

## Pitfall-to-Phase Mapping

How v2.0 phases should address these pitfalls.

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| No execution template (Content Writer no_progress) | Phase 1: Content Writer enablement | Run Content Writer with a concrete issue; verify file appears at correct path |
| Issue description lacks domain context | Phase 1: CoS validation | Inspect CoS-created issues for embedded topic/keyword/word count before worker runs |
| Reference files skipped (instruction-read gap) | Phase 1: Content Writer | Inspect first transcript -- first tool call after checkout should be `cat brand-guidelines.md` |
| QA agent scores without citing violations | Phase 1: Japanese QA | Inspect first QA rejection comment for quoted text and pattern category reference |
| Coding agent skips build verification | Phase 1: Founding Engineer | Inspect transcript for `pnpm build` output with exit code after every code write |
| CoS assigns to wrong role | Phase 1: CoS validation | Read CoS-created issues; confirm every issue has a capability match statement |
| Done status set prematurely (pipeline stage confusion) | Phase 1: Content Writer + Japanese QA | Trace first content issue through all statuses; verify in_review stage is used |
| Coaching Designer produces prose not code | Phase 1: Coaching Designer | Inspect first Coaching Designer output for TypeScript-compatible JSON structure |
| CMO strategy not translated to executable issues | Phase 1: CMO | After CMO heartbeat, verify corresponding Content Writer issues were created |
| Reasoning-action mismatch on file writes | Phase 1: all workers | Inspect transcripts for "will write" followed by actual write command, not read command |

---

## Sources

- Observed failure: Content Writer no_progress -- `.planning/PROJECT.md` Known Issues section: "Content Writer gets no_progress when assigned work (doesn't know HOW to produce content)"
- Agent instruction analysis: `/Users/jasoneveraert/Projects/renai/agents/content-writer/HEARTBEAT.md` -- no execution template, only policy statements
- Agent instruction analysis: `/Users/jasoneveraert/Projects/renai/agents/founding-engineer/HEARTBEAT.md` -- build verification listed as suggestion, not hard gate
- Agent instruction analysis: `/Users/jasoneveraert/Projects/renai/agents/japanese-qa/HEARTBEAT.md` -- no output template requiring cited quotes
- Agent instruction analysis: `/Users/jasoneveraert/Projects/renai/agents/coaching-designer/HEARTBEAT.md` -- "draft outlines" language ambiguous about artifact format
- Agent instruction analysis: `/Users/jasoneveraert/Projects/renai/agents/cmo/HEARTBEAT.md` -- no issue creation step after calendar updates
- [Why do Multi-Agent LLM Systems Fail -- MAST taxonomy, UC Berkeley 2025](https://arxiv.org/abs/2503.13657): 14 failure modes; FM-1.2 (role disobedience), FM-2.6 (reasoning-action mismatch), FM-3.1 (premature termination) directly applicable
- [How Do LLMs Fail in Agentic Scenarios -- arxiv 2512.07497](https://arxiv.org/html/2512.07497v1): "premature action without grounding" and "fragile execution under load" confirmed across Qwen-class models
- [Why Multi-Agent LLM Systems Fail -- Augment Code guide](https://www.augmentcode.com/guides/why-multi-agent-llm-systems-fail-and-how-to-fix-them): "79% of failures originate from specification and coordination issues, not technical implementation"
- [5 AI Agent Failures in Production -- DEV Community](https://dev.to/nebulagg/5-ai-agent-failures-in-production-and-how-to-fix-them-2nm0): "repetitive actions without follow-up, absence of intermediate test validation, and premature termination" as coding agent failure modes
- [Troubleshooting Common LLM Agent Issues -- APXML](https://apxml.com/courses/intro-llm-agents/chapter-3-your-first-llm-agent/addressing-initial-problems): "unclear instructions are often the culprit when the final action (e.g., writing to a file) doesn't happen"

---
*Pitfalls research for: Local LLM agent domain work (content generation, coding, QA review, planning)*
*Researched: 2026-03-23*
