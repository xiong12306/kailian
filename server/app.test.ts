// @vitest-environment node
import { randomBytes, scryptSync } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp, createLimiter } from "./app.ts";
import type { Change, SyncResponse } from "./protocol.ts";
import { openStore, type Store } from "./store.ts";

const DAY = 24 * 60 * 60 * 1000;
const PASSWORD = "password1";

let dir: string;
let store: Store;
let server: Server;
let base: string;
let now: number;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "kailian-server-"));
  store = openStore(dir);
  now = Date.UTC(2026, 11, 1, 12);
  server = createServer(createApp(store, () => now));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  store.close();
  rmSync(dir, { recursive: true });
});

interface Reply {
  status: number;
  headers: Headers;
  // oxlint-disable-next-line typescript/no-explicit-any -- test responses are inspected ad hoc
  body: any;
}

async function call(
  method: string,
  path: string,
  opts: { token?: string; json?: unknown; raw?: Uint8Array; headers?: Record<string, string> } = {},
): Promise<Reply> {
  const headers: Record<string, string> = { ...opts.headers };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  let body: string | Uint8Array | undefined;
  if (opts.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.json);
  } else if (opts.raw) {
    body = opts.raw;
  }
  const res = await fetch(base + path, { method, headers, body });
  const type = res.headers.get("Content-Type") ?? "";
  const parsed = type.startsWith("application/json") ? await res.json() : new Uint8Array(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, body: parsed };
}

/** Looks into the server's database next to the store's own connection. */
function rawDb<T>(fn: (d: DatabaseSync) => T): T {
  const d = new DatabaseSync(join(dir, "kailian.db"));
  try {
    return fn(d);
  } finally {
    d.close();
  }
}

// Each registration comes from its own address so tests do not trip the rate limit.
let ipCounter = 0;
function register(json: Record<string, unknown>): Promise<Reply> {
  return call("POST", "/register", { json, headers: { "X-Real-IP": `198.51.100.${++ipCounter}` } });
}

async function signup(username: string): Promise<string> {
  const res = await register({ username, password: PASSWORD, invite: store.createInvite() });
  expect(res.status).toBe(200);
  return res.body.token;
}

function meal(id: string, updatedAt: number, name = id): Change {
  return { table: "meals", id, updatedAt, deleted: false, data: { id, name } };
}

async function sync(token: string, cursor: number, changes: Change[] = []): Promise<SyncResponse> {
  const res = await call("POST", "/sync", { token, json: { cursor, changes } });
  expect(res.status).toBe(200);
  return res.body;
}

describe("register", () => {
  it("needs a valid, unused invite and a unique, well-formed username", async () => {
    const noCode = await register({ username: "alice", password: PASSWORD });
    expect(noCode.status).toBe(403);
    expect(typeof noCode.body.error).toBe("string");
    const wrongCode = await register({ username: "alice", password: PASSWORD, invite: "nope" });
    expect(wrongCode.status).toBe(403);

    const invite = store.createInvite();
    const ok = await register({ username: "Alice", password: PASSWORD, invite });
    expect(ok.status).toBe(200);
    expect(typeof ok.body.token).toBe("string");
    expect(ok.body.username).toBe("Alice");

    const reused = await register({ username: "bob", password: PASSWORD, invite });
    expect(reused.status).toBe(403);

    const sameName = await register({ username: "aLICE", password: PASSWORD, invite: store.createInvite() });
    expect(sameName.status).toBe(409);

    for (const username of ["ab", "a".repeat(21), "bad name", "x/y"]) {
      const res = await register({ username, password: PASSWORD, invite: store.createInvite() });
      expect(res.status).toBe(400);
    }
    for (const password of ["short", "p".repeat(73)]) {
      const res = await register({ username: "carol", password, invite: store.createInvite() });
      expect(res.status).toBe(400);
    }
    // Chinese usernames are allowed.
    const chinese = await register({ username: "小明_01", password: PASSWORD, invite: store.createInvite() });
    expect(chinese.status).toBe(200);
  });
});

