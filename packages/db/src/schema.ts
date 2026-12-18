// Planned data model: vault notes transcript-portal.md#data-model-planned,
// call-measurement.md#data-model-additions and
// transcript-portal-ui-options.md#what-the-workflow-adds-to-the-data-model.
//
// Every table with business data has tenant_id and a row-level security policy
// (see drizzle/0001_roles_and_rls.sql). price_rates is shared across tenants.
// Users and memberships are created by Better Auth in iteration I6; until then
// user IDs are plain text columns without a foreign key.

import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  type AnyPgColumn,
  uuid,
} from "drizzle-orm/pg-core";

const money = (name: string) => numeric(name, { precision: 12, scale: 6 });
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/** abandoned = still ringing or live long after it started (agent restarted or socket lost); set by the sweeper. */
export const callStatus = pgEnum("call_status", ["ringing", "live", "ended", "failed", "abandoned"]);
export const followUpStatus = pgEnum("follow_up_status", ["none", "to_call_back", "in_progress", "done"]);
export const speaker = pgEnum("speaker", ["caller", "agent"]);
export const contextStatus = pgEnum("context_status", ["draft", "published", "archived"]);
export const costPart = pgEnum("cost_part", ["turn", "caller_transcription", "tool", "phone", "summary", "scoring"]);
export const costBasis = pgEnum("cost_basis", ["measured", "estimated", "actual"]);
export const toolStatus = pgEnum("tool_status", ["running", "ok", "error"]);
export const gapStatus = pgEnum("gap_status", ["open", "resolved", "dismissed"]);
export const jobStatus = pgEnum("job_status", ["queued", "running", "done", "failed"]);

/** One business. `id` will be the Better Auth organization ID from I6 on. */
export const tenants = pgTable("tenants", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  timezone: text("timezone").notNull().default("America/Cancun"),
  /** Days to keep call content (transcripts, tool inputs, summaries). Costs and scores are kept. */
  retentionDays: integer("retention_days").notNull().default(90),
  /** Set by the platform (P8): calls to the business's numbers are refused while suspended. */
  suspendedAt: timestamp("suspended_at", { withTimezone: true }),
  suspendedReason: text("suspended_reason"),
  /** ISO 3166 country, e.g. "MX" (B9): suggested from the phone number and time zone, set in Settings. */
  country: text("country"),
  /** The business's own portal and email language (B9), e.g. "es-MX"; null follows the country default. */
  locale: text("locale"),
  /** Branding (P11, feature "branding"): accent colour #RRGGBB, checked for contrast when saved. */
  accentColor: text("accent_color"),
  /** Small logo as a data: URL (PNG, JPEG, WebP or SVG, at most 100 KB), shown in an <img>. */
  logoData: text("logo_data"),
  /** Configurable client dashboard layout and pinned highlights (`DashboardConfig`). */
  dashboardConfig: jsonb("dashboard_config"),
  createdAt: createdAt(),
});

/** Called numbers decide the tenant of an incoming call. */
export const phoneNumbers = pgTable("phone_numbers", {
  e164: text("e164").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id),
  label: text("label"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

/** Append-only business context. Publishing makes a version live; edits create new versions. */
export const contextVersions = pgTable(
  "context_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id),
    version: integer("version").notNull(),
    status: contextStatus("status").notNull().default("draft"),
    profile: jsonb("profile").notNull(),
    instructions: text("instructions").notNull(),
    enabledTools: jsonb("enabled_tools").notNull().default(sql`'[]'::jsonb`),
    /** IDs of unanswered_questions this version answers; marked resolved when it is published. */
    resolvesGaps: jsonb("resolves_gaps").notNull().default(sql`'[]'::jsonb`),
    note: text("note"),
    createdBy: text("created_by"),
    createdAt: createdAt(),
    publishedBy: text("published_by"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("context_versions_tenant_version_uq").on(t.tenantId, t.version),
    uniqueIndex("context_versions_one_published_uq").on(t.tenantId).where(sql`${t.status} = 'published'`),
  ],
);

export const calls = pgTable(
  "calls",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id),
    openaiCallId: text("openai_call_id").notNull().unique(),
    status: callStatus("status").notNull().default("ringing"),
    calledNumber: text("called_number").notNull(),
    /** Last 4 digits only until the privacy notice is in place. */
    callerMasked: text("caller_masked"),
    contextVersionId: uuid("context_version_id").references(() => contextVersions.id),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    outcome: text("outcome"),
    topic: text("topic"),
    summary: text("summary"),
    followUp: followUpStatus("follow_up").notNull().default("none"),
    followUpNote: text("follow_up_note"),
    /** Why the call needs a person, e.g. "Unanswered question" or "Sent from the inbox by …". */
    followUpReason: text("follow_up_reason"),
    /** When the follow-up status last changed (drives "Done this week"). */
    followUpUpdatedAt: timestamp("follow_up_updated_at", { withTimezone: true }),
    assignedTo: text("assigned_to"),
    costTotalUsd: money("cost_total_usd").notNull().default("0"),
    costBasis: costBasis("cost_basis"),
    /** When the retention job deleted this call's content (transcript, tool inputs, summary). */
    contentPurgedAt: timestamp("content_purged_at", { withTimezone: true }),
  },
  (t) => [
    index("calls_tenant_started_idx").on(t.tenantId, t.startedAt),
    index("calls_tenant_follow_up_idx").on(t.tenantId, t.followUp),
  ],
);

