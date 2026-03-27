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
CREATE INDEX IF NOT EXISTS "agent_health_state_backoff_until_idx" ON "agent_health_state" USING btree ("backoff_until");