describe("login", () => {
  it("accepts the right password and answers wrong password and unknown user the same way", async () => {
    await signup("alice");
    const ok = await call("POST", "/login", { json: { username: "ALICE", password: PASSWORD } });
    expect(ok.status).toBe(200);
    expect(typeof ok.body.token).toBe("string");
    expect(ok.body.username).toBe("alice");

    const wrong = await call("POST", "/login", { json: { username: "alice", password: "wrong-password" } });
    const unknown = await call("POST", "/login", { json: { username: "nobody", password: PASSWORD } });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error).toBe("用户名或密码不对");
    expect(unknown.body.error).toBe(wrong.body.error);
  });

  it("rate-limits by X-Real-IP: the 11th attempt in 10 minutes is 429", async () => {
    await signup("alice");
    const headers = { "X-Real-IP": "203.0.113.7" };
    for (let i = 0; i < 10; i++) {
      const res = await call("POST", "/login", { json: { username: "alice", password: "wrong-password" }, headers });
      expect(res.status).toBe(401);
    }
    const blocked = await call("POST", "/login", { json: { username: "alice", password: "wrong-password" }, headers });
    expect(blocked.status).toBe(429);
    // Another address is not affected.
    const other = await call("POST", "/login", { json: { username: "alice", password: PASSWORD }, headers: { "X-Real-IP": "203.0.113.8" } });
    expect(other.status).toBe(200);
    // The window slides.
    now += 11 * 60 * 1000;
    const later = await call("POST", "/login", { json: { username: "alice", password: PASSWORD }, headers });
    expect(later.status).toBe(200);
  });

  it("counts an IPv6 /64 as one address", async () => {
    await signup("alice");
    const attempt = (ip: string) => call("POST", "/login", { json: { username: "alice", password: "wrong-password" }, headers: { "X-Real-IP": ip } });
    for (let i = 1; i <= 10; i++) expect((await attempt(`2001:db8:1:2::${i}`)).status).toBe(401);
    expect((await attempt("2001:0db8:0001:0002:ffff:1:2:3")).status).toBe(429);
    expect((await attempt("2001:db8:1:3::1")).status).toBe(401);
  });

  it("limits failed logins per username to 20 in 10 minutes, from any address", async () => {
    await signup("alice");
    for (let i = 1; i <= 20; i++) {
      const res = await call("POST", "/login", { json: { username: "alice", password: "wrong-password" }, headers: { "X-Real-IP": `192.0.2.${i}` } });
      expect(res.status).toBe(401);
    }
    const blocked = await call("POST", "/login", { json: { username: "ALICE", password: PASSWORD }, headers: { "X-Real-IP": "192.0.2.100" } });
    expect(blocked.status).toBe(429);
    now += 11 * 60 * 1000;
    const later = await call("POST", "/login", { json: { username: "alice", password: PASSWORD }, headers: { "X-Real-IP": "192.0.2.100" } });
    expect(later.status).toBe(200);
  });
});

describe("rate limiter", () => {
  it("refuses everyone while it tracks more than 50 000 keys, until old ones expire", () => {
    let t = 0;
    const limiter = createLimiter(() => t, 10);
    for (let i = 0; i <= 50_000; i++) limiter.record(`k${i}`);
    expect(() => limiter.check("new")).toThrow(expect.objectContaining({ status: 429 }));
    t += 11 * 60 * 1000;
    limiter.check("new");
  });
});

describe("tokens", () => {
  it("rejects missing, bogus, logged-out and stale tokens", async () => {
    for (const token of [undefined, "bogus"]) {
      for (const [method, path] of [["GET", "/me"], ["POST", "/sync"], ["GET", "/blobs/x"]] as const) {
        const res = await call(method, path, { token, json: method === "POST" ? { cursor: 0, changes: [] } : undefined });
        expect(res.status).toBe(401);
        expect(res.body.error).toBe("请重新登录");
      }
    }

    const token = await signup("alice");
    const me = await call("GET", "/me", { token });
    expect(me.status).toBe(200);
    expect(me.body).toEqual({ username: "alice" });

    expect((await call("POST", "/logout", { token })).status).toBe(204);
    expect((await call("GET", "/me", { token })).status).toBe(401);

    const fresh = (await call("POST", "/login", { json: { username: "alice", password: PASSWORD } })).body.token;
    now += 89 * DAY;
    expect((await call("GET", "/me", { token: fresh })).status).toBe(200);
    // Using it refreshed last_used_at, so 91 days are counted from here.
    now += 91 * DAY;
    expect((await call("GET", "/me", { token: fresh })).status).toBe(401);
  });
});

