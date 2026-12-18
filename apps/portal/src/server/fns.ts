// Server functions used by the pages. Each one re-checks the session and asks for a named
// permission (lib/access.ts): business permissions for the active business, platform
// permissions for the admin console.
import { decide, myDraft, queue, submit } from "./approvals";
import { createServerFn } from "@tanstack/react-start";
import { deleteCookie, getRequest, setCookie } from "@tanstack/react-start/server";
import { AGENT_LANGUAGES, AGENT_STYLES, DASHBOARD_PRESETS, DASHBOARD_WIDGET_KEYS, TOOL_CATALOG } from "@vap/context";
import { z } from "zod";
import { addRate, allTenants, audit, createBusiness, health, listRates, overview } from "./admin";
import { auth, authPool, signInHandOver } from "./auth";
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "node:crypto";
import { callCost, callDetails, findCallTenant, listCalls, myRating, saveRating } from "./calls";
import { activeTemplates, discardDraft, dismissTopic, listTopics, listVersions, mergeTopic, openTopics, publishDraft, renameTopic, restoreAsDraft, restoreTopic, saveDraft, splitQuestion } from "./context";
import { loadDashboard, saveDashboard } from "./dashboard";
import { addDocCommentReply, createDocComment, deleteDocComment, getDocCommentMeta, listDocComments, listOpenDocCommentCounts, setDocCommentStatus } from "./doc-comments";
import { listConsoleDocs, listHelpDocs, readConsoleDoc, readHelpDoc, toWireDoc } from "./docs";
import { canonicalDocKey } from "../lib/doc-keys";
import { assignees, earlierCalls, listFollowUps, updateFollowUp } from "./follow-ups";
import { BUSINESS_ROLES, PLATFORM_ROLES, PLATFORM_ROLE_PERMISSIONS, ROLE_LABELS, type BusinessPermission, type PlatformPermission, type PlatformRole } from "../lib/access";
import { assistantActionProposalSchema, assistantMessageSchema, resolveAssistantAccess, screenContextSchema } from "../lib/assistant-types";
import { assistantConfigFromEnv, runAssistantTurn } from "./assistant";
import { executeConfirmedAction } from "./assistant-tools";
import { readableCallTenant } from "./guard";
import { compPlan, listPlans, savePlan, subscriptionFor } from "./plans";
import { PROVIDER_CHECKS, acknowledge, costGuardView, openAlerts, saveSettings, setProviderCheck } from "./cost-guard";
import { callTimeline, configView, jobs, recentCalls, replay, replayAvailable, retryJob } from "./developer";
import { assignFirstBusinessOwner, auditLog, businessAudit, businessFeatures, businessRecord, businessUsage, changeStaff, featureCatalog, featureRollout, platformStaffList, setKilled, setSuspended } from "./console";
import { addMember, ensureUser, getBusiness, listTeam, removeMember, setMemberRole, updateBusiness } from "./setup";
import { allowTestCaller, readyForTest, GO_LIVE_STEPS, goLive, onboardingStatus, setWorkingAlone, countryLocales, isLocale, resolveLocale, saveCountryLocales, suggestCountry, featureStates, schema, setTenantFeature, usageSummary, withAdmin, withTenant, type FeatureKey } from "@vap/db";
import { eq, sql } from "drizzle-orm";
import { accentProblem } from "../lib/color";
import { pool } from "./db";
import { SignupRefused, completeSignup, recentSignups, requestSignup, saveSignupSettings, signupSettings, trialPlan } from "./signup";
import { LOCALE_COOKIE, currentLocale, rememberLocale } from "../lib/i18n";
import { businessInfo, emailOwners, portalUrl, sendEmail } from "@vap/mail";
import { billing } from "./billing";
import { GRACE_DAYS, announcePriceChange, applyAdjustment, checkProvider, confirmPlanChange, creditBalance, decideHold, margin, reconciliation, ensureMeter, listInvoices, notForSale, portalSession, providerKey, quotePlanChange, setCancelAtPeriodEnd, syncPlans, toCentavos } from "@vap/billing";
import { VIEW_AS_COOKIE, can, canPlatform, currentUser, featureOn, tenantsWhere } from "./session";

/**
 * The language this person sees (B9): their own choice, their business's, the country default,
 * then the browser's. Remembered for this request's rendering and in a cookie for signed-out pages.
 */
async function languageFor(me: { userId: string; active: { tenantId: string } | null }) {
  const request = getRequest();
  const [person] = await withAdmin(pool, (db) => db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, me.userId)));
  const [t] = me.active
    ? await withAdmin(pool, (db) => db.select({ locale: schema.tenants.locale, country: schema.tenants.country, timezone: schema.tenants.timezone }).from(schema.tenants).where(eq(schema.tenants.id, me.active!.tenantId)))
    : [];
  const locale = resolveLocale({
    person: person?.locale,
    business: t?.locale,
    country: t ? (t.country ?? suggestCountry(null, t.timezone)) : null,
    countryLocales: await countryLocales(pool),
    browser: request.headers.get("accept-language"),
  });
  rememberLocale(request, locale);
  setCookie(LOCALE_COOKIE, locale, { path: "/", sameSite: "lax", maxAge: 365 * 86_400 });
  return { locale, personLocale: isLocale(person?.locale) ? person.locale : null };
}

export const getShell = createServerFn({ method: "GET" }).handler(async () => {
  const me = await currentUser(getRequest());
  if (!me) return null;
  const language = await languageFor(me);
  const assistantAccess = resolveAssistantAccess({
    platformRole: me.platformRole,
    features: me.features,
    hasActiveBusiness: Boolean(me.active),
  });
  const assistantCfg = assistantConfigFromEnv();
  return {
    locale: language.locale,
    personLocale: language.personLocale,
    email: me.email,
    isPlatformAdmin: me.isPlatformAdmin,
    platformRole: me.platformRole,
    platformPermissions: me.platformPermissions,
    viewingAsAdmin: me.viewingAsAdmin,
    memberships: me.memberships,
    active: me.active,
    features: me.features,
    chrome: me.chrome,
    assistant: {
      ...assistantAccess,
      provider: assistantCfg.provider,
      model: assistantCfg.provider === "openai" ? assistantCfg.model : "local-copilot",
    },
  };
});

