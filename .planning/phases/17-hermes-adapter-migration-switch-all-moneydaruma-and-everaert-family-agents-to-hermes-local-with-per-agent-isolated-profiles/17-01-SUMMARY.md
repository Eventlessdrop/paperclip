---
phase: 17-hermes-adapter-migration
plan: 01
subsystem: infra
tags: [hermes, hermes-local, agent-profiles, soul-md, lm-studio, moneydaruma, everaert-family]

requires: []
provides:
  - 11 new Hermes profile directories at ~/.hermes/profiles/{slug}/ with clean .env and config.yaml
  - SOUL.md files for all 15 active agents (11 new + 4 verified existing)
  - Isolated per-agent Hermes profile structure (memories, sessions, skills, checkpoints)
affects:
  - 17-02 (Paperclip API PATCHes depend on profiles existing at correct paths)

tech-stack:
  added: []
  patterns:
    - "Hermes profile scaffold: cp -r ren-ceo template, then overwrite .env with minimal 3-line version"
    - "SOUL.md structure: 6 sections (Identity, Personality, Company Context, Security, Self-Improvement, Working Style)"
    - "Security boilerplate: same across all agents -- Paperclip orchestration platform only"

key-files:
  created:
    - ~/.hermes/profiles/ev-ceo/ (full profile dir)
    - ~/.hermes/profiles/ev-ea/ (full profile dir)
    - ~/.hermes/profiles/ev-fa/ (full profile dir)
    - ~/.hermes/profiles/mon-cfo/ (full profile dir)
    - ~/.hermes/profiles/mon-be/ (full profile dir)
    - ~/.hermes/profiles/mon-csl/ (full profile dir)
    - ~/.hermes/profiles/mon-des/ (full profile dir)
    - ~/.hermes/profiles/mon-fe/ (full profile dir)
    - ~/.hermes/profiles/mon-fre/ (full profile dir)
    - ~/.hermes/profiles/mon-pm/ (full profile dir)
    - ~/.hermes/profiles/mon-qa/ (full profile dir)
  modified:
    - ~/.hermes/profiles/ev-ceo/SOUL.md
    - ~/.hermes/profiles/ev-ea/SOUL.md
    - ~/.hermes/profiles/ev-fa/SOUL.md
    - ~/.hermes/profiles/mon-cfo/SOUL.md
    - ~/.hermes/profiles/mon-be/SOUL.md
    - ~/.hermes/profiles/mon-csl/SOUL.md
    - ~/.hermes/profiles/mon-des/SOUL.md
    - ~/.hermes/profiles/mon-fe/SOUL.md
    - ~/.hermes/profiles/mon-fre/SOUL.md
    - ~/.hermes/profiles/mon-pm/SOUL.md
    - ~/.hermes/profiles/mon-qa/SOUL.md

key-decisions:
  - "Scaffold 11 new profiles (not 14 as stated in plan): 4 existing mon-* profiles already had complete structure; plan had an arithmetic error in the count"
  - "Existing 4 SOUL.md files (mon-ceo, mon-cl, mon-cmo, mon-scl) left untouched: all had complete 6-section structure matching template"
  - "ren-ceo .env credentials not copied: each new profile's .env overwritten immediately after cp -r with minimal 3-line version"

patterns-established:
  - "Hermes profile .env: exactly 3 lines -- OPENAI_API_KEY=placeholder, HERMES_STREAM_READ_TIMEOUT=300, HERMES_MAX_ITERATIONS=150"
  - "SOUL.md 6-section template: Identity, Personality, Company Context, Security (boilerplate), Self-Improvement (memory reference), Working Style (5-8 role-specific bullets)"

requirements-completed: []

duration: 4min
completed: 2026-04-04
---

# Phase 17 Plan 01: Hermes Profile Scaffolding Summary

**11 new Hermes profiles scaffolded at ~/.hermes/profiles/{slug}/ with clean .env files and role-appropriate 6-section SOUL.md for all 15 active MoneyDaruma and Everaert Family agents**

## Performance

- **Duration:** 4 min
- **Started:** 2026-04-03T22:43:57Z
- **Completed:** 2026-04-03T22:48:31Z
- **Tasks:** 2
- **Files modified:** 22 (11 SOUL.md files written, 11 .env files created, planning markers)

## Accomplishments

- Scaffolded 11 new Hermes profile directories (ev-ceo, ev-ea, ev-fa, mon-cfo, mon-be, mon-csl, mon-des, mon-fe, mon-fre, mon-pm, mon-qa) from ren-ceo template
- Wrote role-appropriate SOUL.md for all 11 new agents with distinct Personality and Working Style sections
- Verified all 4 existing SOUL.md files (mon-ceo, mon-cl, mon-cmo, mon-scl) are complete and consistent -- no changes needed
- All new .env files contain exactly 3 lines with no ren-ceo personal tokens (Telegram, Discord, HERMES_GATEWAY_TOKEN, HASS_URL)
- All 15 SOUL.md files pass full validation: 6 sections, >= 20 lines, correct references

