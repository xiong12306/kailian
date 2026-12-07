import { db } from "../../db";
import { addDays, fromDay, today, weekStart } from "../../domain/dates";
import { adjustKcal, targets } from "../../domain/nutrition";
import { movingAverage } from "../../domain/stats";
import type { BodyLog, Day, Food, Meal, Profile, Targets } from "../../domain/types";

const round1 = (n: number) => Math.round(n * 10) / 10;

// ---- targets ----

/** Weigh-ins a 7-day window needs before its average may move the calorie target. */
const MIN_WEIGH_INS = 3;

function weighInsIn(logs: BodyLog[], day: Day): number {
  const from = addDays(day, -6);
  return logs.filter((l) => l.weightKg !== undefined && l.date >= from && l.date <= day).length;
}

/**
 * The day's target: targets() at the 7-day average weight ending on `day` (start weight when nothing is logged),
 * then nudged by adjustKcal with the change between that average and the one a week earlier. The nudge needs
 * at least MIN_WEIGH_INS weigh-ins in each of the two weeks; a single weigh-in is too noisy to act on.
 */
export function targetsFor(profile: Profile, bodyLogs: BodyLog[], day: Day): { targets: Targets; reason: string } {
  const avg = movingAverage(bodyLogs, day);
  const weightKg = avg ?? profile.startWeightKg;
  const lastWeekDay = addDays(day, -7);
  const weekBefore = movingAverage(bodyLogs, lastWeekDay);
  const enough = weighInsIn(bodyLogs, day) >= MIN_WEIGH_INS && weighInsIn(bodyLogs, lastWeekDay) >= MIN_WEIGH_INS;
  const weeklyChangeKg = enough && avg !== undefined && weekBefore !== undefined ? avg - weekBefore : undefined;

  const base = targets(profile, weightKg, fromDay(day).getFullYear());
  const adjusted = adjustKcal(base.kcal, profile.phase, weeklyChangeKg, weightKg);
  // Protein and fat stay put; the calorie nudge goes to carbs.
  const carbG = Math.round(base.carbG + (adjusted.kcal - base.kcal) / 4);
  if (carbG < 0) {
    throw new Error(`热量从 ${base.kcal} 千卡减掉 ${base.kcal - adjusted.kcal} 千卡后碳水不够分，蛋白质和脂肪已经占满了`);
  }
  return { targets: { ...base, kcal: adjusted.kcal, carbG }, reason: adjusted.reason };
}

/** Today's (or the given day's) targets from the stored profile and body logs. Throws before onboarding. */
export async function dailyTargets(day: Day = today()): Promise<{ targets: Targets; reason?: string }> {
  const profile = await db.profile.get(1);
  if (!profile) throw new Error("还没有建档，算不出每天的目标");
  const logs = await db.bodyLogs.where("date").between(addDays(day, -13), day, true, true).toArray();
  return targetsFor(profile, logs, day);
}

// ---- foods from the table ----

/**
 * Meal has no food id or serving count, so table meals carry them in the name: "米饭" for one serving,
 * "米饭 ×1.5" otherwise. parseTableMealName reads it back for "recently eaten" and for editing.
 */
export function tableMealName(food: Food, servings: number): string {
  return servings === 1 ? food.name : `${food.name} ×${servings}`;
}

export function parseTableMealName(name: string): { foodName: string; servings: number } {
  const m = /^(.*) ×(\d+(?:\.\d+)?)$/.exec(name);
  return m ? { foodName: m[1], servings: Number(m[2]) } : { foodName: name, servings: 1 };
}

export function mealFromFood(food: Food, servings: number): Pick<Meal, "name" | "kcal" | "proteinG" | "carbG" | "fatG"> {
  return {
    name: tableMealName(food, servings),
    kcal: Math.round(food.kcal * servings),
    proteinG: round1(food.proteinG * servings),
    carbG: round1(food.carbG * servings),
    fatG: round1(food.fatG * servings),
  };
}

