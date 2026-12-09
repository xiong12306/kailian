import { createServer } from "node:http";
import { createApp } from "./app.ts";
import { openStore } from "./store.ts";

// Production runs this file directly: node --experimental-sqlite --experimental-strip-types server/main.ts serve
const DAY = 24 * 60 * 60 * 1000;

function dataDir(): string {
  const dir = process.env.DATA_DIR;
  if (!dir) throw new Error("DATA_DIR is not set");
  return dir;
}

function serve(): void {
  const port = Number(process.env.PORT ?? 3200);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) throw new Error(`PORT is not a valid port: ${process.env.PORT}`);
  const store = openStore(dataDir());
  store.backup(Date.now());
  const timer = setInterval(() => store.backup(Date.now()), DAY);
  // Only nginx on this machine talks to us; it sets X-Real-IP, which the rate limit trusts.
  const server = createServer(createApp(store)).listen(port, "127.0.0.1", () => {
    console.log(`kailian-api listening on 127.0.0.1:${port}`);
  });
  process.on("SIGTERM", () => {
    clearInterval(timer);
    server.close(() => store.close());
  });
}

function invite(count: number): void {
  if (!Number.isInteger(count) || count < 1) throw new Error(`invite count must be a positive integer, got ${count}`);
  const store = openStore(dataDir());
  for (let i = 0; i < count; i++) console.log(store.createInvite());
  store.close();
}

const [command, arg] = process.argv.slice(2);
if (command === "serve") serve();
else if (command === "invite") invite(arg === undefined ? 1 : Number(arg));
else throw new Error(`unknown command: ${command ?? "(none)"}; use "serve" or "invite [n]"`);
