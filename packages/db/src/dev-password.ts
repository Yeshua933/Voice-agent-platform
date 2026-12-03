// Development only: give a seeded portal user an email + password sign-in.
// The portal accepts password sign-in only in development builds (see apps/portal/src/server/auth.ts).
// Passwords come from the environment (.env, git-ignored), never from the repository.

import { hashPassword } from "better-auth/crypto";
import { sql } from "drizzle-orm";
import type { Db } from "./client.js";

export async function setDevPassword(db: Db, email: string, password: string): Promise<boolean> {
  if (password.length < 8) throw new Error("Password must be at least 8 characters");
  const users = await db.execute<{ id: string }>(sql`SELECT "id" FROM "user" WHERE lower("email") = lower(${email})`);
  const userId = users.rows[0]?.id;
  if (!userId) return false;
  const hash = await hashPassword(password);
  // Better Auth keeps the password on the user's "credential" account row.
  await db.execute(sql`DELETE FROM "account" WHERE "userId" = ${userId} AND "providerId" = 'credential'`);
  await db.execute(sql`
    INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
    VALUES (${`dev-credential-${userId}`}, ${userId}, 'credential', ${userId}, ${hash}, now(), now())`);
  return true;
}
