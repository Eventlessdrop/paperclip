# Feature Research

**Domain:** RenAI agent domain capabilities -- what each of 7 agents needs to execute autonomous work
**Researched:** 2026-03-23
**Confidence:** HIGH (direct codebase and instruction file analysis)

---

## Context

This research answers: what capabilities does each RenAI agent need to execute its domain work? The platform (Paperclip) is functional. The agents exist in Paperclip with heartbeat schedules. The gap is between "agent wakes up and does nothing useful" and "agent wakes up and produces real output."

Source of truth: `/Users/jasoneveraert/Projects/renai/agents/` (per-agent instruction files) and `/Users/jasoneveraert/Projects/renai/` (domain assets, codebase, scripts).

The research follows the structure of all 7 agents, then synthesizes into the standard FEATURES.md format.

---

## Per-Agent Capability Analysis

### CEO (`b9ecf192`)

**What they do:** Strategic oversight -- goal review, progress summaries, board approval handling, goal description quality.

**Current instruction coverage:**
- HEARTBEAT.md: 6-step checklist is clear and actionable. Steps 1-5 are well-defined API calls.
- TOOLS.md: Covers curl usage, comment format.
- SOUL.md: Strong persona grounding.

**Capability gaps:**
- Step 5 requires finding "Launch RenAI MVP" issue by title query -- fragile if issue title changes. No fallback if query returns 0 results.
- No instruction on how to handle an empty goals list (new company state).
- AGENTS.md references ROSTER.md but ROSTER.md has no UUIDs -- agents are referenced by role name only, making delegation instructions ambiguous.
- No instruction on what to do when ALL goals are achieved (company complete state).
- Progress summary format is underdefined -- CEO has produced text-file comments instead of API comments (known bug from PROJECT.md "CEO progress summary posts as text, not API comment").

**Verdict:** CEO instructions are 80% complete. The progress summary posting mechanism is the one confirmed-broken piece.

---

### Chief of Staff (`f022cc6f`)

**What they do:** Operational coordination -- detect idle workers, create issues, assign work.

**Current instruction coverage:**
- HEARTBEAT.md: 6-step checklist is well-structured with explicit curl patterns.
- SOUL.md: Clear decision rules for what to assign and when.

**Capability gaps:**
- Step 4 requires knowing worker capabilities but ROSTER.md only lists roles -- no capability tags. CoS has to infer what "Founding Engineer" can do from the role name alone.
- Issue description format when creating tasks is undefined. Workers receive issues with vague descriptions and no_progress (confirmed bug from PROJECT.md: "Content Writer gets no_progress when assigned work -- doesn't know HOW to produce content").
- No explicit instruction to include acceptance criteria or expected output format in issue descriptions.
- No instruction on how to assign work to Japanese QA -- QA is reactive (reviews content) not proactive, but CoS doesn't know this distinction.
- CoS has no awareness of the content pipeline sequence: Content Writer must draft BEFORE Japanese QA can review. Creating a QA issue before a draft exists blocks QA immediately.
- AGENTS.md for CoS not reviewed but likely mirrors CEO's pattern -- missing agent UUIDs in ROSTER.md is a cross-cutting gap.

**Verdict:** CoS is functional for basic idle detection and assignment. Critical gap: issue descriptions it creates are too thin for worker agents to act on, causing immediate no_progress loops.

---

### Founding Engineer (`7fb8f0be`)

**What they do:** Build Next.js codebase -- LINE bot, coaching scenarios, infrastructure, Vercel deploy.

**Current instruction coverage:**
- HEARTBEAT.md: Clear checkout/work/update loop. Engineering focus areas listed (stack, APIs, key files).
- TOOLS.md: Node.js and pnpm paths specified. Project workspace path specified.
- SOUL.md: Strong engineering posture.

**Capability gaps:**
- No instruction on git workflow: how to commit, what branch to use, whether to push or create PRs. Agent can write files but leaving them uncommitted means zero durable output.
- No instruction on how to handle the LINE webhook test environment (local ngrok vs. Vercel preview vs. production).
- `pnpm build` is listed as the verification step but build errors from type system are common in the codebase -- no instruction on how to handle TypeScript errors that aren't obviously fixable.
- Supabase schema changes are not addressed -- if a task requires a DB migration, there's no instruction for running `supabase migration` or checking Supabase dashboard.
- No instruction on environment variable handling -- `.env.local` exists but agent may not know which vars are required vs. optional for a given task.
- Vercel deployment: agent can build locally but has no instruction for triggering Vercel deploy or checking preview URL.
- The `graceful` word appears in a scenario context string in coaching.ts (line 222) -- English in a Japanese context string. QA gap that blocks Coaching Designer work.

