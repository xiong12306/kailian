import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { MAX_CHANGES, type Change, type Session, type SyncedTable, type SyncRequest, type SyncResponse } from "./protocol.ts";

/** A failure the client caused; `message` is shown to the user as is. */
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface Store {
  createInvite(): string;
  // Credentials arrive straight from request bodies, so the store checks their types itself.
  register(username: unknown, password: unknown, invite: unknown, now: number): Session;
  login(username: unknown, password: unknown, now: number): Session;
  userOf(token: string, now: number): number | null;
  logout(token: string): void;
  username(userId: number): string;
  sync(userId: number, req: SyncRequest, now: number): SyncResponse;
  putBlob(userId: number, id: string, type: string, bytes: Buffer, now: number): void;
  getBlob(userId: number, id: string): { type: string; bytes: Buffer } | null;
  deleteAccount(userId: number, password: unknown): void;
  backup(now: number): void;
  close(): void;
}

const DAY = 24 * 60 * 60 * 1000;
const TOKEN_TTL = 90 * DAY;
const MAX_RECORDS = 200_000;
const MAX_DATA_BYTES = 50 * 1024 * 1024;
const MAX_BLOB_BYTES = 500 * 1024 * 1024;
const MAX_BLOBS = 5000;
const BACKUPS_KEPT = 7;
const USERNAME = /^[A-Za-z0-9_一-鿿]{3,20}$/;

const SCRYPT = { N: 16384, r: 8, p: 1 };

