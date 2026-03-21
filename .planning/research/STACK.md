# Stack Research

**Domain:** AI agent orchestration reliability for local LLM (overnight autonomous runs)
**Researched:** 2026-03-21
**Confidence:** MEDIUM -- patterns from production systems verified, local-LLM-specific details from community sources

---

## Context: What Already Exists

This research targets the gap between what Paperclip already ships and what 8-hour unattended runs need. The existing lmstudio-direct adapter has:

- Retry with exponential backoff (3 attempts, 2/4/8s) for HTTP 500/502/503 and ECONNREFUSED
- AbortController-based per-request timeout
- maxTurns=25 hard cap per run
- Loop guard: consecutive malformed tool call counter with system nudge at 3
- Crash capture: try/catch around agentic loop emitting `error_crash` result
- Orphan reap: heartbeat engine detects stale runs and retries with `process_lost_retry`
- Session compaction: evaluateSessionCompaction() checks thresholds before each run
- In-memory start locks per agent (startLocksByAgent map)
- globalMaxConcurrentRuns enforced via platformSettings

The gaps this milestone must close are: token budget enforcement, loop detection beyond malformed-JSON, concurrency slot management under load, and transcript quality for morning review.

---

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Qwen3-30B-A3B-Instruct-2507 (MLX 6-bit) | native 262K ctx, configured 32K | Primary inference model | Already running. 2507 variant extended native context vs original Qwen3-30B. 32K enforced by LM Studio config to fit 24.8GB VRAM budget with 5 parallel slots. |
| LM Studio | 0.3.x | Local inference server | Already running. Exposes OpenAI-compatible API. Key finding: 300s default timeout is a hard limit -- do not set per-run timeoutSec > 290s without investigating LM Studio's request timeout setting. |
| PostgreSQL (via Drizzle ORM) | existing | State persistence, run history, session params | Drizzle transactions are the right tool for atomic run state transitions. The existing heartbeat engine uses db.transaction() correctly. |
| Node.js 20 + TypeScript | existing | Platform runtime | Already decided. Async event loop handles concurrent agent coordination without threads. |

### Reliability Patterns (prescriptive, not libraries)

These are implementation patterns, not packages. Each addresses a specific overnight-run failure mode.

#### Pattern 1: Token Budget Enforcement (HIGH confidence)

**What it is:** Estimate input tokens before each API call. If the message history would exceed the safe threshold (28K of 32K, leaving 4K for output), trigger session rotation before the call rather than letting LM Studio silently truncate.

**Why needed:** LM Studio's `contextOverflowPolicy` configuration via the `/api/v0` endpoint is broken (GitHub issue #532 -- string values like `"rollingWindow"` fail validation). Cannot rely on the inference server to handle overflow gracefully. Silent truncation causes the model to lose earlier context and loop or give nonsensical tool calls.

**Implementation approach:**
```typescript
// Rough estimate: 4 chars ~= 1 token for English/code
function estimateTokens(messages: ChatMessage[]): number {
  const totalChars = messages.reduce((sum, m) => {
    const contentLen = typeof m.content === "string" ? m.content.length : 0;
    const toolCallsLen = m.tool_calls
      ? JSON.stringify(m.tool_calls).length
      : 0;
    return sum + contentLen + toolCallsLen;
  }, 0);
  return Math.ceil(totalChars / 4);
}

const TOKEN_LIMIT = 32_768;
const OUTPUT_RESERVE = 4_096;
const SAFE_INPUT_LIMIT = TOKEN_LIMIT - OUTPUT_RESERVE; // 28_672

if (estimateTokens(messages) > SAFE_INPUT_LIMIT) {
  // Emit warning and break loop early with clean result
  timedOut = true;
  await onLog("stderr", `[paperclip:lmstudio] Context budget exceeded (~${estimateTokens(messages)} tokens), ending run cleanly\n`);
  break;
}
```

**Where to add this:** In `execute.ts`, at the top of the `for (let turn = 0; turn < maxTurns; turn++)` loop, before the fetch call.

