import { pgTable, text, timestamp, integer, index } from "drizzle-orm/pg-core";

export const agentHealthState = pgTable(
  "agent_health_state",
  {
    agentId: text("agent_id").primaryKey(),
    companyId: text("company_id"),
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    backoffUntil: timestamp("backoff_until", { withTimezone: true }),
    lastErrorCode: text("last_error_code"),
    maxRetriesExceeded: integer("max_retries_exceeded").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    backoffUntilIdx: index("agent_health_state_backoff_until_idx").on(table.backoffUntil),
  }),
);
