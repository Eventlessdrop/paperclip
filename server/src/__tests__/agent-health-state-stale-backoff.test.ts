/**
 * Tests for clearStaleTransientBackoff -- auto-clear stale transient backoff entries.
 *
 * TDD RED phase: these tests describe the expected behavior before implementation.
 */
import { describe, expect, it, beforeEach } from "vitest";
import { clearStaleTransientBackoff, STALE_TRANSIENT_BACKOFF_MS } from "../services/agent-health-state.js";
import type { Db } from "@paperclipai/db";
import { agentHealthState } from "@paperclipai/db";

// Build a minimal mock DB that tracks updates
function buildMockDb(rows: Array<{
  agentId: string;
  consecutiveFailures: number;
  backoffUntil: Date | null;
  lastErrorCode: string | null;
  maxRetriesExceeded: number;
  updatedAt: Date;
}>) {
  const cleared: string[] = [];

  const mockDb = {
    _rows: rows,
    _cleared: cleared,
    update: (_table: typeof agentHealthState) => ({
      set: (_fields: Record<string, unknown>) => ({
        where: (_condition: unknown) => ({
          returning: (_cols: Record<string, unknown>) => {
            // Simulate the filter: agentId != "global", lastErrorCode in TRANSIENT_ERROR_CODES, updatedAt < cutoff, consecutiveFailures > 0
            const cutoff = new Date(Date.now() - STALE_TRANSIENT_BACKOFF_MS);
            const TRANSIENT_ERROR_CODES = new Set(["lmstudio_connection_error", "lmstudio_api_error"]);
            const matched = rows.filter(
              (r) =>
                r.agentId !== "global" &&
                r.lastErrorCode !== null &&
                TRANSIENT_ERROR_CODES.has(r.lastErrorCode) &&
                r.updatedAt < cutoff &&
                r.consecutiveFailures > 0,
            );
            for (const r of matched) {
              cleared.push(r.agentId);
            }
            return Promise.resolve(matched.map((r) => ({ agentId: r.agentId })));
          },
        }),
      }),
    }),
  };

  return mockDb as unknown as Db;
}

describe("STALE_TRANSIENT_BACKOFF_MS", () => {
  it("equals 12 hours in milliseconds", () => {
    expect(STALE_TRANSIENT_BACKOFF_MS).toBe(12 * 60 * 60 * 1000);
  });
});

describe("clearStaleTransientBackoff", () => {
  const now = new Date();
  const thirteenHoursAgo = new Date(now.getTime() - 13 * 60 * 60 * 1000);
  const elevenHoursAgo = new Date(now.getTime() - 11 * 60 * 60 * 1000);

  it("clears rows where lastErrorCode is lmstudio_connection_error and updatedAt > 12h ago", async () => {
    const db = buildMockDb([
      {
        agentId: "agent-1",
        consecutiveFailures: 2,
        backoffUntil: new Date(now.getTime() + 60000),
        lastErrorCode: "lmstudio_connection_error",
        maxRetriesExceeded: 0,
        updatedAt: thirteenHoursAgo,
      },
    ]);
    const count = await clearStaleTransientBackoff(db);
    expect(count).toBe(1);
  });

  it("clears rows where lastErrorCode is lmstudio_api_error and updatedAt > 12h ago", async () => {
    const db = buildMockDb([
      {
        agentId: "agent-2",
        consecutiveFailures: 3,
        backoffUntil: new Date(now.getTime() + 60000),
        lastErrorCode: "lmstudio_api_error",
        maxRetriesExceeded: 0,
        updatedAt: thirteenHoursAgo,
      },
    ]);
    const count = await clearStaleTransientBackoff(db);
    expect(count).toBe(1);
  });

  it("does NOT clear rows where lastErrorCode is a non-transient error code", async () => {
    const db = buildMockDb([
      {
        agentId: "agent-3",
        consecutiveFailures: 2,
        backoffUntil: new Date(now.getTime() + 60000),
        lastErrorCode: "stuck_loop",
        maxRetriesExceeded: 0,
        updatedAt: thirteenHoursAgo,
      },
      {
        agentId: "agent-4",
        consecutiveFailures: 2,
        backoffUntil: new Date(now.getTime() + 60000),
        lastErrorCode: "endpoint_repetition",
        maxRetriesExceeded: 0,
        updatedAt: thirteenHoursAgo,
      },
    ]);
    const count = await clearStaleTransientBackoff(db);
    expect(count).toBe(0);
  });

  it("does NOT clear rows where updatedAt is less than 12h old", async () => {
    const db = buildMockDb([
      {
        agentId: "agent-5",
        consecutiveFailures: 2,
        backoffUntil: new Date(now.getTime() + 60000),
        lastErrorCode: "lmstudio_connection_error",
        maxRetriesExceeded: 0,
        updatedAt: elevenHoursAgo,
      },
    ]);
    const count = await clearStaleTransientBackoff(db);
    expect(count).toBe(0);
  });

  it("does NOT clear the global sentinel row (agentId='global')", async () => {
    const db = buildMockDb([
      {
        agentId: "global",
        consecutiveFailures: 1,
        backoffUntil: new Date(now.getTime() + 60000),
        lastErrorCode: "lmstudio_connection_error",
        maxRetriesExceeded: 0,
        updatedAt: thirteenHoursAgo,
      },
    ]);
    const count = await clearStaleTransientBackoff(db);
    expect(count).toBe(0);
  });
});
