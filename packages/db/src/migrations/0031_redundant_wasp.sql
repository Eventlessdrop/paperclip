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
);--> statement-breakpoint
ALTER TABLE "agent_learnings" ADD COLUMN IF NOT EXISTS "tier" text DEFAULT 'warm' NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_learnings" ADD COLUMN IF NOT EXISTS "last_applied_at" timestamp with time zone;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "agent_learnings" ADD CONSTRAINT "agent_learnings_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "agent_learnings" ADD CONSTRAINT "agent_learnings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_learnings_agent_idx" ON "agent_learnings" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_learnings_company_idx" ON "agent_learnings" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_learnings_status_idx" ON "agent_learnings" USING btree ("agent_id","status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_learnings_tier_idx" ON "agent_learnings" USING btree ("agent_id","tier");
