import { describe, expect, it } from "vitest";
import { EXERCISES, exercise } from "./exercises";
import type { Equipment, Muscle } from "./types";

const MUSCLES: Muscle[] = ["chest", "back", "shoulders", "biceps", "triceps", "quads", "hamstrings", "glutes", "calves", "core"];
const EQUIPMENT: Equipment[] = ["barbell", "dumbbell", "machine", "cable", "bodyweight"];

describe("exercises", () => {
  it("has at least 40 exercises with unique kebab-case ids", () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(40);
    const ids = EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it("covers every muscle and every kind of equipment", () => {
    for (const m of MUSCLES) expect(EXERCISES.some((e) => e.primary === m)).toBe(true);
    for (const q of EQUIPMENT) expect(EXERCISES.some((e) => e.equipment === q)).toBe(true);
  });

  it("has cues and mistakes in plain Chinese", () => {
    for (const e of EXERCISES) {
      expect(e.cues.length).toBeGreaterThanOrEqual(2);
      expect(e.cues.length).toBeLessThanOrEqual(4);
      expect(e.mistakes.length).toBeGreaterThanOrEqual(1);
      expect(e.mistakes.length).toBeLessThanOrEqual(3);
      for (const s of [e.name, ...e.cues, ...e.mistakes]) {
        expect(s).toMatch(/[一-鿿]/);
        expect(s).not.toMatch(/[!！]/);
      }
      expect(e.secondary).not.toContain(e.primary);
      expect(e.stepKg).toBeGreaterThanOrEqual(0);
    }
  });

  it("marks exactly squat, deadlift and overhead press for form check", () => {
    expect(EXERCISES.filter((e) => e.formCheck).map((e) => e.id).sort()).toEqual(["deadlift", "overhead-press", "squat"]);
  });

  it("looks exercises up by id and throws on unknown ids", () => {
    expect(exercise("squat").name).toBe("杠铃深蹲");
    expect(() => exercise("nope")).toThrow(/nope/);
  });
});
