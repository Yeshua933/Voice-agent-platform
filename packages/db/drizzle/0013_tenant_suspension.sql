ALTER TABLE "tenants" ADD COLUMN "suspended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "suspended_reason" text;--> statement-breakpoint
-- A suspended business's numbers resolve to no tenant, so the agent rejects its calls the
-- same way as an unknown number (P8).
CREATE OR REPLACE FUNCTION tenant_for_number(called_e164 text) RETURNS text
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$ SELECT p.tenant_id FROM phone_numbers p JOIN tenants t ON t.id = p.tenant_id
        WHERE p.e164 = called_e164 AND p.active AND t.suspended_at IS NULL $$;
