CREATE TABLE "onboarding" (
	"subject_tenant_id" text PRIMARY KEY NOT NULL,
	"stage" text DEFAULT 'setup' NOT NULL,
	"steps" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"working_alone" boolean DEFAULT false NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"live_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "onboarding" ADD CONSTRAINT "onboarding_subject_tenant_id_tenants_id_fk" FOREIGN KEY ("subject_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON onboarding TO vap_admin;
--> statement-breakpoint
-- Businesses that exist before onboarding was built are already live.
INSERT INTO onboarding (subject_tenant_id, stage, created_by, live_at) SELECT id, 'live', 'migration', now() FROM tenants ON CONFLICT DO NOTHING;
