// Business context versions: append-only history, one draft at a time, one published.
// Publishing makes a version live for the agent's next call; calls in progress keep the
// version they started with (calls.context_version_id). Plan: transcript-portal.md
// "Business context editor (improvement loop)".
import { and, desc, eq, inArray, isNull, max, sql } from "drizzle-orm";
import { buildInstructions, type BusinessProfile } from "@vap/context";
import { type Db, assignTopics, markTopicsAnswered, schema, withTenant } from "@vap/db";
import { pool } from "./db";

const { calls, contextVersions, knowledgeTemplates, knowledgeTopics, unansweredQuestions } = schema;

/** Text a template asks the business to replace, e.g. "[list the cities]". */
export const PLACEHOLDER = /\[[^\]]+\]/;

export async function listVersions(tenantId: string) {
  return withTenant(pool, tenantId, (db) =>
    db
      .select({
        id: contextVersions.id,
        version: contextVersions.version,
        status: contextVersions.status,
        profile: contextVersions.profile,
        instructions: contextVersions.instructions,
        note: contextVersions.note,
        resolvesGaps: contextVersions.resolvesGaps,
        enabledTools: contextVersions.enabledTools,
        createdBy: contextVersions.createdBy,
        createdAt: contextVersions.createdAt,
        publishedBy: contextVersions.publishedBy,
        publishedAt: contextVersions.publishedAt,
      })
      .from(contextVersions)
      .orderBy(desc(contextVersions.version)),
  );
}

/** Save the form as the business's draft: updates the open draft, or starts a new version. */
export async function saveDraft(
  tenantId: string,
  profile: BusinessProfile,
  by: string,
  note: string | null,
  resolvesGaps?: string[],
  enabledTools?: string[],
  tx?: Db,
) {
  const instructions = buildInstructions(profile);
  const run = async (db: Db) => {
    const [draft] = await db.select({ id: contextVersions.id }).from(contextVersions).where(eq(contextVersions.status, "draft")).limit(1).for("update");
    if (draft) {
      await db
        .update(contextVersions)
        .set({ profile, instructions, note, ...(resolvesGaps ? { resolvesGaps } : {}), ...(enabledTools ? { enabledTools } : {}), createdBy: by, createdAt: sql`now()` })
        .where(eq(contextVersions.id, draft.id));
      return draft.id;
    }
    // A new version starts with the tools of the live one unless the editor says otherwise.
    const [live] = await db.select({ enabledTools: contextVersions.enabledTools }).from(contextVersions).where(eq(contextVersions.status, "published")).limit(1);
    const tools = enabledTools ?? ((live?.enabledTools as string[] | undefined) ?? []);
    const [{ next }] = await db.select({ next: sql<number>`coalesce(${max(contextVersions.version)}, 0) + 1` }).from(contextVersions);
    const [row] = await db
      .insert(contextVersions)
      .values({ tenantId, version: next!, status: "draft", profile, instructions, note, resolvesGaps: resolvesGaps ?? [], enabledTools: tools, createdBy: by })
      .returning({ id: contextVersions.id });
    return row!.id;
  };
  return tx ? run(tx) : withTenant(pool, tenantId, run);
}

/** Make the draft live: the published version becomes archived, the draft published. */
export async function publishDraft(tenantId: string, by: string, tx?: Db) {
  const run = async (db: Db) => {
    const [draft] = await db.select().from(contextVersions).where(eq(contextVersions.status, "draft")).limit(1).for("update");
    if (!draft) throw new Error("There is no draft to publish");
    // Templates mark what the business must write in [brackets]; the agent must never say them (K3).
    const unfinished = ((draft.profile as BusinessProfile).faqs ?? []).filter((f) => PLACEHOLDER.test(f.answer));
    if (unfinished.length) throw new Error(`Replace the text in [brackets] before publishing: “${unfinished[0]!.question}”`);
    await db.update(contextVersions).set({ status: "archived" }).where(eq(contextVersions.status, "published"));
    await db
      .update(contextVersions)
      .set({ status: "published", publishedBy: by, publishedAt: sql`now()` })
      .where(and(eq(contextVersions.id, draft.id), eq(contextVersions.status, "draft")));
    // Gaps this version answers are now resolved by it (the improvement loop).
    const gapIds = (draft.resolvesGaps as string[]).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    if (gapIds.length) {
      await db
        .update(unansweredQuestions)
        .set({ status: "resolved", resolvedByVersionId: draft.id })
        .where(and(inArray(unansweredQuestions.id, gapIds), eq(unansweredQuestions.status, "open")));
      // Their topics are answered by this version (Knowledge plan K2).
      await markTopicsAnswered(db, gapIds, draft.id, by);
    }
    return draft.version;
  };
  return tx ? run(tx) : withTenant(pool, tenantId, run);
}