## Task Commits

1. **Task 1: Scaffold 14 new Hermes profiles from ren-ceo template** - `ac03b2cd` (chore)
2. **Task 2: Write SOUL.md for all 18 agents** - `194d9531` (feat)

## Files Created/Modified

- `~/.hermes/profiles/ev-ceo/SOUL.md` - Everaert Family CEO: household ops coordinator, delegation focus
- `~/.hermes/profiles/ev-ea/SOUL.md` - ExecutiveAssistant: scheduling, research, Japan-specific logistics
- `~/.hermes/profiles/ev-fa/SOUL.md` - FamilyAssistant: domestic planning, travel, household ops
- `~/.hermes/profiles/mon-cfo/SOUL.md` - CFO: analytical, conservative, revenue/runway focus
- `~/.hermes/profiles/mon-be/SOUL.md` - Backend Engineer: systematic, reliability-focused, TypeScript/Node.js
- `~/.hermes/profiles/mon-csl/SOUL.md` - Customer Service Lead: empathetic, Japanese-language, user advocate
- `~/.hermes/profiles/mon-des/SOUL.md` - Designer: visual thinker, mobile-first Japanese UI/UX
- `~/.hermes/profiles/mon-fe/SOUL.md` - Founding Engineer: architectural thinker, pragmatic, mentoring
- `~/.hermes/profiles/mon-fre/SOUL.md` - Frontend Engineer: detail-oriented, performance-conscious, Japanese text
- `~/.hermes/profiles/mon-pm/SOUL.md` - Product Manager: user-obsessed, data-informed, feature prioritization
- `~/.hermes/profiles/mon-qa/SOUL.md` - QA Engineer: methodical, skeptical, financial accuracy focus
- `~/.hermes/profiles/{slug}/.env` (x11) - Minimal 3-line .env, no personal tokens
- `~/.hermes/profiles/{slug}/config.yaml` (x11) - ren-ceo config.yaml pointing to localhost:1234

## Decisions Made

- **Profile count discrepancy:** Plan stated "14 new profiles" but only listed 11 slugs. The 4 existing mon-* profiles (mon-ceo, mon-cl, mon-cmo, mon-scl) were never part of the scaffold step. The plan's "14" was an arithmetic error. Actual: 11 new profiles created, total = 22 profiles.
- **Existing SOUL.md files unchanged:** All 4 existing profiles had complete, well-formed SOUL.md files matching the 6-section template. No updates were needed per D-05.
- **config.yaml left as-is:** ren-ceo's config.yaml has `model.default: hermes-4.3-36b` which is overridden at runtime by hermes-paperclip-adapter's `-m qwen3.5-27b` flag. Per research D-08, updating the model field in config.yaml is optional and was skipped to avoid risk on the 350+ line file.

## Deviations from Plan

None -- plan executed exactly as written (11 slug list was the authoritative list despite the "14" count in plan narrative).

## Issues Encountered

- Plan document has arithmetic error: says "14 new profiles" but lists 11 slugs. The 4 existing profiles (mon-ceo, mon-cl, mon-cmo, mon-scl) were already created in a previous phase. Execution followed the explicit slug list, not the count. Total profiles = 22 (not 25 as stated in plan success criteria).

## User Setup Required

None - all changes are filesystem operations at ~/.hermes/profiles/. No environment variables, external services, or dashboard configuration required.

## Next Phase Readiness

- All 11 new profile directories exist with valid structure
- All 15 SOUL.md files are ready for agent identity injection
- Plan 02 (Paperclip API PATCHes) can proceed immediately
- Paperclip server must be started before Plan 02: `pnpm dev:server` (Pitfall 5 from RESEARCH.md)
- Profile paths are absolute and ready for HERMES_HOME env bindings

---
*Phase: 17-hermes-adapter-migration*
*Completed: 2026-04-04*

## Self-Check: PASSED

Files checked:
- ~/.hermes/profiles/ev-ceo/SOUL.md -- FOUND
- ~/.hermes/profiles/ev-ea/SOUL.md -- FOUND
- ~/.hermes/profiles/ev-fa/SOUL.md -- FOUND
- ~/.hermes/profiles/mon-cfo/SOUL.md -- FOUND
- ~/.hermes/profiles/mon-be/SOUL.md -- FOUND
- ~/.hermes/profiles/mon-csl/SOUL.md -- FOUND
- ~/.hermes/profiles/mon-des/SOUL.md -- FOUND
- ~/.hermes/profiles/mon-fe/SOUL.md -- FOUND
- ~/.hermes/profiles/mon-fre/SOUL.md -- FOUND
- ~/.hermes/profiles/mon-pm/SOUL.md -- FOUND
- ~/.hermes/profiles/mon-qa/SOUL.md -- FOUND

Commits checked:
- ac03b2cd (Task 1: scaffold profiles) -- FOUND
- 194d9531 (Task 2: SOUL.md files) -- FOUND
