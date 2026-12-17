// Platform admin (you only). Cross-business reads use withAdmin (role vap_admin, which bypasses
// row-level security); tenant pages never call these. Plan: transcript-portal.md
// "Platform admin overview (you only)".
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { schema, withAdmin, suggestCountry, type Db } from "@vap/db";
const { onboarding } = schema;
import { pool } from "./db";

const { adminAudit, contextVersions, phoneNumbers, priceRates, tenants } = schema;

export async function audit(adminEmail: string, action: string, subjectTenantId: string | null, callId: string | null = null) {
  await withAdmin(pool, (db) => db.insert(adminAudit).values({ adminEmail, action, subjectTenantId, callId }));
}

export async function allTenants() {
  return withAdmin(pool, (db) => db.select({ id: tenants.id, name: tenants.name }).from(tenants).orderBy(tenants.name));
}

/** One row per business: live now, today's calls/minutes/cost (business time zone), quality, work. */
export async function overview() {
  return withAdmin(pool, async (db) => {
    const res = await db.execute<{
      id: string;
      name: string;
      timezone: string;
      live: number;
      calls_today: number;
      minutes_today: string;
      cost_today: string;
      avg_score_30d: string | null;
      open_follow_ups: number;
      published_version: number | null;
      has_draft: boolean;
      numbers: string | null;
      suspended: boolean;
    }>(sql`
      SELECT t.id, t.name, t.timezone, t.suspended_at IS NOT NULL AS suspended,
        (SELECT count(*)::int FROM calls c WHERE c.tenant_id = t.id AND c.status IN ('ringing', 'live')) AS live,
        (SELECT count(*)::int FROM calls c WHERE c.tenant_id = t.id
           AND (c.started_at AT TIME ZONE t.timezone)::date = (now() AT TIME ZONE t.timezone)::date) AS calls_today,
        (SELECT coalesce(round(sum(extract(epoch FROM (coalesce(c.ended_at, now()) - c.started_at))) / 60, 1), 0)::text FROM calls c
          WHERE c.tenant_id = t.id AND (c.started_at AT TIME ZONE t.timezone)::date = (now() AT TIME ZONE t.timezone)::date) AS minutes_today,
        (SELECT coalesce(sum(c.cost_total_usd), 0)::text FROM calls c WHERE c.tenant_id = t.id
           AND (c.started_at AT TIME ZONE t.timezone)::date = (now() AT TIME ZONE t.timezone)::date) AS cost_today,
        (SELECT round(avg(s.overall), 0)::text FROM call_scores s JOIN calls c ON c.id = s.call_id
          WHERE c.tenant_id = t.id AND c.started_at > now() - interval '30 days') AS avg_score_30d,
        (SELECT count(*)::int FROM calls c WHERE c.tenant_id = t.id AND c.follow_up IN ('to_call_back', 'in_progress')) AS open_follow_ups,
        (SELECT v.version FROM context_versions v WHERE v.tenant_id = t.id AND v.status = 'published') AS published_version,
        EXISTS (SELECT 1 FROM context_versions v WHERE v.tenant_id = t.id AND v.status = 'draft') AS has_draft,
        (SELECT string_agg(p.e164, ', ') FROM phone_numbers p WHERE p.tenant_id = t.id AND p.active) AS numbers
      FROM tenants t ORDER BY t.name`);
    return res.rows.map((r) => ({
      ...r,
      costPerCall: r.calls_today > 0 ? (Number(r.cost_today) / r.calls_today).toFixed(6) : null,
    }));
  });
}

export async function listRates() {
  return withAdmin(pool, (db) => db.select().from(priceRates).orderBy(priceRates.provider, priceRates.sku, sql`${priceRates.effectiveFrom} DESC`));
}

/** A new price takes effect on a date; the rate it replaces ends that day. Old calls keep their rate. */
export async function addRate(rate: { provider: string; sku: string; unit: string; usdPerUnit: string; effectiveFrom: string; sourceUrl: string | null }) {
  await withAdmin(pool, async (db) => {
    await db.execute(sql`UPDATE price_rates SET effective_to = ${rate.effectiveFrom}::date
      WHERE provider = ${rate.provider} AND sku = ${rate.sku} AND effective_to IS NULL AND effective_from < ${rate.effectiveFrom}::date`);
    await db.insert(priceRates).values(rate);
  });
}

