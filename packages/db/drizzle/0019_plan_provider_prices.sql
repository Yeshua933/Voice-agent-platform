CREATE TABLE "plan_provider_prices" (
	"plan_key" text NOT NULL,
	"provider" text NOT NULL,
	"product_id" text NOT NULL,
	"price_id" text NOT NULL,
	"amount_mxn" numeric(12, 2) NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_provider_prices_plan_key_provider_pk" PRIMARY KEY("plan_key","provider")
);
--> statement-breakpoint
ALTER TABLE "plan_provider_prices" ADD CONSTRAINT "plan_provider_prices_plan_key_plans_key_fk" FOREIGN KEY ("plan_key") REFERENCES "public"."plans"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON plan_provider_prices TO vap_admin;
