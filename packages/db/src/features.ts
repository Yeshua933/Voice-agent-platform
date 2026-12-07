// Feature switches (P4): is a feature on for a business? Used by the portal and the worker.
// Decision order: platform kill switch → off; else the business's own setting (set by staff);
// else the business's plan (B1); else the catalog default.
import { sql } from "drizzle-orm";
import type pg from "pg";
import { withAdmin } from "./client.js";

/** Feature keys in the catalog today (migration 0012). Tools use "tools.<name>". */
export type FeatureKey = "follow_ups" | "knowledge_gaps" | "knowledge_templates" | "knowledge_share" | "knowledge_weekly" | "scoring" | "scoring.ai_reviewer" | "branding" | `tools.${string}`;

/** Every feature's state for one business, as { key: on }. Unknown keys read as off. */
export async function featureStates(pool: pg.Pool, tenantId: string): Promise<Record<string, boolean>> {
  return withAdmin(pool, async (db) => {
    const res = await db.execute<{ key: string; on: boolean }>(sql`
      SELECT f.key, (NOT f.killed AND coalesce(tf.enabled, pf.enabled, f.default_enabled)) AS on
        FROM features f
        LEFT JOIN tenant_features tf ON tf.key = f.key AND tf.tenant_id = ${tenantId}
        LEFT JOIN subscriptions s ON s.tenant_id = ${tenantId}
        LEFT JOIN plan_features pf ON pf.plan_key = s.plan_key AND pf.feature_key = f.key`);
    return Object.fromEntries(res.rows.map((r) => [r.key, r.on]));
  });
}

export async function isEnabled(pool: pg.Pool, tenantId: string, key: FeatureKey): Promise<boolean> {
  return (await featureStates(pool, tenantId))[key] ?? false;
}

/** Turn a feature on or off for one business (the console writes the audit log entry). */
export async function setTenantFeature(pool: pg.Pool, input: { tenantId: string; key: FeatureKey; enabled: boolean; reason: string | null; by: string }) {
  await withAdmin(pool, (db) =>
    db.execute(sql`
      INSERT INTO tenant_features (tenant_id, key, enabled, reason, updated_by) VALUES (${input.tenantId}, ${input.key}, ${input.enabled}, ${input.reason}, ${input.by})
      ON CONFLICT (tenant_id, key) DO UPDATE SET enabled = EXCLUDED.enabled, reason = EXCLUDED.reason, updated_by = EXCLUDED.updated_by, updated_at = now()`),
  );
}
