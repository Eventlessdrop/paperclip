import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";

// Mock home-paths to use a temp directory
const tmpDir = path.join(os.tmpdir(), `paperclip-pid-test-${Date.now()}`);
vi.mock("../home-paths.js", () => ({
  resolvePaperclipInstanceRoot: () => tmpDir,
}));

// Mock logger
vi.mock("../middleware/logger.js", () => ({
  logger: {
    warn: vi.fn(),
    info: vi.fn(),
  },
}));

const { trackPid, untrackPid, reapOrphanedProcesses } = await import(
  "../services/pid-tracker.js"
);

describe("pid-tracker", () => {
  beforeEach(async () => {
    await fs.mkdir(tmpDir, { recursive: true });
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("tracks and untracks a PID", async () => {
    await trackPid("run-1", 12345);

    const raw = await fs.readFile(path.join(tmpDir, "running-pids.json"), "utf-8");
    const data = JSON.parse(raw);
    expect(data["run-1"]).toBeDefined();
    expect(data["run-1"].pid).toBe(12345);

    await untrackPid("run-1");

    const raw2 = await fs.readFile(path.join(tmpDir, "running-pids.json"), "utf-8");
    const data2 = JSON.parse(raw2);
    expect(data2["run-1"]).toBeUndefined();
  });

  it("handles missing PID file gracefully", async () => {
    // Should not throw when file doesn't exist
    await untrackPid("nonexistent");
    const result = await reapOrphanedProcesses();
    expect(result.killed).toEqual([]);
    expect(result.stale).toEqual([]);
  });

  it("marks dead PIDs as stale during reap", async () => {
    // Track a PID that definitely doesn't exist
    await trackPid("run-dead", 999999999);

    const result = await reapOrphanedProcesses();
    expect(result.stale).toContain("run-dead");
    expect(result.killed).toEqual([]);

    // PID file should be cleared after reap
    const raw = await fs.readFile(path.join(tmpDir, "running-pids.json"), "utf-8");
    expect(JSON.parse(raw)).toEqual({});
  });

  it("tracks multiple PIDs concurrently without losing entries", async () => {
    await Promise.all([
      trackPid("run-a", 111),
      trackPid("run-b", 222),
      trackPid("run-c", 333),
    ]);

    const raw = await fs.readFile(path.join(tmpDir, "running-pids.json"), "utf-8");
    const data = JSON.parse(raw);
    expect(Object.keys(data).length).toBe(3);
    expect(data["run-a"].pid).toBe(111);
    expect(data["run-b"].pid).toBe(222);
    expect(data["run-c"].pid).toBe(333);
  });

  it("reaps a detached process group even after the leader exits", async () => {
    if (process.platform === "win32") {
      return;
    }

    const childPidPath = path.join(tmpDir, "detached-child.pid");
    const leader = spawn(
      process.execPath,
      [
        "-e",
        `
          const fs = require("node:fs");
          const { spawn } = require("node:child_process");
          const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], {
            stdio: "ignore",
          });
          fs.writeFileSync(${JSON.stringify(childPidPath)}, String(child.pid));
          setTimeout(() => process.exit(0), 50);
        `,
      ],
      {
        detached: true,
        stdio: "ignore",
      },
    );

    expect(leader.pid).toBeTypeOf("number");
    await trackPid("run-detached", leader.pid!, { processGroupId: leader.pid! });

    await new Promise((resolve) => leader.on("exit", resolve));
    const childPid = Number.parseInt(await fs.readFile(childPidPath, "utf8"), 10);
    expect(Number.isInteger(childPid)).toBe(true);

    process.kill(childPid, 0);
    const result = await reapOrphanedProcesses();
    expect(result.killed).toContain(leader.pid);

    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(() => process.kill(childPid, 0)).toThrow();
  });
});
