import { allTenants } from "./admin";
import { auth, authPool } from "./auth";

export type Role = "owner" | "viewer";

/** Cookie holding the business a platform admin is viewing ("view as admin"). */
export const VIEW_AS_COOKIE = "vap_view_as";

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

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

export interface Membership {
  tenantId: string;
  name: string;
  role: Role;
}

export interface PortalUser {
  userId: string;
  email: string;
  /** Platform admin (you): sees costs and every business through "view as admin". */
  isPlatformAdmin: boolean;
  /** Businesses the user can open. For a platform admin: every business (as owner), not memberships. */
  memberships: Membership[];
  /** The business the user is looking at. */
  active: Membership | null;
  /** True when a platform admin is looking at a business they are not a member of (banner + audit). */
  viewingAsAdmin: boolean;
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
  const own = rows.rows.map((r) => ({
    tenantId: r.tenant_id,
    name: r.name,
    role: (r.role === "member" ? "viewer" : "owner") as Role,
  }));
  const admin = isPlatformAdmin(session.user.email);

  if (admin) {
    const all = (await allTenants()).map((t) => ({ tenantId: t.id, name: t.name, role: "owner" as Role }));
    const viewAs = readCookie(request, VIEW_AS_COOKIE);
    const active = all.find((t) => t.tenantId === viewAs) ?? null;
    return {
      userId: session.user.id,
      email: session.user.email,
      isPlatformAdmin: true,
      memberships: all,
      active,
      viewingAsAdmin: active !== null && !own.some((m) => m.tenantId === active.tenantId),
    };
  }

  const activeId = (session.session as { activeOrganizationId?: string | null }).activeOrganizationId;
  // No business chosen yet: prefer one the user owns over one they only view.
  const active = own.find((m) => m.tenantId === activeId) ?? own.find((m) => m.role === "owner") ?? own[0] ?? null;
  return { userId: session.user.id, email: session.user.email, isPlatformAdmin: false, memberships: own, active, viewingAsAdmin: false };
}
