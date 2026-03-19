import { describe, expect, it } from "vitest";
import type { Db } from "@paperclipai/db";
import { agents, agentRuntimeState, agentTaskSessions } from "@paperclipai/db";
import { agentService } from "../services/agents.ts";

function buildAgent(overrides: Record<string, unknown> = {}) {
  const now = new Date("2026-03-14T00:00:00.000Z");
  return {
    id: "agent-1",
    companyId: "company-1",
    name: "Chief Product Officer",
    role: "pm",
    title: "Chief Product Officer",
    icon: "target",
    status: "idle",
    reportsTo: null,
    capabilities: "Product strategy",
    adapterType: "cursor_local",
    adapterConfig: { cwd: "/tmp/paperclip" },
    runtimeConfig: {},
    budgetMonthlyCents: 0,
    spentMonthlyCents: 0,
    permissions: { canCreateAgents: false },
    lastHeartbeatAt: null,
    metadata: null,
    createdAt: now,
    updatedAt: now,
  } as typeof agents.$inferSelect;
}

function buildRuntimeState(overrides: Record<string, unknown> = {}) {
  const now = new Date("2026-03-14T00:00:00.000Z");
  return {
    agentId: "agent-1",
    companyId: "company-1",
    adapterType: "cursor_local",
    sessionId: "session-1",
    stateJson: { thread: "abc" },
    lastRunId: "run-1",
    lastRunStatus: "succeeded",
    totalInputTokens: 42,
    totalOutputTokens: 24,
    totalCachedInputTokens: 0,
    totalCostCents: 12,
    lastError: "stale-session",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  } as typeof agentRuntimeState.$inferSelect;
}

function buildTaskSession(overrides: Record<string, unknown> = {}) {
  const now = new Date("2026-03-14T00:00:00.000Z");
  return {
    id: "task-session-1",
    companyId: "company-1",
    agentId: "agent-1",
    adapterType: "cursor_local",
    taskKey: "issue:CHO-5",
    sessionParamsJson: { sessionId: "session-1" },
    sessionDisplayId: "session-1",
    lastRunId: "run-1",
    lastError: "stale-session",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  } as typeof agentTaskSessions.$inferSelect;
}

function createMockDb(input?: {
  agentRow?: typeof agents.$inferSelect | null;
  runtimeRow?: typeof agentRuntimeState.$inferSelect | null;
  taskSessions?: Array<typeof agentTaskSessions.$inferSelect>;
}) {
  const state = {
    agentRow: input?.agentRow ?? buildAgent(),
    runtimeRow: input?.runtimeRow ?? buildRuntimeState(),
    taskSessions: [...(input?.taskSessions ?? [buildTaskSession()])],
    runtimeResetCalls: 0,
    taskSessionDeleteCalls: 0,
  };

  const db = {
    select: () => ({
      from: (table: unknown) => ({
        where: () => {
          if (table === agents) {
            return Promise.resolve(state.agentRow ? [state.agentRow] : []);
          }
          throw new Error("Unexpected select table");
        },
      }),
    }),
    update: (table: unknown) => ({
      set: (patch: Record<string, unknown>) => ({
        where: () => {
          if (table === agents) {
            state.agentRow = state.agentRow
              ? ({ ...state.agentRow, ...patch } as typeof agents.$inferSelect)
              : null;
            return {
              returning: () => Promise.resolve(state.agentRow ? [state.agentRow] : []),
            };
          }
          if (table === agentRuntimeState) {
            state.runtimeResetCalls += 1;
            state.runtimeRow = state.runtimeRow
              ? ({ ...state.runtimeRow, ...patch } as typeof agentRuntimeState.$inferSelect)
              : null;
            return {
              returning: () => Promise.resolve(state.runtimeRow ? [state.runtimeRow] : []),
            };
          }
          throw new Error("Unexpected update table");
        },
      }),
    }),
    delete: (table: unknown) => ({
      where: () => {
        if (table === agentTaskSessions) {
          state.taskSessionDeleteCalls += 1;
          const deleted = [...state.taskSessions];
          state.taskSessions = [];
          return {
            returning: () => Promise.resolve(deleted),
          };
        }
        throw new Error("Unexpected delete table");
      },
    }),
  } as unknown as Db;

  return { db, state };
}

describe("agentService.update runtime cleanup", () => {
  it("clears runtime state and task sessions when adapter type changes", async () => {
    const { db, state } = createMockDb();
    const svc = agentService(db);

    const updated = await svc.update("agent-1", {
      adapterType: "codex_local",
      adapterConfig: { model: "gpt-5.4" },
    });

    expect(updated?.adapterType).toBe("codex_local");
    expect(state.runtimeResetCalls).toBe(1);
    expect(state.taskSessionDeleteCalls).toBe(1);
    expect(state.runtimeRow?.adapterType).toBe("codex_local");
    expect(state.runtimeRow?.sessionId).toBeNull();
    expect(state.runtimeRow?.stateJson).toEqual({});
    expect(state.runtimeRow?.lastError).toBeNull();
    expect(state.taskSessions).toHaveLength(0);
  });

  it("clears runtime state and task sessions when adapter config changes", async () => {
    const { db, state } = createMockDb({
      agentRow: buildAgent({
        adapterType: "codex_local",
        adapterConfig: { model: "gpt-5", cwd: "/tmp/paperclip" },
      }),
      runtimeRow: buildRuntimeState({
        adapterType: "codex_local",
      }),
      taskSessions: [buildTaskSession({ adapterType: "codex_local" })],
    });
    const svc = agentService(db);

    const updated = await svc.update("agent-1", {
      adapterConfig: { model: "gpt-5.4", cwd: "/tmp/paperclip" },
    });

    expect(updated?.adapterConfig).toEqual({ model: "gpt-5.4", cwd: "/tmp/paperclip" });
    expect(state.runtimeResetCalls).toBe(1);
    expect(state.taskSessionDeleteCalls).toBe(1);
    expect(state.runtimeRow?.sessionId).toBeNull();
    expect(state.taskSessions).toHaveLength(0);
  });

  it("leaves runtime state intact when non-adapter fields change", async () => {
    const { db, state } = createMockDb();
    const svc = agentService(db);

    const updated = await svc.update("agent-1", {
      title: "Chief Product and Operations Officer",
    });

    expect(updated?.title).toBe("Chief Product and Operations Officer");
    expect(state.runtimeResetCalls).toBe(0);
    expect(state.taskSessionDeleteCalls).toBe(0);
    expect(state.runtimeRow?.sessionId).toBe("session-1");
    expect(state.taskSessions).toHaveLength(1);
  });
});