export const setActiveBusiness = createServerFn({ method: "POST" })
  .validator(z.object({ tenantId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const request = getRequest();
    const me = await currentUser(request);
    const target = me?.memberships.find((m) => m.tenantId === data.tenantId);
    if (!me || !target) throw new Error("Not a member of that business");
    if (canPlatform(me, "tenants:view_as")) {
      // Platform staff: the business is remembered in a cookie; viewing one you are not a member
      // of ("view as", read-only) is written to the audit log.
      setCookie(VIEW_AS_COOKIE, data.tenantId, { httpOnly: true, sameSite: "lax", path: "/", secure: !import.meta.env.DEV, maxAge: 60 * 60 * 8 });
      if (target.role === "view_as") await audit(me.email, "view_as", data.tenantId);
      return { ok: true };
    }
    await auth.api.setActiveOrganization({ headers: request.headers, body: { organizationId: data.tenantId } });
    return { ok: true };
  });

export const callFiltersSchema = z.object({
  view: z.enum(["live", "today", "follow_up", "low_score", "all"]).optional().catch(undefined),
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
    const { me, tenantId } = await requireActive("calls:read");
    const rows = await listCalls(tenantId, { ...data, q: data.q || undefined });
    // Gate D3: dollar amounts leave the server only with calls:read_cost (platform staff who may see usage).
    const showCost = can(me, "calls:read_cost");
    const showScore = featureOn(me, "scoring");
    return rows.map(({ costTotalUsd, costBasis, ...r }) => ({
      ...r,
      score: showScore ? r.score : null,
      cost: showCost ? { totalUsd: costTotalUsd, basis: costBasis } : null,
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
    const tenantId = await readableCallTenant(me, data.callId);
    if (!tenantId) return null;
    const call = await callDetails(tenantId, data.callId);
    if (!call) return null;
    const features = tenantId === me.active?.tenantId ? me.features : await featureStates(pool, tenantId);
    // Reading a customer's call as platform staff ("view as") is always logged.
    if (me.memberships.find((m) => m.tenantId === tenantId)?.role === "view_as") await audit(me.email, "view_call", tenantId, data.callId);
    return {
      ...call,
      // Gate D3: cost only with calls:read_cost.
      cost: can(me, "calls:read_cost", tenantId) ? await callCost(tenantId, data.callId) : null,
      score: call.score && features.scoring
        ? { ...call.score, criteria: call.score.criteria as Record<string, ScoreCriterion>, flags: call.score.flags as ScoreFlag[], at: call.score.at.toISOString() }
        : null,
      myRating: await myRating(tenantId, data.callId, me.userId).then((r) => (r ? { ...r, at: r.at.toISOString() } : null)),
      canRate: can(me, "calls:rate", tenantId),
      canSendToFollowUps: can(me, "follow_ups:write", tenantId) && Boolean(features.follow_ups),
      scoringOn: Boolean(features.scoring),
      followUpsOn: Boolean(features.follow_ups),
      tenantId,
      startedAt: call.startedAt.toISOString(),
      endedAt: iso(call.endedAt),
      events: call.events.map((e) => ({ type: e.type, at: e.at.toISOString() })),
    };
  });

// ---- Business context editor (I9). context:edit drafts, context:publish goes live, context:read reads.

export const profileSchema = z.object({
  businessId: z.string().min(1),
  name: z.string().trim().min(1, "Required").max(120),
  location: z.string().trim().max(300),
  // Optional (B11): many small businesses have no website; the agent then does not mention one.
  website: z.union([z.literal(""), z.string().trim().url("Enter a full web address, e.g. https://example.com/").max(300)]),
  publicPhone: z.string().trim().min(5, "Required").max(40),
  publishedHours: z.string().trim().min(1, "Required").max(300),
  services: z.array(z.string().trim().min(1).max(120)).min(1, "Add at least one service").max(30),
  sectors: z.array(z.string().trim().min(1).max(80)).max(30),
  greetingDisclosure: z.string().trim().max(300).optional(),
  // How the agent talks on calls; empty means Mexican Spanish and the original professional style.
  language: z.enum(AGENT_LANGUAGES).optional(),
  englishOnRequest: z.boolean().optional(),
  style: z.enum(AGENT_STYLES).optional(),
  industry: z.string().trim().regex(/^[a-z0-9_]{1,40}$/).optional(),
  faqs: z
    .array(
      z.object({
        question: z.string().trim().min(1, "Write the question").max(300),
        // Text in [brackets] (from a template) may be saved in a draft, but publishing refuses it.
        answer: z.string().trim().min(1, "Write the answer").max(600),
      }),
    )
    .max(50)
    .optional(),
});

/** The signed-in user and their active business; with a permission, refuses without it. */
async function requireActive(permission?: BusinessPermission, expectedTenant?: string) {
  const me = await currentUser(getRequest());
  if (!me?.active) throw new Error("Sign in first");
  if (expectedTenant && me.active.tenantId !== expectedTenant) throw new Error("The active business changed. Reload before continuing.");
  if (permission && !can(me, permission)) throw new Error("You don't have permission to do that in this business");
  return { me, tenantId: me.active.tenantId };
}

export const getContext = createServerFn({ method: "GET" }).handler(async () => {
  const { me, tenantId } = await requireActive("context:read");
  const gapsOn = featureOn(me, "knowledge_gaps");
  const templatesOn = featureOn(me, "knowledge_templates");
  const [versions, topics, templates] = await Promise.all([
    listVersions(tenantId),
    gapsOn ? listTopics(tenantId) : Promise.resolve([]),
    templatesOn ? activeTemplates(tenantId) : Promise.resolve([]),
  ]);
  const partner = me.platformRole === "partner";
  const proposal = partner ? await myDraft(me.email, tenantId) : null;
  if (proposal && versions[0]) {
    const source = versions[0];
    if (source.status === "draft") versions.shift();
    versions.unshift({...source,status:"draft",id:proposal.id,profile:proposal.profile,note:proposal.note,resolvesGaps:proposal.gaps,
      createdAt:proposal.at,createdBy:me.email,publishedBy:null,publishedAt:null,instructions:"",version:source.status==="draft"?source.version:source.version+1});
  }
  // Topics still needing an answer, in the shape the overview and the answer flow use.
  const gaps = openTopics(topics).map((t) => ({
    topicId: t.id,
    kind: t.kind,
    label: t.label,
    question: t.example,
    ids: t.openIds,
    calls: t.questions.filter((q) => q.status === "open" && q.callId).map((q) => ({ id: q.callId!, startedAt: q.at })),
  }));
  return {
    gapsOn,
    /** Tools the platform has switched on for this business (feature "tools.<name>"). */
    partner, pendingReview: Boolean(proposal),
    availableTools: partner ? [] : TOOL_CATALOG.filter((t) => featureOn(me, `tools.${t.name}`)).map((t) => t.name),
    canEdit: partner || can(me, "context:edit"),
    canPublish: can(me, "context:publish"),
    gaps,
    topics,
    templatesOn,
    templates,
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

const activeBusinessInput = z.object({ tenantId: z.string().min(1) });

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
    const { me, tenantId } = await requireActive("context:read", data.profile.businessId);
    if(me.platformRole==="partner"){
      await submit(me.email,tenantId,{kind:"publish",profile:data.profile,note:data.note??null,gaps:data.resolvesGaps??[]});
      return {ok:true};
    }
    if(!can(me,"context:edit")) throw new Error("Draft editing is restricted");
    const blocked = (data.enabledTools ?? []).filter((name) => !featureOn(me, `tools.${name}`));
    if (blocked.length) throw new Error(`Not available for this business: ${blocked.join(", ")}`);
    await saveDraft(tenantId, { ...data.profile, businessId: tenantId }, me.email, data.note || null, data.resolvesGaps, data.enabledTools);
    return { ok: true };
  });

// ---- Caller-question topics (Knowledge plan K2). Organising topics is editing knowledge.

export const updateTopic = createServerFn({ method: "POST" })
  .validator(
    z.discriminatedUnion("action", [
      z.object({ action: z.literal("rename"), topicId: z.string().uuid(), label: z.string().trim().min(1).max(120) }),
      z.object({ action: z.literal("dismiss"), topicId: z.string().uuid(), reason: z.string().trim().min(1, "Say why").max(300) }),
      z.object({ action: z.literal("restore"), topicId: z.string().uuid() }),
      z.object({ action: z.literal("merge"), topicId: z.string().uuid(), intoId: z.string().uuid() }),
      z.object({ action: z.literal("split"), questionId: z.string().uuid() }),
    ]),
  )
  .handler(async ({ data }) => {
    const { me, tenantId } = await requireActive("context:edit");
    if (!featureOn(me, "knowledge_gaps")) throw new Error("Learning from calls is off for this business");
    if (data.action === "rename") await renameTopic(tenantId, data.topicId, data.label, me.email);
    else if (data.action === "dismiss") await dismissTopic(tenantId, data.topicId, data.reason, me.email);
    else if (data.action === "restore") await restoreTopic(tenantId, data.topicId, me.email);
    else if (data.action === "merge") await mergeTopic(tenantId, data.topicId, data.intoId, me.email);
    else await splitQuestion(tenantId, data.questionId, me.email);
    return { ok: true };
  });

export const publishContext = createServerFn({ method: "POST" }).validator(activeBusinessInput).handler(async ({ data }) => {
  const { me, tenantId } = await requireActive("context:publish", data.tenantId);
  const version = await publishDraft(tenantId, me.email);
  return { version };
});

export const restoreContextVersion = createServerFn({ method: "POST" })
  .validator(z.object({ versionId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { me, tenantId } = await requireActive("context:edit");
    await restoreAsDraft(tenantId, data.versionId, me.email);
    return { ok: true };
  });

export const discardContextDraft = createServerFn({ method: "POST" }).validator(activeBusinessInput).handler(async ({ data }) => {
  const { tenantId } = await requireActive("context:edit", data.tenantId);
  await discardDraft(tenantId);
  return { ok: true };
});

export const rateCall = createServerFn({ method: "POST" })
  .validator(z.object({ callId: z.string().uuid(), thumbsUp: z.boolean(), note: z.string().trim().max(500).optional() }))
  .handler(async ({ data }) => {
    const me = await currentUser(getRequest());
    if (!me) throw new Error("Sign in first");
    const tenantId = await findCallTenant(data.callId, tenantsWhere(me, "calls:rate"));
    if (!tenantId) throw new Error("You don't have permission to rate this call");
    await saveRating(tenantId, data.callId, me.userId, data.thumbsUp, data.note || null);
    return { ok: true };
  });

// ---- Follow-up board (I13). follow_ups:read sees all, follow_ups:read_assigned (Staff) only
// their own; follow_ups:write moves and notes. No transcript text.

export const getFollowUps = createServerFn({ method: "GET" }).handler(async () => {
  const { me, tenantId } = await requireActive();
  if (!featureOn(me, "follow_ups")) throw new Error("Follow-ups are switched off for this business");
  const all = can(me, "follow_ups:read");
  if (!all && !can(me, "follow_ups:read_assigned")) throw new Error("You don't have permission to see follow-ups in this business");
  const [cards, people] = await Promise.all([listFollowUps(tenantId, all ? undefined : me.email), assignees(tenantId)]);
  return {
    canEdit: can(me, "follow_ups:write"),
    canAssign: all && can(me, "follow_ups:write"),
    onlyMine: !all,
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
    const { me } = await requireActive();
    const tenantId = await readableCallTenant(me, data.callId);
    if (!tenantId) return [];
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
    // The call may belong to any business the user can work in (e.g. opened from a link).
    const tenantId = await readableCallTenant(me, data.callId);
    if (!tenantId || !can(me, "follow_ups:write", tenantId)) throw new Error("You don't have permission to change this follow-up");
    if (!(await featureStates(pool, tenantId)).follow_ups) throw new Error("Follow-ups are switched off for this business");
    // Staff (assigned follow-ups only) may move and note their own, not reassign them.
    if (data.assignedTo !== undefined && !can(me, "follow_ups:read", tenantId)) throw new Error("You don't have permission to reassign follow-ups");
    if (data.assignedTo) {
      const people = await assignees(tenantId);
      if (!people.some((p) => p.email === data.assignedTo)) throw new Error("Not a member of this business");
    }
    const sending = data.status === "to_call_back" ? { reason: `Sent from the inbox by ${me.email}` } : {};
    if(me.platformRole==="partner" && me.active?.tenantId!==tenantId) throw new Error("Switch to this business first");
    await updateFollowUp(tenantId, data.callId, { status: data.status, note: data.note, assignedTo: data.assignedTo, ...(data.status === "to_call_back" && data.note === undefined ? sending : {}) }, me.platformRole==="partner"?me.email:undefined);
    return { ok: true };
  });

// ---- Platform admin (I14). Every function answers "Not found" to anyone without the platform
// permission it needs, so the console does not reveal what exists.

async function requireAdmin(permission?: PlatformPermission) {
  const me = await currentUser(getRequest());
  if (!me?.isPlatformAdmin) throw new Error("Not found");
  if (permission && !canPlatform(me, permission)) throw new Error("Not found");
  return me;
}

export const stopViewingAs = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  deleteCookie(VIEW_AS_COOKIE, { path: "/" });
  return { ok: true };
});

export const getAdminOverview = createServerFn({ method: "GET" }).handler(async () => {
  const me = await requireAdmin("tenants:read");
  const rows = await overview();
  // Cost columns only with usage:read (gate D3).
  return canPlatform(me, "usage:read") ? rows : rows.map((r) => ({ ...r, cost_today: null, costPerCall: null }));
});

export const getAdminRates = createServerFn({ method: "GET" }).handler(async () => {
  const me = await requireAdmin();
  if (!canPlatform(me, "rates:manage") && !canPlatform(me, "usage:read")) throw new Error("Not found");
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
    const me = await requireAdmin("rates:manage");
    await addRate(data);
    await audit(me.email, "add_rate", null);
    return { ok: true };
  });

export const getAdminHealth = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin("health:read");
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
      planKey: z.string().trim().max(40).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const me = await requireAdmin("requests:submit");
    if ((await allTenants()).some((t) => t.id === data.id)) throw new Error("A business with that ID already exists");
    if(me.platformRole==="partner"){
      await submit(me.email,data.id,{kind:"create",input:{...data,planKey:"piloto"}});
      return {ok:true,welcomed:false,pending:true};
    }
    if(!canPlatform(me,"tenants:create")) throw new Error("Not found");
    await createBusiness(data, me.email);
    // B8: a welcome email to the new owner, in the business's language.
    const welcomed = await emailOwners(pool, data.id, "welcome", { url: portalUrl("/sign-in") }, `welcome:${data.id}`).catch(() => 0);
    await audit(me.email, "create_business", data.id);
    return { ok: true, pending:false, welcomed: welcomed > 0 };
  });

// ---- Feature switches (P4). The console page comes in P8; this is the function it will call.

export const setBusinessFeature = createServerFn({ method: "POST" })
  .validator(z.object({ tenantId: z.string().min(1), key: z.string().min(1).max(80), enabled: z.boolean(), reason: z.string().trim().max(300).optional() }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("features:manage");
    if (!(await allTenants()).some((t) => t.id === data.tenantId)) throw new Error("Not found");
    if (!(data.key in (await featureStates(pool, data.tenantId)))) throw new Error("Unknown feature");
    await setTenantFeature(pool, { tenantId: data.tenantId, key: data.key as FeatureKey, enabled: data.enabled, reason: data.reason || null, by: me.email });
    await audit(me.email, `feature_${data.enabled ? "on" : "off"}:${data.key}${data.reason ? ` (${data.reason})` : ""}`, data.tenantId);
    return { ok: true };
  });

// ---- Business setup (P7). team:manage for people, settings:edit for the business,
// numbers:manage to see numbers. Owners stay in control: only an owner can make or change an
// owner, nobody changes or removes themselves, and a business always keeps one owner.

const roleSchema = z.enum(BUSINESS_ROLES);

export const getTeam = createServerFn({ method: "GET" }).handler(async () => {
  const { me, tenantId } = await requireActive("team:manage");
  return { members: await listTeam(tenantId), me: me.email, iAmOwner: me.active!.role === "owner" };
});

export const inviteMember = createServerFn({ method: "POST" })
  .validator(z.object({ email: z.string().trim().toLowerCase().email("Enter an email address"), role: roleSchema }))
  .handler(async ({ data }) => {
    const { me, tenantId } = await requireActive("team:manage");
    if (data.role === "owner" && me.active!.role !== "owner") throw new Error("Only an owner can add another owner");
    const result = await addMember(tenantId, data.email, data.role);
    if (result === "already_member") throw new Error("That person is already on the team");
    // B8: tell them, in the business's language. One invite email per business and person.
    const info = await businessInfo(pool, tenantId);
    if (info) {
      await sendEmail(pool, {
        to: data.email,
        template: "invite",
        locale: info.locale,
        data: { business: info.name, role: ROLE_LABELS[data.role], url: portalUrl("/sign-in") },
        dedupeKey: `invite:${tenantId}`,
        tenantId,
      });
    }
    return { ok: true };
  });

async function guardMemberChange(memberId: string) {
  const { me, tenantId } = await requireActive("team:manage");
  const team = await listTeam(tenantId);
  const target = team.find((t) => t.memberId === memberId);
  if (!target) throw new Error("Not found");
  if (target.email.toLowerCase() === me.email.toLowerCase()) throw new Error("You can't change your own access. Ask another owner or admin.");
  if (target.role === "owner" && me.active!.role !== "owner") throw new Error("Only an owner can change an owner");
  return { me, tenantId, team, target };
}

export const changeMemberRole = createServerFn({ method: "POST" })
  .validator(z.object({ memberId: z.string().min(1), role: roleSchema }))
  .handler(async ({ data }) => {
    const { me, tenantId, team, target } = await guardMemberChange(data.memberId);
    if (data.role === "owner" && me.active!.role !== "owner") throw new Error("Only an owner can make someone an owner");
    if (target.role === "owner" && data.role !== "owner" && team.filter((t) => t.role === "owner").length === 1) throw new Error("A business needs at least one owner");
    await setMemberRole(tenantId, data.memberId, data.role);
    return { ok: true };
  });

export const removeTeamMember = createServerFn({ method: "POST" })
  .validator(z.object({ memberId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { tenantId, team, target } = await guardMemberChange(data.memberId);
    if (target.role === "owner" && team.filter((t) => t.role === "owner").length === 1) throw new Error("A business needs at least one owner");
    await removeMember(tenantId, data.memberId);
    return { ok: true };
  });

export const getBusinessSettings = createServerFn({ method: "GET" }).handler(async () => {
  const { me, tenantId } = await requireActive();
  if (!(["settings:edit", "numbers:manage", "tools:configure"] as const).some((p) => can(me, p))) throw new Error("You don't have permission to see this business's settings");
  const business = await getBusiness(tenantId);
  return {
    ...business,
    // B9: where the business is, and its language (null follows the country default).
    countrySuggestion: suggestCountry(business.numbers[0]?.e164, business.timezone),
    countryDefaults: await countryLocales(pool),
    canEdit: can(me, "settings:edit"),
    numbers: can(me, "numbers:manage") ? business.numbers : [],
    tools: TOOL_CATALOG.map((t) => ({ name: t.name, label: t.label, available: featureOn(me, `tools.${t.name}`) })),
  };
});

export const saveBusinessSettings = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: z.string().trim().min(2, "At least 2 characters").max(120),
      timezone: z.string().refine((tz) => Intl.supportedValuesOf("timeZone").includes(tz), "Pick a time zone from the list"),
      country: z.string().regex(/^[A-Z]{2}$/).nullable(),
      locale: z.enum(["es-MX", "en-US"]).nullable(),
    }),
  )
  .handler(async ({ data }) => {
    const { tenantId } = await requireActive("settings:edit");
    await updateBusiness(tenantId, data);
    return { ok: true };
  });

// ---- Admin console: one business (P8). tenants:read opens the page; each tab and action asks
// for its own permission, so Support can look but not change.

const tenantIdSchema = z.object({ tenantId: z.string().min(1).max(60) });

export const getConsoleBusiness = createServerFn({ method: "GET" })
  .validator(tenantIdSchema)
  .handler(async ({ data }) => {
    const me = await requireAdmin("tenants:read");
    const record = await businessRecord(data.tenantId);
    if (!record) throw new Error("Not found");
    const row = (await overview()).find((r) => r.id === data.tenantId);
    const seeCost = canPlatform(me, "usage:read");
    return {
      ...record,
      today: row ? { ...row, cost_today: seeCost ? row.cost_today : null, costPerCall: seeCost ? row.costPerCall : null } : null,
      can: {
        manageFeatures: canPlatform(me, "features:manage"),
        suspend: canPlatform(me, "tenants:suspend"),
        viewAs: canPlatform(me, "tenants:view_as"),
        usage: seeCost,
        audit: canPlatform(me, "audit:read"),
      },
    };
  });

export const getConsoleFeatures = createServerFn({ method: "GET" })
  .validator(tenantIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin("tenants:read");
    return businessFeatures(data.tenantId);
  });

