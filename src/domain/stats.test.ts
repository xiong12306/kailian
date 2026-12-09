import { describe, expect, it } from "vitest";
import { movingAverage, weekStats } from "./stats";
import type { Activity, BodyLog, Meal, Plan, SetLog, Workout } from "./types";

const logs: BodyLog[] = [
  { id: "2026-11-30", date: "2026-11-30", weightKg: 76 },
  { id: "2026-12-01", date: "2026-12-01", weightKg: 75.8 },
  { id: "2026-12-03", date: "2026-12-03", waistCm: 85 },
  { id: "2026-12-07", date: "2026-12-07", weightKg: 75.4 },
  { id: "2026-12-10", date: "2026-12-10", weightKg: 75.0 },
  { id: "2026-12-13", date: "2026-12-13", weightKg: 74.8 },
];

describe("movingAverage", () => {
  it("averages weights within the window ending on the day", () => {
    expect(movingAverage(logs, "2026-12-13")).toBeCloseTo((75.4 + 75.0 + 74.8) / 3, 5);
    expect(movingAverage(logs, "2026-12-06")).toBeCloseTo((76 + 75.8) / 2, 5);
    expect(movingAverage(logs, "2026-12-13", 3)).toBeCloseTo(74.8, 5);
  });
  it("is undefined without weights", () => {
    expect(movingAverage(logs, "2026-11-01")).toBeUndefined();
    expect(movingAverage([], "2026-12-13")).toBeUndefined();
  });
});

describe("weekStats", () => {
  const plan: Plan = { id: "p", name: "p", templateId: "upper-lower-4", startedAt: 0, active: 1, days: [
    { id: "a", name: "上肢 A", weekday: 1, items: [] }, { id: "b", name: "下肢 A", weekday: 2, items: [] },
    { id: "c", name: "上肢 B", weekday: 4, items: [] }, { id: "d", name: "下肢 B", weekday: 5, items: [] },
  ] };
  const workouts: Workout[] = [
    { id: "w1", date: "2026-12-07", name: "上肢 A", startedAt: 0, finishedAt: 1 },
    { id: "w2", date: "2026-12-08", name: "下肢 A", startedAt: 0, finishedAt: 1 },
    { id: "w3", date: "2026-12-11", name: "上肢 B", startedAt: 0 },
    { id: "w4", date: "2026-12-14", name: "next week", startedAt: 0, finishedAt: 1 },
  ];
  const set = (workoutId: string, weightKg: number, reps: number, done: 0 | 1, id: string): SetLog =>
    ({ id, workoutId, exerciseId: "squat", slot: 0, index: 0, weightKg, reps, done, at: 0 });
  const sets = [
    set("w1", 40, 10, 1, "s1"), set("w1", 40, 8, 1, "s2"), set("w2", 60, 5, 1, "s3"), set("w2", 60, 5, 0, "s4"), set("w3", 20, 10, 1, "s5"),
    set("w4", 100, 10, 1, "s6"),
  ];
  const activities: Activity[] = [
    { id: "a1", date: "2026-12-12", kind: "basketball", minutes: 90, intensity: "hard", kcal: 1000 },
    { id: "a2", date: "2026-12-09", kind: "badminton", minutes: 60, intensity: "moderate", kcal: 400 },
    { id: "a3", date: "2026-12-06", kind: "running", minutes: 30, intensity: "easy", kcal: 200 },
  ];
  const meal = (date: string, kcal: number, proteinG: number): Meal =>
    ({ id: `${date}-${kcal}`, date, at: 0, name: "x", kcal, proteinG, carbG: 0, fatG: 0, source: "manual" });
  const meals = [meal("2026-12-07", 1000, 60), meal("2026-12-07", 900, 50), meal("2026-12-09", 2100, 130), meal("2026-12-15", 5000, 10)];

  it("sums the week", () => {
    const s = weekStats({ weekStart: "2026-12-07", plan, workouts, sets, activities, meals, bodyLogs: logs });
    expect(s.weekStart).toBe("2026-12-07");
    expect(s.workoutsDone).toBe(2);
    expect(s.workoutsPlanned).toBe(4);
    expect(s.volumeKg).toBe(40 * 10 + 40 * 8 + 60 * 5 + 20 * 10);
    expect(s.sportMinutes).toBe(150);
    expect(s.daysWithMeals).toBe(2);
    expect(s.avgKcal).toBe(2000);
    expect(s.avgProteinG).toBe(120);
    expect(s.avgWeightKg).toBe(75.1);
    expect(s.weightChangeKg).toBe(-0.8);
  });

  it("leaves averages undefined without data", () => {
    const s = weekStats({ weekStart: "2026-12-07", workouts: [], sets: [], activities: [], meals: [], bodyLogs: [] });
    expect(s).toEqual({ weekStart: "2026-12-07", workoutsDone: 0, workoutsPlanned: 0, volumeKg: 0, sportMinutes: 0, daysWithMeals: 0 });
  });

  it("counts only plan days on or after the day the person started", () => {
    const base = { weekStart: "2026-12-07", plan, workouts: [], sets: [], activities: [], meals: [], bodyLogs: [] };
    // Onboarded on Wednesday: Thursday and Friday are left of the Mon/Tue/Thu/Fri plan.
    expect(weekStats({ ...base, since: "2026-12-09" }).workoutsPlanned).toBe(2);
    // Starting on a training day counts that day.
    expect(weekStats({ ...base, since: "2026-12-08" }).workoutsPlanned).toBe(3);
    expect(weekStats({ ...base, since: "2026-12-01" }).workoutsPlanned).toBe(4);
    // A week entirely before the start plans nothing.
    expect(weekStats({ ...base, since: "2026-12-14" }).workoutsPlanned).toBe(0);
  });

  it("does not cut the week at the day the plan was regenerated", () => {
    // Trained Mon, Tue, Thu and Fri, then regenerated the plan on Saturday: 4 of 4.
    const saturday = new Date(2026, 11, 12, 10, 0).getTime();
    const done: Workout[] = ["2026-12-07", "2026-12-08", "2026-12-10", "2026-12-11"].map((date, i) => ({
      id: `w${i + 1}`, date, name: "x", startedAt: 0, finishedAt: 1,
    }));
    const s = weekStats({
      weekStart: "2026-12-07", plan: { ...plan, startedAt: saturday }, since: "2026-12-01",
      workouts: done, sets: [], activities: [], meals: [], bodyLogs: [],
    });
    expect([s.workoutsDone, s.workoutsPlanned]).toEqual([4, 4]);
  });

  it("rejects a weekStart that is not a Monday", () => {
    expect(() => weekStats({ weekStart: "2026-12-08", workouts: [], sets: [], activities: [], meals: [], bodyLogs: [] })).toThrow();
  });
});
