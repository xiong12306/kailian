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

const plan: Plan = {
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
  const workoutId = (await db.workouts.add({ date: "2026-12-07", name: "上肢", startedAt: 10, finishedAt: 20 })) as number;
  await db.sets.bulkAdd([
    { workoutId, exerciseId: "bench", index: 0, weightKg: 40, reps: 8, done: 1, at: 11 },
    { workoutId, exerciseId: "bench", index: 1, weightKg: 40, reps: 7, done: 0, at: 12 },
  ]);
  await db.activities.add({ date: "2026-12-06", kind: "basketball", minutes: 60, intensity: "hard", kcal: 600 });
  await db.meals.add({ date: "2026-12-07", at: 5, name: "米饭", kcal: 230, proteinG: 4, carbG: 50, fatG: 0.5, source: "table" });
  await db.bodyLogs.add({ date: "2026-12-07", weightKg: 75.2, waistCm: 84 });
  await db.photos.add({
    date: "2026-12-07",
    view: "front",
    blob: new Blob([new Uint8Array([0, 1, 2, 250, 255])], { type: "image/jpeg" }),
  });
  await db.reviews.add({
    weekStart: "2026-11-30",
    stats: { weekStart: "2026-11-30", workoutsDone: 3, workoutsPlanned: 4, volumeKg: 5000, sportMinutes: 60, daysWithMeals: 0 },
    findings: [{ level: "good", title: "完成得不错", detail: "继续" }],
    createdAt: 3,
  });
  await db.formChecks.add({ date: "2026-12-07", at: 9, exerciseId: "squat", reps: 5, findings: [] });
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
    await db.meals.add({ date: "2026-12-08", at: 6, name: "多出来的", kcal: 1, proteinG: 0, carbG: 0, fatG: 0, source: "manual" });
    await importAll(file);
    expect(await db.meals.count()).toBe(1);
  });

  it("rejects a file that is not an export", async () => {
    await expect(importAll(new Blob([JSON.stringify({ hello: 1 })]))).rejects.toThrow("不是开练导出的数据文件");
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

  it("putBodyLog overwrites the same day", async () => {
    await putBodyLog({ date: "2026-12-07", weightKg: 75 });
    await putBodyLog({ date: "2026-12-07", weightKg: 74.6 });
    const logs = await db.bodyLogs.toArray();
    expect(logs).toHaveLength(1);
    expect(logs[0].weightKg).toBe(74.6);
  });
});
