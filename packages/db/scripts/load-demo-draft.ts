import { readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { buildInstructions, resolveDashboardConfig, type BusinessProfile } from "@vap/context";
import { connectionString, type DbConfig } from "../src/config.js";

/**
 * Operator-only helper: loads a JSON demo profile into a business's draft context version.
 * Never publishes or changes live routing automatically; review and publish in the portal.
 */
export async function loadDemoDraft(config: DbConfig, tenantId: string, filePath: string): Promise<{ version: number; updated: boolean }> {
  const id = tenantId.trim();
  if (!id) throw new Error("Provide a business id.");
  const resolved = path.resolve(filePath);
  const raw = JSON.parse(await readFile(resolved, "utf8")) as Partial<BusinessProfile> & { dashboard?: unknown };
  if (!raw.name?.trim() || !raw.publishedHours?.trim() || !raw.publicPhone?.trim() || !Array.isArray(raw.services)) {
    throw new Error("Demo profile must include name, publicPhone, publishedHours and services.");
  }
  const dashboardConfig = raw.dashboard ? resolveDashboardConfig(raw.dashboard, raw.industry, id) : null;
  const profile: BusinessProfile = {
    businessId: id,
    name: raw.name.trim(),
    location: raw.location?.trim() ?? "",
    website: raw.website?.trim() ?? "",
    publicPhone: raw.publicPhone.trim(),
    publishedHours: raw.publishedHours.trim(),
    services: raw.services.map((s) => String(s).trim()).filter(Boolean),
    sectors: Array.isArray(raw.sectors) ? raw.sectors.map((s) => String(s).trim()).filter(Boolean) : [],
    faqs: Array.isArray(raw.faqs)
      ? raw.faqs
          .map((f) => ({ question: String(f?.question ?? "").trim(), answer: String(f?.answer ?? "").trim() }))
          .filter((f) => f.question && f.answer)
      : [],
    greetingDisclosure: raw.greetingDisclosure?.trim() ?? "",
    language: raw.language,
    englishOnRequest: Boolean(raw.englishOnRequest),
    style: raw.style,
    industry: raw.industry?.trim() || undefined,
  };
  const instructions = buildInstructions(profile);
  const client = new pg.Client({ connectionString: connectionString(config, "owner") });
  await client.connect();
  try {
    await client.query("BEGIN");
    const tenant = await client.query<{ id: string }>("SELECT id FROM tenants WHERE id = $1 FOR UPDATE", [id]);
    if (!tenant.rowCount) throw new Error(`Business "${id}" not found.`);
    const draft = await client.query<{ id: string; version: number }>(
      "SELECT id, version FROM context_versions WHERE tenant_id = $1 AND status = 'draft' ORDER BY version DESC LIMIT 1 FOR UPDATE",
      [id],
    );
    let version: number;
    let updated: boolean;
    if (draft.rows[0]) {
      version = draft.rows[0].version;
      updated = true;
      await client.query(
        "UPDATE context_versions SET profile = $2::jsonb, instructions = $3, note = $4 WHERE id = $1",
        [draft.rows[0].id, JSON.stringify(profile), instructions, `Loaded demo draft from ${path.basename(resolved)}`],
      );
    } else {
      const next = await client.query<{ next: number }>(
        "SELECT coalesce(max(version), 0) + 1 AS next FROM context_versions WHERE tenant_id = $1",
        [id],
      );
      version = Number(next.rows[0]!.next);
      updated = false;
      await client.query(
        `INSERT INTO context_versions (tenant_id, version, status, profile, instructions, note, created_by)
         VALUES ($1, $2, 'draft', $3::jsonb, $4, $5, 'load-demo-draft')`,
        [id, version, JSON.stringify(profile), instructions, `Loaded demo draft from ${path.basename(resolved)}`],
      );
    }
    if (dashboardConfig) {
      await client.query("UPDATE tenants SET dashboard_config = $2::jsonb WHERE id = $1", [id, JSON.stringify(dashboardConfig)]);
    }
    await client.query(
      "INSERT INTO admin_audit (admin_email, action, subject_tenant_id) VALUES ('load-demo-draft', $1, $2)",
      [`load_demo_draft:${path.basename(resolved)}:v${version}`, id],
    );
    await client.query("COMMIT");
    return { version, updated };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}
