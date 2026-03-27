---
status: investigating
trigger: "Investigate why 7 out of 38 overnight agent failures are stuck_loop despite Phase 12 adding pre-execution duplicate call blocking"
created: 2026-03-27T00:00:00Z
updated: 2026-03-27T21:00:00Z
---

## Current Focus

hypothesis: CONFIRMED -- Two distinct root causes for remaining stuck_loop failures
test: N/A -- root cause confirmed with production data
expecting: N/A
next_action: Document findings and recommended fixes

## Symptoms

expected: Phase 12 fingerprint blocking should prevent stuck_loop errors
actual: 7 out of 38 overnight agent failures are still stuck_loop (CMO, Content Writer, Japanese QA)
errors: stuck_loop errorCode in adapter execution results
reproduction: Overnight agent runs on Qwen3 32B via lmstudio-direct
started: After Phase 12 shipped in v2.1

## Eliminated

- hypothesis: Phase 12 fingerprint blocking is not working
  evidence: Fingerprint stuck_loops dropped 97% (33 before -> 1 after). The blocking mechanism works. The BLOCKED synthetic message fires correctly.
  timestamp: 2026-03-27T21:00:00Z

- hypothesis: Only one stuck_loop trigger path exists
  evidence: Code has TWO paths that emit errorCode "stuck_loop": fingerprint (line 735) and endpoint repetition (line 824). A third path (checkProgress) emits "no_progress" instead.
  timestamp: 2026-03-27T21:00:00Z

## Evidence

- timestamp: 2026-03-27T00:01:00Z
  checked: loop-detector.ts -- all detection methods
  found: THREE detection mechanisms exist in LoopDetector class:
    1. checkFingerprint() -- exact tool+args match, warning at 2, loop at 3 (RELY-03)
    2. checkProgress() -- no Paperclip API call for 5 turns (LOOP-02/03) -- returns "no_progress" NOT "stuck_loop"
    3. checkEndpointRepetition() -- same HTTP endpoint 3x warning, 5x loop (LOOP-05)
  implication: Path 1 was what Phase 12 addressed. Path 3 also emits errorCode "stuck_loop" but operates on a DIFFERENT detection logic.

- timestamp: 2026-03-27T00:02:00Z
  checked: execute.ts lines 700-836 -- all stuck_loop return paths
  found: TWO distinct code paths return errorCode "stuck_loop":
    1. Line 735 -- fingerprint loop (checkFingerprint returns "loop") -- Phase 12 blocks at warning level (line 704-716), runs BEFORE executeTool()
    2. Line 824 -- endpoint repetition loop (checkEndpointRepetition returns "loop") -- runs AFTER executeTool(), only injects system warning at 3 hits, no execution blocking
  implication: Endpoint repetition path allows all 5 calls to execute before terminating.

- timestamp: 2026-03-27T20:30:00Z
  checked: Production run data -- all stuck_loop failures across RenAI (500 runs) and MoneyDaruma (500 runs)
  found: RenAI has 39 total stuck_loop failures: 34 fingerprint, 5 endpoint-rep. MoneyDaruma has 2: 1 fingerprint, 1 endpoint-rep.
  implication: Total 41 stuck_loop across all history.

- timestamp: 2026-03-27T20:35:00Z
  checked: Before/after Phase 12 breakdown (cutoff: 2026-03-27T04:00Z UTC)
  found: |
    Fingerprint stuck_loops: 33 before -> 1 after (97% reduction)
    Endpoint-rep stuck_loops: 1 before -> 4 after (increased as runtime hours increased)
    The single post-Phase-12 fingerprint loop (run 6946fece) shows BLOCKED fired on call 2, then model retried with identical args on call 3, triggering termination. This is expected behavior -- Phase 12 prevents the tool from EXECUTING but can't prevent Qwen3 from REQUESTING the same call again.
  implication: Phase 12 is working exactly as designed. The remaining stuck_loops are from two causes.