/** The only call content stored: text, no audio. */
export const transcriptLines = pgTable(
  "transcript_lines",
  {
    callId: uuid("call_id").notNull().references(() => calls.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id").notNull().references(() => tenants.id),
    seq: integer("seq").notNull(),
    speaker: speaker("speaker").notNull(),
    /** 'transcription' for caller lines (shown as "transcribed"), 'agent' for agent lines. */
    source: text("source").notNull(),
    text: text("text").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.callId, t.seq] })],
);

/** Non-text events for debugging, without raw payloads. */
export const callEvents = pgTable(
  "call_events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    callId: uuid("call_id").notNull().references(() => calls.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id").notNull().references(() => tenants.id),
    type: text("type").notNull(),
    data: jsonb("data").notNull().default(sql`'{}'::jsonb`),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("call_events_call_idx").on(t.callId)],
);

/** Shared price table, editable by the platform admin only. */
export const priceRates = pgTable(
  "price_rates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    sku: text("sku").notNull(),
    /** What one price unit is, e.g. '1M tokens', 'minute', 'month'. */
    unit: text("unit").notNull(),
    usdPerUnit: money("usd_per_unit").notNull(),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    sourceUrl: text("source_url"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("price_rates_sku_from_uq").on(t.provider, t.sku, t.effectiveFrom)],
);

export const costLines = pgTable(
  "cost_lines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    callId: uuid("call_id").notNull().references(() => calls.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id").notNull().references(() => tenants.id),
    /** Transcript seq this cost sits next to; null for whole-call lines such as phone. */
    seq: integer("seq"),
    part: costPart("part").notNull(),
    provider: text("provider").notNull(),
    /** Raw quantities from the usage event, e.g. {"audio_input_tokens": 812}. */
    quantities: jsonb("quantities").notNull(),
    rateId: uuid("rate_id").references(() => priceRates.id),
    costUsd: money("cost_usd").notNull(),
    basis: costBasis("basis").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("cost_lines_call_idx").on(t.callId)],
);

export const toolCalls = pgTable(
  "tool_calls",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    callId: uuid("call_id").notNull().references(() => calls.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id").notNull().references(() => tenants.id),
    seq: integer("seq").notNull(),
    name: text("name").notNull(),
    argumentsMasked: jsonb("arguments_masked").notNull().default(sql`'{}'::jsonb`),
    status: toolStatus("status").notNull().default("running"),
    durationMs: integer("duration_ms"),
    resultSummary: text("result_summary"),
    costUsd: money("cost_usd").notNull().default("0"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tool_calls_call_idx").on(t.callId)],
);

export const callScores = pgTable(
  "call_scores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    callId: uuid("call_id").notNull().references(() => calls.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id").notNull().references(() => tenants.id),
    overall: integer("overall").notNull(),
    criteria: jsonb("criteria").notNull(),
    flags: jsonb("flags").notNull().default(sql`'[]'::jsonb`),
    rubricVersion: text("rubric_version").notNull(),
    model: text("model").notNull(),
    reviewCostUsd: money("review_cost_usd").notNull().default("0"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("call_scores_call_idx").on(t.callId),
    // One score per call and rubric version: re-running a job replaces it instead of adding one.
    uniqueIndex("call_scores_call_rubric_uq").on(t.callId, t.rubricVersion),
  ],
);

export const callRatings = pgTable(
  "call_ratings",
  {
    callId: uuid("call_id").notNull().references(() => calls.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id").notNull().references(() => tenants.id),
    userId: text("user_id").notNull(),
    thumbsUp: boolean("thumbs_up").notNull(),
    note: text("note"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.callId, t.userId] })],
);

