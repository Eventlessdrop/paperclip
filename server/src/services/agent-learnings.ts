import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@paperclipai/db";
import { agentLearnings } from "@paperclipai/db";

const MAX_HOT_LEARNINGS = 20;
const PROMOTION_THRESHOLD = 3;
const DECAY_DAYS = 30;

export function agentLearningService(db: Db) {
  return {
    list: (agentId: string, filters?: { status?: string; type?: string; area?: string; tier?: string }) => {
      const conditions = [eq(agentLearnings.agentId, agentId)];
      if (filters?.status) {
        conditions.push(eq(agentLearnings.status, filters.status));
      }
      if (filters?.type) {
        conditions.push(eq(agentLearnings.type, filters.type));
      }
      if (filters?.area) {
        conditions.push(eq(agentLearnings.area, filters.area));
      }
      if (filters?.tier) {
        conditions.push(eq(agentLearnings.tier, filters.tier));
      }
      return db
        .select()
        .from(agentLearnings)
        .where(and(...conditions))
        .orderBy(desc(agentLearnings.lastSeenAt));
    },

    getById: (id: string) =>
      db
        .select()
        .from(agentLearnings)
        .where(eq(agentLearnings.id, id))
        .then((rows) => rows[0] ?? null),

    create: (
      agentId: string,
      companyId: string,
      data: {
        type: string;
        body: string;
        area?: string;
        priority?: string;
        sourceIssueId?: string | null;
        sourceRunId?: string | null;
      },
    ) =>
      db
        .insert(agentLearnings)
        .values({
          agentId,
          companyId,
          type: data.type,
          body: data.body,
          area: data.area ?? "general",
          priority: data.priority ?? "medium",
          sourceIssueId: data.sourceIssueId ?? null,
          sourceRunId: data.sourceRunId ?? null,
        })
        .returning()
        .then((rows) => rows[0]),

    update: (id: string, data: Partial<{ status: string; body: string; priority: string; area: string; tier: string }>) =>
      db
        .update(agentLearnings)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(agentLearnings.id, id))
        .returning()
        .then((rows) => rows[0] ?? null),

    remove: (id: string) =>
      db
        .delete(agentLearnings)
        .where(eq(agentLearnings.id, id))
        .returning()
        .then((rows) => rows[0] ?? null),

    bumpRecurrence: (id: string) =>
      db
        .update(agentLearnings)
        .set({
          recurrenceCount: sql`${agentLearnings.recurrenceCount} + 1`,
          lastSeenAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(agentLearnings.id, id))
        .returning()
        .then((rows) => rows[0] ?? null),

    /** Returns only HOT-tier learnings for system prompt injection. */
    getForContext: (agentId: string) => {
      const priorityOrder = sql`CASE ${agentLearnings.priority}
        WHEN 'critical' THEN 0 WHEN 'high' THEN 1
        WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END`;
      return db
        .select()
        .from(agentLearnings)
        .where(
          and(
            eq(agentLearnings.agentId, agentId),
            eq(agentLearnings.tier, "hot"),
            sql`${agentLearnings.status} NOT IN ('archived')`,
          ),
        )
        .orderBy(priorityOrder, desc(agentLearnings.recurrenceCount))
        .limit(MAX_HOT_LEARNINGS);
    },

    /** Mark learnings as applied (injected into a prompt). */
    markApplied: (ids: string[]) => {
      if (ids.length === 0) return Promise.resolve();
      return db
        .update(agentLearnings)
        .set({ lastAppliedAt: new Date(), updatedAt: new Date() })
        .where(inArray(agentLearnings.id, ids));
    },

    /** Auto-promote WARM learnings with 3+ recurrences to HOT. */
    promoteEligible: (agentId: string) => {
      return db
        .update(agentLearnings)
        .set({ tier: "hot", updatedAt: new Date() })
        .where(
          and(
            eq(agentLearnings.agentId, agentId),
            eq(agentLearnings.tier, "warm"),
            sql`${agentLearnings.recurrenceCount} >= ${PROMOTION_THRESHOLD}`,
          ),
        )
        .returning();
    },

    /** Demote stale learnings: HOT -> WARM -> COLD after 30 days unused. */
    decayStale: () => {
      const cutoff = new Date(Date.now() - DECAY_DAYS * 24 * 60 * 60 * 1000);
      const staleCondition = and(
        sql`(${agentLearnings.lastAppliedAt} IS NULL OR ${agentLearnings.lastAppliedAt} < ${cutoff})`,
        sql`${agentLearnings.lastSeenAt} < ${cutoff}`,
      );
      const demoteHot = db
        .update(agentLearnings)
        .set({ tier: "warm", updatedAt: new Date() })
        .where(and(eq(agentLearnings.tier, "hot"), staleCondition));
      const demoteWarm = db
        .update(agentLearnings)
        .set({ tier: "cold", updatedAt: new Date() })
        .where(and(eq(agentLearnings.tier, "warm"), staleCondition));
      return Promise.all([demoteHot, demoteWarm]);
    },
  };
}
