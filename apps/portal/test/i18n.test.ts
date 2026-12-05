// Translation layer (billing plan B9, tested in B14): every Spanish catalogue has every key the
// English one has (with the same kind of value), and dates read the same on server and browser.
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { formatDate, formatTime } from "../src/lib/format";

const messagesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/messages");

function compare(en: unknown, es: unknown, at: string, problems: string[]) {
  if (typeof en !== typeof es || Array.isArray(en) !== Array.isArray(es)) {
    problems.push(`${at}: ${typeof en} in English, ${typeof es} in Spanish`);
    return;
  }
  if (typeof en === "function" && (en as (...a: unknown[]) => unknown).length !== (es as (...a: unknown[]) => unknown).length) problems.push(`${at}: takes different arguments`);
  if (Array.isArray(en) && en.length !== (es as unknown[]).length) problems.push(`${at}: ${en.length} items in English, ${(es as unknown[]).length} in Spanish`);
  if (en && typeof en === "object" && !Array.isArray(en)) {
    for (const key of Object.keys(en)) {
      if (!(key in (es as object))) problems.push(`${at}.${key}: missing in Spanish`);
      else compare((en as Record<string, unknown>)[key], (es as Record<string, unknown>)[key], `${at}.${key}`, problems);
    }
  }
}

test("every Spanish catalogue is complete", async () => {
  const { catalogues } = await import("../src/lib/i18n");
  // Loading the business messages files registers their catalogues (the console stays English).
  for (const file of readdirSync(messagesDir).filter((f) => !["console.ts", "admin.ts"].includes(f))) await import(path.join(messagesDir, file));
  assert.ok(catalogues.length >= 12, `found ${catalogues.length} catalogues`);
  const problems: string[] = [];
  catalogues.forEach((c, i) => compare(c.en, c.es, `catalogue ${i}`, problems));
  assert.deepEqual(problems, []);
});

test("dates in Spanish and English, without the runtime's locale data", () => {
  const d = new Date(2026, 11, 18, 14, 5, 9);
  assert.equal(formatDate(d, "long", "es-MX"), "18 de diciembre de 2026");
  assert.equal(formatDate(d, "medium", "es-MX"), "18 dic 2026");
  assert.equal(formatDate(d, "short", "es-MX"), "18/12/26");
  assert.equal(formatDate(d, "long", "en-US"), "December 18, 2026");
  assert.equal(formatDate(d, "medium", "en-US"), "Dec 18, 2026");
  assert.equal(formatTime(d, false, "es-MX"), "2:05 p.m.");
  assert.equal(formatTime(d, true, "en-US"), "2:05:09 PM");
  assert.equal(formatTime(new Date(2026, 0, 1, 0, 3), false, "en-US"), "12:03 AM");
});
