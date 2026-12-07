// Caller-question topics (Knowledge plan K2). Each unanswered question belongs to a topic, so the
// same need asked in different words ("¿Cuánto cuesta?", "¿Cuál es el precio?") is counted once
// and answered once. Topics come from simple word rules today; the AI reviewer can replace the
// rules later without changing the data, because each question records what found it.
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type pg from "pg";
import { withAdmin, type Db } from "./client.js";
import { knowledgeTopics, unansweredQuestions } from "./schema.js";

/** Known kinds of question, matched in Spanish and English. Order matters: the first match wins. */
export const TOPIC_KINDS = ["price", "hours", "location", "coverage", "appointment", "payment", "safety"] as const;
export type TopicKind = (typeof TOPIC_KINDS)[number];

const RULES: Record<TopicKind, RegExp> = {
  price: /\b(cuanto (me |nos |le |les )?(cuesta|cuestan|cobra|cobran|sale|vale|es)|cobran|precio|costo|cotiza|tarifa|how much|price|cost|quote|rate)/,
  hours: /\b(horario|hora|abren|cierran|abierto|domingo|sabado|festivo|hours|open|close|sunday|saturday|holiday)/,
  location: /\b(donde (estan|queda|se ubican)|ubicacion|direccion|sucursal|where are|address|location)/,
  coverage: /\b(zona|cobertura|llegan a|van a|atienden en|area|cover|come to|service area)/,
  appointment: /\b(cita|agendar|agenda|visita|disponib|appointment|schedule|book|availability|available)/,
  payment: /\b(pago|pagar|tarjeta|efectivo|transferencia|factura|pay|card|cash|invoice)/,
  safety: /\b(seguro para|mascota|ninos|bebe|embaraz|toxico|olor|safe|pet|kids|children|toxic|smell)/,
};

