import { eq, sql } from "drizzle-orm";
import { featureStates, schema, withAdmin, type FeatureKey } from "@vap/db";
import {
  BUSINESS_ROLE_PERMISSIONS,
  PLATFORM_ROLE_PERMISSIONS,
  toBusinessRole,
  viewAsPermissions,
  type BusinessPermission,
  type BusinessRole,
  type PlatformPermission,
  type PlatformRole,
} from "../lib/access";
import { allTenants, audit } from "./admin";
import { auth, authPool } from "./auth";
import { GRACE_DAYS } from "@vap/billing";
import { pool } from "./db";

/** Cookie holding the business a platform staff member is viewing ("view as"). */
export const VIEW_AS_COOKIE = "vap_view_as";

/**
 * Platform role from the platform_staff table. PLATFORM_ADMIN_EMAILS (development falls back to
 * admin@platform.test) only bootstraps: a listed email with no row becomes platform owner once,
 * and that is written to the audit log.
 */
async function platformRoleFor(email: string): Promise<PlatformRole | null> {
  const key = email.toLowerCase();
  const rows = await withAdmin(pool, (db) => db.select({ role: schema.platformStaff.role }).from(schema.platformStaff).where(eq(schema.platformStaff.email, key)));
  if (rows[0]) return rows[0].role;
  const bootstrap = (process.env.PLATFORM_ADMIN_EMAILS ?? (import.meta.env.DEV ? "admin@platform.test" : ""))
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (!bootstrap.includes(key)) return null;
  await withAdmin(pool, (db) => db.insert(schema.platformStaff).values({ email: key, role: "platform_owner", addedBy: "PLATFORM_ADMIN_EMAILS" }).onConflictDoNothing());
  await audit(key, "bootstrap_platform_owner", null);
  return "platform_owner";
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
  /** The user's role in this business; "view_as" when platform staff are looking without a membership. */
  role: BusinessRole | "view_as";
  permissions: BusinessPermission[];
}

export interface PortalUser {
  userId: string;
  email: string;
  /** Platform staff: any platform role (owner, developer, support, billing). */
  isPlatformAdmin: boolean;
  platformRole: PlatformRole | null;
  platformPermissions: PlatformPermission[];
  /** Businesses the user can open: their memberships, plus every business for staff who may view as. */
  memberships: Membership[];
  /** The business the user is looking at. */
  active: Membership | null;
  /** True when platform staff are looking at a business they are not a member of (banner + audit). */
  viewingAsAdmin: boolean;
  /** Feature switches for the active business (P4), as { key: on }. Empty without one. */
  features: Record<string, boolean>;
  /** How the active business looks and whether it is suspended (P11). */
  chrome: BusinessChrome;
}

export interface BusinessChrome {
  suspended: boolean;
  /** Why calls are paused when it is a billing reason (B7), e.g. "payment overdue"; null otherwise. */
  billingSuspension: string | null;
  /** What the banner says about billing (B7): trial end, the end of the grace period, a price change. */
  billing: {
    status: string;
    trialEndsAt: string | null;
    graceEndsAt: string | null;
    priceChange: { amountMxn: string; at: string } | null;
  } | null;
  /** Accent colour, only when the "branding" feature is on for the business. */
  accent: string | null;
  /** Cache key for the logo (/api/branding/logo), or null when there is none or branding is off. */
  logoKey: string | null;
}

async function chromeFor(tenantId: string, branding: boolean): Promise<BusinessChrome> {
  const [t] = await withAdmin(pool, (db) =>
    db
      .select({ suspendedAt: schema.tenants.suspendedAt, reason: schema.tenants.suspendedReason, accent: schema.tenants.accentColor, logoLength: sql<number | null>`length(${schema.tenants.logoData})` })
      .from(schema.tenants)
      .where(eq(schema.tenants.id, tenantId)),
  );
  const [sub] = await withAdmin(pool, (db) => db.select().from(schema.subscriptions).where(eq(schema.subscriptions.tenantId, tenantId)));
  const reason = t?.suspendedAt ? (t.reason ?? null) : null;
  return {
    suspended: Boolean(t?.suspendedAt),
    billingSuspension: reason?.startsWith("billing:") ? reason.slice("billing:".length).trim() : null,
    billing: sub
      ? {
          status: sub.status,
          trialEndsAt: sub.status === "trial" ? (sub.trialEndsAt?.toISOString() ?? null) : null,
          graceEndsAt: sub.status === "past_due" && sub.pastDueSince ? new Date(sub.pastDueSince.getTime() + GRACE_DAYS * 86_400_000).toISOString() : null,
          priceChange: sub.pendingPriceMxn && sub.priceChangeAt ? { amountMxn: sub.pendingPriceMxn, at: sub.priceChangeAt.toISOString() } : null,
        }
      : null,
    accent: branding ? (t?.accent ?? null) : null,
    logoKey: branding && t?.logoLength ? `${tenantId}-${t.logoLength}` : null,
  };
}

