import { MAX_CHANGES, SYNCED_TABLES, type Change, type Session, type SyncedTable, type SyncResponse } from "../../server/protocol";
import { db, untracked, type LocalChange } from "../db";
import type { Photo } from "../domain/types";
import { ApiFailure, call } from "./api";
import { CURSOR_KEY, forgetSession, getSession, SESSION_KEY } from "./session";

const syncedTables = () => SYNCED_TABLES.map((name) => db.table(name));

/** `profile` is keyed by the number 1; every other synced table by its string id. */
function rowKey(table: SyncedTable, key: string): string | number {
  return table === "profile" ? Number(key) : key;
}

const refOf = (table: SyncedTable, id: string): string => `${table}/${id}`;

/** A photo's file on the server is versioned by the time of the change, so two versions never share a name. */
const blobKeyOf = (id: string, at: number): string => `${id}-${at}`;

async function readCursor(): Promise<number> {
  const row = await db.meta.get(CURSOR_KEY);
  if (typeof row?.value !== "number") throw new Error(`同步位置不是数字：${String(row?.value)}`);
  return row.value;
}

/** One push and pull of at most MAX_CHANGES each way. */
export async function syncOnce(): Promise<{ pushed: number; pulled: number; more: boolean }> {
  const session = await getSession();
  if (!session) throw new Error("还没有登录");
  const token = session.token;

  // 1. The oldest recorded changes and the rows as they are now, read together.
  const { batch, outgoing, cursor } = await db.transaction("r", [db.changes, db.meta, ...syncedTables()], async () => {
    const batch: LocalChange[] = await db.changes.orderBy("at").limit(MAX_CHANGES).toArray();
    const outgoing: { change: Change; file?: { key: string; blob: Blob } }[] = [];
    for (const c of batch) {
      const base = { table: c.table, id: c.key, updatedAt: c.at };
      if (c.deleted === 1) {
        outgoing.push({ change: { ...base, deleted: true } });
        continue;
      }
      const row: unknown = await db.table(c.table).get(rowKey(c.table, c.key));
      // Gone without a delete being recorded: nothing to send; its record is dropped below with the rest of the batch.
      if (row === undefined) continue;
      if (c.table === "photos") {
        const { blob, ...data } = row as Photo;
        const blobKey = blobKeyOf(c.key, c.at);
        outgoing.push({ change: { ...base, deleted: false, data: { ...data, blobKey } }, file: { key: blobKey, blob } });
      } else {
        outgoing.push({ change: { ...base, deleted: false, data: row as Record<string, unknown> } });
      }
    }
    return { batch, outgoing, cursor: await readCursor() };
  });

  // 2. Photo files go first, so the server never has a photo row without its file.
  for (const { file } of outgoing) {
    if (file) await call<void>(`/blobs/${encodeURIComponent(file.key)}`, { method: "PUT", token, body: file.blob });
  }

  // 3.
  const res = await call<SyncResponse>("/sync", { method: "POST", token, json: { cursor, changes: outgoing.map((o) => o.change) } });

  // 4. Fetch pulled photo files before the transaction: an IndexedDB transaction cannot wait on the network.
  // Strictly newer wins, as on the server: on a tie the server kept its own version and sent it back.
  const pushedAt = new Map(outgoing.map(({ change }) => [refOf(change.table, change.id), change.updatedAt]));
  const ourVersionWins = (remote: Change): boolean => {
    const at = pushedAt.get(refOf(remote.table, remote.id));
    return at !== undefined && at > remote.updatedAt;
  };
  const blobs = new Map<string, Blob>();
  for (const remote of res.changes) {
    if (remote.table !== "photos" || remote.deleted || ourVersionWins(remote)) continue;
    const blobKey = remote.data?.blobKey;
    if (typeof blobKey !== "string") throw new Error(`服务器发来的照片 ${remote.id} 没有文件名`);
    blobs.set(remote.id, await call<Blob>(`/blobs/${encodeURIComponent(blobKey)}`, { token }));
  }

  // Workouts whose sets may have lost their workout in this round: deleted ones, and those of sets written.
  const workoutsToCheck = new Set<string>();

  await untracked([...syncedTables(), db.meta], async () => {
    // Signed out, or signed in again as someone else, while the request was out: this answer is not for this device.
    const current = await db.meta.get(SESSION_KEY);
    if ((current?.value as Session | undefined)?.token !== token) throw new Error("同步期间登录状态变了，这次的结果不再写入");
    // Records changed while the request was out stay for the next push.
    for (const sent of batch) {
      const now = await db.changes.get([sent.table, sent.key]);
      if (now && now.at === sent.at && now.deleted === sent.deleted) await db.changes.delete([sent.table, sent.key]);
    }
    for (const remote of res.changes) {
      if (ourVersionWins(remote)) continue;
      const local = await db.changes.get([remote.table, remote.id]);
      if (local && local.at > remote.updatedAt) continue;
      const table = db.table(remote.table);
      if (remote.deleted) {
        await table.delete(rowKey(remote.table, remote.id));
        if (remote.table === "workouts") workoutsToCheck.add(remote.id);
      } else {
        if (!remote.data) throw new Error(`服务器发来的 ${remote.table}/${remote.id} 没有内容`);
        // A row's own data carries its real key (profile: the number 1).
        await table.put(remote.table === "photos" ? photoRow(remote, blobs) : remote.data);
        if (remote.table === "sets") workoutsToCheck.add(String(remote.data.workoutId));
      }
      if (local) await db.changes.delete([remote.table, remote.id]);
    }
    await db.meta.put({ key: CURSOR_KEY, value: res.cursor });
  });

  // Recorded, so the deletes reach the server and every other device. A set left without its workout happens when
  // one device deletes a workout while another still edits one of its sets.
  if (workoutsToCheck.size > 0) {
    await db.transaction("rw", [db.workouts, db.sets], async () => {
      for (const workoutId of workoutsToCheck) {
        if (!(await db.workouts.get(workoutId))) await db.sets.where("workoutId").equals(workoutId).delete();
      }
    });
  }

  return { pushed: outgoing.length, pulled: res.changes.length, more: res.more };
}

