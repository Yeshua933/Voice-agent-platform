// Server functions used by the pages. Each one re-checks the session and membership.
import { createServerFn } from "@tanstack/react-start";
import { deleteCookie, getRequest, setCookie } from "@tanstack/react-start/server";
import { TOOL_CATALOG } from "@vap/context";
import { z } from "zod";
import { addRate, allTenants, audit, createBusiness, health, listRates, overview } from "./admin";
import { auth } from "./auth";
import { callCost, callDetails, findCallTenant, listCalls, myRating, saveRating } from "./calls";
import { discardDraft, listGaps, listVersions, publishDraft, restoreAsDraft, saveDraft } from "./context";
import { assignees, earlierCalls, listFollowUps, updateFollowUp } from "./follow-ups";
import { VIEW_AS_COOKIE, currentUser } from "./session";

export const getShell = createServerFn({ method: "GET" }).handler(async () => {
  const me = await currentUser(getRequest());
  if (!me) return null;
  return { email: me.email, isPlatformAdmin: me.isPlatformAdmin, viewingAsAdmin: me.viewingAsAdmin, memberships: me.memberships, active: me.active };
});

export const setActiveBusiness = createServerFn({ method: "POST" })
  .validator(z.object({ tenantId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const request = getRequest();
    const me = await currentUser(request);
    if (!me?.memberships.some((m) => m.tenantId === data.tenantId)) throw new Error("Not a member of that business");
    if (me.isPlatformAdmin) {
      // View as admin: remembered in a cookie (not a membership) and written to the audit log.
      setCookie(VIEW_AS_COOKIE, data.tenantId, { httpOnly: true, sameSite: "lax", path: "/", secure: !import.meta.env.DEV, maxAge: 60 * 60 * 8 });
      await audit(me.email, "view_as", data.tenantId);
      return { ok: true };
    }
    await auth.api.setActiveOrganization({ headers: request.headers, body: { organizationId: data.tenantId } });
    return { ok: true };
  });

export const callFiltersSchema = z.object({
  view: z.enum(["live", "today", "all"]).optional().catch(undefined),
  status: z.enum(["ringing", "live", "ended", "failed", "abandoned"]).optional().catch(undefined),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  // The router parses ?q=1234 as a number; searching by last digits must still work.
  q: z
    .preprocess((v) => (typeof v === "number" ? String(v) : v), z.string().trim().max(100))
    .optional()
    .catch(undefined),
});
export type CallFiltersInput = z.infer<typeof callFiltersSchema>;

export const getCalls = createServerFn({ method: "GET" })
  .validator(callFiltersSchema)
  .handler(async ({ data }) => {
    const me = await currentUser(getRequest());
    if (!me?.active) throw new Error("Sign in first");
    const rows = await listCalls(me.active.tenantId, { ...data, q: data.q || undefined });
    // Gate D3: dollar amounts leave the server only for platform admins.
    return rows.map(({ costTotalUsd, costBasis, ...r }) => ({
      ...r,
      cost: me.isPlatformAdmin ? { totalUsd: costTotalUsd, basis: costBasis } : null,
      startedAt: r.startedAt.toISOString(),
      durationSeconds: r.endedAt ? Math.max(0, Math.round((r.endedAt.getTime() - r.startedAt.getTime()) / 1000)) : null,
      endedAt: undefined,
    }));
  });

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export interface ScoreCriterion {
  rating: number;
  reason: string;
  lines: number[];
  weight: number;
}
export interface ScoreFlag {
  code: string;
  message: string;
  lines: number[];
  hardFail: boolean;
}

export const getCallDetails = createServerFn({ method: "GET" })
  .validator(z.object({ callId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const me = await currentUser(getRequest());
    if (!me) throw new Error("Sign in first");
    const tenantId = await findCallTenant(data.callId, me.memberships.map((b) => b.tenantId));
    if (!tenantId) return null;
    const call = await callDetails(tenantId, data.callId);
    if (!call) return null;
    // Reading a customer's call as platform admin is always logged.
    if (me.isPlatformAdmin && me.viewingAsAdmin) await audit(me.email, "view_call", tenantId, data.callId);
    return {
      ...call,
      // Gate D3: cost only for platform admins.
      cost: me.isPlatformAdmin ? await callCost(tenantId, data.callId) : null,
      score: call.score
        ? { ...call.score, criteria: call.score.criteria as Record<string, ScoreCriterion>, flags: call.score.flags as ScoreFlag[], at: call.score.at.toISOString() }
        : null,
      myRating: await myRating(tenantId, data.callId, me.userId).then((r) => (r ? { ...r, at: r.at.toISOString() } : null)),
      canRate: me.memberships.find((b) => b.tenantId === tenantId)?.role === "owner",
      tenantId,
      startedAt: call.startedAt.toISOString(),
      endedAt: iso(call.endedAt),
      events: call.events.map((e) => ({ type: e.type, at: e.at.toISOString() })),
    };
  });

// ---- Business context editor (I9). Owners edit and publish; viewers read.

export const profileSchema = z.object({
  businessId: z.string().min(1),
  name: z.string().trim().min(1, "Required").max(120),
  location: z.string().trim().min(1, "Required").max(300),
  website: z.string().trim().url("Enter a full web address, e.g. https://example.com/").max(300),
  publicPhone: z.string().trim().min(5, "Required").max(40),
  publishedHours: z.string().trim().min(1, "Required").max(300),
  services: z.array(z.string().trim().min(1).max(120)).min(1, "Add at least one service").max(30),
  sectors: z.array(z.string().trim().min(1).max(80)).max(30),
  greetingDisclosure: z.string().trim().max(300).optional(),
  faqs: z
    .array(z.object({ question: z.string().trim().min(1, "Write the question").max(300), answer: z.string().trim().min(1, "Write the answer").max(600) }))
    .max(50)
    .optional(),
});

async function requireActive(role?: "owner") {
  const me = await currentUser(getRequest());
  if (!me?.active) throw new Error("Sign in first");
  if (role === "owner" && me.active.role !== "owner") throw new Error("Only owners can change the business context");
  return { me, tenantId: me.active.tenantId };
}

export const getContext = createServerFn({ method: "GET" }).handler(async () => {
  const { me, tenantId } = await requireActive();
  const [versions, gaps] = await Promise.all([listVersions(tenantId), listGaps(tenantId)]);
  return {
    canEdit: me.active!.role === "owner",
    gaps,
    versions: versions.map((v) => ({
      ...v,
      profile: v.profile as z.infer<typeof profileSchema>,
      resolvesGaps: v.resolvesGaps as string[],
      enabledTools: v.enabledTools as string[],
      createdAt: v.createdAt.toISOString(),
      publishedAt: v.publishedAt ? v.publishedAt.toISOString() : null,
    })),
  };
});

export const saveContextDraft = createServerFn({ method: "POST" })
  .validator(
    z.object({
      profile: profileSchema,
      note: z.string().trim().max(200).optional(),
      resolvesGaps: z.array(z.string().uuid()).max(200).optional(),
      enabledTools: z.array(z.enum(TOOL_CATALOG.map((t) => t.name) as [string, ...string[]])).max(20).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { me, tenantId } = await requireActive("owner");
    await saveDraft(tenantId, { ...data.profile, businessId: tenantId }, me.email, data.note || null, data.resolvesGaps ?? [], data.enabledTools);
    return { ok: true };
  });

export const publishContext = createServerFn({ method: "POST" }).handler(async () => {
  const { me, tenantId } = await requireActive("owner");
  const version = await publishDraft(tenantId, me.email);
  return { version };
});

export const restoreContextVersion = createServerFn({ method: "POST" })
  .validator(z.object({ versionId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { me, tenantId } = await requireActive("owner");
    await restoreAsDraft(tenantId, data.versionId, me.email);
    return { ok: true };
  });

export const discardContextDraft = createServerFn({ method: "POST" }).handler(async () => {
  const { tenantId } = await requireActive("owner");
  await discardDraft(tenantId);
  return { ok: true };
});

export const rateCall = createServerFn({ method: "POST" })
  .validator(z.object({ callId: z.string().uuid(), thumbsUp: z.boolean(), note: z.string().trim().max(500).optional() }))
  .handler(async ({ data }) => {
    const me = await currentUser(getRequest());
    if (!me) throw new Error("Sign in first");
    const tenantId = await findCallTenant(data.callId, me.memberships.filter((b) => b.role === "owner").map((b) => b.tenantId));
    if (!tenantId) throw new Error("Only owners can rate calls");
    await saveRating(tenantId, data.callId, me.userId, data.thumbsUp, data.note || null);
    return { ok: true };
  });

// ---- Follow-up board (I13). Owners move and edit; viewers read. No transcript text.

export const getFollowUps = createServerFn({ method: "GET" }).handler(async () => {
  const { me, tenantId } = await requireActive();
  const [cards, people] = await Promise.all([listFollowUps(tenantId), assignees(tenantId)]);
  return {
    canEdit: me.active!.role === "owner",
    assignees: people,
    cards: cards.map((c) => ({
      ...c,
      status: c.status as "to_call_back" | "in_progress" | "done",
      startedAt: c.startedAt.toISOString(),
      updatedAt: c.updatedAt ? c.updatedAt.toISOString() : null,
    })),
  };
});

export const getEarlierCalls = createServerFn({ method: "GET" })
  .validator(z.object({ callId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { tenantId } = await requireActive();
    const rows = await earlierCalls(tenantId, data.callId);
    return rows.map((r) => ({ ...r, startedAt: r.startedAt.toISOString() }));
  });

export const setFollowUp = createServerFn({ method: "POST" })
  .validator(
    z.object({
      callId: z.string().uuid(),
      status: z.enum(["none", "to_call_back", "in_progress", "done"]).optional(),
      note: z.string().trim().max(1000).nullable().optional(),
      assignedTo: z.string().trim().max(200).nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { me } = await requireActive();
    // The call may belong to any business the user owns (e.g. opened from a link).
    const owned = me.memberships.filter((b) => b.role === "owner").map((b) => b.tenantId);
    const tenantId = await findCallTenant(data.callId, owned);
    if (!tenantId) throw new Error("Only owners can change follow-ups");
    if (data.assignedTo) {
      const people = await assignees(tenantId);
      if (!people.some((p) => p.email === data.assignedTo)) throw new Error("Not a member of this business");
    }
    const sending = data.status === "to_call_back" ? { reason: `Sent from the inbox by ${me.email}` } : {};
    await updateFollowUp(tenantId, data.callId, { status: data.status, note: data.note, assignedTo: data.assignedTo, ...(data.status === "to_call_back" && data.note === undefined ? sending : {}) });
    return { ok: true };
  });

// ---- Platform admin (I14). Every function answers "Not found" to anyone who is not an admin.

async function requireAdmin() {
  const me = await currentUser(getRequest());
  if (!me?.isPlatformAdmin) throw new Error("Not found");
  return me;
}

export const stopViewingAs = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  deleteCookie(VIEW_AS_COOKIE, { path: "/" });
  return { ok: true };
});

export const getAdminOverview = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return overview();
});

export const getAdminRates = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const rows = await listRates();
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
});

