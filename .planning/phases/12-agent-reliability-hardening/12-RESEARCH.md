# Phase 12: Agent Reliability Hardening - Research

**Researched:** 2026-03-27
**Domain:** LM Studio adapter tool execution, loop detection, context management
**Confidence:** HIGH

## Summary

This phase targets the three root causes behind a 41% agent failure rate: shell quoting failures in `run_command` (RELY-01), context overflow from unbounded tool results (RELY-02), and ineffective loop detection that executes duplicate calls before warning (RELY-03). A fourth requirement adds a prompt-level steer toward `http_request` (RELY-04). All four changes are scoped to the `packages/adapters/lmstudio-direct/src/server/` directory -- specifically `tools.ts`, `execute.ts`, and `prompt-builder.ts`.

The codebase is well-structured for these changes. The `execRunCommand()` function in `tools.ts` already receives `extraEnv` (the PAPERCLIP_* env vars) but only passes them to `spawn()` as process-level env vars. The model must then correctly quote shell variable references -- which Qwen3 32B fails to do ~30% of the time. Pre-expanding these vars in the command string before `sh -c` eliminates all three quoting failure modes (single-quoted URL, single-quoted header, unquoted `&` in URL). The `expandEnvVars()` function already exists in `tools.ts` for `http_request` -- it can be adapted for `run_command` with a PAPERCLIP-only filter.

The tool result handling in `execute.ts` currently pushes raw results directly into the messages array (line 670-674) with no size limit beyond the 100K char `truncate()` in `tools.ts`. The context budget system exists (`context-budget.ts`) but only checks total context size before each LM Studio API call -- it does not prevent individual large results from accumulating. An 8K char truncation at result push time would cap each tool result before it enters the conversation.

**Primary recommendation:** Implement all four requirements as a single coordinated change to tools.ts, execute.ts, and prompt-builder.ts. The changes are independent of each other and can be implemented in any order, but should be deployed together for maximum impact.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** In `execRunCommand()` (packages/adapters/lmstudio-direct/src/server/tools.ts), before passing the command to `sh -c`, replace all `$PAPERCLIP_*` and `${PAPERCLIP_*}` patterns with their actual values from the env object.
- **D-02:** Only expand `PAPERCLIP_*` vars (not all env vars). This prevents breaking commands that intentionally reference other vars like `$HOME` or `$PATH`.
- **D-03:** Expansion should handle both `$PAPERCLIP_API_URL` and `${PAPERCLIP_API_URL}` syntaxes, with or without surrounding quotes.
- **D-04:** After expansion, the literal URL (e.g., `http://127.0.0.1:3100/api/agents/me`) appears in the command string. Single vs double quotes become irrelevant.
- **D-05:** In `execute.ts`, after tool execution and before pushing the result to messages, truncate results exceeding 8000 characters.
- **D-06:** Truncation format: if the result is a JSON array, count items and prepend "Showing first N chars of response (M items total). Use the data below, do not re-fetch." then truncate. If plain text, truncate with "... [truncated at 8000 chars]".
- **D-07:** The truncation applies to ALL tool results (run_command, http_request, read_file), not just specific tools.
- **D-08:** Do NOT truncate error messages -- only successful results. Error messages are usually short and critical for recovery.
- **D-09:** When the loop detector returns "warning" (2nd identical call), do NOT execute the tool. Instead, return a synthetic result without calling executeTool().
- **D-10:** The synthetic result should be: "BLOCKED: You already called {toolName} with these exact arguments. The result is identical to your previous call. Use the data you already have. If you need different data, change your arguments."
- **D-11:** This saves one full LM Studio inference round per loop (the model was ignoring the replaced result and generating a 3rd call anyway).
- **D-12:** Log the block: "[paperclip:lmstudio] BLOCKED duplicate call: {toolName} -- not executed"
- **D-13:** In the tool usage preamble (prompt-builder.ts), add: "For Paperclip API calls, prefer http_request over run_command. http_request handles authentication and env vars automatically. Use run_command only for non-HTTP commands (git, file operations, build tools)."
- **D-14:** This is a soft steer, not a hard block -- some agents may still use curl via run_command, which is now safe due to RELY-01.
- **D-15:** Measurement: run agents for 24 hours after deployment, check morning review. Target: failure rate < 10% (down from 41%).
- **D-16:** Specific checks: zero stuck_loop failures from shell quoting, zero LM Studio crashes from context overflow, loop detector blocks visible in logs.

