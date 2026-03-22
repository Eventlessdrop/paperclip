---
phase: 02-platform-stability
plan: "02"
subsystem: server
tags: [heartbeat, agent-health, backoff, error-recovery, ui]

requires:
  - "02-01 (agent-health-state schema and service functions)"
provides:
  - "Backoff gate in enqueueWakeup -- per-agent and global LM Studio, fails open"
  - "recordRunOutcome wired into finalizeAgentStatus -- once per run"
  - "isMaxRetriesExceeded check sets 'backoff' agent status vs 'error'"
  - "clearAgentBackoff called on agent resume -- unblocks immediately"
  - "UI amber badge and dot for 'backoff' status agents"
affects:
  - "All agent runs: outcome now recorded to agent_health_state after every run"
  - "enqueueWakeup: backoff agents and globally-gated LM Studio agents skip wakeup"
  - "Agent resume flow: clears backoff state before setting idle"

tech-stack:
  added: []
  patterns:
    - "Fail-open pattern for health state DB queries in enqueueWakeup (try/catch, proceed on error)"
    - "RERR-04 global gate: only check global sentinel for lmstudio_direct agents"
    - "Status 'backoff' as amber (recoverable) vs 'error' as red (immediate retry)"

key-files:
  created: []
  modified:
    - server/src/services/heartbeat.ts
    - server/src/services/agents.ts
    - ui/src/lib/status-colors.ts

key-decisions:
  - "Backoff gate inserted after budget block in enqueueWakeup and before status check -- gate returns null (skip) not throw, so timer wakeups silently drop without alarming"
  - "recordRunOutcome placed after publishLiveEvent in finalizeAgentStatus to avoid health state recording blocking the live event publish"
  - "Global LM Studio backoff check only for lmstudio_direct agents per RERR-04 (Pitfall 3 avoidance)"

requirements-completed: [RERR-01, RERR-02, RERR-03, RERR-04]

duration: 145s
completed: 2026-03-22
---

# Phase 02 Plan 02: Heartbeat Wiring and Backoff UI Summary

**Backoff gate, outcome recording, and 'backoff' status wired into heartbeat.ts; amber UI treatment and clear-on-resume added to agents service**

## Performance

- **Duration:** 2 min 25 sec
- **Started:** 2026-03-22T06:06:13Z
- **Completed:** 2026-03-22T06:08:18Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments

- Wired `recordRunOutcome` into `finalizeAgentStatus` (called exactly once per run after DB update)
- Wired `isMaxRetriesExceeded` into `finalizeAgentStatus` status computation -- sets "backoff" instead of "error" when max retries exceeded
- Wired `getBackoffGate` into `enqueueWakeup` with fail-open try/catch -- per-agent gate checked first, then global sentinel for lmstudio_direct agents only
- Added "backoff" to blocked-status check in `enqueueWakeup` alongside paused/terminated
- Added backoff badge (amber-100/amber-700) and status dot (amber-400) to status-colors.ts
- Added `clearAgentBackoff` call in agents.ts `resume()` so manual resume immediately unblocks the agent (D-17)
- All 4 RERR requirements now fully implemented end-to-end

## Task Commits

Each task was committed atomically:

1. **Task 1: Wire recordRunOutcome and backoff gate into heartbeat.ts** - `05cd33bd` (feat)
2. **Task 2: Add backoff UI colors, clear-backoff on resume** - `67584641` (feat)

## Files Created/Modified

- `server/src/services/heartbeat.ts` - Added imports, backoff gate in enqueueWakeup, isMaxRetriesExceeded in finalizeAgentStatus, recordRunOutcome after status update, "backoff" in blocked status list
- `server/src/services/agents.ts` - Added clearAgentBackoff import and call in resume()
- `ui/src/lib/status-colors.ts` - Added backoff entries to statusBadge and agentStatusDot

## Decisions Made

- Backoff gate in `enqueueWakeup` returns `null` on gate hit (matches the existing `writeSkippedRequest` + return null pattern for timer wakeups) rather than throwing `conflict()` -- only throws on the agent status check
- `recordRunOutcome` positioned after `publishLiveEvent` call so live event publish is not delayed by health state recording
- Global LM Studio sentinel only queried when `agent.adapterType === "lmstudio_direct"` -- ensures claude_local and codex_local agents are not affected by LM Studio outages

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None -- all data paths are fully wired. backoff status displayed in UI reads from live agent.status field which is now correctly set by finalizeAgentStatus.

---

## Self-Check: PASSED

- `server/src/services/heartbeat.ts` -- found, recordRunOutcome/getBackoffGate/isMaxRetriesExceeded all present
- `server/src/services/agents.ts` -- found, clearAgentBackoff imported and called in resume()
- `ui/src/lib/status-colors.ts` -- found, backoff in statusBadge and agentStatusDot
- `git log --oneline | grep 05cd33bd` -- commit found
- `git log --oneline | grep 67584641` -- commit found
- `pnpm typecheck` -- passed with zero errors

---
*Phase: 02-platform-stability*
*Completed: 2026-03-22*
