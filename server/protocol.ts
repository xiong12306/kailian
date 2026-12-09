/** Tables whose rows are synced. `settings` never leaves the device. */
export const SYNCED_TABLES = ["profile", "plans", "workouts", "sets", "activities", "meals", "bodyLogs", "photos", "reviews", "formChecks"] as const;
export type SyncedTable = (typeof SYNCED_TABLES)[number];

/** One version of one row. `data` is the whole row (for photos: without `blob`); absent when deleted. */
export interface Change { table: SyncedTable; id: string; updatedAt: number; deleted: boolean; data?: Record<string, unknown> }

export interface SyncRequest { cursor: number; changes: Change[] }
/** `changes` are rows changed on the server after `cursor` as it stood before this request's own changes were applied. */
export interface SyncResponse { cursor: number; changes: Change[]; more: boolean }

export interface Session { token: string; username: string }
export interface ApiError { error: string }

export const MAX_CHANGES = 500;
