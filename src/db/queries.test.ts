// @vitest-environment node
// Node environment: jsdom Blobs lose their methods when fake-indexeddb structured-clones them; real browsers keep them.
import { beforeEach, describe, expect, it } from "vitest";
import { db, TABLE_NAMES } from "./db";
import {
  activePlan,
  exportAll,
  getSettings,
  importAll,
  putBodyLog,
  replaceActivePlan,
  saveProfile,
  wipeAll,
} from "./queries";
import type { Plan, Profile } from "../domain/types";

const profile: Profile = {
  id: 1,
  name: "小李",
  sex: "male",
  birthYear: 1998,
  heightCm: 175,
  startWeightKg: 75,
  phase: "cut",
  trainDays: [1, 2, 4, 5],
  sports: [{ kind: "basketball", weekdays: [6] }],
  injuries: "",
  dietNotes: "",
  createdAt: 1,
};

const plan: Omit<Plan, "id"> = {
  name: "上下肢分化",
  templateId: "upper-lower",
  startedAt: 1,
  active: 1,
  days: [{ id: "d1", name: "上肢", weekday: 1, items: [{ exerciseId: "bench", sets: 3, repMin: 6, repMax: 10, restSec: 150 }] }],
};

async function seed() {
  await saveProfile(profile);
  await getSettings();
  await replaceActivePlan(plan);
  const workoutId = await db.workouts.add({ id: "w1", date: "2026-12-07", name: "上肢", startedAt: 10, finishedAt: 20 });
  await db.sets.bulkAdd([
    { id: "s1", workoutId, exerciseId: "bench", slot: 0, index: 0, weightKg: 40, reps: 8, done: 1, at: 11 },
    { id: "s2", workoutId, exerciseId: "bench", slot: 0, index: 1, weightKg: 40, reps: 7, done: 0, at: 12 },
  ]);
  await db.activities.add({ id: "a1", date: "2026-12-06", kind: "basketball", minutes: 60, intensity: "hard", kcal: 600 });
  await db.meals.add({ id: "m1", date: "2026-12-07", at: 5, name: "米饭", kcal: 230, proteinG: 4, carbG: 50, fatG: 0.5, source: "table" });
  await db.bodyLogs.add({ id: "2026-12-07", date: "2026-12-07", weightKg: 75.2, waistCm: 84 });
  await db.photos.add({
    id: "2026-12-07-front",
    date: "2026-12-07",
    view: "front",
    blob: new Blob([new Uint8Array([0, 1, 2, 250, 255])], { type: "image/jpeg" }),
  });
  await db.reviews.add({
    id: "2026-11-30",
    weekStart: "2026-11-30",
    stats: { weekStart: "2026-11-30", workoutsDone: 3, workoutsPlanned: 4, volumeKg: 5000, sportMinutes: 60, daysWithMeals: 0 },
    findings: [{ level: "good", title: "完成得不错", detail: "继续" }],
    createdAt: 3,
  });
  await db.formChecks.add({ id: "f1", date: "2026-12-07", at: 9, exerciseId: "squat", reps: 5, findings: [] });
}

async function snapshot() {
  const out: Record<string, unknown[]> = {};
  for (const name of TABLE_NAMES) out[name] = await db.table(name).toArray();
  return out;
}

beforeEach(async () => {
  await wipeAll();
});

