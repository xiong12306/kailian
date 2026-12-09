import type { IncomingMessage, ServerResponse } from "node:http";
import { MAX_CHANGES, SYNCED_TABLES, type ApiError, type Change, type SyncedTable, type SyncRequest } from "./protocol.ts";
import { HttpError, type Store } from "./store.ts";

const MAX_JSON_BYTES = 6 * 1024 * 1024;
// Credentials and a password are all these carry; a small cap keeps scrypt from being fed megabytes.
const MAX_AUTH_BYTES = 4 * 1024;
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const MAX_DATA_BYTES = 20 * 1024;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
// Stored and served back with the bytes, so only photo types: text/html or SVG would make a blob URL a page.
const IMAGE_TYPE = /^image\/(jpeg|png|webp|heic|heif)$/;
const RATE_WINDOW = 10 * 60 * 1000;
const RATE_MAX_PER_IP = 10;
const RATE_MAX_PER_USERNAME = 20;
const RATE_MAX_KEYS = 50_000;

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Authorization,Content-Type",
  "Cache-Control": "no-store",
};

const bad = (): HttpError => new HttpError(400, "请求不合法");

function send(res: ServerResponse, status: number, body?: object): void {
  if (body === undefined) {
    res.writeHead(status, HEADERS).end();
    return;
  }
  res.writeHead(status, { ...HEADERS, "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify(body));
}

/** Reads the whole body. Past `limit` it keeps draining so the client gets the 413 instead of a reset connection. */
async function readBody(req: IncomingMessage, limit: number, tooBig: string): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size <= limit) chunks.push(chunk);
  }
  if (size > limit) throw new HttpError(413, tooBig);
  return Buffer.concat(chunks);
}

async function readJson(req: IncomingMessage, limit = MAX_JSON_BYTES): Promise<Record<string, unknown>> {
  const text = (await readBody(req, limit, "请求太大了")).toString("utf8");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw bad();
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw bad();
  return body as Record<string, unknown>;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Checks the whole request up front, so an invalid one is never partly applied. */
function parseSyncRequest(body: Record<string, unknown>): SyncRequest {
  const { cursor, changes } = body;
  if (typeof cursor !== "number" || !Number.isSafeInteger(cursor) || cursor < 0) throw bad();
  if (!Array.isArray(changes) || changes.length > MAX_CHANGES) throw bad();
  return {
    cursor,
    changes: changes.map((raw: unknown): Change => {
      if (!isPlainObject(raw)) throw bad();
      const { table, id, updatedAt, deleted, data } = raw;
      if (typeof table !== "string" || !(SYNCED_TABLES as readonly string[]).includes(table)) throw bad();
      if (typeof id !== "string" || !ID.test(id)) throw bad();
      if (typeof updatedAt !== "number" || !Number.isSafeInteger(updatedAt) || updatedAt < 0) throw bad();
      if (typeof deleted !== "boolean") throw bad();
      if (deleted) return { table: table as SyncedTable, id, updatedAt, deleted };
      if (!isPlainObject(data) || Buffer.byteLength(JSON.stringify(data)) > MAX_DATA_BYTES) throw bad();
      // The file a photo record points at; the store deletes the photo's other files by it.
      if (table === "photos" && (typeof data.blobKey !== "string" || !ID.test(data.blobKey))) throw bad();
      return { table: table as SyncedTable, id, updatedAt, deleted, data };
    }),
  };
}

const tooMany = (): HttpError => new HttpError(429, "试得太频繁了，过一会儿再试");

/**
 * Counts events per key over a sliding 10-minute window. In memory: a restart resets the counts, which is fine for
 * slowing down password guessing. Past RATE_MAX_KEYS live keys it refuses everyone rather than grow without bound.
 */
export function createLimiter(now: () => number, max: number): { check(key: string): void; record(key: string): void } {
  const events = new Map<string, number[]>();
  const recent = (key: string, t: number): number[] => (events.get(key) ?? []).filter((x) => t - x < RATE_WINDOW);
  return {
    check(key) {
      const t = now();
      if (events.size > RATE_MAX_KEYS) {
        for (const [k, times] of events) if (times.every((x) => t - x >= RATE_WINDOW)) events.delete(k);
        if (events.size > RATE_MAX_KEYS) throw tooMany();
      }
      if (recent(key, t).length >= max) throw tooMany();
    },
    record(key) {
      const t = now();
      events.set(key, [...recent(key, t), t]);
    },
  };
}

/** The rate-limit key of an address. An IPv6 client usually holds a whole /64, so that is what gets counted. */
function addressKey(ip: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1];
  if (!ip.includes(":")) return ip;
  const halves = ip.replace(/%.*$/, "").split("::");
  if (halves.length > 2) throw new Error(`not an IPv6 address: ${ip}`);
  const head = halves[0] === "" ? [] : halves[0].split(":");
  const tail = halves.length === 2 && halves[1] !== "" ? halves[1].split(":") : [];
  // A dotted IPv4 tail stands for two groups.
  const groupCount = (groups: string[]) => groups.reduce((n, g) => n + (g.includes(".") ? 2 : 1), 0);
  const zeros = halves.length === 2 ? 8 - groupCount(head) - groupCount(tail) : 0;
  const groups = [...head, ...Array<string>(zeros).fill("0"), ...tail].slice(0, 4);
  if (groups.length < 4 || !groups.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) throw new Error(`not an IPv6 address: ${ip}`);
  return `${groups.map((g) => parseInt(g, 16).toString(16)).join(":")}::/64`;
}

