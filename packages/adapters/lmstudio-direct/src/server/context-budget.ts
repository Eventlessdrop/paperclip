// ---------------------------------------------------------------------------
// Context budget estimation for the lmstudio_direct adapter
//
// LM Studio's contextOverflowPolicy API is broken (issue #532), so Paperclip
// enforces the context window limit itself. The heuristic is 4 chars per
// token applied to the JSON-serialized messages array.
//
// Thresholds scale with the configured context window (default 128K).
// ---------------------------------------------------------------------------

export interface BudgetCheckResult {
  status: "ok" | "warn" | "abort";
  estimatedTokens: number;
}

export const CHARS_PER_TOKEN = 4;
export const DEFAULT_MAX_CONTEXT_TOKENS = 131_072;

export function getWarnThreshold(maxContext: number): number {
  return Math.floor(maxContext * 0.875); // 87.5% -- e.g. 114K of 128K
}

export function getAbortThreshold(maxContext: number): number {
  return Math.floor(maxContext * 0.96875); // 96.875% -- e.g. 124K of 128K
}

/**
 * Estimate token usage from the messages array and return a budget check result.
 *
 * @param messages - The conversation messages array
 * @param maxContextTokens - The model's context window size (default 128K)
 *
 * - "ok"    -- below warn threshold, safe to continue
 * - "warn"  -- approaching limit; emit a warning
 * - "abort" -- at limit, must abort gracefully before the API call
 */
export function checkContextBudget(
  messages: unknown[],
  maxContextTokens: number = DEFAULT_MAX_CONTEXT_TOKENS,
): BudgetCheckResult {
  const chars = JSON.stringify(messages).length;
  const estimatedTokens = Math.ceil(chars / CHARS_PER_TOKEN);

  if (estimatedTokens >= getAbortThreshold(maxContextTokens)) {
    return { status: "abort", estimatedTokens };
  }
  if (estimatedTokens >= getWarnThreshold(maxContextTokens)) {
    return { status: "warn", estimatedTokens };
  }
  return { status: "ok", estimatedTokens };
}
