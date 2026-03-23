# Phase 6: Code Pipeline + End-to-End Validation - Research

**Researched:** 2026-03-23
**Domain:** Agent instruction file enrichment (Founding Engineer + Coaching Designer) + overnight multi-agent validation
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Founding Engineer workflow
- **D-01:** Founding Engineer works in ~/Projects/renai/src/ (Next.js 15 app with app router)
- **D-02:** After any code change, MUST run `pnpm build` as a hard verification gate -- paste exit code in issue comment as evidence
- **D-03:** After verified changes, commit with descriptive message using `run_command` with `git add` + `git commit`
- **D-04:** Run `pnpm test` when test files exist for modified components
- **D-05:** HEARTBEAT.md Phase 3 needs concrete steps: read issue -> checkout -> read relevant source files -> make changes -> build -> test -> commit -> comment with evidence -> update status

#### Coaching Designer workflow
- **D-06:** Coaching Designer creates conversation flow files as TypeScript interfaces at `src/lib/coaching/scenarios/`
- **D-07:** References `~/Projects/renai/agents/coaching-designer/onboarding-flow.md` for scenario structure
- **D-08:** Submits design artifacts by creating issues for Founding Engineer (not committing code directly)
- **D-09:** HEARTBEAT.md Phase 3 needs steps: read issue -> checkout -> design scenario -> write TypeScript file -> create Founding Engineer issue for implementation review -> comment -> update status

#### End-to-end overnight validation
- **D-10:** Full 7-agent overnight run (8+ hours) with all agents active
- **D-11:** Pass criteria:
  - CEO posts progress summaries as API comments
  - CoS creates well-formed issues for idle workers
  - CMO creates Content Writer issues from editorial calendar
  - Content Writer drafts at least one article
  - Japanese QA reviews and publishes to Note.com (or rejects with feedback)
  - Founding Engineer executes at least one code task with build verification
  - Morning review shows real activity across agents
- **D-12:** This is a checkpoint task -- requires manual trigger and morning review
- **D-13:** If any agent fails, document the failure mode for future iteration

### Claude's Discretion
- Exact git commit message format for Founding Engineer
- Whether Coaching Designer TypeScript files need to compile (run tsc check)
- How to handle merge conflicts if Founding Engineer and other agents commit to the same repo
- Whether to run overnight validation with all agents from the start or staged (CEO/CoS first, then workers)

### Deferred Ideas (OUT OF SCOPE)
- Vercel deployment pipeline for Founding Engineer
- Automated testing infrastructure (currently manual pnpm test)
- LINE bot integration testing
- X/Twitter publishing via n8n
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| FENG-01 | Founding Engineer reads and modifies files in ~/Projects/renai/src/ using write_file and run_command tools | Phase 3 HEARTBEAT.md enrichment: concrete step sequence covering read -> modify -> verify |
| FENG-02 | Founding Engineer runs `pnpm build` after every code change as a hard verification gate | `pnpm build` confirmed working (exits clean, no errors); HEARTBEAT.md must mandate exit code paste in comment |
| FENG-03 | Founding Engineer commits changes with descriptive messages using git via run_command | Git is in the workspace path; TOOLS.md already references run_command; HEARTBEAT.md Phase 3 must add explicit `git add` + `git commit` step |
| FENG-04 | Founding Engineer runs `pnpm test` when test files exist for modified components | `pnpm test` runs vitest; 8 tests currently fail with path-alias errors (not blocking for Phase 6); HEARTBEAT.md should instruct: run test only for modified component's test file, not full suite |
| CDES-01 | Coaching Designer creates conversation flow files as TypeScript interfaces at explicit paths | `src/lib/coaching/scenarios/` directory does not exist yet -- must be created; Scenario interface already defined in coaching.ts (id, titleJa, titleEn, descriptionJa, context, difficulty, category) |
| CDES-02 | Coaching Designer references onboarding-flow.md for scenario structure | onboarding-flow.md is in agents/coaching-designer/; references 5 scenario categories, san-dan-ronbo pattern, timing rules; HEARTBEAT.md must add explicit read step |
| CDES-03 | Coaching Designer submits design artifacts for review by creating issues for Founding Engineer | Cross-agent delegation via Paperclip API; HEARTBEAT.md must add issue creation step with correct assigneeAgentId (7fb8f0be-94eb-4fa2-a92c-bd97f333f69a from ROSTER.md) |
| E2EV-01 | Full overnight run (8+ hours): CoS assigns work, workers execute, QA reviews content | All 7 agents must be active; serial execution (globalMaxConcurrentRuns=1) prevents merge conflicts; validation is manual trigger + morning review |
| E2EV-02 | At least one article passes through the complete pipeline (Content Writer draft -> QA review -> approval) | Phase 5.5 hardened the content pipeline; E2EV-02 depends on 5.5 being complete; Note.com credentials must be configured |
| E2EV-03 | Morning review page shows meaningful activity (not just no_work completions) | Morning review is a manual check of Paperclip issues dashboard + git log in renai; no automated tooling needed |
</phase_requirements>

