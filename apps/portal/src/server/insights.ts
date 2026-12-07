// Knowledge insights for the platform (console plan C1): what callers ask across customers, how
// well each customer's agent answers, and where we can help (opportunities to pitch). Read-only.
// Privacy: across customers only topic kinds and counts are shown, never callers' words.
import { sql } from "drizzle-orm";
import { withAdmin } from "@vap/db";
import { pool } from "./db";

export type InsightsRange = 7 | 30 | 90;

type CustomerRow = {
  tenant_id: string;
  name: string;
  industry: string | null;
  language: string | null;
  stage: string | null;
  calls: number;
  calls_unanswered: number;
  questions: number;
  open_topics: number;
  reopened_topics: number;
  answered_topics: number;
  confirmed_topics: number;
  faqs: number;
  has_privacy: boolean;
  days_to_answer: number | null;
  unused_templates: number;
};

export interface Signal {
  key: "unanswered" | "open_topics" | "reopened" | "few_answers" | "no_privacy" | "no_industry" | "unused_templates";
  label: string;
  weight: number;
}

/** A score from 0 to 100: how much a customer would gain from help with its Knowledge, and why. */
function opportunity(c: CustomerRow): { score: number; signals: Signal[]; pitch: string[] } {
  const signals: Signal[] = [];
  const pitch: string[] = [];
  const rate = c.calls ? c.calls_unanswered / c.calls : 0;
  if (c.calls_unanswered > 0) {
    signals.push({ key: "unanswered", label: `${Math.round(rate * 100)}% of calls had an unanswered question`, weight: Math.round(Math.min(rate * 2, 1) * 40) });
  }
  if (c.open_topics > 0) {
    signals.push({ key: "open_topics", label: `${c.open_topics} open topic${c.open_topics === 1 ? "" : "s"}`, weight: Math.round((Math.min(c.open_topics, 10) / 10) * 25) });
    pitch.push(`Knowledge setup session: answer the ${c.open_topics} open topic${c.open_topics === 1 ? "" : "s"} (${c.calls_unanswered} call${c.calls_unanswered === 1 ? "" : "s"} affected).`);
  }
  if (c.reopened_topics > 0) {
    signals.push({ key: "reopened", label: `${c.reopened_topics} answer${c.reopened_topics === 1 ? "" : "s"} did not hold`, weight: 10 });
    pitch.push("Answer review: rewrite answers callers keep asking about.");
  }
  if (c.faqs < 3) signals.push({ key: "few_answers", label: c.faqs === 0 ? "No answers published" : `Only ${c.faqs} answer${c.faqs === 1 ? "" : "s"} published`, weight: 10 });
  if (!c.has_privacy) signals.push({ key: "no_privacy", label: "No privacy notice in the greeting", weight: 5 });
  if (!c.industry) signals.push({ key: "no_industry", label: "Type of business not set", weight: 5 });
  if (c.unused_templates > 0) {
    signals.push({ key: "unused_templates", label: `${c.unused_templates} suggested question${c.unused_templates === 1 ? "" : "s"} not added`, weight: 5 });
    if (c.faqs < 3) pitch.push(`Starter pack: add the ${c.unused_templates} common questions for their type of business.`);
  }
  return { score: Math.min(100, signals.reduce((n, s) => n + s.weight, 0)), signals: signals.sort((a, b) => b.weight - a.weight), pitch };
}

