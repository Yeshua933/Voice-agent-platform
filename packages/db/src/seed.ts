// Development seed: the Fumifaster pilot, a second "Demo" business for isolation tests,
// and price rates from docs/costs.md (list prices checked 2026-12-02).
// All data is public business information or made up. No caller data.

import { buildInstructions, fumifaster, type BusinessProfile } from "@vap/context";
import { sql } from "drizzle-orm";
import type { Db } from "./client.js";
import { setDevPassword } from "./dev-password.js";
import { contextVersions, phoneNumbers, priceRates, tenants } from "./schema.js";

export const FUMIFASTER_TENANT_ID = "fumifaster";
export const DEMO_TENANT_ID = "demo";

const demoProfile: BusinessProfile = {
  businessId: DEMO_TENANT_ID,
  name: "Demo Plomería",
  location: "Calle Ficticia 123, Ciudad Ejemplo, México",
  website: "https://example.com/",
  publicPhone: "+52 000 000 0000",
  publishedHours: "lunes a viernes, 09:00–18:00",
  services: ["reparación de fugas", "instalación de calentadores"],
  sectors: ["hogares"],
};

const RATES_SOURCE_DATE = "2026-12-02";
const OPENAI_MODEL_URL = "https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini";

export const seedPriceRates = [
  { provider: "openai", sku: "gpt-realtime-2.1-mini/audio_input", unit: "1M tokens", usdPerUnit: "10", sourceUrl: OPENAI_MODEL_URL },
  { provider: "openai", sku: "gpt-realtime-2.1-mini/audio_output", unit: "1M tokens", usdPerUnit: "20", sourceUrl: OPENAI_MODEL_URL },
  { provider: "openai", sku: "gpt-realtime-2.1-mini/text_input", unit: "1M tokens", usdPerUnit: "0.6", sourceUrl: OPENAI_MODEL_URL },
  { provider: "openai", sku: "gpt-realtime-2.1-mini/text_output", unit: "1M tokens", usdPerUnit: "2.4", sourceUrl: OPENAI_MODEL_URL },
  { provider: "twilio", sku: "us_local_inbound_sip", unit: "minute", usdPerUnit: "0.0034", sourceUrl: "https://www.twilio.com/en-us/sip-trunking/pricing/us" },
  // TwiML Bin route (in use): receive on a local number, then <Dial><Sip> to OpenAI. Checked 2026-12-03.
  { provider: "twilio", sku: "us_local_inbound_voice", unit: "minute", usdPerUnit: "0.0085", sourceUrl: "https://www.twilio.com/en-us/voice/pricing/us" },
  { provider: "twilio", sku: "us_sip_interface_outbound", unit: "minute", usdPerUnit: "0.004", sourceUrl: "https://www.twilio.com/en-us/voice/pricing/us" },
  { provider: "twilio", sku: "mx_inbound_programmable_voice", unit: "minute", usdPerUnit: "0.01", sourceUrl: "https://www.twilio.com/voice/pricing/mx" },
  { provider: "twilio", sku: "us_local_number", unit: "month", usdPerUnit: "1.15", sourceUrl: "https://www.twilio.com/voice/pricing/us" },
].map((rate) => ({ ...rate, effectiveFrom: RATES_SOURCE_DATE }));

