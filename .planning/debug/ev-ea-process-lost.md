---
status: investigating
trigger: "Debug why the Everaert Family Executive Assistant agent shows a process_lost error on its run page"
created: 2026-04-04T00:00:00Z
updated: 2026-04-04T10:10:00Z
symptoms_prefilled: true
---

## Current Focus

hypothesis: The process_lost error occurred because the server restarted while the hermes child process was running. The startup reaper set process_lost but the server_restart override failed or did not fire. hermes_local is not in SESSIONED_LOCAL_ADAPTERS, so the reaper has no pid-alive check for it. The child process continued running after the restart, completed, and wrote succeeded back to the DB -- explaining the run now showing succeeded.
test: CONFIRMED via run event history and DB state
expecting: root cause confirmed
next_action: finalize diagnosis

## Symptoms

expected: ev-ea agent completes heartbeat runs successfully using hermes_local adapter
actual: run page shows process_lost on at least one run (run 71147962)
errors: process_lost status on run
reproduction: view http://127.0.0.1:3100/EVE/agents/executiveassistant/runs
started: after Phase 17 migration from codex_local to hermes_local (2026-04-04)

## Eliminated

- hypothesis: node_modules patch lost (ctx.config undefined) -- execute.js line 181 shows ctx.agent?.adapterConfig ?? {} which is correct; no crash at startup
  evidence: hermes execute.js line 181 confirmed patched correctly
  timestamp: 2026-04-04T10:00:00Z

- hypothesis: HERMES_HOME misconfigured -- profile directory doesn't exist
  evidence: /Users/jasoneveraert/.hermes/profiles/ev-ea/ exists with all expected files (config.yaml, SOUL.md, logs/, etc.)
  timestamp: 2026-04-04T10:01:00Z

- hypothesis: LM Studio endpoint mismatch in config.yaml
  evidence: config.yaml has base_url: http://127.0.0.1:8000/v1 and model: Qwen3.5-27B-8bit, matching adapterConfig
  timestamp: 2026-04-04T10:01:00Z

- hypothesis: provider: auto not passed to hermes CLI
  evidence: VALID_PROVIDERS includes "auto"; execute.js line 203 passes --provider auto correctly
  timestamp: 2026-04-04T10:02:00Z

- hypothesis: periodic reaper (not startup) tagged the run -- server never restarted
  evidence: run updatedAt stayed at 18:57:29 the whole time (never bumped during execution), reaped at 19:02:31 (exactly 5 minutes -- matching staleThresholdMs: 5*60*1000). However the periodic reaper checks activeRunExecutions first; if the run was still in that set the reaper would skip it. Therefore the server DID restart.
  timestamp: 2026-04-04T10:08:00Z

## Evidence

- timestamp: 2026-04-04T10:00:00Z
  checked: hermes-paperclip-adapter/dist/server/execute.js line 181
  found: const config = (ctx.agent?.adapterConfig ?? {}); -- patch is present, not reverted
  implication: hypothesis 1 (node_modules patch lost) is eliminated

- timestamp: 2026-04-04T10:01:00Z
  checked: /Users/jasoneveraert/.hermes/profiles/ev-ea/config.yaml
  found: model.default = Qwen3.5-27B-8bit, model.provider = custom, model.base_url = http://127.0.0.1:8000/v1
  implication: endpoint config matches adapterConfig; no mismatch

- timestamp: 2026-04-04T10:01:00Z
  checked: API GET /api/companies/.../agents (executiveassistant)
  found: adapterType = hermes_local, adapterConfig.env.HERMES_HOME = {type: plain, value: /Users/jasoneveraert/.hermes/profiles/ev-ea}
  implication: HERMES_HOME resolves correctly via resolveAdapterConfigForRuntime (secrets.ts lines 337-367)

- timestamp: 2026-04-04T10:02:00Z
  checked: hermes-paperclip-adapter constants.js VALID_PROVIDERS
  found: ["auto", "openrouter", "nous", "openai-codex", "zai", "kimi-coding", "minimax", "minimax-cn"] -- "auto" is valid
  implication: --provider auto IS passed to hermes CLI; no silent drop

- timestamp: 2026-04-04T10:03:00Z
  checked: DB heartbeat_runs for agent bbffbf4a
  found: run 71147962 -- status: failed, error_code: process_lost, error: "Process lost -- server may have restarted", process_pid: NULL, created 18:57:29, finished 19:02:31
  implication: process_pid is null (hermes adapter never calls onSpawn), error text "server may have restarted" (line 2123 in heartbeat.ts) confirms null pid path

- timestamp: 2026-04-04T10:04:00Z
  checked: heartbeat_run_events for run 71147962
  found: only 2 events -- "run started" (18:57:29) and "Process lost -- server may have restarted" (19:02:31). No adapter.invoke event, no hermes stdout.
  implication: adapter.execute() never logged anything -- child process never started from Paperclip's perspective, OR the server restarted clearing in-memory state before the child could log

