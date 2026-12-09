/// <reference types="node" />
// @vitest-environment node
// Node environment: jsdom Blobs lose their methods when fake-indexeddb structured-clones them, and Node's fetch
// cannot send a jsdom Blob. Real browsers have neither problem.
// The backend runs in-process, so this file needs Node's types, which tsconfig.app.json leaves out.
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../server/app.ts";
import { SYNCED_TABLES, type Change, type SyncResponse } from "../../server/protocol.ts";
import { openStore, type Store } from "../../server/store.ts";
import { db, saveProfile, saveSettings, putBodyLog, TABLE_NAMES, untracked, DEFAULT_SETTINGS } from "../db";
import type { Meal, Plan, Profile, SetLog, Workout } from "../domain/types";
import { deletePhoto, savePhoto } from "../features/body/data";
import { ensureReview } from "../features/review/data";
import { loadSummary } from "../features/training/data";
import { ApiFailure, setApiBase } from "./api";
import { syncNow, syncOnce } from "./engine";
import { getSession, login, logout, register } from "./session";

const PASSWORD = "password1";
const MINUTE = 60_000;

let dir: string;
let store: Store;
let server: Server;
let base: string;

// A server per test: the login rate limit counts per app, and every test signs up from 127.0.0.1.
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "kailian-sync-"));
  store = openStore(dir);
  server = createServer(createApp(store));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  setApiBase(base);
  await resetDevice();
});

afterEach(async () => {
  vi.restoreAllMocks();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  store.close();
  rmSync(dir, { recursive: true });
});

const syncedTables = () => SYNCED_TABLES.map((name) => db.table(name));

/** A brand-new install: nothing local, not signed in. */
async function resetDevice(): Promise<void> {
  const tables = [...TABLE_NAMES.map((n) => db.table(n)), db.meta];
  await untracked(tables, async () => {
    for (const t of tables) await t.clear();
    await db.changes.clear();
  });
}

/** Another device on the same account: same session, no local data, pulling from the start. */
async function otherDevice(): Promise<void> {
  await untracked([...syncedTables(), db.meta], async () => {
    for (const t of syncedTables()) await t.clear();
    await db.changes.clear();
    await db.meta.put({ key: "cursor", value: 0 });
  });
  await syncNow();
}

async function signup(username = "xiaoli"): Promise<string> {
  await register(username, PASSWORD, store.createInvite());
  const session = await getSession();
  if (!session) throw new Error("register left no session");
  return session.token;
}

/** What some other device of this account would send. */
async function remoteSync(token: string, changes: Change[], cursor = 0): Promise<SyncResponse> {
  const res = await fetch(`${base}/sync`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ cursor, changes }),
  });
  expect(res.status).toBe(200);
  return (await res.json()) as SyncResponse;
}

const meal = (id: string, name = "米饭"): Meal => ({
  id, date: "2026-12-07", at: 5, name, kcal: 230, proteinG: 4, carbG: 50, fatG: 0.5, source: "table",
});

const profile = (name: string): Profile => ({
  id: 1, name, sex: "male", birthYear: 1998, heightCm: 175, startWeightKg: 75, phase: "cut",
  trainDays: [1], sports: [], injuries: "", dietNotes: "", createdAt: 1,
});

const plan: Plan = { id: "plan-1", name: "三分化", templateId: "ppl", startedAt: 10, days: [], active: 1 };
const workout: Workout = { id: "w-1", date: "2026-12-07", name: "推", startedAt: 20 };

const remoteMeal = (id: string, name: string, updatedAt: number): Change => ({
  table: "meals", id, updatedAt, deleted: false, data: { ...meal(id, name) },
});

/** What the server holds for this account, as a fresh device would pull it. */
async function serverRows(token: string): Promise<Change[]> {
  return (await remoteSync(token, [])).changes;
}

/** Ends the token on the server, as if it had expired. */
async function expire(token: string): Promise<void> {
  const res = await fetch(`${base}/logout`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
  expect(res.status).toBe(204);
}

async function putFile(token: string, key: string, bytes: Uint8Array<ArrayBuffer>): Promise<void> {
  const res = await fetch(`${base}/blobs/${key}`, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "image/jpeg" }, body: bytes });
  expect(res.status).toBe(204);
}

async function fileStatus(token: string, key: string): Promise<number> {
  return (await fetch(`${base}/blobs/${key}`, { headers: { Authorization: `Bearer ${token}` } })).status;
}

const blobBytes = async (blob: Blob): Promise<number[]> => Array.from(new Uint8Array(await blob.arrayBuffer()));