- timestamp: 2026-03-27T20:40:00Z
  checked: Endpoint repetition loop run 50c9d611 -- full tool call sequence
  found: Agent hit POST /api/issues/{id}/checkout 5 times with slightly varying body args:
    Call 4: {"agentId": "...", "expectedStatuses": ["todo", "in_progress"]}
    Call 5: {"agentId": "...", "expectedStatuses": ["in_progress"]}
    Call 6: {"agentId": "...", "expectedStatuses": ["todo"]}
    Call 7: {"agentId": "...", "expectedStatuses": ["in_progress"]} (same as #5)
    Call 8: {"agentId": "...", "expectedStatuses": ["todo"]} (same as #6)
    Each call got HTTP 400 "Validation error: Required". Agent alternated between two body variants.
  implication: Fingerprint check can't catch this because args differ. But calls 5/7 and 6/8 are identical pairs that ALTERNATE, so fingerprint consecutive counter resets. Endpoint repetition catches it because it normalizes to just "POST:url".

- timestamp: 2026-03-27T20:45:00Z
  checked: Post-Phase-12 fingerprint loop run 6946fece -- full tool call sequence
  found: Content Writer tried to checkout issue c889ed6d, got HTTP 400 (validation error -- body was empty string not object).
    Agent tried release + re-checkout cycle but kept getting 400.
    Eventually called GET /api/agents/me -> GET /issues (my assigned) -> GET /issues (all) -> POST /issues (create new) -- all different calls.
    Then repeated the exact same GET /api/agents/me -> GET /issues (my assigned) -> POST /issues sequence.
    The POST /issues call with the SAME body triggered fingerprint warning then loop.
  implication: Phase 12 blocked the 2nd duplicate POST /issues call, but Qwen3 ignored the BLOCKED message and made the same call a 3rd time.

## Resolution

root_cause: |
  Two distinct root causes for remaining stuck_loop failures after Phase 12:

  ROOT CAUSE 1 (5 of 6 recent stuck_loops): Endpoint repetition path (LOOP-05) has no pre-execution blocking.
    - checkEndpointRepetition() runs AFTER executeTool() (line 805), not before
    - At warning level (3 hits), it injects a system message but allows execution to continue
    - At loop level (5 hits), it terminates the run
    - All 5 calls execute and waste tokens/time before termination
    - The agent varies the body slightly each call (different expectedStatuses values), so fingerprint check sees them as different
    - The alternating pattern (A, B, A, B) prevents fingerprint consecutive matching even when individual calls repeat

  ROOT CAUSE 2 (1 of 6 recent stuck_loops): Qwen3 ignores BLOCKED synthetic messages.
    - Phase 12 correctly blocks execution at fingerprint warning level (call 2)
    - The BLOCKED message is returned as a tool result
    - Qwen3 32B does not parse/respect this message -- it retries the identical call
    - Call 3 triggers loop termination
    - This is actually working as designed (block + terminate), but means fingerprint stuck_loops will always be 1:1 with warning events
    - The blocking prevents wasted API calls, but the run still terminates as stuck_loop

fix: |
  Recommended fixes:

  FIX 1 (HIGH PRIORITY): Add pre-execution blocking to endpoint repetition path (LOOP-05)
    - Move checkEndpointRepetition() BEFORE executeTool() (like fingerprint check)
    - At warning level (3 hits), return synthetic BLOCKED message and skip execution
    - This prevents calls 4-5 from executing, saving tokens and API load
    - Consider lowering the loop threshold from 5 to 4 (since warning now blocks at 3)

  FIX 2 (MEDIUM PRIORITY): Address alternating-call pattern
    - Current fingerprint check only tracks consecutive identical calls
    - Agent pattern A, B, A, B evades this because A is followed by B (different)
    - Add a small sliding window (e.g., last 4-6 calls) to detect alternating patterns
    - If 2+ of the last 4 calls share the same fingerprint, escalate to warning

  FIX 3 (LOW PRIORITY): Improve BLOCKED message format for Qwen3 comprehension
    - Current: "BLOCKED: You already called {tool} with these exact arguments..."
    - Qwen3 may treat this as an error to retry rather than a directive to stop
    - Try: Return an explicit tool result like "SUCCESS (cached): [previous result]"
    - Or: Inject as system message instead of tool result
    - This won't eliminate the stuck_loop termination but may reduce frequency

verification:
files_changed: []
