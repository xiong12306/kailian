import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, TABLE_NAMES } from "./db";
import { newId } from "./id";
import { asDraft, onLocalChange, untracked } from "./track";
import type { Meal, Profile } from "../domain/types";

const meal = (id: string, name = "米饭"): Meal => ({
  id, date: "2026-12-07", at: 5, name, kcal: 230, proteinG: 4, carbG: 50, fatG: 0.5, source: "table",
});

const profile: Profile = {
  id: 1, name: "小李", sex: "male", birthYear: 1998, heightCm: 175, startWeightKg: 75, phase: "cut",
  trainDays: [1], sports: [], injuries: "", dietNotes: "", createdAt: 1,
};

/** The changes table without the timestamps, sorted for stable comparison. */
async function recorded() {
  const rows = await db.changes.toArray();
  return rows
    .map(({ table, key, deleted }) => ({ table, key, deleted }))
    .sort((a, b) => (a.table + a.key).localeCompare(b.table + b.key));
}

beforeEach(async () => {
  const tables = [...TABLE_NAMES.map((n) => db.table(n)), db.changes, db.meta];
  await untracked(tables, async () => {
    for (const t of tables) await t.clear();
  });
});

describe("change tracking", () => {
  it("records add, put, update, modify, bulkAdd and bulkUpdate as live rows", async () => {
    await db.meals.add(meal("a"));
    await db.meals.put(meal("b"));
    await db.meals.update("a", { name: "面条" });
    await db.meals.bulkAdd([meal("c"), meal("d")]);
    await db.meals.where("date").equals("2026-12-07").modify({ kcal: 100 });
    await db.meals.bulkUpdate([{ key: "c", changes: { kcal: 1 } }, { key: "d", changes: { kcal: 2 } }]);
    expect(await recorded()).toEqual(["a", "b", "c", "d"].map((key) => ({ table: "meals", key, deleted: 0 })));
    expect((await db.meals.get("a"))?.kcal).toBe(100);
  });

  it("keeps one row per record, with the time of the last write", async () => {
    const now = vi.spyOn(Date, "now");
    now.mockReturnValue(1000);
    await db.meals.add(meal("a"));
    now.mockReturnValue(2000);
    await db.meals.update("a", { name: "面条" });
    now.mockRestore();
    expect(await db.changes.toArray()).toEqual([{ table: "meals", key: "a", deleted: 0, at: 2000 }]);
  });

  it("records delete, index delete and clear as deletions, one row per deleted record", async () => {
    await untracked([db.meals, db.sets], async () => {
      await db.meals.bulkAdd([meal("a"), meal("b"), meal("c")]);
      await db.sets.bulkAdd([
        { id: "s1", workoutId: "w1", exerciseId: "bench", slot: 0, index: 0, weightKg: 40, reps: 8, done: 1, at: 1 },
        { id: "s2", workoutId: "w1", exerciseId: "bench", slot: 0, index: 1, weightKg: 40, reps: 8, done: 1, at: 2 },
        { id: "s3", workoutId: "w2", exerciseId: "bench", slot: 0, index: 0, weightKg: 40, reps: 8, done: 1, at: 3 },
      ]);
    });
    await db.meals.delete("a");
    await db.sets.where("workoutId").equals("w1").delete();
    expect(await recorded()).toEqual([
      { table: "meals", key: "a", deleted: 1 },
      { table: "sets", key: "s1", deleted: 1 },
      { table: "sets", key: "s2", deleted: 1 },
    ]);
    await db.meals.clear();
    expect(await recorded()).toEqual([
      { table: "meals", key: "a", deleted: 1 },
      { table: "meals", key: "b", deleted: 1 },
      { table: "meals", key: "c", deleted: 1 },
      { table: "sets", key: "s1", deleted: 1 },
      { table: "sets", key: "s2", deleted: 1 },
    ]);
  });

  it("records the profile under key \"1\" and never records settings", async () => {
    await db.profile.put(profile);
    await db.settings.put({ id: 1, aiBaseUrl: "", aiKey: "sk", aiModel: "", theme: "dark" });
    await db.settings.update(1, { theme: "light" });
    await db.settings.clear();
    expect(await recorded()).toEqual([{ table: "profile", key: "1", deleted: 0 }]);
  });

  it("rolls the record back with the write when the transaction fails", async () => {
    await expect(
      db.transaction("rw", db.meals, async () => {
        await db.meals.add(meal("a"));
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await db.meals.count()).toBe(0);
    expect(await db.changes.count()).toBe(0);
  });

  it("does not record writes inside untracked, and records the next write outside it", async () => {
    await untracked([db.meals], async () => {
      await db.meals.add(meal("a"));
      await db.meals.update("a", { name: "面条" });
      await db.meals.add(meal("b"));
      await db.meals.delete("b");
    });
    expect(await db.meals.count()).toBe(1);
    expect(await db.changes.count()).toBe(0);
    await db.meals.add(meal("c"));
    expect(await recorded()).toEqual([{ table: "meals", key: "c", deleted: 0 }]);
  });

  it("records a single write without an explicit transaction", async () => {
    const id = newId();
    await db.meals.add(meal(id));
    expect(await recorded()).toEqual([{ table: "meals", key: id, deleted: 0 }]);
  });

  it("tells listeners about recorded writes only", async () => {
    const listener = vi.fn();
    const stop = onLocalChange(listener);
    await untracked([db.meals], async () => {
      await db.meals.add(meal("a"));
    });
    expect(listener).not.toHaveBeenCalled();
    await db.meals.add(meal("b"));
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    await db.meals.add(meal("c"));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("marks a recorded change as a draft, and refuses one that was not recorded", async () => {
    await db.meals.add(meal("a"));
    await asDraft("meals", "a");
    expect(await db.changes.toArray()).toEqual([{ table: "meals", key: "a", deleted: 0, at: 1 }]);
    await expect(asDraft("meals", "b")).rejects.toThrow();
  });
});