**Confidence:** HIGH -- token estimation with 4 chars/token is a well-established heuristic for mixed English/code content. The 4K output reserve matches Qwen3 documentation guidance.

#### Pattern 2: Repeated-Action Loop Detection (HIGH confidence)

**What it is:** Track a fingerprint of recent tool calls. If the same (tool_name, key_arg_hash) pair appears 3+ times in a sliding window, inject a hard-stop nudge and break the loop.

**Why needed:** The existing malformed-JSON counter only catches parse errors. The more common failure mode is the model repeatedly calling `run_command` with an identical curl invocation, or reading the same file multiple times. The current anti-loop preamble in the system prompt helps but is not mechanically enforced.

**Implementation approach:**
```typescript
// Track last N tool call fingerprints
const LOOP_WINDOW = 6;
const LOOP_THRESHOLD = 3;
const recentFingerprints: string[] = [];

function fingerprintToolCall(name: string, args: Record<string, unknown>): string {
  // Hash the tool name + most significant arg (first value)
  const keyArg = Object.values(args)[0] ?? "";
  return `${name}:${String(keyArg).slice(0, 80)}`;
}

// After each tool call execution:
const fp = fingerprintToolCall(toolName, toolArgs);
recentFingerprints.push(fp);
if (recentFingerprints.length > LOOP_WINDOW) recentFingerprints.shift();
const fpCount = recentFingerprints.filter(f => f === fp).length;
if (fpCount >= LOOP_THRESHOLD) {
  messages.push({
    role: "system",
    content: "STOP: You have called the same tool with the same arguments 3 times. This is a loop. Move to the next step in your checklist or mark the issue as blocked.",
  });
  // Allow one more turn for the model to respond, then break
  loopBreakPending = true;
}
```

**Where to add this:** In `execute.ts`, after the tool call result is pushed to messages.

**Confidence:** HIGH -- repeated-action fingerprinting is the standard loop detection approach documented across browser-use, SuperAGI, and other agent frameworks.

#### Pattern 3: Clean Session Rotation on Context Pressure (HIGH confidence)

**What it is:** When a run ends because the token budget is nearly full (pattern 1 above), save a handoff summary to the session file so the next heartbeat starts with context about what was accomplished. This is distinct from crashing -- it is a planned handoff.

**Why needed:** Session files currently save the full messages array. After 15-20 turns, this easily hits 20K+ tokens in the session file, and every subsequent run starts already near the limit. Session compaction exists in heartbeat.ts but requires upstream configuration from the heartbeat policy settings. The lmstudio adapter itself should degrade gracefully by writing a summary instead of the full history.

**Implementation approach:**
```typescript
// When breaking due to context pressure, save a compact session instead of full messages
if (contextPressureBreak) {
  const compactSummary: ChatMessage[] = [
    { role: "system", content: messages[0]?.content ?? "" }, // keep system prompt
    {
      role: "user",
      content: `[HANDOFF] Previous run ended due to context window pressure. Summary of work done:\n${lastAssistantText}\n\nContinue from where you left off.`,
    },
  ];
  await saveMessages(sessionId!, compactSummary);
} else {
  await saveMessages(sessionId!, messages);
}
```

**Confidence:** MEDIUM -- compaction-via-summary is validated by Google ADK, OpenCode, and Amp all converging on this pattern. The specific implementation here is a simpler version appropriate for a single-model system without a dedicated summarizer.

#### Pattern 4: Per-Agent Concurrency Slots with Database-Backed Locks (MEDIUM confidence)

**What it is:** The existing in-memory `startLocksByAgent` map prevents per-agent double-starts but does not survive server restart. Under concurrent load, a restart can leave stale `running` runs that block new runs indefinitely. The fix is short: orphan reap runs on server startup, and the existing `reapOrphanedRuns()` covers this -- it just needs to be called at boot.

