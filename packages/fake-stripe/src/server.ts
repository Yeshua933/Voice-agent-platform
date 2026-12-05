// Fake Stripe (billing plan B3): the subset of Stripe's API the platform calls, answered in Stripe's
// JSON shapes so the official SDK works against it unchanged, plus webhooks signed with Stripe's
// scheme (Stripe-Signature: t=…,v1=HMAC-SHA256(secret, "t.body")). Nothing here reaches Stripe.
//
// Test and development controls live under /_fake: pay or cancel a Checkout session (also as a
// small HTML page a person can click), renew, fail, recover or cancel a subscription, list events,
// and resend an event (to check that a replayed webhook changes nothing).
import { createHmac, randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

type Obj = Record<string, unknown>;

export interface FakeStripe {
  url: string;
  close(): Promise<void>;
  /** Events sent so far, oldest first. */
  events: Obj[];
  /** Meter events received (usage reports, B6). */
  meterEvents: Obj[];
  subscriptions: Map<string, Obj>;
  checkoutSessions: Map<string, Obj>;
  products: Map<string, Obj>;
  prices: Map<string, Obj>;
  meters: Map<string, Obj>;
  invoices: Obj[];
  creditNotes: Obj[];
}

const id = (prefix: string) => `${prefix}_${randomBytes(12).toString("hex")}`;
const now = () => Math.floor(Date.now() / 1000);
const MONTH = 30 * 24 * 3600;

/** Parse Stripe's form encoding, including bracket keys like line_items[0][price_data][currency]. */
export function parseForm(body: string): Obj {
  const out: Obj = {};
  for (const [key, value] of new URLSearchParams(body)) {
    const parts = key.replace(/\]/g, "").split("[");
    let node: Obj = out;
    parts.forEach((part, i) => {
      if (i === parts.length - 1) node[part] = value;
      else node = (node[part] ??= /^\d+$/.test(parts[i + 1]!) ? {} : {}) as Obj;
    });
  }
  return out;
}

export function signPayload(secret: string, payload: string, timestamp = now()): string {
  const signature = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  return `t=${timestamp},v1=${signature}`;
}

