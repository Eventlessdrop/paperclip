---
plan: "10-02"
phase: "10-scheduling-observability"
status: complete
started: "2026-03-26"
completed: "2026-03-26"
---

# Plan 10-02 Summary: Scheduling Observability UI

## What was built

Three UI surfaces for scheduling diagnostics:

1. **SchedulingCard on Agent Detail Dashboard** -- horizontal stats card showing Last heartbeat (relative time), Interval (human-readable), Next eligible fire time (static relative text), and Queued run count. Placed between Latest Run card and charts grid. Shows "disabled" for agents with heartbeat.enabled=false.

2. **Scheduling metadata in Run Detail** -- renders enqueueReason, timeSinceLastHeartbeatMs, and queueDepthAtEnqueue from contextSnapshot in the run detail view. Only appears for timer-triggered runs after Plan 10-01 deployment.

3. **Morning Review expected-rate comparison** -- run count numbers show "N runs (expected ~M)" with color coding: green (<=1.2x), yellow (1.2x-2x), red (>2x). no_work runs separated from real failures. Card borders no longer red for no_work-only agents.

## Key files modified

- `ui/src/pages/AgentDetail.tsx` -- Added SchedulingCard component and scheduling metadata in RunDetail
- `ui/src/pages/MorningReview.tsx` -- Added runCountColor helper, expected rate display, no_work separation

## Commits

- `23326809` feat(10-02): add SchedulingCard to agent detail and scheduling metadata in run detail
- `5f6df6d4` feat(10-02): add expected-rate comparison and no_work separation to morning review

## Deviations

None -- implemented as planned with all Codex review feedback addressed.

## Visual verification

Verified via Playwright browser screenshots:
- SchedulingCard correctly positioned on CoS agent detail page
- Morning review shows expected rates for all 7 RenAI agents
- Color coding working (green for normal rates)
- no_work separation working (CMO no longer shows backoff from no_work runs)
