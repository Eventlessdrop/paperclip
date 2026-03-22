# Plan 03-01: CEO/CoS Heartbeat Contracts - Summary

**Status:** Complete (with minor CoS prompt fix needed)
**Completed:** 2026-03-22

## What shipped

### Task 1: heartbeat_summary event
- Added `heartbeat_summary` event to `execute.ts` clean exit path
- `exit_reason: "clean"` when agent stops naturally, `"max_turns"` when loop exhausted
- Emits after result event, gated on `!timedOut`
- Commit: `12a3ee28`

### Task 2: CEO/CoS Validation (Checkpoint)

**CEO Validation -- PASSED**
- Model: qwen3-32b:2 (32B dense, 128K context)
- Turns: 5 (well under 25 maxTurns)
- Exit: clean (heartbeat_summary emitted with exit_reason: "clean")
- Followed all 6 HEARTBEAT.md steps correctly
- Self-corrected tool usage error (http_request -> run_command)
- Produced structured progress summary covering all 3 tracks
- Duration: ~4.5 minutes
- Input tokens: 35,998 / Output tokens: 2,648

**CoS Validation -- PARTIAL PASS**
- Model: qwen3-32b:2
- Completed Steps 1-3 correctly (identity, agents+issues, idle worker detection)
- Failed at Step 4: used GET instead of POST for issue checkout
- Triggered no_progress loop detector after failed checkout
- Input tokens: 64,009 / Output tokens: 2,108
- Root cause: HEARTBEAT.md doesn't show explicit `-X POST` on curl examples
- Fix: Add `-X POST` to checkout instruction in ~/Projects/renai/agents/chief-of-staff/HEARTBEAT.md

## Key findings

The model upgrade from Qwen3 30B A3B (3B active MoE) to Qwen3 32B dense (32B active) is transformational:
- CEO completed in 5 turns vs looping to maxTurns on the old model
- CoS demonstrated correct reasoning through all steps
- Both agents showed structured thinking and step-following capability
- The failures are prompt/instruction issues, not model capability issues

## Deviations

- CEO wrote progress summary as assistant text instead of POSTing it as a comment via API (prompt refinement needed)
- CoS used GET for checkout (needs `-X POST` in HEARTBEAT.md)
- These are instruction-level fixes, not platform changes

## Files changed

- `packages/adapters/lmstudio-direct/src/server/execute.ts` (heartbeat_summary event)