export const recoverBusinessOwner = createServerFn({ method: "POST" })
  .validator(tenantIdSchema.extend({ email: z.string().trim().toLowerCase().email() }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("tenants:create");
    return assignFirstBusinessOwner(data.tenantId, data.email, me.email);
  });

export const getConsoleMembers = createServerFn({ method: "GET" })
  .validator(tenantIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin("tenants:read");
    return listTeam(data.tenantId);
  });

export const getConsoleUsage = createServerFn({ method: "GET" })
  .validator(tenantIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin("usage:read");
    return businessUsage(data.tenantId);
  });

export const getConsoleAudit = createServerFn({ method: "GET" })
  .validator(tenantIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin("audit:read");
    return businessAudit(data.tenantId);
  });

export const setBusinessSuspended = createServerFn({ method: "POST" })
  .validator(z.object({ tenantId: z.string().min(1), suspend: z.boolean(), confirmName: z.string(), reason: z.string().trim().max(300).optional() }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("tenants:suspend");
    const record = await businessRecord(data.tenantId);
    if (!record) throw new Error("Not found");
    // Typed confirmation: the business's exact name.
    if (data.confirmName.trim() !== record.name) throw new Error(`Type the business name exactly: ${record.name}`);
    if (data.suspend && !data.reason) throw new Error("Give a reason; it is kept with the suspension");
    await setSuspended(data.tenantId, data.suspend, data.reason ?? null);
    await audit(me.email, data.suspend ? `suspend: ${data.reason}` : "unsuspend", data.tenantId);
    return { ok: true };
  });

// ---- Admin console: access and audit (P9).

export const getFeatureCatalog = createServerFn({ method: "GET" }).handler(async () => {
  const me = await requireAdmin();
  if (!canPlatform(me, "features:manage") && !canPlatform(me, "features:kill_switch")) throw new Error("Not found");
  return { features: await featureCatalog(), canKill: canPlatform(me, "features:kill_switch"), canManage: canPlatform(me, "features:manage") };
});

export const getFeatureRollout = createServerFn({ method: "GET" })
  .validator(z.object({ key: z.string().min(1).max(80) }))
  .handler(async ({ data }) => {
    const me = await requireAdmin();
    if (!canPlatform(me, "features:manage") && !canPlatform(me, "features:kill_switch")) throw new Error("Not found");
    return featureRollout(data.key);
  });

export const setFeatureKillSwitch = createServerFn({ method: "POST" })
  .validator(z.object({ key: z.string().min(1).max(80), killed: z.boolean(), confirmKey: z.string(), reason: z.string().trim().max(300).optional() }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("features:kill_switch");
    if (data.confirmKey.trim() !== data.key) throw new Error(`Type the feature key exactly: ${data.key}`);
    if (data.killed && !data.reason) throw new Error("Give a reason; it is kept in the audit log");
    if (!(await setKilled(data.key, data.killed))) throw new Error("That feature can't be switched off for everyone");
    await audit(me.email, `kill_switch_${data.killed ? "on" : "off"}:${data.key}${data.reason ? ` (${data.reason})` : ""}`, null);
    return { ok: true };
  });

export const getPlatformTeam = createServerFn({ method: "GET" }).handler(async () => {
  const me = await requireAdmin("platform_team:manage");
  const rows = await platformStaffList();
  return { me: me.email.toLowerCase(), staff: rows.map((r) => ({ ...r, addedAt: r.addedAt.toISOString() })) };
});

const platformRoleSchema = z.enum(PLATFORM_ROLES);

/** Add or change a platform staff member. They also need a sign-in account; one is created if missing. */
export const savePlatformStaff = createServerFn({ method: "POST" })
  .validator(z.object({ email: z.string().trim().toLowerCase().email("Enter an email address"), role: platformRoleSchema }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("platform_team:manage");
    if (data.email === me.email.toLowerCase()) throw new Error("You can't change your own platform role. Ask another platform owner.");
    await ensureUser(data.email);
    await changeStaff(data.email, data.role, me.email);
    return { ok: true };
  });