/** Start a draft from an older version. History is never rewritten: publishing it adds a new version. */
export async function restoreAsDraft(tenantId: string, versionId: string, by: string) {
  const [old] = await withTenant(pool, tenantId, (db) =>
    db.select({ profile: contextVersions.profile, version: contextVersions.version }).from(contextVersions).where(eq(contextVersions.id, versionId)),
  );
  if (!old) throw new Error("Version not found");
  return saveDraft(tenantId, old.profile as BusinessProfile, by, `Restored from v${old.version}`, []);
}

export async function discardDraft(tenantId: string) {
  await withTenant(pool, tenantId, (db) => db.delete(contextVersions).where(eq(contextVersions.status, "draft")));
}

export type TopicStatus = (typeof schema.topicStatus.enumValues)[number];

/**
 * Caller-question topics with their questions (Knowledge plan K2). Questions saved before topics
 * existed get theirs here first. Merged topics are left out: their questions moved.
 */
export async function listTopics(tenantId: string) {
  return withTenant(pool, tenantId, async (db) => {
    await assignTopics(db, tenantId);
    const [topics, questions] = await Promise.all([
      db
        .select({
          id: knowledgeTopics.id,
          kind: knowledgeTopics.kind,
          label: knowledgeTopics.label,
          status: knowledgeTopics.status,
          dismissReason: knowledgeTopics.dismissReason,
          answeredVersion: contextVersions.version,
          firstSeenAt: knowledgeTopics.firstSeenAt,
          lastSeenAt: knowledgeTopics.lastSeenAt,
        })
        .from(knowledgeTopics)
        .leftJoin(contextVersions, eq(contextVersions.id, knowledgeTopics.answeredByVersionId))
        .where(isNull(knowledgeTopics.mergedIntoId))
        .orderBy(desc(knowledgeTopics.lastSeenAt)),
      db
        .select({
          id: unansweredQuestions.id,
          topicId: unansweredQuestions.topicId,
          question: unansweredQuestions.question,
          status: unansweredQuestions.status,
          detector: unansweredQuestions.detector,
          detectorVersion: unansweredQuestions.detectorVersion,
          callId: unansweredQuestions.callId,
          startedAt: calls.startedAt,
          createdAt: unansweredQuestions.createdAt,
        })
        .from(unansweredQuestions)
        .leftJoin(calls, eq(calls.id, unansweredQuestions.callId))
        .orderBy(desc(unansweredQuestions.createdAt)),
    ]);
    return topics
      .map((t) => {
        const qs = questions.filter((q) => q.topicId === t.id);
        const open = qs.filter((q) => q.status === "open");
        return {
          id: t.id,
          kind: t.kind,
          label: t.label,
          status: t.status,
          dismissReason: t.dismissReason,
          answeredVersion: t.answeredVersion,
          firstSeenAt: t.firstSeenAt.toISOString(),
          lastSeenAt: t.lastSeenAt.toISOString(),
          /** The newest wording: what "Answer it" puts in Answers. */
          example: (open[0] ?? qs[0])?.question ?? t.label,
          openIds: open.map((q) => q.id),
          callCount: new Set(qs.map((q) => q.callId).filter(Boolean)).size,
          questions: qs.slice(0, 20).map((q) => ({
            id: q.id,
            question: q.question,
            status: q.status,
            detector: q.detector ?? "before-k2",
            detectorVersion: q.detectorVersion,
            callId: q.callId,
            at: (q.startedAt ?? q.createdAt).toISOString(),
          })),
        };
      })
      .filter((t) => t.questions.length > 0);
  });
}

export type Topic = Awaited<ReturnType<typeof listTopics>>[number];

/** Topics that still need an answer: new or reopened, with open questions. */
export const openTopics = (topics: Topic[]) => topics.filter((t) => (t.status === "new" || t.status === "reopened") && t.openIds.length > 0);

