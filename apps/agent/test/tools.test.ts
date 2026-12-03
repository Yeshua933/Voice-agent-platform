// Masking tool arguments before they are stored (I16).
import assert from "node:assert/strict";
import { test } from "node:test";
import { maskArguments } from "../src/tools.js";

test("phone numbers keep their last 4 digits, in any format", () => {
  assert.equal(maskArguments("998 123 4567"), "••••4567");
  assert.equal(maskArguments("+52 (998) 123-4567"), "••••4567");
  assert.equal(maskArguments("Mi número es 9981234567, gracias"), "Mi número es ••••4567, gracias");
});

test("emails keep only the domain", () => {
  assert.equal(maskArguments("ana@example.test"), "•••@example.test");
});

test("short numbers (prices, quantities) are left alone", () => {
  assert.equal(maskArguments("3 cuartos, 120 m2"), "3 cuartos, 120 m2");
});

test("nested objects and arrays are masked; other values untouched", () => {
  assert.deepEqual(maskArguments({ topic: "zona", phone: "998 123 4567", contacts: ["ana@example.test"], rooms: 3, ok: true }), {
    topic: "zona",
    phone: "••••4567",
    contacts: ["•••@example.test"],
    rooms: 3,
    ok: true,
  });
});
