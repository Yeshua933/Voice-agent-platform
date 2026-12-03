// Dev helper: print every call notification, as the portal will receive them.
// Usage: npm run listen -w @vap/db
import pg from "pg";
import { connectionString, loadConfig } from "../src/config.js";
import { NOTIFY_CHANNEL } from "../src/notify.js";

const client = new pg.Client({ connectionString: connectionString(loadConfig(), "owner") });
await client.connect();
client.on("error", (error) => {
  console.error(`Connection lost (${error.message}). Run the listener again.`);
  process.exit(1);
});
client.on("notification", (msg) => console.log(new Date().toISOString(), msg.payload));
await client.query(`LISTEN ${NOTIFY_CHANNEL}`);
console.log(`Listening on "${NOTIFY_CHANNEL}". Ctrl+C to stop.`);
