import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  recordRunOutcome,
  getBackoffGate,
  clearAgentBackoff,
  isMaxRetriesExceeded,
  MAX_RETRIES,
  BACKOFF_INTERVAL_MS,
} from "./agent-health-state.js";

// Mock DB that tracks calls and returns configurable row state
function makeDb(storedRow: Record<string, unknown> | null = null) {
  const rows: Record<string, unknown>[] = storedRow ? [storedRow] : [];

  const selectChain = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockResolvedValue(rows),
  };

  const insertValues = vi.fn();
  const onConflictDoUpdate = vi.fn().mockResolvedValue([]);
  insertValues.mockReturnValue({ onConflictDoUpdate });

  const updateSet = vi.fn();
  const updateWhere = vi.fn().mockResolvedValue([]);
  updateSet.mockReturnValue({ where: updateWhere });

  return {
    select: vi.fn().mockReturnValue(selectChain),
    insert: vi.fn().mockReturnValue({ values: insertValues }),
    update: vi.fn().mockReturnValue({ set: updateSet }),
    // Expose internals for assertion
    _selectChain: selectChain,
    _insertValues: insertValues,
    _onConflictDoUpdate: onConflictDoUpdate,
    _updateSet: updateSet,
    _updateWhere: updateWhere,
  };
}

describe("BACKOFF_INTERVAL_MS and MAX_RETRIES constants", () => {
  it("BACKOFF_INTERVAL_MS is 5 minutes in milliseconds", () => {
    expect(BACKOFF_INTERVAL_MS).toBe(5 * 60 * 1000);
  });

  it("MAX_RETRIES is 4", () => {
    expect(MAX_RETRIES).toBe(4);
  });
});

describe("recordRunOutcome - clean exits (no increment)", () => {
  it("returns early without DB call when errorCode is no_work", async () => {
    const db = makeDb();
    await recordRunOutcome(db as any, "agent-1", "company-1", "failed", "no_work");
    expect(db.insert).not.toHaveBeenCalled();
    expect(db.select).not.toHaveBeenCalled();
  });

  it("returns early without DB call when errorCode is context_budget_abort", async () => {
    const db = makeDb();
    await recordRunOutcome(db as any, "agent-1", "company-1", "failed", "context_budget_abort");
    expect(db.insert).not.toHaveBeenCalled();
    expect(db.select).not.toHaveBeenCalled();
  });

  it("returns early without DB call when errorCode is server_restart", async () => {
    const db = makeDb();
    await recordRunOutcome(db as any, "agent-1", "company-1", "failed", "server_restart");
    expect(db.insert).not.toHaveBeenCalled();
    expect(db.select).not.toHaveBeenCalled();
  });
});

describe("recordRunOutcome - success path", () => {
  it("upserts with consecutiveFailures=0, backoffUntil=null, maxRetriesExceeded=0 on success", async () => {
    const db = makeDb();
    await recordRunOutcome(db as any, "agent-1", "company-1", "success", undefined);
    expect(db.insert).toHaveBeenCalled();
    const upsertArgs = db._onConflictDoUpdate.mock.calls[0][0];
    expect(upsertArgs.set.consecutiveFailures).toBe(0);
    expect(upsertArgs.set.backoffUntil).toBeNull();
    expect(upsertArgs.set.maxRetriesExceeded).toBe(0);
  });
});

