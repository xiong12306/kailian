// @vitest-environment node
// Node environment: jsdom Blobs lose their methods when fake-indexeddb structured-clones them; real browsers keep them.
import { beforeEach, describe, expect, it } from "vitest";
import { db, wipeAll } from "../../db";
import type { BodyLog } from "../../domain/types";
import { fitWithin, groupPhotos, latestAverage, logWeight, savePhoto, waistSeries, weightSeries } from "./data";

beforeEach(async () => {
  await wipeAll();
});

describe("logWeight", () => {
  it("overwrites the weight logged the same day", async () => {
    await logWeight("2026-12-07", 75);
    await logWeight("2026-12-07", 74.6);
    const logs = await db.bodyLogs.toArray();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ id: "2026-12-07", date: "2026-12-07", weightKg: 74.6 });
  });

  it("keeps the day's waist when only the weight is logged again, and replaces it when given", async () => {
    await logWeight("2026-12-07", 75, 84);
    await logWeight("2026-12-07", 74.8);
    expect((await db.bodyLogs.toArray())[0]).toMatchObject({ weightKg: 74.8, waistCm: 84 });
    await logWeight("2026-12-07", 74.8, 83.5);
    expect((await db.bodyLogs.toArray())[0]).toMatchObject({ weightKg: 74.8, waistCm: 83.5 });
  });

  it("keeps other days apart", async () => {
    await logWeight("2026-12-06", 75);
    await logWeight("2026-12-07", 74.6);
    expect(await db.bodyLogs.count()).toBe(2);
  });

  it("rejects weights that are not positive numbers", async () => {
    await expect(logWeight("2026-12-07", 0)).rejects.toThrow("体重");
    await expect(logWeight("2026-12-07", Number.NaN)).rejects.toThrow("体重");
    await expect(logWeight("2026-12-07", 75, -1)).rejects.toThrow("腰围");
    expect(await db.bodyLogs.count()).toBe(0);
  });
});

describe("latestAverage", () => {
  it("is undefined without any weight", async () => {
    expect(await latestAverage("2026-12-07")).toBeUndefined();
  });

  it("averages the 7 days ending on the day", async () => {
    await logWeight("2026-11-30", 80); // 8 days before: outside the window
    await logWeight("2026-12-01", 76);
    await logWeight("2026-12-07", 75);
    expect(await latestAverage("2026-12-07")).toBe(75.5);
  });

  it("ignores later days and falls back to the last weighed day after a gap", async () => {
    await logWeight("2026-11-20", 76);
    await logWeight("2026-11-21", 75);
    await logWeight("2026-12-10", 70);
    expect(await latestAverage("2026-12-07")).toBe(75.5);
  });
});

describe("series", () => {
  const logs: BodyLog[] = [
    { id: "2026-10-01", date: "2026-10-01", weightKg: 80 },
    { id: "2026-11-30", date: "2026-11-30", weightKg: 76, waistCm: 85 },
    { id: "2026-12-05", date: "2026-12-05", note: "no weight" },
    { id: "2026-12-06", date: "2026-12-06", weightKg: 75 },
    { id: "2026-12-07", date: "2026-12-07", weightKg: 74, waistCm: 84 },
  ];

  it("limits points to the range but averages over the full history", () => {
    const { points, trend } = weightSeries(logs, 30, "2026-12-07");
    expect(points.map((p) => p.x)).toEqual(["2026-11-30", "2026-12-06", "2026-12-07"]);
    expect(trend.map((p) => p.y)).toEqual([76, 75.5, 74.5]);
    expect(weightSeries(logs, "all", "2026-12-07").points).toHaveLength(4);
  });

  it("starts the average line with days from before the range", () => {
    const early: BodyLog[] = [{ id: "2026-11-07", date: "2026-11-07", weightKg: 78 }, { id: "2026-11-10", date: "2026-11-10", weightKg: 76 }];
    const { points, trend } = weightSeries(early, 30, "2026-12-07");
    expect(points).toEqual([{ x: "2026-11-10", y: 76 }]);
    expect(trend).toEqual([{ x: "2026-11-10", y: 77 }]);
  });

  it("takes only days with a waist", () => {
    expect(waistSeries(logs, 90, "2026-12-07")).toEqual([
      { x: "2026-11-30", y: 85 },
      { x: "2026-12-07", y: 84 },
    ]);
  });
});

describe("photos", () => {
  const blob = (n: number) => new Blob([new Uint8Array([n])], { type: "image/jpeg" });

  it("replaces the same view on the same day and groups by date, newest first", async () => {
    await savePhoto("2026-12-01", "front", blob(1));
    await savePhoto("2026-12-07", "front", blob(2));
    await savePhoto("2026-12-07", "side", blob(3));
    await savePhoto("2026-12-07", "front", blob(4));
    const photos = await db.photos.toArray();
    expect(photos.map((p) => p.id).sort()).toEqual(["2026-12-01-front", "2026-12-07-front", "2026-12-07-side"]);
    const groups = groupPhotos(photos);
    expect(groups.map((g) => g.date)).toEqual(["2026-12-07", "2026-12-01"]);
    const front = groups[0].views.front;
    expect(front).toBeDefined();
    expect(Array.from(new Uint8Array(await (front as { blob: Blob }).blob.arrayBuffer()))).toEqual([4]);
    expect(groups[0].views.back).toBeUndefined();
  });

  it("refuses a photo whose type is unknown, since it could not be synced", async () => {
    await expect(savePhoto("2026-12-07", "front", new Blob([new Uint8Array([1])]))).rejects.toThrow("照片格式认不出来");
    expect(await db.photos.count()).toBe(0);
  });

  it("fits the longest edge into 1280 without scaling up", () => {
    expect(fitWithin(4000, 3000, 1280)).toEqual({ width: 1280, height: 960 });
    expect(fitWithin(3000, 4000, 1280)).toEqual({ width: 960, height: 1280 });
    expect(fitWithin(800, 600, 1280)).toEqual({ width: 800, height: 600 });
  });
});
