import { Dexie, type DBCore, type DBCoreTransaction, type Middleware, type Table } from "dexie";
import { SYNCED_TABLES, type SyncedTable } from "../../server/protocol";
// db.ts imports this module for the middleware; `db` is only read when asDraft runs, after both have loaded.
import { db, type LocalChange } from "./db";

// Every write to a synced table is recorded in `changes` inside the same IndexedDB transaction,
// so a write and its record commit or roll back together. The sync engine pushes what is recorded.

const SYNCED = new Set<string>(SYNCED_TABLES);
const CHANGES = "changes";

/** Transactions whose writes are not recorded: the sync engine applying rows it pulled. */
const untrackedTransactions = new WeakSet<DBCoreTransaction>();
/** Transactions that recorded something and already notify listeners on commit. */
const notifyingTransactions = new WeakSet<DBCoreTransaction>();
const listeners = new Set<() => void>();

function keyOf(key: unknown, table: string): string {
  if (typeof key !== "string" && typeof key !== "number") throw new Error(`${table} 的写入没有可记录的主键：${String(key)}`);
  return String(key);
}

function notifyOnCommit(trans: DBCoreTransaction): void {
  if (notifyingTransactions.has(trans)) return;
  notifyingTransactions.add(trans);
  // At this level a DBCore transaction is the IDBTransaction itself.
  (trans as IDBTransaction).addEventListener("complete", () => {
    for (const listener of [...listeners]) listener();
  });
}

function create(down: DBCore): Partial<DBCore> {
  return {
    ...down,
    transaction(stores, mode, options) {
      const needsChanges = mode === "readwrite" && stores.some((s) => SYNCED.has(s)) && !stores.includes(CHANGES);
      return down.transaction(needsChanges ? [...stores, CHANGES] : stores, mode, options);
    },
    table(name) {
      const table = down.table(name);
      if (!SYNCED.has(name)) return table;
      return {
        ...table,
        // No async/await here: the layers below read Dexie's zone (PSD.trans), which survives only
        // in the .then callbacks of the promises Dexie itself returns.
        mutate(req) {
          if (untrackedTransactions.has(req.trans)) return table.mutate(req);
          const record = (keys: string[], deleted: 0 | 1) => {
            if (keys.length === 0) return table.mutate(req);
            const at = Date.now();
            const values = keys.map((key): LocalChange => ({ table: name as SyncedTable, key, deleted, at }));
            return down
              .table(CHANGES)
              .mutate({ type: "put", trans: req.trans, values })
              .then((res) => {
                if (res.numFailures > 0) throw Object.values(res.failures)[0];
                notifyOnCommit(req.trans);
                return table.mutate(req);
              });
          };
          switch (req.type) {
            case "add":
            case "put":
              return record(req.values.map((v: { id?: unknown }, i) => keyOf(req.keys?.[i] ?? v.id, name)), 0);
            case "delete":
              return record(req.keys.map((k) => keyOf(k, name)), 1);
            case "deleteRange":
              // clear() and whole-table deletes: find out which rows go, in the same transaction.
              return table
                .query({ trans: req.trans, query: { index: table.schema.primaryKey, range: req.range } })
                .then(({ result }) => record(result.map((k) => keyOf(k, name)), 1));
          }
        },
      };
    },
  };
}

// Level 1.5 puts this between Dexie's VirtualIndexMiddleware (1) and HooksMiddleware (2). The hooks layer looks the
// table up in the Dexie transaction, which does not know about `changes` when it was only added at the IndexedDB level,
// so the writes to `changes` must enter the stack below it.
export const trackMiddleware: Middleware<DBCore> = { stack: "dbcore", name: "track", level: 1.5, create };

/** Runs fn in a read-write transaction over these tables and `changes`; its writes are not recorded. */
export async function untracked<T>(tables: Table[], fn: () => Promise<T>): Promise<T> {
  if (tables.length === 0) throw new Error("untracked 至少需要一张表");
  const db = tables[0].db;
  return db.transaction("rw", [...tables, db.table(CHANGES)], async () => {
    untrackedTransactions.add(Dexie.currentTransaction.idbtrans);
    return fn();
  });
}

/** The `at` of a draft: older than any real write, so it loses to whatever the account already has. */
const DRAFT_AT = 1;

/**
 * Marks a recorded change as a draft: pushed only if the server has no version of the row yet.
 * For rows made automatically, which should not replace one another device already stored.
 */
export async function asDraft(table: SyncedTable, key: string): Promise<void> {
  const updated = await db.changes.update([table, key], { at: DRAFT_AT });
  if (updated !== 1) throw new Error(`没有 ${table}/${key} 的改动记录，无法标成草稿`);
}

/** Calls listener after each committed transaction that recorded a change. Returns the unsubscribe function. */
export function onLocalChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
