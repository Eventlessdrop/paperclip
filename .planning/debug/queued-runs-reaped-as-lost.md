---
status: diagnosed
trigger: "Heartbeat runs show 'process lost' when queued for a while before being picked up"
created: 2026-03-21T00:00:00Z
updated: 2026-03-21T00:00:00Z
---

## Current Focus

hypothesis: The periodic reaper (every 30s) marks queued runs as "process_lost" after 5 minutes because nothing updates their updatedAt while they wait in the queue
test: Trace the reaper logic for queued runs against the staleness threshold
expecting: Queued runs with updatedAt older than 5min get reaped even though they are legitimately waiting for a slot
next_action: Confirm root cause with exact code paths and line numbers

## Symptoms

expected: Queued heartbeat runs should wait until a slot opens and then execute
actual: Queued runs get marked "failed" with error "Process lost -- server may have restarted" and errorCode "process_lost"
errors: "Process lost -- server may have restarted", errorCode: process_lost
reproduction: Queue a heartbeat run when maxConcurrentRuns slots are full; wait >5 minutes
started: Ongoing - affects lmstudio_direct agents that take 5-10 minutes per run

## Eliminated

(none yet)

## Evidence

- timestamp: 2026-03-21T00:01
  checked: shouldReapHeartbeatRunAsOrphan() at line 420
  found: For periodic calls (includeRunning=false), reapableStatuses is ["queued"]. Queued runs are eligible for reaping. The only protections are hasTrackedProcess (always false for queued runs) and staleThresholdMs.
  implication: Queued runs rely solely on the staleness threshold for protection from reaping.

- timestamp: 2026-03-21T00:02
  checked: reapOrphanedRuns() periodic call in server/src/index.ts lines 564-566
  found: Called every 30s (heartbeatSchedulerIntervalMs default=30000) with staleThresholdMs=5*60*1000 (5 minutes), includeRunning not set (defaults to false).
  implication: Every 30 seconds the reaper checks all queued runs and kills any where now - updatedAt >= 5 minutes.

- timestamp: 2026-03-21T00:03
  checked: heartbeat_runs schema (packages/db/src/schema/heartbeat_runs.ts line 36) and run insertion code (heartbeat.ts lines 3126-3139, 3253-3266, 2756-2769)
  found: updatedAt defaults to now() on insert. None of the insert calls explicitly set updatedAt. No code updates updatedAt for queued runs while they wait in the queue.
  implication: updatedAt is set once at creation time and never touched again until the run is claimed (status -> "running"). If a run sits queued for >5 minutes, updatedAt becomes stale.

- timestamp: 2026-03-21T00:04
  checked: shouldReapHeartbeatRunAsOrphan staleness check (lines 448-458)
  found: refTime = updatedAt. Returns true when now - refTime >= staleThresholdMs. For queued runs waiting >5 min, this evaluates to true.
  implication: CONFIRMED - queued runs older than 5 minutes are reaped as orphans even though they are legitimately waiting for a concurrency slot.

## Resolution

root_cause: The periodic orphan reaper (index.ts:565) calls reapOrphanedRuns with staleThresholdMs=5min for queued runs. Queued runs have updatedAt set only at creation time and it is never refreshed while they wait. When an agent's concurrency slots are full and runs queue for >5 minutes, the reaper sees the stale updatedAt and marks them as "process_lost". This is a false positive -- the runs are legitimately queued, not orphaned.
fix: (pending)
verification: (pending)
files_changed: []
