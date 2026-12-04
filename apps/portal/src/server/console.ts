// Admin console reads and writes for one business (P8). Cross-business, so everything runs as
// vap_admin; the server functions in fns.ts check the platform permission first.
import { desc, eq, sql } from "drizzle-orm";
import { schema, withAdmin } from "@vap/db";
import { pool } from "./db";

const { adminAudit, tenants } = schema;

export async function businessRecord(tenantId: string) {
  return withAdmin(pool, async (db) => {
    const [t] = await db.select().from(tenants).where(eq(tenants.id, tenantId));
    if (!t) return null;
    const numbers = await db.select().from(schema.phoneNumbers).where(eq(schema.phoneNumbers.tenantId, tenantId)).orderBy(schema.phoneNumbers.e164);
    return {
      id: t.id,
      name: t.name,
      timezone: t.timezone,
      retentionDays: t.retentionDays,
      createdAt: t.createdAt.toISOString(),
      suspendedAt: t.suspendedAt ? t.suspendedAt.toISOString() : null,
      suspendedReason: t.suspendedReason,
      numbers: numbers.map((n) => ({ e164: n.e164, label: n.label, active: n.active })),
    };
  });
}

/** Every feature in the catalog with this business's own setting and the result. */
export async function businessFeatures(tenantId: string) {
  return withAdmin(pool, async (db) => {
    const res = await db.execute<{
      key: string;
      name: string;
      description: string;
      stage: string;
      default_enabled: boolean;
      killed: boolean;
      enabled: boolean | null;
      reason: string | null;
      updated_by: string | null;
      updated_at: Date | null;
    }>(sql`
      SELECT f.key, f.name, f.description, f.stage, f.default_enabled, f.killed, tf.enabled, tf.reason, tf.updated_by, tf.updated_at
        FROM features f LEFT JOIN tenant_features tf ON tf.key = f.key AND tf.tenant_id = ${tenantId}
       ORDER BY f.key`);
    return res.rows.map((r) => ({
      key: r.key,
      name: r.name,
      description: r.description,
      stage: r.stage,
      defaultEnabled: r.default_enabled,
      killed: r.killed,
      override: r.enabled,
      effective: !r.killed && (r.enabled ?? r.default_enabled),
      reason: r.reason,
      updatedBy: r.updated_by,
      updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null,
    }));
  });
}

/** Calls, minutes and cost per day for the last 30 days, and this and last month's totals. */
export async function businessUsage(tenantId: string) {
  return withAdmin(pool, async (db) => {
    const tz = sql`(SELECT timezone FROM tenants WHERE id = ${tenantId})`;
    const days = await db.execute<{ day: string; calls: number; minutes: string; cost: string }>(sql`
      SELECT to_char(d, 'YYYY-MM-DD') AS day,
             count(c.id)::int AS calls,
             coalesce(round(sum(extract(epoch FROM (coalesce(c.ended_at, now()) - c.started_at)) / 60.0)::numeric, 1), 0)::text AS minutes,
             coalesce(sum(c.cost_total_usd), 0)::text AS cost
        FROM generate_series((now() AT TIME ZONE ${tz})::date - 29, (now() AT TIME ZONE ${tz})::date, interval '1 day') d
        LEFT JOIN calls c ON c.tenant_id = ${tenantId} AND (c.started_at AT TIME ZONE ${tz})::date = d::date
       GROUP BY d ORDER BY d`);
    const months = await db.execute<{ month: string; calls: number; cost: string }>(sql`
      SELECT to_char(date_trunc('month', c.started_at AT TIME ZONE ${tz}), 'YYYY-MM') AS month, count(*)::int AS calls, coalesce(sum(c.cost_total_usd), 0)::text AS cost
        FROM calls c
       WHERE c.tenant_id = ${tenantId} AND c.started_at AT TIME ZONE ${tz} >= date_trunc('month', now() AT TIME ZONE ${tz}) - interval '1 month'
       GROUP BY 1 ORDER BY 1 DESC`);
    return { days: days.rows, months: months.rows };
  });
}

export async function businessAudit(tenantId: string) {
  return withAdmin(pool, async (db) => {
    const rows = await db
      .select({ id: adminAudit.id, who: adminAudit.adminEmail, action: adminAudit.action, callId: adminAudit.callId, at: adminAudit.at })
      .from(adminAudit)
      .where(eq(adminAudit.subjectTenantId, tenantId))
      .orderBy(desc(adminAudit.id))
      .limit(200);
    return rows.map((r) => ({ ...r, at: r.at.toISOString() }));
  });
}

export async function setSuspended(tenantId: string, suspended: boolean, reason: string | null) {
  await withAdmin(pool, (db) =>
    db
      .update(tenants)
      .set(suspended ? { suspendedAt: new Date(), suspendedReason: reason } : { suspendedAt: null, suspendedReason: null })
      .where(eq(tenants.id, tenantId)),
  );
}