/** Lets the clock move on, so two writes do not share a millisecond. */
const tick = () => new Promise((resolve) => setTimeout(resolve, 2));

const metaValue = async (key: string): Promise<unknown> => (await db.meta.get(key))?.value;

describe("syncNow", () => {
  it("uploads what was on the device before signing up", async () => {
    await saveProfile(profile("小李"));
    await db.plans.add(plan);
    await db.workouts.add(workout);
    await signup();
    await syncNow();

    await otherDevice();
    expect(await db.profile.get(1)).toEqual(profile("小李"));
    expect(await db.plans.toArray()).toEqual([plan]);
    expect(await db.workouts.toArray()).toEqual([workout]);
    expect(await db.changes.count()).toBe(0);
  });

  it("spreads a local delete to other devices", async () => {
    await db.meals.bulkAdd([meal("a"), meal("b")]);
    await signup();
    await syncNow();
    await db.meals.delete("a");
    await syncNow();

    await otherDevice();
    expect(await db.meals.toCollection().primaryKeys()).toEqual(["b"]);
  });

  it("pulls what another device wrote, without recording it as a local change", async () => {
    const token = await signup();
    await remoteSync(token, [remoteMeal("x", "面条", Date.now())]);
    await syncNow();
    expect(await db.meals.get("x")).toEqual(meal("x", "面条"));
    expect(await db.changes.count()).toBe(0);
  });

  it("keeps the local version when it is newer", async () => {
    const token = await signup();
    await db.meals.add(meal("a", "本地"));
    await remoteSync(token, [remoteMeal("a", "别处", Date.now() - MINUTE)]);
    await syncNow();
    expect((await db.meals.get("a"))?.name).toBe("本地");

    await otherDevice();
    expect((await db.meals.get("a"))?.name).toBe("本地");
  });

  it("takes the server version when it is newer", async () => {
    const token = await signup();
    await db.meals.add(meal("a", "本地"));
    await db.changes.update(["meals", "a"], { at: Date.now() - MINUTE });
    await remoteSync(token, [remoteMeal("a", "别处", Date.now())]);
    await syncNow();
    expect((await db.meals.get("a"))?.name).toBe("别处");
    expect(await db.changes.count()).toBe(0);

    await otherDevice();
    expect((await db.meals.get("a"))?.name).toBe("别处");
  });

  it("takes the server version when this device's clock is behind, even for a row it already had", async () => {
    const token = await signup();
    await remoteSync(token, [remoteMeal("a", "别处", Date.now())]);
    await syncNow();
    expect((await db.meals.get("a"))?.name).toBe("别处");

    await db.meals.update("a", { name: "本地" });
    await db.changes.update(["meals", "a"], { at: Date.now() - MINUTE });
    await syncNow();
    expect((await db.meals.get("a"))?.name).toBe("别处");
    expect(await db.changes.count()).toBe(0);
  });

  it("does not lose a local edit made while the request was in flight", async () => {
    const token = await signup();
    await db.meals.add(meal("a", "第一版"));
    await db.changes.update(["meals", "a"], { at: Date.now() - MINUTE });
    const realFetch = globalThis.fetch;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const res = await realFetch(input, init);
      if (String(input).endsWith("/sync")) await db.meals.update("a", { name: "第二版" });
      return res;
    });

    await syncOnce();
    vi.restoreAllMocks();
    expect((await db.meals.get("a"))?.name).toBe("第二版");
    expect(await db.changes.toArray()).toEqual([expect.objectContaining({ table: "meals", key: "a", deleted: 0 })]);

    await syncOnce();
    expect(await db.changes.count()).toBe(0);
    const pulled = await remoteSync(token, []);
    expect(pulled.changes.map((c) => c.data?.name)).toEqual(["第二版"]);
  });

  it("round-trips photos and their files, and deletes both", async () => {
    const bytes = new Uint8Array([1, 2, 3, 250]);
    const token = await signup();
    await savePhoto("2026-12-01", "front", new Blob([bytes], { type: "image/jpeg" }));
    await syncNow();

    await otherDevice();
    const photo = await db.photos.get("2026-12-01-front");
    expect(photo).toMatchObject({ id: "2026-12-01-front", date: "2026-12-01", view: "front" });
    expect(photo?.blob.type).toBe("image/jpeg");
    expect(new Uint8Array(await (photo as { blob: Blob }).blob.arrayBuffer())).toEqual(bytes);

    // A new photo of the same view replaces the old file on the server.
    const [first] = await serverRows(token);
    const firstKey = first.data?.blobKey as string;
    expect(firstKey).toMatch(/^2026-12-01-front-\d+$/);
    expect(await fileStatus(token, firstKey)).toBe(200);
    await tick();
    await savePhoto("2026-12-01", "front", new Blob([new Uint8Array([9])], { type: "image/png" }));
    await syncNow();
    const [second] = await serverRows(token);
    const secondKey = second.data?.blobKey as string;
    expect(secondKey).not.toBe(firstKey);
    expect(await fileStatus(token, firstKey)).toBe(404);
    expect(await fileStatus(token, secondKey)).toBe(200);

    await deletePhoto("2026-12-01-front");
    await syncNow();
    expect(await fileStatus(token, secondKey)).toBe(404);
    await otherDevice();
    expect(await db.photos.count()).toBe(0);
  });

  it("settles on the newer photo when two devices took the same view on the same day", async () => {
    const token = await signup();
    const newer = Date.now();
    await putFile(token, `2026-12-01-front-${newer}`, new Uint8Array([7, 7]));
    await remoteSync(token, [{
      table: "photos", id: "2026-12-01-front", updatedAt: newer, deleted: false,
      data: { id: "2026-12-01-front", date: "2026-12-01", view: "front", blobKey: `2026-12-01-front-${newer}` },
    }]);
    await syncNow();
    // This device's own photo of that view is older.
    await savePhoto("2026-12-01", "front", new Blob([new Uint8Array([1])], { type: "image/jpeg" }));
    await db.changes.update(["photos", "2026-12-01-front"], { at: newer - MINUTE });
    await syncNow();

    expect(await blobBytes((await db.photos.get("2026-12-01-front"))!.blob)).toEqual([7, 7]);
    expect(await db.photos.get("2026-12-01-front")).not.toHaveProperty("blobKey");
    const [row] = await serverRows(token);
    expect(row.data?.blobKey).toBe(`2026-12-01-front-${newer}`);
    await otherDevice();
    expect(await blobBytes((await db.photos.get("2026-12-01-front"))!.blob)).toEqual([7, 7]);
  });

  it("fails when a pulled photo's file is missing", async () => {
    const token = await signup();
    await remoteSync(token, [{
      table: "photos", id: "2026-12-01-front", updatedAt: Date.now(), deleted: false,
      data: { id: "2026-12-01-front", date: "2026-12-01", view: "front", blobKey: "2026-12-01-front-1" },
    }]);
    await expect(syncNow()).rejects.toMatchObject({ status: 404 });
    expect(await db.photos.count()).toBe(0);
  });

  it("does not let an automatically made weekly review replace one already in the account", async () => {
    const token = await signup();
    await saveProfile(profile("小李"));
    await syncNow();
    const stored = { id: "2026-11-30", weekStart: "2026-11-30", stats: {}, findings: [], createdAt: 1, aiText: "多练腿" };
    await remoteSync(token, [{ table: "reviews", id: "2026-11-30", updatedAt: Date.now() - MINUTE, deleted: false, data: stored }]);

    // This device has not pulled it yet and makes its own.
    await ensureReview("2026-11-30");
    await syncNow();
    expect(await db.reviews.get("2026-11-30")).toEqual(stored);
    expect((await serverRows(token)).find((c) => c.table === "reviews")?.data).toEqual(stored);
  });

  it("removes the sets of a workout another device deleted, even ones edited here later", async () => {
    const token = await signup();
    const set = (id: string, workoutId: string): SetLog => ({
      id, workoutId, exerciseId: "bench", slot: 0, index: 0, weightKg: 40, reps: 8, done: 1, at: 1,
    });
    await db.workouts.bulkAdd([workout, { id: "w-2", date: "2026-12-08", name: "推", startedAt: 30, finishedAt: 40 }]);
    await db.sets.bulkAdd([set("s1", "w-1"), set("s2", "w-1"), set("s3", "w-2")]);
    await syncNow();

    // The other device deletes the workout; afterwards this one edits one of its sets.
    await tick();
    const deletedAt = Date.now();
    await remoteSync(token, ["w-1"].map((id): Change => ({ table: "workouts", id, updatedAt: deletedAt, deleted: true }))
      .concat(["s1", "s2"].map((id): Change => ({ table: "sets", id, updatedAt: deletedAt, deleted: true }))));
    await tick();
    await db.sets.update("s1", { reps: 10 });
    await syncNow();

    expect(await db.workouts.toCollection().primaryKeys()).toEqual(["w-2"]);
    expect(await db.sets.toCollection().primaryKeys()).toEqual(["s3"]);
    await expect(loadSummary("w-2")).resolves.toBeDefined();
    await otherDevice();
    expect(await db.workouts.toCollection().primaryKeys()).toEqual(["w-2"]);
    expect(await db.sets.toCollection().primaryKeys()).toEqual(["s3"]);
    await expect(loadSummary("w-2")).resolves.toBeDefined();
  });

  it("settles on one body log when two devices logged the same day", async () => {
    const token = await signup();
    await remoteSync(token, [
      { table: "bodyLogs", id: "2026-12-01", updatedAt: Date.now() - MINUTE, deleted: false, data: { id: "2026-12-01", date: "2026-12-01", weightKg: 70 } },
    ]);
    await putBodyLog({ date: "2026-12-01", weightKg: 71 });
    await syncNow();
    expect(await db.bodyLogs.toArray()).toEqual([{ id: "2026-12-01", date: "2026-12-01", weightKg: 71 }]);

    await otherDevice();
    expect(await db.bodyLogs.toArray()).toEqual([{ id: "2026-12-01", date: "2026-12-01", weightKg: 71 }]);
  });

  it("pushes and pulls more than one batch", async () => {
    await signup();
    await db.meals.bulkAdd(Array.from({ length: 1200 }, (_, i) => meal(`m${i}`)));
    await syncNow();
    expect(await db.changes.count()).toBe(0);

    await otherDevice();
    expect(await db.meals.count()).toBe(1200);
  });

  it("runs one sync at a time and runs once more for calls made during it", async () => {
    await signup();
    const realFetch = globalThis.fetch;
    const syncs = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => realFetch(input, init));
    const first = syncNow();
    const second = syncNow();
    const third = syncNow();
    expect(third).toBe(second);
    await Promise.all([first, second]);
    expect(syncs.mock.calls.filter(([input]) => String(input).endsWith("/sync"))).toHaveLength(2);
  });
});

