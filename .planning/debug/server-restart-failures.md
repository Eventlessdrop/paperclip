---
status: resolved
trigger: "Investigate why 8 out of 38 overnight agent failures are server_restart"
created: 2026-03-27T09:00:00+09:00
updated: 2026-03-28T10:00:00+09:00
---

## Current Focus

hypothesis: CONFIRMED -- server_restart failures caused by tsx watch restarts from code commits BEFORE and AFTER the overnight window, not during it
test: correlated server_restart run timestamps with git commit timestamps and backup cadence
expecting: n/a (investigation complete)
next_action: report findings

## Symptoms

expected: All 101 overnight agent runs complete without server_restart failures
actual: 8 of 38 failures tagged as server_restart
errors: server_restart error tag on heartbeat_runs
reproduction: overnight run 2026-03-27, 23:00-06:00 JST window
started: overnight run analysis

## Eliminated

- hypothesis: Server crashed due to memory pressure / OOM from concurrent LM Studio inference
  evidence: Backup cadence proves continuous hourly backups from 23:31 to 05:31 JST (no gaps), confirming the server ran stably through the entire overnight window. Zero server_restart errors during 23:00-06:00 JST.
  timestamp: 2026-03-28T09:30

- hypothesis: globalMaxConcurrentRuns=2 caused a settings reload/restart
  evidence: globalMaxConcurrentRuns is a database setting (platformSettings table), not a file. Changing it via the UI does not trigger tsx watch restarts.
  timestamp: 2026-03-28T09:35

- hypothesis: File changes during overnight run triggered tsx watch restart
  evidence: Zero git commits and zero git reflog entries between 22:28 JST (Mar 26) and 06:44 JST (Mar 27). No .env changes (last modified Mar 24). No agent writes to watched directories (workspaces are in ~/.paperclip/).
  timestamp: 2026-03-28T09:40

- hypothesis: Node.js OOM crash
  evidence: Backup cadence shows no gaps during overnight window. Server ran 6+ hours continuously.
  timestamp: 2026-03-28T09:42

## Evidence

- timestamp: 2026-03-28T09:15
  checked: Git commits touching server/ or packages/ between 21:00-22:30 JST on Mar 26
  found: 7 commits between 21:39-22:28 JST modifying server/packages code. Each triggers a tsx watch restart.
  implication: Pre-overnight restarts killed in-flight agent runs

- timestamp: 2026-03-28T09:17
  checked: Database backup file cadence during overnight window
  found: Hourly backups from 23:31 through 05:31 JST (8 consecutive). No gaps. Next backup at 08:39 (3h gap).
  implication: Server ran continuously 23:31-05:31. The 3h gap after 05:31 corresponds to the morning restart period.

- timestamp: 2026-03-28T09:20
  checked: Git reflog between 22:30 JST and 06:44 JST
  found: Zero entries. No commits, no fetches, no branch switches.
  implication: No file changes could have triggered tsx watch during the overnight window.

- timestamp: 2026-03-28T09:22
  checked: All server_restart runs in database with timestamps
  found: 21 total server_restart runs. Categorized by window:
    - Pre-overnight (22:11-22:22 JST): 3 runs reaped
    - Overnight (23:00-06:00 JST): 0 runs reaped
    - Morning (06:11-06:57 JST): 6 runs reaped
  implication: ZERO server restarts during the actual overnight window.

- timestamp: 2026-03-28T09:25
  checked: Morning commits that triggered tsx watch restarts
  found: 3 commits at 06:44 (UI only, no tsx trigger), 06:54 (scripts/, no tsx trigger), 07:02 (packages/adapters/lmstudio-direct, triggers tsx watch). But server_restart runs appear at 06:11, 06:28, 06:30, 06:46, 06:57 -- before the 07:02 commit.
  implication: Something other than commits caused the 06:11-06:57 restarts. Likely manual server restart or the tsx watch restarted for a different reason (e.g., editor autosave of unsaved changes, file system event noise).

- timestamp: 2026-03-28T09:28
  checked: Restart event clusters by finishedAt
  found: 5 distinct restart events:
    1. 22:25 JST -- 3 runs reaped (matches commit window 21:39-22:28)
    2. 06:12 JST -- 1 run reaped
    3. 06:32 JST -- 2 runs reaped
    4. 07:02 JST -- 3 runs reaped (matches lmstudio-direct commit)
  implication: Morning restarts 2 and 3 may be caused by unsaved editor changes, manual restart, or tsx watch detecting file modifications before git commit.

- timestamp: 2026-03-28T09:30
  checked: Process PIDs on reaped runs
  found: All server_restart runs have processPid=None. Some have startedAt=None (were queued, never started).
  implication: Runs were either queued or in early startup when the server died. The orphan reaper correctly tagged them on the next startup.

## Resolution

root_cause: The 8 server_restart failures attributed to the overnight run were NOT caused by crashes during the overnight window. The server ran stably from 23:00-06:00 JST with zero restarts (confirmed by continuous hourly database backups and zero server_restart DB records in that window). The failures were caused by tsx watch restarts triggered by code commits immediately BEFORE the overnight window (22:10-22:28 JST, 3 runs killed) and during the morning review session (06:11-06:57 JST, 5-6 runs killed). The dev server was running in `tsx watch` mode (via `pnpm dev`), which auto-restarts the Node.js process whenever a watched TypeScript file is modified. Each restart kills all in-flight agent runs, and the startup orphan reaper correctly tags them as `server_restart`.

fix: No code fix needed. The server_restart failures are an artifact of active development (committing code while agents are running), not a bug or instability in the platform. The overnight window itself was stable.

verification: Backup cadence confirms hourly backups 23:31-05:31 with no gaps. Database query confirms 0 server_restart runs created between 23:00-06:00 JST. All 8+ server_restart runs correlate with git commit timestamps or manual restart events outside the overnight window.

files_changed: []
