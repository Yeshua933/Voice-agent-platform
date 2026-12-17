// Configurable client dashboard data loader and config saver (tenant-scoped via RLS).
// Never exposes platform USD costs to business roles (gate D3).
import { desc, eq, sql } from "drizzle-orm";
import { resolveDashboardConfig, type BusinessProfile, type DashboardConfig } from "@vap/context";
import { schema, usageSummary, withTenant } from "@vap/db";
import type { BusinessPermission } from "../lib/access";
import { pool } from "./db";

const { contextVersions, phoneNumbers, tenants } = schema;

export interface DashboardAccess {
  permissions: readonly BusinessPermission[];
  features: Record<string, boolean>;
  userEmail: string;
}

export async function loadDashboard(tenantId: string, access: DashboardAccess) {
  const can = (p: BusinessPermission) => access.permissions.includes(p);
  const canCalls = can("calls:read");
  const canFollowUpsAll = Boolean(access.features.follow_ups) && can("follow_ups:read");
  const canFollowUpsAssigned = Boolean(access.features.follow_ups) && !canFollowUpsAll && can("follow_ups:read_assigned");
  const canFollowUps = canFollowUpsAll || canFollowUpsAssigned;
  const canScoring = Boolean(access.features.scoring);
  const canGaps = Boolean(access.features.knowledge_gaps) && can("context:read");
  const canUsage = can("insights:read");
  const canContext = can("context:read");

  const data = await withTenant(pool, tenantId, async (db) => {
    const [tenant] = await db
      .select({ id: tenants.id, name: tenants.name, timezone: tenants.timezone, dashboardConfig: tenants.dashboardConfig })
      .from(tenants)
      .where(eq(tenants.id, tenantId));
    if (!tenant) return null;

    const versions = canContext
      ? await db
          .select({ version: contextVersions.version, status: contextVersions.status, profile: contextVersions.profile })
          .from(contextVersions)
          .orderBy(desc(contextVersions.version))
          .limit(5)
      : [];
    const published = versions.find((v) => v.status === "published");
    const draft = versions.find((v) => v.status === "draft");
    const activeProfile = (published?.profile ?? draft?.profile ?? null) as Partial<BusinessProfile> | null;
    const config = resolveDashboardConfig(tenant.dashboardConfig, activeProfile?.industry ?? null, tenant.id);

    const numbers = canContext
      ? await db
          .select({ e164: phoneNumbers.e164, active: phoneNumbers.active, label: phoneNumbers.label })
          .from(phoneNumbers)
          .orderBy(phoneNumbers.e164)
      : [];

    const kpiRes = await db.execute<{
      live_now: number;
      calls_today: number;
      open_follow_ups: number;
      open_questions: number;
      avg_score_30d: number | null;
    }>(sql`
      SELECT
        (SELECT count(*)::int FROM calls WHERE status IN ('ringing', 'live')) AS live_now,
        (SELECT count(*)::int FROM calls WHERE (started_at AT TIME ZONE ${tenant.timezone})::date = (now() AT TIME ZONE ${tenant.timezone})::date) AS calls_today,
        (SELECT count(*)::int FROM calls WHERE follow_up IN ('to_call_back', 'in_progress')
           AND (${canFollowUpsAll}::boolean OR lower(coalesce(follow_up_assignee, '')) = lower(${access.userEmail}))) AS open_follow_ups,
        (SELECT count(*)::int FROM unanswered_questions WHERE status = 'open') AS open_questions,
        (SELECT round(avg(s.overall))::int FROM call_scores s JOIN calls c ON c.id = s.call_id
           WHERE c.started_at > now() - interval '30 days') AS avg_score_30d
    `);
    const k = kpiRes.rows[0]!;

    const recentCalls = canCalls
      ? (
          await db.execute<{
            id: string;
            caller_masked: string | null;
            topic: string | null;
            status: string;
            follow_up: string;
            started_at: Date;
            score: number | null;
          }>(sql`
            SELECT c.id, c.caller_masked, c.topic, c.status, c.follow_up, c.started_at,
                   (SELECT s.overall FROM call_scores s WHERE s.call_id = c.id ORDER BY s.created_at DESC LIMIT 1) AS score
              FROM calls c
             ORDER BY c.started_at DESC
             LIMIT 5
          `)
        ).rows.map((r) => ({
          id: r.id,
          callerMasked: r.caller_masked,
          topic: r.topic,
          status: r.status,
          followUp: r.follow_up,
          startedAt: new Date(r.started_at).toISOString(),
          score: canScoring ? r.score : null,
        }))
      : [];

    const openFollowUps = canFollowUps
      ? (
          await db.execute<{
            id: string;
            caller_masked: string | null;
            topic: string | null;
            follow_up: string;
            follow_up_assignee: string | null;
            started_at: Date;
          }>(sql`
            SELECT id, caller_masked, topic, follow_up, follow_up_assignee, started_at
              FROM calls
             WHERE follow_up IN ('to_call_back', 'in_progress')
               AND (${canFollowUpsAll}::boolean OR lower(coalesce(follow_up_assignee, '')) = lower(${access.userEmail}))
             ORDER BY started_at ASC
             LIMIT 5
          `)
        ).rows.map((r) => ({
          id: r.id,
          callerMasked: r.caller_masked,
          topic: r.topic,
          followUp: r.follow_up,
          assignee: r.follow_up_assignee,
          startedAt: new Date(r.started_at).toISOString(),
        }))
      : [];

    const openQuestions = canGaps
      ? (
          await db.execute<{ question: string; count: number }>(sql`
            SELECT question, count(*)::int AS count
              FROM unanswered_questions
             WHERE status = 'open'
             GROUP BY question
             ORDER BY count DESC, min(created_at) ASC
             LIMIT 5
          `)
        ).rows
      : [];

    return {
      tenant: { id: tenant.id, name: tenant.name, timezone: tenant.timezone },
      config,
      can: {
        customize: can("settings:edit"),
        calls: canCalls,
        followUps: canFollowUps,
        scoring: canScoring,
        gaps: canGaps,
        usage: canUsage,
        context: canContext,
      },
      kpis: {
        liveNow: canCalls ? k.live_now : null,
        callsToday: canCalls ? k.calls_today : null,
        openFollowUps: canFollowUps ? k.open_follow_ups : null,
        openQuestions: canGaps ? k.open_questions : null,
        avgScore30d: canCalls && canScoring ? k.avg_score_30d : null,
      },
      recentCalls,
      openFollowUps,
      openQuestions,
      agentStatus: canContext
        ? {
            publishedVersion: published?.version ?? null,
            hasDraft: Boolean(draft),
            activeNumbers: numbers.filter((n) => n.active).map((n) => n.e164),
            language: activeProfile?.language ?? "es-MX",
            englishOnRequest: Boolean(activeProfile?.englishOnRequest),
            industry: activeProfile?.industry ?? null,
            faqCount: Array.isArray(activeProfile?.faqs) ? activeProfile.faqs.filter((f) => f.question?.trim() && f.answer?.trim()).length : 0,
          }
        : null,
    };
  });

  if (!data) return null;
  const usage = canUsage ? await usageSummary(pool, tenantId).catch(() => null) : null;
  return {
    ...data,
    usage: usage
      ? {
          usedMinutes: usage.usedMinutes,
          includedMinutes: usage.includedMinutes,
          extraMinutes: usage.extraMinutes,
          extraLimit: usage.extraLimit,
          periodEnd: usage.periodEnd,
        }
      : null,
  };
}

export async function saveDashboard(tenantId: string, config: DashboardConfig) {
  const clean = resolveDashboardConfig(config, null, tenantId);
  await withTenant(pool, tenantId, (db) => db.update(tenants).set({ dashboardConfig: clean }).where(eq(tenants.id, tenantId)));
  return clean;
}
