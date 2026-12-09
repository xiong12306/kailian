import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, onLocalChange, TABLE_NAMES, untracked } from "../db";
import type { Meal } from "../domain/types";
import { ApiFailure } from "./api";
import { startAutoSync, useSyncState } from "./auto";
import { syncNow } from "./engine";
import { getSession } from "./session";

vi.mock("./engine", () => ({
  syncNow: vi.fn(),
  engineStatus: () => ({ syncing: false, lastSyncAt: null }),
  subscribeEngine: () => () => {},
}));

const sync = vi.mocked(syncNow);
let stop: (() => void) | undefined;

const meal = (id: string): Meal => ({
  id, date: "2026-12-07", at: 5, name: "米饭", kcal: 230, proteinG: 4, carbG: 50, fatG: 0.5, source: "table",
});

/**
 * Lets IndexedDB and liveQuery make progress under the fake timers: fake-indexeddb runs on setImmediate, which is not
 * faked, and Dexie's liveQuery schedules with setTimeout(0), which is run here by hand. Longer timers are left alone.
 */
async function until(check: () => boolean): Promise<void> {
  for (let i = 0; i < 500; i++) {
    if (check()) return;
    await act(async () => {
      if (vi.isFakeTimers()) vi.advanceTimersByTime(0);
      await new Promise<void>((resolve) => setImmediate(resolve));
    });
  }
  throw new Error("condition never became true");
}

async function signIn(): Promise<void> {
  await untracked([db.meta], async () => {
    await db.meta.bulkPut([
      { key: "session", value: { token: "t", username: "xiaoli" } },
      { key: "cursor", value: 0 },
    ]);
  });
}

/** A tracked write, as any page makes; resolves once its transaction has committed and been reported. */
async function localChange(id: string): Promise<void> {
  const reported = new Promise<void>((resolve) => {
    const off = onLocalChange(() => {
      off();
      resolve();
    });
  });
  await db.meals.add(meal(id));
  await reported;
}

function setVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(async () => {
  const tables = [...TABLE_NAMES.map((n) => db.table(n)), db.meta];
  await untracked(tables, async () => {
    for (const t of tables) await t.clear();
    await db.changes.clear();
  });
  sync.mockReset();
  sync.mockResolvedValue(undefined);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});

afterEach(() => {
  stop?.();
  stop = undefined;
  vi.useRealTimers();
});

describe("startAutoSync", () => {
  it("syncs right away when signed in, and when a session appears", async () => {
    stop = startAutoSync();
    const { result } = renderHook(() => useSyncState());
    await until(() => result.current.status === "off");
    window.dispatchEvent(new Event("online"));
    expect(sync).not.toHaveBeenCalled();

    await signIn();
    await until(() => sync.mock.calls.length === 1);
    await until(() => result.current.status === "idle");
  });

  it("syncs 2 seconds after the last local change", async () => {
    await signIn();
    stop = startAutoSync();
    await until(() => sync.mock.calls.length === 1);

    await localChange("a");
    vi.advanceTimersByTime(1000);
    await localChange("b");
    vi.advanceTimersByTime(1999);
    expect(sync).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(sync).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(10_000);
    expect(sync).toHaveBeenCalledTimes(2);
  });

  it("counts pending changes", async () => {
    // Real timers: with setTimeout faked, a second liveQuery started next to the session one never emits in tests.
    vi.useRealTimers();
    stop = startAutoSync();
    const { result } = renderHook(() => useSyncState());
    await localChange("a");
    await localChange("b");
    await until(() => result.current.pending === 2);
  });

  it("syncs when the device comes online and when the app becomes visible", async () => {
    await signIn();
    stop = startAutoSync();
    await until(() => sync.mock.calls.length === 1);

    window.dispatchEvent(new Event("online"));
    expect(sync).toHaveBeenCalledTimes(2);
    setVisibility("hidden");
    expect(sync).toHaveBeenCalledTimes(2);
    setVisibility("visible");
    expect(sync).toHaveBeenCalledTimes(3);
  });

  it("turns off with a hint when the server says the login is no longer valid", async () => {
    await signIn();
    sync.mockRejectedValueOnce(new ApiFailure(401, "请重新登录"));
    stop = startAutoSync();
    const { result } = renderHook(() => useSyncState());

    await until(() => result.current.status === "off" && result.current.error !== null);
    expect(result.current.error).toBe("登录已失效，请重新登录");
    // Forgetting the session is the engine's job (syncNow), mocked out here.
    expect(await getSession()).not.toBeNull();
  });

  it("shows other errors and retries on the next trigger", async () => {
    await signIn();
    sync.mockRejectedValueOnce(new TypeError("fetch failed"));
    stop = startAutoSync();
    const { result } = renderHook(() => useSyncState());

    await until(() => result.current.status === "error");
    expect(result.current.error).toBe("fetch failed");
    window.dispatchEvent(new Event("online"));
    expect(sync).toHaveBeenCalledTimes(2);
    await until(() => result.current.status === "idle");
    expect(result.current.error).toBeNull();
  });

  it("stops listening once the returned function is called", async () => {
    await signIn();
    stop = startAutoSync();
    await until(() => sync.mock.calls.length === 1);
    stop();
    stop = undefined;

    await localChange("a");
    vi.advanceTimersByTime(5000);
    window.dispatchEvent(new Event("online"));
    setVisibility("visible");
    expect(sync).toHaveBeenCalledTimes(1);
  });
});
