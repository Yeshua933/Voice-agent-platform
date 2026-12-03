import { auth, authPool } from "./auth";

export type Role = "owner" | "viewer";

/**
 * Platform admins are listed by email in PLATFORM_ADMIN_EMAILS (comma-separated).
 * Development falls back to the seeded admin@platform.test. Gate D3: only admins see costs.
 */
function isPlatformAdmin(email: string): boolean {
  const configured = process.env.PLATFORM_ADMIN_EMAILS ?? (import.meta.env.DEV ? "admin@platform.test" : "");
  return configured
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

export interface Membership {
  tenantId: string;
  name: string;
  role: Role;
}

export interface PortalUser {
  userId: string;
  email: string;
  /** Platform admin (you): sees costs and, from I14, every business. */
  isPlatformAdmin: boolean;
  memberships: Membership[];
  /** The business the user is looking at: the session's active organization, else the first they own. */
  active: Membership | null;
}

/**
 * The signed-in user, their businesses (organization ID = tenant ID) and role in each.
 * Better Auth roles: owner/admin → "owner" (can edit), member → "viewer" (read-only).
 */
export async function currentUser(request: Request): Promise<PortalUser | null> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return null;
  const rows = await authPool.query<{ tenant_id: string; name: string; role: string }>(
    `SELECT m."organizationId" AS tenant_id, o."name" AS name, m."role" AS role
       FROM "member" m JOIN "organization" o ON o."id" = m."organizationId"
      WHERE m."userId" = $1
      ORDER BY o."name"`,
    [session.user.id],
  );
  const memberships = rows.rows.map((r) => ({
    tenantId: r.tenant_id,
    name: r.name,
    role: (r.role === "member" ? "viewer" : "owner") as Role,
  }));
  const activeId = (session.session as { activeOrganizationId?: string | null }).activeOrganizationId;
  // No business chosen yet: prefer one the user owns over one they only view.
  const active =
    memberships.find((m) => m.tenantId === activeId) ?? memberships.find((m) => m.role === "owner") ?? memberships[0] ?? null;
  return { userId: session.user.id, email: session.user.email, isPlatformAdmin: isPlatformAdmin(session.user.email), memberships, active };
}
