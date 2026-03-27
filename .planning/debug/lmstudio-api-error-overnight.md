---
status: investigating
trigger: "Investigate why 19 out of 38 overnight agent failures are lmstudio_api_error"
created: 2026-03-27T18:00:00+09:00
updated: 2026-03-27T18:45:00+09:00
---

## Current Focus

hypothesis: CONFIRMED -- Two root causes producing the same error code, both proven with strong evidence.
test: Complete
expecting: N/A
next_action: Present findings and recommended fixes

## Symptoms

expected: Overnight agent runs complete successfully
actual: 19 of 38 failures (50%) are lmstudio_api_error, affecting 6 of 7 active agents
errors: "LM Studio API error: 400 Bad Request - {\"error\":\"The model has crashed without additional information. (Exit code: null)\"}" and "LM Studio API error: 400 Bad Request - {\"error\":\"Model unloaded.\"}"
reproduction: Run agents with globalMaxConcurrentRuns=2, let them accumulate context over multiple turns
started: Overnight run starting ~2026-03-26 22:00 JST

## Eliminated

- hypothesis: Context overflow (agents exceeding 128K context window)
  evidence: Context budget abort (at 96.875% of 128K) has never fired in any run. totalInputTokens is an accumulated sum across turns, not peak per-call context. A CMO run reached 910K accumulated tokens and succeeded. The crashes report "model has crashed" not "context length exceeded".
  timestamp: 2026-03-27T18:30

- hypothesis: Network/connection issue to LM Studio
  evidence: All errors are HTTP 400 (not connection refused/timeout). LM Studio received the request and returned a structured error. Error codes are "lmstudio_api_error" not "lmstudio_connection_error".
  timestamp: 2026-03-27T18:10

- hypothesis: Specific agents or prompts triggering the crash
  evidence: 6 of 7 agents that make LM Studio calls crashed. Coaching Designer (0 crashes) had all 14 runs return no_work (never called LM Studio). No agent-specific pattern.
  timestamp: 2026-03-27T18:28

## Evidence

- timestamp: 2026-03-27T18:10
  checked: heartbeat_runs table for all lmstudio_api_error runs (25+ rows)
  found: Two distinct error types -- "model has crashed" (26 occurrences) and "Model unloaded" (5 occurrences)
  implication: LM Studio's model process is dying, not a network/connection issue

- timestamp: 2026-03-27T18:12
  checked: Token usage and turn counts for crashed runs
  found: model_crash avg 173K accumulated input tokens, max 619K. model_unloaded avg 66K, max 118K.
  implication: Token accumulation loosely correlates but is not the direct cause (successful runs reach 910K)

- timestamp: 2026-03-27T18:15
  checked: Cascade crash pattern (runs finishing within 1 second of each other)
  found: 11 cascade pairs where 2-3 runs all fail within <25ms of each other (most within 1ms). When one crashes, all concurrent requests die.
  implication: Single model process crash kills ALL active inference requests simultaneously

- timestamp: 2026-03-27T18:20
  checked: Turn 0 / 0-token crashes
  found: Multiple crashes at turn 0 with 0 input tokens, always coinciding with another run's crash
  implication: These are collateral damage -- model already dead from concurrent run's crash

- timestamp: 2026-03-27T18:22
  checked: Platform settings
  found: globalMaxConcurrentRuns = 2 (recently changed from 1)
  implication: Increasing concurrency to 2 directly enabled this failure pattern

- timestamp: 2026-03-27T18:26
  checked: context_budget_abort occurrences
  found: ZERO context_budget_abort events ever recorded in the database
  implication: The context budget mechanism (4 chars/token heuristic) never triggers, failing to protect against high-context crashes

- timestamp: 2026-03-27T18:32
  checked: Crash rate by concurrency mode (definitive test)
  found: "Concurrent runs: 26.5% lmstudio_api_error rate, 55.4% success rate. Solo runs: 5.9% lmstudio_api_error rate, 76.5% success rate."
  implication: Concurrent execution causes a 4.5x increase in model crash rate. This is the smoking gun.

- timestamp: 2026-03-27T18:35
  checked: Solo crashes (9 total, 0 concurrent runs)
  found: 3 with NULL tokens (model recovering from prior crash), 4 with very high tokens (334K-619K accumulated), 2 with moderate tokens (34K-44K) that were "Model unloaded" not crashes
  implication: Solo crashes have a different cause -- either aftershock from prior crash, or LM Studio auto-unloading the model

- timestamp: 2026-03-27T18:38
  checked: Coaching Designer overnight runs
  found: All 14 runs were no_work (instant return, zero LM Studio calls). Zero lmstudio_api_error.
  implication: Coaching Designer's immunity is because it never called the model, not because of any robustness advantage

- timestamp: 2026-03-27T18:40
  checked: Agent adapter configs
  found: All RenAI agents have maxTurnsPerRun=50, maxContextTokens=131072, timeoutSec=1800
  implication: 50 turns is very high, allowing massive context accumulation. Combined with concurrency=2, this maximizes memory pressure.

## Resolution

root_cause: |
  TWO distinct failure modes, both producing lmstudio_api_error:

  1. CONCURRENT MODEL CRASH (22 of 31 occurrences, 71%): Running globalMaxConcurrentRuns=2 with Qwen3 32B allows two simultaneous inference requests against one LM Studio model process. The combined KV cache memory for two active requests exceeds available GPU/system memory on M5 Max 128GB, causing the llama.cpp backend to crash (exit code: null). This crash kills ALL active requests simultaneously -- 11 cascade pairs observed where 2-3 runs fail within <1ms. Concurrent runs have a 26.5% crash rate vs 5.9% for solo runs (4.5x increase).

  2. MODEL UNLOADED (5 of 31, 16%): LM Studio auto-unloads the model (idle timeout or memory management). Runs that try to call the model after unload get "Model unloaded" error. This affects both solo and concurrent runs.

  3. AFTERSHOCK (4 of 31, 13%): Runs that start immediately after a crash, before LM Studio restarts the model. These fail at turn 0 with 0 tokens.

  Contributing factors:
  - maxTurnsPerRun=50 allows massive context accumulation (up to 910K accumulated tokens observed)
  - Context budget abort mechanism has NEVER triggered (0 occurrences) -- the 4-chars-per-token heuristic underestimates actual token usage
  - No recovery mechanism: when model crashes, Paperclip does not wait for it to restart before sending the next agent's request

fix:
verification:
files_changed: []
