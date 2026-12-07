import { useLiveQuery } from "dexie-react-hooks";
import type { Plan, Profile, Settings } from "../domain/types";
import { db } from "./db";
import { activePlan } from "./queries";

// Each hook: undefined while loading, null when there is no row.

export function useProfile(): Profile | null | undefined {
  return useLiveQuery(async () => (await db.profile.get(1)) ?? null);
}

/** The app makes sure the row exists on start (getSettings), so null only shows up right after a wipe. */
export function useSettings(): Settings | null | undefined {
  return useLiveQuery(async () => (await db.settings.get(1)) ?? null);
}

export function useActivePlan(): Plan | null | undefined {
  return useLiveQuery(activePlan);
}
