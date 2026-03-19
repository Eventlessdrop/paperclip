import { pgTable, text, boolean, integer, timestamp, jsonb } from "drizzle-orm/pg-core";

export const platformSettings = pgTable("platform_settings", {
  id: text("id").primaryKey().default("global"),
  localMode: boolean("local_mode").notNull().default(true),
  globalMaxConcurrentRuns: integer("global_max_concurrent_runs").notNull().default(1),
  // Working hours -- platform-level override when local mode is on
  workingHoursEnabled: boolean("working_hours_enabled").notNull().default(false),
  workingHoursStart: text("working_hours_start").default("23:00"),
  workingHoursEnd: text("working_hours_end").default("06:00"),
  workingHoursTimezone: text("working_hours_timezone").default("UTC"),
  // Generic key-value store for platform-level integration config
  integrations: jsonb("integrations").$type<PlatformIntegrations>().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export interface PlatformIntegrations {
  [key: string]: unknown;
}