export function createApp(store: Store, now: () => number = Date.now): (req: IncomingMessage, res: ServerResponse) => void {
  const byAddress = createLimiter(now, RATE_MAX_PER_IP);
  // Failed logins per username, so guessing one account's password from many addresses is slow too.
  const byUsername = createLimiter(now, RATE_MAX_PER_USERNAME);

  function rateLimit(req: IncomingMessage): void {
    const header = req.headers["x-real-ip"];
    const ip = typeof header === "string" ? header : req.socket.remoteAddress;
    if (ip === undefined) throw new Error("request has no remote address");
    const key = addressKey(ip);
    byAddress.check(key);
    byAddress.record(key);
  }

  function auth(req: IncomingMessage): { userId: number; token: string } {
    const match = /^Bearer (\S+)$/.exec(req.headers.authorization ?? "");
    const userId = match ? store.userOf(match[1], now()) : null;
    if (!match || userId === null) throw new HttpError(401, "请重新登录");
    return { userId, token: match[1] };
  }

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    const method = req.method;

    if (method === "OPTIONS") return send(res, 204);

    if (method === "POST" && path === "/register") {
      rateLimit(req);
      const body = await readJson(req, MAX_AUTH_BYTES);
      return send(res, 200, store.register(body.username, body.password, body.invite, now()));
    }
    if (method === "POST" && path === "/login") {
      rateLimit(req);
      const body = await readJson(req, MAX_AUTH_BYTES);
      const name = typeof body.username === "string" ? body.username.toLowerCase() : null;
      if (name !== null) byUsername.check(name);
      let session;
      try {
        session = store.login(body.username, body.password, now());
      } catch (err) {
        if (name !== null && err instanceof HttpError && err.status === 401) byUsername.record(name);
        throw err;
      }
      return send(res, 200, session);
    }
    if (method === "POST" && path === "/logout") {
      store.logout(auth(req).token);
      return send(res, 204);
    }
    if (method === "GET" && path === "/me") {
      return send(res, 200, { username: store.username(auth(req).userId) });
    }
    if (method === "POST" && path === "/sync") {
      const { userId } = auth(req);
      const request = parseSyncRequest(await readJson(req));
      return send(res, 200, store.sync(userId, request, now()));
    }
    if (method === "DELETE" && path === "/account") {
      const { userId } = auth(req);
      // It checks a password, so it is limited like login.
      rateLimit(req);
      const body = await readJson(req, MAX_AUTH_BYTES);
      store.deleteAccount(userId, body.password);
      return send(res, 204);
    }

    const blob = /^\/blobs\/([^/]+)$/.exec(path);
    if (blob && (method === "GET" || method === "PUT")) {
      const { userId } = auth(req);
      // Raw match, not decoded: "%2F" and "." fail here, so the id can never leave the user's folder.
      const id = blob[1];
      if (!ID.test(id)) throw bad();
      if (method === "GET") {
        const found = store.getBlob(userId, id);
        if (!found) throw new HttpError(404, "没有找到");
        res
          .writeHead(200, {
            ...HEADERS,
            "Content-Type": found.type,
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
          })
          .end(found.bytes);
        return;
      }
      const type = req.headers["content-type"] ?? "";
      if (!IMAGE_TYPE.test(type)) throw bad();
      const bytes = await readBody(req, MAX_PHOTO_BYTES, "照片太大了");
      if (bytes.length === 0) throw bad();
      store.putBlob(userId, id, type, bytes, now());
      return send(res, 204);
    }

    throw new HttpError(404, "没有找到");
  }

  return (req, res) => {
    handle(req, res).catch((err: unknown) => {
      if (err instanceof HttpError) {
        send(res, err.status, { error: err.message } satisfies ApiError);
        return;
      }
      console.error(err);
      if (res.headersSent) {
        res.destroy();
        return;
      }
      send(res, 500, { error: "服务器出错了" } satisfies ApiError);
    });
  };
}