**Verdict:** Founding Engineer can read and modify code but lacks git commit instructions -- all code changes are volatile until committed. This is the single most critical missing capability.

---

### CMO (`ccaa8135`)

**What they do:** Content strategy, SEO, editorial calendar, channel management (X/Twitter, Note.com).

**Current instruction coverage:**
- HEARTBEAT.md: Clear checklist. Mentions Make.com and n8n for automation.
- TOOLS.md: Lists Make.com and n8n as available tools but gives no usage instructions -- no workflow IDs, no API endpoints.
- SOUL.md: Strong strategy posture.
- CONTENT_CALENDAR.md: Full 4-week editorial calendar exists and is well-structured.
- seo_strategy_jp.md and marketing-strategy.md exist (additional domain assets).

**Capability gaps:**
- "Make.com and n8n available for workflow automation" in TOOLS.md is an empty promise -- no workflow IDs, no curl commands to trigger them, no instructions on how to schedule a post.
- No X/Twitter posting mechanism. CMO HEARTBEAT.md says to "execute content calendar" but there's no actual posting API available to the agent. The only publish script is `publish-note.py` for Note.com.
- CMO manages the editorial calendar but doesn't own the calendar file path -- CONTENT_CALENDAR.md is in agents/cmo/ but content/editorial-calendar.md and content/content-calendar.md are the canonical files. Which one does the CMO update?
- No instruction on how to measure metrics (follower count, engagement rate). CMO knows it should "know the numbers" but has no API access to X/Twitter analytics or Note.com stats.
- No explicit handoff protocol: how does CMO signal to Content Writer that an article is needed? Via a Paperclip issue? Via a comment? The content pipeline direction (CMO -> Content Writer -> QA -> publish) is mentioned in Content Writer instructions but not in CMO's.

**Verdict:** CMO is a strategy-only agent right now. It can plan and document but cannot execute any channel action (no posting, no scheduling, no metrics access). This is a fundamental capability gap for an autonomous marketing function.

---

### Content Writer (`6778e2d2`)

**What they do:** Write Note.com articles and X/Twitter posts. Submit to Japanese QA before publishing.

**Current instruction coverage:**
- HEARTBEAT.md: Clear checklist with content types, word counts, pipeline sequence.
- TOOLS.md: publish-note.py usage documented with exact command syntax.
- SOUL.md: Strong voice guidelines.
- Reference documents all exist: brand-guidelines.md, glossary.md, qa-japanese-llm-patterns.md, seo-keywords.md.

**Capability gaps:**
- confirmed critical bug from PROJECT.md: "Content Writer gets no_progress when assigned work -- doesn't know HOW to produce content." The instruction to "read these references first" is correct but not sufficient. The agent needs a concrete output format: where to create the file, what to name it, what markdown structure to use.
- Article file path convention is implicit: `content/articles/NNN-slug.md` appears in TOOLS.md publish examples but is not stated as a rule in HEARTBEAT.md.
- No instruction on what to do after QA blocks content: how to receive the feedback, how to revise, how to re-request review. The pipeline goes "submit for QA" but the re-review loop is undefined from the writer's side.
- No X/Twitter post creation guidance beyond content type specs -- no file path, no format, no submission mechanism.
- NOTE_EMAIL, NOTE_PASSWORD, NOTE_USER_ID environment vars are required for publishing -- the agent needs to know these will be injected or how to check if they're available.
- No guidance on the maximum number of articles to draft per heartbeat -- without a limit, an agent might try to produce all 8 calendar articles in one session.

**Verdict:** Content Writer has good reference material but missing the concrete "here's how to start an article" instruction. This explains the confirmed no_progress bug -- the agent reads the references, then stalls because there's no concrete first action.

---

### Japanese QA (`39405f69`)

**What they do:** Review all Japanese content against LLM-ism checklist, score 1-10, approve or block.

**Current instruction coverage:**
- HEARTBEAT.md: Clear scoring rubric (4 dimensions), explicit red flags, workflow steps.
- TOOLS.md: Mentions content files and coaching.ts but no assignment mechanism.
- SOUL.md: Strong QA posture (score first, then explain).
- qa-japanese-llm-patterns.md: Comprehensive 10-category checklist with examples.

