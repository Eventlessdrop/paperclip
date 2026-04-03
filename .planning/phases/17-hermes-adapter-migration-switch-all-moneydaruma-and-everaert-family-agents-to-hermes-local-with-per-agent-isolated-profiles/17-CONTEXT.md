# Phase 17: Hermes Adapter Migration -- Context

**Gathered:** 2026-04-03
**Status:** Ready for planning

<domain>
## Phase Boundary

Switch all non-terminated MoneyDaruma and all Everaert Family agents from lmstudio_direct/codex_local to hermes_local with per-agent isolated Hermes profiles. This gives every agent self-improvement capabilities (memory, skills, session history) via the Hermes CLI framework, while using Qwen3.5-27B through LM Studio at zero API cost.

**Scope: 18 agents total (down from 24 -- 6 terminated MoneyDaruma agents excluded)**

</domain>

<decisions>
## Implementation Decisions

### Agent Scope
- **D-01:** Skip terminated MoneyDaruma agents (Brand Creative Lead, Editorial Lead, Growth Lead, LinkedIn Manager, Newsletter Editor, X Threads Manager). They can be migrated if reactivated later.
- **D-02:** Include all 3 Everaert Family agents: CEO (fix missing HERMES_HOME), ExecutiveAssistant, FamilyAssistant. All switch to hermes_local with Qwen3.5-27B.
- **D-03:** Total scope: 15 MoneyDaruma (paused) + 3 Everaert Family (1 fix + 2 new) = 18 agents

### SOUL.md Authoring
- **D-04:** Full 6-section SOUL.md for every agent (~30 lines each), matching RenAI's structure: Identity, Personality, Company Context, Security, Self-Improvement, Working Style
- **D-05:** 4 existing MoneyDaruma SOUL.md files (mon-ceo, mon-cl, mon-cmo, mon-scl) should be reviewed and updated for consistency with the template
- **D-06:** Each SOUL.md must be role-appropriate -- a CFO's personality and working style differ from a Frontend Engineer's

### Profile Structure
- **D-07:** Scaffold from RenAI template: config.yaml + .env + directory structure (memories/, sessions/, skills/, etc.)
- **D-08:** All profiles share the same config.yaml (qwen3.5-27b, "Local (localhost:1234)" provider, persistent_shell: true, max_turns: 150)
- **D-09:** All profiles share the same .env (OPENAI_API_KEY=placeholder, HERMES_STREAM_READ_TIMEOUT=300, HERMES_MAX_ITERATIONS=150)

### Profile Naming Convention
- **D-10:** MoneyDaruma: `mon-{abbreviated-role}` (e.g., mon-ceo, mon-cfo, mon-be, mon-fe, mon-des, mon-pm, mon-qa, mon-csl)
- **D-11:** Everaert Family: `ev-{abbreviated-role}` (e.g., ev-ceo, ev-ea, ev-fa)
- **D-12:** 4 existing MoneyDaruma profiles already use this pattern (mon-ceo, mon-cl, mon-cmo, mon-scl) -- keep as-is

### DB Update Strategy
- **D-13:** Claude's Discretion -- use Paperclip API PATCH (safest, respects hooks) rather than direct SQL. The adapterConfig PATCH requires GET-merge-PATCH pattern per CLAUDE.md gotcha.

### Agent Inventory (18 agents)

**Everaert Family (3):**
| Agent | Current Adapter | Status | Profile Slug | Profile Exists |
|-------|----------------|--------|-------------|---------------|
| CEO | hermes_local (broken) | paused | ev-ceo | No |
| ExecutiveAssistant | codex_local | paused | ev-ea | No |
| FamilyAssistant | codex_local | paused | ev-fa | No |

