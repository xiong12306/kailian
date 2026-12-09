import { liveQuery } from "dexie";
import { useSyncExternalStore } from "react";
import { db, onLocalChange } from "../db";
import { ApiFailure } from "./api";
import { engineStatus, subscribeEngine, syncNow } from "./engine";
import { EXPIRED_MESSAGE, getSession } from "./session";

export type SyncState = { status: "off" | "idle" | "syncing" | "error"; lastSyncAt: number | null; error: string | null; pending: number };

const DEBOUNCE_MS = 2000;

// Inputs of the state; `state` is derived from them and replaced as a whole so React sees a new snapshot.
let signedIn = false;
let error: string | null = null;
let pending = 0;
let state: SyncState = { status: "off", lastSyncAt: null, error: null, pending: 0 };
const listeners = new Set<() => void>();

function publish(): void {
  const { syncing, lastSyncAt } = engineStatus();
  const status = !signedIn ? "off" : syncing ? "syncing" : error !== null ? "error" : "idle";
  state = { status, lastSyncAt, error, pending };
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The sync status for the UI. `pending` counts local changes not yet pushed. Stays "off" until startAutoSync runs. */
export function useSyncState(): SyncState {
  return useSyncExternalStore(subscribe, () => state);
}

// This is where sync failures become state: the triggers below have no caller to hand them to.
function fail(err: unknown): void {
  error = err instanceof Error ? err.message : String(err);
  publish();
}

function run(): void {
  if (!signedIn) return;
  syncNow().then(
    () => {
      error = null;
      publish();
    },
    (err: unknown) => {
      if (!(err instanceof ApiFailure && err.status === 401)) {
        fail(err);
        return;
      }
      // syncNow has already forgotten the session; this only shows it.
      signedIn = false;
      error = EXPIRED_MESSAGE;
      publish();
    },
  );
}

/**
 * Syncs now if signed in, then after local changes (debounced), when the device comes online, when the app
 * becomes visible and when a session appears. Returns the function that stops all of it.
 */
export function startAutoSync(): () => void {
  signedIn = false;
  error = null;
  pending = 0;
  publish();

  let timer: ReturnType<typeof setTimeout> | undefined;
  const debounced = () => {
    clearTimeout(timer);
    timer = setTimeout(run, DEBOUNCE_MS);
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") run();
  };

  const sessionSub = liveQuery(getSession).subscribe({
    next: (session) => {
      const appeared = session !== null && !signedIn;
      signedIn = session !== null;
      if (appeared) error = null;
      publish();
      if (appeared) run();
    },
    error: fail,
  });
  const pendingSub = liveQuery(() => db.changes.count()).subscribe({
    next: (n) => {
      pending = n;
      publish();
    },
    error: fail,
  });
  const stopEngine = subscribeEngine(publish);
  const stopLocal = onLocalChange(debounced);
  window.addEventListener("online", run);
  document.addEventListener("visibilitychange", onVisible);

  return () => {
    clearTimeout(timer);
    sessionSub.unsubscribe();
    pendingSub.unsubscribe();
    stopEngine();
    stopLocal();
    window.removeEventListener("online", run);
    document.removeEventListener("visibilitychange", onVisible);
    signedIn = false;
    error = null;
    pending = 0;
    publish();
  };
}