### Claude's Discretion
- Exact regex pattern for PAPERCLIP_* expansion
- Whether to also expand the `$PAPERCLIP_API_KEY` value or mask it in logs
- The exact truncation message format
- Whether to add a unit test for the env var expansion

### Deferred Ideas (OUT OF SCOPE)
- Summary API endpoints (return counts + top items instead of full lists)
- Per-agent context budget (different maxContextTokens for CEO vs workers)
- Automatic recovery from LM Studio crashes (restart model and retry)
- Rate-based loop detection (same endpoint N times in M seconds regardless of args)
- Agent-specific tool restrictions (block run_command for API calls entirely)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| RELY-01 | Pre-expand PAPERCLIP_* env vars in run_command before shell execution | `expandEnvVars()` already exists for http_request; adapt with PAPERCLIP-only filter for run_command |
| RELY-02 | Truncate tool results exceeding 8000 chars before pushing to messages | Result push happens at execute.ts line 670-674; insert truncation between executeTool() return and messages.push() |
| RELY-03 | Block duplicate call execution on 2nd identical fingerprint (not just replace result) | Fingerprint check at execute.ts line 698-711 happens AFTER executeTool(); move check BEFORE executeTool() |
| RELY-04 | Steer agents toward http_request for API calls via prompt update | Insert recommendation in buildToolUsagePreamble() error handling section and update http_request tool description |
</phase_requirements>

## Architecture Patterns

### Current Code Flow (execute.ts tool call loop, lines 627-789)

```
for (toolCall of toolCalls):
  1. Parse tool args (safeParseArgs)               -- line 629
  2. Handle parse errors (consecutiveMalformed)     -- lines 631-651
  3. Emit tool_use event                            -- lines 655-661
  4. Log tool name                                  -- line 663
  5. EXECUTE THE TOOL (executeTool)                 -- line 665   <-- RELY-01 happens inside here
  6. Log result                                     -- lines 667-668
  7. Push result to messages                        -- lines 670-674   <-- RELY-02 intercept point
  8. HTTP 4xx nudge                                 -- lines 676-696
  9. Fingerprint loop detection                     -- lines 698-751   <-- RELY-03 must move BEFORE step 5
  10. Endpoint repetition detection                 -- lines 754-788
```

### Target Code Flow (after all four requirements)

```
for (toolCall of toolCalls):
  1. Parse tool args (safeParseArgs)
  2. Handle parse errors (consecutiveMalformed)
  3. [NEW] Fingerprint check BEFORE execution       -- RELY-03
     if "warning": skip executeTool(), use synthetic result
     if "loop": terminate run
     if "ok": proceed
  4. Emit tool_use event
  5. Log tool name
  6. EXECUTE THE TOOL (executeTool)                  -- RELY-01 happens inside execRunCommand()
  7. Log result
  8. [NEW] Truncate result if > 8000 chars           -- RELY-02
  9. Push (possibly truncated) result to messages
  10. HTTP 4xx nudge
  11. Endpoint repetition detection
```

### Key Insertion Points

**RELY-01 (tools.ts, execRunCommand function, line 265-323):**
- Insert env var pre-expansion after `const command = String(args.command ?? "");` (line 266)
- Before the `spawn("sh", ["-c", command], ...)` call (line 275)
- The `extraEnv` parameter already carries PAPERCLIP_* vars

**RELY-02 (execute.ts, between lines 665 and 670):**
- After `const result = await executeTool(...)` returns
- Before `messages.push({ role: "tool", ... content: result })`
- Must check if result looks like an error before truncating

**RELY-03 (execute.ts, before line 665):**
- Move fingerprint check from line 698 to before line 665
- When "warning" returned: skip executeTool(), set result to synthetic message
- When "loop" returned: terminate (same logic as current lines 713-751)
- When "ok": proceed to executeTool() as normal

**RELY-04 (prompt-builder.ts, buildToolUsagePreamble function, line 253-336):**
- Update `## Error Handling` section (around line 298-306) to add http_request recommendation
- Also update http_request tool description in tools.ts (line 155-156) to remove "prefer run_command with curl"

### Pattern: execRunCommand env var pre-expansion (RELY-01)