**MoneyDaruma -- paused, need migration (15):**
| Agent | Current Adapter | Profile Slug | Profile Exists |
|-------|----------------|-------------|---------------|
| CEO | lmstudio_direct | mon-ceo | Yes |
| CMO | lmstudio_direct | mon-cmo | Yes |
| Content Lead | lmstudio_direct | mon-cl | Yes |
| Social Community Lead | lmstudio_direct | mon-scl | Yes |
| CFO | lmstudio_direct | mon-cfo | No |
| Backend Engineer | lmstudio_direct | mon-be | No |
| Customer Service Lead | lmstudio_direct | mon-csl | No |
| Designer | lmstudio_direct | mon-des | No |
| Founding Engineer | lmstudio_direct | mon-fe | No |
| Frontend Engineer | lmstudio_direct | mon-fre | No |
| Product Manager | lmstudio_direct | mon-pm | No |
| QA Engineer | lmstudio_direct | mon-qa | No |

**Totals:** 4 profiles already exist, 14 new profiles needed, all 18 need DB updates

### Claude's Discretion
- DB update method (API PATCH vs direct SQL)
- Order of operations (profiles first vs DB updates first)
- Whether to batch SOUL.md writing or do one at a time
- Exact personality/working-style content per agent (must be role-appropriate)

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Hermes Integration (Phase 13+ session work)
- `.planning/quick/260402-emt-hermes-local-adapter-integration/SUMMARY.md` -- Full hermes_local integration summary
- `.planning/quick/260402-emt-hermes-local-adapter-integration/NEXT-SESSION-INVESTIGATION.md` -- Known issues

### RenAI Profile Template (working reference)
- `~/.hermes/profiles/ren-ceo/SOUL.md` -- Template SOUL.md (6 sections, ~30 lines)
- `~/.hermes/profiles/ren-ceo/config.yaml` -- Template config (qwen3.5-27b, Local provider)
- `~/.hermes/profiles/ren-ceo/.env` -- Template .env (placeholder key, 300s timeout)

### Existing MoneyDaruma Profiles
- `~/.hermes/profiles/mon-ceo/SOUL.md` -- Existing, needs review
- `~/.hermes/profiles/mon-cl/SOUL.md` -- Existing, needs review
- `~/.hermes/profiles/mon-cmo/SOUL.md` -- Existing, needs review
- `~/.hermes/profiles/mon-scl/SOUL.md` -- Existing, needs review

### Paperclip Gotchas
- `CLAUDE.md` -- "adapterConfig PATCH replaces entire object -- always fetch current config, merge changes, then PATCH the merged result"

</canonical_refs>

<code_context>
## Existing Code Insights

### Profile Scaffold Pattern
Each profile directory contains: `.env`, `config.yaml`, `SOUL.md`, `memories/`, `sessions/`, `skills/`, `skins/`, `cron/`, `logs/`, `plans/`, `workspace/`. The fastest scaffold method is `cp -r` from a template profile then overwrite SOUL.md.

### Paperclip API for Agent Updates
- GET `/api/companies/:companyId/agents` -- list agents
- GET `/api/agents/:id` -- get agent with adapterConfig
- PATCH `/api/agents/:id` -- update agent (must include full adapterConfig)
- adapterConfig shape: `{ model, provider, timeout, maxTurnsPerRun, env: { HERMES_HOME: { type: "plain", value: "..." } } }`

### Hermes Profile Isolation
- `HERMES_HOME` env var controls which profile Hermes CLI loads
- Each profile has isolated: SOUL.md, memories/, skills/, sessions/
- Shared: config.yaml points to same LM Studio instance, .env has same settings

</code_context>

<specifics>
## Specific Ideas

- Use `cp -r ~/.hermes/profiles/ren-ceo` as the scaffold template (proven working)
- Write a shell script that creates all 14 profiles in one go (mkdir + cp + overwrite SOUL.md)
- SOUL.md for each agent should reference the specific company context (MoneyDaruma = Japanese personal finance, Everaert Family = family operations)
- The 4 existing MoneyDaruma SOUL.md files are ~29 lines and already have Identity + Company Context -- just need Personality, Security, Self-Improvement, Working Style sections added

</specifics>

<deferred>
## Deferred Ideas

- Terminated MoneyDaruma agent migration (do when/if reactivated)
- Hermes "preparing terminal" performance investigation (separate from this migration)
- Ghost/zombie run prevention for hermes_local (separate investigation)

</deferred>

---

*Phase: 17-hermes-adapter-migration*
*Context gathered: 2026-04-03*
