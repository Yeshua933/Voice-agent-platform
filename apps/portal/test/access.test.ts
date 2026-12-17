// Roles and permissions (P3): the invariants the rest of the portal relies on.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  BUSINESS_PERMISSIONS,
  BUSINESS_ROLES,
  BUSINESS_ROLE_PERMISSIONS,
  PLATFORM_PERMISSIONS,
  PLATFORM_ROLES,
  PLATFORM_ROLE_PERMISSIONS,
  ROLE_LABELS,
  toBusinessRole,
  viewAsPermissions,
  type BusinessPermission,
} from "../src/lib/access";

const has = (role: (typeof BUSINESS_ROLES)[number], p: BusinessPermission) => BUSINESS_ROLE_PERMISSIONS[role].includes(p);

describe("business roles", () => {
  test("every role only grants permissions that exist", () => {
    for (const role of BUSINESS_ROLES) for (const p of BUSINESS_ROLE_PERMISSIONS[role]) assert.ok(p in BUSINESS_PERMISSIONS, `${role}: ${p}`);
  });

  test("gate D3: no business role sees what calls cost", () => {
    for (const role of BUSINESS_ROLES) assert.equal(has(role, "calls:read_cost"), false, role);
  });

  test("each role is no wider than the one above it (viewer ⊂ manager ⊂ admin ⊂ owner)", () => {
    const chain = ["viewer", "manager", "admin", "owner"] as const;
    for (let i = 0; i < chain.length - 1; i++) {
      for (const p of BUSINESS_ROLE_PERMISSIONS[chain[i]!]) assert.ok(has(chain[i + 1]!, p), `${chain[i + 1]} lacks ${p} that ${chain[i]} has`);
    }
  });

  test("only owner and admin manage the team, settings and numbers; only owner sees billing", () => {
    for (const p of ["team:manage", "settings:edit", "numbers:manage", "context:publish"] as const) {
      assert.deepEqual(BUSINESS_ROLES.filter((r) => has(r, p)), ["owner", "admin"], p);
    }
    assert.deepEqual(BUSINESS_ROLES.filter((r) => has(r, "billing:read")), ["owner"]);
  });

  test("manager edits knowledge drafts but cannot publish", () => {
    assert.ok(has("manager", "context:edit"));
    assert.ok(!has("manager", "context:publish"));
  });

  test("staff see only follow-ups assigned to them: no calls list, no knowledge, no team", () => {
    assert.deepEqual([...BUSINESS_ROLE_PERMISSIONS.staff].sort(), ["follow_ups:read_assigned", "follow_ups:write"]);
  });

  test("viewer changes nothing", () => {
    const writes = BUSINESS_ROLE_PERMISSIONS.viewer.filter((p) => /:(write|edit|publish|manage|configure|rate)$/.test(p));
    assert.deepEqual(writes, []);
  });

  test("an unknown or Better Auth 'member' role reads as viewer, the least access", () => {
    assert.equal(toBusinessRole("member"), "viewer");
    assert.equal(toBusinessRole("superuser"), "viewer");
    assert.equal(toBusinessRole("admin"), "admin");
  });
});

describe("platform roles", () => {
  test("every role only grants permissions that exist, and the platform owner has them all", () => {
    for (const role of PLATFORM_ROLES) for (const p of PLATFORM_ROLE_PERMISSIONS[role]) assert.ok(p in PLATFORM_PERMISSIONS, `${role}: ${p}`);
    assert.equal(PLATFORM_ROLE_PERMISSIONS.platform_owner.length, Object.keys(PLATFORM_PERMISSIONS).length);
  });

  test("support and developer cannot see cost; billing cannot view a business", () => {
    assert.ok(!PLATFORM_ROLE_PERMISSIONS.support.includes("usage:read"));
    assert.ok(!PLATFORM_ROLE_PERMISSIONS.developer.includes("usage:read"));
    assert.ok(!PLATFORM_ROLE_PERMISSIONS.billing.includes("tenants:view_as"));
  });

  test("only the platform owner can use kill switches, suspend, or change staff and roles", () => {
    for (const p of ["features:kill_switch", "tenants:suspend", "platform_team:manage", "roles:manage"] as const) {
      assert.deepEqual(PLATFORM_ROLES.filter((r) => PLATFORM_ROLE_PERMISSIONS[r].includes(p)), ["platform_owner"], p);
    }
  });

  test("partners may propose changes and work follow-ups without privileged access", () => {
    assert.deepEqual(PLATFORM_ROLE_PERMISSIONS.partner, ["tenants:read", "tenants:view_as", "requests:submit"]);
    const permissions = viewAsPermissions(PLATFORM_ROLE_PERMISSIONS.partner);
    assert.deepEqual(permissions.filter(p => !p.endsWith(":read") && p !== "calls:read_transcript"), ["follow_ups:write"]);
    assert.deepEqual(PLATFORM_ROLES.filter(r => PLATFORM_ROLE_PERMISSIONS[r].includes("requests:review")), ["platform_owner"]);
  });

  test("viewing a business is read-only, and shows cost only to roles that may see usage", () => {
    for (const role of PLATFORM_ROLES) {
      if (role === "partner") continue;
      const perms = viewAsPermissions(PLATFORM_ROLE_PERMISSIONS[role]);
      for (const p of perms) assert.ok(p.endsWith(":read") || p === "calls:read_transcript" || p === "calls:read_cost", `${role} view-as grants ${p}`);
      assert.equal(perms.includes("calls:read_cost"), PLATFORM_ROLE_PERMISSIONS[role].includes("usage:read"), role);
    }
  });

  test("every role has a label", () => {
    for (const r of [...BUSINESS_ROLES, ...PLATFORM_ROLES]) assert.ok(ROLE_LABELS[r]);
  });
});