/** The food a table meal was logged from, with its servings; undefined when the meal is not from the table. */
export function foodOfMeal(meal: Meal, foods: Food[]): { food: Food; servings: number } | undefined {
  if (meal.source !== "table") return undefined;
  const { foodName, servings } = parseTableMealName(meal.name);
  const food = foods.find((f) => f.name === foodName);
  return food ? { food, servings } : undefined;
}

/** Foods eaten from the table, most recent first, then the rest in table order. */
export function foodsByRecent(meals: Meal[], foods: Food[]): { foods: Food[]; recentCount: number } {
  const lastAt = new Map<string, number>();
  for (const m of meals) {
    if (m.source !== "table") continue;
    const { foodName } = parseTableMealName(m.name);
    if ((lastAt.get(foodName) ?? -Infinity) < m.at) lastAt.set(foodName, m.at);
  }
  const recent = foods.filter((f) => lastAt.has(f.name)).sort((a, b) => (lastAt.get(b.name) as number) - (lastAt.get(a.name) as number));
  const rest = foods.filter((f) => !lastAt.has(f.name));
  return { foods: [...recent, ...rest], recentCount: recent.length };
}

/** Foods whose name contains every space-separated part of the query, keeping the given order. */
export function searchFoods(foods: Food[], query: string): Food[] {
  const parts = query.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return foods;
  return foods.filter((f) => parts.every((p) => f.name.includes(p)));
}

// ---- days and weeks ----

/** A timestamp on `day` at the current clock time, so meals logged for another day sort sensibly. */
export function mealAt(day: Day, now: Date): number {
  const d = fromDay(day);
  d.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), 0);
  return d.getTime();
}

/** Daily averages over the days of day's week (Monday to Sunday) that have meals; undefined when none do. */
export function weekAverage(meals: Meal[], day: Day): { kcal: number; proteinG: number; days: number } | undefined {
  const from = weekStart(day);
  const to = addDays(from, 6);
  const byDay = new Map<Day, { kcal: number; proteinG: number }>();
  for (const m of meals) {
    if (m.date < from || m.date > to) continue;
    const d = byDay.get(m.date) ?? { kcal: 0, proteinG: 0 };
    byDay.set(m.date, { kcal: d.kcal + m.kcal, proteinG: d.proteinG + m.proteinG });
  }
  const days = [...byDay.values()];
  if (days.length === 0) return undefined;
  return {
    kcal: Math.round(days.reduce((s, d) => s + d.kcal, 0) / days.length),
    proteinG: Math.round(days.reduce((s, d) => s + d.proteinG, 0) / days.length),
    days: days.length,
  };
}

// ---- reads and writes ----

export async function mealsOn(day: Day): Promise<Meal[]> {
  return db.meals.where("date").equals(day).sortBy("at");
}

export async function mealsOfWeek(day: Day): Promise<Meal[]> {
  const from = weekStart(day);
  return db.meals.where("date").between(from, addDays(from, 6), true, true).toArray();
}

/** The last 300 table meals, enough to order the food list by what was eaten lately. */
export async function recentTableMeals(): Promise<Meal[]> {
  const meals = await db.meals.orderBy(":id").reverse().limit(300).toArray();
  return meals.filter((m) => m.source === "table");
}

/** Sum of the day's logged sport, kcal. */
export async function activityKcalOn(day: Day): Promise<number> {
  const acts = await db.activities.where("date").equals(day).toArray();
  return acts.reduce((s, a) => s + a.kcal, 0);
}

export async function addMeal(meal: Omit<Meal, "id">): Promise<number> {
  const id = await db.meals.add(meal);
  if (id === undefined) throw new Error("保存这一餐后没有拿到 id");
  return id;
}

export async function updateMeal(meal: Meal): Promise<void> {
  if (meal.id === undefined) throw new Error("updateMeal 需要已有的 id");
  await db.meals.put(meal);
}

export async function deleteMeal(id: number): Promise<void> {
  await db.meals.delete(id);
}