```typescript
// In execRunCommand, after extracting command string, before spawn:
function execRunCommand(args: ToolArgs, defaultCwd: string, extraEnv?: Record<string, string>): Promise<string> {
  let command = String(args.command ?? "");
  const cmdCwd = args.cwd ? resolvePath(String(args.cwd), defaultCwd) : defaultCwd;
  const timeoutMs = typeof args.timeout_ms === "number" ? args.timeout_ms : 30_000;

  // RELY-01: Pre-expand PAPERCLIP_* env vars so quoting style doesn't matter
  if (extraEnv) {
    for (const [key, value] of Object.entries(extraEnv)) {
      if (key.startsWith("PAPERCLIP_")) {
        // Match both $VARNAME and ${VARNAME} forms
        command = command.replaceAll(`\${${key}}`, value);
        command = command.replaceAll(`$${key}`, value);
      }
    }
  }

  return new Promise((resolve) => {
    // ... spawn("sh", ["-c", command], ...) unchanged
  });
}
```

**Why `replaceAll` instead of regex:** The variable names are known literal strings from the env object -- no regex needed. `replaceAll` is simpler, faster, and has no risk of regex injection. It handles all occurrences including inside single quotes, double quotes, and unquoted positions.

**Why iterate extraEnv (not use a single regex):** The `extraEnv` object contains the exact set of PAPERCLIP_* vars available for this run. Iterating over it means we only expand vars that actually have values. A regex approach would need to match `$PAPERCLIP_(\w+)`, then look up the value -- same result but more complex.

**Ordering matters:** Must replace `${KEY}` before `$KEY` to avoid partial matches. If we replace `$PAPERCLIP_API_URL` first, the string `${PAPERCLIP_API_URL}` would become `${http://127.0.0.1:3100}` (partial replacement of the `$PAPERCLIP_API_URL` inside the braces). By doing `${KEY}` first, we handle the braced form completely, then the bare form catches any remaining unbraced references.

### Pattern: Tool result truncation (RELY-02)

```typescript
// In execute.ts, after executeTool returns and before messages.push:
const TOOL_RESULT_MAX_CHARS = 8000;

function truncateToolResult(result: string): string {
  if (result.length <= TOOL_RESULT_MAX_CHARS) return result;

  // Don't truncate error messages
  if (result.startsWith("Error") || result.startsWith("BLOCKED")) return result;

  // Check if it's a JSON array response (common for API list endpoints)
  const trimmed = result.trimStart();
  if (trimmed.startsWith("[") || (trimmed.includes('"results"') && trimmed.includes("["))) {
    // Try to count items in the array
    const arrayMatch = trimmed.match(/^\[/);
    if (arrayMatch) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          const itemCount = parsed.length;
          const truncated = result.slice(0, TOOL_RESULT_MAX_CHARS);
          return `Showing first ${TOOL_RESULT_MAX_CHARS} chars of response (${itemCount} items total). ` +
            `Use the data below, do not re-fetch.\n${truncated}`;
        }
      } catch {
        // JSON parse may fail on very large responses -- fall through to plain truncation
      }
    }
  }

  // Also check for JSON array inside an HTTP response (http_request returns "HTTP 200 OK\nHeaders:...\n\n[...]")
  const bodyStart = result.indexOf("\n\n");
  if (bodyStart > 0) {
    const body = result.slice(bodyStart + 2).trimStart();
    if (body.startsWith("[")) {
      try {
        const parsed = JSON.parse(body);
        if (Array.isArray(parsed)) {
          const itemCount = parsed.length;
          const truncated = result.slice(0, TOOL_RESULT_MAX_CHARS);
          return `Showing first ${TOOL_RESULT_MAX_CHARS} chars of response (${itemCount} items total). ` +
            `Use the data below, do not re-fetch.\n${truncated}`;
        }
      } catch {
        // Fall through
      }
    }
  }

  return result.slice(0, TOOL_RESULT_MAX_CHARS) + `\n... [truncated at ${TOOL_RESULT_MAX_CHARS} chars]`;
}
```

**Note on JSON array counting:** The context says to count items and report the total. However, parsing a 50K+ character JSON string just to count items is wasteful. A practical approach: try `JSON.parse` on the result -- if it succeeds and is an array, report `array.length`. If the JSON is too large to parse (will it be? the tools.ts `truncate()` caps at 100K chars, and JSON.parse handles that fine on Node.js), fall through to plain truncation. The planner should decide whether the overhead is acceptable.

**Actually, a simpler approach for item counting:** Rather than parsing the full JSON, count occurrences of `"id":` at the top level. This is a reasonable heuristic for Paperclip API responses (every issue/agent/goal has an `id` field). But this is fragile. The JSON.parse approach is more reliable since 100K chars is well within Node.js limits.