export async function startFakeStripe(options: { port?: number; webhookUrl: string; webhookSecret: string; log?: (line: string) => void }): Promise<FakeStripe> {
  const log = options.log ?? (() => undefined);
  const customers = new Map<string, Obj>();
  const checkoutSessions = new Map<string, Obj>();
  const subscriptions = new Map<string, Obj>();
  const products = new Map<string, Obj>();
  const prices = new Map<string, Obj>();
  const meters = new Map<string, Obj>();
  const invoices: Obj[] = [];
  const coupons = new Map<string, Obj>();
  const creditNotes: Obj[] = [];
  const events: Obj[] = [];
  const meterEvents: Obj[] = [];
  let base = "";

  async function deliver(event: Obj): Promise<number> {
    const payload = JSON.stringify(event);
    try {
      const res = await fetch(options.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Stripe-Signature": signPayload(options.webhookSecret, payload) },
        body: payload,
        signal: AbortSignal.timeout(10_000),
      });
      log(`webhook ${event.type} → ${res.status}`);
      return res.status;
    } catch (error) {
      log(`webhook ${event.type} failed: ${(error as Error).message}`);
      return 0;
    }
  }

  async function emit(type: string, object: Obj): Promise<Obj> {
    const event = { id: id("evt"), object: "event", type, created: now(), livemode: false, api_version: "fake", data: { object: structuredClone(object) } };
    events.push(event);
    await deliver(event);
    return event;
  }

  function subscriptionObject(s: Obj): Obj {
    // Newer Stripe API versions keep the period on the subscription items; older ones on the
    // subscription itself. Both are filled so either reading works.
    return {
      ...s,
      items: {
        object: "list",
        data: [
          { id: `si_${(s.id as string).slice(4)}`, object: "subscription_item", price: s.price, quantity: 1, current_period_start: s.current_period_start, current_period_end: s.current_period_end },
          ...(s.overage_price ? [{ id: `si_x${(s.id as string).slice(4)}`, object: "subscription_item", price: s.overage_price, current_period_start: s.current_period_start, current_period_end: s.current_period_end }] : []),
        ],
      },
    };
  }

  async function invoice(type: "invoice.paid" | "invoice.payment_failed", s: Obj, amount?: number, description = "Plan", lineItems?: Obj[]) {
    const price = s.price as { unit_amount: number; currency: string };
    const total = amount ?? price.unit_amount;
    // A credit on the customer's balance (negative) pays part of the invoice first.
    const customer = customers.get(String(s.customer));
    const balance = Number(customer?.balance ?? 0);
    const applied = balance < 0 ? Math.min(-balance, total) : 0;
    if (customer && applied > 0) customer.balance = balance + applied;
    const due = total - applied;
    const lines = lineItems ?? [{ description, amount: total }];
    const inv = {
      id: id("in"),
      object: "invoice",
      customer: s.customer,
      subscription: s.id,
      parent: { subscription_details: { subscription: s.id, metadata: s.metadata } },
      amount_due: due,
      amount_paid: type === "invoice.paid" ? due : 0,
      total,
      starting_balance: balance,
      ending_balance: balance + applied,
      amount_refunded: 0,
      lines: { object: "list", data: lines.map((l, i) => ({ id: `il_${i}`, object: "line_item", ...l })) },
      currency: price.currency,
      status: type === "invoice.paid" ? "paid" : "open",
      description,
      hosted_invoice_url: `${base}/_fake/invoice`,
      period_start: s.current_period_start,
      period_end: s.current_period_end,
      created: now(),
    };
    invoices.push(inv);
    await emit(type, inv);
  }

  /** The bill at renewal: the plan for the new month, plus extra minutes metered in the month that ended. */
  async function renewalInvoice(s: Obj, endedStart: number, endedEnd: number) {
    const price = s.price as { unit_amount: number; name?: string };
    const lines: Obj[] = [{ description: `${price.name ?? "Plan"} (included minutes)`, amount: price.unit_amount, quantity: 1 }];
    const coupon = s.discount_coupon ? coupons.get(String(s.discount_coupon)) : null;
    if (coupon) {
      lines.push({ description: `Discount (${coupon.percent_off}% off)`, amount: -Math.round((price.unit_amount * Number(coupon.percent_off)) / 100) });
      s.discount_coupon = null; // duration "once"
    }
    const overage = s.overage_price as { unit_amount: number } | null;
    if (overage) {
      const qty = meterEvents
        .filter((e) => (e.payload as Obj)?.stripe_customer_id === s.customer && Number(e.timestamp) >= endedStart && Number(e.timestamp) < endedEnd)
        .reduce((n, e) => n + Number((e.payload as Obj).value ?? 0), 0);
      if (qty > 0) lines.push({ description: `Extra minutes × ${qty}`, amount: qty * overage.unit_amount, quantity: qty, unit_amount: overage.unit_amount });
    }
    const total = Math.max(0, lines.reduce((n, l) => n + Number(l.amount), 0));
    await invoice("invoice.paid", s, total, "Monthly bill", lines);
  }

  /** What changing a subscription's price today costs: the unused part of the period, at the difference. */
  function proration(s: Obj, newAmount: number, at: number): number {
    if (s.status === "trialing") return 0;
    const start = s.current_period_start as number;
    const end = s.current_period_end as number;
    const oldAmount = (s.price as { unit_amount: number }).unit_amount;
    const left = Math.max(0, Math.min(1, (end - at) / Math.max(1, end - start)));
    return Math.max(0, Math.round((newAmount - oldAmount) * left));
  }

  async function updateSubscription(s: Obj, changes: Obj, eventType = "customer.subscription.updated") {
    Object.assign(s, changes);
    await emit(eventType, subscriptionObject(s));
  }

  /** The price a Checkout session charges: a synced price ID (B4) or inline price_data (B3). */
  function checkoutPrice(session: Obj): Obj & { unit_amount: number; currency: string; name: string } {
    const lineItem = ((session.line_items as Obj)?.["0"] ?? {}) as Obj;
    if (typeof lineItem.price === "string") {
      const p = prices.get(lineItem.price) ?? {};
      return { ...p, unit_amount: Number(p.unit_amount ?? 0), currency: String(p.currency ?? "mxn"), name: String(products.get(String(p.product))?.name ?? "Plan") };
    }
    const priceData = (lineItem.price_data ?? {}) as Obj;
    return { id: id("price"), object: "price", currency: String(priceData.currency ?? "mxn"), unit_amount: Number(priceData.unit_amount ?? 0), recurring: { interval: "month" }, name: String(((priceData.product_data as Obj) ?? {}).name ?? "Plan") };
  }

  async function completeCheckout(sessionId: string): Promise<Obj | null> {
    const session = checkoutSessions.get(sessionId);
    if (!session || session.status !== "open") return null;
    const subData = (session.subscription_data ?? {}) as Obj;
    // A trial can end on a fixed date (subscription_data.trial_end) or after trial_period_days.
    const trialEndAt = Number(subData.trial_end ?? 0);
    const trialDays = trialEndAt > now() ? (trialEndAt - now()) / 86400 : Number(subData.trial_period_days ?? 0);
    // "if_required": a trial asks for no card, so nothing can be charged when it ends.
    const hasCard = !(trialDays > 0 && session.payment_method_collection === "if_required");
    const endBehavior = String((((subData.trial_settings as Obj | undefined)?.end_behavior as Obj | undefined)?.missing_payment_method) ?? "create_invoice");
    const price = checkoutPrice(session);
    const overageId = (((session.line_items as Obj)?.["1"] as Obj | undefined)?.price ?? null) as string | null;
    const start = now();
    const s: Obj = {
      id: id("sub"),
      object: "subscription",
      customer: session.customer,
      status: trialDays > 0 ? "trialing" : "active",
      metadata: { ...((subData.metadata as Obj) ?? {}) },
      price,
      overage_price: overageId ? prices.get(overageId) ?? null : null,
      discount_coupon: null,
      cancel_at_period_end: false,
      trial_end: trialDays > 0 ? Math.round(start + trialDays * 86400) : null,
      has_payment_method: hasCard,
      trial_settings: { end_behavior: { missing_payment_method: endBehavior } },
      current_period_start: start,
      current_period_end: trialDays > 0 ? Math.round(start + trialDays * 86400) : start + MONTH,
      created: start,
    };
    subscriptions.set(s.id as string, s);
    session.status = "complete";
    session.subscription = s.id;
    await emit("checkout.session.completed", session);
    await emit("customer.subscription.created", subscriptionObject(s));
    if (trialDays === 0) await invoice("invoice.paid", s);
    return s;
  }

  const send = (res: ServerResponse, status: number, body: unknown, type = "application/json") => {
    res.writeHead(status, { "Content-Type": type }).end(typeof body === "string" ? body : JSON.stringify(body));
  };
  const notFound = (res: ServerResponse) => send(res, 404, { error: { type: "invalid_request_error", message: "No such object (fake Stripe)" } });

  async function readBody(req: IncomingMessage): Promise<string> {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    return raw;
  }

  const page = (title: string, body: string) =>
    `<!doctype html><meta charset=utf-8><title>${title}</title><body style="font-family:system-ui;max-width:32rem;margin:4rem auto;padding:0 1rem"><p style="color:#a1540a">Fake Stripe — test mode, nothing is charged</p><h1 style="font-size:1.4rem">${title}</h1>${body}</body>`;

  const server: Server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://fake");
    const path = url.pathname;
    const body = req.method === "POST" ? await readBody(req) : "";
    const form = req.headers["content-type"]?.includes("json") ? (body ? (JSON.parse(body) as Obj) : {}) : parseForm(body);
    log(`${req.method} ${path}`);
    let m: RegExpMatchArray | null;

    // ---- The Stripe API subset
    if (req.method === "POST" && path === "/v1/customers") {
      const c = { id: id("cus"), object: "customer", email: form.email ?? null, name: form.name ?? null, metadata: form.metadata ?? {}, balance: 0, currency: "mxn", created: now() };
      customers.set(c.id, c);
      return send(res, 200, c);
    }
    if ((m = path.match(/^\/v1\/customers\/([^/]+)$/))) {
      const c = customers.get(m[1]!);
      return c ? send(res, 200, c) : notFound(res);
    }
    if (req.method === "POST" && path === "/v1/checkout/sessions") {
      const sid = id("cs");
      const session: Obj = { id: sid, object: "checkout.session", mode: form.mode ?? "subscription", status: "open", customer: form.customer ?? null, client_reference_id: form.client_reference_id ?? null, metadata: form.metadata ?? {}, success_url: form.success_url, cancel_url: form.cancel_url, line_items: form.line_items, subscription_data: form.subscription_data ?? {}, payment_method_collection: form.payment_method_collection ?? "always", url: `${base}/_fake/checkout/${sid}`, created: now() };
      checkoutSessions.set(sid, session);
      return send(res, 200, { ...session, line_items: undefined });
    }
    if (req.method === "POST" && path === "/v1/billing_portal/sessions") {
      return send(res, 200, { id: id("bps"), object: "billing_portal.session", customer: form.customer, return_url: form.return_url, url: `${base}/_fake/portal/${form.customer}?return=${encodeURIComponent(String(form.return_url ?? ""))}` });
    }
    if ((m = path.match(/^\/v1\/subscriptions\/([^/]+)$/))) {
      const s = subscriptions.get(m[1]!);
      if (!s) return notFound(res);
      if (req.method === "DELETE") {
        if (s.status !== "canceled") await updateSubscription(s, { status: "canceled", canceled_at: now(), ended_at: now() }, "customer.subscription.deleted");
        return send(res, 200, subscriptionObject(s));
      }
      if (req.method === "POST") {
        const changes: Obj = {};
        if ("cancel_at_period_end" in form) changes.cancel_at_period_end = form.cancel_at_period_end === "true" || form.cancel_at_period_end === true;
        if (form.metadata) changes.metadata = { ...(s.metadata as Obj), ...(form.metadata as Obj) };
        // Items are matched like Stripe does: a metered price (extra minutes) is the usage line,
        // any other price is the plan line, whatever their order in the request.
        const itemPrices = Object.values((form.items as Obj | undefined) ?? {}).map((i) => (i as Obj).price).filter((p): p is string => typeof p === "string");
        const isMetered = (id: string) => ((prices.get(id)?.recurring as Obj | undefined)?.usage_type ?? "licensed") === "metered";
        const overageId = itemPrices.find(isMetered);
        if (overageId) changes.overage_price = prices.get(overageId) ?? s.overage_price;
        const coupon = ((form.discounts as Obj | undefined)?.["0"] as Obj | undefined)?.coupon;
        if (typeof coupon === "string") changes.discount_coupon = coupon;
        const newPriceId = itemPrices.find((id) => !isMetered(id));
        if (typeof newPriceId === "string") {
          const p = prices.get(newPriceId);
          if (!p) return notFound(res);
          const at = Number(form.proration_date ?? now());
          const due = form.proration_behavior === "always_invoice" ? proration(s, Number(p.unit_amount), at) : 0;
          if (due > 0) await invoice("invoice.paid", s, due, "Plan change (difference for the rest of the month)");
          changes.price = { ...p, name: String(products.get(String(p.product))?.name ?? "Plan") };
        }
        await updateSubscription(s, changes);
      }
      return send(res, 200, subscriptionObject(s));
    }
    if (req.method === "POST" && path === "/v1/billing/meter_events") {
      const e = { object: "billing.meter_event", identifier: form.identifier ?? id("mev"), event_name: form.event_name, payload: form.payload, timestamp: Number(form.timestamp ?? now()), created: now() };
      meterEvents.push(e);
      return send(res, 200, e);
    }


    // Products, prices and meters (B4: synced from the platform's plans), and the key check.
    const list = (rows: Obj[]) => ({ object: "list", data: rows, has_more: false, url: path });
    if (path === "/v1/account" && req.method === "GET") return send(res, 200, { id: "acct_fake", object: "account", country: "MX", default_currency: "mxn", settings: { dashboard: { display_name: "Fake Stripe" } } });
    if (path === "/v1/webhook_endpoints" && req.method === "GET") {
      return send(res, 200, list([{ id: "we_fake", object: "webhook_endpoint", url: options.webhookUrl, status: "enabled", enabled_events: ["*"], livemode: false }]));
    }
    if (path === "/v1/products" && req.method === "POST") {
      const p = { id: id("prod"), object: "product", name: form.name, active: true, metadata: form.metadata ?? {}, tax_code: form.tax_code ?? null, created: now() };
      products.set(p.id, p);
      return send(res, 200, p);
    }
    if ((m = path.match(/^\/v1\/products\/([^/]+)$/))) {
      const p = products.get(m[1]!);
      if (!p) return notFound(res);
      if (req.method === "POST") for (const k of ["name", "metadata"]) if (k in form) p[k] = form[k];
      if (req.method === "POST" && "active" in form) p.active = String(form.active) === "true";
      return send(res, 200, p);
    }
    if (path === "/v1/prices" && req.method === "POST") {
      const recurring = (form.recurring ?? null) as Obj | null;
      const p = {
        id: id("price"), object: "price", product: form.product, currency: form.currency, unit_amount: form.unit_amount == null ? null : Number(form.unit_amount),
        recurring: recurring ? { interval: recurring.interval, meter: recurring.meter ?? null, usage_type: recurring.usage_type ?? "licensed" } : null,
        tax_behavior: form.tax_behavior ?? "unspecified", lookup_key: form.lookup_key ?? null, active: true, metadata: form.metadata ?? {}, created: now(),
      };
      prices.set(p.id, p);
      return send(res, 200, p);
    }
    if ((m = path.match(/^\/v1\/prices\/([^/]+)$/))) {
      const p = prices.get(m[1]!);
      if (!p) return notFound(res);
      if (req.method === "POST" && "active" in form) p.active = String(form.active) === "true";
      return send(res, 200, p);
    }
    if ((m = path.match(/^\/v1\/customers\/([^/]+)\/balance_transactions$/)) && req.method === "POST") {
      const c = customers.get(m[1]!);
      if (!c) return notFound(res);
      c.balance = Number(c.balance ?? 0) + Number(form.amount);
      return send(res, 200, { id: id("cbtxn"), object: "customer_balance_transaction", customer: c.id, amount: Number(form.amount), currency: form.currency, description: form.description ?? null, ending_balance: c.balance, created: now() });
    }
    if (path === "/v1/coupons" && req.method === "POST") {
      const c = { id: id("coupon"), object: "coupon", percent_off: Number(form.percent_off), duration: form.duration ?? "once", name: form.name ?? null, created: now() };
      coupons.set(c.id, c);
      return send(res, 200, c);
    }
    if (path === "/v1/credit_notes" && req.method === "POST") {
      const inv = invoices.find((i) => i.id === form.invoice);
      if (!inv) return notFound(res);
      const amount = Number(form.refund_amount ?? form.amount ?? 0);
      if (amount <= 0 || amount > Number(inv.amount_paid) - Number(inv.amount_refunded ?? 0)) return send(res, 400, { error: { type: "invalid_request_error", message: "Refund is more than what is left on this invoice (fake Stripe)" } });
      inv.amount_refunded = Number(inv.amount_refunded ?? 0) + amount;
      const cn = { id: id("cn"), object: "credit_note", invoice: inv.id, amount, refund_amount: amount, memo: form.memo ?? null, reason: form.reason ?? null, created: now() };
      creditNotes.push(cn);
      return send(res, 200, cn);
    }
    if ((m = path.match(/^\/v1\/invoices\/(in_[^/]+)$/)) && req.method === "GET") {
      const inv = invoices.find((i) => i.id === m![1]);
      return inv ? send(res, 200, inv) : notFound(res);
    }
    if (path === "/v1/invoices" && req.method === "GET") {
      const customer = url.searchParams.get("customer");
      return send(res, 200, list(invoices.filter((i) => !customer || i.customer === customer).slice().reverse().slice(0, Number(url.searchParams.get("limit") ?? 10))));
    }
    if (path === "/v1/invoices/create_preview" && req.method === "POST") {
      const s = subscriptions.get(String(form.subscription));
      if (!s) return notFound(res);
      const details = (form.subscription_details ?? {}) as Obj;
      const newPriceId = (((details.items as Obj | undefined)?.["0"] as Obj | undefined)?.price ?? "") as string;
      const p = prices.get(newPriceId);
      if (!p) return notFound(res);
      const at = Number(details.proration_date ?? now());
      const due = details.proration_behavior === "always_invoice" ? proration(s, Number(p.unit_amount), at) : 0;
      return send(res, 200, { object: "invoice", customer: s.customer, subscription: s.id, amount_due: due, total: due, currency: p.currency, lines: { object: "list", data: [] }, created: at });
    }
    if (path === "/v1/billing/meters" && req.method === "GET") return send(res, 200, list([...meters.values()]));
    if (path === "/v1/billing/meters" && req.method === "POST") {
      const mt = { id: id("mtr"), object: "billing.meter", display_name: form.display_name, event_name: form.event_name, status: "active", default_aggregation: form.default_aggregation ?? { formula: "sum" }, customer_mapping: form.customer_mapping ?? null, value_settings: form.value_settings ?? null, created: now() };
      meters.set(mt.id, mt);
      return send(res, 200, mt);
    }

    // ---- Controls for development and tests
    if ((m = path.match(/^\/_fake\/checkout\/([^/]+)$/)) && req.method === "GET") {
      const session = checkoutSessions.get(m[1]!);
      if (!session) return notFound(res);
      const li = checkoutPrice(session);
      const amount = li.unit_amount / 100;
      return send(
        res,
        200,
        page(
          "Checkout",
          `<p>${li.name}: <b>${li.currency.toUpperCase()} ${amount.toFixed(2)}</b> a month</p>
           <form method=post action="/_fake/checkout/${m[1]}/complete"><button style="font-size:1rem;padding:.5rem 1rem">${session.payment_method_collection === "if_required" && (session.subscription_data as Obj)?.trial_period_days ? "Start free trial (no card)" : "Pay with test card"}</button></form>
           <p><a href="${String(session.cancel_url)}">Cancel</a></p>`,
        ),
        "text/html",
      );
    }
    if ((m = path.match(/^\/_fake\/checkout\/([^/]+)\/complete$/)) && req.method === "POST") {
      const s = await completeCheckout(m[1]!);
      if (!s) return notFound(res);
      const session = checkoutSessions.get(m[1]!)!;
      if (req.headers.accept?.includes("text/html") || req.headers["content-type"]?.includes("form")) {
        res.writeHead(303, { Location: String(session.success_url).replace("{CHECKOUT_SESSION_ID}", m[1]!) }).end();
        return;
      }
      return send(res, 200, subscriptionObject(s));
    }
    if ((m = path.match(/^\/_fake\/subscriptions\/([^/]+)\/(renew|fail|recover|cancel_now|end_trial)$/)) && req.method === "POST") {
      const s = subscriptions.get(m[1]!);
      if (!s) return notFound(res);
      const action = m[2];
      if (action === "end_trial" && !s.has_payment_method) {
        // Stripe's trial end with no card: cancel (or pause) instead of charging.
        const behavior = ((s.trial_settings as Obj)?.end_behavior as Obj)?.missing_payment_method;
        if (behavior === "cancel") await updateSubscription(s, { status: "canceled", canceled_at: now(), ended_at: now() }, "customer.subscription.deleted");
        else await updateSubscription(s, { status: "paused" });
        return send(res, 200, subscriptionObject(s));
      }
      if (action === "renew" && s.cancel_at_period_end) {
        // The owner canceled at period end: the subscription ends instead of renewing.
        await updateSubscription(s, { status: "canceled", canceled_at: now(), ended_at: now() }, "customer.subscription.deleted");
        return send(res, 200, subscriptionObject(s));
      }
      if (action === "renew" || action === "end_trial") {
        const endedStart = s.current_period_start as number;
        const start = s.current_period_end as number;
        await updateSubscription(s, { status: "active", trial_end: action === "end_trial" ? start : s.trial_end, current_period_start: start, current_period_end: start + MONTH });
        await renewalInvoice(s, endedStart, start);
      } else if (action === "fail") {
        await invoice("invoice.payment_failed", s);
        await updateSubscription(s, { status: "past_due" });
      } else if (action === "recover") {
        await invoice("invoice.paid", s);
        await updateSubscription(s, { status: "active" });
      } else if (action === "cancel_now") {
        await updateSubscription(s, { status: "canceled", canceled_at: now() }, "customer.subscription.deleted");
      }
      return send(res, 200, subscriptionObject(s));
    }
    if ((m = path.match(/^\/_fake\/portal\/([^/]+)$/))) {
      const mine = [...subscriptions.values()].filter((s) => s.customer === m![1]);
      return send(
        res,
        200,
        page(
          "Manage your plan",
          `${mine.map((s) => `<p>Subscription ${String(s.id)}: ${String(s.status)}${s.cancel_at_period_end ? " (ends at period end)" : ""}</p>`).join("") || "<p>No subscriptions.</p>"}
           <p><a href="${url.searchParams.get("return") ?? "/"}">Back to the portal</a></p>`,
        ),
        "text/html",
      );
    }
    if (path === "/_fake/events") return send(res, 200, { data: events });
    if ((m = path.match(/^\/_fake\/resend\/([^/]+)$/)) && req.method === "POST") {
      const event = events.find((e) => e.id === m![1]);
      if (!event) return notFound(res);
      return send(res, 200, { status: await deliver(event) });
    }
    return notFound(res);
  });

  await new Promise<void>((resolve) => server.listen(options.port ?? 0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  return {
    url: base,
    events,
    meterEvents,
    subscriptions,
    checkoutSessions,
    products,
    prices,
    meters,
    invoices,
    creditNotes,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