/** Lower case, no accents, no punctuation: so the same words always give the same key. */
export function normalizeQuestion(question: string): string {
  return question
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The topic a question belongs to: a known kind, or the question itself. */
export function topicFor(question: string): { key: string; kind: TopicKind | null; label: string } {
  const text = normalizeQuestion(question);
  const kind = TOPIC_KINDS.find((k) => RULES[k].test(text)) ?? null;
  return kind ? { key: `kind:${kind}`, kind, label: kind } : { key: `q:${text}`, kind: null, label: question.trim() };
}

/**
 * Give every question without a topic its topic, creating topics as needed. A topic that was
 * answered or confirmed reopens when a new open question arrives for it (the answer did not work).
 * Merged topics pass their questions on. Returns how many questions it assigned.
 */
export async function assignTopics(db: Db, tenantId: string): Promise<number> {
  const pending = await db
    .select({ id: unansweredQuestions.id, question: unansweredQuestions.question, status: unansweredQuestions.status, createdAt: unansweredQuestions.createdAt })
    .from(unansweredQuestions)
    .where(isNull(unansweredQuestions.topicId));
  for (const q of pending) {
    const t = topicFor(q.question);
    const [topic] = await db
      .insert(knowledgeTopics)
      .values({ tenantId, key: t.key, kind: t.kind, label: t.label, firstSeenAt: q.createdAt, lastSeenAt: q.createdAt })
      .onConflictDoUpdate({
        target: [knowledgeTopics.tenantId, knowledgeTopics.key],
        set: { lastSeenAt: sql`greatest(${knowledgeTopics.lastSeenAt}, ${q.createdAt.toISOString()}::timestamptz)` },
      })
      .returning({ id: knowledgeTopics.id, status: knowledgeTopics.status, mergedIntoId: knowledgeTopics.mergedIntoId });
    const target = await followMerges(db, topic!.id, topic!.mergedIntoId);
    await db.update(unansweredQuestions).set({ topicId: target }).where(eq(unansweredQuestions.id, q.id));
    if (q.status === "open") {
      await db
        .update(knowledgeTopics)
        .set({ status: "reopened", updatedAt: sql`now()`, updatedBy: "system:new-question" })
        .where(and(eq(knowledgeTopics.id, target), inArray(knowledgeTopics.status, ["answered", "confirmed"])));
    }
  }
  return pending.length;
}

async function followMerges(db: Db, id: string, mergedIntoId: string | null): Promise<string> {
  let current = id;
  let next = mergedIntoId;
  for (let hops = 0; next && hops < 10; hops++) {
    current = next;
    const [row] = await db.select({ mergedIntoId: knowledgeTopics.mergedIntoId }).from(knowledgeTopics).where(eq(knowledgeTopics.id, current));
    next = row?.mergedIntoId ?? null;
  }
  return current;
}

/** After a version is published: topics whose questions it resolved are answered by it. */
export async function markTopicsAnswered(db: Db, questionIds: string[], versionId: string, by: string) {
  if (!questionIds.length) return;
  const rows = await db.selectDistinct({ topicId: unansweredQuestions.topicId }).from(unansweredQuestions).where(inArray(unansweredQuestions.id, questionIds));
  const topicIds = rows.map((r) => r.topicId).filter((id): id is string => Boolean(id));
  if (!topicIds.length) return;
  // The rest of the topic's open questions are covered by the same answer.
  await db
    .update(unansweredQuestions)
    .set({ status: "resolved", resolvedByVersionId: versionId })
    .where(and(inArray(unansweredQuestions.topicId, topicIds), eq(unansweredQuestions.status, "open")));
  await db
    .update(knowledgeTopics)
    .set({ status: "answered", answeredByVersionId: versionId, answeredAt: sql`now()`, updatedAt: sql`now()`, updatedBy: by })
    .where(inArray(knowledgeTopics.id, topicIds));
}

/** Days an answered topic must go unasked before it counts as confirmed (Knowledge plan K4). */
export const CONFIRM_AFTER_DAYS = 14;

/**
 * Answered topics that callers stopped asking about become confirmed: the answer worked.
 * Runs across every business (the worker). Returns how many it confirmed.
 */
export async function confirmAnsweredTopics(pool: pg.Pool): Promise<number> {
  return withAdmin(pool, async (db) => {
    const res = await db.execute(sql`
      UPDATE knowledge_topics t SET status = 'confirmed', updated_at = now(), updated_by = 'system:confirmed'
       WHERE t.status = 'answered' AND t.merged_into_id IS NULL
         AND t.answered_at < now() - make_interval(days => ${CONFIRM_AFTER_DAYS})
         AND NOT EXISTS (SELECT 1 FROM unanswered_questions q WHERE q.topic_id = t.id AND q.status = 'open' AND q.created_at > t.answered_at)`);
    return res.rowCount ?? 0;
  });
}

export interface KnowledgeWeek {
  tenantId: string;
  /** Topics still needing an answer. */
  open: number;
  /** Topics first asked in the last 7 days. */
  newThisWeek: number;
  /** Up to three open topics, most asked first: a kind ("kind:price") or the topic's own words. */
  top: string[];
}

/** Each business's caller-question week, for the weekly summary. Only businesses with open topics. */
export async function knowledgeWeeks(pool: pg.Pool): Promise<KnowledgeWeek[]> {
  return withAdmin(pool, async (db) => {
    const res = await db.execute<{ tenant_id: string; id: string; kind: string | null; label: string; first_seen_at: Date; n: number }>(sql`
      SELECT t.tenant_id, t.id, t.kind, t.label, t.first_seen_at, count(q.id)::int AS n
        FROM knowledge_topics t
        JOIN unanswered_questions q ON q.topic_id = t.id AND q.status = 'open'
       WHERE t.status IN ('new', 'reopened') AND t.merged_into_id IS NULL
       GROUP BY t.id
       ORDER BY t.tenant_id, n DESC`);
    const weeks = new Map<string, KnowledgeWeek>();
    const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
    for (const r of res.rows) {
      const w = weeks.get(r.tenant_id) ?? { tenantId: r.tenant_id, open: 0, newThisWeek: 0, top: [] };
      w.open++;
      if (new Date(r.first_seen_at).getTime() > weekAgo) w.newThisWeek++;
      if (w.top.length < 3) w.top.push(r.kind ? `kind:${r.kind}` : r.label);
      weeks.set(r.tenant_id, w);
    }
    return [...weeks.values()];
  });
}

/** How many topics need an answer, for the bell. */
export async function openTopicCount(db: Db): Promise<number> {
  const res = await db.execute<{ n: number }>(sql`
    SELECT count(DISTINCT t.id)::int AS n FROM knowledge_topics t
      JOIN unanswered_questions q ON q.topic_id = t.id AND q.status = 'open'
     WHERE t.status IN ('new', 'reopened') AND t.merged_into_id IS NULL`);
  return res.rows[0]?.n ?? 0;
}
