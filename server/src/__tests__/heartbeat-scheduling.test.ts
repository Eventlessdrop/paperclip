import { describe, expect, it } from "vitest";
import {
  shouldSkipAgentEnqueue,
  isTerminalIssueStatus,
  TERMINAL_ISSUE_STATUSES,
  ACTIVE_ISSUE_STATUSES_FOR_PRECHECK,
} from "../services/heartbeat.ts";

describe("shouldSkipAgentEnqueue (SCHED-01)", () => {
  it("returns true when agent has a queued run", () => {
    expect(shouldSkipAgentEnqueue({ existingRunStatuses: ["queued"] })).toBe(true);
  });

  it("returns true when agent has a running run", () => {
    expect(shouldSkipAgentEnqueue({ existingRunStatuses: ["running"] })).toBe(true);
  });

  it("returns false when agent has no runs", () => {
    expect(shouldSkipAgentEnqueue({ existingRunStatuses: [] })).toBe(false);
  });

  it("returns false when agent has only terminal runs", () => {
    expect(shouldSkipAgentEnqueue({ existingRunStatuses: ["succeeded", "failed", "cancelled"] })).toBe(false);
  });

  it("returns true when mixed with terminal and queued", () => {
    expect(shouldSkipAgentEnqueue({ existingRunStatuses: ["succeeded", "queued", "failed"] })).toBe(true);
  });
});

describe("scheduling simulation (SCHED-04)", () => {
  it("7 agents with intervalSec=3600 fire at most 2x over 120 ticks (1 hour at 30s)", () => {
    const AGENTS = 7;
    const INTERVAL_SEC = 3600;
    const TICK_INTERVAL_SEC = 30;
    const TICKS = 120; // 120 * 30s = 3600s = 1 hour

    // Simulate state per agent
    const agentEnqueueCounts = new Array(AGENTS).fill(0);
    const agentLastEnqueueTime = new Array(AGENTS).fill(0); // ms, 0 = epoch (well before start)
    const agentHasActiveRun = new Array(AGENTS).fill(false);

    const startTime = Date.now();

    for (let tick = 0; tick < TICKS; tick++) {
      const now = startTime + tick * TICK_INTERVAL_SEC * 1000;

      for (let a = 0; a < AGENTS; a++) {
        // Step 1: interval check
        const elapsed = now - agentLastEnqueueTime[a];
        if (elapsed < INTERVAL_SEC * 1000) continue;

        // Step 2: SCHED-01 duplicate check
        if (shouldSkipAgentEnqueue({
          existingRunStatuses: agentHasActiveRun[a] ? ["queued"] : [],
        })) continue;

        // Step 3: enqueue
        agentEnqueueCounts[a] += 1;
        agentLastEnqueueTime[a] = now; // SCHED-02
        agentHasActiveRun[a] = true;
      }

      // Simulate all runs completing halfway through (tick 60 = 30 min)
      if (tick === 60) {
        for (let a = 0; a < AGENTS; a++) {
          agentHasActiveRun[a] = false;
        }
      }
    }

    // Each agent should fire at most 2 times:
    // Once at tick 0 (interval from epoch is large), once after tick 60 when runs complete and interval re-elapses
    for (let a = 0; a < AGENTS; a++) {
      expect(agentEnqueueCounts[a]).toBeLessThanOrEqual(2);
    }
    // At least each agent fires once (the initial fire)
    for (let a = 0; a < AGENTS; a++) {
      expect(agentEnqueueCounts[a]).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("isTerminalIssueStatus (STALE-01)", () => {
  it("returns true for done", () => {
    expect(isTerminalIssueStatus("done")).toBe(true);
  });

  it("returns true for cancelled", () => {
    expect(isTerminalIssueStatus("cancelled")).toBe(true);
  });

  it("returns false for active statuses", () => {
    for (const status of ["backlog", "todo", "in_progress", "in_review", "blocked"]) {
      expect(isTerminalIssueStatus(status)).toBe(false);
    }
  });
});

describe("ACTIVE_ISSUE_STATUSES_FOR_PRECHECK (STALE-02)", () => {
  it("includes exactly the 5 active statuses", () => {
    expect([...ACTIVE_ISSUE_STATUSES_FOR_PRECHECK].sort()).toEqual(
      ["backlog", "blocked", "in_progress", "in_review", "todo"],
    );
  });

  it("does not include terminal statuses", () => {
    for (const terminal of TERMINAL_ISSUE_STATUSES) {
      expect(ACTIVE_ISSUE_STATUSES_FOR_PRECHECK).not.toContain(terminal);
    }
  });

  it("active + terminal covers all non-hidden issue statuses", () => {
    const all = [...ACTIVE_ISSUE_STATUSES_FOR_PRECHECK, ...TERMINAL_ISSUE_STATUSES].sort();
    expect(all).toEqual(["backlog", "blocked", "cancelled", "done", "in_progress", "in_review", "todo"]);
  });
});
