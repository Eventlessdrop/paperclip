import { describe, expect, it } from "vitest";
import {
  checkContextBudget,
  CHARS_PER_TOKEN,
  WARN_TOKEN_THRESHOLD,
  ABORT_TOKEN_THRESHOLD,
} from "./context-budget.js";

describe("checkContextBudget", () => {
  it("exports correct threshold constants", () => {
    expect(CHARS_PER_TOKEN).toBe(4);
    expect(WARN_TOKEN_THRESHOLD).toBe(28_000);
    expect(ABORT_TOKEN_THRESHOLD).toBe(31_000);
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

  it("returns status 'warn' for messages at exactly 28K estimated tokens", () => {
    // We need JSON.stringify(messages).length to be exactly 112000 chars (28000 * 4)
    // The serialized array has overhead, so we pad with a string of known length.
    // Target: 112000 chars total after JSON.stringify
    // [{"role":"user","content":""}] = 30 chars with empty content
    // So paddingLength = targetChars - 30
    const targetChars = WARN_TOKEN_THRESHOLD * CHARS_PER_TOKEN; // 112000
    const paddingLength = targetChars - 30; // fill exactly to boundary
    const messages = [{ role: "user", content: "x".repeat(paddingLength) }];
    const serialized = JSON.stringify(messages);
    expect(serialized.length).toBe(targetChars);
    const result = checkContextBudget(messages);
    expect(result.status).toBe("warn");
    expect(result.estimatedTokens).toBe(WARN_TOKEN_THRESHOLD);
  });

  it("returns status 'warn' for messages above warn but below abort threshold", () => {
    // ~29K tokens = 116000 chars
    const targetChars = 116_000;
    const paddingLength = targetChars - 29;
    const messages = [{ role: "user", content: "x".repeat(paddingLength) }];
    const result = checkContextBudget(messages);
    expect(result.status).toBe("warn");
    expect(result.estimatedTokens).toBeGreaterThanOrEqual(WARN_TOKEN_THRESHOLD);
    expect(result.estimatedTokens).toBeLessThan(ABORT_TOKEN_THRESHOLD);
  });

  it("returns status 'abort' for messages at exactly 31K estimated tokens", () => {
    // Target: 124000 chars total after JSON.stringify (31000 * 4)
    const targetChars = ABORT_TOKEN_THRESHOLD * CHARS_PER_TOKEN; // 124000
    const paddingLength = targetChars - 30;
    const messages = [{ role: "user", content: "x".repeat(paddingLength) }];
    const serialized = JSON.stringify(messages);
    expect(serialized.length).toBe(targetChars);
    const result = checkContextBudget(messages);
    expect(result.status).toBe("abort");
    expect(result.estimatedTokens).toBe(ABORT_TOKEN_THRESHOLD);
  });

  it("returns status 'abort' for messages significantly above 31K tokens", () => {
    // ~40K tokens = 160000 chars
    const targetChars = 160_000;
    const paddingLength = targetChars - 29;
    const messages = [{ role: "user", content: "x".repeat(paddingLength) }];
    const result = checkContextBudget(messages);
    expect(result.status).toBe("abort");
    expect(result.estimatedTokens).toBeGreaterThanOrEqual(ABORT_TOKEN_THRESHOLD);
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

  it("a single large message pushing over 31K returns abort", () => {
    // One very large message that pushes total over 31K tokens
    const largeContent = "x".repeat(140_000);
    const messages = [{ role: "user", content: largeContent }];
    const result = checkContextBudget(messages);
    expect(result.status).toBe("abort");
  });
});