export const removePlatformStaff = createServerFn({ method: "POST" })
  .validator(z.object({ email: z.string().trim().toLowerCase().email() }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("platform_team:manage");
    if (data.email === me.email.toLowerCase()) throw new Error("You can't remove yourself. Ask another platform owner.");
    await changeStaff(data.email, null, me.email);
    return { ok: true };
  });

export const auditFilterSchema = z.object({
  who: z.string().trim().max(200).optional().catch(undefined),
  tenantId: z.string().trim().max(60).optional().catch(undefined),
  action: z.string().trim().max(100).optional().catch(undefined),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
});

export const getAuditLog = createServerFn({ method: "GET" })
  .validator(auditFilterSchema)
  .handler(async ({ data }) => {
    await requireAdmin("audit:read");
    const [rows, businesses] = await Promise.all([auditLog({ ...data, who: data.who || undefined, action: data.action || undefined, tenantId: data.tenantId || undefined }), allTenants()]);
    return { rows, businesses };
  });

// ---- Admin console: developer tools (P10).

export const getJobs = createServerFn({ method: "GET" })
  .validator(z.object({ status: z.enum(["queued", "running", "done", "failed"]).optional().catch(undefined) }))
  .handler(async ({ data }) => {
    await requireAdmin("jobs:manage");
    return jobs(data.status);
  });

export const retryScoreJob = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.coerce.number().int().positive() }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("jobs:manage");
    const done = await retryJob(data.id);
    if (!done) throw new Error("Only a failed job can be retried");
    await audit(me.email, `retry_score_job:${data.id}`, done.tenantId);
    return { ok: true };
  });

export const getEvents = createServerFn({ method: "GET" })
  .validator(z.object({ callId: z.string().uuid().optional().catch(undefined) }))
  .handler(async ({ data }) => {
    await requireAdmin("events:read");
    const [calls, timeline] = await Promise.all([recentCalls(), data.callId ? callTimeline(data.callId) : Promise.resolve(null)]);
    return { calls, timeline };
  });

export const getConfig = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin("config:read");
  return configView();
});

export const getReplayOptions = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin("replay:run");
  const { fixtureNames } = await import("@vap/fake-realtime");
  const businesses = await Promise.all((await allTenants()).map(async (t) => ({ ...t, number: (await businessRecord(t.id))?.numbers.find((n) => n.active)?.e164 ?? null })));
  return { available: replayAvailable(), fixtures: fixtureNames(), businesses };
});

export const runReplay = createServerFn({ method: "POST" })
  .validator(z.object({ fixture: z.string().min(1).max(60), tenantId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("replay:run");
    if (!replayAvailable()) throw new Error("Replay runs only in development (or with REPLAY_ENABLED=true)");
    const record = await businessRecord(data.tenantId);
    const number = record?.numbers.find((n) => n.active)?.e164;
    if (!record || !number) throw new Error("That business has no active number");
    if (record.suspendedAt) throw new Error("That business is suspended, so its calls are refused");
    const result = await replay(data.fixture, number);
    await audit(me.email, `replay:${data.fixture}`, data.tenantId, result.callId);
    return result;
  });

// ---- Branding (P11): accent colour and logo for the active business. Needs branding:edit and
// the "branding" feature switched on by the platform. Unreadable colours are refused.

const LOGO = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;

export const getBranding = createServerFn({ method: "GET" }).handler(async () => {
  const { me, tenantId } = await requireActive("branding:edit");
  if (!featureOn(me, "branding")) throw new Error("Branding is not switched on for this business");
  const record = await withAdmin(pool, (db) => db.select({ accent: schema.tenants.accentColor, logo: schema.tenants.logoData, name: schema.tenants.name }).from(schema.tenants).where(eq(schema.tenants.id, tenantId)));
  return record[0]!;
});

export const saveBranding = createServerFn({ method: "POST" })
  .validator(
    z.object({
      accent: z.string().trim().nullable(),
      logo: z.string().max(140_000, "The logo must be 100 KB or smaller").regex(LOGO, "Use a PNG, JPEG, WebP or SVG image").nullable(),
    }),
  )
  .handler(async ({ data }) => {
    const { me, tenantId } = await requireActive("branding:edit");
    if (!featureOn(me, "branding")) throw new Error("Branding is not switched on for this business");
    if (data.accent) {
      const problem = accentProblem(data.accent);
      if (problem) throw new Error(problem);
    }
    await withAdmin(pool, (db) => db.update(schema.tenants).set({ accentColor: data.accent?.toLowerCase() || null, logoData: data.logo }).where(eq(schema.tenants.id, tenantId)));
    return { ok: true };
  });

// ---- Cost guard (billing plan B0). usage:read sees it; budget:manage changes it. Every change
// is audited.

export const getCostGuard = createServerFn({ method: "GET" }).handler(async () => {
  const me = await requireAdmin("usage:read");
  return { ...(await costGuardView()), canEdit: canPlatform(me, "budget:manage") };
});

const usd = z.coerce.number().min(0).max(100_000);
export const saveCostGuardSettings = createServerFn({ method: "POST" })
  .validator(
    z.object({
      dailyBudgetUsd: usd,
      monthlyBudgetUsd: usd,
      stopNewCallsAtBudget: z.boolean(),
      maxCallMinutes: z.coerce.number().int().min(0).max(240),
      repeatCallerLimit: z.coerce.number().int().min(0).max(1000),
      repeatCallerWindowMinutes: z.coerce.number().int().min(1).max(1440),
      businessMonthlyAlertUsd: usd,
    }),
  )
  .handler(async ({ data }) => {
    const me = await requireAdmin("budget:manage");
    await saveSettings(data, me.email);
    await audit(me.email, `cost_guard_settings: ${JSON.stringify(data)}`, null);
    return { ok: true };
  });

export const setProviderLimitCheck = createServerFn({ method: "POST" })
  .validator(z.object({ key: z.enum(PROVIDER_CHECKS), confirmed: z.boolean() }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("budget:manage");
    await setProviderCheck(data.key, data.confirmed, me.email);
    await audit(me.email, `provider_check_${data.confirmed ? "confirmed" : "cleared"}:${data.key}`, null);
    return { ok: true };
  });

export const acknowledgeCostAlert = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.coerce.number().int().positive() }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("budget:manage");
    await acknowledge(data.id, me.email);
    return { ok: true };
  });

/** This period's usage notices for a business, read under its own row-level security. */
async function periodNotices(tenantId: string, periodStart: string) {
  return withTenant(pool, tenantId, (db) =>
    db
      .select({ id: schema.usageNotices.id, kind: schema.usageNotices.kind, createdAt: schema.usageNotices.createdAt })
      .from(schema.usageNotices)
      .where(eq(schema.usageNotices.period, periodStart.slice(0, 10))),
  ).then((rows) => rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })));
}

/**
 * The bell: open cost alerts for staff who can see usage (B0), and this period's usage notices
 * for people in a business who can see its reports (B2).
 */
export const getNotifications = createServerFn({ method: "GET" }).handler(async () => {
  const me = await currentUser(getRequest());
  if (!me) return { alerts: [], usage: [] };
  const alerts = canPlatform(me, "usage:read") ? await openAlerts() : [];
  let usage: Array<{ id: number; kind: string; createdAt: string }> = [];
  if (me.active && can(me, "insights:read")) {
    const u = await usageSummary(pool, me.active.tenantId);
    if (u) usage = await periodNotices(me.active.tenantId, u.periodStart);
  }
  return { alerts, usage };
});

// ---- Usage (billing plan B2): minutes this period, never money (gate D3).

export const getUsage = createServerFn({ method: "GET" }).handler(async () => {
  const { tenantId } = await requireActive("insights:read");
  const u = await usageSummary(pool, tenantId);
  if (!u) return null;
  return { ...u, notices: await periodNotices(tenantId, u.periodStart) };
});

// ---- Plans (billing plan B1). tenants:read sees them; billing:manage changes them. Audited.

export const getPlans = createServerFn({ method: "GET" }).handler(async () => {
  const me = await requireAdmin("tenants:read");
  if(me.platformRole==="partner") throw new Error("Not found");
  const catalog = await withAdmin(pool, (db) => db.execute<{ key: string; name: string }>(sql`SELECT key, name FROM features ORDER BY key`));
  return { plans: await listPlans(), features: catalog.rows, canEdit: canPlatform(me, "billing:manage") };
});

const mxnAmount = z.string().trim().regex(/^\d{1,7}(\.\d{1,2})?$/, "An amount like 799 or 3.50");
export const savePlanFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      key: z.string().trim().regex(/^[a-z][a-z0-9_-]{1,39}$/, "Lowercase letters, numbers, - and _"),
      name: z.string().trim().min(2).max(60),
      description: z.string().trim().max(300),
      priceMxn: mxnAmount,
      includedMinutes: z.coerce.number().int().min(0).max(100_000),
      overageMxnPerMinute: mxnAmount,
      defaultExtraMinutesLimit: z.coerce.number().int().min(0).max(100_000),
      maxNumbers: z.coerce.number().int().min(0).max(100),
      maxSeats: z.coerce.number().int().min(1).max(1000),
      trialDays: z.coerce.number().int().min(0).max(90),
      trialMinutes: z.coerce.number().int().min(0).max(10_000),
      active: z.boolean(),
      public: z.boolean(),
      placeholder: z.boolean(),
      sort: z.coerce.number().int().min(0).max(1000),
      features: z.record(z.string(), z.boolean()),
    }),
  )
  .handler(async ({ data }) => {
    const me = await requireAdmin("billing:manage");
    await savePlan(data);
    await audit(me.email, `plan_saved:${data.key} ${data.priceMxn} MXN, ${data.includedMinutes} min, ${data.overageMxnPerMinute}/min`, null);
    // B7: businesses paying another price hear about it now and pay it only after 30 days.
    const noticed = await announcePriceChange(pool, data.key);
    return { ok: true, noticed };
  });

export const getBusinessPlan = createServerFn({ method: "GET" })
  .validator(tenantIdSchema)
  .handler(async ({ data }) => {
    const me = await requireAdmin("tenants:read");
    if(me.platformRole==="partner") throw new Error("Not found");
    return { subscription: await subscriptionFor(data.tenantId), usage: await usageSummary(pool, data.tenantId), canEdit: canPlatform(me, "billing:manage") };
  });

export const compBusinessPlan = createServerFn({ method: "POST" })
  .validator(z.object({ tenantId: z.string().min(1), planKey: z.string().min(1), reason: z.string().trim().min(3, "Give a reason").max(300) }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("billing:manage");
    if (!(await allTenants()).some((t) => t.id === data.tenantId)) throw new Error("Not found");
    await compPlan(data.tenantId, data.planKey, me.email);
    await audit(me.email, `plan_comped:${data.planKey} (${data.reason})`, data.tenantId);
    return { ok: true };
  });

