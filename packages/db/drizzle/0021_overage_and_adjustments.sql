CREATE TYPE "public"."billing_adjustment_kind" AS ENUM('credit', 'refund', 'discount');--> statement-breakpoint
CREATE TYPE "public"."usage_hold_status" AS ENUM('held', 'released', 'waived');--> statement-breakpoint
CREATE TABLE "billing_adjustments" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "billing_adjustments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"subject_tenant_id" text NOT NULL,
	"kind" "billing_adjustment_kind" NOT NULL,
	"amount_mxn" numeric(12, 2),
	"percent_off" integer,
	"invoice_id" text,
	"reason" text NOT NULL,
	"provider_ref" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usage_holds" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "usage_holds_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"subject_tenant_id" text NOT NULL,
	"day" date NOT NULL,
	"minutes" integer NOT NULL,
	"usual_minutes" integer NOT NULL,
	"status" "usage_hold_status" DEFAULT 'held' NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usage_reports" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "usage_reports_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"subject_tenant_id" text NOT NULL,
	"period" date NOT NULL,
	"minutes" integer NOT NULL,
	"total_after" integer NOT NULL,
	"identifier" text NOT NULL,
	"provider" text NOT NULL,
	"reported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plan_provider_prices" ADD COLUMN "overage_price_id" text;--> statement-breakpoint
ALTER TABLE "plan_provider_prices" ADD COLUMN "overage_amount_mxn" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "billing_adjustments" ADD CONSTRAINT "billing_adjustments_subject_tenant_id_tenants_id_fk" FOREIGN KEY ("subject_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_holds" ADD CONSTRAINT "usage_holds_subject_tenant_id_tenants_id_fk" FOREIGN KEY ("subject_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_reports" ADD CONSTRAINT "usage_reports_subject_tenant_id_tenants_id_fk" FOREIGN KEY ("subject_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "usage_holds_tenant_day_idx" ON "usage_holds" USING btree ("subject_tenant_id","day");--> statement-breakpoint
CREATE UNIQUE INDEX "usage_reports_identifier_idx" ON "usage_reports" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "usage_reports_tenant_period_idx" ON "usage_reports" USING btree ("subject_tenant_id","period");
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON usage_reports, usage_holds, billing_adjustments TO vap_admin;