# Phase 4: Foundation Fixes - Research

**Researched:** 2026-03-23
**Domain:** Agent instruction file editing (~/Projects/renai/agents/) + Paperclip API config (maxTurnsPerRun)
**Confidence:** HIGH -- all findings verified by direct file inspection and live API call

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**maxTurns increase**
- D-01: Increase maxTurnsPerRun from 25 to 50 for all 7 RenAI agents via Paperclip API
- D-02: With 128K context and Phase 1 loop protection (3 identical calls, 5 no-progress turns), 50 turns is safe -- workers need headroom for multi-step workflows
- D-03: Update via API: `PATCH /api/agents/{id}` with `adapterConfig.maxTurnsPerRun: 50`

**Structural cleanup (all 7 agents)**
- D-04: Remove "Mandatory First Actions" from all AGENTS.md -- the prompt builder already inlines HEARTBEAT.md, SOUL.md, TOOLS.md before execution. Telling agents to re-read these wastes 3 turns.
- D-05: Remove "read agents/COMPANY.md" from all TOOLS.md -- COMPANY.md is loaded by `loadPaperclipContext()` automatically
- D-06: Add "PHASE N COMPLETE" markers after each step in all HEARTBEAT.md files -- anchors the model's position and prevents re-reading completed steps
- D-07: Add a note to all AGENTS.md: "Your companion files (HEARTBEAT.md, SOUL.md, TOOLS.md) are pre-loaded into your context. Do NOT read them again."

**ROSTER.md UUID population**
- D-08: Populate ~/Projects/renai/agents/ROSTER.md with actual agent UUIDs from `GET /api/companies/{companyId}/agents`
- D-09: Include agent name, UUID, role, and capabilities so CEO/CoS can reference agents by ID in API calls
- D-10: Format as a lookup table that CEO/CoS can scan quickly

**CEO refinement**
- D-11: CEO HEARTBEAT.md Step 5 already fixed (search-based issue lookup for progress summary) -- verify it works on next run
- D-12: Add "PHASE N COMPLETE" markers to CEO HEARTBEAT.md after each of the 6 steps
- D-13: CEO overnight validation: 8+ hours with heartbeat routine triggering. Success = progress summaries posted as API comments, no stuck_loop or no_progress errors.

**CoS issue quality**
- D-14: CoS HEARTBEAT.md Step 4 must create issues with structured descriptions following a template (Context, Task, Acceptance Criteria, Reference Files, Parameters)
- D-15: CoS must include domain parameters relevant to the worker's role
- D-16: CoS Step 4 POST method fix already applied -- include explicit `-X POST` examples
- D-17: CoS overnight validation: creates well-formed issues for idle workers, no 409 conflicts, no no_progress errors

**Overnight validation criteria**
- D-18: CEO + CoS only for Phase 4 validation (workers are Phase 5-6)
- D-19: Duration: 8+ hours with heartbeat routines triggering on their schedule
- D-20: Pass criteria: CEO posts progress summaries as API comments, CoS creates at least 1 well-formed issue per run when idle workers exist, no stuck_loop/no_progress/timeout errors
- D-21: This is a checkpoint task -- requires manual heartbeat trigger and morning review

### Claude's Discretion

- Exact wording of the "companion files are pre-loaded" note in AGENTS.md
- ROSTER.md format (table vs list vs YAML)
- Whether to add a "## What You Do NOT Do" section to AGENTS.md for role boundaries
- Exact PHASE COMPLETE marker format (e.g. "--- PHASE 1 COMPLETE ---" vs "## PHASE 1 COMPLETE")

### Deferred Ideas (OUT OF SCOPE)

