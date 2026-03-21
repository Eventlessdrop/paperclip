import {
  pgTable,
  uuid,
  text,
  integer,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { agents } from "./agents.js";
import { companies } from "./companies.js";

export const agentLearnings = pgTable(
  "agent_learnings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentId: uuid("agent_id").notNull().references(() => agents.id, { onDelete: "cascade" }),
    companyId: uuid("company_id").notNull().references(() => companies.id),
    type: text("type").notNull(),
    area: text("area").notNull().default("general"),
    priority: text("priority").notNull().default("medium"),
    status: text("status").notNull().default("pending"),
    body: text("body").notNull(),
    sourceIssueId: uuid("source_issue_id"),
    sourceRunId: uuid("source_run_id"),
    recurrenceCount: integer("recurrence_count").notNull().default(1),
    tier: text("tier").notNull().default("warm"),
    lastAppliedAt: timestamp("last_applied_at", { withTimezone: true }),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    agentIdx: index("agent_learnings_agent_idx").on(table.agentId),
    companyIdx: index("agent_learnings_company_idx").on(table.companyId),
    statusIdx: index("agent_learnings_status_idx").on(table.agentId, table.status),
    tierIdx: index("agent_learnings_tier_idx").on(table.agentId, table.tier),
  }),
);