describe("sync", () => {
  it("round-trips changes between devices", async () => {
    const token = await signup("alice");
    const pushed = await sync(token, 0, [meal("a", 100), meal("b", 100)]);
    expect(pushed.changes).toEqual([]);
    expect(pushed.cursor).toBeGreaterThan(0);
    expect(pushed.more).toBe(false);

    const pulled = await sync(token, 0);
    expect(pulled.changes).toEqual([meal("a", 100), meal("b", 100)]);
    expect(pulled.more).toBe(false);

    const again = await sync(token, pulled.cursor);
    expect(again.changes).toEqual([]);
    expect(again.cursor).toBe(pulled.cursor);
  });

  it("keeps only newer writes; on a tie the first one stays, and a rejected push gets the stored version back", async () => {
    const token = await signup("alice");
    const first = await sync(token, 0, [meal("a", 200, "new")]);

    const older = await sync(token, first.cursor, [meal("a", 100, "old")]);
    expect(older.changes).toEqual([meal("a", 200, "new")]);
    expect(older.cursor).toBe(first.cursor);
    expect(older.more).toBe(false);

    const tie = await sync(token, first.cursor, [meal("a", 200, "tie")]);
    expect(tie.changes).toEqual([meal("a", 200, "new")]);
    expect((await sync(token, 0)).changes).toEqual([meal("a", 200, "new")]);

    // Already in the pulled page: not repeated.
    expect((await sync(token, 0, [meal("a", 100, "old")])).changes).toEqual([meal("a", 200, "new")]);
  });

  it("clamps future timestamps to the server clock", async () => {
    const token = await signup("alice");
    await sync(token, 0, [meal("a", now + 10 * DAY)]);
    const [row] = (await sync(token, 0)).changes;
    expect(row.updatedAt).toBe(now);
  });

  it("stores deletes as tombstones without data", async () => {
    const token = await signup("alice");
    await sync(token, 0, [meal("a", 100)]);
    await sync(token, 0, [{ table: "meals", id: "a", updatedAt: 150, deleted: true }]);
    const { changes } = await sync(token, 0);
    expect(changes).toEqual([{ table: "meals", id: "a", updatedAt: 150, deleted: true }]);
    expect("data" in changes[0]).toBe(false);
  });

  it("pages at 500 changes", async () => {
    const token = await signup("alice");
    const rows = Array.from({ length: 501 }, (_, i) => meal(`m${i}`, 100));
    await sync(token, 0, rows.slice(0, 300));
    await sync(token, 0, rows.slice(300));

    const first = await sync(token, 0);
    expect(first.changes).toHaveLength(500);
    expect(first.more).toBe(true);
    const second = await sync(token, first.cursor);
    expect(second.changes).toEqual([rows[500]]);
    expect(second.more).toBe(false);
    expect((await sync(token, second.cursor)).changes).toEqual([]);
  });

  it("pulls before applying the request's own changes", async () => {
    const token = await signup("alice");
    await sync(token, 0, [meal("x", 100)]);
    const res = await sync(token, 0, [meal("y", 100)]);
    expect(res.changes).toEqual([meal("x", 100)]);
    expect((await sync(token, res.cursor)).changes).toEqual([]);
  });

  it("isolates accounts", async () => {
    const a = await signup("alice");
    const b = await signup("bob");
    await sync(a, 0, [meal("same", 100, "alice's")]);
    const png = new Uint8Array([137, 80, 78, 71]);
    expect((await call("PUT", "/blobs/p1", { token: a, raw: png, headers: { "Content-Type": "image/png" } })).status).toBe(204);

    expect((await sync(b, 0)).changes).toEqual([]);
    await sync(b, 0, [meal("same", 300, "bob's")]);
    expect((await sync(a, 0)).changes).toEqual([meal("same", 100, "alice's")]);
    expect((await sync(b, 0)).changes).toEqual([meal("same", 300, "bob's")]);
    expect((await call("GET", "/blobs/p1", { token: b })).status).toBe(404);
  });

  it("rejects invalid requests as a whole", async () => {
    const token = await signup("alice");
    const bad: unknown[] = [
      { table: "settings", id: "a", updatedAt: 1, deleted: false, data: {} },
      { table: "users", id: "a", updatedAt: 1, deleted: false, data: {} },
      { table: "meals", id: "../x", updatedAt: 1, deleted: false, data: {} },
      { table: "meals", id: "a".repeat(65), updatedAt: 1, deleted: false, data: {} },
      { table: "meals", id: "a", updatedAt: 1, deleted: false },
      { table: "meals", id: "a", updatedAt: 1, deleted: false, data: { blob: "x".repeat(20 * 1024) } },
      { table: "photos", id: "p", updatedAt: 1, deleted: false, data: { id: "p" } },
      { table: "photos", id: "p", updatedAt: 1, deleted: false, data: { id: "p", blobKey: "../x" } },
    ];
    for (const change of bad) {
      const res = await call("POST", "/sync", { token, json: { cursor: 0, changes: [meal("ok", 1), change] } });
      expect(res.status).toBe(400);
      expect(typeof res.body.error).toBe("string");
    }
    const tooMany = Array.from({ length: 501 }, (_, i) => meal(`m${i}`, 1));
    expect((await call("POST", "/sync", { token, json: { cursor: 0, changes: tooMany } })).status).toBe(400);
    expect((await call("POST", "/sync", { token, json: { changes: [] } })).status).toBe(400);
    expect((await call("POST", "/sync", { token, raw: new TextEncoder().encode("{not json") })).status).toBe(400);

    const after = await sync(token, 0);
    expect(after.changes).toEqual([]);
    expect(after.cursor).toBe(0);

    // Just under the 20 KB limit is fine.
    await sync(token, 0, [{ table: "meals", id: "a", updatedAt: 1, deleted: false, data: { blob: "x".repeat(19 * 1024) } }]);
  });

  it("refuses new data past 50 MB per account, but still takes deletes", async () => {
    const userId = store.userOf(await signup("alice"), now) as number;
    const row = (i: number): Change => {
      const id = `r${String(i).padStart(5, "0")}`;
      return { table: "meals", id, updatedAt: 1, deleted: false, data: { id, pad: "x".repeat(20_000) } };
    };
    const size = Buffer.byteLength(JSON.stringify(row(0).data));
    const fits = Math.floor((50 * 1024 * 1024) / size);
    for (let from = 0; from < fits; from += 500) {
      store.sync(userId, { cursor: 0, changes: Array.from({ length: Math.min(500, fits - from) }, (_, i) => row(from + i)) }, now);
    }
    expect(() => store.sync(userId, { cursor: 0, changes: [row(fits)] }, now)).toThrow(expect.objectContaining({ status: 413 }));
    store.sync(userId, { cursor: 0, changes: [{ table: "meals", id: "r00000", updatedAt: 2, deleted: true }] }, now);
    // The delete freed room for one more.
    store.sync(userId, { cursor: 0, changes: [row(fits)] }, now);
  });

  it("answers 401 for a user that no longer exists", async () => {
    expect(() => store.sync(999, { cursor: 0, changes: [] }, now)).toThrow(expect.objectContaining({ status: 401 }));
    expect(() => store.putBlob(999, "p", "image/png", Buffer.from([1]), now)).toThrow(expect.objectContaining({ status: 401 }));
  });
});

