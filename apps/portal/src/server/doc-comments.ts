// PostgreSQL implementation of `@vap/docs-portal`'s `DocCommentsAdapter` for `/console/docs`.
// Platform-level tables (`doc_comments`, `doc_comment_replies`); callers must enforce
// console doc RBAC before invoking these helpers.
import { schema, withAdmin } from "@vap/db";
import type {
  DocCommentKind,
  DocCommentMeta,
  DocCommentReply,
  DocCommentsAdapter,
  DocCommentStatus,
  DocCommentSummary,
  DocCommentThread,
} from "@vap/docs-portal";
import { asc, desc, eq, inArray } from "drizzle-orm";
import type pg from "pg";
import { pool } from "./db";

export type {
  DocCommentKind,
  DocCommentMeta,
  DocCommentReply,
  DocCommentsAdapter,
  DocCommentStatus,
  DocCommentSummary,
  DocCommentThread,
};

export async function listDocComments(docKey: string, dbPool: pg.Pool = pool): Promise<DocCommentThread[]> {
  return withAdmin(dbPool, async (db) => {
    const rows = await db
      .select()
      .from(schema.docComments)
      .where(eq(schema.docComments.docKey, docKey))
      .orderBy(desc(schema.docComments.createdAt));

    if (rows.length === 0) return [];

    const ids = rows.map((r) => r.id);
    const replyRows = await db
      .select()
      .from(schema.docCommentReplies)
      .where(inArray(schema.docCommentReplies.commentId, ids))
      .orderBy(asc(schema.docCommentReplies.createdAt));

    const repliesByComment = new Map<string, DocCommentReply[]>();
    for (const r of replyRows) {
      const list = repliesByComment.get(r.commentId) ?? [];
      list.push({
        id: r.id,
        commentId: r.commentId,
        body: r.body,
        authorEmail: r.authorEmail,
        authorName: r.authorName,
        authorRole: r.authorRole,
        createdAt: r.createdAt.toISOString(),
      });
      repliesByComment.set(r.commentId, list);
    }

    const threads: DocCommentThread[] = rows.map((r) => ({
      id: r.id,
      docKey: r.docKey,
      sourceDocId: r.sourceDocId,
      kind: r.kind === "question" ? "question" : "comment",
      sectionRef: r.sectionRef ?? null,
      body: r.body,
      authorEmail: r.authorEmail,
      authorName: r.authorName,
      authorRole: r.authorRole,
      status: r.status === "resolved" ? "resolved" : "open",
      resolutionNote: r.resolutionNote ?? null,
      resolvedBy: r.resolvedBy ?? null,
      resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      replies: repliesByComment.get(r.id) ?? [],
    }));

    // Open threads first (newest first), then resolved threads (most recently resolved/updated first).
    threads.sort((a, b) => {
      if (a.status !== b.status) return a.status === "open" ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    return threads;
  });
}

export async function listOpenDocCommentCounts(
  allowedDocKeys: readonly string[],
  dbPool: pg.Pool = pool,
): Promise<Record<string, DocCommentSummary>> {
  const uniqueKeys = [...new Set(allowedDocKeys.filter(Boolean))];
  if (uniqueKeys.length === 0) return {};

  return withAdmin(dbPool, async (db) => {
    const rows = await db
      .select({
        docKey: schema.docComments.docKey,
        kind: schema.docComments.kind,
      })
      .from(schema.docComments)
      .where(eq(schema.docComments.status, "open"));

    const allowed = new Set(uniqueKeys);
    const counts: Record<string, DocCommentSummary> = {};
    for (const row of rows) {
      if (!allowed.has(row.docKey)) continue;
      const current = counts[row.docKey] ?? { open: 0, openQuestions: 0 };
      current.open += 1;
      if (row.kind === "question") current.openQuestions += 1;
      counts[row.docKey] = current;
    }
    return counts;
  });
}

export async function getDocCommentMeta(commentId: string, dbPool: pg.Pool = pool): Promise<DocCommentMeta | null> {
  return withAdmin(dbPool, async (db) => {
    const rows = await db
      .select({
        id: schema.docComments.id,
        docKey: schema.docComments.docKey,
        sourceDocId: schema.docComments.sourceDocId,
        authorEmail: schema.docComments.authorEmail,
        status: schema.docComments.status,
      })
      .from(schema.docComments)
      .where(eq(schema.docComments.id, commentId));
    const row = rows[0];
    if (!row) return null;
    return {
      ...row,
      status: row.status === "resolved" ? "resolved" : "open",
    };
  });
}

export async function createDocComment(
  input: {
    docKey: string;
    sourceDocId: string;
    kind: DocCommentKind;
    sectionRef?: string | null;
    body: string;
    authorEmail: string;
    authorName: string;
    authorRole: string;
  },
  dbPool: pg.Pool = pool,
): Promise<DocCommentThread> {
  return withAdmin(dbPool, async (db) => {
    const sectionRef = input.sectionRef?.trim() ? input.sectionRef.trim().slice(0, 160) : null;
    const [row] = await db
      .insert(schema.docComments)
      .values({
        docKey: input.docKey,
        sourceDocId: input.sourceDocId,
        kind: input.kind,
        sectionRef,
        body: input.body.trim(),
        authorEmail: input.authorEmail.toLowerCase(),
        authorName: input.authorName.trim() || input.authorEmail,
        authorRole: input.authorRole,
        status: "open",
      })
      .returning();

    return {
      id: row!.id,
      docKey: row!.docKey,
      sourceDocId: row!.sourceDocId,
      kind: row!.kind === "question" ? "question" : "comment",
      sectionRef: row!.sectionRef ?? null,
      body: row!.body,
      authorEmail: row!.authorEmail,
      authorName: row!.authorName,
      authorRole: row!.authorRole,
      status: "open",
      resolutionNote: null,
      resolvedBy: null,
      resolvedAt: null,
      createdAt: row!.createdAt.toISOString(),
      updatedAt: row!.updatedAt.toISOString(),
      replies: [],
    };
  });
}

export async function addDocCommentReply(
  input: {
    commentId: string;
    body: string;
    authorEmail: string;
    authorName: string;
    authorRole: string;
  },
  dbPool: pg.Pool = pool,
): Promise<DocCommentReply> {
  return withAdmin(dbPool, async (db) => {
    const now = new Date();
    const [reply] = await db
      .insert(schema.docCommentReplies)
      .values({
        commentId: input.commentId,
        body: input.body.trim(),
        authorEmail: input.authorEmail.toLowerCase(),
        authorName: input.authorName.trim() || input.authorEmail,
        authorRole: input.authorRole,
      })
      .returning();

    await db
      .update(schema.docComments)
      .set({ updatedAt: now })
      .where(eq(schema.docComments.id, input.commentId));

    return {
      id: reply!.id,
      commentId: reply!.commentId,
      body: reply!.body,
      authorEmail: reply!.authorEmail,
      authorName: reply!.authorName,
      authorRole: reply!.authorRole,
      createdAt: reply!.createdAt.toISOString(),
    };
  });
}

export async function setDocCommentStatus(
  input: {
    commentId: string;
    status: DocCommentStatus;
    resolutionNote?: string | null;
    actorEmail: string;
  },
  dbPool: pg.Pool = pool,
): Promise<{ id: string; status: DocCommentStatus; resolutionNote: string | null; resolvedBy: string | null; resolvedAt: string | null }> {
  return withAdmin(dbPool, async (db) => {
    const now = new Date();
    const resolving = input.status === "resolved";
    const cleanNote = resolving && input.resolutionNote?.trim() ? input.resolutionNote.trim().slice(0, 1000) : null;
    const [row] = await db
      .update(schema.docComments)
      .set({
        status: input.status,
        resolutionNote: cleanNote,
        resolvedBy: resolving ? input.actorEmail.toLowerCase() : null,
        resolvedAt: resolving ? now : null,
        updatedAt: now,
      })
      .where(eq(schema.docComments.id, input.commentId))
      .returning();

    if (!row) throw new Error("Comment not found");

    return {
      id: row.id,
      status: row.status === "resolved" ? "resolved" : "open",
      resolutionNote: row.resolutionNote ?? null,
      resolvedBy: row.resolvedBy ?? null,
      resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    };
  });
}

export async function deleteDocComment(commentId: string, dbPool: pg.Pool = pool): Promise<boolean> {
  return withAdmin(dbPool, async (db) => {
    const deleted = await db
      .delete(schema.docComments)
      .where(eq(schema.docComments.id, commentId))
      .returning({ id: schema.docComments.id });
    return deleted.length > 0;
  });
}

/** Concrete PostgreSQL adapter satisfying `@vap/docs-portal`'s `DocCommentsAdapter` contract. */
export function createPostgresDocCommentsAdapter(dbPool: pg.Pool = pool): DocCommentsAdapter {
  return {
    listThreads: (docKey) => listDocComments(docKey, dbPool),
    listOpenCounts: (allowedDocKeys) => listOpenDocCommentCounts(allowedDocKeys, dbPool),
    getMeta: (commentId) => getDocCommentMeta(commentId, dbPool),
    createThread: (input) => createDocComment(input, dbPool),
    addReply: (input) => addDocCommentReply(input, dbPool),
    setStatus: (input) => setDocCommentStatus(input, dbPool),
    deleteThread: (commentId) => deleteDocComment(commentId, dbPool),
  };
}

export const postgresDocComments: DocCommentsAdapter = createPostgresDocCommentsAdapter();
