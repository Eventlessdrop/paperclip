# Phase 16: Upstream Merge II - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md -- this log preserves the alternatives considered.

**Date:** 2026-04-03
**Phase:** 16-upstream-merge-ii
**Areas discussed:** Merge philosophy, migration strategy, hermes adapter overlap

---

## Gray Area Selection

User chose "Other" and provided their merge philosophy directly:

**User's response:** "My intention is to pull what is upstream, treat that as the new foundation, and then make sure that our changes and customizations will work or adjusted as we need to ensure minimal drift of our foundation from upstream. Upstream might have things that we tried to address in which case we go with upstream's approach but keep our customizations."

This locked all four gray areas simultaneously:
1. Migration cede strategy -- same as Phase 13
2. Conflict resolution order -- upstream first, our additions on top
3. Hermes adapter preservation -- accept upstream's base, add our extras
4. Post-merge verification -- same as Phase 13 (typecheck + db:generate + test:run)

---

## Critical Discovery: Upstream Hermes Adapter

During analysis, discovered that upstream independently added the Hermes adapter:
- `1583a2d6 feat(hermes): upgrade hermes-paperclip-adapter + UI adapter + skills + detectModel`
- `582f4cea fix: address Hermes adapter review feedback`

This changed the conflict resolution strategy for hermes-local files from "keep ours (upstream doesn't have)" to "accept upstream base, layer our additions."

**Differences found:**
| Feature | Upstream (^0.2.0) | Ours (0.3.0) |
|---------|-----------------|-------------|
| Config fields | Instructions file only | Model dropdown, HERMES_HOME, provider, max turns |
| listModels | No | Yes (queries LM Studio /v1/models) |
| detectModel | Yes | Yes |
| Adapter version | ^0.2.0 | 0.3.0 |

---

## Claude's Discretion

- Plan structure (2 vs 3 plans)
- Exact conflict resolution mechanics
- Order of operations within each plan

## Deferred Ideas

None
