// Admin console reads and writes for one business (P8). Cross-business, so everything runs as
// vap_admin; the server functions in fns.ts check the platform permission first.
import { randomUUID } from "node:crypto";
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

/** Recover an imported organization that has no team. Never replace an existing member. */
export async function assignFirstBusinessOwner(tenantId: string, email: string, by: string) {
  return withAdmin(pool, async (db) => {
    const tenant = await db.execute(sql`SELECT id FROM tenants WHERE id = ${tenantId} FOR UPDATE`);
    if (!tenant.rowCount) throw new Error("Business not found");
    await db.execute(sql`SET LOCAL ROLE vap_auth`);
    const org = await db.execute(sql`SELECT id FROM organization WHERE id = ${tenantId} FOR UPDATE`);
    if (!org.rowCount) throw new Error("Business has no organization");
    const team = await db.execute(sql`SELECT 1 FROM member WHERE "organizationId" = ${tenantId} LIMIT 1`);
    if (team.rowCount) return { ok: false as const, reason: "This business already has a team." };
    const users = await db.execute<{ id: string }>(sql`SELECT id FROM "user" WHERE lower(email) = ${email} AND "emailVerified" FOR UPDATE`);
    if (users.rows.length !== 1) return { ok: false as const, reason: "Enter an existing verified portal email." };
    await db.execute(sql`INSERT INTO member (id, "organizationId", "userId", role, "createdAt")
      VALUES (${randomUUID()}, ${tenantId}, ${users.rows[0]!.id}, 'owner', now())`);
    await db.execute(sql`SET LOCAL ROLE vap_admin`);
    await db.insert(adminAudit).values({ adminEmail: by, action: `first_business_owner:${email}`, subjectTenantId: tenantId });
    return { ok: true as const };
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
      plan_enabled: boolean | null;
    }>(sql`
      SELECT f.key, f.name, f.description, f.stage, f.default_enabled, f.killed, tf.enabled, tf.reason, tf.updated_by, tf.updated_at, pf.enabled AS plan_enabled
        FROM features f
        LEFT JOIN tenant_features tf ON tf.key = f.key AND tf.tenant_id = ${tenantId}
        LEFT JOIN subscriptions s ON s.tenant_id = ${tenantId}
        LEFT JOIN plan_features pf ON pf.plan_key = s.plan_key AND pf.feature_key = f.key
       ORDER BY f.key`);
    return res.rows.map((r) => ({
      key: r.key,
      name: r.name,
      description: r.description,
      stage: r.stage,
      defaultEnabled: r.default_enabled,
      killed: r.killed,
      override: r.enabled,
      planEnabled: r.plan_enabled,
      effective: !r.killed && (r.enabled ?? r.plan_enabled ?? r.default_enabled),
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

// ---- P9: feature catalog and kill switch, platform staff, the full audit log.

/** Every feature with how many businesses have it on, and how many set it themselves. */
export async function featureCatalog() {
  return withAdmin(pool, async (db) => {
    const res = await db.execute<{ key: string; name: string; description: string; stage: string; default_enabled: boolean; killable: boolean; killed: boolean; on_count: number; overrides: number; businesses: number }>(sql`
      SELECT f.key, f.name, f.description, f.stage, f.default_enabled, f.killable, f.killed,
             (SELECT count(*)::int FROM tenants t LEFT JOIN tenant_features tf ON tf.tenant_id = t.id AND tf.key = f.key
               LEFT JOIN subscriptions s ON s.tenant_id = t.id LEFT JOIN plan_features pf ON pf.plan_key = s.plan_key AND pf.feature_key = f.key
               WHERE NOT f.killed AND coalesce(tf.enabled, pf.enabled, f.default_enabled)) AS on_count,
             (SELECT count(*)::int FROM tenant_features tf WHERE tf.key = f.key) AS overrides,
             (SELECT count(*)::int FROM tenants) AS businesses
        FROM features f ORDER BY f.key`);
    return res.rows;
  });
}

/** One feature across every business: its own setting and the result. */
export async function featureRollout(key: string) {
  return withAdmin(pool, async (db) => {
    const res = await db.execute<{ tenant_id: string; name: string; enabled: boolean | null; effective: boolean; reason: string | null }>(sql`
      SELECT t.id AS tenant_id, t.name, tf.enabled, (NOT f.killed AND coalesce(tf.enabled, pf.enabled, f.default_enabled)) AS effective, tf.reason
        FROM tenants t CROSS JOIN features f LEFT JOIN tenant_features tf ON tf.tenant_id = t.id AND tf.key = f.key
        LEFT JOIN subscriptions s ON s.tenant_id = t.id LEFT JOIN plan_features pf ON pf.plan_key = s.plan_key AND pf.feature_key = f.key
       WHERE f.key = ${key} ORDER BY t.name`);
    return res.rows;
  });
}

export async function setKilled(key: string, killed: boolean) {
  return withAdmin(pool, async (db) => {
    const res = await db.execute(sql`UPDATE features SET killed = ${killed} WHERE key = ${key} AND killable`);
    return (res.rowCount ?? 0) > 0;
  });
}

export async function platformStaffList() {
  return withAdmin(pool, (db) => db.select().from(schema.platformStaff).orderBy(schema.platformStaff.email));
}

/** Serialize changes to the owner set and write the role history in the same transaction. */
export async function changeStaff(email: string, role: import("../lib/access").PlatformRole | null, by: string) {
  await withAdmin(pool, async db => {
    const staff = await db.select().from(schema.platformStaff).orderBy(schema.platformStaff.email).for("update");
    if (!staff.some(s => s.email === by && s.role === "platform_owner") || email === by) throw new Error("Not found");
    const current = staff.find(s => s.email === email);
    if (current?.role === "platform_owner" && role !== "platform_owner" && staff.filter(s => s.role === "platform_owner").length === 1)
      throw new Error("The platform needs at least one platform owner");
    if (role) {
      await db.insert(schema.platformStaff).values({ email, role, addedBy: by }).onConflictDoUpdate({target:schema.platformStaff.email,set:{role}});
    } else {
      if (!current) throw new Error("Not found");
      await db.delete(schema.platformStaff).where(eq(schema.platformStaff.email,email));
    }
    if (current?.role === "partner" && role !== "partner") {
      await db.execute(sql`UPDATE partner_requests SET status='revoked', reviewer=${by}, decided_at=now() WHERE requester=${email} AND status='pending'`);
    }
    const action=role ? `${current ? "platform_role" : "platform_staff_add"}:${email}=${role}` : `platform_staff_remove:${email}`;
    await db.insert(adminAudit).values({adminEmail:by,action,beforeValue:{email,role:current?.role??null},afterValue:{email,role}});
  });
}

export interface AuditFilter {
  who?: string;
  tenantId?: string;
  action?: string;
  from?: string;
  to?: string;
}

/** The audit log, newest first, filtered. Business names come with each row. */
export async function auditLog(f: AuditFilter) {
  return withAdmin(pool, async (db) => {
    const res = await db.execute<{ id: number; who: string; action: string; prior: string|null; result: string|null; tenant_id: string | null; tenant_name: string | null; call_id: string | null; at: Date }>(sql`
      SELECT a.id, a.admin_email AS who, a.action, a.before_value::text as prior, a.after_value::text as result, a.subject_tenant_id AS tenant_id, t.name AS tenant_name, a.call_id, a.at
        FROM admin_audit a LEFT JOIN tenants t ON t.id = a.subject_tenant_id
       WHERE (${f.who ?? null}::text IS NULL OR a.admin_email ILIKE '%' || ${f.who ?? null} || '%')
         AND (${f.tenantId ?? null}::text IS NULL OR a.subject_tenant_id = ${f.tenantId ?? null})
         AND (${f.action ?? null}::text IS NULL OR a.action ILIKE '%' || ${f.action ?? null} || '%')
         AND (${f.from ?? null}::date IS NULL OR a.at >= ${f.from ?? null}::date)
         AND (${f.to ?? null}::date IS NULL OR a.at < ${f.to ?? null}::date + 1)
       ORDER BY a.id DESC LIMIT 500`);
    return res.rows.map((r) => ({ ...r, at: new Date(r.at).toISOString() }));
  });
}