/**
 * Caller-question topics (Knowledge plan K2): unanswered questions grouped by what they ask, with a
 * life cycle. new → answered (a published version answers it) → confirmed (K4: callers stop asking);
 * answered or confirmed → reopened when callers ask again; dismissed (with a reason) ↔ new.
 */
export const topicStatus = pgEnum("topic_status", ["new", "answered", "confirmed", "reopened", "dismissed"]);

export const knowledgeTopics = pgTable(
  "knowledge_topics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id),
    /** What groups questions: a category ("price", "hours", …) or the normalised question text. */
    key: text("key").notNull(),
    /** A known category, shown in the portal's language; null for a topic named by its question. */
    kind: text("kind"),
    /** The name shown; the owner may rename it. */
    label: text("label").notNull(),
    status: topicStatus("status").notNull().default("new"),
    dismissReason: text("dismiss_reason"),
    answeredByVersionId: uuid("answered_by_version_id").references(() => contextVersions.id),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    updatedBy: text("updated_by"),
    /** Set when the owner merged this topic into another; its questions and future ones go there. */
    mergedIntoId: uuid("merged_into_id").references((): AnyPgColumn => knowledgeTopics.id),
  },
  (t) => [uniqueIndex("knowledge_topics_tenant_key_idx").on(t.tenantId, t.key), index("knowledge_topics_tenant_status_idx").on(t.tenantId, t.status)],
);

/**
 * Answer templates (Knowledge plan K3): common caller questions per industry and language, managed
 * by the platform. A business adds them to its Answers; text in [brackets] must be replaced first.
 */
export const knowledgeTemplates = pgTable(
  "knowledge_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    industry: text("industry").notNull(),
    language: text("language").notNull(),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    /** The caller-question kind it covers (see TOPIC_KINDS), when it matches one. */
    kind: text("kind"),
    sort: integer("sort").notNull().default(100),
    active: boolean("active").notNull().default(true),
    updatedBy: text("updated_by").notNull().default("seed"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("knowledge_templates_industry_idx").on(t.industry, t.language)],
);

/** Gaps list: questions the agent could not answer. */
export const unansweredQuestions = pgTable(
  "unanswered_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id),
    callId: uuid("call_id").references(() => calls.id, { onDelete: "set null" }),
    transcriptSeq: integer("transcript_seq"),
    question: text("question").notNull(),
    status: gapStatus("status").notNull().default("open"),
    resolvedByVersionId: uuid("resolved_by_version_id").references(() => contextVersions.id),
    /** Its topic (K2); set by the worker, or later for questions saved before topics existed. */
    topicId: uuid("topic_id").references(() => knowledgeTopics.id, { onDelete: "set null" }),
    /** What found it, e.g. the reviewer's model ("fake-reviewer-v1"), and that detector's version. */
    detector: text("detector"),
    detectorVersion: text("detector_version"),
    createdAt: createdAt(),
  },
  (t) => [index("unanswered_questions_tenant_status_idx").on(t.tenantId, t.status), index("unanswered_questions_topic_idx").on(t.topicId)],
);

/**
 * After-call scoring queue. The agent queues a job when a call ends; the worker claims jobs
 * with FOR UPDATE SKIP LOCKED, so several workers never take the same one.
 */
export const scoreJobs = pgTable(
  "score_jobs",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    callId: uuid("call_id").notNull().references(() => calls.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id").notNull().references(() => tenants.id),
    status: jobStatus("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    runAfter: timestamp("run_after", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    // At most one waiting or running job per call.
    uniqueIndex("score_jobs_open_call_uq").on(t.callId).where(sql`${t.status} IN ('queued', 'running')`),
    index("score_jobs_ready_idx").on(t.status, t.runAfter),
  ],
);

// Platform-only. A proposed new business has no tenant row yet.
export const partnerRequests = pgTable("partner_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  business: text("business").notNull(),
  requester: text("requester").notNull(),
  kind: text("kind").notNull(),
  baseline: jsonb("baseline").notNull(),
  proposal: jsonb("proposal").notNull(),
  status: text("status").notNull().default("pending"),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  reviewer: text("reviewer"),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
}, (t) => [uniqueIndex("partner_one_pending").on(t.business,t.kind,t.requester).where(sql`status = 'pending'`)]);