export async function health() {
  const agentUrl = process.env.AGENT_URL ?? `http://127.0.0.1:${process.env.PORT ?? 3100}`;
  let agent: "up" | "down" = "down";
  try {
    const res = await fetch(`${agentUrl}/health`, { signal: AbortSignal.timeout(2000) });
    agent = res.ok ? "up" : "down";
  } catch {
    agent = "down";
  }
  const stats = await withAdmin(pool, async (db) => {
    const res = await db.execute<{ stuck: number; queued: number; running: number; failed: number; errors_24h: number; abandoned_24h: number }>(sql`
      SELECT
        (SELECT count(*)::int FROM calls WHERE status IN ('ringing', 'live') AND started_at < now() - interval '2 hours') AS stuck,
        (SELECT count(*)::int FROM score_jobs WHERE status = 'queued') AS queued,
        (SELECT count(*)::int FROM score_jobs WHERE status = 'running') AS running,
        (SELECT count(*)::int FROM score_jobs WHERE status = 'failed') AS failed,
        (SELECT count(*)::int FROM call_events WHERE type IN ('realtime_error', 'socket_error', 'transcription_failed') AND at > now() - interval '24 hours') AS errors_24h,
        (SELECT count(*)::int FROM calls WHERE status = 'abandoned' AND started_at > now() - interval '24 hours') AS abandoned_24h`);
    return res.rows[0]!;
  });
  return { agentUrl, agent, ...stats };
}

/**
 * A new business, its owner and a Knowledge draft. `phone` is the agent's number (staff assign it;
 * self-serve sign-ups get one later, B13); `publicPhone` is the business's own line for callers.
 */
export async function createBusiness(
  input: { id: string; name: string; timezone: string; phone?: string; publicPhone?: string; ownerEmail: string; planKey?: string; country?: string; locale?: string },
  by: string,
  signup?: { db: Db },
  transaction?: Db,
) {
  const create = async (db: Db) => {
    await db.insert(tenants).values({
      id: input.id,
      name: input.name,
      slug: input.id,
      timezone: input.timezone,
      country: input.country ?? suggestCountry(input.phone ?? input.publicPhone, input.timezone),
      locale: input.locale ?? null,
    });
    if (input.phone) await db.insert(phoneNumbers).values({ e164: input.phone, tenantId: input.id, label: "Added from the admin overview" });
    // Billing (B1, B10): a pilot (no charge) is comped by staff now; any other plan waits for the
    // owner to start it on the Billing page (free trial, then their card), so nothing is charged here.
    const planKey = input.planKey ?? "piloto";
    const status = planKey === "piloto" ? "comped" : "onboarding";
    const inserted = await db.execute(sql`INSERT INTO subscriptions (tenant_id, plan_key, status, price_mxn, overage_mxn_per_minute, included_minutes, extra_minutes_limit, updated_by)
      SELECT ${input.id}, key, ${status}::subscription_status, price_mxn, overage_mxn_per_minute, included_minutes, 0, ${by} FROM plans WHERE key = ${planKey} AND active AND (key = 'piloto' OR (NOT placeholder AND price_mxn > 0))`);
    if (!inserted.rowCount) throw new Error(`Plan ${planKey} is not offered`);
    // Onboarding (B10): the business starts in setup; its checklist shows until it goes live.
    await db.insert(onboarding).values({ subjectTenantId: input.id, stage: "setup", createdBy: by });
    const profile = {
      businessId: input.id,
      name: input.name,
      location: "Pendiente",
      website: "https://example.com/",
      publicPhone: input.publicPhone ?? input.phone ?? "",
      publishedHours: "Pendiente de confirmar",
      services: ["Pendiente"],
      sectors: [],
    };
    const { buildInstructions } = await import("@vap/context");
    await db.insert(contextVersions).values({
      tenantId: input.id,
      version: 1,
      status: "draft",
      profile,
      instructions: buildInstructions(profile),
      note: "Created from the admin overview; the owner completes and publishes it",
      createdBy: by,
    });
    // The runtime login can switch roles within this same transaction. If any auth
    // write fails, release the tenant ID and phone number along with the draft.
    await db.execute(sql`SET LOCAL ROLE vap_auth`);
    await db.execute(sql`INSERT INTO "organization" (id, name, slug, "createdAt") VALUES (${input.id}, ${input.name}, ${input.id}, now())`);
    const email = input.ownerEmail.trim().toLowerCase();
    const existing = await db.execute<{ id: string }>(sql`SELECT id FROM "user" WHERE lower(email) = ${email}`);
    const userId = existing.rows[0]?.id ?? randomUUID();
    if (!existing.rows[0]) {
      await db.execute(sql`INSERT INTO "user" (id, name, email, "emailVerified") VALUES (${userId}, ${email}, ${email}, ${Boolean(signup)})`);
    } else if (signup) {
      throw new Error("A login already exists for this address");
    }
    await db.execute(sql`INSERT INTO "member" (id, "organizationId", "userId", role, "createdAt") VALUES (${randomUUID()}, ${input.id}, ${userId}, 'owner', now())`);
    await db.execute(sql`SET LOCAL ROLE vap_admin`);
  };
  return transaction ? create(transaction) : signup ? create(signup.db) : withAdmin(pool, create);
}