### Pattern: Duplicate call blocking (RELY-03)

```typescript
// In execute.ts, BEFORE executeTool call:
// Check fingerprint BEFORE execution to avoid wasting inference time
const fpResult = loopDetector.checkFingerprint(toolName, toolArgs);
if (fpResult === "warning") {
  // Block execution entirely -- don't call executeTool()
  const syntheticResult = `BLOCKED: You already called ${toolName} with these exact arguments. ` +
    `The result is identical to your previous call. Use the data you already have. ` +
    `If you need different data, change your arguments.`;
  await onLog("stderr", `[paperclip:lmstudio] BLOCKED duplicate call: ${toolName} -- not executed\n`);
  messages.push({
    role: "tool",
    tool_call_id: toolCall.id,
    content: syntheticResult,
  });
  continue; // Skip to next tool call in the batch
}
if (fpResult === "loop") {
  // Terminate run (same logic as current lines 713-751)
  // ...
}

// Only execute if fingerprint check returned "ok"
const result = await executeTool(toolName, toolArgs, cwd, env, { readOnly: isFallbackWorkspace });
```

**Key structural change:** The fingerprint check currently happens AFTER execution at lines 698-711. It must move BEFORE the `executeTool()` call. This means removing the fingerprint check from its current position (lines 698-751) and inserting it before line 665.

**The "continue" semantics:** When blocking, we still need to push a tool result message (LM Studio expects a tool result for every tool_call). The `continue` skips to the next tool call in the current turn's batch. This is correct -- the model gets the synthetic result and will (hopefully) try something different on the next turn.

### Anti-Patterns to Avoid

