# Phase 12: Agent Reliability Hardening - Context

**Gathered:** 2026-03-27
**Status:** Ready for planning

<domain>
## Phase Boundary

Fix the three root causes behind the 41% agent failure rate identified by parallel debugger analysis of CoS, CMO, and Content Writer runs. Pure adapter-level fixes -- no new features, no UI changes, no schema changes.

</domain>

<decisions>
## Implementation Decisions

### RELY-01: Pre-expand PAPERCLIP_* env vars in run_command
- **D-01:** In `execRunCommand()` (packages/adapters/lmstudio-direct/src/server/tools.ts), before passing the command to `sh -c`, replace all `$PAPERCLIP_*` and `${PAPERCLIP_*}` patterns with their actual values from the env object.
- **D-02:** Only expand `PAPERCLIP_*` vars (not all env vars). This prevents breaking commands that intentionally reference other vars like `$HOME` or `$PATH`.
- **D-03:** Expansion should handle both `$PAPERCLIP_API_URL` and `${PAPERCLIP_API_URL}` syntaxes, with or without surrounding quotes.
- **D-04:** After expansion, the literal URL (e.g., `http://127.0.0.1:3100/api/agents/me`) appears in the command string. Single vs double quotes become irrelevant.

### RELY-02: Truncate tool results to prevent context overflow
- **D-05:** In `execute.ts`, after tool execution and before pushing the result to messages, truncate results exceeding 8000 characters.
- **D-06:** Truncation format: if the result is a JSON array, count items and prepend "Showing first N chars of response (M items total). Use the data below, do not re-fetch." then truncate. If plain text, truncate with "... [truncated at 8000 chars]".
- **D-07:** The truncation applies to ALL tool results (run_command, http_request, read_file), not just specific tools.
- **D-08:** Do NOT truncate error messages -- only successful results. Error messages are usually short and critical for recovery.

### RELY-03: Block duplicate call execution entirely
- **D-09:** When the loop detector returns "warning" (2nd identical call), do NOT execute the tool. Instead, return a synthetic result without calling executeTool().
- **D-10:** The synthetic result should be: "BLOCKED: You already called {toolName} with these exact arguments. The result is identical to your previous call. Use the data you already have. If you need different data, change your arguments."
- **D-11:** This saves one full LM Studio inference round per loop (the model was ignoring the replaced result and generating a 3rd call anyway).
- **D-12:** Log the block: "[paperclip:lmstudio] BLOCKED duplicate call: {toolName} -- not executed"

### RELY-04: Steer agents toward http_request for API calls
- **D-13:** In the tool usage preamble (prompt-builder.ts), add: "For Paperclip API calls, prefer http_request over run_command. http_request handles authentication and env vars automatically. Use run_command only for non-HTTP commands (git, file operations, build tools)."
- **D-14:** This is a soft steer, not a hard block -- some agents may still use curl via run_command, which is now safe due to RELY-01.

### Verification
- **D-15:** Measurement: run agents for 24 hours after deployment, check morning review. Target: failure rate < 10% (down from 41%).
- **D-16:** Specific checks: zero stuck_loop failures from shell quoting, zero LM Studio crashes from context overflow, loop detector blocks visible in logs.

### Claude's Discretion
- Exact regex pattern for PAPERCLIP_* expansion
- Whether to also expand the `$PAPERCLIP_API_KEY` value or mask it in logs
- The exact truncation message format
- Whether to add a unit test for the env var expansion

</decisions>

<specifics>
## Specific Ideas

- The CoS debugger found context hitting 100K-136K tokens. With 8K truncation, a typical heartbeat with 4-5 API calls would use ~40K tokens instead of 100K+.
- The CMO debugger confirmed the "DUPLICATE CALL BLOCKED" result replacement is ignored 100% of the time by Qwen3 32B. Blocking execution is the only reliable approach.
- The Content Writer debugger found that issue e4a8c9ad was orphaned (article written but status never updated). This class of bug is prevented by the stale issue guard from Phase 8.
- The prompt-builder.ts already has an Error Handling section where the http_request recommendation fits naturally.

</specifics>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Adapter tools (primary fix targets)
- `packages/adapters/lmstudio-direct/src/server/tools.ts` -- execRunCommand() where env var expansion goes
- `packages/adapters/lmstudio-direct/src/server/execute.ts` -- tool result truncation + duplicate call blocking
- `packages/adapters/lmstudio-direct/src/server/prompt-builder.ts` -- http_request recommendation
- `packages/adapters/lmstudio-direct/src/server/loop-detector.ts` -- checkFingerprint() warning path

### Debug evidence
- `.planning/debug/cos-failure-analysis.md` -- CoS: context overflow root cause
- `.planning/debug/cmo-failure-analysis.md` -- CMO: stuck_loop + LM Studio crashes
- `.planning/debug/content-writer-failure-analysis.md` -- CW: shell quoting root cause

### Prior phase context
- `.planning/phases/08-scheduling-stale-issue-fixes/08-CONTEXT.md` -- Phase 8 loop detector changes
- `.planning/phases/10-scheduling-observability/10-CONTEXT.md` -- Phase 10 morning review changes

</canonical_refs>

<deferred>
## Deferred Ideas

- Summary API endpoints (return counts + top items instead of full lists)
- Per-agent context budget (different maxContextTokens for CEO vs workers)
- Automatic recovery from LM Studio crashes (restart model and retry)
- Rate-based loop detection (same endpoint N times in M seconds regardless of args)
- Agent-specific tool restrictions (block run_command for API calls entirely)

</deferred>

---

*Phase: 12-agent-reliability-hardening*
*Context gathered: 2026-03-27*
