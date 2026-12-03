// Queue a call for scoring again (e.g. after changing the rubric), or score it right now.
// Usage: npm run score -w apps/worker -- <callId> [--now]
import { eq } from "drizzle-orm";
import { connectionString, createPool, loadConfig, schema, withAdmin } from "@vap/db";
import { reviewerFromEnv } from "@vap/scoring";
import { enqueue } from "../src/queue.js";
import { scoreCall } from "../src/score-call.js";

const [callId, flag] = process.argv.slice(2);
if (!callId) {
  console.error("Usage: npm run score -w apps/worker -- <callId> [--now]");
  process.exit(1);
}
const pool = createPool(connectionString(loadConfig(), "runtime"));
try {
  const [call] = await withAdmin(pool, (db) => db.select({ tenantId: schema.calls.tenantId }).from(schema.calls).where(eq(schema.calls.id, callId)));
  if (!call) throw new Error(`No call ${callId}`);
  if (flag === "--now") {
    console.log(await scoreCall(pool, reviewerFromEnv(), call.tenantId, callId));
  } else {
    await enqueue(pool, call.tenantId, callId);
    console.log(`Queued call ${callId} for scoring.`);
  }
} finally {
  await pool.end();
}
