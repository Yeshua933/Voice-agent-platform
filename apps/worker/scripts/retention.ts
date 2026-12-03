// Run the retention job once now (the worker also runs it every 6 hours).
// Usage: npm run retention -w apps/worker
import { connectionString, createPool, loadConfig } from "@vap/db";
import { runRetention } from "../src/retention.js";

const pool = createPool(connectionString(loadConfig(), "runtime"));
try {
  const result = await runRetention(pool);
  console.log(`Retention: purged the content of ${result.calls} call(s) (${result.lines} transcript lines).`);
} finally {
  await pool.end();
}
