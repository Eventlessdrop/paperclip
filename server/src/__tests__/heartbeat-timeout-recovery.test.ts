import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  agents,
  agentRuntimeState,
  agentTaskSessions,
  agentWakeupRequests,
  companySkills,
  companies,
  createDb,
  heartbeatRunEvents,
  heartbeatRuns,
  issues,
} from "@paperclipai/db";
import {
  getEmbeddedPostgresTestSupport,
  startEmbeddedPostgresTestDatabase,
} from "./helpers/embedded-postgres.js";

const mockAdapterExecute = vi.hoisted(() => vi.fn());

vi.mock("../adapters/index.js", async () => {
  const actual = await vi.importActual<typeof import("../adapters/index.js")>("../adapters/index.js");
  const sessionCodec = {
    deserialize(raw: unknown) {
      if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
      const sessionId = (raw as Record<string, unknown>).sessionId;
      return typeof sessionId === "string" && sessionId.trim().length > 0 ? { sessionId } : null;
    },
    serialize(params: Record<string, unknown> | null) {
      if (!params) return null;
      const sessionId = params.sessionId;
      return typeof sessionId === "string" && sessionId.trim().length > 0 ? { sessionId } : null;
    },
    getDisplayId(params: Record<string, unknown> | null) {
      if (!params) return null;
      const sessionId = params.sessionId;
      return typeof sessionId === "string" && sessionId.trim().length > 0 ? sessionId : null;
    },
  };

  return {
    ...actual,
    getServerAdapter: vi.fn((adapterType: string) => {
      if (adapterType === "hermes_local") {
        return {
          type: "hermes_local",
          execute: mockAdapterExecute,
          testEnvironment: vi.fn(),
          sessionCodec,
          models: [],
          supportsLocalAgentJwt: false,
          agentConfigurationDoc: "",
        };
      }
      return actual.getServerAdapter(adapterType);
    }),
  };
});

const mockTelemetryClient = vi.hoisted(() => ({ track: vi.fn() }));
const mockTrackAgentFirstHeartbeat = vi.hoisted(() => vi.fn());

vi.mock("../telemetry.ts", () => ({
  getTelemetryClient: () => mockTelemetryClient,
}));

vi.mock("@paperclipai/shared/telemetry", async () => {
  const actual = await vi.importActual<typeof import("@paperclipai/shared/telemetry")>(
    "@paperclipai/shared/telemetry",
  );
  return {
    ...actual,
    trackAgentFirstHeartbeat: mockTrackAgentFirstHeartbeat,
  };
});

import { heartbeatService } from "../services/heartbeat.ts";

const embeddedPostgresSupport = await getEmbeddedPostgresTestSupport();
const describeEmbeddedPostgres = embeddedPostgresSupport.supported ? describe : describe.skip;

if (!embeddedPostgresSupport.supported) {
  console.warn(
    `Skipping embedded Postgres timeout recovery tests on this host: ${embeddedPostgresSupport.reason ?? "unsupported environment"}`,
  );
}