- Worker agent instruction enrichment (Content Writer, CMO, etc.) -- Phase 5
- Founding Engineer code workflow -- Phase 6
- Context compaction for very long heartbeat sessions -- future milestone
- CEO/CoS reunification evaluation -- deferred until overnight validation proves current split works
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| STRC-01 | Remove redundant "read HEARTBEAT.md/SOUL.md/TOOLS.md" from all AGENTS.md files | Confirmed: prompt-builder.ts pattern 3 always inlines these three files unconditionally. Removing the Mandatory First Actions block frees 3 tool call turns per heartbeat. |
| STRC-02 | Remove redundant "read COMPANY.md" from all TOOLS.md files | Confirmed: `loadPaperclipContext()` in prompt-builder.ts explicitly loads `agents/COMPANY.md` and `agents/ROSTER.md` into every system prompt under "Paperclip Platform Reference." |
| STRC-03 | Populate ROSTER.md with agent UUIDs so CEO/CoS can reference agents by ID | Live API confirms 7 agents. UUIDs obtained. Current ROSTER.md has names/roles but no UUIDs -- ID-based API calls cannot work without this data. |
| STRC-04 | Add "PHASE N COMPLETE" markers to all HEARTBEAT.md files for anti-loop anchoring | The Tool Usage Preamble (built into the adapter at line 269-273 of execute.ts) explicitly instructs: "After each phase of your heartbeat checklist, state 'PHASE N COMPLETE' before proceeding." No HEARTBEAT.md currently uses phase structure matching this instruction. |
| CEOR-01 | CEO Step 5 posts progress summary via API comment using search-based issue lookup | CEO HEARTBEAT.md Step 5 already has the correct `GET /api/companies/{companyId}/issues?q=Launch%20RenAI%20MVP&limit=1` pattern and `POST /api/issues/{issueId}/comments` instruction. Fix was applied in Phase 3; needs overnight validation to confirm. |
| CEOR-02 | CEO heartbeat validated for 8+ hour overnight run without errors | Requires manual trigger + morning review. CEO is currently in "error" status -- clear error state before overnight run. |
| COSD-01 | CoS creates issues with structured descriptions (context, acceptance criteria, expected output, file paths) | CoS HEARTBEAT.md Step 4 currently shows a bare `POST` with generic `{"title": "...", "description": "..."}`. No structured template. D-14 issue quality template must be embedded in the Step 4 instructions. |
| COSD-02 | CoS includes domain parameters in issue descriptions (topic, keyword, word count for content; file path for code) | Not present in current CoS HEARTBEAT.md. Must be added as part of the Step 4 template per D-14/D-15. |
| COSD-03 | CoS uses explicit POST/PATCH methods in all mutating API calls | CoS HEARTBEAT.md Step 4 already includes the note: "All API calls that create or modify data MUST use `-X POST` or `-X PATCH` with curl." Fix was applied in Phase 3. Verify text is still correct on current file read. |
| COSD-04 | CoS heartbeat validated -- creates at least one well-formed issue per run when idle workers exist | Requires manual trigger after D-14 template is applied. CoS is currently "idle" status -- can trigger immediately after instruction fix. |
</phase_requirements>

---

## Summary

Phase 4 is pure instruction file surgery and API config -- no Paperclip platform code changes. All 7 agent instruction files in `~/Projects/renai/agents/` need structural edits, two agents (CEO/CoS) need behavioral refinements, ROSTER.md needs UUID data, and all 7 agents need `maxTurnsPerRun` raised from the default 25 to 50 via `PATCH /api/agents/{id}`.

The prompt builder (`packages/adapters/lmstudio-direct/src/server/prompt-builder.ts`) already inlines HEARTBEAT.md, SOUL.md, TOOLS.md and loads COMPANY.md/ROSTER.md before any agent turn executes. This makes the "Mandatory First Actions" blocks in all current AGENTS.md files actively harmful -- they direct agents to waste 3 of their (currently 25) turns re-reading files they already have. At 50 turns these wasted reads become less painful, but removing them is still correct hygiene.

The critical Phase 4 deliverable is an 8+ hour overnight CEO+CoS run that terminates cleanly with progress summaries posted as API comments and well-formed issues created for idle workers. This is the foundation that Phase 5 (worker enablement) builds on.

**Primary recommendation:** Execute edits in this order: (1) ROSTER.md UUID population, (2) structural cleanup of all 7 AGENTS.md + TOOLS.md, (3) add PHASE markers to all 7 HEARTBEAT.md, (4) embed CoS Step 4 issue quality template, (5) update maxTurnsPerRun for all 7 agents via API, (6) trigger overnight validation.

