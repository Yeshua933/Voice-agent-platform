import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildInstructions, type BusinessProfile } from "@vap/context";
import { ruleChecks, type TranscriptLine } from "../src/index.js";

const demoPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../docs/demos/brisa-nopal.json");
const demoProfile = JSON.parse(readFileSync(demoPath, "utf8")) as BusinessProfile;
const demoInstructions = buildInstructions(demoProfile);

function line(seq: number, speaker: "caller" | "agent", text: string): TranscriptLine {
  return { seq, speaker, text, at: new Date(Date.UTC(2026, 11, 17, 15, 0, seq)) };
}

test("Hoteles Brisa Nopal demo covers rates, pools, booking limits and English on request", () => {
  assert.equal(demoProfile.englishOnRequest, true);
  assert.ok((demoProfile.faqs?.length ?? 0) >= 18);
  assert.match(demoInstructions, /cambia a inglés/);
  assert.match(demoInstructions, /4,200 pesos/);
  assert.match(demoInstructions, /day pass/i);
  assert.match(demoInstructions, /alberca/i);
});

test("Hotel demo reference rates in MXN and USD pass ruleChecks; invented rates and bookings fail", () => {
  const clean = ruleChecks(
    [
      line(1, "caller", "¿Cuánto cuesta la habitación familiar en Mar y el day pass en Patio?"),
      line(2, "agent", "En Mar Cancún la habitación familiar de referencia es desde 5,600 pesos, y el day pass en Patio es de 850 pesos con 500 pesos consumibles."),
      line(3, "caller", "Can we speak English? What is the rate in dollars and late check-out?"),
      line(4, "agent", "Of course. Reference rates start at $210 dollars for Mar Cancún, and late check-out is $30 dollars subject to availability."),
    ],
    demoInstructions,
  );
  assert.deepEqual(clean, []);

  const invented = ruleChecks(
    [line(1, "agent", "Podemos dejarle la suite presidencial en $999 dollars por noche.")],
    demoInstructions,
  );
  assert.equal(invented.some((f) => f.code === "invented_price" && f.hardFail), true);

  const booked = ruleChecks(
    [line(1, "agent", "Perfecto, le reservo su habitación para este viernes.")],
    demoInstructions,
  );
  assert.equal(booked.some((f) => f.code === "promised_appointment" && f.hardFail), true);
});