- **Do not expand ALL env vars** -- only PAPERCLIP_* prefixed ones. Expanding `$HOME`, `$PATH`, `$USER` etc. would break legitimate shell commands that rely on those vars being expanded by the shell at runtime (or intentionally reference other processes' env).
- **Do not parse the command to find variable positions** -- string replacement is sufficient. The agent might write `$PAPERCLIP_API_URL` inside single quotes, double quotes, or unquoted. In all cases, the replacement works because it operates on the string level before the shell sees it.
- **Do not truncate error results** -- error messages from tool execution are typically short and contain diagnostic information the model needs to self-correct.
- **Do not change the loop detector threshold** -- the fingerprint threshold of 3 is correct. The fix is to block at 2 (warning) instead of executing, not to increase the threshold.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Env var expansion regex | Custom regex for PAPERCLIP vars | `String.replaceAll()` with iteration over known env keys | Simpler, no regex escaping needed, handles all positions |
| JSON item counting | Manual string parsing to count array items | `JSON.parse()` + `Array.isArray()` check | 100K char JSON parses in <1ms on Node.js; regex counting is fragile |
| Token estimation | Character-by-character counting | Existing `checkContextBudget()` with `CHARS_PER_TOKEN = 4` heuristic | Already built and tested |

## Common Pitfalls

### Pitfall 1: Partial variable name matching in pre-expansion
**What goes wrong:** If you expand `$PAPERCLIP_API` before `$PAPERCLIP_API_URL`, the URL var gets partially matched. The command `curl $PAPERCLIP_API_URL/api/agents/me` becomes `curl http://127.0.0.1:3100_URL/api/agents/me`.
**Why it happens:** Shorter variable names are prefixes of longer ones.
**How to avoid:** Sort env var keys by length descending before replacement, OR use `replaceAll` with the `${KEY}` form first (which has explicit boundaries), then the `$KEY` form. Even simpler: replace `${KEY}` first for all keys, then replace `$KEY` using a word-boundary-aware approach. The safest is to sort by key length descending and do bare `$KEY` replacements in that order.
**Warning signs:** Partially expanded URLs in agent logs (e.g., `http://127.0.0.1:3100_URL`).

**Recommended approach:** Replace `${KEY}` for all keys first (braces provide natural boundaries). Then sort remaining keys by length descending and replace `$KEY` forms. This handles cases like `$PAPERCLIP_API_URL` vs `$PAPERCLIP_API_KEY` correctly -- the longer name is replaced first.

### Pitfall 2: Truncating JSON mid-object breaks model parsing
**What goes wrong:** An 8000-char truncation might cut in the middle of a JSON object: `[{"id":"abc","title":"Write ar` -- the model receives broken JSON and can't extract the last item.
**Why it happens:** Fixed character limit doesn't respect JSON structure boundaries.
**How to avoid:** The truncation message explicitly tells the model "use the data below" -- even partial data has useful items. The model should parse complete items and ignore the truncated last one. Adding a clear marker (`... [truncated]`) helps the model understand where valid data ends. Do NOT try to find a clean JSON boundary -- it adds complexity for minimal benefit.
**Warning signs:** Model re-fetches after receiving truncated data (look for the same endpoint called again after a truncated result).

### Pitfall 3: Blocking legitimate repeated calls
**What goes wrong:** The fingerprint check blocks a second call to the same tool with the same args even when it's legitimate (e.g., polling for a status change, or calling `run_command` with `git status` before and after a commit).
**Why it happens:** The fingerprint is a hash of toolName + JSON.stringify(toolArgs) -- identical args always produce the same hash.
**How to avoid:** The loop detector already resets on any different call between identical ones (line 23-26 in loop-detector.ts: `if (fp !== this.lastFingerprint) { consecutiveFingerprints = 1; }`). So `git status` -> `git commit` -> `git status` would NOT trigger a warning -- the `git commit` in between resets the counter. Only truly CONSECUTIVE identical calls are blocked. This covers the overwhelming majority of legitimate use cases. The debug analysis shows 0 cases of legitimate consecutive identical calls in the failure data.
**Warning signs:** Agents reporting "BLOCKED" on non-loop operations. Monitor the log message from D-12.

### Pitfall 4: PAPERCLIP_API_KEY value appearing in logs after expansion
**What goes wrong:** After pre-expansion, the command string contains the literal API key (e.g., `curl ... -H "Authorization: Bearer eyJ..."`. If the command is logged, the key is exposed in heartbeat run logs.
**Why it happens:** The command now has the key inlined instead of referencing `$PAPERCLIP_API_KEY`.
**How to avoid:** The `logResult` line in execute.ts (line 667) only logs the first 500 chars of the RESULT, not the command. The command itself is only logged via the `tool: run_command` line (line 663) which doesn't include args. The detailed tool_use event (lines 655-661) does include args -- but those show the pre-expansion command, not the expanded one. So the expansion happens inside `execRunCommand()` which is never directly logged. This is safe by default. However, the extraEnv is passed to spawn() -- if a child process inherits and logs it, that's outside Paperclip's control (and already true today). No additional risk.

### Pitfall 5: Loop detector test suite is out of date
**What goes wrong:** The existing `loop-detector.test.ts` has 3 failing tests because it was written before the "warning" return value was added. If the planner creates a task to update tests, they must fix these.
**Why it happens:** The warning feature (return "warning" at consecutiveFingerprints === FINGERPRINT_LOOP_THRESHOLD - 1) was added to the loop-detector code but the test file was not updated to account for it.
**Evidence:** Running `pnpm vitest run packages/adapters/lmstudio-direct/src/server/loop-detector.test.ts` shows 3 failures: tests expecting "ok" on the 2nd identical call now get "warning".
**How to avoid:** Update the test assertions to expect "warning" on the 2nd consecutive identical call.

## Code Examples

### Existing expandEnvVars (tools.ts line 384-392) -- reference for RELY-01

```typescript
// Source: packages/adapters/lmstudio-direct/src/server/tools.ts:384-392
function expandEnvVars(str: string, runtimeEnv?: Record<string, string>): string {
  return str.replace(
    /\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*)/g,
    (_, braced, bare) => {
      const name = braced || bare;
      return runtimeEnv?.[name] ?? process.env[name] ?? "";
    },
  );
}
```

This function expands ALL env vars. For RELY-01, we need a PAPERCLIP-only variant. Two approaches:

**Approach A (recommended): Iterate known keys with replaceAll**
```typescript
if (extraEnv) {
  // Sort by key length descending to avoid partial matches
  const sortedKeys = Object.keys(extraEnv)
    .filter(k => k.startsWith("PAPERCLIP_"))
    .sort((a, b) => b.length - a.length);
  for (const key of sortedKeys) {
    const value = extraEnv[key]!;
    command = command.replaceAll(`\${${key}}`, value);
    command = command.replaceAll(`$${key}`, value);
  }
}
```

**Approach B: Regex with PAPERCLIP filter**
```typescript
if (extraEnv) {
  command = command.replace(
    /\$\{(PAPERCLIP_[A-Za-z0-9_]*)\}|\$(PAPERCLIP_[A-Za-z0-9_]*)/g,
    (_, braced, bare) => {
      const name = braced || bare;
      return extraEnv[name] ?? "";
    },
  );
}
```

**Recommendation: Approach A.** It's more explicit, handles key-length ordering naturally, and avoids regex complexity. The regex in Approach B has a subtle issue: `$PAPERCLIP_API` inside `$PAPERCLIP_API_URL` -- the regex engine matches left-to-right and would match `$PAPERCLIP_API_URL` first (greedy by default), so it actually works. But `replaceAll` with sorted keys is easier to reason about.

Actually, Approach B with regex is cleaner for one reason: the regex matches as a single pass with greedy matching on the variable name, so `$PAPERCLIP_API_URL` is matched as one token and won't partially match `$PAPERCLIP_API`. The regex `\$(PAPERCLIP_[A-Za-z0-9_]*)` greedily consumes all word characters after `PAPERCLIP_`, so it captures the full `PAPERCLIP_API_URL`. This is the same pattern already used in `expandEnvVars` and proven to work.

**Final recommendation: Approach B (regex).** It matches the existing codebase pattern (`expandEnvVars` uses the same regex structure), is a single pass, and handles the partial-match problem by design.

### Current tool result push (execute.ts line 665-674) -- RELY-02 insertion point

```typescript
// Source: packages/adapters/lmstudio-direct/src/server/execute.ts:665-674
const result = await executeTool(toolName, toolArgs, cwd, env, { readOnly: isFallbackWorkspace });

const logResult = result.length > 500 ? result.slice(0, 500) + "..." : result;
await onLog("stderr", `[paperclip:lmstudio] result: ${logResult}\n`);

messages.push({
  role: "tool",
  tool_call_id: toolCall.id,
  content: result,  // <-- RELY-02: truncate before pushing
});
```

### Current fingerprint handling (execute.ts line 698-711) -- RELY-03 must move BEFORE execution

```typescript
// Source: packages/adapters/lmstudio-direct/src/server/execute.ts:698-711
// This currently happens AFTER executeTool() -- must move before it
if (!parseError) {
  const fpResult = loopDetector.checkFingerprint(toolName, toolArgs);
  if (fpResult === "warning") {
    // Replace the tool result with a redirect
    const lastMsg = messages[messages.length - 1];
    if (lastMsg && lastMsg.role === "tool") {
      lastMsg.content =
        `DUPLICATE CALL BLOCKED. You called ${toolName} with identical arguments twice in a row. ...`;
    }
  } else if (fpResult === "loop") {
    // ... terminate run
  }
}
```

### http_request tool description (tools.ts line 155-156) -- RELY-04 must update

```typescript
// Source: packages/adapters/lmstudio-direct/src/server/tools.ts:155-156
// CURRENT (wrong advice):
description: "Make an HTTP request. Supports $ENV_VAR expansion in URLs and headers. " +
  "For Paperclip API calls, prefer run_command with curl (handles auth headers and env vars natively).",

// SHOULD BECOME (RELY-04):
description: "Make an HTTP request. Supports $ENV_VAR expansion in URLs and headers. " +
  "For Paperclip API calls, prefer http_request over run_command (handles auth and env vars automatically).",
```

### Prompt-builder error handling section (prompt-builder.ts line 298-306) -- RELY-04 insertion point

```typescript
// Source: packages/adapters/lmstudio-direct/src/server/prompt-builder.ts:298-306
// Add after "Do NOT retry the same failing command more than 2 times" (line 303):

// NEW (RELY-04):
// ## API Call Best Practice
// For Paperclip API calls, prefer http_request over run_command.
// http_request handles authentication and env vars automatically.
// Use run_command only for non-HTTP commands (git, file operations, build tools).
```

### PAPERCLIP_* env vars available at runtime

Based on `buildPaperclipEnv()` in adapter-utils and the env setup in execute.ts (lines 245-290):

| Env Var | Source | Always Present |
|---------|--------|----------------|
| `PAPERCLIP_AGENT_ID` | buildPaperclipEnv | Yes |
| `PAPERCLIP_COMPANY_ID` | buildPaperclipEnv | Yes |
| `PAPERCLIP_API_URL` | buildPaperclipEnv | Yes |
| `PAPERCLIP_RUN_ID` | execute.ts line 246 | Yes |
| `PAPERCLIP_API_KEY` | execute.ts line 289 (from authToken) | Yes (when auth configured) |
| `PAPERCLIP_TASK_ID` | execute.ts line 269 | Only when task/issue exists |
| `PAPERCLIP_WAKE_REASON` | execute.ts line 270 | Only when reason exists |
| `PAPERCLIP_WAKE_COMMENT_ID` | execute.ts line 271 | Only when comment exists |
| `PAPERCLIP_APPROVAL_ID` | execute.ts line 272 | Only when approval exists |
| `PAPERCLIP_APPROVAL_STATUS` | execute.ts line 273 | Only when approval exists |
| `PAPERCLIP_WORKSPACE_CWD` | execute.ts line 274 | Only with workspace |
| `PAPERCLIP_WORKSPACE_ID` | execute.ts line 275 | Only with workspace |
| `PAPERCLIP_WORKSPACE_REPO_URL` | execute.ts line 276 | Only with workspace |
| `PAPERCLIP_WORKSPACE_REPO_REF` | execute.ts line 277 | Only with workspace |
| `PAPERCLIP_WORKSPACE_BRANCH` | execute.ts line 280 | Only with workspace |

The five commonly used in curl commands (and thus the highest-impact for RELY-01) are: `PAPERCLIP_API_URL`, `PAPERCLIP_API_KEY`, `PAPERCLIP_AGENT_ID`, `PAPERCLIP_COMPANY_ID`, and `PAPERCLIP_RUN_ID`.

## Edge Cases Analyzed

### Edge Case 1: PAPERCLIP_API_KEY contains special shell characters after expansion

The API key value is a JWT token (e.g., `eyJhbGciOiJIUzI1NiIs...`). JWTs contain only base64url characters (`A-Za-z0-9_-`) and dots. No shell-special characters. The API URL is `http://127.0.0.1:3100` -- no special characters. Agent ID and Company ID are UUIDs (`0d95d5f0-...`) -- only hex characters and hyphens. None of these values contain characters that would be interpreted by `sh -c` (no spaces, backticks, semicolons, pipes, parentheses, etc.).

**Verdict:** No shell injection risk from expanding PAPERCLIP_* values. Confidence: HIGH.

### Edge Case 2: Truncation breaks JSON parsing if model tries to parse

If the model receives a truncated JSON array like:
```json
Showing first 8000 chars of response (15 items total). Use the data below, do not re-fetch.
[{"id":"abc-123","title":"Write article","status":"todo"},{"id":"def-456","title":"Review QA",
```

The model cannot JSON.parse this. But it doesn't need to -- the model reads natural language, not structured data. It can extract the `"id"` values from the text. The debug analysis shows agents successfully extract issue IDs from much messier outputs (curl stdout with headers mixed in). The prefix message "Use the data below, do not re-fetch" is the critical part -- it prevents the re-fetch loop.

**Verdict:** Truncated JSON is usable by the model. The prefix instruction is more important than clean JSON boundaries.

### Edge Case 3: Command legitimately needs to be called twice

Example: `git status` before and after a commit. The fingerprint check uses a hash of `toolName + JSON.stringify(toolArgs)`. Two calls to `run_command` with `{"command": "git status"}` produce the same hash. BUT the loop detector only triggers on CONSECUTIVE identical calls (line 22-27 in loop-detector.ts). If there's any different call between them, the counter resets. So `git status -> git commit -> git status` produces: hash1 (count=1), hash2 (count=1), hash1 (count=1) -- no warning.

The only risky case is `git status -> git status` with no intervening call. In practice, agents always do something between status checks. The debug analysis confirms zero false positives in the failure data.

**Verdict:** Legitimate consecutive identical calls are extremely rare and not observed in production data. The blocking approach is safe.

### Edge Case 4: Tools besides run_command and http_request that could loop

Looking at the tool definitions in tools.ts:
- `read_file` -- reading the same file twice in a row is a loop pattern (model forgot it already read it)
- `list_directory` -- same directory twice is a loop
- `write_file` -- writing the same file twice with same content is unusual but not necessarily wrong (idempotent)
- `edit_file` -- editing the same file with the same old/new strings twice would fail (old_string wouldn't be found the second time)
- `glob_files` / `grep_files` -- same search twice is a loop
- `web_search` / `web_fetch` -- same search/URL twice could be legitimate (checking for updates) but unlikely in a heartbeat

The fingerprint check applies to ALL tools (line 700: `loopDetector.checkFingerprint(toolName, toolArgs)`). The blocking change (RELY-03) will affect all tools, not just run_command and http_request. This is correct behavior -- the debug analysis shows loops in all categories, and no tool has a legitimate reason to be called twice consecutively with identical args.

**Verdict:** Blocking applies to all tools. This is correct and desired.

### Edge Case 5: Pre-expansion inside heredocs or complex shell constructs

Example: `cat <<EOF\n$PAPERCLIP_API_URL\nEOF` -- the `$PAPERCLIP_API_URL` is inside a heredoc. After pre-expansion, it becomes `cat <<EOF\nhttp://127.0.0.1:3100\nEOF` -- which is valid. The pre-expansion doesn't care about shell syntax -- it's a dumb string replacement. This is actually an advantage: even shell constructs where vars normally wouldn't expand (inside single quotes) get expanded correctly.

**Verdict:** Pre-expansion works correctly inside any shell construct because it operates before the shell sees the command.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| No loop detection | Fingerprint + endpoint + no-progress detection | Phase 8 (2026-03-22) | Catches loops but doesn't prevent execution |
| No context budget | Context budget abort at 96.875% | Phase 8 (2026-03-22) | Prevents some crashes but doesn't reduce context growth |
| Replace tool result on loop warning | (RELY-03) Block execution before calling tool | This phase | Saves one LM Studio inference round per loop |
| Rely on model to quote vars correctly | (RELY-01) Pre-expand PAPERCLIP_* vars | This phase | Eliminates quoting failures entirely |

## Open Questions

1. **JSON array counting on http_request responses**
   - What we know: http_request returns `HTTP 200 OK\nHeaders: {...}\n\n[body]` -- the JSON array is after the HTTP headers
   - What's unclear: Should truncation include the HTTP status/headers line, or only count body chars?
   - Recommendation: Truncate the entire result string (headers + body) to 8000 chars. The headers are short (~200-300 chars) and contain useful info (status code). This is the simplest approach.

2. **Should PAPERCLIP_API_KEY be masked in expanded commands for logging?**
   - What we know: The expanded command string is NOT logged directly (execute.ts line 663 only logs tool name, not args). The tool_use event (line 655-661) contains the PRE-expansion args. The result logging (line 667) only shows the result, not the command.
   - Recommendation: No masking needed. The expanded command exists only in memory inside `execRunCommand()` and is passed to `sh -c`. It never appears in any log path.

3. **Existing loop-detector tests are failing**
   - What we know: 3 tests in `loop-detector.test.ts` fail because the "warning" return value was added after the tests were written
   - Recommendation: Fix the tests as part of this phase (they test the code we're modifying). Update expected values: 2nd consecutive identical call should expect "warning", not "ok". Add new test for "warning" at exactly threshold-1.

## Sources

### Primary (HIGH confidence)
- `packages/adapters/lmstudio-direct/src/server/tools.ts` -- full source read, execRunCommand (line 265-323), expandEnvVars (line 384-392), executeTool (line 607-660)
- `packages/adapters/lmstudio-direct/src/server/execute.ts` -- full source read, tool execution loop (lines 627-789), fingerprint check (lines 698-751)
- `packages/adapters/lmstudio-direct/src/server/prompt-builder.ts` -- full source read, buildToolUsagePreamble (lines 253-336)
- `packages/adapters/lmstudio-direct/src/server/loop-detector.ts` -- full source read, checkFingerprint logic
- `packages/adapters/lmstudio-direct/src/server/context-budget.ts` -- full source read, budget thresholds
- `packages/adapter-utils/src/server-utils.ts` -- buildPaperclipEnv (lines 204-222), env var inventory

### Secondary (HIGH confidence -- project-internal debug analysis)
- `.planning/debug/cos-failure-analysis.md` -- context overflow evidence (100K-136K tokens)
- `.planning/debug/cmo-failure-analysis.md` -- stuck_loop evidence (60% of CMO failures, warning redirect ignored 100%)
- `.planning/debug/content-writer-failure-analysis.md` -- shell quoting evidence (3 of 4 stuck_loops from quoting)

### Test validation (HIGH confidence)
- `packages/adapters/lmstudio-direct/src/server/loop-detector.test.ts` -- verified 3 failing tests due to warning feature mismatch

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH -- all changes are within existing codebase modules, no new dependencies
- Architecture: HIGH -- exact line numbers, function signatures, and data flows verified from source
- Pitfalls: HIGH -- edge cases analyzed against actual production failure data from debug reports

**Research date:** 2026-03-27
**Valid until:** Indefinite (internal adapter code, no external dependency changes)