**Capability gaps:**
- No instruction on how to find content waiting for review. The pipeline says "Content Writer submits for QA" but QA has no mechanism to discover pending work other than scanning all issues for ones with "QA" in the title or a specific status. There's no `in_review` status in the Paperclip system -- content is either `todo`, `in_progress`, `blocked`, or `done`.
- Handoff mechanism is undefined: when Content Writer "submits for QA", does it change issue status? Assign the issue to QA? Create a new QA issue? None of these are specified in either agent's instructions.
- TOOLS.md only lists `src/lib/coaching.ts` and other source files as review targets but Content Writer drafts go to `content/articles/` -- QA must read article files but this path isn't in TOOLS.md.
- When QA blocks content, it sets issue status to `blocked` -- but this is the original content writer's issue. QA needs to know it can set another agent's issue to blocked (not just its own).
- No instruction for reviewing X/Twitter posts -- these are shorter but still need cultural/LLM-ism checks. The rubric assumes article-length content.
- Coaching scenario review path: HEARTBEAT.md says to audit `src/lib/coaching.ts` when idle but no systematic review checklist for scenarios vs. articles (scenarios use different language register).

**Verdict:** Japanese QA has strong review criteria but a broken workflow: it has no reliable way to discover content waiting for review, and the submit/review handoff between agents is undefined.

---

### Coaching Designer (`d1e0736f`)

**What they do:** Design conversation flows and scenario scripts for `src/lib/coaching.ts`.

**Current instruction coverage:**
- HEARTBEAT.md: Clear focus on coaching.ts SCENARIOS array and SYSTEM_PROMPT.
- TOOLS.md: Direct file path to coaching.ts specified.
- SOUL.md: Strong design methodology (san-dan-ronbo, stage director framing).
- onboarding-flow.md: Complete onboarding flow with message templates exists.

**Capability gaps:**
- "Scenarios go in `src/lib/coaching.ts`" -- agent can edit this file directly, but no instruction on the TypeScript Scenario interface shape. If the agent invents a new field that doesn't exist in the type, it breaks the build. The interface is defined in the file but the agent needs to know the exact fields and their types.
- No instruction on git commit after editing coaching.ts -- same critical gap as Founding Engineer.
- System prompt changes "must be reviewed by Japanese QA" per HEARTBEAT.md but the review submission mechanism is undefined (same gap as Content Writer).
- onboarding-flow.md is a design artifact sitting in the coaching-designer directory. It's not implemented in code. No issue exists for the engineer to implement it. The Coaching Designer has no instruction on how to convert a design document into an engineering issue.
- No instruction on how to test a new scenario before marking it done -- can the agent test against the local LM Studio endpoint? How?
- Current SCENARIOS array has 10+ scenarios but onboarding-flow.md references only 4 scenario categories. Alignment between design intent and implemented scenarios is not tracked.

**Verdict:** Coaching Designer can draft new scenarios in markdown but lacks instruction for writing valid TypeScript edits and for bridging the design-to-engineering handoff.

---

## Feature Landscape

### Table Stakes Per Agent (Agent cannot function without these)

Features where absence causes immediate agent failure, no_progress loops, or zero durable output.

| Feature | Agent | Why Blocking | Complexity |
|---------|-------|--------------|------------|
| Concrete content creation instructions (file path, naming convention, first action) | Content Writer | Confirmed bug: agent stalls on assignment because it doesn't know HOW to start | LOW |
| Git commit workflow (add, commit, push, branch policy) | Founding Engineer, Coaching Designer | All code changes are volatile until committed. Agent produces real output but leaves nothing | LOW |
| Issue description quality standard for CoS-created tasks | Chief of Staff | Worker agents receive thin descriptions and immediately enter no_progress loops | LOW |
| Content discovery mechanism for QA (how QA finds pending review work) | Japanese QA | QA has no reliable way to discover content waiting for review. Agent wakes and finds nothing to do | LOW |
| Submit-for-QA handoff protocol (what Content Writer does to trigger QA review) | Content Writer, Japanese QA | Pipeline has a gap at the handoff point. Writer finishes; QA never knows. | LOW |
| QA result handoff to Content Writer (how blocked feedback reaches writer) | Japanese QA, Content Writer | Revision loop never closes if QA blocks but writer doesn't receive structured feedback | LOW |
| CEO progress summary posting via API (not file write) | CEO | Confirmed bug from PROJECT.md. CEO writes text file instead of API comment | LOW |
| Agent UUIDs in ROSTER.md | All | CoS and CEO reference agents by role but need UUIDs for API calls. Current ROSTER.md has no IDs | LOW |
| Content Writer output format: article file path and naming | Content Writer | publish-note.py command uses `content/articles/NNN-slug.md` but this convention isn't stated as a rule | LOW |
| Coaching Designer: TypeScript Scenario interface fields | Coaching Designer | Agent may add invalid fields or miss required ones, breaking pnpm build | LOW |

