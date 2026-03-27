---
phase: 10
reviewers: [codex]
reviewed_at: "2026-03-26T08:15:00.000Z"
plans_reviewed: [10-01-PLAN.md, 10-02-PLAN.md]
---

# Cross-AI Plan Review -- Phase 10

## Codex Review

**Cross-Plan Take**

Taken together, 10-01-PLAN.md and 10-02-PLAN.md cover the agent-detail scheduling card and the morning-review count comparison reasonably well, but they do not fully deliver the enqueue-metadata observability described in Phase 10. The largest gap is that neither plan actually wires enqueue metadata into the run-detail surface or into morning-review per-run entries, and `no_work` remains semantically mixed with real failures in the current morning-review model.

**10-01 Plan**

**Summary**

This is a solid server-first contract plan with good scope discipline: it avoids schema churn, extends existing routes, and correctly stages UI dependencies behind API work. The main weakness is completeness. As written, it enriches storage and aggregate summaries, but it does not expose enough per-run data to satisfy the stated enqueue-observability UX.

**Strengths**

- Clear dependency ordering: server/types first, UI second.
- Reuses existing storage well by putting enqueue metadata in `contextSnapshot` rather than adding tables.
- Correctly identifies that `no_work` is `status='failed'` plus `errorCode='no_work'` in morning-review.ts.
- Low security risk: no new endpoints, and all touched routes are already company-scoped.
- Concrete file targets and acceptance checks make execution straightforward.

**Concerns**

- `HIGH`: The plan does not actually provide the data needed for D-06. Current morning review only returns aggregate counts plus failed-run rows, and the run-detail UI does not render `run.contextSnapshot` anywhere relevant. Storing fields in `contextSnapshot` alone is not enough.
- `HIGH`: `queueDepthAtEnqueue: 0` is not a true diagnostic value. The guard in heartbeat.ts checks before enqueue, but the insert path in enqueueWakeup is separate and could race with other enqueue sources.
- `MEDIUM`: `timeSinceLastHeartbeatMs` is derived from `lastHeartbeatAt ?? createdAt`, so for a never-run agent it is actually "time since creation," not "time since last heartbeat."
- `MEDIUM`: `expectedRuns` based only on `intervalSec` will overstate expectations for disabled, paused, or newly created agents.
- `MEDIUM`: Verification is too weak for a data-contract change. The plan only asks for `pnpm typecheck` -- should include tests and build.
- `LOW`: Making `queuedRunCount` optional in shared types weakens the contract if the route is meant to always return it.
- `LOW`: The queued-run count query should probably include `companyId` as well as `agentId` to keep company scoping explicit.

**Suggestions**

- Extend the morning-review response with flattened per-run scheduling metadata for the rows the UI will display, not just aggregates.
- Add an explicit run-detail task to render `enqueueReason`, `timeSinceLastHeartbeatMs`, and `queueDepthAtEnqueue` from `run.contextSnapshot`.
- Compute `queueDepthAtEnqueue` in or immediately around the actual enqueue transaction, or rename it to reflect that it is a pre-check value.
- Derive `expectedRuns` with `heartbeat.enabled`, agent status, and agent age in the review window taken into account.
- Add focused tests for morning-review aggregation and timer enqueue metadata, then run `pnpm test:run` and `pnpm build` in addition to typecheck.

**Risk Assessment**

`MEDIUM` -- the implementation scope is modest and technically straightforward, but there is a meaningful completeness risk: executed as written, this plan will not fully support the observability surfaces Phase 10 describes.

**10-02 Plan**

**Summary**

The UI plan is well-placed in the existing layout and avoids overengineering, but it has two substantive correctness problems: it does not implement the run-level enqueue-metadata surfaces, and it only cosmetically separates `no_work` from failures while the underlying page logic still treats `no_work` as an error condition.

**Strengths**

- Good placement of the Scheduling card in the existing AgentOverview layout.
- Sensible choice to keep the next-fire display static and tied to query refreshes.
- Expected-vs-actual comparison is a good operator-facing abstraction for over-firing.
- Human visual checkpoint is appropriate for layout validation.
- Scope is restrained: no new routes, no unnecessary UI machinery.

**Concerns**

- `HIGH`: The plan does not implement the run-detail/transcript scheduling metadata display at all. OBSV-01 remains incomplete.
- `HIGH`: `no_work` will still be treated as an error throughout morning review. Cards are marked red by `hasErrors = agent.errorRuns.length > 0`, while the server still populates `errorRuns` from every failed run. The metric row changes do not fix that.
- `MEDIUM`: The proposed coloring snippet is internally inconsistent. Applying the color class to the outer span while keeping the number as `text-foreground` means the number itself will not actually turn green/yellow/red.
- `MEDIUM`: The Scheduling card logic ignores `heartbeat.enabled`. A disabled heartbeat with a persisted interval will still look schedulable.
- `MEDIUM`: Interval formatting is brittle for sub-minute or odd intervals; `90s` becomes `1m`, and `<60s` can become `0m`.
- `MEDIUM`: Verification again stops at typecheck plus manual UI review, short of repo policy.
- `LOW`: It duplicates duration/label formatting instead of centralizing a small helper, which raises drift risk.

**Suggestions**

- Add a run-detail "Scheduling metadata" block driven by `run.contextSnapshot`.
- Change morning review to distinguish real failures from `no_work` in card borders, sort order, totals, and expandable rows, not just the inline metric text.
- Apply the color class directly to the numeric value or remove the nested `text-foreground` override.
- Treat `heartbeat.enabled === false` as "disabled" and make next-fire `n/a`.
- Add small component tests for `SchedulingCard`, `runCountColor`, and `no_work` separation behavior, plus a build/test pass.

**Risk Assessment**

`HIGH` -- the UI work is easy to implement, but as planned it leaves a key phase requirement unimplemented and risks misleading operators by continuing to classify clean `no_work` exits as failures.

---

## Consensus Summary

### Agreed Strengths
- Good dependency ordering (server API before UI)
- Reuses existing storage (contextSnapshot JSONB, no schema changes)
- Low security risk (no new endpoints, company-scoped)
- Appropriate scope restraint (no over-engineering)

### Agreed Concerns (highest priority)
1. **HIGH -- Run-detail enqueue metadata display missing**: Neither plan wires `contextSnapshot` scheduling fields into the run detail/transcript UI. OBSV-01 is stored but not surfaced.
2. **HIGH -- `no_work` conflated with real failures**: Morning review treats `no_work` as an error (red card borders, error counts). The metric row changes don't fix the underlying `hasErrors` logic.
3. **MEDIUM -- `expectedRuns` ignores agent state**: Disabled, paused, or newly-created agents will show misleading expected rates.
4. **MEDIUM -- Verification too weak**: Plans only require typecheck, not tests or build.
5. **MEDIUM -- Color class CSS inconsistency**: The coloring snippet won't actually color the number due to nested override.

### Action Items for Replanning
1. Add a task to render scheduling metadata in the run-detail/transcript view
2. Fix `no_work` classification in morning review card borders and `hasErrors` logic
3. Account for `heartbeat.enabled` and agent status in `expectedRuns` calculation
4. Strengthen verification to include `pnpm build` and focused tests
5. Fix the color class application to actually color the run count number