/**
 * Platform admin audit log: every "view as admin" and every call opened by an admin, because
 * it means reading a customer's data. Admin-only (not a tenant table): the column is named
 * subject_tenant_id, the business that was looked at.
 */
export const adminAudit = pgTable(
  "admin_audit",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    beforeValue: jsonb("before_value"),
    afterValue: jsonb("after_value"),
    adminEmail: text("admin_email").notNull(),
    action: text("action").notNull(),
    subjectTenantId: text("subject_tenant_id").references(() => tenants.id),
    callId: uuid("call_id").references(() => calls.id, { onDelete: "set null" }),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("admin_audit_at_idx").on(t.at)],
);

/**
 * Platform staff and their platform role (P3). Not a tenant table: only vap_admin reads it.
 * Email is stored lowercase. Only an explicit staff row grants platform access.
 */
export const platformRole = pgEnum("platform_role", ["platform_owner", "developer", "support", "billing", "partner"]);

export const platformStaff = pgTable("platform_staff", {
  email: text("email").primaryKey(),
  role: platformRole("role").notNull(),
  addedBy: text("added_by").notNull(),
  addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Feature switches (P4). The catalog is platform-wide; `killed` turns a feature off for every
 * business at once. A business's own setting (tenant_features) wins over the default.
 * Decision order: killed → off; else the business's setting; else default_enabled.
 */
export const featureStage = pgEnum("feature_stage", ["alpha", "beta", "ready"]);

export const features = pgTable("features", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  stage: featureStage("stage").notNull().default("ready"),
  defaultEnabled: boolean("default_enabled").notNull(),
  /** May the platform-wide kill switch be used? False for features that protect privacy. */
  killable: boolean("killable").notNull().default(true),
  killed: boolean("killed").notNull().default(false),
});

export const tenantFeatures = pgTable(
  "tenant_features",
  {
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id),
    key: text("key")
      .notNull()
      .references(() => features.key),
    enabled: boolean("enabled").notNull(),
    settings: jsonb("settings").notNull().default({}),
    reason: text("reason"),
    updatedBy: text("updated_by").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.key] })],
);

/**
 * Platform-wide settings (B0 cost guard, later billing defaults): one JSON value per key, changed
 * from the console and audited. Not a tenant table; the agent and worker read it.
 */
export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Cost alerts (B0): raised once per kind, scope and period at each threshold, e.g. the platform's
 * spend for 2026-12-04 passing 80% of the daily budget. Acknowledged from the console.
 */
export const costAlerts = pgTable(
  "cost_alerts",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    kind: text("kind").notNull(),
    /** Business ID, or "platform". */
    scope: text("scope").notNull(),
    /** Day (YYYY-MM-DD) or month (YYYY-MM) the alert is about. */
    period: text("period").notNull(),
    thresholdPct: integer("threshold_pct").notNull(),
    spentUsd: money("spent_usd").notNull(),
    limitUsd: money("limit_usd").notNull(),
    createdAt: createdAt(),
    acknowledgedBy: text("acknowledged_by"),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("cost_alerts_once_uq").on(t.kind, t.scope, t.period, t.thresholdPct)],
);

/**
 * What the cost guard did (B0): calls ended at the maximum length, calls refused because one
 * number called too often or the budget stop was on. Never stores a phone number.
 */
export const guardEvents = pgTable(
  "guard_events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    kind: text("kind").notNull(),
    /** The business concerned (named like admin_audit's: this is a platform table, not a tenant table). */
    subjectTenantId: text("subject_tenant_id").references(() => tenants.id),
    openaiCallId: text("openai_call_id"),
    detail: jsonb("detail").notNull().default({}),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("guard_events_at_idx").on(t.at)],
);

/**
 * Plans (billing plan B1): data, not code. Prices are MXN per month with tax included. A business's
 * subscription keeps a copy of the price it signed up at, so changing a plan's price here never
 * changes what an existing business pays; that needs 30 days' notice (B7).
 */
const mxn = (name: string) => numeric(name, { precision: 12, scale: 2 });

