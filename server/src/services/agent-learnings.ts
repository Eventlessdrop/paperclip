import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "@paperclipai/db";
import { agentLearnings } from "@paperclipai/db";

const MAX_LEARNINGS_IN_CONTEXT = 50;

export function agentLearningService(db: Db) {
  return {
    list: (agentId: string, filters?: { status?: string; type?: string; area?: string }) => {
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

    update: (id: string, data: Partial<{ status: string; body: string; priority: string; area: string }>) =>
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
            sql`${agentLearnings.status} IN ('confirmed', 'promoted')`,
          ),
        )
        .orderBy(priorityOrder, desc(agentLearnings.recurrenceCount))
        .limit(MAX_LEARNINGS_IN_CONTEXT);
    },
  };
}
