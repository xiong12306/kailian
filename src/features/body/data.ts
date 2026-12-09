import { db, putBodyLog } from "../../db";
import { addDays } from "../../domain/dates";
import { movingAverage } from "../../domain/stats";
import type { BodyLog, Day, Photo } from "../../domain/types";
import type { ChartPoint } from "../../ui";

export type PhotoView = Photo["view"];
export const PHOTO_VIEWS: PhotoView[] = ["front", "side", "back"];
export const VIEW_NAMES: Record<PhotoView, string> = { front: "正面", side: "侧面", back: "背面" };

function checkPositive(name: string, n: number) {
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${name}必须是大于 0 的数字，收到的是 ${n}`);
}

/**
 * Records the weight for a day, replacing any weight already logged that day.
 * The waist is replaced when given; when omitted, a waist logged earlier that day is kept.
 */
export async function logWeight(day: Day, weightKg: number, waistCm?: number): Promise<void> {
  checkPositive("体重", weightKg);
  if (waistCm !== undefined) checkPositive("腰围", waistCm);
  await db.transaction("rw", db.bodyLogs, async () => {
    const existing = await db.bodyLogs.get(day);
    const waist = waistCm ?? existing?.waistCm;
    await putBodyLog({
      date: day,
      weightKg,
      ...(waist === undefined ? {} : { waistCm: waist }),
      ...(existing?.note === undefined ? {} : { note: existing.note }),
    });
  });
}

/**
 * The 7-day average weight ending on the most recent day with a weight on or before `day`,
 * so a few days without weighing do not blank the number. Undefined when nothing was ever logged.
 */
export async function latestAverage(day: Day): Promise<number | undefined> {
  const logs = await db.bodyLogs.where("id").belowOrEqual(day).toArray();
  return latestAverageOf(logs, day);
}

/** Same as latestAverage, over logs already in memory. */
export function latestAverageOf(logs: BodyLog[], day: Day): number | undefined {
  const weighed = logs.filter((l) => l.weightKg !== undefined && l.date <= day);
  if (weighed.length === 0) return undefined;
  const last = weighed.reduce((a, b) => (b.date > a.date ? b : a)).date;
  return movingAverage(weighed, last);
}

export type Range = 30 | 90 | "all";

/** Raw weights and their 7-day average for the logged days in the range ending on `day`. Logs must be sorted by date. */
export function weightSeries(logs: BodyLog[], range: Range, day: Day): { points: ChartPoint[]; trend: ChartPoint[] } {
  const from = range === "all" ? "" : addDays(day, -(range - 1));
  const shown = logs.filter((l) => l.weightKg !== undefined && l.date >= from && l.date <= day);
  return {
    points: shown.map((l) => ({ x: l.date, y: l.weightKg as number })),
    // The average looks back past the range start, so the line starts at a real value.
    trend: shown.map((l) => ({ x: l.date, y: movingAverage(logs, l.date) as number })),
  };
}

/** Waist measurements in the range ending on `day`. Logs must be sorted by date. */
export function waistSeries(logs: BodyLog[], range: Range, day: Day): ChartPoint[] {
  const from = range === "all" ? "" : addDays(day, -(range - 1));
  return logs
    .filter((l) => l.waistCm !== undefined && l.date >= from && l.date <= day)
    .map((l) => ({ x: l.date, y: l.waistCm as number }));
}

/** Stores a photo; a photo of the same view on the same day is replaced. */
export async function savePhoto(day: Day, view: PhotoView, blob: Blob): Promise<void> {
  // The server stores a photo with its type and refuses one without; let it fail here, not stuck in sync.
  if (blob.type === "") throw new Error("照片格式认不出来");
  await db.photos.put({ id: `${day}-${view}`, date: day, view, blob });
}

export async function deletePhoto(id: string): Promise<void> {
  await db.photos.delete(id);
}

export interface PhotoDay {
  date: Day;
  views: Partial<Record<PhotoView, Photo>>;
}

/** Photos grouped by date, newest date first. */
export function groupPhotos(photos: Photo[]): PhotoDay[] {
  const byDate = new Map<Day, PhotoDay>();
  for (const p of photos) {
    const g = byDate.get(p.date) ?? { date: p.date, views: {} };
    g.views[p.view] = p;
    byDate.set(p.date, g);
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** Size that fits inside a square of `maxEdge`, keeping the aspect ratio; never scales up. */
export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
