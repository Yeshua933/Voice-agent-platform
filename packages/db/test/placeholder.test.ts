import assert from "node:assert/strict";
import { test } from "node:test";
import { dbPackageReady } from "../src/index.js";

test("db package is an empty placeholder until I1", () => {
  assert.equal(dbPackageReady, false);
});
