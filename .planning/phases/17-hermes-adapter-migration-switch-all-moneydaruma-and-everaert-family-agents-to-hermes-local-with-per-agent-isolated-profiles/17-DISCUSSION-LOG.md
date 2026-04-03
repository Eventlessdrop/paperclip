# Phase 17: Hermes Adapter Migration - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md -- this log preserves the alternatives considered.

**Date:** 2026-04-03
**Phase:** 17-hermes-adapter-migration
**Areas discussed:** Terminated agents, SOUL.md depth, Everaert Family scope

---

## Terminated Agents

| Option | Description | Selected |
|--------|-------------|----------|
| Skip terminated (Recommended) | Only migrate 15 paused/active agents. Saves creating 6 profiles that won't run. | Yes |
| Include all 21 | Create profiles for all MoneyDaruma agents including terminated ones. | |

**User's choice:** Skip terminated
**Notes:** Reduces scope from 24 to 18 agents.

---

## SOUL.md Depth

| Option | Description | Selected |
|--------|-------------|----------|
| Same as RenAI (~30 lines) | Full 6-section SOUL.md for every agent. | Yes |
| Lighter template (~15 lines) | Identity + Company Context + Security only. | |
| Two-tier approach | Full for key agents, lighter for support roles. | |

**User's choice:** Same as RenAI (~30 lines)
**Notes:** Consistent depth across all agents.

---

## Everaert Family Scope

| Option | Description | Selected |
|--------|-------------|----------|
| All 3 to hermes_local | Consistent adapter. Local LLM at zero cost. | Yes |
| Fix CEO only, keep codex for others | Preserves cloud model capability. | |
| Exclude Everaert entirely | Focus on MoneyDaruma only. | |

**User's choice:** All 3 to hermes_local
**Notes:** Even though ExecutiveAssistant and FamilyAssistant lose GPT-5.4, consistency and zero cost wins.

---

## Claude's Discretion

- DB update method (API PATCH chosen -- safest, respects hooks)
- Profile creation order and batching
- Exact SOUL.md content per agent

## Deferred Ideas

- Terminated agent migration (do when reactivated)
- Hermes performance investigation (separate phase)
- Ghost/zombie run prevention (separate investigation)