describe("exportAll / importAll", () => {
  it("round-trips every table, including photo bytes", async () => {
    await seed();
    const before = await snapshot();
    const beforePhotoBytes = Array.from(new Uint8Array(await (before.photos[0] as { blob: Blob }).blob.arrayBuffer()));

    const file = await exportAll();
    await wipeAll();
    expect(await db.profile.count()).toBe(0);
    await importAll(file);

    const after = await snapshot();
    for (const name of TABLE_NAMES) {
      expect(after[name], name).toHaveLength(before[name].length);
      expect(before[name].length, name).toBeGreaterThan(0);
    }
    const strip = (rows: unknown[]) => rows.map((r) => ({ ...(r as object), blob: undefined }));
    for (const name of TABLE_NAMES) expect(strip(after[name]), name).toEqual(strip(before[name]));

    const photo = after.photos[0] as { blob: Blob };
    expect(photo.blob.type).toBe("image/jpeg");
    expect(Array.from(new Uint8Array(await photo.blob.arrayBuffer()))).toEqual(beforePhotoBytes);
  });

  it("import replaces existing data instead of merging", async () => {
    await seed();
    const file = await exportAll();
    await db.meals.add({ id: "m2", date: "2026-12-08", at: 6, name: "多出来的", kcal: 1, proteinG: 0, carbG: 0, fatG: 0, source: "manual" });
    await importAll(file);
    expect(await db.meals.count()).toBe(1);
  });

  it("rejects a file that is not an export", async () => {
    await expect(importAll(new Blob([JSON.stringify({ hello: 1 })]))).rejects.toThrow("不是开练导出的数据文件");
  });

  it("leaves the AI key out of the export and keeps the current AI settings on import", async () => {
    await seed();
    await db.settings.put({ id: 1, aiBaseUrl: "https://a.example/v1", aiKey: "sk-old", aiModel: "m-old", theme: "light" });
    const file = await exportAll();
    const text = await file.text();
    expect(text).not.toContain("sk-old");
    expect(JSON.parse(text).tables.settings[0]).toMatchObject({ aiKey: "", aiBaseUrl: "https://a.example/v1", theme: "light" });

    // On another device: its own AI settings stay, the theme comes from the file.
    await db.settings.put({ id: 1, aiBaseUrl: "https://b.example/v1", aiKey: "sk-new", aiModel: "m-new", theme: "dark" });
    await importAll(file);
    expect(await db.settings.toArray()).toEqual([
      { id: 1, aiBaseUrl: "https://b.example/v1", aiKey: "sk-new", aiModel: "m-new", theme: "light" },
    ]);
  });

  /** The parsed export file and its tables, to break on purpose. */
  async function exported(): Promise<{ raw: object; tables: Record<string, Record<string, unknown>[]> }> {
    const raw = JSON.parse(await (await exportAll()).text()) as { tables: Record<string, Record<string, unknown>[]> };
    return { raw, tables: raw.tables };
  }

  it("checks the profile row before touching the database", async () => {
    await seed();
    const { raw, tables } = await exported();
    delete tables.profile[0].trainDays;
    await db.meals.add({ id: "m2", date: "2026-12-08", at: 6, name: "导入失败也要留着", kcal: 1, proteinG: 0, carbG: 0, fatG: 0, source: "manual" });
    await expect(importAll(new Blob([JSON.stringify(raw)]))).rejects.toThrow("资料的 trainDays 不对");
    expect(await db.meals.count()).toBe(2);

    const again = await exported();
    again.tables.profile[0].name = "";
    await expect(importAll(new Blob([JSON.stringify(again.raw)]))).rejects.toThrow("资料的 name 不对");
  });

  it("rejects sets whose workout is not in the file", async () => {
    await seed();
    const { raw, tables } = await exported();
    tables.sets[0].workoutId = "w999";
    await expect(importAll(new Blob([JSON.stringify(raw)]))).rejects.toThrow("workoutId w999");
  });
});

describe("plans and settings", () => {
  it("keeps exactly one active plan", async () => {
    await replaceActivePlan(plan);
    const id = await replaceActivePlan({ ...plan, name: "新计划" });
    expect((await activePlan())?.id).toBe(id);
    expect(await db.plans.where("active").equals(1).count()).toBe(1);
    expect(await db.plans.count()).toBe(2);
  });

  it("writes default settings once", async () => {
    expect(await db.settings.count()).toBe(0);
    expect((await getSettings()).theme).toBe("dark");
    expect(await db.settings.count()).toBe(1);
  });

  it("returns the newest of several active plans (two devices that each switched plans)", async () => {
    await db.plans.bulkAdd([
      { ...plan, id: "p1", startedAt: 5 },
      { ...plan, id: "p2", startedAt: 9 },
      { ...plan, id: "p3", startedAt: 7 },
    ]);
    expect((await activePlan())?.id).toBe("p2");
  });

  it("putBodyLog overwrites the same day, keyed by the date", async () => {
    await putBodyLog({ date: "2026-12-07", weightKg: 75 });
    await putBodyLog({ date: "2026-12-07", weightKg: 74.6 });
    const logs = await db.bodyLogs.toArray();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toEqual({ id: "2026-12-07", date: "2026-12-07", weightKg: 74.6 });
  });
});