// The parameters are stored with each hash, so they can be raised later without breaking existing passwords.
function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("hex")}$${hash.toString("hex")}`;
}

function checkPassword(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") throw new Error("stored password is not in the scrypt$N$r$p$salt$hash format");
  const [, n, r, p, salt, hash] = parts;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, Buffer.from(salt, "hex"), expected.length, { N: Number(n), r: Number(r), p: Number(p) });
  return timingSafeEqual(actual, expected);
}

// Hashed when the username is unknown, so a miss costs as much as a wrong password.
const DUMMY_PASS = hashPassword("not-a-real-password");

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function validUsername(username: unknown): string {
  if (typeof username !== "string" || !USERNAME.test(username)) {
    throw new HttpError(400, "用户名要 3 到 20 位，只能用字母、数字、下划线或汉字");
  }
  return username;
}

function validPassword(password: unknown): string {
  if (typeof password !== "string" || password.length < 8 || password.length > 72) {
    throw new HttpError(400, "密码要 8 到 72 位");
  }
  return password;
}

function backupName(now: number): string {
  return `kailian-${new Date(now).toISOString().slice(0, 10).replaceAll("-", "")}.db`;
}

interface RecordRow {
  tbl: string;
  id: string;
  data: string | null;
  updated_at: number;
  deleted: number;
  seq: number;
}

export function openStore(dataDir: string): Store {
  const blobRoot = join(dataDir, "blobs");
  const backupDir = join(dataDir, "backups");
  mkdirSync(blobRoot, { recursive: true });
  mkdirSync(backupDir, { recursive: true });

  const db = new DatabaseSync(join(dataDir, "kailian.db"));
  db.exec(`
    PRAGMA journal_mode = WAL;
    -- AUTOINCREMENT: a deleted account's id is never handed to a new one.
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE COLLATE NOCASE, pass TEXT, created_at INTEGER);
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER, created_at INTEGER, last_used_at INTEGER);
    CREATE TABLE IF NOT EXISTS invites (code TEXT PRIMARY KEY, created_at INTEGER, used_by INTEGER);
    CREATE TABLE IF NOT EXISTS records (user_id INTEGER, tbl TEXT, id TEXT, data TEXT, updated_at INTEGER, deleted INTEGER, seq INTEGER, PRIMARY KEY (user_id, tbl, id));
    CREATE INDEX IF NOT EXISTS records_seq ON records (user_id, seq);
    CREATE TABLE IF NOT EXISTS counter (n INTEGER);
    INSERT INTO counter (n) SELECT 0 WHERE NOT EXISTS (SELECT 1 FROM counter);
    -- The bytes live in blobs/<user_id>/<id>; this keeps their type and size for GET and the quota.
    CREATE TABLE IF NOT EXISTS blobs (user_id INTEGER, id TEXT, type TEXT, size INTEGER, created_at INTEGER, PRIMARY KEY (user_id, id));
  `);

  const q = {
    insertInvite: db.prepare("INSERT INTO invites (code, created_at, used_by) VALUES (?, ?, NULL)"),
    invite: db.prepare("SELECT used_by FROM invites WHERE code = ?"),
    useInvite: db.prepare("UPDATE invites SET used_by = ? WHERE code = ?"),
    userByName: db.prepare("SELECT id, username, pass FROM users WHERE username = ?"),
    userById: db.prepare("SELECT username, pass FROM users WHERE id = ?"),
    insertUser: db.prepare("INSERT INTO users (username, pass, created_at) VALUES (?, ?, ?)"),
    insertSession: db.prepare("INSERT INTO sessions (token_hash, user_id, created_at, last_used_at) VALUES (?, ?, ?, ?)"),
    session: db.prepare("SELECT user_id, last_used_at FROM sessions WHERE token_hash = ?"),
    touchSession: db.prepare("UPDATE sessions SET last_used_at = ? WHERE token_hash = ?"),
    deleteSession: db.prepare("DELETE FROM sessions WHERE token_hash = ?"),
    deleteStaleSessions: db.prepare("DELETE FROM sessions WHERE last_used_at < ?"),
    pull: db.prepare("SELECT tbl, id, data, updated_at, deleted, seq FROM records WHERE user_id = ? AND seq > ? ORDER BY seq LIMIT ?"),
    record: db.prepare(`
      SELECT tbl, id, data, updated_at, deleted, seq, COALESCE(length(CAST(data AS BLOB)), 0) AS size
      FROM records WHERE user_id = ? AND tbl = ? AND id = ?
    `),
    recordCount: db.prepare("SELECT COUNT(*) AS n FROM records WHERE user_id = ?"),
    dataBytes: db.prepare("SELECT COALESCE(SUM(length(CAST(data AS BLOB))), 0) AS n FROM records WHERE user_id = ?"),
    maxSeq: db.prepare("SELECT COALESCE(MAX(seq), 0) AS n FROM records WHERE user_id = ?"),
    nextSeq: db.prepare("UPDATE counter SET n = n + 1 RETURNING n"),
    upsert: db.prepare(`
      INSERT INTO records (user_id, tbl, id, data, updated_at, deleted, seq) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id, tbl, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted, seq = excluded.seq
    `),
    blob: db.prepare("SELECT type, size FROM blobs WHERE user_id = ? AND id = ?"),
    blobTotal: db.prepare("SELECT COALESCE(SUM(size), 0) AS n FROM blobs WHERE user_id = ? AND id != ?"),
    blobCount: db.prepare("SELECT COUNT(*) AS n FROM blobs WHERE user_id = ?"),
    upsertBlob: db.prepare(`
      INSERT INTO blobs (user_id, id, type, size, created_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (user_id, id) DO UPDATE SET type = excluded.type, size = excluded.size, created_at = excluded.created_at
    `),
    // substr, not LIKE: "_" in an id would be a LIKE wildcard.
    blobsWithPrefix: db.prepare("SELECT id FROM blobs WHERE user_id = ? AND substr(id, 1, ?) = ?"),
    unusedBlobs: db.prepare(`
      SELECT user_id, id FROM blobs b WHERE created_at < ? AND NOT EXISTS (
        SELECT 1 FROM records r
        WHERE r.user_id = b.user_id AND r.tbl = 'photos' AND r.deleted = 0 AND json_extract(r.data, '$.blobKey') = b.id
      )
    `),
    deleteBlob: db.prepare("DELETE FROM blobs WHERE user_id = ? AND id = ?"),
    deleteUserRecords: db.prepare("DELETE FROM records WHERE user_id = ?"),
    deleteUserBlobs: db.prepare("DELETE FROM blobs WHERE user_id = ?"),
    deleteUserSessions: db.prepare("DELETE FROM sessions WHERE user_id = ?"),
    deleteUser: db.prepare("DELETE FROM users WHERE id = ?"),
  };

  function transaction<T>(fn: () => T): T {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }

  function newSession(userId: number, username: string, now: number): Session {
    const token = randomBytes(32).toString("base64url");
    q.insertSession.run(hashToken(token), userId, now, now);
    return { token, username };
  }

  function blobPath(userId: number, id: string): string {
    return join(blobRoot, String(userId), id);
  }

  /** A token can outlive its account by one request racing the deletion. */
  function requireUser(userId: number): void {
    if (!q.userById.get(userId)) throw new HttpError(401, "请重新登录");
  }

  function passwordOf(userId: number): { username: string; pass: string } {
    const row = q.userById.get(userId) as { username: string; pass: string } | undefined;
    if (!row) throw new Error(`user ${userId} does not exist`);
    return row;
  }

  return {
    createInvite() {
      const code = randomBytes(9).toString("base64url");
      q.insertInvite.run(code, Date.now());
      return code;
    },

    register(rawUsername, rawPassword, invite, now) {
      const username = validUsername(rawUsername);
      const password = validPassword(rawPassword);
      if (typeof invite !== "string") throw new HttpError(403, "邀请码不对或已经用过了");
      // scrypt is slow; keep it out of the write lock.
      const pass = hashPassword(password);
      return transaction(() => {
        const row = q.invite.get(invite) as { used_by: number | null } | undefined;
        if (!row || row.used_by !== null) throw new HttpError(403, "邀请码不对或已经用过了");
        if (q.userByName.get(username)) throw new HttpError(409, "用户名已被占用");
        const userId = Number(q.insertUser.run(username, pass, now).lastInsertRowid);
        q.useInvite.run(userId, invite);
        return newSession(userId, username, now);
      });
    },

    login(username, password, now) {
      const fail = new HttpError(401, "用户名或密码不对");
      if (typeof username !== "string" || typeof password !== "string") throw fail;
      const row = q.userByName.get(username) as { id: number; username: string; pass: string } | undefined;
      const ok = checkPassword(password, row ? row.pass : DUMMY_PASS);
      if (!row || !ok) throw fail;
      return newSession(row.id, row.username, now);
    },

    userOf(token, now) {
      const hash = hashToken(token);
      const row = q.session.get(hash) as { user_id: number; last_used_at: number } | undefined;
      if (!row) return null;
      if (now - row.last_used_at > TOKEN_TTL) {
        q.deleteSession.run(hash);
        return null;
      }
      q.touchSession.run(now, hash);
      return row.user_id;
    },

    logout(token) {
      q.deleteSession.run(hashToken(token));
    },

    username(userId) {
      return passwordOf(userId).username;
    },

    sync(userId, req, now) {
      const goneBlobs: string[] = [];
      const response = transaction((): SyncResponse => {
        requireUser(userId);
        const rows = q.pull.all(userId, req.cursor, MAX_CHANGES + 1) as unknown as RecordRow[];
        const more = rows.length > MAX_CHANGES;
        const pulled = rows.slice(0, MAX_CHANGES);
        const returned = new Set(pulled.map((row) => `${row.tbl}/${row.id}`));
        // Pushes that lost: the sender gets the version that beat it, so it does not keep its own.
        const rejected: RecordRow[] = [];

        let count = (q.recordCount.get(userId) as { n: number }).n;
        let bytes = (q.dataBytes.get(userId) as { n: number }).n;
        for (const change of req.changes) {
          const updatedAt = Math.min(change.updatedAt, now);
          const existing = q.record.get(userId, change.table, change.id) as (RecordRow & { size: number }) | undefined;
          if (existing && updatedAt <= existing.updated_at) {
            const ref = `${existing.tbl}/${existing.id}`;
            if (!returned.has(ref)) rejected.push(existing);
            returned.add(ref);
            continue;
          }
          const data = change.deleted ? null : JSON.stringify(change.data);
          const grows = data === null ? 0 : Buffer.byteLength(data) - (existing ? existing.size : 0);
          if (grows > 0 && bytes + grows > MAX_DATA_BYTES) throw new HttpError(413, "存不下了");
          bytes += grows;
          if (!existing) {
            if (count >= MAX_RECORDS) throw new HttpError(413, "存不下了");
            count++;
          }
          const seq = (q.nextSeq.get() as { n: number }).n;
          q.upsert.run(userId, change.table, change.id, data, updatedAt, change.deleted ? 1 : 0, seq);
          if (change.table === "photos") {
            // A photo's files are named <photo id>-<version>; only the one the record now points at stays.
            const prefix = `${change.id}-`;
            const keep = change.deleted ? null : change.data?.blobKey;
            for (const { id } of q.blobsWithPrefix.all(userId, prefix.length, prefix) as { id: string }[]) {
              if (id === keep) continue;
              q.deleteBlob.run(userId, id);
              goneBlobs.push(id);
            }
          }
        }

        const cursor = more ? pulled[pulled.length - 1].seq : (q.maxSeq.get(userId) as { n: number }).n;
        const changes = [...pulled, ...rejected].map((row): Change => {
          const change: Change = { table: row.tbl as SyncedTable, id: row.id, updatedAt: row.updated_at, deleted: row.deleted === 1 };
          if (row.data !== null) change.data = JSON.parse(row.data) as Record<string, unknown>;
          return change;
        });
        return { cursor, changes, more };
      });
      // Files go only after the commit, so a rolled-back request cannot lose a photo.
      for (const id of goneBlobs) unlinkSync(blobPath(userId, id));
      return response;
    },

    putBlob(userId, id, type, bytes, now) {
      requireUser(userId);
      const total = (q.blobTotal.get(userId, id) as { n: number }).n;
      if (total + bytes.length > MAX_BLOB_BYTES) throw new HttpError(413, "存不下了");
      if (!q.blob.get(userId, id) && (q.blobCount.get(userId) as { n: number }).n >= MAX_BLOBS) throw new HttpError(413, "存不下了");
      const path = blobPath(userId, id);
      mkdirSync(join(blobRoot, String(userId)), { recursive: true });
      // Ids cannot contain ".", so the temp name never collides with a real photo.
      writeFileSync(`${path}.tmp`, bytes);
      renameSync(`${path}.tmp`, path);
      q.upsertBlob.run(userId, id, type, bytes.length, now);
    },

    getBlob(userId, id) {
      const row = q.blob.get(userId, id) as { type: string } | undefined;
      if (!row) return null;
      return { type: row.type, bytes: readFileSync(blobPath(userId, id)) };
    },

    deleteAccount(userId, password) {
      if (typeof password !== "string" || !checkPassword(password, passwordOf(userId).pass)) {
        throw new HttpError(401, "密码不对");
      }
      transaction(() => {
        q.deleteUserRecords.run(userId);
        q.deleteUserBlobs.run(userId);
        q.deleteUserSessions.run(userId);
        q.deleteUser.run(userId);
      });
      const dir = join(blobRoot, String(userId));
      if (existsSync(dir)) rmSync(dir, { recursive: true });
    },

    backup(now) {
      q.deleteStaleSessions.run(now - TOKEN_TTL);
      // Files left by pushes that lost or never finished. A day's grace: a file is uploaded before its record.
      const unused = transaction(() => {
        const rows = q.unusedBlobs.all(now - DAY) as { user_id: number; id: string }[];
        for (const row of rows) q.deleteBlob.run(row.user_id, row.id);
        return rows;
      });
      for (const row of unused) unlinkSync(blobPath(row.user_id, row.id));

      const target = join(backupDir, backupName(now));
      if (existsSync(target)) return;
      db.prepare("VACUUM INTO ?").run(target);
      const files = readdirSync(backupDir).filter((name) => /^kailian-\d{8}\.db$/.test(name)).sort();
      for (const name of files.slice(0, -BACKUPS_KEPT)) unlinkSync(join(backupDir, name));
    },

    close() {
      db.close();
    },
  };
}