export const createAdminRate = createServerFn({ method: "POST" })
  .validator(
    z.object({
      provider: z.string().trim().min(1).max(40),
      sku: z.string().trim().min(1).max(120),
      unit: z.enum(["1M tokens", "minute", "month"]),
      usdPerUnit: z.string().trim().regex(/^\d{1,6}(\.\d{1,6})?$/, "A price like 0.0034"),
      effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      sourceUrl: z.string().trim().url().max(300).nullable(),
    }),
  )
  .handler(async ({ data }) => {
    const me = await requireAdmin();
    await addRate(data);
    await audit(me.email, "add_rate", null);
    return { ok: true };
  });

export const getAdminHealth = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return health();
});

export const createAdminBusiness = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{1,39}$/, "Lowercase letters, numbers and dashes"),
      name: z.string().trim().min(2).max(120),
      timezone: z.string().trim().min(3).max(60),
      phone: z.string().trim().regex(/^\+[1-9]\d{7,14}$/, "E.164, e.g. +5299840008805"),
      ownerEmail: z.string().trim().email(),
    }),
  )
  .handler(async ({ data }) => {
    const me = await requireAdmin();
    if ((await allTenants()).some((t) => t.id === data.id)) throw new Error("A business with that ID already exists");
    await createBusiness(data, me.email);
    await audit(me.email, "create_business", data.id);
    return { ok: true };
  });
