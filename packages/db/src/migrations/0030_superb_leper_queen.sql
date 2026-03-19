ALTER TABLE "platform_settings" ADD COLUMN "working_hours_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "working_hours_start" text DEFAULT '23:00';--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "working_hours_end" text DEFAULT '06:00';--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "working_hours_timezone" text DEFAULT 'Asia/Tokyo';