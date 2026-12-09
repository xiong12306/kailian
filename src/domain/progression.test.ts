import { describe, expect, it } from "vitest";
import { e1rm, nextTarget } from "./progression";
import { exercise } from "./exercises";
import type { PlanItem, SetLog } from "./types";

const item: PlanItem = { exerciseId: "bench-press", sets: 3, repMin: 6, repMax: 10, restSec: 150 };
const bench = exercise("bench-press");

function session(weightKg: number, reps: number[]): SetLog[] {
  return reps.map((r, index) => ({ id: `s${index}`, workoutId: "w1", exerciseId: "bench-press", slot: 0, index, weightKg, reps: r, done: 1, at: index }));
}

describe("nextTarget", () => {
  it("asks the user to pick a weight when there is no history", () => {
    const t = nextTarget(item, bench, []);
    expect(t.weightKg).toBe(0);
    expect(t.reps).toBe(6);
    expect(t.reason).toMatch(/余力/);
  });

  it("adds one step when every set reached repMax", () => {
    const t = nextTarget(item, bench, [session(40, [10, 10, 10])]);
    expect(t).toMatchObject({ weightKg: 42.5, reps: 6 });
    expect(t.reason).toContain("2.5kg");
  });

  it("keeps the weight and adds one rep to the weakest set otherwise", () => {
    expect(nextTarget(item, bench, [session(40, [9, 8, 7])])).toMatchObject({ weightKg: 40, reps: 8 });
    expect(nextTarget(item, bench, [session(40, [10, 10, 9])])).toMatchObject({ weightKg: 40, reps: 10 });
  });

  it("does not add weight when fewer sets than planned were done", () => {
    expect(nextTarget(item, bench, [session(40, [10, 10])])).toMatchObject({ weightKg: 40, reps: 10 });
  });

  it("deloads 10% after three sessions at the same weight below repMin", () => {
    const t = nextTarget(item, bench, [session(60, [5, 4, 4]), session(60, [5, 5, 4]), session(60, [6, 5, 5])]);
    expect(t.weightKg).toBe(55);
    expect(t.reps).toBe(6);
    expect(t.reason).toMatch(/减/);
  });

  it("does not deload when the weight changed within the last three sessions", () => {
    const t = nextTarget(item, bench, [session(60, [5, 4, 4]), session(60, [5, 5, 4]), session(57.5, [6, 5, 5])]);
    expect(t).toMatchObject({ weightKg: 60, reps: 5 });
  });

  it("progresses bodyweight moves by reps when the step is 0", () => {
    const pushUp = exercise("push-up");
    const pi: PlanItem = { exerciseId: "push-up", sets: 3, repMin: 10, repMax: 15, restSec: 75 };
    const t = nextTarget(pi, pushUp, [session(0, [15, 15, 15])]);
    expect(t).toMatchObject({ weightKg: 0, reps: 15 });
  });
});

describe("e1rm", () => {
  it("uses the Epley formula", () => {
    expect(e1rm(100, 10)).toBeCloseTo(133.33, 1);
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 0)).toBe(0);
  });
});