export async function renameTopic(tenantId: string, topicId: string, label: string, by: string) {
  await withTenant(pool, tenantId, (db) =>
    db.update(knowledgeTopics).set({ label, kind: null, updatedAt: sql`now()`, updatedBy: by }).where(eq(knowledgeTopics.id, topicId)),
  );
}

export async function dismissTopic(tenantId: string, topicId: string, reason: string, by: string) {
  await withTenant(pool, tenantId, (db) =>
    db.update(knowledgeTopics).set({ status: "dismissed", dismissReason: reason, updatedAt: sql`now()`, updatedBy: by }).where(eq(knowledgeTopics.id, topicId)),
  );
}

export async function restoreTopic(tenantId: string, topicId: string, by: string) {
  await withTenant(pool, tenantId, (db) =>
    db.update(knowledgeTopics).set({ status: "new", dismissReason: null, updatedAt: sql`now()`, updatedBy: by }).where(eq(knowledgeTopics.id, topicId)),
  );
}

/** Merge one topic into another: its questions move, and future questions for it go there too. */
export async function mergeTopic(tenantId: string, fromId: string, intoId: string, by: string) {
  if (fromId === intoId) throw new Error("Choose a different topic");
  await withTenant(pool, tenantId, async (db) => {
    const [into] = await db.select({ status: knowledgeTopics.status, mergedIntoId: knowledgeTopics.mergedIntoId }).from(knowledgeTopics).where(eq(knowledgeTopics.id, intoId));
    if (!into || into.mergedIntoId) throw new Error("Topic not found");
    await db.update(knowledgeTopics).set({ mergedIntoId: intoId, updatedAt: sql`now()`, updatedBy: by }).where(eq(knowledgeTopics.id, fromId));
    const moved = await db.update(unansweredQuestions).set({ topicId: intoId }).where(eq(unansweredQuestions.topicId, fromId)).returning({ status: unansweredQuestions.status });
    // Open questions joining an answered topic mean the answer does not cover them yet.
    if (moved.some((q) => q.status === "open") && (into.status === "answered" || into.status === "confirmed")) {
      await db.update(knowledgeTopics).set({ status: "reopened", updatedAt: sql`now()`, updatedBy: by }).where(eq(knowledgeTopics.id, intoId));
    }
    await db.update(knowledgeTopics).set({ lastSeenAt: sql`greatest(last_seen_at, (SELECT last_seen_at FROM knowledge_topics WHERE id = ${fromId}))` }).where(eq(knowledgeTopics.id, intoId));
  });
}

/** Split: move one question to its own new topic. */
export async function splitQuestion(tenantId: string, questionId: string, by: string) {
  await withTenant(pool, tenantId, async (db) => {
    const [q] = await db.select({ question: unansweredQuestions.question, createdAt: unansweredQuestions.createdAt, status: unansweredQuestions.status }).from(unansweredQuestions).where(eq(unansweredQuestions.id, questionId));
    if (!q) throw new Error("Question not found");
    const [topic] = await db
      .insert(knowledgeTopics)
      .values({ tenantId, key: `split:${questionId}`, label: q.question.trim(), firstSeenAt: q.createdAt, lastSeenAt: q.createdAt, updatedBy: by, status: q.status === "open" ? "new" : "answered" })
      .onConflictDoUpdate({ target: [knowledgeTopics.tenantId, knowledgeTopics.key], set: { mergedIntoId: null, updatedAt: sql`now()` } })
      .returning({ id: knowledgeTopics.id });
    await db.update(unansweredQuestions).set({ topicId: topic!.id }).where(eq(unansweredQuestions.id, questionId));
  });
}

/** Active answer templates the business can add (all industries and languages; the page filters). */
export async function activeTemplates(tenantId: string) {
  return withTenant(pool, tenantId, (db) =>
    db
      .select({ id: knowledgeTemplates.id, industry: knowledgeTemplates.industry, language: knowledgeTemplates.language, question: knowledgeTemplates.question, answer: knowledgeTemplates.answer, kind: knowledgeTemplates.kind })
      .from(knowledgeTemplates)
      .where(eq(knowledgeTemplates.active, true))
      .orderBy(knowledgeTemplates.industry, knowledgeTemplates.sort),
  );
}

