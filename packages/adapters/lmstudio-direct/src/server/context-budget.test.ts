import { describe, expect, it } from "vitest";
import {
  checkContextBudget,
  CHARS_PER_TOKEN,
  DEFAULT_MAX_CONTEXT_TOKENS,
  getWarnThreshold,
  getAbortThreshold,
} from "./context-budget.js";

describe("checkContextBudget", () => {
  it("exports correct constants", () => {
    expect(CHARS_PER_TOKEN).toBe(4);
    expect(DEFAULT_MAX_CONTEXT_TOKENS).toBe(131_072);
  });

  it("threshold functions scale with context window", () => {
    // 128K context
    expect(getWarnThreshold(131_072)).toBe(114_688);
    expect(getAbortThreshold(131_072)).toBe(126_976);
    // 32K context (old behavior)
    expect(getWarnThreshold(32_000)).toBe(28_000);
    expect(getAbortThreshold(32_000)).toBe(31_000);
  });

  it("returns status 'ok' for an empty messages array", () => {
    const result = checkContextBudget([]);
    expect(result.status).toBe("ok");
    expect(result.estimatedTokens).toBe(Math.ceil(JSON.stringify([]).length / 4));
  });

  it("returns status 'ok' for messages well below the warn threshold", () => {
    const messages = [{ role: "user", content: "Hello" }];
    const result = checkContextBudget(messages);
    expect(result.status).toBe("ok");
    expect(result.estimatedTokens).toBe(Math.ceil(JSON.stringify(messages).length / 4));
  });

  it("returns status 'warn' at the warn threshold for default 128K context", () => {
    const warnThreshold = getWarnThreshold(DEFAULT_MAX_CONTEXT_TOKENS);
    const targetChars = warnThreshold * CHARS_PER_TOKEN;
    const paddingLength = targetChars - 30;
    const messages = [{ role: "user", content: "x".repeat(paddingLength) }];
    const result = checkContextBudget(messages);
    expect(result.status).toBe("warn");
    expect(result.estimatedTokens).toBe(warnThreshold);
  });

  it("returns status 'abort' at the abort threshold for default 128K context", () => {
    const abortThreshold = getAbortThreshold(DEFAULT_MAX_CONTEXT_TOKENS);
    const targetChars = abortThreshold * CHARS_PER_TOKEN;
    const paddingLength = targetChars - 30;
    const messages = [{ role: "user", content: "x".repeat(paddingLength) }];
    const serialized = JSON.stringify(messages);
    expect(serialized.length).toBe(targetChars);
    const result = checkContextBudget(messages);
    expect(result.status).toBe("abort");
    expect(result.estimatedTokens).toBe(abortThreshold);
  });

  it("respects custom maxContextTokens parameter", () => {
    // With a 32K context window, 28K should warn (same as old 32K behavior)
    const targetChars = 28_000 * CHARS_PER_TOKEN;
    const paddingLength = targetChars - 30;
    const messages = [{ role: "user", content: "x".repeat(paddingLength) }];
    const result = checkContextBudget(messages, 32_000);
    expect(result.status).toBe("warn");
  });

  it("a message below 32K warn threshold is ok at 128K context", () => {
    // 29K tokens would have warned at 32K context but is fine at 128K
    const targetChars = 29_000 * CHARS_PER_TOKEN;
    const paddingLength = targetChars - 29;
    const messages = [{ role: "user", content: "x".repeat(paddingLength) }];
    const result = checkContextBudget(messages);
    expect(result.status).toBe("ok");
  });

  it("estimatedTokens equals Math.ceil(JSON.stringify(messages).length / CHARS_PER_TOKEN)", () => {
    const messages = [
      { role: "system", content: "You are a helpful assistant." },
      { role: "user", content: "What is the capital of France?" },
      { role: "assistant", content: "Paris is the capital of France." },
    ];
    const expected = Math.ceil(JSON.stringify(messages).length / CHARS_PER_TOKEN);
    const result = checkContextBudget(messages);
    expect(result.estimatedTokens).toBe(expected);
  });

  it("a single large message pushing over 128K returns abort", () => {
    const abortThreshold = getAbortThreshold(DEFAULT_MAX_CONTEXT_TOKENS);
    const largeContent = "x".repeat(abortThreshold * CHARS_PER_TOKEN + 1000);
    const messages = [{ role: "user", content: largeContent }];
    const result = checkContextBudget(messages);
    expect(result.status).toBe("abort");
  });
});
