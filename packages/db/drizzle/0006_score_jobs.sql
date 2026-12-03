CREATE TYPE "public"."job_status" AS ENUM('queued', 'running', 'done', 'failed');--> statement-breakpoint
CREATE TABLE "score_jobs" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "score_jobs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"call_id" uuid NOT NULL,
	"tenant_id" text NOT NULL,
	"status" "job_status" DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"run_after" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "score_jobs" ADD CONSTRAINT "score_jobs_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_jobs" ADD CONSTRAINT "score_jobs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "score_jobs_open_call_uq" ON "score_jobs" USING btree ("call_id") WHERE "score_jobs"."status" IN ('queued', 'running');--> statement-breakpoint
CREATE INDEX "score_jobs_ready_idx" ON "score_jobs" USING btree ("status","run_after");--> statement-breakpoint
CREATE UNIQUE INDEX "call_scores_call_rubric_uq" ON "call_scores" USING btree ("call_id","rubric_version");--> statement-breakpoint
-- Row-level security like every tenant table. The agent queues jobs as vap_app (its own
-- tenant); the worker reads and updates across tenants as vap_admin.
GRANT SELECT, INSERT, UPDATE ON score_jobs TO vap_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON score_jobs TO vap_admin;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO vap_app, vap_admin;
--> statement-breakpoint
ALTER TABLE score_jobs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE score_jobs FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON score_jobs
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
