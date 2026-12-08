import { describe, expect, it } from "vitest";
import { alternatives, EXERCISES, exercise } from "./exercises";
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

  describe("alternatives", () => {
    const ids = (id: string) => alternatives(id).map((e) => e.id);

    it("swaps a deadlift for other hip hinges, not for a hip abduction machine", () => {
      expect(ids("deadlift")).toEqual(["romanian-deadlift", "back-extension", "hip-thrust"]);
    });

    it("keeps presses and flyes apart", () => {
      expect(ids("bench-press")).toContain("dumbbell-bench-press");
      expect(ids("bench-press")).not.toContain("cable-fly");
      expect(ids("cable-fly")).toEqual(["pec-deck"]);
    });

    it("keeps squats, shoulder presses and pulls with their own kind", () => {
      expect(ids("squat")).not.toContain("leg-extension");
      expect(ids("overhead-press")).toEqual(["dumbbell-shoulder-press", "machine-shoulder-press"]);
      expect(ids("lat-pulldown")).not.toContain("back-extension");
      expect(ids("romanian-deadlift")).not.toContain("lying-leg-curl");
    });

    it("never offers the exercise itself, and works both ways", () => {
      for (const e of EXERCISES) {
        expect(ids(e.id)).not.toContain(e.id);
        for (const other of ids(e.id)) expect(ids(other)).toContain(e.id);
      }
    });

    it("has something to offer for every lift", () => {
      expect(EXERCISES.filter((e) => alternatives(e.id).length === 0)).toEqual([]);
    });

    it("swaps the leg extension and hip abduction machines for bodyweight lifts of the same kind", () => {
      expect(ids("leg-extension")).toEqual(["sissy-squat"]);
      expect(exercise("sissy-squat")).toMatchObject({ name: "西西里深蹲", primary: "quads", equipment: "bodyweight" });
      expect(ids("hip-abduction")).toEqual(["side-lying-hip-abduction"]);
      expect(exercise("side-lying-hip-abduction")).toMatchObject({ name: "侧卧抬腿", primary: "glutes", equipment: "bodyweight" });
    });

    it("throws on unknown ids", () => {
      expect(() => alternatives("nope")).toThrow();
    });
  });
});
