import { describe, expect, it } from "vitest";
import { buildPlan, COMPOUND_IDS, PHASE_NAMES, planItemFor, SPORT_NAMES } from "./plan";
import { exercise } from "./exercises";
import type { Profile, Weekday } from "./types";

function profile(trainDays: Weekday[], sports: Profile["sports"] = []): Profile {
  return {
    id: 1, name: "小明", sex: "male", birthYear: 1998, heightCm: 175, startWeightKg: 75, phase: "cut",
    trainDays, sports, injuries: "", dietNotes: "", createdAt: 0,
  };
}

const isLower = (name: string) => name.includes("下肢") || name.includes("腿");

describe("buildPlan", () => {
  it("builds an upper/lower split for 4 days and keeps lower days off and before basketball", () => {
    // Basketball on Saturday: lower days must not fall on Friday or Saturday.
    const plan = buildPlan(profile([1, 2, 4, 5], [{ kind: "basketball", weekdays: [6] }]), 123);
    expect(plan.templateId).toBe("upper-lower-4");
    expect(plan.active).toBe(1);
    expect(plan.startedAt).toBe(123);
    expect(plan.days.map((d) => d.weekday)).toEqual([1, 2, 4, 5]);
    const lower = plan.days.filter((d) => isLower(d.name));
    const upper = plan.days.filter((d) => d.name.includes("上肢"));
    expect(lower).toHaveLength(2);
    expect(upper).toHaveLength(2);
    for (const d of lower) expect([5, 6]).not.toContain(d.weekday);
  });

  it("keeps lower days away from a midweek game too", () => {
    // Basketball Wednesday: lower must avoid Tue and Wed.
    const plan = buildPlan(profile([1, 2, 4, 6], [{ kind: "basketball", weekdays: [3] }]), 0);
    const lowerDays = plan.days.filter((d) => isLower(d.name)).map((d) => d.weekday);
    expect(lowerDays).toHaveLength(2);
    for (const w of lowerDays) expect([2, 3]).not.toContain(w);
  });

  it("picks the least-conflicted layout when conflicts are unavoidable", () => {
    // Sports every day except Sunday; Mon–Thu training. Lower on Mon–Thu always conflicts.
    const sports: Profile["sports"] = [{ kind: "badminton", weekdays: [1, 2, 3, 4, 5, 6] }];
    const plan = buildPlan(profile([1, 2, 3, 4], sports), 0);
    expect(plan.days.filter((d) => isLower(d.name))).toHaveLength(2);
    // With sport on Sat only, the Saturday-adjacent training day (Fri) must not be lower.
    const plan2 = buildPlan(profile([0, 1, 3, 5], [{ kind: "running", weekdays: [6] }]), 0);
    const lower2 = plan2.days.filter((d) => isLower(d.name)).map((d) => d.weekday);
    expect(lower2).not.toContain(5);
  });

  it("uses full body for 2 and 3 days and push/pull/legs for 5 and 6", () => {
    expect(buildPlan(profile([1, 4]), 0).templateId).toBe("full-body-2");
    expect(buildPlan(profile([1, 3, 5]), 0).templateId).toBe("full-body-3");
    expect(buildPlan(profile([1, 2, 3, 4, 5]), 0).templateId).toBe("ppl-5");
    const six = buildPlan(profile([1, 2, 3, 4, 5, 6]), 0);
    expect(six.templateId).toBe("ppl-6");
    expect(six.days.filter((d) => d.name.includes("腿"))).toHaveLength(2);
  });

  it("orders days Monday first and accepts Sunday", () => {
    const plan = buildPlan(profile([0, 3]), 0);
    expect(plan.days.map((d) => d.weekday)).toEqual([3, 0]);
  });

  it("throws on unsupported day counts and duplicates", () => {
    expect(() => buildPlan(profile([1]), 0)).toThrow();
    expect(() => buildPlan(profile([0, 1, 2, 3, 4, 5, 6]), 0)).toThrow();
    expect(() => buildPlan(profile([1, 1, 3]), 0)).toThrow();
  });

  it("gives every day 5–6 known lifts, compounds first, with beginner sets and rests", () => {
    for (const days of [[1, 4], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6]] as Weekday[][]) {
      const plan = buildPlan(profile(days), 0);
      expect(new Set(plan.days.map((d) => d.id)).size).toBe(plan.days.length);
      for (const day of plan.days) {
        expect(day.items.length).toBeGreaterThanOrEqual(5);
        expect(day.items.length).toBeLessThanOrEqual(6);
        let seenIsolation = false;
        for (const item of day.items) {
          exercise(item.exerciseId);
          const compound = COMPOUND_IDS.has(item.exerciseId);
          if (compound) {
            expect(seenIsolation).toBe(false);
            expect(item).toMatchObject({ sets: 3, repMin: 6, repMax: 10, restSec: 150 });
          } else {
            seenIsolation = true;
            expect(item).toMatchObject({ sets: 3, repMin: 10, repMax: 15, restSec: 75 });
          }
        }
      }
    }
  });

  it("names sports and phases in Chinese", () => {
    expect(SPORT_NAMES.basketball).toBe("篮球");
    expect(SPORT_NAMES.badminton).toBe("羽毛球");
    expect(PHASE_NAMES.cut).toBe("减脂");
    expect(Object.keys(PHASE_NAMES)).toHaveLength(3);
    expect(Object.keys(SPORT_NAMES)).toHaveLength(7);
  });
});

describe("planItemFor", () => {
  it("gives compound lifts heavier, longer-rest sets than isolation lifts", () => {
    expect(planItemFor("dumbbell-bench-press")).toEqual({ exerciseId: "dumbbell-bench-press", sets: 3, repMin: 6, repMax: 10, restSec: 150 });
    expect(planItemFor("cable-fly")).toEqual({ exerciseId: "cable-fly", sets: 3, repMin: 10, repMax: 15, restSec: 75 });
  });
  it("throws for a lift it does not know", () => {
    expect(() => planItemFor("no-such-lift")).toThrow();
  });
});