export const plans = pgTable("plans", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  priceMxn: mxn("price_mxn").notNull(),
  includedMinutes: integer("included_minutes").notNull(),
  overageMxnPerMinute: mxn("overage_mxn_per_minute").notNull(),
  /** Default monthly limit on extra minutes (gate G7); each owner can lower it. */
  defaultExtraMinutesLimit: integer("default_extra_minutes_limit").notNull(),
  maxNumbers: integer("max_numbers").notNull().default(1),
  maxSeats: integer("max_seats").notNull().default(5),
  trialDays: integer("trial_days").notNull().default(0),
  trialMinutes: integer("trial_minutes").notNull().default(0),
  /** Offered to new businesses. Inactive plans keep their businesses. */
  active: boolean("active").notNull().default(true),
  /** Shown on sign-up and the Billing page; private plans are assigned by staff (pilots, deals). */
  public: boolean("public").notNull().default(false),
  /** Placeholder prices (gate G1 open): the portal labels the plan "not for sale". */
  placeholder: boolean("placeholder").notNull().default(false),
  sort: integer("sort").notNull().default(0),
  createdAt: createdAt(),
});

/** Which features a plan turns on (or explicitly off). Missing rows fall back to the catalog default. */
export const planFeatures = pgTable(
  "plan_features",
  {
    planKey: text("plan_key")
      .notNull()
      .references(() => plans.key),
    featureKey: text("feature_key")
      .notNull()
      .references(() => features.key),
    enabled: boolean("enabled").notNull(),
  },
  (t) => [primaryKey({ columns: [t.planKey, t.featureKey] })],
);

export const subscriptionStatus = pgEnum("subscription_status", ["onboarding", "trial", "active", "past_due", "suspended", "canceled", "comped"]);

/**
 * Each plan's product and monthly price at the billing provider (billing plan B4), one row per
 * provider ("fake", "stripe_test", "stripe_live"), because their IDs differ. Provider prices
 * cannot change, so a new plan price makes a new provider price; the old one is archived.
 */
export const planProviderPrices = pgTable(
  "plan_provider_prices",
  {
    planKey: text("plan_key")
      .notNull()
      .references(() => plans.key),
    provider: text("provider").notNull(),
    productId: text("product_id").notNull(),
    priceId: text("price_id").notNull(),
    /** The plan price this provider price charges; differs from plans.price_mxn until re-synced. */
    amountMxn: mxn("amount_mxn").notNull(),
    /** The metered price for extra minutes (B6), tied to the extra-minutes meter. */
    overagePriceId: text("overage_price_id"),
    overageAmountMxn: mxn("overage_amount_mxn"),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.planKey, t.provider] })],
);

/** One subscription per business. State changes come only from the provider's signed webhooks (B3) or staff. */
export const subscriptions = pgTable("subscriptions", {
  tenantId: text("tenant_id")
    .primaryKey()
    .references(() => tenants.id),
  planKey: text("plan_key")
    .notNull()
    .references(() => plans.key),
  status: subscriptionStatus("status").notNull(),
  /** Copied from the plan when the business subscribed (or accepted a price change). */
  priceMxn: mxn("price_mxn").notNull(),
  overageMxnPerMinute: mxn("overage_mxn_per_minute").notNull(),
  includedMinutes: integer("included_minutes").notNull(),
  /** The owner's monthly limit on extra minutes; 0 means no extra minutes are ever charged. */
  extraMinutesLimit: integer("extra_minutes_limit").notNull(),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  currentPeriodStart: timestamp("current_period_start", { withTimezone: true }),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  provider: text("provider").notNull().default("none"),
  providerCustomerId: text("provider_customer_id"),
  providerSubscriptionId: text("provider_subscription_id"),
  /** The owner asked to cancel; it ends at the period end with no further charge. */
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  /** When the provider's latest applied event was created, so an older event that arrives late is ignored. */
  providerEventAt: timestamp("provider_event_at", { withTimezone: true }),
  /** A downgrade the owner chose (B5): it takes effect at the end of the paid month, never before. */
  scheduledPlanKey: text("scheduled_plan_key").references(() => plans.key),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  /** First failed payment of the current run of failures (B7): the grace period counts from here. */
  pastDueSince: timestamp("past_due_since", { withTimezone: true }),
  /** A plan price change announced to this business (B7): it applies at price_change_at, 30 days after the notice. */
  pendingPriceMxn: mxn("pending_price_mxn"),
  priceChangeAt: timestamp("price_change_at", { withTimezone: true }),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: createdAt(),
});

/**
 * Usage notices (billing plan B2): raised once per business, billing period and kind, e.g. 80% of
 * the included minutes used. Shown in the business's portal; emailed once B8 exists.
 */