---

## Summary

Phase 6 has three discrete workstreams: enriching the Founding Engineer HEARTBEAT.md with a concrete code execution workflow, enriching the Coaching Designer HEARTBEAT.md with a concrete scenario design workflow (including cross-agent delegation), and running the full 7-agent overnight validation.

The two instruction file updates are pure HEARTBEAT.md edits -- no Paperclip platform code changes. The Founding Engineer currently has a minimal Phase 3 ("Work in /Projects/renai, run pnpm build") that lacks the step-by-step sequence needed for reliable autonomous execution. The Coaching Designer currently references `src/lib/coaching.ts` directly in TOOLS.md but D-06 moves scenario files to a new `src/lib/coaching/scenarios/` subdirectory and changes the output type from direct code edits to TypeScript file creation followed by a Founding Engineer issue.

The overnight validation is a manual checkpoint: trigger all agents, leave running 8+ hours, review morning results. Serial execution (globalMaxConcurrentRuns=1) is already configured -- this prevents merge conflicts and is the key insight that makes multi-agent code work safe.

**Primary recommendation:** Write three tasks in two waves: Wave 1 enriches both HEARTBEAT.md files; Wave 2 runs the overnight validation after confirming Wave 1 changes are live.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Next.js | 14.2.35 (package.json confirmed) | RenAI app framework | Existing codebase |
| TypeScript | ^5 | Type safety for coaching scenario files | Existing codebase |
| Vitest | ^4.1.0 | Test runner | Existing codebase |
| pnpm | installed at /opt/homebrew/bin/pnpm | Package manager + build/test runner | Existing codebase |

Note: package.json says `"next": "14.2.35"` -- not Next.js 15 as referenced in CONTEXT.md D-01. The app router is present (src/app/ exists). This discrepancy does not affect Phase 6 work.

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| git (via run_command) | system | Committing Founding Engineer changes | After every successful pnpm build |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `src/lib/coaching/scenarios/` new files | Edit existing coaching.ts directly | D-06 mandates separate files; new dir is cleaner for parallel scenario work |

---

## Architecture Patterns

### Founding Engineer Phase 3 -- Concrete Step Sequence

The current HEARTBEAT.md Phase 3 is skeletal. Based on D-05, the enriched sequence must be:

```
Phase 3: Checkout and Work

1. POST /api/issues/{id}/checkout -- never retry 409
2. GET issue details -- read title, description, Parameters section carefully
3. Read relevant source files using cat/read_file
   - For coaching work: src/lib/coaching.ts, src/lib/coaching/scenarios/ (if exists)
   - For route work: src/app/api/... or src/app/...
   - For component work: src/components/...
4. Make changes using write_file or targeted edits
5. Run: cd /Users/jasoneveraert/Projects/renai && pnpm build
   - If exit code 0: proceed
   - If exit code non-0: fix errors, repeat from step 5
6. Run: pnpm test (only if a .test.ts file exists for modified module)
   - Pass = proceed; Fail = create follow-up issue, proceed with current task
7. Run: git add {changed files} && git commit -m "{type}: {description}"
8. POST /api/issues/{id}/comments with evidence block
9. PATCH /api/issues/{id} to done (or blocked if stuck)
```

