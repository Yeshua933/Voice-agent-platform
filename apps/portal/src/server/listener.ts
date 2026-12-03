// One LISTEN connection per portal process, shared by every open stream.
// Postgres → portal is LISTEN/NOTIFY; portal → browser is Server-Sent Events.
import { EventEmitter } from "node:events";
import pg from "pg";
import { NOTIFY_CHANNEL, connectionString, loadConfig, type CallNotification } from "@vap/db";

const g = globalThis as typeof globalThis & { __vapListener?: EventEmitter };

function start(): EventEmitter {
  const bus = new EventEmitter();
  bus.setMaxListeners(0);
  const connect = async () => {
    // The listening connection uses the runtime login; LISTEN needs no table rights.
    const client = new pg.Client({ connectionString: connectionString(loadConfig(), "runtime") });
    client.on("notification", (msg) => {
      try {
        bus.emit("notification", JSON.parse(msg.payload ?? "") as CallNotification);
      } catch {
        console.error("Ignoring malformed call notification");
      }
    });
    client.on("error", (error) => {
      console.error(`Listener connection lost (${error.message}); reconnecting in 1 s`);
      client.end().catch(() => undefined);
      setTimeout(() => void connect(), 1000);
      bus.emit("reconnect");
    });
    try {
      await client.connect();
      await client.query(`LISTEN ${NOTIFY_CHANNEL}`);
    } catch (error) {
      console.error(`Could not listen (${(error as Error).message}); retrying in 2 s`);
      setTimeout(() => void connect(), 2000);
    }
  };
  void connect();
  return bus;
}

export const listener = (g.__vapListener ??= start());
