CREATE TYPE "public"."feature_stage" AS ENUM('alpha', 'beta', 'ready');--> statement-breakpoint
CREATE TABLE "features" (
	"key" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"stage" "feature_stage" DEFAULT 'ready' NOT NULL,
	"default_enabled" boolean NOT NULL,
	"killable" boolean DEFAULT true NOT NULL,
	"killed" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tenant_features" (
	"tenant_id" text NOT NULL,
	"key" text NOT NULL,
	"enabled" boolean NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"reason" text,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenant_features_tenant_id_key_pk" PRIMARY KEY("tenant_id","key")
);
--> statement-breakpoint
ALTER TABLE "tenant_features" ADD CONSTRAINT "tenant_features_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_features" ADD CONSTRAINT "tenant_features_key_features_key_fk" FOREIGN KEY ("key") REFERENCES "public"."features"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Businesses read their own switches (row-level security, like every tenant table); only the
-- platform (vap_admin) changes them. The catalog is readable by all, changed by the platform.
GRANT SELECT ON features, tenant_features TO vap_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON features, tenant_features TO vap_admin;
--> statement-breakpoint
ALTER TABLE tenant_features ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tenant_features FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON tenant_features USING (tenant_id = current_setting('app.tenant_id', true)) WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
--> statement-breakpoint
-- The first features behind switches: everything that exists today, defaulting to how it works
-- now, so no business notices. scoring.ai_reviewer waits for gate D4; branding for P11.
INSERT INTO features (key, name, description, stage, default_enabled, killable) VALUES
  ('follow_ups', 'Follow-up board', 'Calls that need a person, on a board the team works through.', 'ready', true, true),
  ('knowledge_gaps', 'Unanswered questions', 'Questions the agent could not answer, grouped so the business can add answers.', 'ready', true, true),
  ('scoring', 'Call scoring', 'Every finished call gets a quality score with reasons.', 'ready', true, true),
  ('scoring.ai_reviewer', 'AI reviewer for scores', 'An AI model judges the call instead of the code-only checks (costs money per call).', 'beta', false, true),
  ('tools.test_lookup', 'Tool: test lookup', 'A test tool the agent can call during a call, to prove tool calls work.', 'alpha', true, true),
  ('branding', 'Custom branding', 'The business sets its own logo and accent colour.', 'alpha', false, true);