// ---- Billing provider (billing plan B4): which provider, plans synced to it, and a check that the
// keys work and the webhook arrives. billing:manage only; syncing is audited.

function webhookUrl() {
  return process.env.BILLING_WEBHOOK_URL || `${(process.env.PORTAL_URL || "http://127.0.0.1:3300").replace(/\/$/, "")}/api/billing/webhook`;
}

export const getBillingProvider = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin("billing:manage");
  let config;
  try {
    config = billing().config;
  } catch (error) {
    return { provider: null, error: (error as Error).message, webhookUrl: webhookUrl(), synced: [] };
  }
  const provider = providerKey(config);
  const synced = await withAdmin(pool, (db) =>
    db.select().from(schema.planProviderPrices).where(eq(schema.planProviderPrices.provider, provider)),
  );
  return {
    provider,
    error: null,
    webhookUrl: webhookUrl(),
    synced: synced.map((r) => ({ planKey: r.planKey, priceId: r.priceId, amountMxn: r.amountMxn, syncedAt: r.syncedAt.toISOString() })),
  };
});

export const checkBillingProvider = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin("billing:manage");
  const { config, stripe } = billing();
  return checkProvider(stripe, config, webhookUrl());
});

export const syncBillingPlans = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireAdmin("billing:manage");
  const { config, stripe } = billing();
  const plans = await syncPlans(pool, stripe, config);
  const meter = await ensureMeter(pool, stripe, config);
  const changed = plans.filter((p) => p.action !== "unchanged" && p.action !== "skipped");
  await audit(me.email, `billing_sync:${providerKey(config)} ${changed.map((p) => `${p.planKey} ${p.action}`).join(", ") || "no changes"}${meter.created ? ", meter created" : ""}`, null);
  return { plans, meter };
});

// ---- Business billing page (billing plan B5). billing:read sees it (Owner); billing:change acts.
// Every charge is quoted first and confirmed against the same quote (no-surprise rules).

function portalBase() {
  return (process.env.PORTAL_URL || "http://127.0.0.1:3300").replace(/\/$/, "");
}

export const getBilling = createServerFn({ method: "GET" }).handler(async () => {
  const { me, tenantId } = await requireActive("billing:read");
  const { stripe } = billing();
  const [sub, allPlans, usage] = await Promise.all([
    subscriptionFor(tenantId),
    withAdmin(pool, (db) => db.select().from(schema.plans).orderBy(schema.plans.sort)),
    usageSummary(pool, tenantId),
  ]);
  if (!sub) return null;
  const current = allPlans.find((p) => p.key === sub.planKey);
  const scheduled = sub.scheduledPlanKey ? allPlans.find((p) => p.key === sub.scheduledPlanKey) : null;
  const extraMinutes = usage?.chargeableExtraMinutes ?? 0;
  const paying = ["trial", "active", "past_due"].includes(sub.status) && Boolean(sub.providerSubscriptionId);
  let invoices: Awaited<ReturnType<typeof listInvoices>> = [];
  try {
    invoices = await listInvoices(pool, stripe, tenantId);
  } catch (error) {
    console.error(`billing: invoices for ${tenantId}: ${(error as Error).message}`);
  }
  return {
    status: sub.status,
    plan: { key: sub.planKey, name: current?.name ?? sub.planKey, priceCentavos: toCentavos(sub.priceMxn), overageCentavos: toCentavos(sub.overageMxnPerMinute) },
    scheduled: scheduled ? { key: scheduled.key, name: scheduled.name, priceCentavos: toCentavos(scheduled.priceMxn), at: sub.scheduledAt } : null,
    trialEndsAt: sub.trialEndsAt,
    periodEnd: sub.currentPeriodEnd ?? usage?.periodEnd ?? null,
    cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    usage: usage ? { used: usage.usedMinutes, included: usage.includedMinutes, extra: usage.extraMinutes, chargeableExtra: extraMinutes, limit: usage.extraLimit } : null,
    // The next bill so far: the plan (or the scheduled one) plus extra minutes up to the limit.
    nextBill: paying && !sub.cancelAtPeriodEnd
      ? { at: sub.currentPeriodEnd, planCentavos: scheduled ? toCentavos(scheduled.priceMxn) : toCentavos(sub.priceMxn), extraCentavos: sub.status === "trial" ? 0 : extraMinutes * toCentavos(sub.overageMxnPerMinute) }
      : null,
    extraLimit: { value: sub.extraMinutesLimit, max: current?.defaultExtraMinutesLimit ?? sub.extraMinutesLimit },
    plans: allPlans
      .filter((p) => p.public || p.key === sub.planKey)
      .map((p) => ({ key: p.key, name: p.name, description: p.description, priceCentavos: toCentavos(p.priceMxn), includedMinutes: p.includedMinutes, overageCentavos: toCentavos(p.overageMxnPerMinute), trialDays: p.trialDays, trialMinutes: p.trialMinutes, notForSale: p.key === sub.planKey ? null : notForSale(p) })),
    invoices,
    hasBillingAccount: Boolean(sub.providerCustomerId),
    // Staff credits (B6) pay the next bill first.
    creditCentavos: sub.providerCustomerId ? await creditBalance(pool, stripe, tenantId).catch(() => 0) : 0,
    heldDays: usage?.heldDays ?? [],
    // B7: a free trial is not confirmed until the owner chooses a plan with a card.
    trialConfirmed:
      sub.status === "trial" && sub.providerSubscriptionId
        ? await stripe.subscriptions.retrieve(sub.providerSubscriptionId).then((x) => x.metadata?.confirmed === "yes").catch(() => true)
        : true,
    graceEndsAt: sub.status === "past_due" && sub.pastDueSince ? new Date(Date.parse(sub.pastDueSince) + GRACE_DAYS * 86_400_000).toISOString() : null,
    priceChange: sub.pendingPriceMxn && sub.priceChangeAt ? { amountCentavos: toCentavos(sub.pendingPriceMxn), at: sub.priceChangeAt } : null,
    canChange: can(me, "billing:change"),
  };
});

export const quotePlan = createServerFn({ method: "POST" })
  .validator(z.object({ planKey: z.string().min(1).max(40) }))
  .handler(async ({ data }) => {
    const { tenantId } = await requireActive("billing:change");
    const { config, stripe } = billing();
    return quotePlanChange(pool, stripe, config, tenantId, data.planKey);
  });

export const confirmPlan = createServerFn({ method: "POST" })
  .validator(
    z.object({
      planKey: z.string().min(1).max(40),
      expectedTodayCentavos: z.number().int().min(0),
      expectedMonthlyCentavos: z.number().int().min(0),
      prorationDate: z.number().int().positive(),
    }),
  )
  .handler(async ({ data }) => {
    const { me, tenantId } = await requireActive("billing:change");
    const { config, stripe } = billing();
    return confirmPlanChange(pool, stripe, config, {
      ...data,
      tenantId,
      email: me.email,
      successUrl: `${portalBase()}/settings/billing?checkout=done`,
      cancelUrl: `${portalBase()}/settings/billing?checkout=canceled`,
    });
  });

export const cancelPlan = createServerFn({ method: "POST" })
  .validator(z.object({ cancel: z.boolean() }))
  .handler(async ({ data }) => {
    const { tenantId } = await requireActive("billing:change");
    await setCancelAtPeriodEnd(pool, billing().stripe, tenantId, data.cancel);
    return { ok: true };
  });

export const saveExtraLimit = createServerFn({ method: "POST" })
  .validator(z.object({ limit: z.number().int().min(0).max(100_000) }))
  .handler(async ({ data }) => {
    const { me, tenantId } = await requireActive("billing:change");
    const sub = await subscriptionFor(tenantId);
    if (!sub) throw new Error("This business has no subscription");
    const [plan] = await withAdmin(pool, (db) => db.select().from(schema.plans).where(eq(schema.plans.key, sub.planKey)));
    // The owner can lower the limit, down to zero, and raise it back up to the plan's default.
    const max = plan?.defaultExtraMinutesLimit ?? sub.extraMinutesLimit;
    if (sub.status === "trial" && data.limit > 0) throw new Error("A trial never charges extra minutes");
    if (data.limit > max) throw new Error(`The most this plan allows is ${max} extra minutes a month`);
    await withAdmin(pool, (db) =>
      db.update(schema.subscriptions).set({ extraMinutesLimit: data.limit, updatedAt: new Date(), updatedBy: me.email }).where(eq(schema.subscriptions.tenantId, tenantId)),
    );
    return { ok: true };
  });

export const openBillingPortal = createServerFn({ method: "POST" }).handler(async () => {
  const { tenantId } = await requireActive("billing:change");
  return { url: await portalSession(pool, billing().stripe, tenantId, `${portalBase()}/settings/billing`) };
});

// ---- Overage, holds and corrections (billing plan B6). usage:read sees them; billing:manage acts,
// always with a reason, written to the audit log.

export const getBusinessBilling = createServerFn({ method: "GET" })
  .validator(tenantIdSchema)
  .handler(async ({ data }) => {
    const me = await requireAdmin("usage:read");
    return { ...(await reconciliation(pool, billing().stripe, data.tenantId)), canManage: canPlatform(me, "billing:manage") };
  });

export const decideUsageHold = createServerFn({ method: "POST" })
  .validator(z.object({ holdId: z.number().int().positive(), decision: z.enum(["released", "waived"]), reason: z.string().trim().min(3, "Give a reason").max(300) }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("billing:manage");
    const hold = await decideHold(pool, data.holdId, data.decision, me.email, data.reason);
    await audit(me.email, `usage_hold_${data.decision}:${hold.day} (${data.reason})`, hold.tenantId);
    return { ok: true };
  });