### Evidence Comment Format

Founding Engineer comments MUST include build evidence:

```
**Status:** done
**What changed:**
- Modified src/lib/coaching/scenarios/{slug}.ts -- added new scenario
- Created src/lib/coaching/scenarios/ directory

**Build verification:**
pnpm build exit code: 0
Commit: {hash} -- {message}

**Blockers:** none
**Next:** Ready for Founding Engineer implementation review
```

### Coaching Designer Phase 3 -- Concrete Step Sequence

Current Phase 3 says "Scenarios go in src/lib/coaching.ts" -- D-06/D-09 change this completely:

```
Phase 3: Checkout and Work

1. POST /api/issues/{id}/checkout -- never retry 409
2. GET issue details -- read the Parameters section for scenario slot, theme, reference files
3. Read onboarding-flow.md: cat ~/Projects/renai/agents/coaching-designer/onboarding-flow.md
4. Read existing scenarios for reference: cat ~/Projects/renai/src/lib/coaching.ts (Scenario interface)
5. Design the scenario following onboarding-flow.md principles:
   - san-dan-ronbo pattern (observation -> inference -> alternative)
   - Warm casual Japanese (だよ, ね, よね -- not formal)
   - Mobile-first (short messages)
   - No manipulation, no physical intimacy, no gender assumptions
6. Write TypeScript file to src/lib/coaching/scenarios/{scenario-slug}.ts
   - Export a const matching the Scenario interface from coaching.ts
7. Create a Founding Engineer issue for implementation review:
   POST /api/companies/{companyId}/issues
   assigneeAgentId: 7fb8f0be-94eb-4fa2-a92c-bd97f333f69a
   Title: "Integrate scenario: {scenario name}"
   Description follows CoS template structure (Context, Task, Acceptance Criteria, Reference Files, Parameters)
8. POST /api/issues/{id}/comments -- link to created FE issue
9. PATCH /api/issues/{id} to done
```

### TypeScript Scenario File Pattern

```typescript
// Source: existing Scenario interface in src/lib/coaching.ts (lines 160-168)
// File: src/lib/coaching/scenarios/{slug}.ts

import type { Scenario } from "@/lib/coaching";

export const scenario: Scenario = {
  id: "{slug}",
  titleJa: "{Japanese title}",
  titleEn: "{English title}",
  descriptionJa: "{Japanese description -- casual, one line}",
  context: "{System prompt injection -- describes the roleplay situation in Japanese}",
  difficulty: 2, // 1-5
  category: "dating", // dating | workplace | family | digital | conflict
};
```

Note: `src/lib/coaching/scenarios/` directory does not exist. Coaching Designer must create it. The Scenario interface is at `src/lib/coaching.ts` lines 160-168.

### Overnight Validation -- Agent Execution Order (Serial)

globalMaxConcurrentRuns=1 is already configured. This means agents run one at a time via Paperclip's heartbeat scheduler. No merge conflict handling is needed for code commits because no two agents will be in the renai repo simultaneously.

For an 8+ hour overnight run:
- All 7 agents should be active (not paused)
- Heartbeat intervals should be set to allow reasonable activity frequency
- No staged rollout is needed -- serial execution handles the ordering

Pass criteria (from D-11) should be verified against the Paperclip issues dashboard and git log:

```bash
# Morning review commands
cd /Users/jasoneveraert/projects/renai && git log --oneline --since="8 hours ago"
# Then check Paperclip UI or API for issue activity
```

### Directory Structure After Phase 6

