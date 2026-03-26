import { and, desc, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@paperclipai/db";
import { agents, agentHealthState, heartbeatRuns, issues } from "@paperclipai/db";

export function morningReviewService(db: Db) {
  return {
    summary: async (companyId: string, hours: number = 24) => {
      const since = new Date(Date.now() - hours * 60 * 60 * 1000);

      // Query 1: Aggregate runs by agent for the review window
      const agentRuns = await db
        .select({
          agentId: heartbeatRuns.agentId,
          runCount: sql<number>`count(*)::int`,
          successCount: sql<number>`count(*) filter (where ${heartbeatRuns.status} = 'succeeded')::int`,
          failureCount: sql<number>`count(*) filter (where ${heartbeatRuns.status} = 'failed')::int`,
          noWorkCount: sql<number>`count(*) filter (where ${heartbeatRuns.status} = 'failed' and ${heartbeatRuns.errorCode} = 'no_work')::int`,
          totalTurns: sql<number>`coalesce(sum((${heartbeatRuns.resultJson}->>'turns')::int), 0)::int`,
          lastStatus: sql<string | null>`(array_agg(${heartbeatRuns.status} order by ${heartbeatRuns.createdAt} desc))[1]`,
          lastErrorCode: sql<string | null>`(array_agg(${heartbeatRuns.errorCode} order by ${heartbeatRuns.createdAt} desc))[1]`,
          lastError: sql<string | null>`(array_agg(${heartbeatRuns.error} order by ${heartbeatRuns.createdAt} desc))[1]`,
          lastFinishedAt: sql<string | null>`max(${heartbeatRuns.finishedAt})`,
        })
        .from(heartbeatRuns)
        .where(
          and(
            eq(heartbeatRuns.companyId, companyId),
            gte(heartbeatRuns.createdAt, since),
          ),
        )
        .groupBy(heartbeatRuns.agentId);

      // Query 2: Get all agents for this company
      const agentRows = await db
        .select({
          id: agents.id,
          name: agents.name,
          role: agents.role,
          status: agents.status,
          runtimeConfig: agents.runtimeConfig,
        })
        .from(agents)
        .where(eq(agents.companyId, companyId));

      // Query 3: Get health state for backoff info
      // agentHealthState.companyId is text, cast companyId for the comparison
      const healthRows = await db
        .select()
        .from(agentHealthState)
        .where(eq(agentHealthState.companyId, companyId));

      // Query 4: Get failed run details for expandable rows
      const errorRuns = await db
        .select({
          id: heartbeatRuns.id,
          agentId: heartbeatRuns.agentId,
          status: heartbeatRuns.status,
          errorCode: heartbeatRuns.errorCode,
          error: heartbeatRuns.error,
          resultJson: heartbeatRuns.resultJson,
          createdAt: heartbeatRuns.createdAt,
          finishedAt: heartbeatRuns.finishedAt,
        })
        .from(heartbeatRuns)
        .where(
          and(
            eq(heartbeatRuns.companyId, companyId),
            gte(heartbeatRuns.createdAt, since),
            eq(heartbeatRuns.status, "failed"),
            sql`(${heartbeatRuns.errorCode} IS NULL OR ${heartbeatRuns.errorCode} != 'no_work')`,
          ),
        )
        .orderBy(desc(heartbeatRuns.createdAt));

      // Query 5: Issues completed per agent in the period (per D-15)
      const issuesCompleted = await db
        .select({
          agentId: issues.assigneeAgentId,
          count: sql<number>`count(*)::int`,
        })
        .from(issues)
        .where(
          and(
            eq(issues.companyId, companyId),
            gte(issues.completedAt, since),
          ),
        )
        .groupBy(issues.assigneeAgentId);

      // Query 6: Issues created per agent in the period (per D-15)
      const issuesCreated = await db
        .select({
          agentId: issues.createdByAgentId,
          count: sql<number>`count(*)::int`,
        })
        .from(issues)
        .where(
          and(
            eq(issues.companyId, companyId),
            gte(issues.createdAt, since),
          ),
        )
        .groupBy(issues.createdByAgentId);

      // Build lookup maps
      const healthMap = new Map(healthRows.map((h) => [h.agentId, h]));
      const errorRunsByAgent = new Map<string, typeof errorRuns>();
      for (const run of errorRuns) {
        const list = errorRunsByAgent.get(run.agentId) ?? [];
        list.push(run);
        errorRunsByAgent.set(run.agentId, list);
      }
      const completedMap = new Map(
        issuesCompleted.filter((r) => r.agentId != null).map((r) => [r.agentId!, Number(r.count)]),
      );
      const createdMap = new Map(
        issuesCreated.filter((r) => r.agentId != null).map((r) => [r.agentId!, Number(r.count)]),
      );

      // Build response: one entry per agent in the company
      const agentSummaries = agentRows.map((agent) => {
        const runs = agentRuns.find((r) => r.agentId === agent.id);
        // agentHealthState.agentId is text (may be uuid string or 'global')
        const health = healthMap.get(agent.id);
        const errors = errorRunsByAgent.get(agent.id) ?? [];

        // Compute scheduling metadata from runtimeConfig
        const rc = (agent.runtimeConfig ?? {}) as Record<string, unknown>;
        const hb = (rc.heartbeat ?? {}) as Record<string, unknown>;
        const heartbeatEnabled = hb.enabled !== false; // defaults to true per parseHeartbeatPolicy
        const intervalSec = Math.max(0, Number(hb.intervalSec ?? 0));

        // Account for agent status and heartbeat.enabled in expected runs
        // Paused, terminated, or heartbeat-disabled agents should show expectedRuns=0
        const isSchedulable = heartbeatEnabled
          && intervalSec > 0
          && agent.status !== "paused"
          && agent.status !== "terminated"
          && agent.status !== "pending_approval";
        const expectedRuns = isSchedulable ? Math.round((hours * 3600) / intervalSec) : 0;

        const noWorkCount = runs ? Number(runs.noWorkCount) : 0;

        return {
          agentId: agent.id,
          agentName: agent.name,
          agentRole: agent.role,
          agentStatus: agent.status,
          runCount: runs ? Number(runs.runCount) : 0,
          successCount: runs ? Number(runs.successCount) : 0,
          failureCount: runs ? Number(runs.failureCount) : 0,
          noWorkCount,
          intervalSec,
          expectedRuns,
          totalTurns: runs ? Number(runs.totalTurns) : 0,
          lastStatus: runs?.lastStatus ?? null,
          lastErrorCode: runs?.lastErrorCode ?? null,
          lastError: runs?.lastError ?? null,
          lastFinishedAt: runs?.lastFinishedAt ?? null,
          issuesCompleted: completedMap.get(agent.id) ?? 0,
          issuesCreated: createdMap.get(agent.id) ?? 0,
          consecutiveFailures: health?.consecutiveFailures ?? 0,
          maxRetriesExceeded: (health?.maxRetriesExceeded ?? 0) === 1,
          backoffUntil: health?.backoffUntil?.toISOString() ?? null,
          errorRuns: errors.map((r) => ({
            id: r.id,
            errorCode: r.errorCode,
            error: r.error,
            turns: (r.resultJson as Record<string, unknown> | null)?.turns as number | null ?? null,
            createdAt: r.createdAt,
            finishedAt: r.finishedAt,
          })),
        };
      });

      // Sort: agents with real errors first (excluding no_work), then by run count descending
      agentSummaries.sort((a, b) => {
        const aRealFail = a.failureCount - a.noWorkCount;
        const bRealFail = b.failureCount - b.noWorkCount;
        if (aRealFail > 0 && bRealFail === 0) return -1;
        if (aRealFail === 0 && bRealFail > 0) return 1;
        return b.runCount - a.runCount;
      });

      return {
        companyId,
        since: since.toISOString(),
        hours,
        agents: agentSummaries,
        totals: {
          runs: agentSummaries.reduce((sum, a) => sum + a.runCount, 0),
          successes: agentSummaries.reduce((sum, a) => sum + a.successCount, 0),
          failures: agentSummaries.reduce((sum, a) => sum + a.failureCount, 0),
          agentsWithErrors: agentSummaries.filter((a) => (a.failureCount - a.noWorkCount) > 0).length,
          agentsInBackoff: agentSummaries.filter((a) => a.maxRetriesExceeded).length,
          issuesCompleted: agentSummaries.reduce((sum, a) => sum + a.issuesCompleted, 0),
          issuesCreated: agentSummaries.reduce((sum, a) => sum + a.issuesCreated, 0),
        },
      };
    },
  };
}