export const usageNotices = pgTable(
  "usage_notices",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id),
    /** Start of the billing period (YYYY-MM-DD) the notice is about. */
    period: text("period").notNull(),
    /** included_80, included_100 or extra_80. */
    kind: text("kind").notNull(),
    usedMinutes: integer("used_minutes").notNull(),
    includedMinutes: integer("included_minutes").notNull(),
    extraLimit: integer("extra_limit").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("usage_notices_once_uq").on(t.tenantId, t.period, t.kind)],
);

/**
 * Every webhook from the billing provider (B3), kept once by its event ID. A replayed event is
 * recognised and changes nothing; one that failed to apply is retried when it arrives again.
 * Platform table (the column naming the business is subject_tenant_id).
 */
export const billingEvents = pgTable(
  "billing_events",
  {
    id: text("id").primaryKey(),
    provider: text("provider").notNull(),
    type: text("type").notNull(),
    subjectTenantId: text("subject_tenant_id").references(() => tenants.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    /** What applying it did ("applied", "ignored: older than the last event", …) or the error. */
    outcome: text("outcome"),
    payload: jsonb("payload").notNull(),
  },
  (t) => [index("billing_events_received_idx").on(t.receivedAt)],
);

/**
 * Extra minutes reported to the provider's meter (billing plan B6). Each report is the difference
 * between what may be charged now and what was already reported this period, so the total never
 * passes the business's extra-minutes limit. The identifier makes a retried report a no-op.
 */
export const usageReports = pgTable(
  "usage_reports",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    subjectTenantId: text("subject_tenant_id")
      .notNull()
      .references(() => tenants.id),
    /** Start of the billing period (YYYY-MM-DD). */
    period: date("period").notNull(),
    minutes: integer("minutes").notNull(),
    /** Chargeable extra minutes in total after this report. */
    totalAfter: integer("total_after").notNull(),
    identifier: text("identifier").notNull(),
    provider: text("provider").notNull(),
    reportedAt: timestamp("reported_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("usage_reports_identifier_idx").on(t.identifier), index("usage_reports_tenant_period_idx").on(t.subjectTenantId, t.period)],
);

export const usageHoldStatus = pgEnum("usage_hold_status", ["held", "released", "waived"]);

/**
 * A day with unusual usage (B6), for example a loop of spam calls: its minutes are not charged
 * until staff release them; waived minutes are never charged. The owner is told.
 */
export const usageHolds = pgTable(
  "usage_holds",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    subjectTenantId: text("subject_tenant_id")
      .notNull()
      .references(() => tenants.id),
    /** The day, in the business's time zone (YYYY-MM-DD). */
    day: date("day").notNull(),
    /** Minutes that day when it was held, and the usual daily minutes it was compared with. */
    minutes: integer("minutes").notNull(),
    usualMinutes: integer("usual_minutes").notNull(),
    status: usageHoldStatus("status").notNull().default("held"),
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("usage_holds_tenant_day_idx").on(t.subjectTenantId, t.day)],
);

export const billingAdjustmentKind = pgEnum("billing_adjustment_kind", ["credit", "refund", "discount"]);

/**
 * Staff corrections (B6): a credit on the next bill, a refund of a paid invoice, or a one-time
 * discount. Always with a reason, by a named person, and mirrored at the provider.
 */
export const billingAdjustments = pgTable("billing_adjustments", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  subjectTenantId: text("subject_tenant_id")
    .notNull()
    .references(() => tenants.id),
  kind: billingAdjustmentKind("kind").notNull(),
  amountMxn: mxn("amount_mxn"),
  percentOff: integer("percent_off"),
  invoiceId: text("invoice_id"),
  reason: text("reason").notNull(),
  providerRef: text("provider_ref"),
  createdBy: text("created_by").notNull(),
  createdAt: createdAt(),
});

/**
 * Every email the platform sends (billing plan B8). Until gate G4 (an email provider) is set,
 * emails stop here and are read in the console's Outbox. The dedupe key makes a repeated event
 * send one email only. Rows are deleted after 30 days.
 */
