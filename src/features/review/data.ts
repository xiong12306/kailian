import { db, getProfile } from "../../db";
import { chat } from "../../domain/ai";
import { addDays, fromDay, toDay, weekdayOf } from "../../domain/dates";
import { targets } from "../../domain/nutrition";
import { reviewFindings, reviewPrompt } from "../../domain/review";
import { movingAverage, weekStats } from "../../domain/stats";
import type { Day, Plan, Profile, Review, Settings, Targets, WeekStats } from "../../domain/types";

const SOURCE_TABLES = [db.profile, db.plans, db.workouts, db.sets, db.activities, db.meals, db.bodyLogs];

function checkMonday(weekStart: Day) {
  if (weekdayOf(weekStart) !== 1) throw new Error(`复盘的周起始日 ${weekStart} 不是周一`);
}

async function requireProfile(): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) throw new Error("还没有建档，无法生成复盘");
  return profile;
}

/** The day's targets for that week: computed from the 7-day average weight at the week's end, or the start weight without any log. */
async function weekTargets(profile: Profile, weekStart: Day): Promise<Targets> {
  const weekEnd = addDays(weekStart, 6);
  const logs = await db.bodyLogs.where("date").between(addDays(weekEnd, -6), weekEnd, true, true).toArray();
  const weight = movingAverage(logs, weekEnd) ?? profile.startWeightKg;
  return targets(profile, weight, fromDay(weekStart).getFullYear());
}

/**
 * The plan the person followed that week: the latest one started on or before the week's last day.
 * Older plans stay in the table when a plan is replaced, so past weeks keep being judged against their own plan.
 */
async function planForWeek(weekEnd: Day): Promise<Plan | undefined> {
  const plans = await db.plans.toArray();
  return plans
    .filter((p) => toDay(new Date(p.startedAt)) <= weekEnd)
    .reduce<Plan | undefined>((latest, p) => (latest === undefined || p.startedAt > latest.startedAt ? p : latest), undefined);
}

/** Reads the week's records and computes its stats and findings. Does not store anything. */
export async function computeReview(weekStart: Day): Promise<Omit<Review, "id" | "aiText">> {
  checkMonday(weekStart);
  const profile = await requireProfile();
  const weekEnd = addDays(weekStart, 6);
  const workouts = await db.workouts.where("date").between(weekStart, weekEnd, true, true).toArray();
  const ids = workouts.map((w) => w.id).filter((id): id is number => id !== undefined);
  const stats: WeekStats = weekStats({
    weekStart,
    plan: await planForWeek(weekEnd),
    // The week someone onboards counts only the plan days from that day on.
    since: toDay(new Date(profile.createdAt)),
    workouts,
    sets: await db.sets.where("workoutId").anyOf(ids).toArray(),
    activities: await db.activities.where("date").between(weekStart, weekEnd, true, true).toArray(),
    meals: await db.meals.where("date").between(weekStart, weekEnd, true, true).toArray(),
    // The week before is needed for the weight change.
    bodyLogs: await db.bodyLogs.where("date").between(addDays(weekStart, -7), weekEnd, true, true).toArray(),
  });
  const findings = reviewFindings(stats, profile, await weekTargets(profile, weekStart));
  return { weekStart, stats, findings, createdAt: Date.now() };
}

/** The stored review of the week; computes and stores it first when there is none. */
export async function ensureReview(weekStart: Day): Promise<Review> {
  checkMonday(weekStart);
  // One read-write transaction, so two calls at once (React StrictMode) cannot both insert.
  return db.transaction("rw", [db.reviews, ...SOURCE_TABLES], async () => {
    const stored = await db.reviews.where("weekStart").equals(weekStart).first();
    if (stored) return stored;
    const review: Review = await computeReview(weekStart);
    review.id = await db.reviews.add(review);
    return review;
  });
}

/**
 * Computes the week again from the current records and replaces the stored review.
 * The AI advice is kept only when the numbers did not change, since it was written about them.
 */
export async function recomputeReview(weekStart: Day): Promise<Review> {
  checkMonday(weekStart);
  return db.transaction("rw", [db.reviews, ...SOURCE_TABLES], async () => {
    const stored = await db.reviews.where("weekStart").equals(weekStart).first();
    const fresh: Review = await computeReview(weekStart);
    if (stored) {
      fresh.id = stored.id;
      if (stored.aiText !== undefined && JSON.stringify(stored.stats) === JSON.stringify(fresh.stats)) fresh.aiText = stored.aiText;
    }
    await db.reviews.put(fresh);
    return fresh;
  });
}

/** True when the AI endpoint, key and model are all filled in. */
export function aiConfigured(settings: Settings): boolean {
  return settings.aiBaseUrl.trim() !== "" && settings.aiKey.trim() !== "" && settings.aiModel.trim() !== "";
}

/** Asks the AI for next week's adjustments based on the stored review, stores the answer on it and returns it. */
export async function adviseReview(settings: Settings, weekStart: Day): Promise<string> {
  checkMonday(weekStart);
  const review = await db.reviews.where("weekStart").equals(weekStart).first();
  if (!review) throw new Error(`${weekStart} 这一周还没有复盘`);
  const profile = await requireProfile();
  const prompt = reviewPrompt(review.stats, review.findings, profile, await weekTargets(profile, weekStart));
  const text = (await chat(settings, [{ role: "user", content: prompt }])).trim();
  if (!text) throw new Error("AI 返回了空的回答");
  const updated = await db.reviews.where("weekStart").equals(weekStart).modify({ aiText: text });
  if (updated !== 1) throw new Error(`保存 AI 建议时找到了 ${updated} 份复盘`);
  return text;
}
