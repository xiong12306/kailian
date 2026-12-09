import { beforeEach, describe, expect, it } from "vitest";
import { db, wipeAll } from "../../db";
import type { PlanDay, PlanItem, SetLog, Workout } from "../../domain/types";
import {
  exerciseHistory,
  exerciseOrder,
  finishWorkout,
  itemFor,
  latestOpenWorkout,
  loadLabel,
  loadSummary,
  prefillSets,
  replaceExercise,
  setsLine,
  setWeight,
  startWorkout,
  summarizeWorkout,
  toggleDone,
} from "./data";
import { exercise } from "../../domain/exercises";

const bench: PlanItem = { exerciseId: "bench-press", sets: 3, repMin: 6, repMax: 10, restSec: 150 };

let nextId = 1;
const set = (p: Partial<SetLog> & Pick<SetLog, "workoutId" | "exerciseId" | "weightKg" | "reps">): SetLog => ({
  id: `s${nextId++}`,
  slot: 0,
  index: 0,
  done: 1,
  at: 0,
  ...p,
});

describe("prefillSets", () => {
  it("leaves the weight at 0 for a first session and asks for repMin", () => {
    const rows = prefillSets(bench, [], "w7", 0, 100);
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => [r.index, r.weightKg, r.reps, r.done])).toEqual([
      [0, 0, 6, 0],
      [1, 0, 6, 0],
      [2, 0, 6, 0],
    ]);
    expect(rows.every((r) => r.workoutId === "w7" && r.at === 100)).toBe(true);
  });

  it("adds a step after every set reached repMax last time", () => {
    const last = [0, 1, 2].map((index) => set({ workoutId: "w1", exerciseId: "bench-press", index, weightKg: 40, reps: 10 }));
    const rows = prefillSets(bench, [last], "w2", 0, 0);
    expect(rows.map((r) => [r.weightKg, r.reps])).toEqual([
      [42.5, 6],
      [42.5, 6],
      [42.5, 6],
    ]);
  });

  it("keeps the weight and aims one rep above the weakest set otherwise", () => {
    const last = [10, 8, 7].map((reps, index) => set({ workoutId: "w1", exerciseId: "bench-press", index, weightKg: 40, reps }));
    const rows = prefillSets(bench, [last], "w2", 0, 0);
    expect(rows.map((r) => [r.weightKg, r.reps])).toEqual([
      [40, 8],
      [40, 8],
      [40, 8],
    ]);
  });
});

describe("itemFor", () => {
  const day: PlanDay = { id: "upper-a", name: "上肢 A", weekday: 1, items: [bench] };
  it("uses the plan day's item, or the plan's standard prescription for a swapped-in lift", () => {
    expect(itemFor("bench-press", day)).toBe(bench);
    expect(itemFor("dumbbell-bench-press", day)).toEqual({ exerciseId: "dumbbell-bench-press", sets: 3, repMin: 6, repMax: 10, restSec: 150 });
    expect(itemFor("cable-fly", undefined)).toEqual({ exerciseId: "cable-fly", sets: 3, repMin: 10, repMax: 15, restSec: 75 });
  });
});

describe("labels", () => {
  it("reads loads for weighted and bodyweight lifts", () => {
    expect(loadLabel(exercise("bench-press"), 0)).toBeNull();
    expect(loadLabel(exercise("bench-press"), 42.5)).toBe("42.5kg");
    expect(loadLabel(exercise("push-up"), 0)).toBe("自重");
    expect(loadLabel(exercise("pull-up"), 5)).toBe("自重 +5kg");
  });

  it("groups a session's sets of the same load", () => {
    const sets = [8, 8, 7].map((reps, index) => set({ workoutId: "w1", exerciseId: "bench-press", index, weightKg: 40, reps }));
    expect(setsLine(exercise("bench-press"), sets)).toBe("40kg × 8 · 8 · 7");
  });
});

