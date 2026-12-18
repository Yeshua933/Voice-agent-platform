// Database-level verification for doc_comments + doc_comment_replies migration and vap_admin grants.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { asc, eq } from "drizzle-orm";
import { createPool, withAdmin } from "../src/client.js";
import { connectionString, loadConfig } from "../src/config.js";
import * as schema from "../src/schema.js";
import { resetDatabase } from "../src/setup.js";

const config = loadConfig();
const database = config.testDatabase;
let pool: ReturnType<typeof createPool>;

before(async () => {
  await resetDatabase(config, database);
  pool = createPool(connectionString(config, "runtime", database));
});

after(async () => {
  await pool?.end();
});

describe("doc comments storage and lifecycle", () => {
  test("creates questions/comments, attaches replies, resolves with note, reopens, and cascades on delete", async () => {
    const docKey = "project/operations/client-onboarding-sop";

    const [created] = await withAdmin(pool, (db) =>
      db
        .insert(schema.docComments)
        .values({
          docKey,
          sourceDocId: "project/operations/client-onboarding-sop.es.md",
          kind: "question",
          sectionRef: "Primeros pasos",
          body: "¿Debemos pedir el número de WhatsApp en el paso 1?",
          authorEmail: "partner@example.com",
          authorName: "Partner",
          authorRole: "partner",
        })
        .returning(),
    );

    assert.ok(created?.id);
    assert.equal(created.status, "open");
    assert.equal(created.kind, "question");

    // Add a reply from platform owner.
    const [reply] = await withAdmin(pool, (db) =>
      db
        .insert(schema.docCommentReplies)
        .values({
          commentId: created.id,
          body: "Sí, lo agregamos al formulario de alta en la siguiente revisión.",
          authorEmail: "owner@example.com",
          authorName: "Owner",
          authorRole: "platform_owner",
        })
        .returning(),
    );
    assert.ok(reply?.id);

    // Resolve with resolution note.
    const resolvedAt = new Date();
    const [resolved] = await withAdmin(pool, (db) =>
      db
        .update(schema.docComments)
        .set({
          status: "resolved",
          resolutionNote: "Updated SOP step 1 to capture WhatsApp number.",
          resolvedBy: "owner@example.com",
          resolvedAt,
          updatedAt: resolvedAt,
        })
        .where(eq(schema.docComments.id, created.id))
        .returning(),
    );
    assert.equal(resolved?.status, "resolved");
    assert.equal(resolved?.resolvedBy, "owner@example.com");
    assert.equal(resolved?.resolutionNote, "Updated SOP step 1 to capture WhatsApp number.");

    // Reopen clears resolved metadata.
    const [reopened] = await withAdmin(pool, (db) =>
      db
        .update(schema.docComments)
        .set({ status: "open", resolutionNote: null, resolvedBy: null, resolvedAt: null })
        .where(eq(schema.docComments.id, created.id))
        .returning(),
    );
    assert.equal(reopened?.status, "open");
    assert.equal(reopened?.resolvedBy, null);

    // Replies remain intact while thread exists and cascade when thread is deleted.
    const repliesBefore = await withAdmin(pool, (db) =>
      db.select().from(schema.docCommentReplies).where(eq(schema.docCommentReplies.commentId, created.id)).orderBy(asc(schema.docCommentReplies.createdAt)),
    );
    assert.equal(repliesBefore.length, 1);

    await withAdmin(pool, (db) => db.delete(schema.docComments).where(eq(schema.docComments.id, created.id)));
    const repliesAfter = await withAdmin(pool, (db) =>
      db.select().from(schema.docCommentReplies).where(eq(schema.docCommentReplies.commentId, created.id)),
    );
    assert.equal(repliesAfter.length, 0);
  });
});