describe("recordRunOutcome - failure backoff schedule", () => {
  it("first failure (no prior row): consecutiveFailures=1, backoffUntil=null", async () => {
    // No prior row means fresh insert with consecutiveFailures=1, no backoff
    const db = makeDb(null);
    await recordRunOutcome(db as any, "agent-1", "company-1", "failed", "stuck_loop");
    expect(db.insert).toHaveBeenCalled();
    const values = db._insertValues.mock.calls[0][0];
    expect(values.consecutiveFailures).toBe(1);
    expect(values.backoffUntil).toBeNull();
    expect(values.maxRetriesExceeded).toBe(0);
  });

  it("second failure (consecutiveFailures=1 in DB): upsert sets consecutiveFailures=2, backoffUntil~5min from now", async () => {
    const existingRow = { consecutiveFailures: 1, backoffUntil: null, maxRetriesExceeded: 0 };
    const db = makeDb(existingRow);
    const before = Date.now();
    await recordRunOutcome(db as any, "agent-1", "company-1", "failed", "stuck_loop");
    const upsertArgs = db._onConflictDoUpdate.mock.calls[0][0];
    expect(upsertArgs.set.consecutiveFailures).toBe(2);
    expect(upsertArgs.set.maxRetriesExceeded).toBe(0);
    // backoffUntil should be approximately now + 5 min
    const backoffUntil = upsertArgs.set.backoffUntil as Date;
    expect(backoffUntil).toBeInstanceOf(Date);
    const diff = backoffUntil.getTime() - before;
    expect(diff).toBeGreaterThanOrEqual(BACKOFF_INTERVAL_MS - 100);
    expect(diff).toBeLessThanOrEqual(BACKOFF_INTERVAL_MS + 1000);
  });

  it("third failure (consecutiveFailures=2 in DB): backoffUntil~5min, maxRetriesExceeded=0", async () => {
    const existingRow = { consecutiveFailures: 2, backoffUntil: new Date(Date.now() + 300000), maxRetriesExceeded: 0 };
    const db = makeDb(existingRow);
    const before = Date.now();
    await recordRunOutcome(db as any, "agent-1", "company-1", "failed", "stuck_loop");
    const upsertArgs = db._onConflictDoUpdate.mock.calls[0][0];
    expect(upsertArgs.set.consecutiveFailures).toBe(3);
    expect(upsertArgs.set.maxRetriesExceeded).toBe(0);
    // backoffUntil should be approximately now + 5 min (not permanent gate)
    const backoffUntil = upsertArgs.set.backoffUntil as Date;
    expect(backoffUntil).toBeInstanceOf(Date);
    const diff = backoffUntil.getTime() - before;
    expect(diff).toBeGreaterThanOrEqual(BACKOFF_INTERVAL_MS - 100);
    expect(diff).toBeLessThanOrEqual(BACKOFF_INTERVAL_MS + 1000);
  });

  it("fifth failure (consecutiveFailures=4 in DB): maxRetriesExceeded=1, backoffUntil=null", async () => {
    const existingRow = { consecutiveFailures: 4, backoffUntil: new Date(Date.now() + 300000), maxRetriesExceeded: 0 };
    const db = makeDb(existingRow);
    await recordRunOutcome(db as any, "agent-1", "company-1", "failed", "stuck_loop");
    const upsertArgs = db._onConflictDoUpdate.mock.calls[0][0];
    expect(upsertArgs.set.consecutiveFailures).toBe(5);
    expect(upsertArgs.set.maxRetriesExceeded).toBe(1);
    expect(upsertArgs.set.backoffUntil).toBeNull();
  });
});

describe("recordRunOutcome - global LM Studio backoff (lmstudio_connection_error)", () => {
  it("upserts global sentinel row with backoffUntil ~5min from now", async () => {
    const db = makeDb(null);
    const before = Date.now();
    await recordRunOutcome(db as any, "agent-1", "company-1", "failed", "lmstudio_connection_error");
    // Should have called insert twice: once for agent row, once for global row
    expect(db.insert).toHaveBeenCalledTimes(2);

    // Find the global row insert
    const calls = db._insertValues.mock.calls;
    const globalCall = calls.find((args: any[]) => args[0]?.agentId === "global");
    expect(globalCall).toBeDefined();
    const globalValues = globalCall![0];
    expect(globalValues.agentId).toBe("global");
    expect(globalValues.lastErrorCode).toBe("lmstudio_connection_error");
    const diff = globalValues.backoffUntil.getTime() - before;
    expect(diff).toBeGreaterThanOrEqual(BACKOFF_INTERVAL_MS - 100);
    expect(diff).toBeLessThanOrEqual(BACKOFF_INTERVAL_MS + 1000);
  });
});

