-- The agent learns the tenant from the called number before it can set app.tenant_id.
-- This function answers only that one question, so vap_app never needs to read
-- phone_numbers across tenants. SECURITY DEFINER runs it as the owner (bypasses RLS).
CREATE FUNCTION tenant_for_number(called_e164 text) RETURNS text
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$ SELECT tenant_id FROM phone_numbers WHERE e164 = called_e164 AND active $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION tenant_for_number(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION tenant_for_number(text) TO vap_app, vap_admin;