describeEmbeddedPostgres("heartbeat timed-out retry recovery", () => {
  let db!: ReturnType<typeof createDb>;
  let tempDb: Awaited<ReturnType<typeof startEmbeddedPostgresTestDatabase>> | null = null;

  beforeAll(async () => {
    tempDb = await startEmbeddedPostgresTestDatabase("paperclip-heartbeat-timeout-recovery-");
    db = createDb(tempDb.connectionString);
  }, 20_000);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await db.delete(heartbeatRunEvents);
    await db.delete(agentTaskSessions);
    await db.delete(agentRuntimeState);
    await db.delete(companySkills);
    await db.delete(heartbeatRuns);
    await db.delete(agentWakeupRequests);
    await db.delete(issues);
    await db.delete(agents);
    await db.delete(companies);
  });

  afterAll(async () => {
    // Delete in FK-safe order before the embedded postgres instance shuts down.
    // The heartbeat service may write agent_runtime_state rows asynchronously
    // after the last test assertion, so afterEach alone is not always sufficient.
    await db.delete(heartbeatRunEvents).catch(() => {});
    await db.delete(agentTaskSessions).catch(() => {});
    await db.delete(agentRuntimeState).catch(() => {});
    await db.delete(companySkills).catch(() => {});
    await db.delete(heartbeatRuns).catch(() => {});
    await db.delete(agentWakeupRequests).catch(() => {});
    await db.delete(issues).catch(() => {});
    await db.delete(agents).catch(() => {});
    await db.delete(companies).catch(() => {});
    await tempDb?.cleanup();
  });

  async function waitForSettledRuns(agentId: string, expectedCount: number) {
    const deadline = Date.now() + 5_000;
    while (Date.now() < deadline) {
      const runs = await db
        .select()
        .from(heartbeatRuns)
        .where(eq(heartbeatRuns.agentId, agentId))
        .orderBy(heartbeatRuns.createdAt);
      const settled = runs.length === expectedCount && runs.every((run) => run.status !== "queued" && run.status !== "running");
      if (settled) return runs;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`Timed out waiting for ${expectedCount} settled runs`);
  }

  it("queues and executes one retry for a timed out Hermes issue run that made progress", async () => {
    const companyId = randomUUID();
    const agentId = randomUUID();
    const issueId = randomUUID();
    const runId = randomUUID();
    const wakeupRequestId = randomUUID();
    const sessionId = "session-prev";
    const startedAt = new Date("2026-03-19T00:00:00.000Z");
    const issuePrefix = `T${companyId.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
    const adapterCalls: Array<{
      runId: string;
      resumeFromRunId: string | null;
      resumeSessionDisplayId: string | null;
      runtimeSessionId: string | null;
      runtimeSessionDisplayId: string | null;
    }> = [];

    await db.insert(companies).values({
      id: companyId,
      name: "Paperclip",
      issuePrefix,
      requireBoardApprovalForNewAgents: false,
    });

    await db.insert(agents).values({
      id: agentId,
      companyId,
      name: "Founding Engineer",
      role: "engineer",
      status: "idle",
      adapterType: "hermes_local",
      adapterConfig: {},
      runtimeConfig: {},
      permissions: {},
    });

    await db.insert(issues).values({
      id: issueId,
      companyId,
      title: "Recover timed out Hermes heartbeat",
      status: "in_progress",
      priority: "high",
      assigneeAgentId: agentId,
      issueNumber: 1,
      identifier: `${issuePrefix}-1`,
    });

    await db.insert(agentTaskSessions).values({
      companyId,
      agentId,
      adapterType: "hermes_local",
      taskKey: issueId,
      sessionParamsJson: { sessionId },
      sessionDisplayId: sessionId,
      lastRunId: null,
      lastError: null,
    });

    await db.insert(agentWakeupRequests).values({
      id: wakeupRequestId,
      companyId,
      agentId,
      source: "assignment",
      triggerDetail: "system",
      reason: "issue_assigned",
      payload: { issueId },
      status: "queued",
    });

    await db.insert(heartbeatRuns).values({
      id: runId,
      companyId,
      agentId,
      invocationSource: "assignment",
      triggerDetail: "system",
      status: "queued",
      wakeupRequestId,
      contextSnapshot: { issueId, taskId: issueId },
      sessionIdBefore: sessionId,
      startedAt,
      updatedAt: startedAt,
    });

    await db
      .update(agentWakeupRequests)
      .set({ runId })
      .where(eq(agentWakeupRequests.id, wakeupRequestId));

    await db
      .update(issues)
      .set({
        checkoutRunId: runId,
        executionRunId: runId,
        executionAgentNameKey: "founding engineer",
        executionLockedAt: startedAt,
      })
      .where(eq(issues.id, issueId));

    mockAdapterExecute.mockImplementation(async (ctx) => {
      adapterCalls.push({
        runId: ctx.runId,
        resumeFromRunId:
          typeof ctx.context.resumeFromRunId === "string" ? ctx.context.resumeFromRunId : null,
        resumeSessionDisplayId:
          typeof ctx.context.resumeSessionDisplayId === "string" ? ctx.context.resumeSessionDisplayId : null,
        runtimeSessionId:
          typeof ctx.runtime.sessionId === "string" ? ctx.runtime.sessionId : null,
        runtimeSessionDisplayId:
          typeof ctx.runtime.sessionDisplayId === "string" ? ctx.runtime.sessionDisplayId : null,
      });

      if (adapterCalls.length === 1) {
        return {
          exitCode: null,
          signal: null,
          timedOut: true,
          errorMessage: "Timed out",
          provider: "custom",
          model: "Qwen3.5-27B-8bit",
        };
      }

      return {
        exitCode: 0,
        signal: null,
        timedOut: false,
        errorMessage: null,
        provider: "custom",
        model: "Qwen3.5-27B-8bit",
        resultJson: { ok: true },
      };
    });

    const heartbeat = heartbeatService(db);
    await heartbeat.resumeQueuedRuns();

    const runs = await waitForSettledRuns(agentId, 2);
    const timedOutRun = runs.find((row) => row.id === runId);
    const retryRun = runs.find((row) => row.id !== runId);

    expect(mockAdapterExecute).toHaveBeenCalledTimes(2);
    expect(timedOutRun?.status).toBe("timed_out");
    expect(timedOutRun?.errorCode).toBe("timeout");
    expect(timedOutRun?.error).toContain("retrying once");
    expect(retryRun?.status).toBe("succeeded");
    expect(retryRun?.retryOfRunId).toBe(runId);

    const retryContext = (retryRun?.contextSnapshot ?? {}) as Record<string, unknown>;
    expect(retryContext.retryReason).toBe("timeout");
    expect(retryContext.timeoutRetryCount).toBe(1);
    expect(retryContext.resumeFromRunId).toBe(runId);
    expect(retryContext.resumeSessionDisplayId).toBe(sessionId);

    expect(adapterCalls[0]).toMatchObject({
      runId,
      resumeFromRunId: null,
      runtimeSessionId: sessionId,
      runtimeSessionDisplayId: sessionId,
    });
    expect(adapterCalls[1]).toMatchObject({
      runId: retryRun?.id,
      resumeFromRunId: runId,
      resumeSessionDisplayId: sessionId,
      runtimeSessionId: sessionId,
      runtimeSessionDisplayId: sessionId,
    });

    const issue = await db
      .select()
      .from(issues)
      .where(eq(issues.id, issueId))
      .then((rows) => rows[0] ?? null);
    expect(issue?.executionRunId).toBeNull();

    const wakeups = await db
      .select()
      .from(agentWakeupRequests)
      .where(eq(agentWakeupRequests.agentId, agentId));
    expect(wakeups).toHaveLength(2);
    expect(wakeups.some((row) => row.reason === "timeout_retry" && row.status === "completed")).toBe(true);
  });
});