export async function knowledgeInsights(days: InsightsRange) {
  return withAdmin(pool, async (db) => {
    const customers = await db.execute<CustomerRow>(sql`
      WITH live AS (
        SELECT tenant_id, profile FROM context_versions WHERE status = 'published'
      ), recent_calls AS (
        SELECT c.tenant_id, c.id, EXISTS (SELECT 1 FROM unanswered_questions q WHERE q.call_id = c.id) AS unanswered
          FROM calls c WHERE c.started_at > now() - make_interval(days => ${days}) AND c.status NOT IN ('ringing', 'live')
      )
      SELECT t.id AS tenant_id, t.name,
             live.profile->>'industry' AS industry,
             coalesce(live.profile->>'language', 'es-MX') AS language,
             o.stage,
             (SELECT count(*)::int FROM recent_calls r WHERE r.tenant_id = t.id) AS calls,
             (SELECT count(*)::int FROM recent_calls r WHERE r.tenant_id = t.id AND r.unanswered) AS calls_unanswered,
             (SELECT count(*)::int FROM unanswered_questions q WHERE q.tenant_id = t.id AND q.created_at > now() - make_interval(days => ${days})) AS questions,
             (SELECT count(*)::int FROM knowledge_topics k WHERE k.tenant_id = t.id AND k.merged_into_id IS NULL AND k.status IN ('new', 'reopened')
                 AND EXISTS (SELECT 1 FROM unanswered_questions q WHERE q.topic_id = k.id AND q.status = 'open')) AS open_topics,
             (SELECT count(*)::int FROM knowledge_topics k WHERE k.tenant_id = t.id AND k.status = 'reopened') AS reopened_topics,
             (SELECT count(*)::int FROM knowledge_topics k WHERE k.tenant_id = t.id AND k.status = 'answered') AS answered_topics,
             (SELECT count(*)::int FROM knowledge_topics k WHERE k.tenant_id = t.id AND k.status = 'confirmed') AS confirmed_topics,
             coalesce(jsonb_array_length(live.profile->'faqs'), 0) AS faqs,
             coalesce(length(live.profile->>'greetingDisclosure'), 0) > 0 AS has_privacy,
             (SELECT round(avg(extract(epoch FROM k.answered_at - k.first_seen_at) / 86400)::numeric, 1)::float FROM knowledge_topics k
               WHERE k.tenant_id = t.id AND k.answered_at IS NOT NULL) AS days_to_answer,
             (SELECT count(*)::int FROM knowledge_templates kt
               WHERE kt.active AND kt.industry = live.profile->>'industry' AND kt.language = coalesce(live.profile->>'language', 'es-MX')
                 AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(live.profile->'faqs', '[]'::jsonb)) f WHERE lower(f->>'question') = lower(kt.question))) AS unused_templates
        FROM tenants t
        LEFT JOIN live ON live.tenant_id = t.id
        LEFT JOIN onboarding o ON o.subject_tenant_id = t.id
       ORDER BY t.name`);

    // Calls and calls with an unanswered question, per week (the last 8 weeks), across customers.
    const weeks = await db.execute<{ week: string; calls: number; unanswered: number }>(sql`
      SELECT to_char(date_trunc('week', c.started_at), 'YYYY-MM-DD') AS week, count(*)::int AS calls,
             count(*) FILTER (WHERE EXISTS (SELECT 1 FROM unanswered_questions q WHERE q.call_id = c.id))::int AS unanswered
        FROM calls c
       WHERE c.started_at > date_trunc('week', now()) - interval '7 weeks' AND c.status NOT IN ('ringing', 'live')
       GROUP BY 1 ORDER BY 1`);

    // What callers ask, by type of business and topic kind. Topics without a kind count as "other".
    const kinds = await db.execute<{ industry: string; kind: string; customers: number; calls: number; questions: number; answered_customers: number }>(sql`
      WITH live AS (SELECT tenant_id, coalesce(profile->>'industry', 'unset') AS industry FROM context_versions WHERE status = 'published')
      SELECT live.industry, coalesce(k.kind, 'other') AS kind,
             count(DISTINCT q.tenant_id)::int AS customers,
             count(DISTINCT q.call_id)::int AS calls,
             count(q.id)::int AS questions,
             count(DISTINCT q.tenant_id) FILTER (WHERE k.status IN ('answered', 'confirmed'))::int AS answered_customers
        FROM unanswered_questions q
        JOIN knowledge_topics k ON k.id = q.topic_id
        JOIN live ON live.tenant_id = q.tenant_id
       WHERE q.created_at > now() - make_interval(days => ${days})
       GROUP BY 1, 2
       ORDER BY 1, calls DESC`);
    const industryCalls = await db.execute<{ industry: string; calls: number; customers: number }>(sql`
      WITH live AS (SELECT tenant_id, coalesce(profile->>'industry', 'unset') AS industry FROM context_versions WHERE status = 'published')
      SELECT live.industry, count(c.id)::int AS calls, count(DISTINCT live.tenant_id)::int AS customers
        FROM live LEFT JOIN calls c ON c.tenant_id = live.tenant_id AND c.started_at > now() - make_interval(days => ${days}) AND c.status NOT IN ('ringing', 'live')
       GROUP BY 1`);

    const rows = customers.rows.map((c) => ({
      tenantId: c.tenant_id,
      name: c.name,
      industry: c.industry,
      language: c.language,
      stage: c.stage,
      calls: c.calls,
      callsUnanswered: c.calls_unanswered,
      questions: c.questions,
      openTopics: c.open_topics,
      reopenedTopics: c.reopened_topics,
      answeredTopics: c.answered_topics,
      confirmedTopics: c.confirmed_topics,
      faqs: c.faqs,
      hasPrivacy: c.has_privacy,
      daysToAnswer: c.days_to_answer,
      unusedTemplates: c.unused_templates,
      ...opportunity(c),
    }));
    const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((n, r) => n + f(r), 0);
    const answeredOrConfirmed = sum((r) => r.answeredTopics + r.confirmedTopics);
    const answerDays = rows.filter((r) => r.daysToAnswer !== null).map((r) => r.daysToAnswer!);
    return {
      days,
      totals: {
        customers: rows.length,
        calls: sum((r) => r.calls),
        callsUnanswered: sum((r) => r.callsUnanswered),
        openTopics: sum((r) => r.openTopics),
        answeredTopics: answeredOrConfirmed,
        reopenedTopics: sum((r) => r.reopenedTopics),
        confirmedTopics: sum((r) => r.confirmedTopics),
        avgDaysToAnswer: answerDays.length ? Math.round((answerDays.reduce((a, b) => a + b, 0) / answerDays.length) * 10) / 10 : null,
      },
      weeks: weeks.rows,
      kinds: kinds.rows,
      industries: industryCalls.rows,
      customers: rows.sort((a, b) => b.score - a.score),
    };
  });
}