### Table Stakes Platform-Level (All agents fail without these)

| Feature | Why Blocking | Complexity |
|---------|--------------|------------|
| Content pipeline stage tracking (draft -> in_review -> approved -> published) | Without status conventions, agents cannot discover work in their stage of the pipeline | LOW (convention, not platform code) |
| Per-agent workspace path awareness | Several agents write files but not all have the workspace path explicitly stated in TOOLS.md | LOW |

### Differentiators (Improve output quality, not blocking)

Features that make agents more effective but don't prevent them from producing any output.

| Feature | Agent | Value Proposition | Complexity |
|---------|-------|-------------------|------------|
| X/Twitter post publishing mechanism | CMO, Content Writer | CMO can plan but not execute. Content pipeline is Note.com only today. X/Twitter is the primary awareness channel per strategy. | MEDIUM (need API auth or n8n workflow) |
| Heartbeat-level article output limit (max 1-2 per session) | Content Writer | Prevents agent from attempting to produce 8 articles in one context window, causing quality degradation | LOW |
| CMO access to n8n content scheduling workflow | CMO | CMO TOOLS.md claims n8n/Make.com automation is available but gives no actual usage instructions | MEDIUM |
| Coaching Designer design-to-engineering handoff (create Paperclip issue from design artifact) | Coaching Designer | Designs in onboarding-flow.md are not implemented because no engineer issue was created from them | LOW |
| Founding Engineer: Vercel preview deployment check | Founding Engineer | Agent writes code, builds, commits -- but no instruction for triggering or verifying Vercel deploy | LOW |
| Japanese QA: X/Twitter review checklist | Japanese QA | Current rubric assumes article-length content. Tweet-length content needs adapted scoring | LOW |
| Japanese QA: coaching scenario review checklist | Japanese QA | Scenarios use a different language register (informal, roleplay) than articles. Rubric needs adapting. | LOW |
| CEO: fallback behavior when goals list is empty | CEO | Edge case (new company state) but causes confusion and potentially hallucinated goal creation | LOW |
| CEO: progress summary topic rotation (not always "Launch RenAI MVP" issue) | CEO | Summary is always posted on the same issue. As the company grows, CEO needs to route summaries appropriately | LOW |
| Founding Engineer: environment variable documentation | Founding Engineer | Agent knows build commands but may not know which env vars are required for a specific task | LOW |

### Anti-Features (Do not build)

| Anti-Feature | Why Requested | Why Problematic | Alternative |
|--------------|---------------|-----------------|-------------|
| Agent-to-agent direct API calls (CEO calls CoS synchronously) | Would enable real-time delegation without heartbeat lag | Creates context coupling. If CEO fills context calling CoS which calls worker, all three are blocked in series. Heartbeat lag is 15-30 min -- acceptable for overnight work. | Issue-based async handoffs. Create issue, next heartbeat picks up. |
| X/Twitter API direct access for Content Writer | Content Writer wants to post directly | Rate limits, auth token management, and compliance risk (posting without CMO review). Content Writer should draft; CMO or n8n workflow should post. | CMO schedules via n8n; Content Writer drafts to file |
| Full coaching scenario testing in-agent (run LM Studio locally to test a scenario) | Coaching Designer wants to validate designs before creating an issue | Uses an LM Studio slot mid-heartbeat for non-issue work. Conflicts with globalMaxConcurrentRuns=1. | Design-to-issue handoff: Coaching Designer writes the scenario code, Founding Engineer tests via pnpm test |
| Auto-approve content that scores 8+ without human review | Speeds up content pipeline | The QA agent scores 8+ on first-pass content that still has issues. Jason reviews published Note.com articles manually. Auto-approve removes the final human check that catches systematic prompt drift. | QA approves (sets status done); Jason checks Note.com dashboard before actual publish via script |
| CoS assigning more than 3 issues per heartbeat | Seems like more throughput | Serial execution (globalMaxConcurrentRuns=1) means 3 new issues = 3 future heartbeats. More issues = longer queue = stale work. Workers should finish assigned work before getting more. | CoS assigns 1-2 issues per idle worker per heartbeat |