/** The signed-in user, their businesses (organization ID = tenant ID), roles and permissions. */
export async function currentUser(request: Request): Promise<PortalUser | null> {
  const user = await resolveUser(request);
  if (!user) return null;
  const features = user.active ? await featureStates(pool, user.active.tenantId) : {};
  const chrome = user.active ? await chromeFor(user.active.tenantId, Boolean(features.branding)) : { suspended: false, billingSuspension: null, billing: null, accent: null, logoKey: null };
  return { ...user, features, chrome };
}

async function resolveUser(request: Request): Promise<Omit<PortalUser, "features" | "chrome"> | null> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return null;
  const rows = await authPool.query<{ tenant_id: string; name: string; role: string }>(
    `SELECT m."organizationId" AS tenant_id, o."name" AS name, m."role" AS role
       FROM "member" m JOIN "organization" o ON o."id" = m."organizationId"
      WHERE m."userId" = $1
      ORDER BY o."name"`,
    [session.user.id],
  );
  const own: Membership[] = rows.rows.map((r) => {
    const role = toBusinessRole(r.role);
    return { tenantId: r.tenant_id, name: r.name, role, permissions: [...BUSINESS_ROLE_PERMISSIONS[role]] };
  });
  const platformRole = await platformRoleFor(session.user.email);
  const platformPermissions = platformRole ? [...PLATFORM_ROLE_PERMISSIONS[platformRole]] : [];
  const base = { userId: session.user.id, email: session.user.email, isPlatformAdmin: platformRole !== null, platformRole, platformPermissions };

  if (platformRole && platformPermissions.includes("tenants:view_as")) {
    // Staff see every business; ones they are not a member of open read-only ("view as").
    const all = (await allTenants()).map(
      (t): Membership => own.find((m) => m.tenantId === t.id) ?? { tenantId: t.id, name: t.name, role: "view_as", permissions: viewAsPermissions(platformPermissions) },
    );
    const viewAs = readCookie(request, VIEW_AS_COOKIE);
    const active = all.find((t) => t.tenantId === viewAs) ?? null;
    return { ...base, memberships: all, active, viewingAsAdmin: active?.role === "view_as" };
  }
  if (platformRole) return { ...base, memberships: own, active: null, viewingAsAdmin: false };

  const activeId = (session.session as { activeOrganizationId?: string | null }).activeOrganizationId;
  // No business chosen yet: prefer one the user owns over one they only view.
  const active = own.find((m) => m.tenantId === activeId) ?? own.find((m) => m.role === "owner") ?? own[0] ?? null;
  return { ...base, memberships: own, active, viewingAsAdmin: false };
}

/** May the user do this in the business they are looking at (or the one given)? */
export function can(user: PortalUser, permission: BusinessPermission, tenantId = user.active?.tenantId): boolean {
  if (!tenantId) return false;
  return user.memberships.find((m) => m.tenantId === tenantId)?.permissions.includes(permission) ?? false;
}

/** Is a feature switched on for the user's active business? */
export function featureOn(user: PortalUser, key: FeatureKey): boolean {
  return user.features[key] ?? false;
}

/** May the user do this on the platform (admin console)? */
export function canPlatform(user: PortalUser, permission: PlatformPermission): boolean {
  return user.platformPermissions.includes(permission);
}

/** Businesses where the user has a permission (for calls opened by link from any of them). */
export function tenantsWhere(user: PortalUser, permission: BusinessPermission): string[] {
  return user.memberships.filter((m) => m.permissions.includes(permission)).map((m) => m.tenantId);
}