describe("summarizeWorkout", () => {
  const workout: Workout = { id: "w3", date: "2026-12-08", name: "上肢 A", startedAt: 0, finishedAt: 50 * 60000 };

  it("adds duration, volume and per-lift progress and records", () => {
    const sets = [
      set({ workoutId: "w3", exerciseId: "bench-press", index: 0, weightKg: 42.5, reps: 8 }),
      set({ workoutId: "w3", exerciseId: "bench-press", index: 1, weightKg: 42.5, reps: 7 }),
      set({ workoutId: "w3", exerciseId: "bench-press", index: 2, weightKg: 42.5, reps: 6, done: 0 }),
      set({ workoutId: "w3", exerciseId: "barbell-row", slot: 1, index: 0, weightKg: 40, reps: 8 }),
      set({ workoutId: "w3", exerciseId: "lateral-raise", slot: 2, index: 0, weightKg: 6, reps: 12 }),
      set({ workoutId: "w3", exerciseId: "push-up", slot: 3, index: 0, weightKg: 0, reps: 15 }),
    ];
    const previous = new Map<string, SetLog[][]>([
      // Last time 40 × 10: e1rm 53.3 < 42.5 × 8 = 53.8, and the older session was lower still → up and a record.
      ["bench-press", [[set({ workoutId: "w2", exerciseId: "bench-press", weightKg: 40, reps: 10 })], [set({ workoutId: "w1", exerciseId: "bench-press", weightKg: 40, reps: 8 })]]],
      // Same as last time, and below an older best → same, no record.
      ["barbell-row", [[set({ workoutId: "w2", exerciseId: "barbell-row", weightKg: 40, reps: 8 })], [set({ workoutId: "w1", exerciseId: "barbell-row", weightKg: 45, reps: 8 })]]],
      // Fewer reps than last time → down.
      ["lateral-raise", [[set({ workoutId: "w2", exerciseId: "lateral-raise", weightKg: 6, reps: 14 })]]],
      // Bodyweight: compared by reps.
      ["push-up", [[set({ workoutId: "w2", exerciseId: "push-up", weightKg: 0, reps: 12 })]]],
    ]);
    const s = summarizeWorkout(workout, sets, previous);
    expect(s.durationMs).toBe(50 * 60000);
    expect(s.volumeKg).toBe(Math.round(42.5 * 8 + 42.5 * 7 + 40 * 8 + 6 * 12));
    expect(s.setsDone).toBe(5);
    expect(s.setsTotal).toBe(6);
    expect(s.exercises.map((e) => [e.exerciseId, e.change, e.record])).toEqual([
      ["bench-press", "up", true],
      ["barbell-row", "same", false],
      ["lateral-raise", "down", false],
      ["push-up", "up", true],
    ]);
    expect(s.records).toEqual(["bench-press", "push-up"]);
  });

  it("marks lifts without earlier sessions as first, never as records", () => {
    const sets = [set({ workoutId: "w3", exerciseId: "squat", weightKg: 60, reps: 6 })];
    const s = summarizeWorkout(workout, sets, new Map());
    expect(s.exercises[0]).toMatchObject({ change: "first", record: false });
    expect(s.records).toEqual([]);
  });

  it("refuses an unfinished workout", () => {
    expect(() => summarizeWorkout({ ...workout, finishedAt: undefined }, [], new Map())).toThrow();
  });
});