export const emailOutbox = pgTable(
  "email_outbox",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    subjectTenantId: text("subject_tenant_id").references(() => tenants.id),
    toEmail: text("to_email").notNull(),
    locale: text("locale").notNull(),
    template: text("template").notNull(),
    subject: text("subject").notNull(),
    text: text("text").notNull(),
    html: text("html").notNull(),
    /** "outbox" (kept here, not sent), "sent", or "failed". */
    status: text("status").notNull(),
    provider: text("provider").notNull(),
    providerId: text("provider_id"),
    error: text("error"),
    dedupeKey: text("dedupe_key").notNull(),
    createdAt: createdAt(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("email_outbox_dedupe_idx").on(t.dedupeKey, t.toEmail), index("email_outbox_created_idx").on(t.createdAt)],
);

/**
 * A person's own portal language (billing plan B9), keyed by their sign-in user ID. It wins over
 * their business's language. Not tenant data: one row per person across all their businesses.
 */
export const userSettings = pgTable("user_settings", {
  userId: text("user_id").primaryKey(),
  locale: text("locale"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * A business's onboarding (billing plan B10): its stage, and when each step was first seen done
 * and by whom. Whether a step is done is read from the business's own data (published Knowledge,
 * numbers, calls, plan, team); this record keeps the history and the owner's "working alone".
 */
export const onboarding = pgTable("onboarding", {
  subjectTenantId: text("subject_tenant_id")
    .primaryKey()
    .references(() => tenants.id),
  /** "setup" until the go-live checklist passes (B12), then "live". */
  stage: text("stage").notNull().default("setup"),
  /** Step key → { at, by }: when each step was first seen done. */
  steps: jsonb("steps").notNull().default(sql`'{}'::jsonb`),
  /** The owner confirmed they handle follow-ups alone (instead of adding a teammate). */
  workingAlone: boolean("working_alone").notNull().default(false),
  /** The onboarding wizard step the business reached (B11), so it resumes where it stopped. */
  wizardStep: integer("wizard_step").notNull().default(0),
  createdBy: text("created_by").notNull(),
  createdAt: createdAt(),
  /** When the last step changed, to find businesses stuck for days. */
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  liveAt: timestamp("live_at", { withTimezone: true }),
});

/**
 * Self-serve sign-up requests (billing plan B13). The verification token and the requester's IP
 * address are stored only as hashes. A verified request creates the business; the email domain
 * and phone are kept to allow one trial per domain and per phone number.
 */
export const signupRequests = pgTable(
  "signup_requests",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    email: text("email").notNull(),
    emailDomain: text("email_domain").notNull(),
    phone: text("phone").notNull(),
    businessName: text("business_name").notNull(),
    country: text("country").notNull(),
    locale: text("locale").notNull(),
    ipHash: text("ip_hash").notNull(),
    tokenHash: text("token_hash").notNull(),
    createdAt: createdAt(),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    subjectTenantId: text("subject_tenant_id").references(() => tenants.id),
  },
  (t) => [uniqueIndex("signup_requests_token_idx").on(t.tokenHash), index("signup_requests_email_idx").on(t.email), index("signup_requests_ip_idx").on(t.ipHash, t.createdAt)],
);

/**
 * Threaded comments and open questions on `/console/docs` documents. Keyed by canonical logical
 * `doc_key` (stripping `.es.md` / `.en.md` / `.md`) so EN and ES pairs share one discussion thread.
 * Platform-level table (not tenant data); visibility is enforced by console doc RBAC.
 */
export const docComments = pgTable(
  "doc_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    docKey: text("doc_key").notNull(),
    sourceDocId: text("source_doc_id").notNull(),
    /** "question" or "comment". */
    kind: text("kind").notNull().default("comment"),
    sectionRef: text("section_ref"),
    body: text("body").notNull(),
    authorEmail: text("author_email").notNull(),
    authorName: text("author_name").notNull(),
    authorRole: text("author_role").notNull(),
    /** "open" or "resolved". */
    status: text("status").notNull().default("open"),
    resolutionNote: text("resolution_note"),
    resolvedBy: text("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("doc_comments_key_status_idx").on(t.docKey, t.status, t.createdAt),
    index("doc_comments_status_idx").on(t.status, t.createdAt),
  ],
);

/** Replies nested under a `doc_comments` thread. */
export const docCommentReplies = pgTable(
  "doc_comment_replies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    commentId: uuid("comment_id")
      .notNull()
      .references(() => docComments.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    authorEmail: text("author_email").notNull(),
    authorName: text("author_name").notNull(),
    authorRole: text("author_role").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("doc_comment_replies_comment_idx").on(t.commentId, t.createdAt)],
);
