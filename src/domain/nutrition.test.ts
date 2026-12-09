import { describe, expect, it } from "vitest";
import { adjustKcal, bmr, FOODS, sumMeals, targets, tdee } from "./nutrition";
import type { Meal, Profile } from "./types";

const me: Profile = {
  id: 1, name: "小明", sex: "male", birthYear: 1998, heightCm: 175, startWeightKg: 75, phase: "cut",
  trainDays: [1, 2, 4, 5], sports: [{ kind: "basketball", weekdays: [6] }, { kind: "badminton", weekdays: [3] }],
  injuries: "", dietNotes: "", createdAt: 0,
};

describe("bmr", () => {
  it("uses Mifflin-St Jeor", () => {
    // 10×75 + 6.25×175 − 5×28 + 5 = 1708.75
    expect(Math.round(bmr("male", 75, 175, 28))).toBe(1709);
    // 10×60 + 6.25×165 − 5×30 − 161 = 1320.25
    expect(Math.round(bmr("female", 60, 165, 30))).toBe(1320);
  });
});

describe("tdee", () => {
  it("multiplies BMR by an activity factor from training and sport days", () => {
    // 1.2 + 4×0.05 + 2×0.04 = 1.48
    expect(tdee(me, 75, 2026)).toBeCloseTo(1708.75 * 1.48, 5);
  });

  it("caps the factor at 1.9", () => {
    const busy: Profile = {
      ...me, trainDays: [1, 2, 3, 4, 5, 6],
      sports: [{ kind: "basketball", weekdays: [0, 1, 2, 3, 4, 5, 6] }, { kind: "running", weekdays: [0, 1, 2, 3, 4, 5, 6] }],
    };
    expect(tdee(busy, 75, 2026)).toBeCloseTo(1708.75 * 1.9, 5);
  });
});

describe("targets", () => {
  it("puts a cut below TDEE with 2 g/kg protein and 0.8 g/kg fat", () => {
    const t = targets(me, 75, 2026);
    expect(t.kcal).toBeLessThan(tdee(me, 75, 2026));
    expect(t.kcal % 10).toBe(0);
    expect(t.kcal).toBe(2070);
    expect(t.proteinG).toBe(150);
    expect(t.fatG).toBe(60);
    expect(t.carbG).toBe(Math.round((2070 - 150 * 4 - 60 * 9) / 4));
  });

  it("adds 250 kcal on a bulk and uses 1.8 g/kg protein", () => {
    const t = targets({ ...me, phase: "bulk" }, 75, 2026);
    expect(t.kcal).toBe(Math.round((tdee(me, 75, 2026) + 250) / 10) * 10);
    expect(t.proteinG).toBe(135);
  });

  it("bases protein and fat on the reference weight, so a heavy cut still has a target", () => {
    // 155 cm, 130 kg: reference weight min(130, 155 - 100) = 55 kg.
    const heavy: Profile = { ...me, sex: "female", heightCm: 155, birthYear: 1976, trainDays: [], sports: [] };
    const t = targets(heavy, 130, 2026);
    expect(t).toEqual({ kcal: 1830, proteinG: 110, fatG: 44, carbG: Math.round((1830 - 110 * 4 - 44 * 9) / 4) });
  });

  it("throws in Chinese when protein and fat still do not fit", () => {
    const tiny: Profile = { ...me, sex: "female", heightCm: 150, birthYear: 1906, trainDays: [], sports: [] };
    expect(() => targets(tiny, 50, 2026)).toThrow("蛋白质 100 克和脂肪 40 克已经超过 670 千卡的目标");
  });

  it("matches TDEE on maintain", () => {
    expect(targets({ ...me, phase: "maintain" }, 75, 2026).kcal).toBe(Math.round(tdee(me, 75, 2026) / 10) * 10);
  });
});

describe("adjustKcal", () => {
  it("cuts 100 kcal when a cut is too slow", () => {
    expect(adjustKcal(2000, "cut", -0.1, 75).kcal).toBe(1900);
  });
  it("adds 100 kcal when a cut is too fast", () => {
    expect(adjustKcal(2000, "cut", -1.0, 75).kcal).toBe(2100);
  });
  it("keeps the target when a cut is on pace", () => {
    expect(adjustKcal(2000, "cut", -0.5, 75).kcal).toBe(2000);
  });
  it("mirrors the rule on a bulk", () => {
    expect(adjustKcal(2800, "bulk", 0.02, 75).kcal).toBe(2900);
    expect(adjustKcal(2800, "bulk", 0.5, 75).kcal).toBe(2700);
    expect(adjustKcal(2800, "bulk", 0.15, 75).kcal).toBe(2800);
  });
  it("does nothing without data or on maintain", () => {
    const r = adjustKcal(2000, "cut", undefined, 75);
    expect(r.kcal).toBe(2000);
    expect(r.reason.length).toBeGreaterThan(0);
    expect(adjustKcal(2400, "maintain", 0.8, 75).kcal).toBe(2400);
  });
  it("explains itself in plain Chinese", () => {
    for (const [phase, change] of [["cut", -0.1], ["cut", -1], ["cut", -0.5], ["bulk", 0], ["bulk", 1]] as const) {
      expect(adjustKcal(2000, phase, change, 75).reason).not.toMatch(/[!！]/);
    }
  });
});

describe("FOODS", () => {
  it("has at least 80 foods with unique ids and sane numbers", () => {
    expect(FOODS.length).toBeGreaterThanOrEqual(80);
    expect(new Set(FOODS.map((f) => f.id)).size).toBe(FOODS.length);
    for (const f of FOODS) {
      expect(f.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(f.name).toMatch(/[一-鿿]/);
      expect(f.serving.length).toBeGreaterThan(0);
      for (const n of [f.kcal, f.proteinG, f.carbG, f.fatG]) expect(n).toBeGreaterThanOrEqual(0);
      // Energy from macros should be close to the stated kcal (alcohol and fibre aside).
      const fromMacros = f.proteinG * 4 + f.carbG * 4 + f.fatG * 9;
      if (f.id !== "beer") expect(Math.abs(fromMacros - f.kcal)).toBeLessThanOrEqual(Math.max(15, f.kcal * 0.15));
    }
  });

  it("includes the everyday basics", () => {
    for (const name of ["米饭", "鸡胸肉", "鸡蛋", "纯牛奶", "馒头", "乳清蛋白粉", "香蕉"]) {
      expect(FOODS.some((f) => f.name.includes(name))).toBe(true);
    }
  });
});

describe("sumMeals", () => {
  it("adds up meals", () => {
    const meal = (kcal: number, proteinG: number, carbG: number, fatG: number): Meal =>
      ({ id: `m${kcal}`, date: "2026-12-07", at: 0, name: "x", kcal, proteinG, carbG, fatG, source: "manual" });
    expect(sumMeals([meal(232, 5.2, 51.8, 0.6), meal(72, 6.3, 0.4, 4.8)])).toEqual({ kcal: 304, proteinG: 11.5, carbG: 52.2, fatG: 5.4 });
    expect(sumMeals([])).toEqual({ kcal: 0, proteinG: 0, carbG: 0, fatG: 0 });
  });
});
