-- Roles and row-level security (RLS) for every tenant table.
--
-- vap_app   : tenant pages and the agent. Sees only rows whose tenant_id matches
--             the transaction setting app.tenant_id (SET LOCAL via withTenant()).
-- vap_admin : platform admin pages. Bypasses RLS to read across businesses.
-- Both are NOLOGIN. The runtime login role (created by scripts/cli.ts) is granted
-- both without inheriting, so it has no table rights until it runs SET LOCAL ROLE.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vap_app') THEN
    CREATE ROLE vap_app NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vap_admin') THEN
    CREATE ROLE vap_admin NOLOGIN BYPASSRLS;
  END IF;
END
$$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO vap_app, vap_admin;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO vap_admin;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO vap_app, vap_admin;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON
  tenants, phone_numbers, context_versions, calls, transcript_lines, call_events,
  cost_lines, tool_calls, call_scores, call_ratings, unanswered_questions
  TO vap_app;
--> statement-breakpoint
-- Shared price table: tenants may read rates (to price their own calls), only admin edits.
GRANT SELECT ON price_rates TO vap_app;
--> statement-breakpoint
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON tenants
  USING (id = current_setting('app.tenant_id', true))
  WITH CHECK (id = current_setting('app.tenant_id', true));
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'phone_numbers', 'context_versions', 'calls', 'transcript_lines', 'call_events',
    'cost_lines', 'tool_calls', 'call_scores', 'call_ratings', 'unanswered_questions'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting(''app.tenant_id'', true)) WITH CHECK (tenant_id = current_setting(''app.tenant_id'', true))',
      t
    );
  END LOOP;
END
$$;