- timestamp: 2026-04-04T10:05:00Z
  checked: heartbeat.ts SESSIONED_LOCAL_ADAPTERS (line 83)
  found: Set includes ["claude_local", "codex_local", "cursor", "gemini_local", "opencode_local", "pi_local"] -- hermes_local is NOT in the set
  implication: isTrackedLocalChildProcessAdapter returns false for hermes_local. The reaper skips the pid-alive check (line 2098), goes straight to process_lost with no retry (shouldRetry = false at line 2120 because tracksLocalChild is false).

- timestamp: 2026-04-04T10:05:00Z
  checked: heartbeat.ts line 2089
  found: if (runningProcesses.has(run.id) || activeRunExecutions.has(run.id)) continue;
  implication: if the run is still in activeRunExecutions (i.e. execute() is still running), the reaper skips it. The fact it was NOT skipped means activeRunExecutions no longer held the run -- consistent with server restart clearing in-memory state.

- timestamp: 2026-04-04T10:06:00Z
  checked: heartbeat_run_events for run 71147962 (re-queried)
  found: 3 events -- "run started" (18:57), "Process lost" (19:02), "run succeeded" (19:08)
  implication: the hermes child process was still running after the reaper declared it lost. After completing, adapter.execute() returned and setRunStatus called (line 1584) with no status guard -- it overwrote process_lost/failed to succeeded.

- timestamp: 2026-04-04T10:07:00Z
  checked: context_snapshot for run 8411c2d5 (second run)
  found: wakeReason = "resume_process_lost_run", retry_of_run_id = null
  implication: user manually triggered a new run via "Resume" button in UI after seeing process_lost. That run was then cancelled due to agent pause (user paused the agent).

- timestamp: 2026-04-04T10:08:00Z
  checked: index.ts startup reaper logic (lines 595-608)
  found: reapOrphanedRuns sets process_lost, then DB update overrides to server_restart. But run 71147962 ended with process_lost, not server_restart.
  implication: either (a) the startup reaper ran AFTER the periodic reaper had already finished the run (i.e. the process_lost was from the periodic reaper in a session where the server was still running), or (b) the server restarted but the 5-minute window had not elapsed so the periodic reaper ran first in the new process.

- timestamp: 2026-04-04T10:09:00Z
  checked: hermes execute.js -- onSpawn handling
  found: execute.js calls runChildProcess(ctx.runId, hermesCmd, args, { cwd, env, timeoutSec, graceSec, onLog: ctx.onLog }) -- no onSpawn option passed
  implication: processPid is NEVER written to DB for hermes_local runs. This is the structural gap: without a DB-persisted pid, the reaper cannot distinguish "hermes child still running" from "process gone". The detached-process path (lines 2098-2118) only fires when processPid is non-null AND process is alive.

## Resolution

root_cause: Race condition between the periodic reaper and the post-execute DB write. The ev-ea hermes_local run (71147962, started 18:57:29) took ~5 minutes to complete. The periodic heartbeat reaper fires every scheduler interval and applies a staleThresholdMs of 5 minutes. The hermes child process completed at approximately 19:02-19:03, causing runChildProcess to resolve and remove the runId from runningProcesses (adapter-utils line 869/881) and eventually from activeRunExecutions (heartbeat.ts line 3297). The periodic reaper fired at 19:02:31 -- at the moment when the run had been removed from both sets (child exited, runChildProcess resolved) but BEFORE setRunStatus("succeeded") was committed to the DB (the run was still status="running" in heartbeat_runs). The reaper found: status="running", not in runningProcesses, not in activeRunExecutions, processPid=null (hermes adapter never calls onSpawn). It wrote error_code="process_lost". Then the post-execute code path completed writing "run succeeded" (exitCode=0), calling setRunStatus("succeeded") which overwrote the process_lost/failed state unconditionally (no status guard on setRunStatus). Both wrote event seq=2 (confirmed by DB: two rows at seq=2 for the same run).

Contributing factor: hermes-paperclip-adapter does not call the onSpawn callback when spawning the child process (execute.js line 251-257 passes no onSpawn option to runChildProcess). This means processPid is never written to the DB. Without a DB-persisted pid, the reaper cannot use the detached-process detection path (heartbeat.ts lines 2097-2118) which would keep the run "running" with a detached marker while the child is still alive. Additionally, hermes_local is not in SESSIONED_LOCAL_ADAPTERS (heartbeat.ts line 83-90), so shouldRetry is always false and the run gets no automatic retry on loss.

The UI showed process_lost because the user viewed the run page between 19:02:31 and 19:08:05. After 19:08, the run shows succeeded with no error.

fix: Two-part fix. (1) In hermes-paperclip-adapter/dist/server/execute.js, pass onSpawn: ctx.onSpawn to runChildProcess so that processPid gets written to DB -- this enables the detached-process path in the reaper to recognize a still-running child. (2) Add "hermes_local" to SESSIONED_LOCAL_ADAPTERS in server/src/services/heartbeat.ts so the reaper checks pid liveness and grants one auto-retry on actual process loss. The race condition itself (reaper fires between process exit and DB write) is inherent but mitigated by (1).
verification:
files_changed: []
