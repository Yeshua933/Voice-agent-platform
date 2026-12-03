// A fixture is a recorded-style call: the server events OpenAI would send on the sideband
// socket, in order, with the delay before each. Steps can also wait for the agent's reply to a
// tool call, or end the call (the caller hangs up).
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type FixtureStep =
  | { after_ms?: number; event: Record<string, unknown> }
  | { wait: "function_call_output"; timeout_ms?: number }
  | { after_ms?: number; close: number };

export interface Fixture {
  name: string;
  description: string;
  steps: FixtureStep[];
}

const fixturesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../fixtures");

export function loadFixture(name: string): Fixture {
  return JSON.parse(readFileSync(path.join(fixturesDir, `${name}.json`), "utf8")) as Fixture;
}

export function fixtureNames(): string[] {
  return readdirSync(fixturesDir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.replace(/\.json$/, ""))
    .sort();
}

/** Speed a fixture up or slow it down (e.g. 0 for tests, 1 for watching it live). */
export function scaleFixture(fixture: Fixture, factor: number): Fixture {
  return {
    ...fixture,
    steps: fixture.steps.map((s) => ("after_ms" in s && s.after_ms !== undefined ? { ...s, after_ms: Math.round(s.after_ms * factor) } : s)),
  };
}
