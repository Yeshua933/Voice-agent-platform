// Business setup (P7): team members, business settings and phone numbers for one business.
// Members live in Better Auth's tables (read and written as vap_auth); the business itself in
// tenants (written under row-level security as that business).
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { schema, withTenant } from "@vap/db";
import type { BusinessRole } from "../lib/access";
import { authPool } from "./auth";
import { pool } from "./db";

export interface TeamMember {
  memberId: string;
  userId: string;
  email: string;
  name: string;
  role: string;
  joinedAt: string;
  /** False until the person has signed in once (their email is not verified yet). */
  active: boolean;
}

export async function listTeam(tenantId: string): Promise<TeamMember[]> {
  const rows = await authPool.query<{ member_id: string; user_id: string; email: string; name: string; role: string; joined: Date; verified: boolean }>(
    `SELECT m."id" AS member_id, u."id" AS user_id, u."email", u."name", m."role", m."createdAt" AS joined, u."emailVerified" AS verified
       FROM "member" m JOIN "user" u ON u."id" = m."userId"
      WHERE m."organizationId" = $1 ORDER BY m."createdAt", u."email"`,
    [tenantId],
  );
  return rows.rows.map((r) => ({ memberId: r.member_id, userId: r.user_id, email: r.email, name: r.name, role: r.role, joinedAt: r.joined.toISOString(), active: r.verified }));
}

/** Add someone by email. They sign in with an email link (printed to the console in development). */
export async function addMember(tenantId: string, email: string, role: BusinessRole): Promise<"added" | "already_member"> {
  const client = await authPool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query<{ id: string }>(`SELECT "id" FROM "user" WHERE lower("email") = lower($1)`, [email]);
    const userId = existing.rows[0]?.id ?? randomUUID();
    if (!existing.rows[0]) await client.query(`INSERT INTO "user" ("id", "name", "email", "emailVerified") VALUES ($1, $2, $3, false)`, [userId, email, email.toLowerCase()]);
    const member = await client.query(`SELECT 1 FROM "member" WHERE "organizationId" = $1 AND "userId" = $2`, [tenantId, userId]);
    if (member.rowCount) {
      await client.query("ROLLBACK");
      return "already_member";
    }
    await client.query(`INSERT INTO "member" ("id", "organizationId", "userId", "role", "createdAt") VALUES ($1, $2, $3, $4, now())`, [randomUUID(), tenantId, userId, role]);
    await client.query("COMMIT");
    return "added";
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function setMemberRole(tenantId: string, memberId: string, role: BusinessRole) {
  await authPool.query(`UPDATE "member" SET "role" = $3 WHERE "id" = $2 AND "organizationId" = $1`, [tenantId, memberId, role]);
}

export async function removeMember(tenantId: string, memberId: string) {
  await authPool.query(`DELETE FROM "member" WHERE "id" = $2 AND "organizationId" = $1`, [tenantId, memberId]);
}

export async function getBusiness(tenantId: string) {
  return withTenant(pool, tenantId, async (db) => {
    const [t] = await db.select({ id: schema.tenants.id, name: schema.tenants.name, timezone: schema.tenants.timezone, retentionDays: schema.tenants.retentionDays, country: schema.tenants.country, locale: schema.tenants.locale }).from(schema.tenants).where(eq(schema.tenants.id, tenantId));
    const numbers = await db
      .select({ e164: schema.phoneNumbers.e164, label: schema.phoneNumbers.label, active: schema.phoneNumbers.active, createdAt: schema.phoneNumbers.createdAt })
      .from(schema.phoneNumbers)
      .orderBy(schema.phoneNumbers.e164);
    return { ...t!, numbers: numbers.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() })) };
  });
}

/** Rename and set the time zone ("today" in the inbox and the admin overview use it). */
export async function updateBusiness(tenantId: string, input: { name: string; timezone: string; country: string | null; locale: string | null }) {
  await withTenant(pool, tenantId, (db) =>
    db.update(schema.tenants).set({ name: input.name, timezone: input.timezone, country: input.country, locale: input.locale }).where(eq(schema.tenants.id, tenantId)),
  );
  await authPool.query(`UPDATE "organization" SET "name" = $2 WHERE "id" = $1`, [tenantId, input.name]);
}

/** A sign-in account for this email (platform staff added from the console). */
export async function ensureUser(email: string) {
  const existing = await authPool.query(`SELECT 1 FROM "user" WHERE lower("email") = lower($1)`, [email]);
  if (existing.rowCount) return;
  await authPool.query(`INSERT INTO "user" ("id", "name", "email", "emailVerified") VALUES ($1, $2, $3, false)`, [randomUUID(), email, email.toLowerCase()]);
}
