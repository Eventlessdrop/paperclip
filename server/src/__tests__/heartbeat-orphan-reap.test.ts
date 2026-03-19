import { describe, expect, it } from "vitest";
import { shouldReapHeartbeatRunAsOrphan } from "../services/heartbeat.ts";

const now = new Date("2026-03-15T00:00:00.000Z");

describe("shouldReapHeartbeatRunAsOrphan", () => {
  it("does not reap running runs by default", () => {
    expect(
      shouldReapHeartbeatRunAsOrphan({
        status: "running",
        updatedAt: new Date("2026-03-14T23:00:00.000Z"),
        now,
        staleThresholdMs: 5 * 60 * 1000,
      }),
    ).toBe(false);
  });

  it("reaps stale queued runs", () => {
    expect(
      shouldReapHeartbeatRunAsOrphan({
        status: "queued",
        updatedAt: new Date("2026-03-14T23:00:00.000Z"),
        now,
        staleThresholdMs: 5 * 60 * 1000,
      }),
    ).toBe(true);
  });

  it("does not reap fresh queued runs inside the threshold", () => {
    expect(
      shouldReapHeartbeatRunAsOrphan({
        status: "queued",
        updatedAt: new Date("2026-03-14T23:57:00.000Z"),
        now,
        staleThresholdMs: 5 * 60 * 1000,
      }),
    ).toBe(false);
  });

  it("does not reap tracked runs", () => {
    expect(
      shouldReapHeartbeatRunAsOrphan({
        status: "queued",
        updatedAt: new Date("2026-03-14T23:00:00.000Z"),
        now,
        staleThresholdMs: 5 * 60 * 1000,
        hasTrackedProcess: true,
      }),
    ).toBe(false);
  });

  it("can explicitly reap running runs when enabled", () => {
    expect(
      shouldReapHeartbeatRunAsOrphan({
        status: "running",
        updatedAt: new Date("2026-03-14T23:00:00.000Z"),
        now,
        staleThresholdMs: 5 * 60 * 1000,
        includeRunning: true,
      }),
    ).toBe(true);
  });
});