**Why needed:** PROJECT.md identifies "in-memory agent start locks don't survive restarts" as a known issue. With 7 RenAI agents each scheduled every 15-30 minutes over 8 hours, a single restart mid-night could cause 2-3 agents to block permanently until manually cleared.

**Implementation approach:**
- Call `reapOrphanedRuns({ includeRunning: true })` during server startup after DB is ready
- Set `staleThresholdMs: 0` on startup reap (any in-progress run from before startup is stale)
- For normal periodic reap, keep the existing conservative threshold (30s grace window)
- Per-agent `maxConcurrentRuns` should be 1 for all RenAI agents to prevent overlapping runs from the same agent

**Where to add this:** In the server startup sequence, after heartbeat engine initialization.

**Confidence:** MEDIUM -- this is a documented gap (PROJECT.md), not a speculative concern. The fix leverages existing infrastructure.

#### Pattern 5: Timeout Calibration for 30B Model (HIGH confidence)

**What it is:** Set `timeoutSec` per agent based on actual Qwen3-30B generation speed, not a universal default. The LM Studio server hard-caps at 300s. A 25-turn run with complex tool use can easily exceed 120s on a 30B MoE model. The right value is 280s (leaving 20s margin under the LM Studio 300s limit).

**Why needed:** LM Studio has a known hard 300s timeout (GitHub issues #570, #944). If timeoutSec is set to 120 but a run legitimately needs 200s for a complex coding task, the agent errors mid-task and corrupts issue state. If timeoutSec exceeds 300s, LM Studio kills the connection and the adapter gets ECONNRESET, which currently triggers a retry rather than a clean timeout result.

**Recommended values:**
- CEO/CoS agents (planning, no file writes): timeoutSec=180 (fast, mostly API calls)
- Worker agents (code, file writes): timeoutSec=280
- maxTurns: 20 for CEO/CoS, 30 for workers (model is fast when not writing)

**Confidence:** HIGH -- based on verified LM Studio timeout behavior from bug tracker reports.

#### Pattern 6: Error Isolation via Independent Run Execution (HIGH confidence)

**What it is:** Each agent run must fail independently without affecting other agents. This is already architected correctly in Paperclip -- each run is a separate async execution, errors are caught at the execute() level, and the heartbeat engine publishes failure events without stopping other runs. The gap is making sure errors are classified correctly for the transcript.

**Why needed:** An agent crashing with `errorCode: "crash"` currently logs the same way as a timeout or a connection error. Morning review of 40+ runs across 7 agents requires fast triage. Error codes should map to actionable categories.

**Recommended error code taxonomy:**
| errorCode | Meaning | Morning action |
|-----------|---------|----------------|
| `lmstudio_connection_error` | LM Studio not running | Check LM Studio status |
| `timeout` | Run hit timeoutSec | Increase timeout or reduce scope |
| `context_overflow` | Token budget hit | Review system prompt size |
| `loop_detected` | Repeated actions | Review agent HEARTBEAT.md instructions |
| `crash` | Uncaught exception | Check full transcript |
| `process_lost` | Server restart mid-run | Normal -- retry happened |
| `lmstudio_api_error` | LM Studio returned 4xx/5xx | Check LM Studio logs |

**Confidence:** HIGH -- this is taxonomy design, not a library choice. The existing `errorCode` field already exists in the result type.

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `tiktoken` or `gpt-tokenizer` | latest | Accurate token counting for session compaction thresholds | If rough estimation (Pattern 1) proves inaccurate. Qwen3 uses a BPE tokenizer similar to GPT -- gpt-tokenizer gives ~95% accuracy vs exact Qwen3 tokenizer, which is sufficient for budget enforcement. |
| `async-lock` | ^1.4 | Named mutex for critical sections if in-memory lock is insufficient | Only needed if parallel agent starts expose race conditions on shared resources. The existing startLocksByAgent pattern already covers this without the library. |
| `p-queue` | ^8 | Bounded concurrency queue for agent wake processing | Use if globalMaxConcurrentRuns enforcement shows races under high load. Not needed until 5+ concurrent agents regularly queue up. |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| Existing Vitest suite | Test heartbeat logic changes | The orphan-reap and process-recovery tests are good models. Add tests for: token budget enforcement, loop detection, startup reap. |
| LM Studio server logs | Debug timeout and context overflow | `~/.cache/lm-studio/logs/` -- check when ECONNRESET appears vs expected timeouts. |
| `pnpm dev:server` with `DEBUG=paperclip:heartbeat` | Observe run scheduling in real time | Heartbeat engine logs at info/warn level. Add structured logging around context budget checks. |

---

## Installation

No new packages are required for the core reliability patterns. All patterns above implement in existing files.

```bash
# Only needed if accurate token counting is required (optional - start without it)
pnpm add gpt-tokenizer --filter @paperclipai/lmstudio-direct
```

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| In-process token estimation (4 chars/token heuristic) | `tiktoken` WASM for exact count | Use tiktoken if context overflow errors occur despite the heuristic budget check. The heuristic is faster and sufficient for safety margins at 28K/32K. |
| Simple fingerprint-based loop detection | Vector similarity on tool call history | Use vector similarity if the same logical action is called with slightly different argument values (e.g., slightly different file paths in the same directory). Fingerprinting misses this, similarity would catch it. Not worth the complexity until basic fingerprinting is confirmed insufficient. |
| JSON file session storage (existing) | PostgreSQL session storage | Use Postgres sessions if session files need to survive OS temp directory cleanup. The `/tmp/paperclip-lmstudio-sessions/` path is cleaned by macOS on reboot -- acceptable for overnight runs on a stable machine. |
| Single `timeoutSec=280` for workers | Dynamic timeout based on remaining wall-clock time | Use dynamic timeout in a future milestone if overnight run scheduling becomes precise enough to care about total wall-clock time per agent. Not needed now. |
| Startup orphan reap | pg_notify-based distributed lock | Use pg_notify only if Paperclip goes multi-instance. Single-machine deployment doesn't need it. |

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| LM Studio `context_overflow_policy` API param | Broken in current LM Studio versions -- string enum values fail validation (GitHub issue #532). Cannot rely on the server to manage overflow. | In-process token estimation (Pattern 1) -- detect overflow before sending the request. |
| `maxTurns` as a loop guard | Maxing out turns is not the same as detecting a loop. 25 wasted turns at 30B inference speed is ~5-10 minutes of GPU time doing nothing useful. | Fingerprint-based loop detection (Pattern 2) combined with a reasonable maxTurns cap (20-25). |
| Session resumption without a token check | Resuming a previous session that's already at 24K tokens means the first new turn immediately causes context pressure, and the model behaves erratically. | Always estimate session token size before resuming. If the loaded session exceeds the safe threshold, rotate to a fresh session with handoff summary. |
| `/think` mode for planning/orchestration agents (CEO, CoS) | Thinking tokens add 2K-6K tokens to context per turn for Qwen3. For orchestration tasks that are mostly API calls, this inflates context with reasoning that doesn't improve outcomes. | `/no_think` (already implemented via `suppressThinking: true` config). Reserve thinking mode for debugging complex failures. |
| Recursive session compaction (summary of summaries) | As documented by the Codex team (late 2025), recursive summaries degrade accuracy over time. Each compaction loses fidelity. | Single-layer compaction -- only one level of summarization. After two consecutive compacted sessions, force a fresh session with no prior context and let the agent re-read its checklist. |

---

## Stack Patterns by Variant

**If the CEO agent loops on goal review (reading the same goals repeatedly):**
- The agent HEARTBEAT.md instructions are the first fix -- add explicit phase checkpointing ("PHASE 1 COMPLETE")
- If instructions don't fix it, add loop detection (Pattern 2) specifically tracking `run_command` calls with identical curl -X GET arguments
- Do NOT increase maxTurns -- that makes the loop longer, not shorter

**If workers run out of context on large coding tasks:**
- Check if the system prompt + TOOLS.md + API reference exceeds 8K tokens (likely)
- Trim the API reference from the system prompt for worker agents -- they don't need the full route table, just the issue-specific routes
- If still hitting limits, implement Pattern 3 (clean session rotation) to continue work in subsequent heartbeats

**If 5 concurrent agents cause LM Studio OOM or slow responses:**
- Reduce `globalMaxConcurrentRuns` to 3 -- LM Studio with 5 slots and a 30B model at 24.8GB leaves little headroom
- Schedule CEO/CoS at different times than worker agents (CEO at :00, workers at :15)
- The 3 Paperclip + 2 n8n slot split should be maintained -- n8n workflows consume inference slots too

**If orphaned runs block agents after restart:**
- Verify `reapOrphanedRuns()` is being called at startup
- Check `processLossRetryCount` -- if it's already > 0, the agent was already retried and something else is wrong
- Set `maxConcurrentRuns: 1` per agent as a safeguard

---

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| LM Studio 0.3.x | Node.js fetch API | The `/v1/chat/completions` endpoint is stable. The `/api/v0` endpoint (context overflow config) is unreliable -- avoid it. |
| Qwen3-30B-A3B-Instruct-2507 | LM Studio 0.3.x MLX runtime | 2507 variant. MLX 6-bit quant requires Apple Silicon. Native context is 262K but LM Studio context window setting should be configured to 32K to stay within VRAM budget. |
| Drizzle ORM | PostgreSQL 14+ | Existing. db.transaction() provides the isolation level needed for run state transitions. |

---

## Sources

- [LM Studio 300s timeout issue #944](https://github.com/lmstudio-ai/lmstudio-bug-tracker/issues/944) -- confirmed 300s hard limit, HIGH confidence
- [LM Studio context overflow policy bug #532](https://github.com/lmstudio-ai/lmstudio-bug-tracker/issues/532) -- broken API param, HIGH confidence
- [Qwen3-30B-A3B-Instruct-2507 model card](https://huggingface.co/Qwen/Qwen3-30B-A3B-Instruct-2507) -- native context and config guidance, HIGH confidence
- [Google ADK context compaction docs](https://google.github.io/adk-docs/context/compaction/) -- sliding window compaction pattern, HIGH confidence
- [Context window management strategies](https://www.getmaxim.ai/articles/context-window-management-strategies-for-long-context-ai-agents-and-chatbots/) -- token allocation guidance, MEDIUM confidence
- [Multi-agent system reliability patterns](https://www.getmaxim.ai/articles/multi-agent-system-reliability-failure-patterns-root-causes-and-production-validation-strategies/) -- failure categories and isolation, MEDIUM confidence
- [Autonomous agent reliability and error recovery](https://oboe.com/learn/architecting-autonomous-ai-agents-3rcbt5/reliability-and-error-recovery-architecting-autonomous-ai-agents-5) -- supervisor-worker isolation, MEDIUM confidence
- [LLM infinite loop failure modes](https://medium.com/@komalbaparmar007/llm-tool-calling-in-production-rate-limits-retries-and-the-infinite-loop-failure-mode-you-must-2a1e2a1e84c8) -- loop detection patterns, MEDIUM confidence
- [Amp handoff vs compaction](https://tessl.io/blog/amp-retires-compaction-for-a-cleaner-handoff-in-the-coding-agent-context-race/) -- why recursive compaction degrades, MEDIUM confidence
- [Context length optimization guide](https://local-ai-zone.github.io/guides/context-length-optimization-ultimate-guide-2025.html) -- token allocation numbers, MEDIUM confidence
- Codebase analysis: `execute.ts`, `heartbeat.ts`, `prompt-builder.ts`, `session.ts` -- existing implementation baseline, HIGH confidence

---

*Stack research for: AI agent orchestration reliability -- local LLM overnight runs*
*Researched: 2026-03-21*