---

## Feature Dependencies

```
[Content Writer produces draft]
    └──requires──> [File path and naming convention defined]
    └──requires──> [Reference documents readable from workspace]
                       └──already exists: brand-guidelines.md, glossary.md, etc.

[Japanese QA reviews draft]
    └──requires──> [Submit-for-QA handoff protocol]
                       └──requires──> [Content Writer produces draft]
    └──requires──> [QA discovery mechanism (how QA finds pending work)]

[Content published to Note.com]
    └──requires──> [Japanese QA approved]
                       └──requires──> [QA review completed]
    └──requires──> [NOTE_EMAIL, NOTE_PASSWORD, NOTE_USER_ID in environment]

[Coaching scenario live in product]
    └──requires──> [Coaching Designer writes valid TypeScript to coaching.ts]
                       └──requires──> [TypeScript Scenario interface documented]
    └──requires──> [Founding Engineer runs pnpm build to verify]
    └──requires──> [Git commit and push to Vercel]
                       └──requires──> [Git workflow documented for engineer]

[CEO progress summary posted]
    └──requires──> [CEO uses POST /api/issues/{id}/comments not file write]
                       └--this is the confirmed broken behavior to fix

[CoS assigns meaningful work]
    └──requires──> [Issue description quality standard]
    └──requires──> [Agent UUIDs in ROSTER.md]
    └──requires──> [Content pipeline stage awareness (who is idle vs. blocked)]
```

### Dependency Notes

- **Content Writer depends on QA before publish:** Any content that bypasses this gate risks LLM-ism patterns reaching Note.com readers, which directly damages brand trust.
- **QA depends on discovery mechanism:** Without a reliable way to find pending reviews, QA wakes and idles. Creating a convention (e.g., Content Writer assigns QA issue when draft is done) solves this without platform changes.
- **Coaching Designer depends on TypeScript interface knowledge:** If Coaching Designer creates a scenario with wrong fields, pnpm build fails and Founding Engineer's next task is debugging a type error rather than feature work. Document the interface once, save many wasted heartbeats.
- **CEO bug fix is a prerequisite for trust in overnight runs:** If the CEO's progress summary (the only visibility artifact into overnight planning) is writing to a file instead of an API comment, Jason has no morning visibility into CEO activity. Fix this before overnight validation.

---

## MVP Definition (This Milestone)

### Must Ship (Agents cannot execute domain work without these)

- [ ] CEO: fix progress summary to use POST /api/issues/{id}/comments -- confirmed broken, trivial fix in HEARTBEAT.md instruction
- [ ] All agents: add UUIDs to ROSTER.md so CoS/CEO can reference agents in API calls
- [ ] CoS: define issue description quality standard -- what fields to include, what acceptance criteria to add, minimum description length
- [ ] Content Writer: add concrete "how to start" instruction to HEARTBEAT.md -- file path convention, naming, step 1 action
- [ ] Content Writer + Japanese QA: define submit-for-QA handoff protocol (e.g., assign QA issue, set status in_review via convention)
- [ ] Founding Engineer + Coaching Designer: add git workflow to TOOLS.md -- what branch, how to commit, whether to push
- [ ] Coaching Designer: document TypeScript Scenario interface fields in TOOLS.md or HEARTBEAT.md
- [ ] Japanese QA: add content/articles/ path to TOOLS.md so QA knows where to find article drafts

### Add After Core Works (Differentiators)

- [ ] CMO: add n8n workflow trigger instructions to TOOLS.md (actual curl commands or workflow IDs)
- [ ] CMO: clarify canonical calendar file (content/editorial-calendar.md vs agents/cmo/CONTENT_CALENDAR.md)
- [ ] Content Writer: add heartbeat output limit (max 1-2 articles per session)
- [ ] Coaching Designer: add design-to-engineering handoff instruction (how to create a Paperclip issue from a design doc)
- [ ] Founding Engineer: add Vercel deploy verification to HEARTBEAT.md
- [ ] Japanese QA: add tweet-length content scoring guidance