describe("workout storage", () => {
  const day: PlanDay = {
    id: "upper-a",
    name: "上肢 A",
    weekday: 2,
    items: [bench, { exerciseId: "lateral-raise", sets: 2, repMin: 10, repMax: 15, restSec: 75 }],
  };

  beforeEach(async () => {
    await wipeAll();
  });

  it("creates prefilled sets, and starting again the same day continues the unfinished workout", async () => {
    const first = await startWorkout(day, "2026-12-08", 1000);
    expect(first.resumed).toBe(false);
    const sets = await db.sets.where("workoutId").equals(first.id).toArray();
    expect(sets).toHaveLength(5);
    expect(exerciseOrder(sets)).toEqual(["bench-press", "lateral-raise"]);

    const again = await startWorkout(day, "2026-12-08", 2000);
    expect(again).toEqual({ id: first.id, resumed: true });
    expect(await db.workouts.count()).toBe(1);

    await finishWorkout(first.id, 3000);
    const third = await startWorkout(day, "2026-12-08", 4000);
    expect(third.resumed).toBe(false);
    expect(third.id).not.toBe(first.id);
  });

  it("finds the latest unfinished workout of any day and continues it instead of starting a new one", async () => {
    expect(await latestOpenWorkout()).toBeUndefined();
    const old = await startWorkout(day, "2026-12-06", new Date(2026, 11, 6, 19, 0).getTime());
    expect((await latestOpenWorkout())?.id).toBe(old.id);

    // Two days later the old one is still open: starting today's workout goes back to it.
    const again = await startWorkout(day, "2026-12-08", new Date(2026, 11, 8, 19, 0).getTime());
    expect(again).toEqual({ id: old.id, resumed: true });
    expect(await db.workouts.count()).toBe(1);

    await finishWorkout(old.id, new Date(2026, 11, 8, 19, 5).getTime());
    expect(await latestOpenWorkout()).toBeUndefined();
    const today = await startWorkout(day, "2026-12-08", new Date(2026, 11, 8, 19, 6).getTime());
    expect(today.resumed).toBe(false);
  });

  it("ends a workout left open from an earlier day at its last done set", async () => {
    const started = new Date(2026, 11, 6, 19, 0).getTime();
    const { id } = await startWorkout(day, "2026-12-06", started);
    const sets = (await db.sets.where("workoutId").equals(id).toArray()).sort((a, b) => a.slot - b.slot || a.index - b.index);
    await toggleDone(sets[0], new Date(2026, 11, 6, 19, 10).getTime());
    await toggleDone(sets[1], new Date(2026, 11, 6, 19, 20).getTime());

    await finishWorkout(id, new Date(2026, 11, 9, 8, 0).getTime());
    expect((await db.workouts.get(id))?.finishedAt).toBe(new Date(2026, 11, 6, 19, 20).getTime());
    expect((await loadSummary(id)).durationMs).toBe(20 * 60000);
  });

  it("ends a workout from an earlier day with no done set at its start", async () => {
    const started = new Date(2026, 11, 6, 19, 0).getTime();
    const { id } = await startWorkout(day, "2026-12-06", started);
    await finishWorkout(id, new Date(2026, 11, 7, 8, 0).getTime());
    expect((await db.workouts.get(id))?.finishedAt).toBe(started);
  });

  it("ends a workout of the same day at the given time", async () => {
    const { id } = await startWorkout(day, "2026-12-08", new Date(2026, 11, 8, 19, 0).getTime());
    const end = new Date(2026, 11, 8, 20, 15).getTime();
    await finishWorkout(id, end);
    expect((await db.workouts.get(id))?.finishedAt).toBe(end);
  });

  it("prefills from the done sets of earlier workouts", async () => {
    const w1 = await startWorkout(day, "2026-12-01", 1000);
    const sets = await db.sets.where("workoutId").equals(w1.id).toArray();
    // First session: 40 kg for every set, all at repMax.
    const benchSets = sets.filter((s) => s.exerciseId === "bench-press").sort((a, b) => a.index - b.index);
    await setWeight(benchSets[0], 40);
    for (const s of await db.sets.where("workoutId").equals(w1.id).toArray()) {
      if (s.exerciseId === "bench-press") await db.sets.update(s.id, { reps: 10 });
    }
    for (const [i, s] of (await db.sets.where("workoutId").equals(w1.id).toArray()).entries()) await toggleDone(s, 2000 + i);
    await finishWorkout(w1.id, 5000);

    const w2 = await startWorkout(day, "2026-12-08", 10000);
    const next = (await db.sets.where("workoutId").equals(w2.id).toArray()).filter((s) => s.exerciseId === "bench-press");
    expect(next.map((s) => [s.weightKg, s.reps])).toEqual([
      [42.5, 6],
      [42.5, 6],
      [42.5, 6],
    ]);
    // The current workout's own sets never count as history.
    await toggleDone(next[0], 11000);
    expect((await exerciseHistory("bench-press", w2.id)).map((g) => g.length)).toEqual([3]);
  });

  it("carries a weight change to later sets that are not done yet", async () => {
    const { id } = await startWorkout(day, "2026-12-08", 1000);
    const benchSets = (await db.sets.where("workoutId").equals(id).toArray())
      .filter((s) => s.exerciseId === "bench-press")
      .sort((a, b) => a.index - b.index);
    await toggleDone(benchSets[0], 1500);
    await setWeight({ ...benchSets[1] }, 50);
    const after = (await db.sets.where("workoutId").equals(id).toArray())
      .filter((s) => s.exerciseId === "bench-press")
      .sort((a, b) => a.index - b.index);
    expect(after.map((s) => s.weightKg)).toEqual([0, 50, 50]);
  });

  it("replaces a lift in place and refuses once a set of it is done", async () => {
    const { id } = await startWorkout(day, "2026-12-08", 1000);
    await replaceExercise(id, "bench-press", "dumbbell-bench-press", day, 2000);
    const sets = await db.sets.where("workoutId").equals(id).toArray();
    expect(exerciseOrder(sets)).toEqual(["dumbbell-bench-press", "lateral-raise"]);
    expect(sets.filter((s) => s.exerciseId === "dumbbell-bench-press")).toHaveLength(3);

    const raise = sets.find((s) => s.exerciseId === "lateral-raise") as SetLog;
    await toggleDone(raise, 3000);
    await expect(replaceExercise(id, "lateral-raise", "cable-lateral-raise", day, 4000)).rejects.toThrow("不能再替换");
  });

  it("loads a summary that compares with workouts started earlier only", async () => {
    const w1 = await startWorkout(day, "2026-12-01", 1000);
    for (const s of await db.sets.where("workoutId").equals(w1.id).toArray()) {
      await db.sets.update(s.id, { weightKg: 40, reps: 8 });
      await toggleDone({ ...s, done: 0 }, 2000);
    }
    await finishWorkout(w1.id, 3000);

    const w2 = await startWorkout(day, "2026-12-08", 10000);
    for (const s of await db.sets.where("workoutId").equals(w2.id).toArray()) {
      await db.sets.update(s.id, { weightKg: 40, reps: 9 });
      await toggleDone({ ...s, done: 0 }, 11000);
    }
    await finishWorkout(w2.id, 12000);

    const second = await loadSummary(w2.id);
    expect(second.exercises.map((e) => e.change)).toEqual(["up", "up"]);
    expect(second.records).toEqual(["bench-press", "lateral-raise"]);
    // Looking back at the first workout: the later one does not count against it.
    const first = await loadSummary(w1.id);
    expect(first.exercises.map((e) => e.change)).toEqual(["first", "first"]);
  });
});
