ALTER TABLE "companies" ADD COLUMN "artifact_workflow_mode" text DEFAULT 'disabled' NOT NULL;
ALTER TABLE "companies" ADD CONSTRAINT "companies_artifact_workflow_mode_check" CHECK ("artifact_workflow_mode" IN ('disabled', 'assistive', 'soft_guardrails', 'hard_gating'));
