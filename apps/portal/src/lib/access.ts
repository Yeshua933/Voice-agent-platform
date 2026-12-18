// Permissions and roles (platform UI plan, P3). Code asks "may this user do X?", never "is this
// user an owner?", so roles can change here without touching pages or server functions.
// Shared by the server (enforcement) and the browser (hiding what you cannot use).

export const BUSINESS_PERMISSIONS = {
  "calls:read": "See the call list",
  "calls:read_transcript": "Read transcripts and call details",
  "calls:read_cost": "See what calls cost",
  "calls:rate": "Rate a call's score",
  "follow_ups:read": "See every follow-up",
  "follow_ups:read_assigned": "See follow-ups assigned to you",
  "follow_ups:write": "Move, assign and note follow-ups",
  "context:read": "Read the agent's knowledge",
  "context:edit": "Edit knowledge drafts",
  "context:publish": "Publish knowledge to the agent",
  "tools:configure": "Turn the agent's tools on or off",
  "insights:read": "See quality and usage reports",
  "team:read": "See the team",
  "team:manage": "Invite, change and remove team members",
  "settings:edit": "Change business settings",
  "numbers:manage": "Manage phone numbers",
  "branding:edit": "Change logo and colour",
  "billing:read": "See billing",
  "billing:change": "Change or cancel the plan and the extra-minutes limit",
} as const;

export const PLATFORM_PERMISSIONS = {
  "requests:submit": "Propose onboarding, knowledge and activation changes",
  "requests:review": "Approve or reject partner requests",
  "tenants:read": "See every business",
  "tenants:create": "Add a business",
  "tenants:suspend": "Suspend or delete a business",
  "tenants:view_as": "View a business as it sees itself (read-only, audited)",
  "features:manage": "Turn features on or off per business",
  "features:kill_switch": "Turn a feature off for every business",
  "roles:manage": "Change roles and permissions",
  "platform_team:manage": "Add and remove platform staff",
  "rates:manage": "Change price rates",
  "usage:read": "See usage and cost for every business",
  "budget:manage": "Change platform budgets and cost limits",
  "billing:manage": "Change plans and a business's plan, credits and discounts",
  "audit:read": "Read the audit log",
  "health:read": "See system health",
  "jobs:manage": "See and retry background jobs",
  "events:read": "See live-update events",
  "config:read": "See configuration (secrets masked)",
  "replay:run": "Replay a test call",
} as const;

export type BusinessPermission = keyof typeof BUSINESS_PERMISSIONS;
export type PlatformPermission = keyof typeof PLATFORM_PERMISSIONS;
export type Permission = BusinessPermission | PlatformPermission;

export const BUSINESS_ROLES = ["owner", "admin", "manager", "staff", "viewer"] as const;
export type BusinessRole = (typeof BUSINESS_ROLES)[number];
export const PLATFORM_ROLES = ["platform_owner", "developer", "support", "billing", "partner"] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

const allBusiness = Object.keys(BUSINESS_PERMISSIONS) as BusinessPermission[];
const allPlatform = Object.keys(PLATFORM_PERMISSIONS) as PlatformPermission[];
const READ_ONLY: BusinessPermission[] = ["calls:read", "calls:read_transcript", "follow_ups:read", "context:read", "insights:read", "team:read"];

/** Gate D3: what calls cost is platform information; no business role includes calls:read_cost. */
export const BUSINESS_ROLE_PERMISSIONS: Record<BusinessRole, readonly BusinessPermission[]> = {
  owner: allBusiness.filter((p) => p !== "calls:read_cost"),
  admin: allBusiness.filter((p) => p !== "calls:read_cost" && p !== "billing:read" && p !== "billing:change"),
  manager: [...READ_ONLY, "calls:rate", "follow_ups:write", "context:edit"],
  staff: ["follow_ups:read_assigned", "follow_ups:write"],
  viewer: READ_ONLY,
};

export const PLATFORM_ROLE_PERMISSIONS: Record<PlatformRole, readonly PlatformPermission[]> = {
  platform_owner: allPlatform,
  partner: ["tenants:read", "tenants:view_as", "requests:submit"],
  developer: ["tenants:read", "tenants:view_as", "features:manage", "audit:read", "health:read", "jobs:manage", "events:read", "config:read", "replay:run"],
  support: ["tenants:read", "tenants:view_as", "audit:read"],
  billing: ["tenants:read", "rates:manage", "usage:read", "budget:manage", "billing:manage"],
};

export const ROLE_LABELS: Record<BusinessRole | PlatformRole, string> = {
  owner: "Owner",
  admin: "Admin",
  manager: "Manager",
  staff: "Staff",
  viewer: "Viewer",
  platform_owner: "Technical admin",
  partner: "Co-founder / Partner",
  developer: "Developer",
  support: "Support",
  billing: "Billing",
};

/** Better Auth's default "member" and anything unknown read as viewer: the least access. */
export function toBusinessRole(raw: string): BusinessRole {
  return (BUSINESS_ROLES as readonly string[]).includes(raw) ? (raw as BusinessRole) : "viewer";
}

/**
 * Platform views are read-only except for partner follow-ups. Proposals are kept separate
 * from business writes. Usage permission controls access to call cost.
 */
export function viewAsPermissions(platform: readonly PlatformPermission[]): BusinessPermission[] {
  if (platform.includes("requests:submit") && !platform.includes("requests:review")) return [...READ_ONLY, "follow_ups:write"];
  return platform.includes("usage:read") ? [...READ_ONLY, "calls:read_cost"] : [...READ_ONLY];
}