export const adjustBilling = createServerFn({ method: "POST" })
  .validator(
    z.object({
      tenantId: z.string().min(1),
      kind: z.enum(["credit", "refund", "discount"]),
      amountMxn: z.string().trim().regex(/^\d{1,6}(\.\d{1,2})?$/, "An amount like 150 or 99.50").optional(),
      percentOff: z.number().int().min(1).max(100).optional(),
      invoiceId: z.string().trim().max(100).optional(),
      reason: z.string().trim().min(3, "Give a reason").max(300),
    }),
  )
  .handler(async ({ data }) => {
    const me = await requireAdmin("billing:manage");
    const adj =
      data.kind === "discount"
        ? { kind: "discount" as const, percentOff: data.percentOff ?? 0 }
        : data.kind === "refund"
          ? { kind: "refund" as const, amountMxn: data.amountMxn ?? "0", invoiceId: data.invoiceId ?? "" }
          : { kind: "credit" as const, amountMxn: data.amountMxn ?? "0" };
    const ref = await applyAdjustment(pool, billing().stripe, data.tenantId, adj, data.reason, me.email);
    const what = adj.kind === "discount" ? `${adj.percentOff}%` : `${adj.amountMxn} MXN${adj.kind === "refund" ? ` on ${adj.invoiceId}` : ""}`;
    await audit(me.email, `billing_${adj.kind}:${what} ${ref} (${data.reason})`, data.tenantId);
    return { ok: true, ref };
  });

/** Assumed USD→MXN rate for the margin view; an estimate, shown on the page. */
const USD_MXN = Number(process.env.USD_MXN_RATE || 17.5);

export const getMargin = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin("usage:read");
  return { rate: USD_MXN, rows: await margin(pool, USD_MXN) };
});

// ---- Outbox (billing plan B8): every email the platform would send, until gate G4 picks a
// provider. config:read (developers and platform owners). Sign-in links are never shown.

const hideSignIn = <T extends { template: string; text: string; html?: string }>(e: T): T =>
  e.template === "sign_in_link" || e.template === "signup_verify"
    ? { ...e, text: e.text.replace(/https?:\/\/\S+/g, "[sign-in link hidden]"), ...(e.html !== undefined ? { html: e.html.replace(/href="[^"]*"/g, 'href="#"').replace(/https?:\/\/[^\s<"]+/g, "[sign-in link hidden]") } : {}) }
    : e;

export const getOutbox = createServerFn({ method: "GET" })
  .validator(z.object({ template: z.string().max(40).optional() }))
  .handler(async ({ data }) => {
    await requireAdmin("config:read");
    const rows = await withAdmin(pool, (db) =>
      db
        .select()
        .from(schema.emailOutbox)
        .where(data.template ? eq(schema.emailOutbox.template, data.template) : sql`true`)
        .orderBy(sql`${schema.emailOutbox.id} DESC`)
        .limit(200),
    );
    return rows.map((r) => hideSignIn({ id: r.id, tenantId: r.subjectTenantId, to: r.toEmail, locale: r.locale, template: r.template, subject: r.subject, text: r.text, html: r.html, status: r.status, createdAt: r.createdAt.toISOString() }));
  });

// ---- Billing dashboard (billing plan B7): the money and the businesses that need attention.

export const getBillingDashboard = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin("usage:read");
  return withAdmin(pool, async (db) => {
    const totals = await db.execute<{ mrr: string; active: number; trial: number; past_due: number; suspended: number; canceled_month: number; comped: number }>(sql`
      SELECT coalesce(sum(price_mxn) FILTER (WHERE status IN ('active', 'past_due')), 0)::text AS mrr,
             count(*) FILTER (WHERE status = 'active')::int AS active,
             count(*) FILTER (WHERE status = 'trial')::int AS trial,
             count(*) FILTER (WHERE status = 'past_due')::int AS past_due,
             count(*) FILTER (WHERE status = 'suspended')::int AS suspended,
             count(*) FILTER (WHERE status = 'canceled' AND updated_at >= date_trunc('month', now()))::int AS canceled_month,
             count(*) FILTER (WHERE status = 'comped')::int AS comped
        FROM subscriptions`);
    const rows = await db.execute<{ tenant_id: string; name: string; status: string; plan: string; trial_ends_at: string | null; past_due_since: string | null; reason: string | null; pending: string | null; price_change_at: string | null }>(sql`
      SELECT s.tenant_id, t.name, s.status, p.name AS plan, s.trial_ends_at::text, s.past_due_since::text, t.suspended_reason AS reason,
             s.pending_price_mxn::text AS pending, s.price_change_at::text
        FROM subscriptions s JOIN tenants t ON t.id = s.tenant_id JOIN plans p ON p.key = s.plan_key
       WHERE (s.status = 'trial' AND s.trial_ends_at < now() + interval '7 days')
          OR s.status = 'past_due'
          OR t.suspended_reason LIKE 'billing:%'
          OR s.pending_price_mxn IS NOT NULL
       ORDER BY t.name`);
    const iso = (v: string | null) => (v ? new Date(v).toISOString() : null);
    const list = rows.rows.map((r) => ({
      tenantId: r.tenant_id,
      name: r.name,
      status: r.status,
      plan: r.plan,
      trialEndsAt: iso(r.trial_ends_at),
      graceEndsAt: r.status === "past_due" && r.past_due_since ? new Date(Date.parse(r.past_due_since) + GRACE_DAYS * 86_400_000).toISOString() : null,
      billingSuspension: r.reason?.startsWith("billing:") ? r.reason.slice(8).trim() : null,
      priceChange: r.pending && r.price_change_at ? { amountMxn: r.pending, at: iso(r.price_change_at)! } : null,
    }));
    return {
      totals: totals.rows[0]!,
      trialsEnding: list.filter((r) => r.status === "trial" && r.trialEndsAt),
      pastDue: list.filter((r) => r.status === "past_due"),
      suspended: list.filter((r) => r.billingSuspension),
      priceChanges: list.filter((r) => r.priceChange),
    };
  });
});

// ---- Languages (billing plan B9)

export const setMyLanguage = createServerFn({ method: "POST" })
  .validator(z.object({ locale: z.enum(["es-MX", "en-US"]).nullable() }))
  .handler(async ({ data }) => {
    const me = await currentUser(getRequest());
    if (!me) throw new Error("Sign in first");
    await withAdmin(pool, (db) =>
      db
        .insert(schema.userSettings)
        .values({ userId: me.userId, locale: data.locale })
        .onConflictDoUpdate({ target: schema.userSettings.userId, set: { locale: data.locale, updatedAt: new Date() } }),
    );
    return { ok: true };
  });

export const getCountryLanguages = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin("tenants:create");
  const map = await countryLocales(pool);
  const used = await withAdmin(pool, (db) =>
    db.execute<{ country: string; n: number; own: number }>(sql`SELECT coalesce(country, '—') AS country, count(*)::int AS n, count(locale)::int AS own FROM tenants GROUP BY 1 ORDER BY 2 DESC`),
  );
  return { map, countries: used.rows };
});

export const saveCountryLanguages = createServerFn({ method: "POST" })
  .validator(z.object({ map: z.record(z.string().regex(/^[A-Z]{2}$/, "Two-letter country code, e.g. MX"), z.enum(["es-MX", "en-US"])) }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("tenants:create");
    await saveCountryLocales(pool, data.map, me.email);
    await audit(me.email, `country_languages: ${JSON.stringify(data.map)}`, null);
    return { ok: true };
  });

// ---- Onboarding (billing plan B10)

/** The business's Getting started checklist; null once it is live. */
export const getOnboarding = createServerFn({ method: "GET" }).handler(async () => {
  const { me, tenantId } = await requireActive();
  const status = await onboardingStatus(pool, tenantId);
  if (status.stage === "live") return null;
  return {
    ...status,
    // B12: the go-live checklist; "Go live" is offered only when nothing is missing.
    missing: GO_LIVE_STEPS.filter((key) => !status.steps.find((x) => x.key === key)?.done),
    canGoLive: can(me, "settings:edit"),
    canTest: can(me, "settings:edit") && readyForTest(status),
    can: {
      knowledge: me.platformRole==="partner" || can(me, "context:edit"),
      billing: can(me, "billing:change"),
      team: can(me, "team:manage"),
      numbers: can(me, "numbers:manage"),
    },
  };
});

export const setOnboardingAlone = createServerFn({ method: "POST" })
  .validator(activeBusinessInput.extend({ alone: z.boolean() }))
  .handler(async ({ data }) => {
    const { tenantId } = await requireActive("team:manage", data.tenantId);
    await setWorkingAlone(pool, tenantId, data.alone);
    return { ok: true };
  });

/** Console: every business by onboarding stage, with the ones stuck for three days or more. */
export const getOnboardingBoard = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin("tenants:read");
  const tenants = await allTenants();
  const imported = await withAdmin(pool, (db) => db.execute<{ id: string }>(sql`
    SELECT subject_tenant_id AS id FROM onboarding o
    WHERE stage = 'live' AND created_by = 'migration'
      AND NOT EXISTS (SELECT 1 FROM calls WHERE tenant_id = o.subject_tenant_id)`));
  const eligible = new Set(imported.rows.map((r) => r.id));
  const rows = await Promise.all(tenants.map(async (t) => ({ name: t.name, canStartSetup: eligible.has(t.id), ...(await onboardingStatus(pool, t.id)) })));
  return rows.sort((a, b) => Number(b.stuck) - Number(a.stuck) || a.stage.localeCompare(b.stage) || a.done - b.done);
});

// ---- Onboarding wizard (billing plan B11): one guided path from an empty business to published
// Knowledge. It edits the same Knowledge draft as the Knowledge page (saveContextDraft) and
// publishes it with publishContext, so both stay one source of truth.

export const getWizard = createServerFn({ method: "GET" }).validator(activeBusinessInput).handler(async ({ data }) => {
  const { me, tenantId } = await requireActive("context:read", data.tenantId);
  const partner=me.platformRole==="partner";
  if(!partner && !can(me,"context:edit")) throw new Error("Not found");
  const proposal=partner? await myDraft(me.email,tenantId):null;
  const versions = await listVersions(tenantId);
  const draft = versions.find((v) => v.status === "draft");
  const live = versions.find((v) => v.status === "published");
  const source = draft ?? live ?? versions[0];
  const [row] = await withAdmin(pool, (db) => db.select({ wizardStep: schema.onboarding.wizardStep }).from(schema.onboarding).where(eq(schema.onboarding.subjectTenantId, tenantId)));
  const sub = await subscriptionFor(tenantId);
  return {
    partner,
    profile: (proposal?.profile ?? source?.profile ?? null) as z.infer<typeof profileSchema> | null,
    hasDraft: Boolean(draft),
    liveVersion: live?.version ?? null,
    step: partner?0:row?.wizardStep ?? 0,
    plan: sub ? { name: sub.planName, status: sub.status } : null,
    canPublish: can(me, "context:publish"),
    canBilling: can(me, "billing:change"),
  };
});

