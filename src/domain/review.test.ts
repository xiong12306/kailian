import { describe, expect, it } from "vitest";
import { reviewFindings, reviewPrompt } from "./review";
import type { Profile, Targets, WeekStats } from "./types";

const me: Profile = {
  id: 1, name: "小明", sex: "male", birthYear: 1998, heightCm: 175, startWeightKg: 75, phase: "cut",
  trainDays: [1, 2, 4, 5], sports: [{ kind: "basketball", weekdays: [6] }], injuries: "左膝旧伤", dietNotes: "不吃香菜", createdAt: 0,
};
const t: Targets = { kcal: 2070, proteinG: 150, carbG: 233, fatG: 60 };

const good: WeekStats = {
  weekStart: "2026-12-07", workoutsDone: 4, workoutsPlanned: 4, volumeKg: 12000, sportMinutes: 120,
  avgKcal: 2050, avgProteinG: 148, daysWithMeals: 7, avgWeightKg: 74.5, weightChangeKg: -0.5,
};

describe("reviewFindings", () => {
  it("praises a solid week", () => {
    const f = reviewFindings(good, me, t);
    expect(f.length).toBeGreaterThan(0);
    expect(f.length).toBeLessThanOrEqual(6);
    expect(f.every((x) => x.level === "good")).toBe(true);
  });

  it("flags missed workouts, low protein, overeating and fast loss", () => {
    const f = reviewFindings({ ...good, workoutsDone: 1, avgProteinG: 80, avgKcal: 2600, weightChangeKg: -1.2 }, me, t);
    expect(f.length).toBeLessThanOrEqual(6);
    const warns = f.filter((x) => x.level === "warn").map((x) => x.title).join("|");
    expect(warns).toMatch(/训练/);
    expect(warns).toMatch(/蛋白质/);
    expect(warns).toMatch(/热量|吃/);
    expect(warns).toMatch(/体重/);
  });

  it("notes slow loss and missing data", () => {
    const slow = reviewFindings({ ...good, weightChangeKg: -0.1 }, me, t);
    expect(slow.some((x) => x.level === "note" && x.title.includes("体重"))).toBe(true);
    const empty = reviewFindings({ weekStart: "2026-12-07", workoutsDone: 0, workoutsPlanned: 4, volumeKg: 0, sportMinutes: 0, daysWithMeals: 0 }, me, t);
    expect(empty.length).toBeGreaterThan(0);
    expect(empty.length).toBeLessThanOrEqual(6);
    for (const x of empty) {
      expect(x.title).not.toMatch(/NaN|undefined/);
      expect(x.detail).not.toMatch(/NaN|undefined/);
    }
  });

  it("writes plain Chinese with a title and one suggestion", () => {
    for (const s of [good, { ...good, workoutsDone: 0, avgProteinG: 50, avgKcal: 1200, weightChangeKg: 0.6, sportMinutes: 600 }]) {
      for (const x of reviewFindings(s, me, t)) {
        expect(x.title).toMatch(/[一-鿿]/);
        expect(x.detail).toMatch(/[一-鿿]/);
        expect(x.title + x.detail).not.toMatch(/[!！]/);
      }
    }
  });
});

describe("reviewPrompt", () => {
  it("gives the model the week, the findings and the length limit", () => {
    const findings = reviewFindings(good, me, t);
    const p = reviewPrompt(good, findings, me, t);
    expect(p).toContain("150 字");
    expect(p).toContain("三段");
    expect(p).toContain("减脂");
    expect(p).toContain("2070");
    expect(p).toContain("左膝旧伤");
    expect(p).toContain(findings[0].title);
    expect(p).not.toMatch(/NaN|undefined/);
  });
});