### Future Consideration (After end-to-end pipeline validated)

- [ ] X/Twitter post publishing mechanism (requires CMO + n8n workflow or Make.com integration)
- [ ] Japanese QA coaching scenario review checklist (specialized rubric for roleplay/scenario language)
- [ ] CEO behavior for empty goals list and all-goals-achieved states

---

## Feature Prioritization Matrix

| Feature | Agent Value | Implementation Cost | Priority |
|---------|-------------|---------------------|----------|
| CEO progress summary API fix | HIGH | LOW (instruction edit) | P1 |
| Agent UUIDs in ROSTER.md | HIGH | LOW (data entry) | P1 |
| CoS issue description standard | HIGH | LOW (instruction edit) | P1 |
| Content Writer "how to start" instruction | HIGH | LOW (instruction edit) | P1 |
| Submit-for-QA handoff protocol | HIGH | LOW (convention) | P1 |
| QA blocked feedback to writer | HIGH | LOW (convention) | P1 |
| Git workflow for Engineer + Coaching Designer | HIGH | LOW (instruction edit) | P1 |
| Coaching Designer TypeScript interface docs | HIGH | LOW (doc addition) | P1 |
| QA: content/articles/ path in TOOLS.md | MEDIUM | LOW (one line) | P1 |
| CMO n8n workflow instructions | HIGH | MEDIUM (workflow setup) | P2 |
| CMO calendar file authority | MEDIUM | LOW (instruction edit) | P2 |
| Content Writer heartbeat output limit | MEDIUM | LOW (instruction edit) | P2 |
| Coaching Designer design-to-issue handoff | MEDIUM | LOW (instruction edit) | P2 |
| Founding Engineer Vercel verification | MEDIUM | LOW (instruction edit) | P2 |
| QA tweet scoring guidance | MEDIUM | LOW (rubric addition) | P2 |
| X/Twitter publish mechanism | HIGH | HIGH (API/workflow) | P3 |
| QA coaching scenario rubric | LOW | MEDIUM | P3 |
| CEO empty-goals fallback | LOW | LOW | P3 |

**Priority key:**
- P1: Agent cannot function without this (instruction gaps, broken behaviors)
- P2: Agent functions but produces lower quality output or has fragile edge cases
- P3: Nice-to-have, deferred until P1/P2 are validated

---

## Cross-Agent Patterns

Three gaps affect multiple agents and should be addressed as unified fixes:

### 1. Pipeline Stage Conventions
No standard for "this issue is waiting for QA", "this content is approved", "this task needs engineering". All agents would benefit from a shared vocabulary for pipeline stages, implemented as a HEARTBEAT.md convention (not a platform feature).

Suggested convention (instruction-only, no platform changes):
- Content Writer tags issues with `[DRAFT-READY]` in a comment when submitting for QA
- CoS creates a separate QA issue assigned to Japanese QA when a content draft is ready
- Japanese QA updates the original content issue with `[QA-APPROVED]` or `[QA-BLOCKED: reason]`

### 2. Agent UUID Registry
ROSTER.md lists 7 agents by role but no UUIDs. CoS and CEO need UUIDs for API calls. UUIDs are available in the Paperclip DB and can be retrieved via GET /api/companies/{id}/agents. ROSTER.md should include them or HEARTBEAT.md should tell agents to fetch them on first run and cache in a local file.

### 3. Git Commit Protocol
Two agents (Founding Engineer, Coaching Designer) write code files but have no commit instructions. Both should follow the same protocol: commit to the current working branch (not create new branches), write descriptive commit messages, push after each working session. This should be a shared `agents/GIT.md` referenced from both TOOLS.md files.

---

## Sources

- Direct analysis of all 7 agent instruction files in `/Users/jasoneveraert/Projects/renai/agents/`
- Direct analysis of domain assets: brand-guidelines.md, qa-japanese-llm-patterns.md, glossary.md, editorial-calendar.md, seo-keywords.md
- Direct analysis of publish script: `scripts/publish-note.py`
- Direct analysis of coaching engine: `src/lib/coaching.ts`
- PROJECT.md known issues section: "Content Writer gets no_progress when assigned work", "CEO progress summary posts as text"
- Coaching Designer `onboarding-flow.md` (design artifact not yet in code)

---

*Feature research for: RenAI agent domain capabilities (what each of 7 agents needs to execute autonomous work)*
*Researched: 2026-03-23*
