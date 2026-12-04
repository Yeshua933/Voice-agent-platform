// Plans at the billing provider (billing plan B4): each plan that can be sold gets a product and a
// monthly price, and the platform gets one meter for extra minutes (charged from B6). Provider
// prices cannot be edited, so a changed plan price makes a new price and archives the old one;
// businesses already subscribed keep the price they agreed to.

import { and, eq } from "drizzle-orm";
import type pg from "pg";
import { schema, withAdmin, type Db } from "@vap/db";
import { toCentavos } from "./money.js";
import type { BillingConfig, Stripe } from "./provider.js";

const { planProviderPrices, plans, platformSettings } = schema;

export const EXTRA_MINUTES_EVENT = "vap_extra_minutes";

/** Which provider account the IDs belong to: the fake, Stripe test mode or Stripe live mode. */
export function providerKey(config: BillingConfig): "fake" | "stripe_test" | "stripe_live" {
  if (config.provider === "fake") return "fake";
  return config.secretKey.startsWith("sk_live_") || config.secretKey.startsWith("rk_live_") ? "stripe_live" : "stripe_test";
}

export interface PlanSync {
  planKey: string;
  action: "created" | "new_price" | "renamed" | "unchanged" | "skipped";
  reason?: string;
  priceId?: string;
  overagePriceId?: string;
}

type Plan = typeof plans.$inferSelect;

/** Why a plan cannot be sold, or null when it can. */
export function notForSale(plan: Plan): string | null {
  if (!plan.active) return "inactive";
  // Gate G1: placeholder prices are never put on sale.
  if (plan.placeholder) return "placeholder prices (G1)";
  if (toCentavos(plan.priceMxn) <= 0) return "free plan, assigned by staff";
  return null;
}

async function syncOne(db: Db, stripe: Stripe, provider: string, plan: Plan, meterId: string): Promise<PlanSync> {
  const reason = notForSale(plan);
  if (reason) return { planKey: plan.key, action: "skipped", reason };
  const where = and(eq(planProviderPrices.planKey, plan.key), eq(planProviderPrices.provider, provider));
  let [row] = await db.select().from(planProviderPrices).where(where);
  const newPrice = (product: string) =>
    stripe.prices.create({
      product,
      currency: "mxn",
      unit_amount: toCentavos(plan.priceMxn),
      recurring: { interval: "month" },
      // Plan prices include IVA (gate G2 default): what the business sees is what it pays.
      tax_behavior: "inclusive",
      metadata: { plan_key: plan.key },
    });

  let action: PlanSync["action"] = "unchanged";
  if (!row) {
    const product = await stripe.products.create({ name: plan.name, metadata: { plan_key: plan.key } });
    const price = await newPrice(product.id);
    [row] = await db.insert(planProviderPrices).values({ planKey: plan.key, provider, productId: product.id, priceId: price.id, amountMxn: plan.priceMxn }).returning();
    action = "created";
  } else if (toCentavos(row.amountMxn) !== toCentavos(plan.priceMxn)) {
    const price = await newPrice(row.productId);
    await stripe.prices.update(row.priceId, { active: false });
    [row] = await db.update(planProviderPrices).set({ priceId: price.id, amountMxn: plan.priceMxn, syncedAt: new Date() }).where(where).returning();
    action = "new_price";
  } else {
    const product = await stripe.products.retrieve(row.productId);
    if (product.name !== plan.name) {
      await stripe.products.update(row.productId, { name: plan.name });
      action = "renamed";
    }
  }
  row = row!;

  // Extra minutes (B6): a metered price on the same product, billed from the meter at month end.
  const overage = toCentavos(plan.overageMxnPerMinute);
  if (overage > 0 && (!row.overagePriceId || toCentavos(row.overageAmountMxn ?? "0") !== overage)) {
    const metered = await stripe.prices.create({
      product: row.productId,
      currency: "mxn",
      unit_amount: overage,
      recurring: { interval: "month", usage_type: "metered", meter: meterId },
      tax_behavior: "inclusive",
      nickname: "Extra minutes",
      metadata: { plan_key: plan.key, kind: "extra_minutes" },
    });
    if (row.overagePriceId) await stripe.prices.update(row.overagePriceId, { active: false });
    [row] = await db.update(planProviderPrices).set({ overagePriceId: metered.id, overageAmountMxn: plan.overageMxnPerMinute, syncedAt: new Date() }).where(where).returning();
    if (action === "unchanged") action = "new_price";
  }
  return { planKey: plan.key, action, priceId: row!.priceId, overagePriceId: row!.overagePriceId ?? undefined };
}