export const setWizardStep = createServerFn({ method: "POST" })
  .validator(activeBusinessInput.extend({ step: z.number().int().min(0).max(10) }))
  .handler(async ({ data }) => {
    const { tenantId } = await requireActive("context:edit", data.tenantId);
    await withAdmin(pool, (db) => db.update(schema.onboarding).set({ wizardStep: data.step, updatedAt: new Date() }).where(eq(schema.onboarding.subjectTenantId, tenantId)));
    return { ok: true };
  });

// ---- Phone setup and go-live (billing plan B12). Gate G5 default: staff assign numbers by hand
// (no automatic purchase); the business forwards its line or publishes the new number.

const e164 = z.string().trim().regex(/^\+[1-9]\d{7,14}$/, "E.164, e.g. +529981234567");

export const enableTestCaller = createServerFn({ method: "POST" })
  .validator(activeBusinessInput.extend({ caller: e164 }))
  .handler(async ({ data }) => {
    const { me, tenantId } = await requireActive("settings:edit", data.tenantId);
    return { ok: await allowTestCaller(pool, tenantId, data.caller, me.email) };
  });

export const assignBusinessNumber = createServerFn({ method: "POST" })
  .validator(z.object({ tenantId: z.string().min(1), e164, label: z.string().trim().max(80).optional() }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("tenants:create");
    if (!(await allTenants()).some((t) => t.id === data.tenantId)) throw new Error("Not found");
    const [taken] = await withAdmin(pool, (db) => db.select().from(schema.phoneNumbers).where(eq(schema.phoneNumbers.e164, data.e164)));
    if (taken && taken.tenantId !== data.tenantId && taken.active) throw new Error("That number belongs to another business");
    const reassignedFrom = taken && taken.tenantId !== data.tenantId ? taken.tenantId : null;
    await withAdmin(pool, async (db) => {
      if (reassignedFrom) {
        await db
          .update(schema.phoneNumbers)
          .set({ tenantId: data.tenantId, active: true, label: data.label || taken!.label })
          .where(eq(schema.phoneNumbers.e164, data.e164));
        await db.insert(schema.adminAudit).values({
          adminEmail: me.email,
          action: `number_reassigned:${data.e164}`,
          subjectTenantId: data.tenantId,
          beforeValue: { tenantId: reassignedFrom, active: false },
          afterValue: { tenantId: data.tenantId, active: true },
        });
      } else if (taken) {
        await db.update(schema.phoneNumbers).set({ active: true, label: data.label || taken.label }).where(eq(schema.phoneNumbers.e164, data.e164));
        await db.insert(schema.adminAudit).values({ adminEmail: me.email, action: `number_assigned:${data.e164}`, subjectTenantId: data.tenantId });
      } else {
        await db.insert(schema.phoneNumbers).values({ e164: data.e164, tenantId: data.tenantId, label: data.label || "Assigned by the platform" });
        await db.insert(schema.adminAudit).values({ adminEmail: me.email, action: `number_assigned:${data.e164}`, subjectTenantId: data.tenantId });
      }
    });
    return { ok: true };
  });

export const setBusinessNumberActive = createServerFn({ method: "POST" })
  .validator(z.object({ tenantId: z.string().min(1), e164, active: z.boolean() }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("tenants:create");
    await withAdmin(pool, (db) =>
      db.update(schema.phoneNumbers).set({ active: data.active }).where(sql`${schema.phoneNumbers.e164} = ${data.e164} AND ${schema.phoneNumbers.tenantId} = ${data.tenantId}`),
    );
    await audit(me.email, `number_${data.active ? "on" : "off"}:${data.e164}`, data.tenantId);
    return { ok: true };
  });

/** The owner (or admin) moves the business to live; refused while a check is missing. */
export const goLiveBusiness = createServerFn({ method: "POST" }).validator(activeBusinessInput).handler(async ({ data }) => {
  const { me, tenantId } = await requireActive("settings:edit", data.tenantId);
  return goLive(pool, tenantId, me.email);
});

/** Imported businesses were marked live by migration before any onboarding checks. */
export const startImportedSetup = createServerFn({ method: "POST" })
  .validator(tenantIdSchema)
  .handler(async ({ data }) => {
    const me = await requireAdmin("tenants:create");
    return withAdmin(pool, async (db) => {
      const result = await db.execute(sql`UPDATE onboarding SET stage = 'setup', live_at = NULL, updated_at = now()
        WHERE subject_tenant_id = ${data.tenantId} AND stage = 'live' AND created_by = 'migration'
          AND NOT EXISTS (SELECT 1 FROM calls WHERE tenant_id = ${data.tenantId})
        RETURNING subject_tenant_id`);
      if (!result.rowCount) return { ok: false };
      await db.insert(schema.adminAudit).values({ adminEmail: me.email, action: "start_imported_setup", subjectTenantId: data.tenantId });
      return { ok: true };
    });
  });

export const consoleGoLive = createServerFn({ method: "POST" })
  .validator(tenantIdSchema)
  .handler(async ({ data }) => {
    const me = await requireAdmin("tenants:create");
    return goLive(pool, data.tenantId, me.email);
  });

// ---- Self-serve sign-up (billing plan B13). Public: no sign-in. Errors are reasons the page
// explains in the visitor's language, never details of other accounts.

const signupSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().regex(/^\+[1-9]\d{7,14}$/),
  country: z.string().regex(/^[A-Z]{2}$/),
  inviteCode: z.string().trim().max(60).optional(),
});

function clientIp(): string {
  const h = getRequest().headers;
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

export const getSignupOptions = createServerFn({ method: "GET" }).handler(async () => {
  const s = await signupSettings();
  return { open: s.enabled, invites: s.inviteCodes.length > 0, available: Boolean(await withAdmin(pool, trialPlan)) };
});

export const requestSignupFn = createServerFn({ method: "POST" })
  .validator(signupSchema)
  .handler(async ({ data }) => {
    try {
      await requestSignup(data, clientIp(), currentLocale());
      return { ok: true as const };
    } catch (error) {
      if (error instanceof SignupRefused) return { ok: false as const, reason: error.message };
      throw error;
    }
  });

export const completeSignupFn = createServerFn({ method: "POST" })
  .validator(z.object({ token: z.string().min(20).max(100) }))
  .handler(async ({ data }) => {
    let email: string;
    try {
      ({ email } = await completeSignup(data.token));
    } catch (error) {
      if (error instanceof SignupRefused) return { ok: false as const, reason: error.message };
      throw error;
    }
    // Sign the owner in now and send them to the onboarding wizard.
    const url = await new Promise<string>((resolve, reject) => {
      signInHandOver.set(email, resolve);
      auth.api.signInMagicLink({ body: { email, callbackURL: "/setup" }, headers: getRequest().headers }).catch(reject);
      setTimeout(() => reject(new Error("Sign-in link not created")), 10_000);
    });
    return { ok: true as const, url };
  });

export const getSignupAdmin = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin("tenants:create");
  const requests = await recentSignups();
  return { trialAvailable: Boolean(await withAdmin(pool, trialPlan)), settings: await signupSettings(), requests: requests.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), verifiedAt: r.verifiedAt?.toISOString() ?? null })) };
});

export const saveSignupAdmin = createServerFn({ method: "POST" })
  .validator(z.object({ enabled: z.boolean(), inviteCodes: z.array(z.string().trim().min(6, "Invite codes need at least 6 characters").max(60)).max(50) }))
  .handler(async ({ data }) => {
    const me = await requireAdmin("tenants:create");
    await saveSignupSettings(data, me.email);
    await audit(me.email, `signup_settings: ${data.enabled ? "open" : "invite only"}, ${data.inviteCodes.length} code(s)`, null);
    return { ok: true };
  });

// ---- Answer templates (Knowledge plan K3): the platform's library of common caller questions.

const templateSchema = z.object({
  id: z.string().uuid().optional(),
  industry: z.string().trim().regex(/^[a-z0-9_]{1,40}$/, "Lower-case letters, digits and _ only, e.g. pest_control"),
  language: z.enum(["es-MX", "en-US"]),
  question: z.string().trim().min(1, "Write the question").max(300),
  answer: z.string().trim().min(1, "Write the suggested answer").max(600),
  kind: z.string().trim().max(40).nullable(),
  sort: z.number().int().min(0).max(10000),
  active: z.boolean(),
});

export const getTemplates = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin("tenants:create");
  const { knowledgeTemplates } = schema;
  const rows = await withAdmin(pool, (db) => db.select().from(knowledgeTemplates).orderBy(knowledgeTemplates.industry, knowledgeTemplates.language, knowledgeTemplates.sort));
  return rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }));
});

export const saveTemplate = createServerFn({ method: "POST" })
  .validator(templateSchema)
  .handler(async ({ data }) => {
    const me = await requireAdmin("tenants:create");
    const { knowledgeTemplates } = schema;
    const values = { industry: data.industry, language: data.language, question: data.question, answer: data.answer, kind: data.kind || null, sort: data.sort, active: data.active, updatedBy: me.email, updatedAt: new Date() };
    await withAdmin(pool, (db) => (data.id ? db.update(knowledgeTemplates).set(values).where(eq(knowledgeTemplates.id, data.id)) : db.insert(knowledgeTemplates).values(values)));
    await audit(me.email, `template_${data.id ? "update" : "add"}: ${data.industry}/${data.language}: ${data.question}`, null);
    return { ok: true };
  });


// ---- Knowledge insights for the platform (console plan C1). Read-only; kinds and counts only.

export const getKnowledgeInsights = createServerFn({ method: "GET" })
  .validator(z.object({ days: z.union([z.literal(7), z.literal(30), z.literal(90)]) }))
  .handler(async ({ data }) => {
    await requireAdmin("tenants:read");
    const { knowledgeInsights } = await import("./insights");
    return knowledgeInsights(data.days);
  });

export const listApprovals = createServerFn({method:"GET"}).handler(async()=>{
  const me=await requireAdmin("requests:submit");
  return queue(me.email,canPlatform(me,"requests:review"));
});
export const requestActivation = createServerFn({method:"POST"}).validator(tenantIdSchema).handler(async({data})=>{
  const me=await requireAdmin("requests:submit");
  if(me.platformRole!=="partner") throw new Error("Partner required");
  await submit(me.email,data.tenantId,{kind:"activate"});
  return {ok:true};
});
export const reviewRequest = createServerFn({method:"POST"}).validator(z.object({id:z.string().uuid(),approve:z.boolean()})).handler(async({data})=>{
  const me=await requireAdmin("requests:review");
  const {created}=await decide(data.id,me.email,data.approve);
  if(created){
    const sent=await emailOwners(pool,created,"welcome",{url:portalUrl("/sign-in")},`welcome:${created}`).catch(()=>0);
    if(!sent) return "Approved. Welcome mail failed. Ask the owner to request a sign-in link.";
  }
  return data.approve?"Approved and applied":"Rejected";
});