/** The local row of a pulled photo: its downloaded file instead of the file's name on the server. */
function photoRow(remote: Change, blobs: Map<string, Blob>): Photo {
  const blob = blobs.get(remote.id);
  if (!blob) throw new Error(`照片 ${remote.id} 的文件没有下载下来`);
  const data: Record<string, unknown> = { ...remote.data };
  delete data.blobKey;
  return { ...data, blob } as Photo;
}

// ---- syncNow and its status ----

export interface EngineStatus { syncing: boolean; lastSyncAt: number | null }

let status: EngineStatus = { syncing: false, lastSyncAt: null };
const statusListeners = new Set<() => void>();

function setStatus(next: EngineStatus): void {
  status = next;
  for (const listener of [...statusListeners]) listener();
}

/** Whether a sync is running and when the last one finished. Failures are not kept here; callers get the rejection. */
export function engineStatus(): EngineStatus {
  return status;
}

export function subscribeEngine(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

async function runUntilDone(): Promise<void> {
  setStatus({ ...status, syncing: true });
  let done = false;
  try {
    for (;;) {
      const { more } = await syncOnce();
      if (!more && (await db.changes.count()) === 0) break;
    }
    done = true;
  } catch (err) {
    // The server no longer takes this token. The data and its change records stay for when the person signs in again.
    if (err instanceof ApiFailure && err.status === 401) await forgetSession();
    throw err;
  } finally {
    setStatus({ syncing: false, lastSyncAt: done ? Date.now() : status.lastSyncAt });
  }
}

/** The sync run or exclusive job in progress. At most one runs at a time. */
let active: Promise<unknown> | null = null;
/** The sync run waiting for `active` to end, shared by every syncNow call made meanwhile. */
let waiting: Promise<void> | null = null;

function begin<T>(job: () => Promise<T>): Promise<T> {
  const p = job();
  active = p;
  const clear = () => {
    if (active === p) active = null;
  };
  p.then(clear, clear);
  return p;
}

/** Starts job once nothing else runs. The check and the start happen in the same step, so two waiters cannot both start. */
async function whenFree<T>(job: () => Promise<T>): Promise<T> {
  // Only waiting here: a failure of the job ahead belongs to that job's own callers.
  while (active) await active.then(() => undefined, () => undefined);
  return begin(job);
}

/**
 * Syncs until nothing is left either way. One run at a time: a call during a run gets one more run after it,
 * shared by every call made meanwhile, so changes made during the current run are not left waiting.
 */
export function syncNow(): Promise<void> {
  if (waiting) return waiting;
  if (!active) return begin(runUntilDone);
  waiting = whenFree(() => {
    waiting = null;
    return runUntilDone();
  });
  return waiting;
}

/** Runs fn after the current sync run, with no sync starting until it is done: for signing out and deleting the account. */
export function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  return whenFree(fn);
}