describe("blobs", () => {
  it("stores photos per account and drops them with their tombstone", async () => {
    const token = await signup("alice");
    const bytes = new Uint8Array([255, 216, 255, 224, 1, 2, 3]);
    const put = await call("PUT", "/blobs/2026-12-01-front-1", { token, raw: bytes, headers: { "Content-Type": "image/jpeg" } });
    expect(put.status).toBe(204);

    const got = await call("GET", "/blobs/2026-12-01-front-1", { token });
    expect(got.status).toBe(200);
    expect(got.headers.get("Content-Type")).toBe("image/jpeg");
    expect(got.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(got.headers.get("Content-Security-Policy")).toBe("default-src 'none'; sandbox");
    expect(got.headers.get("Cache-Control")).toBe("no-store");
    expect(Array.from(got.body as Uint8Array)).toEqual(Array.from(bytes));

    for (const type of ["text/html", "image/svg+xml", "image/gif"]) {
      const res = await call("PUT", "/blobs/evil", { token, raw: bytes, headers: { "Content-Type": type } });
      expect(res.status).toBe(400);
    }
    for (const type of ["image/png", "image/webp", "image/heic", "image/heif"]) {
      expect((await call("PUT", "/blobs/fine", { token, raw: bytes, headers: { "Content-Type": type } })).status).toBe(204);
    }
    const empty = await call("PUT", "/blobs/empty", { token, raw: new Uint8Array(0), headers: { "Content-Type": "image/png" } });
    expect(empty.status).toBe(400);
    const big = await call("PUT", "/blobs/big", { token, raw: new Uint8Array(4 * 1024 * 1024 + 1), headers: { "Content-Type": "image/png" } });
    expect(big.status).toBe(413);
    expect((await call("GET", "/blobs/big", { token })).status).toBe(404);
    const traversal = await call("PUT", "/blobs/..%2Fx", { token, raw: bytes, headers: { "Content-Type": "image/png" } });
    expect(traversal.status).toBe(400);

    await sync(token, 0, [{ table: "photos", id: "2026-12-01-front", updatedAt: 100, deleted: true }]);
    expect((await call("GET", "/blobs/2026-12-01-front-1", { token })).status).toBe(404);
  });

  it("keeps only the file the photo record points at", async () => {
    const token = await signup("alice");
    const put = (key: string, byte: number) =>
      call("PUT", `/blobs/${key}`, { token, raw: new Uint8Array([byte]), headers: { "Content-Type": "image/jpeg" } });
    const photo = (updatedAt: number): Change => ({
      table: "photos", id: "2026-12-01-front", updatedAt, deleted: false,
      data: { id: "2026-12-01-front", date: "2026-12-01", view: "front", blobKey: `2026-12-01-front-${updatedAt}` },
    });
    const status = async (key: string) => (await call("GET", `/blobs/${key}`, { token })).status;

    await put("2026-12-01-front-100", 1);
    await sync(token, 0, [photo(100)]);
    await put("2026-12-01-front-200", 2);
    await sync(token, 0, [photo(200)]);
    expect(await status("2026-12-01-front-100")).toBe(404);
    expect(await status("2026-12-01-front-200")).toBe(200);

    // An older photo pushed later loses; the record keeps pointing at the newer file.
    await put("2026-12-01-front-150", 3);
    const stale = await sync(token, 0, [photo(150)]);
    expect(stale.changes).toEqual([photo(200)]);
    expect(await status("2026-12-01-front-200")).toBe(200);

    await sync(token, 0, [{ table: "photos", id: "2026-12-01-front", updatedAt: 300, deleted: true }]);
    expect(await status("2026-12-01-front-200")).toBe(404);
    expect(await status("2026-12-01-front-150")).toBe(404);
  });

  it("refuses a new file past 5000 per account", async () => {
    const token = await signup("alice");
    const userId = store.userOf(token, now) as number;
    for (let i = 0; i < 5000; i++) store.putBlob(userId, `p${i}`, "image/png", Buffer.from([1]), now);
    const opts = { token, raw: new Uint8Array([1]), headers: { "Content-Type": "image/png" } };
    expect((await call("PUT", "/blobs/new", opts)).status).toBe(413);
    expect((await call("PUT", "/blobs/p0", opts)).status).toBe(204);
    // Writing 5000 files takes a while on a slow disk.
  }, 60_000);
});

describe("account deletion", () => {
  it("needs the password and removes everything", async () => {
    const token = await signup("alice");
    await sync(token, 0, [meal("a", 100)]);
    await call("PUT", "/blobs/p1", { token, raw: new Uint8Array([1, 2]), headers: { "Content-Type": "image/png" } });
    const blobDirs = readdirSync(join(dir, "blobs"));
    expect(blobDirs).toHaveLength(1);
    const userBlobs = join(dir, "blobs", blobDirs[0]);
    expect(existsSync(join(userBlobs, "p1"))).toBe(true);

    const wrong = await call("DELETE", "/account", { token, json: { password: "wrong-password" } });
    expect(wrong.status).toBe(401);
    expect((await call("GET", "/me", { token })).status).toBe(200);

    expect((await call("DELETE", "/account", { token, json: { password: PASSWORD } })).status).toBe(204);
    expect((await call("GET", "/me", { token })).status).toBe(401);
    expect(existsSync(userBlobs)).toBe(false);

    const reused = await register({ username: "alice", password: PASSWORD, invite: "used" });
    expect(reused.status).toBe(403);
    const again = await signup("alice");
    expect((await sync(again, 0)).changes).toEqual([]);
    // Ids are never reused, so a new account cannot inherit anything keyed by the old id.
    await call("PUT", "/blobs/p1", { token: again, raw: new Uint8Array([1]), headers: { "Content-Type": "image/png" } });
    expect(readdirSync(join(dir, "blobs"))).not.toContain(blobDirs[0]);
  });

  it("is rate-limited by address", async () => {
    const token = await signup("alice");
    const headers = { "X-Real-IP": "203.0.113.20" };
    for (let i = 0; i < 10; i++) {
      expect((await call("DELETE", "/account", { token, json: { password: "wrong-password" }, headers })).status).toBe(401);
    }
    expect((await call("DELETE", "/account", { token, json: { password: PASSWORD }, headers })).status).toBe(429);
  });
});

describe("http", () => {
  it("answers CORS preflight and tags every response", async () => {
    const pre = await fetch(base + "/sync", { method: "OPTIONS" });
    expect(pre.status).toBe(204);
    expect(pre.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(pre.headers.get("Access-Control-Allow-Methods")).toBe("GET,POST,PUT,DELETE,OPTIONS");
    expect(pre.headers.get("Access-Control-Allow-Headers")).toBe("Authorization,Content-Type");
    expect(pre.headers.get("Cache-Control")).toBe("no-store");

    expect((await call("GET", "/me")).headers.get("Access-Control-Allow-Origin")).toBe("*");
    const missing = await call("GET", "/nowhere");
    expect(missing.status).toBe(404);
    expect(missing.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(missing.headers.get("Cache-Control")).toBe("no-store");
    expect((await call("GET", "/me", { token: await signup("alice") })).headers.get("Cache-Control")).toBe("no-store");
  });

  it("caps the body of register, login and account deletion at 4 KB", async () => {
    const big = "x".repeat(4 * 1024);
    expect((await register({ username: "alice", password: PASSWORD, invite: big })).status).toBe(413);
    expect((await call("POST", "/login", { json: { username: "alice", password: big } })).status).toBe(413);
    const token = await signup("alice");
    expect((await call("DELETE", "/account", { token, json: { password: big } })).status).toBe(413);
  });
});

describe("backup", () => {
  it("writes one file per day and keeps the last 7", () => {
    store.backup(now);
    expect(readdirSync(join(dir, "backups"))).toEqual(["kailian-20261201.db"]);
    store.backup(now + 60 * 1000);
    expect(readdirSync(join(dir, "backups"))).toEqual(["kailian-20261201.db"]);

    for (let i = 1; i < 9; i++) store.backup(now + i * DAY);
    expect(readdirSync(join(dir, "backups")).sort()).toEqual([
      "kailian-20261203.db",
      "kailian-20261204.db",
      "kailian-20261205.db",
      "kailian-20261206.db",
      "kailian-20261207.db",
      "kailian-20261208.db",
      "kailian-20261209.db",
    ]);
  });

  it("removes files no photo points at once they are a day old", async () => {
    const token = await signup("alice");
    const put = (key: string) => call("PUT", `/blobs/${key}`, { token, raw: new Uint8Array([1]), headers: { "Content-Type": "image/png" } });
    await put("old-orphan");
    await put("p-1");
    await sync(token, 0, [{ table: "photos", id: "p", updatedAt: 1, deleted: false, data: { id: "p", blobKey: "p-1" } }]);
    now += 2 * DAY;
    await put("new-orphan");
    now += 60 * 60 * 1000;
    store.backup(now);
    expect((await call("GET", "/blobs/old-orphan", { token })).status).toBe(404);
    expect((await call("GET", "/blobs/p-1", { token })).status).toBe(200);
    expect((await call("GET", "/blobs/new-orphan", { token })).status).toBe(200);
    const userDir = join(dir, "blobs", readdirSync(join(dir, "blobs"))[0]);
    expect(readdirSync(userDir).sort()).toEqual(["new-orphan", "p-1"]);
  });

  it("drops sessions unused for 90 days", async () => {
    await signup("alice");
    now += 91 * DAY;
    const fresh = (await call("POST", "/login", { json: { username: "alice", password: PASSWORD } })).body.token;
    store.backup(now);
    expect(rawDb((d) => d.prepare("SELECT COUNT(*) AS n FROM sessions").get())).toEqual({ n: 1 });
    expect((await call("GET", "/me", { token: fresh })).status).toBe(200);
  });
});

describe("passwords", () => {
  it("stores scrypt with its parameters and checks against the stored ones", async () => {
    await signup("alice");
    const stored = rawDb((d) => d.prepare("SELECT pass FROM users").get()) as { pass: string };
    expect(stored.pass).toMatch(/^scrypt\$16384\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{128}$/);

    const salt = randomBytes(16);
    const cheap = `scrypt$1024$8$1$${salt.toString("hex")}$${scryptSync(PASSWORD, salt, 64, { N: 1024, r: 8, p: 1 }).toString("hex")}`;
    rawDb((d) => d.prepare("UPDATE users SET pass = ?").run(cheap));
    expect((await call("POST", "/login", { json: { username: "alice", password: PASSWORD } })).status).toBe(200);
    expect((await call("POST", "/login", { json: { username: "alice", password: "wrong-password" } })).status).toBe(401);
  });
});
