---
status: awaiting_human_verify
trigger: "Investigate why agents are being killed by 'No progress: 5 consecutive turns without a Paperclip API call' even when they're doing legitimate work"
created: 2026-03-27T00:00:00Z
updated: 2026-03-27T00:00:00Z
---

## Current Focus

hypothesis: The no-progress detector in lmstudio-direct only counts http_request/run_command calls to localhost:3100 as "progress" -- all other tool usage (read_file, write_file, edit_file, run_command to non-Paperclip URLs, glob_files, grep_files) is invisible to the detector, causing legitimate work to be killed after 5 turns
test: Read the checkProgress call site in execute.ts and verify hadApiCall logic
expecting: Confirmation that ONLY Paperclip API calls count as progress
next_action: Document root cause and propose fix

## Symptoms

expected: Agents should be able to read files, write content, run shell commands, and do multi-turn work without being killed
actual: Agents killed with "No progress: 5 consecutive turns without a Paperclip API call" while doing legitimate work (reading reference files, generating content, writing files)
errors: "No progress: 5 consecutive turns without a Paperclip API call"
reproduction: Any agent that does 5+ turns of file I/O, content generation, or shell commands without calling the Paperclip API will be killed
started: Since no-progress detector was introduced

## Eliminated

(none yet -- hypothesis confirmed on first investigation)

## Evidence

- timestamp: 2026-03-27T00:01:00Z
  checked: loop-detector.ts (full file, 89 lines)
  found: |
    NO_PROGRESS_THRESHOLD = 5
    checkProgress(hadApiCall: boolean) increments turnsWithoutApiCall when hadApiCall is false, resets to 0 when true.
    Returns "no_progress" when turnsWithoutApiCall >= 5.
    The ONLY input is a single boolean: did this turn have a Paperclip API call?
  implication: The detector has zero visibility into what the agent is actually doing -- it only sees Paperclip API calls

- timestamp: 2026-03-27T00:02:00Z
  checked: execute.ts lines 862-916 (checkProgress call site)
  found: |
    hadApiCall is computed as:
      toolCalls.some((tc) => {
        if (tc.function.name === "http_request") {
          const url = String(args.url ?? "");
          return url.includes(paperclipApiUrl) || url.includes("PAPERCLIP_API_URL");
        }
        if (tc.function.name === "run_command") {
          const cmd = String(args.command ?? "");
          return cmd.includes(paperclipApiUrl) || cmd.includes("PAPERCLIP_API_URL");
        }
        return false;  // <-- THIS LINE: all other tools return false
      });
    Only http_request to localhost:3100 or run_command containing localhost:3100 count.
    read_file, write_file, edit_file, glob_files, grep_files, list_directory, and run_command (non-curl) all return false.
  implication: An agent reading 5 files in a row, or writing content for 5 turns, or running git commands for 5 turns, will be killed

- timestamp: 2026-03-27T00:03:00Z
  checked: tools.ts (available tools)
  found: |
    Agent has 8 tools: read_file, write_file, edit_file, run_command, glob_files, grep_files, list_directory, http_request
    Only 2 of 8 tools can ever count as "progress" (http_request and run_command), and even then only when targeting localhost:3100
  implication: 75% of the agent's tool repertoire is invisible to the progress detector

- timestamp: 2026-03-27T00:04:00Z
  checked: Live run c74195b3 (Founding Engineer, REN-81, 2026-03-29T21:00)
  found: |
    9 tool calls across 9 turns: 4 http_request (Paperclip API), 3 read_file, 1 run_command (pnpm build), 1 edit_file
    Turns 1-3: API calls (progress counter = 0)
    Turns 5-9: read_file, read_file, run_command (build), read_file, edit_file
    At turn 9, counter hit 5 consecutive turns without Paperclip API call -- KILLED
    Agent was doing correct work: reading code, running build, fixing a TypeScript error in setupTests.ts
  implication: Concrete proof that the detector kills legitimate coding work. The agent was literally fixing a build error when killed.

- timestamp: 2026-03-27T00:05:00Z
  checked: Heartbeat runs API (200 recent runs, RenAI company)
  found: |
    48 runs contain "no_progress" in their data. errorCode is stored as null (not "no_progress") because
    the execute.ts returns exitCode: 0 and errorMessage: null -- the heartbeat service treats it as succeeded.
    The no_progress errorCode lives in resultJson.result = "No progress detected" but not in the top-level errorCode field.
  implication: The failure is partially masked -- runs show as "succeeded" even though the agent was force-killed mid-work

## Resolution

root_cause: |
  The no-progress detector in lmstudio-direct/src/server/loop-detector.ts defines "progress" exclusively as "made an HTTP call to the Paperclip API (localhost:3100)". This is fundamentally wrong for agents doing content work, code work, or research.

  The detector was designed to catch agents that are genuinely stuck -- e.g., producing only text responses without taking action. But it conflates "taking action" with "calling the Paperclip API". An agent that reads 5 files, writes 3 documents, and runs 2 git commands has made real progress -- but gets killed because none of those actions touched localhost:3100.

  The specific code path (execute.ts:862-876):
    hadApiCall = toolCalls.some((tc) => {
      if (tc.function.name === "http_request") {
        return url.includes(paperclipApiUrl);
      }
      if (tc.function.name === "run_command") {
        return cmd.includes(paperclipApiUrl);
      }
      return false;  // <-- read_file, write_file, edit_file, glob_files, grep_files, list_directory
    });

  This means ANY tool usage should reset the no-progress counter, not just Paperclip API calls. The original intent was likely "agent is producing text but not doing anything" -- the fix is to count ALL tool usage as progress.

fix: |
  Changed the no-progress detector from "Paperclip API calls only" to "any tool usage":
  1. loop-detector.ts: Renamed `turnsWithoutApiCall` to `turnsWithoutToolCall`, updated `checkProgress` param
     from `hadApiCall` to `hadToolCall`, updated JSDoc to reflect new semantics
  2. execute.ts: Replaced the 14-line Paperclip-API-URL-matching logic with `hadToolCall = (toolCalls?.length ?? 0) > 0`
     Updated log messages from "without a Paperclip API call" to "without any tool usage"
  3. loop-detector.test.ts: Updated test descriptions from "API call" to "tool usage" language

  Key insight: The progress check block was already guarded by `if (toolCalls?.length)` in the original code,
  meaning it only ran when tools were used. With the fix, hadToolCall is always true inside that guard,
  so the no-progress check effectively becomes a safety net for the (impossible) case where
  the guard passes but no tools ran. The real stuck-agent detection is handled by the fingerprint
  detector (catches identical repeated calls) and endpoint repetition detector (catches API polling loops).

verification: |
  - 30/30 loop-detector unit tests pass
  - Full typecheck passes across all packages (db, shared, adapters, server, ui, cli)
  - The Founding Engineer run c74195b3 (the concrete example) would NOT have been killed: turns 5-9 all
    had tool calls (read_file x3, run_command x1, edit_file x1), so hadToolCall=true every turn
files_changed:
  - packages/adapters/lmstudio-direct/src/server/loop-detector.ts
  - packages/adapters/lmstudio-direct/src/server/execute.ts
  - packages/adapters/lmstudio-direct/src/server/loop-detector.test.ts
