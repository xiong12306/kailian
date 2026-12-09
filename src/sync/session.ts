import { useLiveQuery } from "dexie-react-hooks";
import { SYNCED_TABLES, type Session, type SyncResponse } from "../../server/protocol";
import { db, untracked } from "../db";
import { ApiFailure, call } from "./api";
import { exclusive, syncNow } from "./engine";

/** `db.meta` keys. */
export const SESSION_KEY = "session";
export const CURSOR_KEY = "cursor";
/** Who was signed in when the server stopped taking the session; their data and change records are still here. */
export const LAST_USER_KEY = "lastUser";

export const EXPIRED_MESSAGE = "登录已失效，请重新登录";

const syncedTables = () => SYNCED_TABLES.map((name) => db.table(name));

export async function getSession(): Promise<Session | null> {
  const row = await db.meta.get(SESSION_KEY);
  return row ? (row.value as Session) : null;
}

/** undefined while loading, null when signed out. */
export function useSession(): Session | null | undefined {
  return useLiveQuery(getSession);
}

async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) throw new Error("还没有登录");
  return session;
}

/**
 * Decides what happens to the records already on this device, stores the session, then syncs.
 * - The same person signing in again after the session expired: everything stays, including unpushed changes.
 * - Someone else's records are here (a different person was signed in), or the account already has records:
 *   this device's records are replaced by the account's.
 * - Otherwise the account is empty and gets this device's records, with the time of signing in.
 * A failed first look at the account saves nothing. A failed sync afterwards leaves the device signed in.
 */
async function begin(session: Session): Promise<void> {
  const probe = await call<SyncResponse>("/sync", { method: "POST", token: session.token, json: { cursor: 0, changes: [] } });
  await untracked([...syncedTables(), db.meta], async () => {
    const lastUser = (await db.meta.get(LAST_USER_KEY))?.value;
    if (lastUser !== session.username) {
      // The previous person's records are never handed to another account, even an empty one.
      if (lastUser !== undefined || probe.changes.length > 0) {
        for (const t of syncedTables()) await t.clear();
        await db.changes.clear();
      } else {
        const at = Date.now();
        for (const name of SYNCED_TABLES) {
          const keys = await db.table(name).toCollection().primaryKeys();
          await db.changes.bulkPut(keys.map((key) => ({ table: name, key: String(key), deleted: 0 as const, at })));
        }
      }
      await db.meta.put({ key: CURSOR_KEY, value: 0 });
    }
    await db.meta.put({ key: SESSION_KEY, value: session });
    await db.meta.delete(LAST_USER_KEY);
  });
  await syncNow();
}

/** Clears every synced row, the change records and the session. Settings stay on the device. */
async function clearLocal(): Promise<void> {
  await untracked([...syncedTables(), db.meta], async () => {
    for (const t of syncedTables()) await t.clear();
    await db.changes.clear();
    await db.meta.clear();
  });
}

const isExpired = (err: unknown): boolean => err instanceof ApiFailure && err.status === 401;

export async function register(username: string, password: string, invite: string): Promise<void> {
  await begin(await call<Session>("/register", { method: "POST", json: { username, password, invite } }));
}

export async function login(username: string, password: string): Promise<void> {
  await begin(await call<Session>("/login", { method: "POST", json: { username, password } }));
}

/**
 * Pushes what is left, ends the token, then clears the device. Any failure leaves the device signed in, except an
 * expired token: then the session is forgotten and the data stays.
 */
export async function logout(): Promise<void> {
  await requireSession();
  try {
    await syncNow();
  } catch (err) {
    // syncNow has already forgotten the session.
    if (isExpired(err)) throw new Error(EXPIRED_MESSAGE);
    throw err;
  }
  await exclusive(async () => {
    const session = await requireSession();
    try {
      await call<void>("/logout", { method: "POST", token: session.token });
    } catch (err) {
      if (!isExpired(err)) throw err;
      await forgetSession();
      throw new Error(EXPIRED_MESSAGE);
    }
    await clearLocal();
  });
}

export async function deleteAccount(password: string): Promise<void> {
  await exclusive(async () => {
    const session = await requireSession();
    await call<void>("/account", { method: "DELETE", token: session.token, json: { password } });
    await clearLocal();
  });
}

/** Forgets a session the server no longer accepts, remembering whose it was. The data and change records stay. */
export async function forgetSession(): Promise<void> {
  await untracked([db.meta], async () => {
    const session = await requireSession();
    await db.meta.put({ key: LAST_USER_KEY, value: session.username });
    await db.meta.delete(SESSION_KEY);
  });
}
