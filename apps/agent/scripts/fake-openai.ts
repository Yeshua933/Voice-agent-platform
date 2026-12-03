// Run the fake OpenAI Realtime server (packages/fake-realtime) for local smoke checks.
// It answers accept/reject with 200 and, on the sideband socket, replays a fixture.
//
// Usage: npm run fake-openai -w apps/agent   (listens on 127.0.0.1:3198)
//   FAKE_OPENAI_FIXTURE=qa | tool-call | hangup-mid-answer   (default qa; FAKE_OPENAI_SCENARIO=tool also works)
//   FAKE_OPENAI_SPEED=1   (2 = twice as slow, 0.5 = twice as fast)
// Point the agent at it with OPENAI_API_BASE=http://127.0.0.1:3198/v1 and
// OPENAI_REALTIME_URL=ws://127.0.0.1:3198/v1/realtime in .env.
import { fixtureNames, loadFixture, scaleFixture, startFakeRealtime } from "@vap/fake-realtime";

const name = process.env.FAKE_OPENAI_FIXTURE ?? (process.env.FAKE_OPENAI_SCENARIO === "tool" ? "tool-call" : "qa");
if (!fixtureNames().includes(name)) throw new Error(`Unknown fixture "${name}". Choose one of: ${fixtureNames().join(", ")}`);
const speed = Number(process.env.FAKE_OPENAI_SPEED ?? 1);
const fake = await startFakeRealtime({
  fixture: scaleFixture(loadFixture(name), speed),
  port: Number(process.env.FAKE_OPENAI_PORT ?? 3198),
  log: (line) => console.log(line),
});
console.log(`Fake OpenAI replaying "${name}" on ${fake.apiBase} and ${fake.realtimeUrl}`);
