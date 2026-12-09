import { Dexie, type EntityTable, type Table } from "dexie";
import type { SyncedTable } from "../../server/protocol";
import type {
  Activity,
  BodyLog,
  FormCheck,
  Meal,
  Photo,
  Plan,
  Profile,
  Review,
  SetLog,
  Settings,
  Workout,
} from "../domain/types";
import { trackMiddleware } from "./track";

/** A synced row written on this device and not yet pushed. `key` is the row's primary key as a string. */
export interface LocalChange { table: SyncedTable; key: string; deleted: 0 | 1; at: number }
/** Device-local bookkeeping such as the sync session and cursor. */
export interface Meta { key: string; value: unknown }

/** The local database. Every table of the app lives here. */
// String-keyed tables are typed as plain Tables so that inserts must carry their id (EntityTable would make it optional).
export const db = new Dexie("kailian2") as Dexie & {
  profile: EntityTable<Profile, "id">;
  settings: EntityTable<Settings, "id">;
  plans: Table<Plan, string>;
  workouts: Table<Workout, string>;
  sets: Table<SetLog, string>;
  activities: Table<Activity, string>;
  meals: Table<Meal, string>;
  bodyLogs: Table<BodyLog, string>;
  photos: Table<Photo, string>;
  reviews: Table<Review, string>;
  formChecks: Table<FormCheck, string>;
  changes: Table<LocalChange, [string, string]>;
  meta: EntityTable<Meta, "key">;
};

db.version(1).stores({
  profile: "id",
  settings: "id",
  plans: "id, active",
  workouts: "id, date",
  sets: "id, workoutId, exerciseId, [exerciseId+at]",
  activities: "id, date",
  meals: "id, date",
  bodyLogs: "id",
  photos: "id, date",
  reviews: "id",
  formChecks: "id, date, exerciseId",
  changes: "[table+key], at",
  meta: "key",
});

db.use(trackMiddleware);

/** Data table names in export order; `changes` and `meta` are bookkeeping and not exported. */
export const TABLE_NAMES = [
  "profile",
  "settings",
  "plans",
  "workouts",
  "sets",
  "activities",
  "meals",
  "bodyLogs",
  "photos",
  "reviews",
  "formChecks",
] as const;
export type TableName = (typeof TABLE_NAMES)[number];
