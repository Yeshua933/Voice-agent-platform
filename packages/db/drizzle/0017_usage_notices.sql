CREATE TABLE "usage_notices" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "usage_notices_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"tenant_id" text NOT NULL,
	"period" text NOT NULL,
	"kind" text NOT NULL,
	"used_minutes" integer NOT NULL,
	"included_minutes" integer NOT NULL,
	"extra_limit" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "usage_notices" ADD CONSTRAINT "usage_notices_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "usage_notices_once_uq" ON "usage_notices" USING btree ("tenant_id","period","kind");--> statement-breakpoint
-- A business reads its own notices; the worker (vap_admin) raises them.
GRANT SELECT ON usage_notices TO vap_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON usage_notices TO vap_admin;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO vap_admin;
--> statement-breakpoint
ALTER TABLE usage_notices ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE usage_notices FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON usage_notices USING (tenant_id = current_setting('app.tenant_id', true)) WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