/** Sync every plan (or one) to the provider. Safe to run again: unchanged plans make no calls that create anything. */
export async function syncPlans(pool: pg.Pool, stripe: Stripe, config: BillingConfig, onlyPlanKey?: string): Promise<PlanSync[]> {
  const provider = providerKey(config);
  const meter = await ensureMeter(pool, stripe, config);
  return withAdmin(pool, async (db) => {
    const rows = onlyPlanKey ? await db.select().from(plans).where(eq(plans.key, onlyPlanKey)) : await db.select().from(plans);
    const out: PlanSync[] = [];
    for (const plan of rows) out.push(await syncOne(db, stripe, provider, plan, meter.id));
    return out;
  });
}

/** The provider prices a subscription to this plan uses (monthly, and extra minutes when the plan has them). */
export async function pricesFor(pool: pg.Pool, stripe: Stripe, config: BillingConfig, planKey: string): Promise<{ priceId: string; overagePriceId: string | null }> {
  const [result] = await syncPlans(pool, stripe, config, planKey);
  if (!result) throw new Error(`Plan ${planKey} does not exist`);
  if (!result.priceId) throw new Error(`Plan ${planKey} is not for sale: ${result.reason}`);
  return { priceId: result.priceId, overagePriceId: result.overagePriceId ?? null };
}

/** The provider's monthly price for this plan, syncing the plan first when needed. */
export async function priceFor(pool: pg.Pool, stripe: Stripe, config: BillingConfig, planKey: string): Promise<string> {
  return (await pricesFor(pool, stripe, config, planKey)).priceId;
}

/** The meter extra minutes are reported to (B6). Found by its event name, or created once. */
export async function ensureMeter(pool: pg.Pool, stripe: Stripe, config: BillingConfig): Promise<{ id: string; created: boolean }> {
  const key = `billing_meter:${providerKey(config)}`;
  const [saved] = await withAdmin(pool, (db) => db.select().from(platformSettings).where(eq(platformSettings.key, key)));
  const savedId = (saved?.value as { id?: string } | undefined)?.id;
  if (savedId) return { id: savedId, created: false };
  const existing = (await stripe.billing.meters.list({ limit: 100 })).data.find((m) => m.event_name === EXTRA_MINUTES_EVENT && m.status === "active");
  const meter =
    existing ??
    (await stripe.billing.meters.create({
      display_name: "Extra minutes",
      event_name: EXTRA_MINUTES_EVENT,
      default_aggregation: { formula: "sum" },
      customer_mapping: { type: "by_id", event_payload_key: "stripe_customer_id" },
      value_settings: { event_payload_key: "value" },
    }));
  await withAdmin(pool, (db) =>
    db
      .insert(platformSettings)
      .values({ key, value: { id: meter.id, eventName: EXTRA_MINUTES_EVENT }, updatedBy: "billing:sync" })
      .onConflictDoUpdate({ target: platformSettings.key, set: { value: { id: meter.id, eventName: EXTRA_MINUTES_EVENT }, updatedAt: new Date(), updatedBy: "billing:sync" } }),
  );
  return { id: meter.id, created: !existing };
}

export interface ProviderCheck {
  provider: ReturnType<typeof providerKey>;
  /** The secret key works (the account can be read). */
  keyOk: boolean;
  account: string | null;
  /** A webhook endpoint at the provider points at this portal and is enabled. */
  webhookRegistered: boolean;
  /** This portal's webhook URL answers (an unsigned test is refused with 400, as it should be). */
  webhookReachable: boolean;
  webhookUrl: string;
  errors: string[];
}

/** The console's "do the keys work and does the webhook arrive?" check. Changes nothing. */
export async function checkProvider(stripe: Stripe, config: BillingConfig, webhookUrl: string): Promise<ProviderCheck> {
  const result: ProviderCheck = { provider: providerKey(config), keyOk: false, account: null, webhookRegistered: false, webhookReachable: false, webhookUrl, errors: [] };
  try {
    const account = await stripe.accounts.retrieveCurrent();
    result.keyOk = true;
    result.account = account.settings?.dashboard?.display_name || account.id;
  } catch (error) {
    result.errors.push(`Key: ${(error as Error).message}`);
  }
  if (result.keyOk) {
    try {
      const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
      result.webhookRegistered = endpoints.data.some((e) => e.url === webhookUrl && e.status === "enabled");
      if (!result.webhookRegistered) result.errors.push(`No enabled webhook endpoint at ${webhookUrl}`);
    } catch (error) {
      result.errors.push(`Webhook list: ${(error as Error).message}`);
    }
  }
  try {
    const res = await fetch(webhookUrl, { method: "POST", body: "{}", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(5000) });
    result.webhookReachable = res.status === 400;
    if (!result.webhookReachable) result.errors.push(`Webhook URL answered ${res.status}, expected 400 for an unsigned test`);
  } catch (error) {
    result.errors.push(`Webhook URL: ${(error as Error).message}`);
  }
  return result;
}
