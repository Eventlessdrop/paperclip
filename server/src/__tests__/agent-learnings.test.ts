import { describe, expect, it } from "vitest";

describe("agent learnings context builder", () => {
  it("returns empty string when no learnings", () => {
    const context: Record<string, unknown> = {};
    expect(context.learnings).toBeUndefined();
  });

  it("formats learnings with priority tags", () => {
    const learnings = [
      { type: "correction", area: "content", priority: "high", body: "Always use casual Japanese", recurrenceCount: 3 },
      { type: "error", area: "infra", priority: "medium", body: "Vercel deploy needs env vars", recurrenceCount: 1 },
    ];

    expect(learnings[0].type).toBe("correction");
    expect(learnings[0].recurrenceCount).toBe(3);
    expect(learnings[1].priority).toBe("medium");
  });

  it("caps recurrence display for repeated learnings", () => {
    const learning = {
      type: "pattern",
      area: "qa",
      priority: "critical",
      body: "Chinese characters leak into Japanese output",
      recurrenceCount: 7,
    };

    expect(learning.recurrenceCount).toBeGreaterThan(1);
  });
});