```
src/lib/
├── coaching.ts              # Existing: SCENARIOS array, Scenario interface, COMPANION_PROMPT
├── coaching/
│   └── scenarios/           # NEW (created by Coaching Designer)
│       └── {slug}.ts        # TypeScript files per scenario
├── intent.ts
├── llm.ts
└── ...
```

### Anti-Patterns to Avoid

- **Coaching Designer modifying coaching.ts directly:** D-06 mandates separate files in scenarios/. The current TOOLS.md says "Edit coaching files directly in src/lib/coaching.ts" -- this line must be updated.
- **Founding Engineer committing without build verification:** pnpm build must run and exit 0 before any commit. Exit code must appear in the issue comment.
- **Coaching Designer running pnpm build for TypeScript files:** The scenario .ts files are type-only exports. `tsc --noEmit` via `pnpm typecheck` is the right check if compile verification is needed (Claude's Discretion). Using `pnpm build` for a design-only file is overkill but not harmful.
- **Using short agent IDs:** ROSTER.md UUIDs are canonical. Founding Engineer UUID is `7fb8f0be-94eb-4fa2-a92c-bd97f333f69a`. Coaching Designer UUID is `d1e0736f-535b-4680-97d7-58a7bf0f6be3`.
- **Coaching Designer creating issues via CoS:** Coaching Designer creates Founding Engineer issues directly -- not by asking CoS to do it.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Build verification | Custom lint/type scripts | `pnpm build` (runs next build with full tsc) | Already works, exit code 0 confirmed |
| Scenario validation | Custom schema checker | TypeScript type system via import | Compile-time safety on Scenario interface |
| Agent cross-delegation | Direct file writes to another agent's dir | Paperclip API issue creation (POST /api/companies/{id}/issues) | The established pattern for all agents |
| Merge conflict prevention | Lock files, coordination logic | globalMaxConcurrentRuns=1 (already set) | Serial execution is the architectural solution |

---

## Common Pitfalls

### Pitfall 1: pnpm test fails are pre-existing -- don't block Founding Engineer

**What goes wrong:** Founding Engineer runs `pnpm test` and sees 8 failures. It interprets this as its own fault and either blocks or spends turns debugging unrelated issues.
**Why it happens:** The vitest.config.ts lacks path alias configuration for `@/` imports. Tests in `src/test/` and root-level `test/` directories fail to resolve `@/lib/*` imports. This is a pre-existing infrastructure issue, not caused by agent code changes.
**How to avoid:** HEARTBEAT.md Phase 3 should instruct: "Run `pnpm test {specific-test-file}` only for files related to the modified component. If running the full suite, note that 8 unrelated tests currently fail -- this is pre-existing and not your fault. Focus only on tests for your changed modules."
**Warning signs:** Failures in `test/intent-follow.test.ts`, `test/profile.test.ts`, `test/rate-limit.test.ts`, `test/reply.test.ts`, `test/web-session.test.ts`, `test/intent-subscription.test.ts`, `src/lib/intent.test.ts`, `test/companion-mode.test.ts` are all path-alias failures, not logic failures.

### Pitfall 2: Coaching Designer writing to coaching.ts instead of scenarios/ subdirectory

**What goes wrong:** Coaching Designer's current TOOLS.md says "Edit coaching files directly in src/lib/coaching.ts". Following this instruction directly violates D-06.
**Why it happens:** TOOLS.md has not been updated to reflect the new scenario file pattern.
**How to avoid:** Update TOOLS.md to replace the old instruction with: "Create new scenario files at src/lib/coaching/scenarios/{slug}.ts. Do NOT modify src/lib/coaching.ts directly unless explicitly tasked."
**Warning signs:** Coaching Designer mentions "appending to SCENARIOS array" -- this is the old pattern.

### Pitfall 3: scenarios/ directory does not exist -- write_file will fail without mkdir

**What goes wrong:** Coaching Designer tries to write `src/lib/coaching/scenarios/new-scenario.ts` but the directory doesn't exist. write_file may fail or create the file at the wrong path.
**Why it happens:** Phase 6 creates this directory structure for the first time.
**How to avoid:** HEARTBEAT.md Phase 3 must include a mkdir step: `mkdir -p /Users/jasoneveraert/Projects/renai/src/lib/coaching/scenarios` before writing the first scenario file.
**Warning signs:** Any "file not found" or "no such directory" error when writing scenarios.

### Pitfall 4: Coaching Designer omitting Founding Engineer UUID when creating issues

**What goes wrong:** Coaching Designer creates issues without `assigneeAgentId` or uses a placeholder like "FE" instead of the UUID.
**Why it happens:** UUIDs are not visible in natural language conversation -- agents may not know them.
**How to avoid:** Embed the Founding Engineer UUID directly in HEARTBEAT.md Phase 3: "assigneeAgentId: 7fb8f0be-94eb-4fa2-a92c-bd97f333f69a (Founding Engineer, from ROSTER.md)"
**Warning signs:** Issues created without assigneeAgentId field, or CoS picks them up instead of FE.

### Pitfall 5: git commit before pnpm build succeeds

**What goes wrong:** Founding Engineer commits broken code (type errors) that blocks the codebase.
**Why it happens:** If HEARTBEAT.md steps are not strictly ordered, an agent may commit before verifying.
**How to avoid:** In HEARTBEAT.md, make the sequence explicit with numbered steps and a hard dependency: "Step 6 (commit) ONLY runs if Step 5 (build) exited with code 0."
**Warning signs:** Issue comment missing the build verification section.

### Pitfall 6: E2EV overnight run with unprepared agents

**What goes wrong:** The overnight run is triggered before Phase 6 HEARTBEAT.md updates are live. Agents execute their old (Phase 5.5) behavior.
**Why it happens:** HEARTBEAT.md changes are instruction file commits -- they take effect on the next heartbeat run.
**How to avoid:** Wave 1 (instruction file updates) must be complete and committed to the renai repo before Wave 2 (overnight run) is triggered. Include a pre-flight checklist in the overnight run task.
**Warning signs:** Founding Engineer runs during overnight but produces no git commits.

---

## Code Examples

### Founding Engineer: pnpm build + commit sequence

```bash
# Source: D-02, D-03, TOOLS.md (TOOLS.md confirms pnpm at /opt/homebrew/bin/pnpm)
cd /Users/jasoneveraert/Projects/renai
pnpm build
# capture exit code
echo "pnpm build exit code: $?"

# Only if exit code was 0:
git add src/lib/coaching/scenarios/new-scenario.ts
git commit -m "feat(coaching): add new scenario -- {scenario name}"
```

### Coaching Designer: create scenario file + issue

```typescript
// Source: Scenario interface at src/lib/coaching.ts:160-168
// File to write: src/lib/coaching/scenarios/{slug}.ts
import type { Scenario } from "@/lib/coaching";

export const scenario: Scenario = {
  id: "cafe-encounter-v2",
  titleJa: "{Japanese title}",
  titleEn: "{English title}",
  descriptionJa: "{one-line casual Japanese description}",
  context: "{roleplay context injected into system prompt, in Japanese}",
  difficulty: 2,
  category: "dating",
};
```

```bash
# Source: CoS HEARTBEAT.md issue creation pattern (established pattern)
# Create Founding Engineer issue after writing the file
curl -X POST "$PAPERCLIP_API_URL/api/companies/$PAPERCLIP_COMPANY_ID/issues" \
  -H "Content-Type: application/json" \
  -H "X-Paperclip-Run-Id: $PAPERCLIP_RUN_ID" \
  -d '{
    "title": "Integrate scenario: {scenario name}",
    "assigneeAgentId": "7fb8f0be-94eb-4fa2-a92c-bd97f333f69a",
    "goalId": "{active goal id}",
    "projectId": "{project id}",
    "status": "todo",
    "description": "## Context\nCoaching Designer has created a new scenario file.\n\n## Task\nReview src/lib/coaching/scenarios/{slug}.ts and integrate into SCENARIOS array in src/lib/coaching.ts.\n\n## Acceptance Criteria\n- Scenario appears in app\n- pnpm build exits 0\n\n## Reference Files\n- src/lib/coaching/scenarios/{slug}.ts\n- src/lib/coaching.ts\n\n## Parameters\nFile path: src/lib/coaching/scenarios/{slug}.ts"
  }'
```

### Morning review: verify overnight activity

```bash
# Source: git log on renai repo + Paperclip API
cd /Users/jasoneveraert/projects/renai
git log --oneline --since="8 hours ago"

# Check issue activity via API
curl "$PAPERCLIP_API_URL/api/companies/$PAPERCLIP_COMPANY_ID/issues?status=done&limit=20" \
  -H "Content-Type: application/json"
```

---

## Current State Inventory

This is a modification phase (enriching existing HEARTBEAT.md files). Relevant existing state:

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | ROSTER.md has all 7 UUIDs; HEARTBEAT.md files committed to renai git | Read before writing to get current content |
| Agent instruction files | FE HEARTBEAT.md: Phase 3 is skeletal (2 lines); CD HEARTBEAT.md: Phase 3 references coaching.ts directly (contradicts D-06) | Rewrite Phase 3 for both |
| Tool files | CD TOOLS.md: says "Edit coaching files directly in src/lib/coaching.ts" | Update to reference scenarios/ dir |
| Codebase state | `pnpm build` exits 0 (clean); `pnpm test` has 8 pre-existing failures (path alias vitest config); src/lib/coaching/scenarios/ does not exist | Note in FE HEARTBEAT.md; create dir in CD workflow |
| Git state in renai | 3 uncommitted changes (vitest.config.ts, package.json, .gitignore) | These are pre-existing; Founding Engineer should not commit these unless tasked |

---

## Architecture Decision: Coaching Designer TypeScript file compilation (Claude's Discretion)

**Question:** Should Coaching Designer run `pnpm typecheck` on scenario files before creating the FE issue?

**Recommendation:** Yes, run `pnpm typecheck` as a lightweight verification step. It runs `tsc --noEmit` which validates the Scenario interface match without a full Next.js build. This catches type errors before FE wastes a turn on a broken file.

**Command:** `cd /Users/jasoneveraert/Projects/renai && pnpm typecheck`

The `pnpm build` (Next.js build) is heavier -- reserve that for Founding Engineer after integration. Coaching Designer's typecheck adds confidence without requiring a full build environment.

---

## Architecture Decision: Git commit message format (Claude's Discretion)

**Recommendation:** Use conventional commits format: `{type}({scope}): {description}`

Types: `feat` (new scenario/feature), `fix` (bug fix), `refactor` (code restructure)
Scope: module or area changed (e.g., `coaching`, `webhook`, `scenarios`)

Examples:
- `feat(scenarios): add workplace-conflict scenario`
- `fix(webhook): handle empty message body`

This matches the recent commit history in renai (see: `feat(05.5-02): ...`).

---

## Architecture Decision: Merge conflict handling (Claude's Discretion)

**Finding:** globalMaxConcurrentRuns=1 means agents execute serially. The CONTEXT.md Specifics section confirms this. No two agents will be writing to the renai repo simultaneously.

**Recommendation:** No merge conflict handling needed. The serial execution architecture eliminates the race condition entirely. Document this in the HEARTBEAT.md as: "Serial execution (one agent at a time) prevents conflicts. Do not add merge conflict resolution logic."

---

## Architecture Decision: Staged vs. all-at-once overnight validation (Claude's Discretion)

**Recommendation:** Run all agents from the start (not staged). Rationale:
1. Serial execution (globalMaxConcurrentRuns=1) already prevents interference
2. Staging adds coordination overhead and delays the overnight window
3. If CoS runs and Founding Engineer is not yet active, CoS may assign FE work that never gets picked up -- creating abandoned issues
4. The pass criteria (D-11) require all 7 agents to show activity; partial staging risks a short night window

Pre-flight check before triggering: confirm all 7 agents are in `idle` status (not `paused` or `error`).

---

## Open Questions

1. **REN agent statuses -- two are in `error`**
   - What we know: CLAUDE.md says "REN: 6 (4 idle, 2 error)". Agents in `error` status do not run heartbeats.
   - What's unclear: Which two agents are in error? If Founding Engineer or Coaching Designer are in error, Phase 6 cannot proceed.
   - Recommendation: Pre-flight task should include `GET /api/companies/{companyId}/agents` to check all statuses and repair any `error` agents before the overnight run.

2. **Note.com credentials for E2EV-02**
   - What we know: Phase 5.5 CONTEXT.md says NOTE_USER_ID needs to be filled in by Jason. Phase 5.5 is marked complete in STATE.md.
   - What's unclear: Was NOTE_USER_ID actually configured as part of 5.5 execution, or was it left as a known gap?
   - Recommendation: Include a credential verification step in the overnight validation task: check that NOTE_EMAIL, NOTE_PASSWORD, NOTE_USER_ID are set in ~/Projects/renai/.env.local.

3. **goalId and projectId for Coaching Designer's FE issues**
   - What we know: All issues require goalId and projectId. The CoS HEARTBEAT.md always calls GET /api/goals first.
   - What's unclear: Coaching Designer HEARTBEAT.md doesn't currently include a goals lookup step.
   - Recommendation: Add a goals lookup to Coaching Designer Phase 3: `GET /api/companies/{companyId}/goals` to find the active Track A goal before creating the FE issue.

---

## Sources

### Primary (HIGH confidence)
- Direct file reads: `/Users/jasoneveraert/projects/renai/agents/founding-engineer/HEARTBEAT.md` -- current Phase 3 content
- Direct file reads: `/Users/jasoneveraert/projects/renai/agents/coaching-designer/HEARTBEAT.md` -- current Phase 3 content and TOOLS.md mismatch with D-06
- Direct file reads: `/Users/jasoneveraert/projects/renai/agents/coaching-designer/onboarding-flow.md` -- scenario structure and san-dan-ronbo pattern
- Direct file reads: `/Users/jasoneveraert/projects/renai/src/lib/coaching.ts` (lines 160-168) -- Scenario interface definition
- Direct file reads: `/Users/jasoneveraert/projects/renai/package.json` -- confirmed Next.js 14.2.35, pnpm test = vitest run
- Direct file reads: `/Users/jasoneveraert/projects/renai/vitest.config.ts` -- confirmed no path alias config (explains test failures)
- Shell: `pnpm build` exit code 0 -- build is clean
- Shell: `pnpm test` output -- confirmed 8 pre-existing failures with path alias errors
- Shell: `ls src/lib/coaching/scenarios/` -- confirmed directory does not exist

### Secondary (MEDIUM confidence)
- `.planning/phases/06-code-pipeline-end-to-end-validation/6-CONTEXT.md` -- all decisions D-01 through D-13
- `/Users/jasoneveraert/projects/renai/agents/ROSTER.md` -- agent UUIDs verified

### Tertiary (LOW confidence)
- CLAUDE.md note that "REN: 6 (4 idle, 2 error)" -- snapshot may be stale; actual agent statuses should be verified via API at run time

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - confirmed via package.json and direct build/test runs
- Architecture: HIGH - existing patterns are well-established; new patterns follow established conventions
- Pitfalls: HIGH - pre-existing test failures and missing directory confirmed by direct investigation

**Research date:** 2026-03-23
**Valid until:** 2026-04-22 (stable -- instruction files only, no external dependencies)
