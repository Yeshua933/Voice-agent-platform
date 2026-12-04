CREATE TYPE "public"."subscription_status" AS ENUM('onboarding', 'trial', 'active', 'past_due', 'suspended', 'canceled', 'comped');--> statement-breakpoint
CREATE TABLE "plan_features" (
	"plan_key" text NOT NULL,
	"feature_key" text NOT NULL,
	"enabled" boolean NOT NULL,
	CONSTRAINT "plan_features_plan_key_feature_key_pk" PRIMARY KEY("plan_key","feature_key")
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"key" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"price_mxn" numeric(12, 2) NOT NULL,
	"included_minutes" integer NOT NULL,
	"overage_mxn_per_minute" numeric(12, 2) NOT NULL,
	"default_extra_minutes_limit" integer NOT NULL,
	"max_numbers" integer DEFAULT 1 NOT NULL,
	"max_seats" integer DEFAULT 5 NOT NULL,
	"trial_days" integer DEFAULT 0 NOT NULL,
	"trial_minutes" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"public" boolean DEFAULT false NOT NULL,
	"placeholder" boolean DEFAULT false NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"tenant_id" text PRIMARY KEY NOT NULL,
	"plan_key" text NOT NULL,
	"status" "subscription_status" NOT NULL,
	"price_mxn" numeric(12, 2) NOT NULL,
	"overage_mxn_per_minute" numeric(12, 2) NOT NULL,
	"included_minutes" integer NOT NULL,
	"extra_minutes_limit" integer NOT NULL,
	"trial_ends_at" timestamp with time zone,
	"current_period_start" timestamp with time zone,
	"current_period_end" timestamp with time zone,
	"provider" text DEFAULT 'none' NOT NULL,
	"provider_customer_id" text,
	"provider_subscription_id" text,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plan_features" ADD CONSTRAINT "plan_features_plan_key_plans_key_fk" FOREIGN KEY ("plan_key") REFERENCES "public"."plans"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_features" ADD CONSTRAINT "plan_features_feature_key_features_key_fk" FOREIGN KEY ("feature_key") REFERENCES "public"."features"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_key_plans_key_fk" FOREIGN KEY ("plan_key") REFERENCES "public"."plans"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- The plan catalog is readable by every business (the Billing page shows the options); only the
-- platform changes it. A business reads its own subscription; only the platform writes it.
GRANT SELECT ON plans, plan_features, subscriptions TO vap_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON plans, plan_features, subscriptions TO vap_admin;
--> statement-breakpoint
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE subscriptions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON subscriptions USING (tenant_id = current_setting('app.tenant_id', true)) WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
--> statement-breakpoint
-- Gate G1 defaults (2026-12-04): placeholder plans, labelled not for sale, MXN with tax included.
-- "Piloto" matches how every business works today: today's features, no charge.
INSERT INTO plans (key, name, description, price_mxn, included_minutes, overage_mxn_per_minute, default_extra_minutes_limit, max_numbers, max_seats, trial_days, trial_minutes, active, public, placeholder, sort) VALUES
  ('piloto', 'Piloto', 'Pilot businesses: today''s features at no charge, assigned by staff.', 0, 1000, 0, 0, 1, 10, 0, 0, true, false, false, 0),
  ('basico', 'Básico', 'AI receptionist with approved answers, follow-ups and call scoring.', 799, 150, 4.00, 100, 1, 3, 14, 60, true, true, true, 1),
  ('profesional', 'Profesional', 'Básico plus tools, custom branding and more minutes.', 1499, 400, 3.50, 100, 2, 10, 14, 60, true, true, true, 2);
--> statement-breakpoint
INSERT INTO plan_features (plan_key, feature_key, enabled) VALUES
  ('piloto', 'follow_ups', true), ('piloto', 'knowledge_gaps', true), ('piloto', 'scoring', true), ('piloto', 'tools.test_lookup', true),
  ('basico', 'follow_ups', true), ('basico', 'knowledge_gaps', true), ('basico', 'scoring', true), ('basico', 'tools.test_lookup', false),
  ('profesional', 'follow_ups', true), ('profesional', 'knowledge_gaps', true), ('profesional', 'scoring', true), ('profesional', 'tools.test_lookup', true), ('profesional', 'branding', true);
--> statement-breakpoint
-- Every existing business keeps working as today: Piloto, no charge ("comped").
INSERT INTO subscriptions (tenant_id, plan_key, status, price_mxn, overage_mxn_per_minute, included_minutes, extra_minutes_limit, updated_by)
  SELECT id, 'piloto', 'comped', 0, 0, 1000, 0, 'migration' FROM tenants ON CONFLICT DO NOTHING;