---

## Standard Stack

### The Four-File Agent Instruction System

| File | Purpose | Target Size |
|------|---------|-------------|
| `AGENTS.md` | Entry point -- identity, safety rules, forbidden paths. Note that companion files are pre-loaded. | 30-50 lines |
| `HEARTBEAT.md` | Execution checklist -- numbered phases with PHASE N COMPLETE markers, one action per step | 60-120 lines |
| `SOUL.md` | Persona, voice, decision-making defaults | 30-60 lines |
| `TOOLS.md` | Available tools, correct invocations, comment format template | 30-50 lines |

### Prompt Builder Injection Order (HIGH confidence -- verified from source)

```
1. Tool Usage Preamble     -- anti-loop rules, JSON format, API route list (always injected, ~3K tokens)
2. AGENTS.md               -- role identity, safety rules
3. HEARTBEAT.md (inlined)  -- execution checklist
4. SOUL.md (inlined)       -- persona
5. TOOLS.md (inlined)      -- tool reference
6. Communication Style     -- platform default
7. Paperclip Platform Ref  -- API reference, types, ROSTER.md, COMPANY.md
8. Paperclip Environment   -- agent ID, company ID, run ID, API key
9. Workspace Context       -- cwd, branch
10. Wake Context            -- wake reason, task ID, approval ID
11. Agent Learnings         -- HOT/WARM/COLD memories
```

Files inlined at position 3-5 are ALWAYS included (Pattern 3 in prompt-builder.ts line 103-106), regardless of whether AGENTS.md explicitly references them. ROSTER.md and COMPANY.md are loaded at position 7 via `loadPaperclipContext()` lines 223-246.

### API for maxTurnsPerRun Updates (HIGH confidence -- verified from execute.ts line 209)

```bash
# Read current adapterConfig first (gotcha: PATCH replaces entire object)
curl -s "http://localhost:3100/api/agents/{id}" -H "Authorization: Bearer local-board"

# Then PATCH with merged config
curl -s -X PATCH "http://localhost:3100/api/agents/{id}" \
  -H "Authorization: Bearer local-board" \
  -H "Content-Type: application/json" \
  -d '{"adapterConfig": {...existingConfig, "maxTurnsPerRun": 50}}'
```

**Critical gotcha from CLAUDE.md:** `adapterConfig PATCH replaces entire object -- always fetch current config, merge changes, then PATCH the merged result.`

---

## Architecture Patterns

### AGENTS.md -- After Phase 4 Cleanup

**Remove:**
```markdown
## Mandatory First Actions

Every heartbeat, before doing anything else:

1. Read `agents/<role>/HEARTBEAT.md` and follow the checklist exactly.
2. Read `agents/<role>/SOUL.md` to ground your identity.
3. Read `agents/<role>/TOOLS.md` to know your available tools.

Do NOT skip these steps. Do NOT summarize them from memory. Read the files fresh every time.
```

**Replace with:**
```markdown
## Companion Files

HEARTBEAT.md, SOUL.md, and TOOLS.md are pre-loaded into this session by the platform.
Do NOT re-read them -- they are already fully available.
Follow HEARTBEAT.md as your execution checklist.
```

This change applies to all 7 AGENTS.md files.

### TOOLS.md -- Line to Remove (All Agents)

Each TOOLS.md currently contains a variant of one of these lines:
```
- Read `agents/COMPANY.md` for company-wide context and brand values.
- Read `agents/COMPANY.md` for company-wide context.
- Read `agents/COMPANY.md` for company-wide context and cultural principles.
```

Remove the line entirely. COMPANY.md is pre-loaded under "Paperclip Platform Reference."

### HEARTBEAT.md -- PHASE COMPLETE Marker Pattern

The Tool Usage Preamble (injected first in every system prompt) already contains this anti-loop rule:
> "After each phase of your heartbeat checklist, state 'PHASE N COMPLETE' before proceeding."

For this instruction to be actionable, HEARTBEAT.md must use numbered phase headings:

```markdown
## Phase 1: Identity

`GET /api/agents/me` -- confirm your id, companyId, role.

--- PHASE 1 COMPLETE ---

## Phase 2: ...
```