describe("getBackoffGate", () => {
  it("returns null when no row exists", async () => {
    const db = makeDb(null);
    const result = await getBackoffGate(db as any, "agent-1");
    expect(result).toBeNull();
  });

  it("returns null when backoffUntil is null", async () => {
    const db = makeDb({ agentId: "agent-1", backoffUntil: null, maxRetriesExceeded: 0 });
    const result = await getBackoffGate(db as any, "agent-1");
    expect(result).toBeNull();
  });

  it("returns null when backoffUntil is in the past", async () => {
    const pastDate = new Date(Date.now() - 60000); // 1 minute ago
    const db = makeDb({ agentId: "agent-1", backoffUntil: pastDate, maxRetriesExceeded: 0 });
    const result = await getBackoffGate(db as any, "agent-1");
    expect(result).toBeNull();
  });

  it("returns backoff info when backoffUntil is in the future", async () => {
    const futureDate = new Date(Date.now() + 300000); // 5 minutes from now
    const db = makeDb({ agentId: "agent-1", backoffUntil: futureDate, maxRetriesExceeded: 0 });
    const result = await getBackoffGate(db as any, "agent-1");
    expect(result).not.toBeNull();
    expect(result!.backoffUntil).toEqual(futureDate);
    expect(result!.reason).toBe("error_backoff");
  });

  it("returns permanent gate when consecutiveFailures > MAX_RETRIES (dynamic, not sticky flag)", async () => {
    // consecutiveFailures=5 > MAX_RETRIES=4 -- gated
    const db = makeDb({ agentId: "agent-1", backoffUntil: null, maxRetriesExceeded: 1, consecutiveFailures: 5 });
    const result = await getBackoffGate(db as any, "agent-1");
    expect(result).not.toBeNull();
    expect(result!.reason).toBe("max_retries_exceeded");
    expect(result!.backoffUntil.getTime()).toBe(0);
  });

  it("does NOT gate when consecutiveFailures <= MAX_RETRIES even if sticky flag is set", async () => {
    // consecutiveFailures=3 <= MAX_RETRIES=4 -- NOT gated (flag is stale)
    const db = makeDb({ agentId: "agent-1", backoffUntil: null, maxRetriesExceeded: 1, consecutiveFailures: 3 });
    const result = await getBackoffGate(db as any, "agent-1");
    expect(result).toBeNull();
  });
});

describe("clearAgentBackoff", () => {
  it("issues update to reset all fields when row exists", async () => {
    const db = makeDb({ agentId: "agent-1", consecutiveFailures: 3, maxRetriesExceeded: 1 });
    await clearAgentBackoff(db as any, "agent-1");
    expect(db.update).toHaveBeenCalled();
    const setArgs = db._updateSet.mock.calls[0][0];
    expect(setArgs.consecutiveFailures).toBe(0);
    expect(setArgs.backoffUntil).toBeNull();
    expect(setArgs.maxRetriesExceeded).toBe(0);
    expect(setArgs.lastErrorCode).toBeNull();
    expect(setArgs.updatedAt).toBeInstanceOf(Date);
  });

  it("does not throw when no row exists (no-op)", async () => {
    const db = makeDb(null);
    await expect(clearAgentBackoff(db as any, "agent-x")).resolves.not.toThrow();
  });
});

describe("isMaxRetriesExceeded", () => {
  it("returns false when no row exists", async () => {
    const db = makeDb(null);
    const result = await isMaxRetriesExceeded(db as any, "agent-1");
    expect(result).toBe(false);
  });

  it("returns false when maxRetriesExceeded=0", async () => {
    const db = makeDb({ agentId: "agent-1", maxRetriesExceeded: 0 });
    const result = await isMaxRetriesExceeded(db as any, "agent-1");
    expect(result).toBe(false);
  });

  it("returns true when maxRetriesExceeded=1", async () => {
    const db = makeDb({ agentId: "agent-1", maxRetriesExceeded: 1 });
    const result = await isMaxRetriesExceeded(db as any, "agent-1");
    expect(result).toBe(true);
  });
});