describe("session", () => {
  it("replaces this device's records with the account's when the account has some", async () => {
    const token = await signup("xiaoli");
    await saveProfile(profile("甲"));
    await db.plans.add(plan);
    await syncNow();

    // A second phone, used before signing in.
    await resetDevice();
    await saveProfile(profile("乙"));
    await db.plans.add({ ...plan, id: "plan-2", name: "全身" });
    await login("xiaoli", PASSWORD);
    expect((await db.profile.get(1))?.name).toBe("甲");
    expect(await db.plans.toArray()).toEqual([plan]);
    expect(await db.changes.count()).toBe(0);

    const rows = await serverRows(token);
    expect(rows.find((c) => c.table === "profile")?.data?.name).toBe("甲");
    expect(rows.filter((c) => c.table === "plans").map((c) => c.id)).toEqual(["plan-1"]);
  });

  it("keeps the first phone's profile when both phones were set up before signing in", async () => {
    await saveProfile(profile("甲"));
    const token = await signup("xiaoli");

    await resetDevice();
    await saveProfile(profile("乙"));
    await login("xiaoli", PASSWORD);
    expect((await db.profile.get(1))?.name).toBe("甲");
    expect((await serverRows(token)).find((c) => c.table === "profile")?.data?.name).toBe("甲");
  });

  it("uploads this device's records to an empty account with their real time", async () => {
    await db.meals.add(meal("a"));
    const before = Date.now();
    const token = await signup();
    const [row] = await serverRows(token);
    expect(row).toMatchObject({ table: "meals", id: "a" });
    expect(row.updatedAt).toBeGreaterThanOrEqual(before);
    expect(await db.changes.count()).toBe(0);
  });

  it("saves nothing when the first look at the account fails", async () => {
    await signup("xiaoli");
    await resetDevice();
    await saveProfile(profile("乙"));
    const recorded = await db.changes.toArray();
    const realFetch = globalThis.fetch;
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) =>
      String(input).endsWith("/sync") ? Promise.reject(new TypeError("fetch failed")) : realFetch(input, init),
    );
    await expect(login("xiaoli", PASSWORD)).rejects.toThrow("fetch failed");
    expect(await getSession()).toBeNull();
    expect((await db.profile.get(1))?.name).toBe("乙");
    expect(await db.changes.toArray()).toEqual(recorded);
    expect(await db.meta.count()).toBe(0);
  });

  it("forgets a session the server rejects, remembering whose it was and keeping the data", async () => {
    const token = await signup("xiaoli");
    await db.meals.add(meal("a"));
    await expire(token);
    const failure = await syncNow().catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(ApiFailure);
    expect((failure as ApiFailure).status).toBe(401);
    expect(await getSession()).toBeNull();
    expect(await metaValue("lastUser")).toBe("xiaoli");
    expect(await db.meals.count()).toBe(1);
  });

  it("pushes what changed while signed out when the same person signs in again", async () => {
    const token = await signup("xiaoli");
    await db.meals.bulkAdd([meal("a"), meal("b")]);
    await syncNow();
    await expire(token);
    await db.meals.update("a", { name: "面条" });
    await db.meals.delete("b");
    await expect(syncNow()).rejects.toMatchObject({ status: 401 });

    await login("xiaoli", PASSWORD);
    expect(await metaValue("lastUser")).toBeUndefined();
    expect(await db.changes.count()).toBe(0);
    await otherDevice();
    expect(await db.meals.toArray()).toEqual([meal("a", "面条")]);
  });

  it("does not hand one person's records to the next one signing in on this device", async () => {
    const token = await signup("xiaoli");
    await db.meals.add(meal("a"));
    await syncNow();
    await expire(token);
    await expect(syncNow()).rejects.toMatchObject({ status: 401 });

    const other = (await register("xiaowang", PASSWORD, store.createInvite()), await getSession())!.token;
    expect(await db.meals.count()).toBe(0);
    expect(await serverRows(other)).toEqual([]);
  });

  it("forgets the session when logging out with an expired token, keeping the data", async () => {
    const token = await signup();
    await db.meals.add(meal("a"));
    await expire(token);
    await expect(logout()).rejects.toThrow("登录已失效，请重新登录");
    expect(await getSession()).toBeNull();
    expect(await metaValue("lastUser")).toBe("xiaoli");
    expect(await db.meals.count()).toBe(1);
  });

  it("does not apply an answer that came back after the session changed", async () => {
    const token = await signup();
    await remoteSync(token, [remoteMeal("x", "面条", Date.now())]);
    const realFetch = globalThis.fetch;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const res = await realFetch(input, init);
      if (String(input).endsWith("/sync")) {
        await untracked([db.meta], async () => {
          await db.meta.put({ key: "session", value: { token: "someone-else", username: "xiaowang" } });
        });
      }
      return res;
    });
    await expect(syncOnce()).rejects.toThrow("同步期间登录状态变了");
    expect(await db.meals.count()).toBe(0);
    expect(await metaValue("cursor")).toBe(0);
  });

  it("does not let a sync started during logout write after the device was cleared", async () => {
    await signup();
    await db.meals.add(meal("a"));
    await syncNow();
    const realFetch = globalThis.fetch;
    let triggered: Promise<unknown> | undefined;
    let loggedOut: () => void = () => {};
    const logoutDone = new Promise<void>((resolve) => {
      loggedOut = resolve;
    });
    let syncAnswered: () => void = () => {};
    const answered = new Promise<void>((resolve) => {
      syncAnswered = resolve;
    });
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/logout")) {
        triggered = syncNow().catch((e: unknown) => e);
        // Give that sync the chance to reach the server while the token is still good.
        await Promise.race([answered, new Promise((resolve) => setTimeout(resolve, 100))]);
      }
      const res = await realFetch(input, init);
      // ...and hand its answer back only after the device was cleared.
      if (url.endsWith("/sync") && triggered) {
        syncAnswered();
        await logoutDone;
      }
      return res;
    });
    await logout();
    loggedOut();
    await triggered;
    for (const t of syncedTables()) expect(await t.count()).toBe(0);
    expect(await db.changes.count()).toBe(0);
    expect(await db.meta.count()).toBe(0);
  });

  it("keeps the session and data when logout cannot sync", async () => {
    await signup();
    await db.meals.add(meal("a"));
    const realFetch = globalThis.fetch;
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) =>
      String(input).endsWith("/sync") ? Promise.reject(new TypeError("fetch failed")) : realFetch(input, init),
    );
    await expect(logout()).rejects.toThrow("fetch failed");
    expect(await getSession()).not.toBeNull();
    expect(await db.meals.count()).toBe(1);
  });

  it("logs out: syncs, ends the token, and clears everything but settings", async () => {
    const token = await signup();
    await saveSettings({ ...DEFAULT_SETTINGS, theme: "light" });
    await db.meals.add(meal("a"));
    await logout();

    for (const t of syncedTables()) expect(await t.count()).toBe(0);
    expect(await db.changes.count()).toBe(0);
    expect(await db.meta.count()).toBe(0);
    expect((await db.settings.get(1))?.theme).toBe("light");
    const me = await fetch(`${base}/me`, { headers: { Authorization: `Bearer ${token}` } });
    expect(me.status).toBe(401);

    // The meal made it to the account before the local copy went.
    await login("xiaoli", PASSWORD);
    expect(await db.meals.get("a")).toEqual(meal("a"));
  });

  it("refuses to sync when not signed in", async () => {
    await expect(syncOnce()).rejects.toThrow();
  });
});