The exact marker format is Claude's discretion (D-07), but it must match or be compatible with the preamble's instruction. A simple `--- PHASE N COMPLETE ---` at the end of each phase block works well.

All 7 HEARTBEAT.md files need phase structure added. CEO (6 steps) and CoS (6 steps) are already structured as numbered Steps -- convert each Step header to "## Phase N:" and add the marker at the end.

### ROSTER.md -- After UUID Population

Current ROSTER.md has no UUIDs. Target format (Claude's discretion per D-10):

```markdown
# Agent Roster -- RenAI

| Agent | UUID | Role | Track | Reports To | Capabilities |
|-------|------|------|-------|-----------|--------------|
| CEO | b9ecf192-f621-4629-9778-286beeff532d | ceo | All | Board (Jason) | Strategic oversight, goal reviews, approvals, progress summaries |
| Chief of Staff | f022cc6f-1fd1-41e8-89a5-185a9b507615 | general | All | CEO | Operational coordination -- idle worker detection, task creation |
...
```

### CoS Issue Quality Template (COSD-01, COSD-02)

The following template must be embedded directly in CoS HEARTBEAT.md Step 4 (or Phase 4 after renaming):

```markdown
Description format for new issues:

## Context
[What goal this serves, why this work matters]

## Task
[Specific work to be done -- be concrete, not vague]

## Acceptance Criteria
- [What "done" looks like, measurable]

## Reference Files
- [Relevant files the worker should read before starting]

## Parameters
- Topic: [for content tasks]
- Target keyword: [for SEO content tasks]
- Word count: [for article tasks]
- File path: [for code tasks]
```

Domain parameters to include per agent role:
- **Content Writer:** Topic, target keyword, word count, linked editorial calendar entry
- **Founding Engineer:** Component name, file path, whether to run build after change
- **CMO:** Keyword cluster, channel (X/Twitter vs Note.com), target metric
- **Japanese QA:** Content file path, content type, original writer agent ID
- **Coaching Designer:** Scenario slot (1-5), scenario theme, reference file paths

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| maxTurnsPerRun config | Custom config migration script | `PATCH /api/agents/{id}` with merged adapterConfig | Simple REST call; one per agent, no script needed |
| Loop prevention | More complex instruction text | Trust existing loop detector in execute.ts | FINGERPRINT_LOOP_THRESHOLD=3 and NO_PROGRESS_THRESHOLD=5 already in prod (Phase 1) |
| Context budget enforcement | Instructions to "keep responses short" | Trust checkContextBudget() in adapter | Hard abort at 85% of maxContextTokens already in execute.ts |
| Agent UUID lookup | Hardcoding UUIDs from memory | `GET /api/companies/0d95d5f0-4ccf-4d8f-bb92-2c409a20f264/agents` | Always get from live API to avoid stale data |
| PHASE COMPLETE detection | Custom parsing in adapter | Plain text marker in HEARTBEAT.md | Adapter's anti-loop rules already trigger on model text containing "PHASE N COMPLETE" |

---

## Runtime State Inventory

This is a file-edit and config-patch phase, not a rename/refactor phase. No runtime state migration required. The relevant inventory categories are checked below.

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | Agent learnings in postgres -- not affected by instruction file edits | None |
| Live service config | Paperclip adapterConfig for 7 agents -- maxTurnsPerRun currently NOT SET (defaults to 25 in execute.ts line 209) | PATCH all 7 agents via API |
| OS-registered state | Agent heartbeat schedules in Paperclip DB -- not affected | None |
| Secrets/env vars | PAPERCLIP_API_KEY injected at runtime -- not affected by instruction edits | None |
| Build artifacts | None -- ~/Projects/renai is not a compiled project (Next.js, but agent instruction files are plain markdown) | None |

---

## Common Pitfalls

### Pitfall 1: adapterConfig PATCH Replaces Entire Object

**What goes wrong:** `PATCH /api/agents/{id}` with `{"adapterConfig": {"maxTurnsPerRun": 50}}` silently drops ALL other adapterConfig fields (model, baseUrl, instructionsFilePath, cwd, temperature, etc.). The agent then runs with a blank config and produces no output.

**Why it happens:** The Paperclip API merges at the top level but replaces nested objects. This is documented in CLAUDE.md as a known gotcha.

**How to avoid:** Always GET the current adapterConfig, add `maxTurnsPerRun: 50` to the existing object, then PATCH the full merged result.

**Verification:** After patching, GET the agent and confirm all existing fields are still present.

### Pitfall 2: CEO and Content Writer Are in "Error" Status

**What goes wrong:** Running an 8+ hour overnight validation on agents in "error" or "backoff" status will either fail immediately or run with degraded behavior.

**Why it happens:** CEO and Content Writer are currently in error status (confirmed via live API). Founding Engineer is in "backoff" status.

**How to avoid:** Before triggering the overnight run, clear error status on CEO and CoS. The Paperclip UI can reset agent status. Verify both are "idle" before scheduling the overnight trigger.

**Status at research time:**
- CEO: error
- Chief of Staff: idle
- CMO: idle
- Japanese QA: error
- Content Writer: error
- Founding Engineer: backoff
- Coaching Designer: idle

### Pitfall 3: ROSTER.md COMPANY.md Line Is in TOOLS.md, Not AGENTS.md for Some Agents

**What goes wrong:** The cleanup task "remove COMPANY.md reference from all TOOLS.md" may be executed on AGENTS.md (where the line doesn't appear) instead of TOOLS.md (where it does appear).

**Why it happens:** The decision document (D-05) says "TOOLS.md" but the description says "AGENTS.md". Every TOOLS.md for every agent has a variant of "Read `agents/COMPANY.md`". Every AGENTS.md does NOT have this line -- it's a References section item pointing to COMPANY.md, not an instruction to read it.

**How to avoid:** Specifically target the "Read `agents/COMPANY.md`" instruction line in each TOOLS.md, not any AGENTS.md references section. The References section in AGENTS.md (listing COMPANY.md, ROSTER.md) is informational and can remain.

### Pitfall 4: CoS AGENTS.md Uses @ Syntax (Not Mandatory First Actions Block)

**What goes wrong:** The CoS AGENTS.md is structured differently from all other agents. It starts with `@HEARTBEAT.md`, `@SOUL.md`, `@TOOLS.md`, `@../COMPANY.md`, `@../ROSTER.md` syntax (lines 1-5) instead of a Mandatory First Actions prose block. If the cleanup task just looks for the prose block, it will miss the CoS file.

**Why it happens:** The CoS was configured with the @ reference syntax rather than the prose instruction syntax used by all 6 other agents.

**How to avoid:** The CoS AGENTS.md cleanup task must handle this syntax differently. The prompt builder already handles `@FILENAME.md` patterns -- they don't cause redundant reads the same way prose instructions do (the model doesn't interpret @ lines as tool calls). The cleanup for CoS is to add the "companion files are pre-loaded" note without removing the @ lines (or to remove @ lines entirely since the builder handles them via Pattern 3 unconditionally).

### Pitfall 5: CMO TOOLS.md Has ROSTER.md Reference Too

**What goes wrong:** CMO TOOLS.md has `- Read agents/ROSTER.md for the full agent roster.` in addition to the COMPANY.md line. This needs to be removed as well (ROSTER.md is also pre-loaded by `loadPaperclipContext()`).

**Why it happens:** CMO TOOLS.md was configured to include both references. Only CMO has the ROSTER.md line in TOOLS.md; other agents don't.

**How to avoid:** When editing CMO TOOLS.md, remove both lines (COMPANY.md and ROSTER.md).

---

## Code Examples

Verified patterns from direct codebase inspection:

### maxTurnsPerRun PATCH (Safe Pattern)

```bash
# Step 1: GET current config
CURRENT=$(curl -s "http://localhost:3100/api/agents/{AGENT_UUID}" \
  -H "Authorization: Bearer local-board")

# Step 2: Extract adapterConfig and merge (jq example)
NEW_CONFIG=$(echo "$CURRENT" | jq '.adapterConfig + {"maxTurnsPerRun": 50}')

# Step 3: PATCH with merged config
curl -s -X PATCH "http://localhost:3100/api/agents/{AGENT_UUID}" \
  -H "Authorization: Bearer local-board" \
  -H "Content-Type: application/json" \
  -d "{\"adapterConfig\": $NEW_CONFIG}"
```

### All 7 Agent UUIDs (from live API, 2026-03-23)

| Agent | UUID | Current Status | maxTurnsPerRun |
|-------|------|----------------|----------------|
| CEO | b9ecf192-f621-4629-9778-286beeff532d | error | NOT SET (defaults to 25) |
| Chief of Staff | f022cc6f-1fd1-41e8-89a5-185a9b507615 | idle | NOT SET (defaults to 25) |
| CMO | ccaa8135-ae46-435f-bac3-3ba02191c3cf | idle | NOT SET (defaults to 25) |
| Japanese QA | 39405f69-96be-4bc2-b214-e4718f42238d | error | NOT SET (defaults to 25) |
| Founding Engineer | 7fb8f0be-94eb-4fa2-a92c-bd97f333f69a | backoff | NOT SET (defaults to 25) |
| Coaching Designer | d1e0736f-535b-4680-97d7-58a7bf0f6be3 | idle | NOT SET (defaults to 25) |
| Content Writer | 6778e2d2-824c-43e1-b503-a8b74b432fac | error | NOT SET (defaults to 25) |

Company ID (RenAI): `0d95d5f0-4ccf-4d8f-bb92-2c409a20f264`

### prompt-builder.ts Pattern 3 (Why TOOLS.md COMPANY.md Line Is Waste)

Source: `packages/adapters/lmstudio-direct/src/server/prompt-builder.ts` lines 223-246

```typescript
// loadPaperclipContext() -- always called for every agent run
const files = [
  "docs/paperclip-agent-api-reference.md",
  "docs/paperclip-agent-types.md",
  "agents/ROSTER.md",     // <-- ROSTER.md always loaded
  "agents/COMPANY.md",    // <-- COMPANY.md always loaded
];
```

And from `resolveAndInlineCompanionFiles()` lines 103-106:

```typescript
// Pattern 3: always include standard companion files if they exist
for (const standard of ["HEARTBEAT.md", "SOUL.md", "TOOLS.md"]) {
  referencedFiles.add(standard);  // <-- all three always inlined
}
```

The inlined files are presented to the model with a header:
```
# Referenced Agent Files (ALREADY INLINED)
The following files are included here for your reference.
Do NOT read these files again with read_file -- they are already fully loaded below.
```

This header already exists in the prompt. The "Mandatory First Actions" block in AGENTS.md directly contradicts this platform-level instruction.

### CoS AGENTS.md Current Structure (Special Case)

Source: `/Users/jasoneveraert/Projects/renai/agents/chief-of-staff/AGENTS.md` lines 1-5

```markdown
@HEARTBEAT.md
@SOUL.md
@TOOLS.md
@../COMPANY.md
@../ROSTER.md
```

This @ syntax is handled by the prompt builder as reference patterns (Pattern 2). The @ lines themselves do not create tool calls -- they are resolved at prompt build time. However, they duplicate the unconditional Pattern 3 inlining. The safe cleanup: keep the file structure as-is and just add the "pre-loaded" note. The redundancy is harmless (files show up in context once due to deduplication in the `referencedFiles` Set).

### CEO HEARTBEAT.md Step 5 (CEOR-01 -- Already Applied)

Current state in file shows the correct search-based approach:

```markdown
## Step 5: Progress Summary

Find the "Launch RenAI MVP" goal issue:
`GET /api/companies/{companyId}/issues?q=Launch%20RenAI%20MVP&limit=1`

Post a comment on it summarizing:
...
Use `POST /api/issues/{issueId}/comments` with `{"body": "your markdown summary"}` and include `X-Paperclip-Run-Id` header.
```

This is the correct fix. Overnight validation (CEOR-02) is the only remaining work.

---

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|------------------|--------|
| Agents told to re-read companion files every heartbeat | Platform pre-inlines companion files; agents warned not to re-read | 3 wasted turns per heartbeat saved |
| No phase anchoring in HEARTBEAT.md | PHASE N COMPLETE markers align with adapter's Tool Usage Preamble anti-loop rule | Model can cleanly advance through checklist without revisiting completed phases |
| ROSTER.md has role names only | ROSTER.md will have UUIDs -- CEO/CoS can build API calls without GET /agents lookup | Saves 1 API call per heartbeat where delegation decisions are made |
| maxTurnsPerRun default 25 | 50 | Workers have sufficient budget for multi-step workflows (checkout + reads + write + post comment = easily 8-12 turns) |

---

## Open Questions

1. **CEO error status root cause**
   - What we know: CEO is in "error" status as of 2026-03-23. Phase 3 applied Step 5 fix.
   - What's unclear: Whether the error is from the Step 5 fix run or a pre-existing error. The error may be stale.
   - Recommendation: Check heartbeat run logs for CEO's last run before triggering overnight. Clear error status via Paperclip UI regardless of root cause.

2. **CoS @ syntax vs prose cleanup**
   - What we know: CoS AGENTS.md uses @ reference lines (lines 1-5) instead of a Mandatory First Actions prose block. The prompt builder handles both.
   - What's unclear: Whether the @ lines should be removed or kept. Keeping them is harmless (deduplication via Set in prompt-builder). Removing them is also safe (Pattern 3 always inlines the files).
   - Recommendation: Keep the @ lines as they are. Only add the "companion files are pre-loaded" note. Don't introduce risk by changing syntax that works.

3. **Overnight trigger mechanism**
   - What we know: D-21 says "requires manual heartbeat trigger." The CLI supports `pnpm paperclipai heartbeat run`.
   - What's unclear: Whether the heartbeat schedule (CEO interval unknown, CoS interval = no heartbeat config visible) will auto-trigger over 8 hours, or whether manual trigger is needed for each run.
   - Recommendation: Confirm CEO and CoS heartbeat schedules are active before the overnight run. If runtimeConfig.heartbeat is not set, they won't auto-trigger -- Jason will need to set up schedules or manually trigger.

---

## Validation Architecture

> Skipped: `workflow.nyquist_validation` is explicitly `false` in `.planning/config.json`.

---

## Sources

### Primary (HIGH confidence)

- Direct file inspection: `packages/adapters/lmstudio-direct/src/server/prompt-builder.ts` (2026-03-23) -- prompt assembly order, Pattern 3 always-inline, loadPaperclipContext always-load
- Direct file inspection: `packages/adapters/lmstudio-direct/src/server/execute.ts` (2026-03-23) -- maxTurnsPerRun default=25 (line 209), loop detection thresholds
- Direct file inspection: all 7 agent instruction files in `~/Projects/renai/agents/` (2026-03-23) -- current state of Mandatory First Actions blocks and COMPANY.md lines
- Live API: `GET /api/companies/0d95d5f0-4ccf-4d8f-bb92-2c409a20f264/agents` (2026-03-23) -- all 7 UUIDs, current status, current adapterConfig
- `.planning/research/ARCHITECTURE.md` (2026-03-23) -- prompt builder analysis, redundant reads finding
- `.planning/research/PITFALLS.md` (2026-03-23) -- agent failure modes including CoS thin issue descriptions
- `.planning/research/STACK.md` (2026-03-23) -- PHASE COMPLETE pattern, Qwen3 behavior

### Secondary (MEDIUM confidence)

- `CLAUDE.md` gotcha section -- adapterConfig PATCH replaces entire object (verified by API inspection)

---

## Metadata

**Confidence breakdown:**
- Standard stack (four-file system, prompt injection order): HIGH -- verified from source code
- Architecture (cleanup patterns, PHASE COMPLETE format): HIGH -- verified against prompt builder behavior and existing instruction files
- Pitfalls (adapterConfig replace, @ syntax, CMO ROSTER.md line, agent error states): HIGH -- verified by direct file and API inspection
- Overnight validation pass criteria: MEDIUM -- criteria are clear but execution outcome depends on model behavior at runtime

**Research date:** 2026-03-23
**Valid until:** 2026-04-23 (instruction files and API structure are stable; agent UUIDs are permanent)
