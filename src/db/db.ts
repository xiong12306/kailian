import { Dexie, type EntityTable } from "dexie";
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

/** The local database. Every table of the app lives here. */
export const db = new Dexie("kailian") as Dexie & {
  profile: EntityTable<Profile, "id">;
  settings: EntityTable<Settings, "id">;
  plans: EntityTable<Plan, "id">;
  workouts: EntityTable<Workout, "id">;
  sets: EntityTable<SetLog, "id">;
  activities: EntityTable<Activity, "id">;
  meals: EntityTable<Meal, "id">;
  bodyLogs: EntityTable<BodyLog, "id">;
  photos: EntityTable<Photo, "id">;
  reviews: EntityTable<Review, "id">;
  formChecks: EntityTable<FormCheck, "id">;
};

db.version(1).stores({
  profile: "id",
  settings: "id",
  plans: "++id, active",
  workouts: "++id, date",
  sets: "++id, workoutId, exerciseId, [exerciseId+at]",
  activities: "++id, date",
  meals: "++id, date",
  bodyLogs: "++id, &date",
  photos: "++id, date",
  reviews: "++id, &weekStart",
  formChecks: "++id, date, exerciseId",
});

/** Table names in export order. */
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