export async function seed(db: Db): Promise<void> {
  await db.insert(tenants).values([
    { id: FUMIFASTER_TENANT_ID, name: "Fumifaster", slug: "fumifaster", timezone: "America/Cancun" },
    { id: DEMO_TENANT_ID, name: "Demo Plomería", slug: "demo", timezone: "America/Mexico_City" },
  ]);
  await db.insert(phoneNumbers).values([
    // Twilio test number from docs/local-test-setup.md.
    { e164: "+16895881826", tenantId: FUMIFASTER_TENANT_ID, label: "Twilio US test number" },
    // Reserved fictional number (555-01xx).
    { e164: "+15555550100", tenantId: DEMO_TENANT_ID, label: "Fictional demo number" },
  ]);
  const now = new Date();
  await db.insert(contextVersions).values(
    [
      { tenantId: FUMIFASTER_TENANT_ID, profile: fumifaster },
      { tenantId: DEMO_TENANT_ID, profile: demoProfile },
    ].map(({ tenantId, profile }) => ({
      tenantId,
      version: 1,
      status: "published" as const,
      profile,
      instructions: buildInstructions(profile),
      note: "v1 seeded from the agent's code profile",
      createdBy: "seed",
      publishedBy: "seed",
      publishedAt: now,
    })),
  );
  await db.insert(priceRates).values(seedPriceRates);

  // Portal sign-in (Better Auth): one organization per business (organization.id = tenant ID)
  // and one owner each. Addresses use the reserved .test domain; magic links print to the console.
  for (const [tenantId, name, email] of [
    [FUMIFASTER_TENANT_ID, "Fumifaster", SEED_OWNER_EMAILS.fumifaster],
    [DEMO_TENANT_ID, "Demo Plomería", SEED_OWNER_EMAILS.demo],
  ] as const) {
    const userId = `seed-owner-${tenantId}`;
    await db.execute(sql`INSERT INTO "organization" ("id", "name", "slug", "createdAt") VALUES (${tenantId}, ${name}, ${tenantId}, now())`);
    await db.execute(sql`INSERT INTO "user" ("id", "name", "email", "emailVerified") VALUES (${userId}, ${`${name} owner`}, ${email}, true)`);
    await db.execute(sql`INSERT INTO "member" ("id", "organizationId", "userId", "role", "createdAt") VALUES (${`seed-member-${tenantId}`}, ${tenantId}, ${userId}, 'owner', now())`);
  }

  // Platform admin for development (made admin by PLATFORM_ADMIN_EMAILS in the portal). Not a
  // member of any business: it sees them through "view as admin", which is audited.
  await db.execute(sql`INSERT INTO "user" ("id", "name", "email", "emailVerified") VALUES ('seed-platform-admin', 'Platform admin', ${SEED_ADMIN_EMAIL}, true)`);

  await db.execute(sql`INSERT INTO platform_staff (email, role, added_by) VALUES (${SEED_ADMIN_EMAIL}, 'platform_owner', 'seed')`);
  // Billing (B1): seeded businesses are pilots, like every business that existed before plans.
  await db.execute(sql`INSERT INTO subscriptions (tenant_id, plan_key, status, price_mxn, overage_mxn_per_minute, included_minutes, extra_minutes_limit, updated_by)
    SELECT id, 'piloto', 'comped', 0, 0, 1000, 0, 'seed' FROM tenants ON CONFLICT DO NOTHING`);

  // Optional local password for the seeded users (development sign-in only), from .env.
  const devPassword = process.env.SEED_OWNER_PASSWORD;
  if (devPassword) {
    for (const email of [...Object.values(SEED_OWNER_EMAILS), SEED_ADMIN_EMAIL]) await setDevPassword(db, email, devPassword);
  }
  await seedRoleUsers(db);
}

/**
 * One test user per role (P3), so each role can be tried locally. Safe to run again on an
 * existing database (npm run db:seed-roles): existing users and memberships are left alone.
 */
export const SEED_ROLE_USERS = {
  business: [
    { email: "admin@fumifaster.test", role: "admin" },
    { email: "manager@fumifaster.test", role: "manager" },
    { email: "staff@fumifaster.test", role: "staff" },
    { email: "viewer@fumifaster.test", role: "viewer" },
  ],
  platform: [
    { email: "developer@platform.test", role: "developer" },
    { email: "support@platform.test", role: "support" },
    { email: "billing@platform.test", role: "billing" },
  ],
} as const;

export async function seedRoleUsers(db: Db) {
  for (const u of SEED_ROLE_USERS.business) {
    const userId = `seed-${u.role}-${FUMIFASTER_TENANT_ID}`;
    await db.execute(sql`INSERT INTO "user" ("id", "name", "email", "emailVerified") VALUES (${userId}, ${`Fumifaster ${u.role}`}, ${u.email}, true) ON CONFLICT DO NOTHING`);
    await db.execute(
      sql`INSERT INTO "member" ("id", "organizationId", "userId", "role", "createdAt") VALUES (${`seed-member-${u.role}-${FUMIFASTER_TENANT_ID}`}, ${FUMIFASTER_TENANT_ID}, ${userId}, ${u.role}, now()) ON CONFLICT DO NOTHING`,
    );
  }
  for (const u of SEED_ROLE_USERS.platform) {
    await db.execute(sql`INSERT INTO "user" ("id", "name", "email", "emailVerified") VALUES (${`seed-platform-${u.role}`}, ${`Platform ${u.role}`}, ${u.email}, true) ON CONFLICT DO NOTHING`);
    await db.execute(sql`INSERT INTO platform_staff (email, role, added_by) VALUES (${u.email}, ${u.role}, 'seed') ON CONFLICT DO NOTHING`);
  }
  const devPassword = process.env.SEED_OWNER_PASSWORD;
  if (devPassword) for (const u of [...SEED_ROLE_USERS.business, ...SEED_ROLE_USERS.platform]) await setDevPassword(db, u.email, devPassword);
}

export const SEED_ADMIN_EMAIL = "admin@platform.test";

export const SEED_OWNER_EMAILS = { fumifaster: "owner@fumifaster.test", demo: "owner@demo.test" } as const;