// ---- Configurable client dashboard. Tenant-scoped via RLS; never exposes platform USD cost.

export const getDashboard = createServerFn({ method: "GET" }).handler(async () => {
  const { me, tenantId } = await requireActive("calls:read");
  const features = await featureStates(pool, tenantId);
  return loadDashboard(tenantId, { permissions: me.active!.permissions, features, userEmail: me.email });
});

const dashboardConfigSchema = z.object({
  preset: z.enum(DASHBOARD_PRESETS),
  widgets: z.array(z.enum(DASHBOARD_WIDGET_KEYS)).min(1).max(DASHBOARD_WIDGET_KEYS.length),
  focusTitle: z.string().trim().max(120).optional(),
  focusItems: z
    .array(z.object({ label: z.string().trim().min(1).max(80), detail: z.string().trim().min(1).max(220) }))
    .max(6)
    .optional(),
});

export const saveDashboardConfig = createServerFn({ method: "POST" })
  .validator(dashboardConfigSchema)
  .handler(async ({ data }) => {
    const { tenantId } = await requireActive("settings:edit");
    return saveDashboard(tenantId, data);
  });

// ---- In-app Markdown documentation: customer Help Center (`/help`) and Console Docs (`/console/docs`).

/** Fast auth check for console docs & doc comments: avoids loading all tenants, feature switches, and branding chrome on every doc click. */
async function requireConsoleDocAccess(): Promise<{
  email: string;
  name: string;
  role: PlatformRole;
  permissions: readonly PlatformPermission[];
}> {
  const session = await auth.api.getSession({ headers: getRequest().headers });
  if (!session) throw new Error("Not found");
  const email = session.user.email.toLowerCase();
  const rows = await withAdmin(pool, (db) =>
    db.select({ role: schema.platformStaff.role }).from(schema.platformStaff).where(eq(schema.platformStaff.email, email)),
  );
  const role = rows[0]?.role;
  if (!role) throw new Error("Not found");
  const permissions = PLATFORM_ROLE_PERMISSIONS[role];
  if (!permissions.includes("tenants:read")) throw new Error("Not found");
  const name = session.user.name?.trim() || email.split("@")[0] || email;
  return { email, name, role, permissions };
}

function assertConsoleDocVisible(docId: string, role: PlatformRole, permissions: readonly PlatformPermission[]): string {
  const docs = listConsoleDocs(role, permissions);
  if (!docs.some((d) => d.id === docId)) throw new Error("Not found");
  return canonicalDocKey(docId);
}

function assertConsoleDocKeyVisible(docKey: string, role: PlatformRole, permissions: readonly PlatformPermission[]): void {
  const docs = listConsoleDocs(role, permissions);
  if (!docs.some((d) => canonicalDocKey(d.id) === docKey)) throw new Error("Not found");
}

export const getHelpDocs = createServerFn({ method: "GET" }).handler(async () => {
  const { me } = await requireActive("calls:read");
  const { locale } = await languageFor(me);
  return listHelpDocs(locale);
});

export const getHelpDoc = createServerFn({ method: "GET" })
  .validator(z.object({ id: z.string().trim().min(1).max(120) }))
  .handler(async ({ data }) => {
    const { me } = await requireActive("calls:read");
    const { locale } = await languageFor(me);
    return toWireDoc(readHelpDoc(data.id, locale));
  });

/** Single-round-trip initial loader for `/help` (returns the guide list + initial active guide together). */
export const getHelpDocsBundle = createServerFn({ method: "GET" })
  .validator(z.object({ doc: z.string().trim().max(120).optional() }))
  .handler(async ({ data }) => {
    const { me } = await requireActive("calls:read");
    const { locale } = await languageFor(me);
    const docs = listHelpDocs(locale);
    const activeId = data.doc && docs.some((d) => d.id === data.doc) ? data.doc : docs[0]?.id;
    const activeDoc = activeId ? toWireDoc(readHelpDoc(activeId, locale)) : null;
    return { docs, activeId, activeDoc };
  });

export const getConsoleDocs = createServerFn({ method: "GET" }).handler(async () => {
  const { role, permissions } = await requireConsoleDocAccess();
  return listConsoleDocs(role, permissions);
});

export const getConsoleDoc = createServerFn({ method: "GET" })
  .validator(z.object({ id: z.string().trim().min(1).max(240) }))
  .handler(async ({ data }) => {
    const { role, permissions } = await requireConsoleDocAccess();
    return toWireDoc(readConsoleDoc(data.id, role, permissions));
  });

/** Single-round-trip initial loader for `/console/docs` (eliminates list → detail client waterfall). */
export const getConsoleDocsBundle = createServerFn({ method: "GET" })
  .validator(z.object({ doc: z.string().trim().max(240).optional(), language: z.enum(["en", "es"]).optional() }))
  .handler(async ({ data }) => {
    const { email, role, permissions } = await requireConsoleDocAccess();
    const docs = listConsoleDocs(role, permissions);
    const preferred = data.language ?? "en";
    const defaultDocId = docs.find((d) => d.language === preferred)?.id ?? docs[0]?.id;
    const activeId = data.doc && docs.some((d) => d.id === data.doc) ? data.doc : defaultDocId;
    const activeDoc = activeId ? toWireDoc(readConsoleDoc(activeId, role, permissions)) : null;
    const commentCounts = await listOpenDocCommentCounts(docs.map((d) => canonicalDocKey(d.id)));
    return { docs, activeId, activeDoc, commentCounts, viewer: { email, role } };
  });

export const getDocComments = createServerFn({ method: "GET" })
  .validator(z.object({ docId: z.string().trim().min(1).max(240) }))
  .handler(async ({ data }) => {
    const { email, role, permissions } = await requireConsoleDocAccess();
    const docKey = assertConsoleDocVisible(data.docId, role, permissions);
    const threads = await listDocComments(docKey);
    return { docKey, threads, viewer: { email, role } };
  });

export const createDocCommentFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      docId: z.string().trim().min(1).max(240),
      kind: z.enum(["question", "comment"]),
      sectionRef: z.string().trim().max(160).optional().nullable(),
      body: z.string().trim().min(1).max(2000),
    }),
  )
  .handler(async ({ data }) => {
    const { email, name, role, permissions } = await requireConsoleDocAccess();
    const docKey = assertConsoleDocVisible(data.docId, role, permissions);
    return createDocComment({
      docKey,
      sourceDocId: data.docId,
      kind: data.kind,
      sectionRef: data.sectionRef ?? null,
      body: data.body,
      authorEmail: email,
      authorName: name,
      authorRole: role,
    });
  });

export const replyToDocCommentFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      commentId: z.string().uuid(),
      body: z.string().trim().min(1).max(2000),
    }),
  )
  .handler(async ({ data }) => {
    const { email, name, role, permissions } = await requireConsoleDocAccess();
    const meta = await getDocCommentMeta(data.commentId);
    if (!meta) throw new Error("Not found");
    assertConsoleDocKeyVisible(meta.docKey, role, permissions);
    return addDocCommentReply({
      commentId: data.commentId,
      body: data.body,
      authorEmail: email,
      authorName: name,
      authorRole: role,
    });
  });

export const setDocCommentStatusFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      commentId: z.string().uuid(),
      status: z.enum(["open", "resolved"]),
      resolutionNote: z.string().trim().max(1000).optional().nullable(),
    }),
  )
  .handler(async ({ data }) => {
    const { email, role, permissions } = await requireConsoleDocAccess();
    const meta = await getDocCommentMeta(data.commentId);
    if (!meta) throw new Error("Not found");
    assertConsoleDocKeyVisible(meta.docKey, role, permissions);
    return setDocCommentStatus({
      commentId: data.commentId,
      status: data.status,
      resolutionNote: data.resolutionNote ?? null,
      actorEmail: email,
    });
  });

export const deleteDocCommentFn = createServerFn({ method: "POST" })
  .validator(z.object({ commentId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { email, role, permissions } = await requireConsoleDocAccess();
    const meta = await getDocCommentMeta(data.commentId);
    if (!meta) throw new Error("Not found");
    assertConsoleDocKeyVisible(meta.docKey, role, permissions);
    if (meta.authorEmail !== email && role !== "platform_owner") {
      throw new Error("Only the author or platform owner can delete this comment.");
    }
    const deleted = await deleteDocComment(data.commentId);
    return { deleted, docKey: meta.docKey };
  });

/** Signed-in user sets or updates their own password (creates the Better Auth credential row if needed). */
export const setMyPassword = createServerFn({ method: "POST" })
  .validator(z.object({ password: z.string().min(8, "Password must be at least 8 characters").max(128) }))
  .handler(async ({ data }) => {
    const me = await currentUser(getRequest());
    if (!me) throw new Error("Sign in first");
    const hash = await hashPassword(data.password);
    const client = await authPool.connect();
    try {
      await client.query("BEGIN");
      const existing = await client.query<{ id: string }>(`SELECT "id" FROM "account" WHERE "userId" = $1 AND "providerId" = 'credential'`, [me.userId]);
      if (existing.rows[0]) {
        await client.query(`UPDATE "account" SET "password" = $1, "updatedAt" = now() WHERE "id" = $2`, [hash, existing.rows[0].id]);
      } else {
        await client.query(
          `INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt") VALUES ($1, $2, 'credential', $2, $3, now(), now())`,
          [randomUUID(), me.userId, hash],
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
    return { ok: true };
  });

// ---- Agent-first screen-aware assistant (owner on by default; clients require `ai_assistant` feature switch).

export const askAssistant = createServerFn({ method: "POST" })
  .validator(
    z.object({
      messages: z.array(assistantMessageSchema).min(1).max(16),
      screen: screenContextSchema,
    }),
  )
  .handler(async ({ data }) => {
    const me = await currentUser(getRequest());
    if (!me) throw new Error("Sign in first");
    const { locale } = await languageFor(me);
    return runAssistantTurn({ me, messages: data.messages, screen: data.screen, locale });
  });

export const confirmAssistantAction = createServerFn({ method: "POST" })
  .validator(z.object({ proposal: assistantActionProposalSchema }))
  .handler(async ({ data }) => {
    const me = await currentUser(getRequest());
    if (!me) throw new Error("Sign in first");
    const { locale } = await languageFor(me);
    return executeConfirmedAction(me, data.proposal, locale);
  });
