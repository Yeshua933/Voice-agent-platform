CREATE TABLE "cost_alerts" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "cost_alerts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"kind" text NOT NULL,
	"scope" text NOT NULL,
	"period" text NOT NULL,
	"threshold_pct" integer NOT NULL,
	"spent_usd" numeric(12, 6) NOT NULL,
	"limit_usd" numeric(12, 6) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"acknowledged_by" text,
	"acknowledged_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "guard_events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "guard_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"kind" text NOT NULL,
	"subject_tenant_id" text,
	"openai_call_id" text,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "guard_events" ADD CONSTRAINT "guard_events_subject_tenant_id_tenants_id_fk" FOREIGN KEY ("subject_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cost_alerts_once_uq" ON "cost_alerts" USING btree ("kind","scope","period","threshold_pct");--> statement-breakpoint
CREATE INDEX "guard_events_at_idx" ON "guard_events" USING btree ("at");--> statement-breakpoint
-- Platform tables: only the platform reads and writes them. The agent and worker connect as
-- vap_runtime and use vap_admin for these (withAdmin), like the scoring queue.
GRANT SELECT, INSERT, UPDATE, DELETE ON platform_settings, cost_alerts, guard_events TO vap_admin;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO vap_admin;
--> statement-breakpoint
-- Defaults chosen at gate G8 (2026-12-04): the pilot budget, alerts only; a 15-minute call
-- limit; 5 calls from one number in 10 minutes; a business costing over USD 20 a month alerts.
INSERT INTO platform_settings (key, value, updated_by) VALUES
  ('cost_guard', '{"dailyBudgetUsd": 5, "monthlyBudgetUsd": 50, "stopNewCallsAtBudget": false, "maxCallMinutes": 15, "repeatCallerLimit": 5, "repeatCallerWindowMinutes": 10, "businessMonthlyAlertUsd": 20}', 'gate G8 default'),
  ('provider_checks', '{}', 'migration');
