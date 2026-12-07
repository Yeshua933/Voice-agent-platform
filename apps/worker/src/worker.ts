// Scoring worker: a long-running process that scores calls after they end.
// Wakes on NOTIFY score_jobs (the agent sends it when it queues a job) and polls every
// 30 s as a backstop. It never runs during a call, so it cannot slow the agent down.
import pg from "pg";
import { checkBudgets, checkUsageNotices, confirmAnsweredTopics, isEnabled, SCORE_JOBS_CHANNEL, connectionString, createPool, loadConfig } from "@vap/db";
import { billingConfig, detectUnusualDays, lifecycleTick, reportOverage, stripeClient } from "@vap/billing";
import { emailKnowledgeWeeks, emailPendingNotices, purgeOutbox } from "@vap/mail";
import { reviewerFromEnv } from "@vap/scoring";
import { claim, fail, finish } from "./queue.js";
import { runRetention } from "./retention.js";
import { scoreCall } from "./score-call.js";

const pool = createPool(connectionString(loadConfig(), "runtime"));
const reviewer = reviewerFromEnv();
let running = false;
let again = false;

async function drain(): Promise<void> {
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    do {
      again = false;
      for (let job = await claim(pool); job; job = await claim(pool)) {
        try {
          // Feature switch (P4): a business with scoring off gets no score; the job is closed.
          const outcome = (await isEnabled(pool, job.tenant_id, "scoring"))
            ? await scoreCall(pool, reviewer, job.tenant_id, job.call_id)
            : ({ kind: "skipped", reason: "scoring is switched off for this business" } as const);
          await finish(pool, job);
          console.info(
            outcome.kind === "scored"
              ? `Scored call ${job.call_id}: ${outcome.overall}${outcome.flags.length ? ` (flags: ${outcome.flags.join(", ")})` : ""}`
              : `Skipped call ${job.call_id}: ${outcome.reason}`,
          );
        } catch (error) {
          console.error(`Scoring call ${job.call_id} failed (attempt ${job.attempts}): ${(error as Error).message}`);
          await fail(pool, job, error as Error);
        }
      }
    } while (again);
  } catch (error) {
    console.error(`Worker loop error: ${(error as Error).message}`);
  } finally {
    running = false;
  }
}

async function listen(): Promise<void> {
  const client = new pg.Client({ connectionString: connectionString(loadConfig(), "runtime") });
  client.on("notification", () => void drain());
  client.on("error", (error) => {
    console.error(`Listener lost (${error.message}); reconnecting in 2 s`);
    client.end().catch(() => undefined);
    setTimeout(() => void listen(), 2000);
  });
  try {
    await client.connect();
    await client.query(`LISTEN ${SCORE_JOBS_CHANNEL}`);
  } catch (error) {
    console.error(`Could not listen (${(error as Error).message}); retrying in 2 s`);
    setTimeout(() => void listen(), 2000);
  }
}

// Retention: at start-up and every 6 hours (idempotent; each call is purged once).
const retention = () =>
  runRetention(pool)
    .then((r) => r.calls > 0 && console.info(`Retention: purged the content of ${r.calls} call(s)`))
    .catch((error: Error) => console.error(`Retention failed: ${error.message}`));
setInterval(() => void retention(), 6 * 60 * 60 * 1000);
void retention();

// Knowledge plan K4: answered topics that callers stopped asking about become confirmed. Hourly.
const confirmTopics = () =>
  confirmAnsweredTopics(pool)
    .then((n) => n > 0 && console.info(`Knowledge: confirmed ${n} answered topic(s)`))
    .catch((error: Error) => console.error(`Topic confirmation failed: ${error.message}`));
setInterval(() => void confirmTopics(), 60 * 60 * 1000);
void confirmTopics();

// Cost guard (billing plan B0): platform budget and per-business cost alerts, every 5 minutes.
const budgets = () =>
  Promise.all([
    checkBudgets(pool).then((n) => n > 0 && console.warn(`Cost guard: ${n} new alert(s)`)),
    // Usage (billing plan B2): each business's 80% / 100% / extra-minutes notices, once per period.
    checkUsageNotices(pool).then((n) => n > 0 && console.info(`Usage: ${n} new notice(s)`)),
  ]).catch((error: Error) => console.error(`Cost guard or usage check failed: ${error.message}`));
setInterval(() => void budgets(), 5 * 60 * 1000);
void budgets();

// Extra minutes (billing plan B6): hold unusual days, then report what may be charged so far to the
// provider's meter, never more than each business's extra-minutes limit. Every 5 minutes.
let billing: { config: ReturnType<typeof billingConfig>; stripe: ReturnType<typeof stripeClient> } | null = null;
try {
  const config = billingConfig();
  billing = { config, stripe: stripeClient(config) };
} catch (error) {
  console.error(`Billing reports off: ${(error as Error).message}`);
}
const overage = async () => {
  if (!billing) return;
  try {
    const held = await detectUnusualDays(pool);
    if (held > 0) console.warn(`Billing: held ${held} unusual day(s) for review`);
    // Lifecycle (B7): trial reminders, the end of grace periods, long-unpaid cancellations and
    // announced price changes that are now due.
    const life = await lifecycleTick(pool, billing.stripe, billing.config);
    if (life.suspended.length + life.canceled.length + life.pricesApplied.length > 0) {
      console.warn(`Billing: suspended ${life.suspended.join(", ") || "none"}; canceled ${life.canceled.join(", ") || "none"}; new prices ${life.pricesApplied.join(", ") || "none"}`);
    }
    const reports = await reportOverage(pool, billing.stripe, billing.config);
    const sent = reports.filter((r) => r.reportedNow > 0);
    if (sent.length > 0) console.info(`Billing: reported extra minutes for ${sent.map((r) => `${r.tenantId} +${r.reportedNow}`).join(", ")}`);
  } catch (error) {
    console.error(`Billing report failed: ${(error as Error).message}`);
  }
};
setInterval(() => void overage(), 5 * 60 * 1000);
void overage();

// Email (billing plan B8): usage notices to owners, cost alerts to platform owners, once each.
// Until gate G4 they stay in the outbox (console → Outbox). Outbox rows go after 30 days.
const mail = () =>
  emailPendingNotices(pool)
    .then((n) => n > 0 && console.info(`Email: ${n} new email(s) in the outbox`))
    // Knowledge plan K4: the weekly caller-question summary, once per business per week.
    .then(() => emailKnowledgeWeeks(pool))
    .then((n) => n > 0 && console.info(`Email: ${n} weekly question summary(ies)`))
    .then(() => purgeOutbox(pool))
    .catch((error: Error) => console.error(`Email job failed: ${error.message}`));
setInterval(() => void mail(), 5 * 60 * 1000);
void mail();

console.info(`Scoring worker started (reviewer: ${reviewer.model})`);
await listen();
setInterval(() => void drain(), 30_000);
await drain();
