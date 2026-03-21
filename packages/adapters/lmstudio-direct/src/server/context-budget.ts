// ---------------------------------------------------------------------------
// Context budget estimation for the lmstudio_direct adapter
//
// LM Studio's contextOverflowPolicy API is broken (issue #532), so Paperclip
// enforces the 32K context window limit itself. The heuristic is 4 chars per
// token applied to the JSON-serialized messages array.
// ---------------------------------------------------------------------------

export interface BudgetCheckResult {
  status: "ok" | "warn" | "abort";
  estimatedTokens: number;
}

export const CHARS_PER_TOKEN = 4;
export const WARN_TOKEN_THRESHOLD = 28_000;
export const ABORT_TOKEN_THRESHOLD = 31_000;

/**
 * Estimate token usage from the messages array and return a budget check result.
 *
 * - "ok"    -- below 28K tokens, safe to continue
 * - "warn"  -- 28K to 30,999 tokens, approaching the limit; emit a warning
 * - "abort" -- 31K+ tokens, must abort gracefully before the API call
 */
export function checkContextBudget(messages: unknown[]): BudgetCheckResult {
  const chars = JSON.stringify(messages).length;
  const estimatedTokens = Math.ceil(chars / CHARS_PER_TOKEN);

  if (estimatedTokens >= ABORT_TOKEN_THRESHOLD) {
    return { status: "abort", estimatedTokens };
  }
  if (estimatedTokens >= WARN_TOKEN_THRESHOLD) {
    return { status: "warn", estimatedTokens };
  }
  return { status: "ok", estimatedTokens };
}
