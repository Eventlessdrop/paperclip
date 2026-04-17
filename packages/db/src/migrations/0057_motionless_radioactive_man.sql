-- agent_health_state table and all local tables already exist in the database from
-- pre-merge migrations. This migration registers them in the snapshot chain so
-- drizzle-kit tracks them going forward. All statements use IF NOT EXISTS for safety.
CREATE TABLE IF NOT EXISTS "agent_health_state" (
	"agent_id" text PRIMARY KEY NOT NULL,
	"company_id" text,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"backoff_until" timestamp with time zone,
	"last_error_code" text,
	"max_retries_exceeded" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- agent_learnings already exists from migration 0031_redundant_wasp; IF NOT EXISTS for idempotency
CREATE TABLE IF NOT EXISTS "agent_learnings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"type" text NOT NULL,
	"area" text DEFAULT 'general' NOT NULL,
	"priority" text DEFAULT 'medium' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"body" text NOT NULL,
	"source_issue_id" uuid,
	"source_run_id" uuid,
	"recurrence_count" integer DEFAULT 1 NOT NULL,
	"tier" text DEFAULT 'warm' NOT NULL,
	"last_applied_at" timestamp with time zone,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- platform_settings already exists from migrations 0028-0030; IF NOT EXISTS for idempotency
CREATE TABLE IF NOT EXISTS "platform_settings" (
	"id" text PRIMARY KEY DEFAULT 'global' NOT NULL,
	"local_mode" boolean DEFAULT true NOT NULL,
	"global_max_concurrent_runs" integer DEFAULT 1 NOT NULL,
	"working_hours_enabled" boolean DEFAULT false NOT NULL,
	"working_hours_start" text DEFAULT '23:00',
	"working_hours_end" text DEFAULT '06:00',
	"working_hours_timezone" text DEFAULT 'UTC',
	"integrations" jsonb DEFAULT '{}'::jsonb,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- FK constraints may already exist from 0031_redundant_wasp; add conditionally
DO $$ BEGIN
 ALTER TABLE "agent_learnings" ADD CONSTRAINT "agent_learnings_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "agent_learnings" ADD CONSTRAINT "agent_learnings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_health_state_backoff_until_idx" ON "agent_health_state" USING btree ("backoff_until");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_learnings_agent_idx" ON "agent_learnings" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_learnings_company_idx" ON "agent_learnings" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_learnings_status_idx" ON "agent_learnings" USING btree ("agent_id","status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_learnings_tier_idx" ON "agent_learnings" USING btree ("agent_id","tier");
