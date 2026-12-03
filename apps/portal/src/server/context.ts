// Business context versions: append-only history, one draft at a time, one published.
// Publishing makes a version live for the agent's next call; calls in progress keep the
// version they started with (calls.context_version_id). Plan: transcript-portal.md
// "Business context editor (improvement loop)".
import { and, desc, eq, max, sql } from "drizzle-orm";
import { buildInstructions, type BusinessProfile } from "@vap/context";
import { schema, withTenant } from "@vap/db";
import { pool } from "./db";

const { contextVersions } = schema;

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
export async function saveDraft(tenantId: string, profile: BusinessProfile, by: string, note: string | null) {
  const instructions = buildInstructions(profile);
  return withTenant(pool, tenantId, async (db) => {
    const [draft] = await db.select({ id: contextVersions.id }).from(contextVersions).where(eq(contextVersions.status, "draft")).limit(1);
    if (draft) {
      await db
        .update(contextVersions)
        .set({ profile, instructions, note, createdBy: by, createdAt: sql`now()` })
        .where(eq(contextVersions.id, draft.id));
      return draft.id;
    }
    const [{ next }] = await db.select({ next: sql<number>`coalesce(${max(contextVersions.version)}, 0) + 1` }).from(contextVersions);
    const [row] = await db
      .insert(contextVersions)
      .values({ tenantId, version: next!, status: "draft", profile, instructions, note, createdBy: by })
      .returning({ id: contextVersions.id });
    return row!.id;
  });
}

/** Make the draft live: the published version becomes archived, the draft published. */
export async function publishDraft(tenantId: string, by: string) {
  return withTenant(pool, tenantId, async (db) => {
    const [draft] = await db.select().from(contextVersions).where(eq(contextVersions.status, "draft")).limit(1);
    if (!draft) throw new Error("There is no draft to publish");
    await db.update(contextVersions).set({ status: "archived" }).where(eq(contextVersions.status, "published"));
    await db
      .update(contextVersions)
      .set({ status: "published", publishedBy: by, publishedAt: sql`now()` })
      .where(and(eq(contextVersions.id, draft.id), eq(contextVersions.status, "draft")));
    return draft.version;
  });
}

/** Start a draft from an older version. History is never rewritten: publishing it adds a new version. */
export async function restoreAsDraft(tenantId: string, versionId: string, by: string) {
  const [old] = await withTenant(pool, tenantId, (db) =>
    db.select({ profile: contextVersions.profile, version: contextVersions.version }).from(contextVersions).where(eq(contextVersions.id, versionId)),
  );
  if (!old) throw new Error("Version not found");
  return saveDraft(tenantId, old.profile as BusinessProfile, by, `Restored from v${old.version}`);
}

export async function discardDraft(tenantId: string) {
  await withTenant(pool, tenantId, (db) => db.delete(contextVersions).where(eq(contextVersions.status, "draft")));
}
