import { addDays, toDay, weekdayOf } from "./dates";
import type { Activity, BodyLog, Day, Meal, Plan, SetLog, WeekStats, Workout } from "./types";

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Mean of the weights logged in the `window` days ending on `day`; undefined when there are none. */
export function movingAverage(logs: BodyLog[], day: Day, window = 7): number | undefined {
  const from = addDays(day, -(window - 1));
  const weights = logs.filter((l) => l.weightKg !== undefined && l.date >= from && l.date <= day).map((l) => l.weightKg as number);
  if (weights.length === 0) return undefined;
  return weights.reduce((a, b) => a + b, 0) / weights.length;
}

/**
 * Plan days that fall in the week on or after both `since` and the day the plan started:
 * a person who joined or changed plans mid-week is judged only against the days they had.
 */
export function plannedDaysInWeek(weekStart: Day, plan: Plan, since?: Day): number {
  const planStart = toDay(new Date(plan.startedAt));
  const from = since !== undefined && since > planStart ? since : planStart;
  return plan.days.filter((d) => addDays(weekStart, (d.weekday + 6) % 7) >= from).length;
}

export function weekStats(input: {
  weekStart: Day; plan?: Plan;
  /** First day that counts, usually the day the profile was created. Plan days before it are not planned. */
  since?: Day;
  workouts: Workout[]; sets: SetLog[]; activities: Activity[]; meals: Meal[]; bodyLogs: BodyLog[];
}): WeekStats {
  const { weekStart, plan, since, workouts, sets, activities, meals, bodyLogs } = input;
  if (weekdayOf(weekStart) !== 1) throw new Error(`weekStart ${weekStart} is not a Monday`);
  const weekEnd = addDays(weekStart, 6);
  const inWeek = (d: Day) => d >= weekStart && d <= weekEnd;

  const weekWorkouts = workouts.filter((w) => inWeek(w.date));
  const workoutIds = new Set(weekWorkouts.map((w) => w.id));
  const volumeKg = sets
    .filter((s) => s.done === 1 && workoutIds.has(s.workoutId))
    .reduce((sum, s) => sum + s.weightKg * s.reps, 0);

  const mealsByDay = new Map<Day, { kcal: number; proteinG: number }>();
  for (const m of meals.filter((m) => inWeek(m.date))) {
    const d = mealsByDay.get(m.date) ?? { kcal: 0, proteinG: 0 };
    mealsByDay.set(m.date, { kcal: d.kcal + m.kcal, proteinG: d.proteinG + m.proteinG });
  }
  const days = [...mealsByDay.values()];

  const stats: WeekStats = {
    weekStart,
    workoutsDone: weekWorkouts.filter((w) => w.finishedAt !== undefined).length,
    workoutsPlanned: plan ? plannedDaysInWeek(weekStart, plan, since) : 0,
    volumeKg: Math.round(volumeKg),
    sportMinutes: activities.filter((a) => inWeek(a.date)).reduce((sum, a) => sum + a.minutes, 0),
    daysWithMeals: days.length,
  };
  if (days.length > 0) {
    stats.avgKcal = Math.round(days.reduce((s, d) => s + d.kcal, 0) / days.length);
    stats.avgProteinG = round1(days.reduce((s, d) => s + d.proteinG, 0) / days.length);
  }
  const avg = movingAverage(bodyLogs, weekEnd);
  if (avg !== undefined) {
    stats.avgWeightKg = round1(avg);
    const before = movingAverage(bodyLogs, addDays(weekStart, -1));
    if (before !== undefined) stats.weightChangeKg = round1(avg - before);
  }
  return stats;
}
