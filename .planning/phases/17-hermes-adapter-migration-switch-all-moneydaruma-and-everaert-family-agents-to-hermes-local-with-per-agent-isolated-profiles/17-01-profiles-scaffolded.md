# Phase 17 Plan 01 - Profiles Scaffolded

**Completed:** 2026-04-04

## Profiles Created (14 total)

### Everaert Family (3)
- `~/.hermes/profiles/ev-ceo/` -- CEO
- `~/.hermes/profiles/ev-ea/` -- ExecutiveAssistant
- `~/.hermes/profiles/ev-fa/` -- FamilyAssistant

### MoneyDaruma New (11)
- `~/.hermes/profiles/mon-cfo/` -- CFO
- `~/.hermes/profiles/mon-be/` -- Backend Engineer
- `~/.hermes/profiles/mon-csl/` -- Customer Service Lead
- `~/.hermes/profiles/mon-des/` -- Designer
- `~/.hermes/profiles/mon-fe/` -- Founding Engineer
- `~/.hermes/profiles/mon-fre/` -- Frontend Engineer
- `~/.hermes/profiles/mon-pm/` -- Product Manager
- `~/.hermes/profiles/mon-qa/` -- QA Engineer

## Scaffold Method

Each profile was created via `cp -r ~/.hermes/profiles/ren-ceo ~/.hermes/profiles/{slug}`.
After each copy:
- `.env` overwritten with minimal 3-line version (no personal tokens)
- `auth.json`, `auth.lock`, `state.db`, `context_length_cache.yaml` removed
- `memories/`, `sessions/`, `skills/`, `logs/`, `plans/`, `sandboxes/`, `checkpoints/` cleared

## SOUL.md Status

All 14 new profiles have ren-ceo's SOUL.md as placeholder -- will be overwritten in Task 2.
