import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../db";
import { adjustKcal, FOODS, targets } from "../../domain/nutrition";
import type { BodyLog, Food, Meal, Profile } from "../../domain/types";
import {
  addMeal,
  dailyTargets,
  foodOfMeal,
  foodsByRecent,
  mealAt,
  mealFromFood,
  mealsOn,
  parseTableMealName,
  searchFoods,
  tableMealName,
  targetsFor,
  weekAverage,
} from "./data";

const profile: Profile = {
  id: 1,
  name: "小李",
  sex: "male",
  birthYear: 1998,
  heightCm: 175,
  startWeightKg: 80,
  phase: "cut",
  trainDays: [1, 2, 4, 5],
  sports: [{ kind: "basketball", weekdays: [6] }],
  injuries: "",
  dietNotes: "",
  createdAt: 1,
};

const log = (date: string, weightKg: number): BodyLog => ({ id: date, date, weightKg });

describe("targetsFor", () => {
  it("uses the start weight and leaves kcal alone when nothing is logged", () => {
    const r = targetsFor(profile, [], "2026-12-08");
    expect(r.targets).toEqual(targets(profile, 80, 2026));
    expect(r.reason).toBe("体重记录还不够，最近两周每周至少称 3 次才调热量");
  });

  it("uses the 7-day average weight", () => {
    const logs = [log("2026-12-02", 79), log("2026-12-05", 78), log("2026-12-08", 77), log("2026-11-20", 90)];
    const r = targetsFor(profile, logs, "2026-12-08");
    expect(r.targets.proteinG).toBe(targets(profile, 78, 2026).proteinG);
    expect(r.reason).toBe("体重记录还不够，最近两周每周至少称 3 次才调热量");
  });

  it("adjusts kcal by the change between this week's and last week's averages and moves carbs with it", () => {
    // Last week avg 80, this week avg 79.9: -0.125%, slower than planned, so 100 kcal less.
    const logs = [
      log("2026-11-26", 80), log("2026-11-28", 80), log("2026-11-30", 80),
      log("2026-12-03", 79.9), log("2026-12-05", 79.9), log("2026-12-07", 79.9),
    ];
    const r = targetsFor(profile, logs, "2026-12-08");
    const base = targets(profile, 79.9, 2026);
    const expected = adjustKcal(base.kcal, "cut", 79.9 - 80, 79.9);
    expect(r.targets.kcal).toBe(base.kcal - 100);
    expect(r.targets.kcal).toBe(expected.kcal);
    expect(r.reason).toBe(expected.reason);
    expect(r.targets.carbG).toBe(base.carbG - 25);
    expect(r.targets.proteinG).toBe(base.proteinG);
    expect(r.targets.fatG).toBe(base.fatG);
  });

  it("does not adjust on a week with fewer than three weigh-ins", () => {
    // One heavy weigh-in last week would read as a big loss; it is not enough to act on.
    const logs = [log("2026-11-28", 82), log("2026-12-03", 80), log("2026-12-05", 80), log("2026-12-07", 80)];
    const r = targetsFor(profile, logs, "2026-12-08");
    expect(r.targets).toEqual(targets(profile, 80, 2026));
    expect(r.reason).toBe("体重记录还不够，最近两周每周至少称 3 次才调热量");
  });

  it("throws instead of showing negative carbs after the adjustment", () => {
    // 50 kg, 150 cm, 90 years old, no training: 810 kcal with 13 g carbs; a slow cut takes 100 kcal off.
    const small: Profile = { ...profile, sex: "female", heightCm: 150, birthYear: 1936, startWeightKg: 50, trainDays: [], sports: [] };
    expect(targets(small, 50, 2026).carbG).toBe(13);
    const flat = ["2026-11-26", "2026-11-28", "2026-11-30", "2026-12-03", "2026-12-05", "2026-12-07"].map((d) => log(d, 50));
    expect(() => targetsFor(small, flat, "2026-12-08")).toThrow("减掉 100 千卡后碳水不够分");
  });

  it("takes the year from the day", () => {
    expect(targetsFor(profile, [], "2030-01-01").targets).toEqual(targets(profile, 80, 2030));
  });
});

describe("dailyTargets", () => {
  beforeEach(async () => {
    await db.profile.clear();
    await db.bodyLogs.clear();
  });

  it("throws before onboarding", async () => {
    await expect(dailyTargets("2026-12-08")).rejects.toThrow("还没有建档");
  });

  it("reads the profile and the last two weeks of body logs", async () => {
    await db.profile.put(profile);
    await db.bodyLogs.bulkAdd([log("2026-11-01", 100), log("2026-11-26", 80), log("2026-12-03", 79.9)]);
    const r = await dailyTargets("2026-12-08");
    expect(r).toEqual(targetsFor(profile, [log("2026-11-26", 80), log("2026-12-03", 79.9)], "2026-12-08"));
  });
});

const rice = FOODS.find((f) => f.id === "rice") as Food;
const egg = FOODS.find((f) => f.id === "egg") as Food;
const apple = FOODS.find((f) => f.id === "apple") as Food;

const meal = (over: Partial<Meal>): Meal => ({
  id: "m",
  date: "2026-12-08",
  at: 0,
  name: "x",
  kcal: 0,
  proteinG: 0,
  carbG: 0,
  fatG: 0,
  source: "manual",
  ...over,
});

describe("table meal names", () => {
  it("round-trips food and servings through the name", () => {
    expect(tableMealName(rice, 1)).toBe("米饭");
    expect(tableMealName(rice, 1.5)).toBe("米饭 ×1.5");
    expect(parseTableMealName("米饭 ×1.5")).toEqual({ foodName: "米饭", servings: 1.5 });
    expect(parseTableMealName("米饭 ×2")).toEqual({ foodName: "米饭", servings: 2 });
    expect(parseTableMealName("米饭")).toEqual({ foodName: "米饭", servings: 1 });
  });

  it("scales a food by servings", () => {
    expect(mealFromFood(egg, 2.5)).toEqual({ name: "鸡蛋 ×2.5", kcal: 180, proteinG: 15.8, carbG: 1, fatG: 12 });
  });

  it("finds the food of a table meal only", () => {
    expect(foodOfMeal(meal({ source: "table", name: "鸡蛋 ×2" }), FOODS)).toEqual({ food: egg, servings: 2 });
    expect(foodOfMeal(meal({ source: "manual", name: "鸡蛋" }), FOODS)).toBeUndefined();
    expect(foodOfMeal(meal({ source: "table", name: "不存在的菜" }), FOODS)).toBeUndefined();
  });
});

describe("foodsByRecent", () => {
  it("puts recently eaten table foods first, newest first, then the table order", () => {
    const meals = [
      meal({ source: "table", name: "鸡蛋 ×2", at: 100 }),
      meal({ source: "table", name: "米饭", at: 300 }),
      meal({ source: "table", name: "鸡蛋", at: 200 }),
      meal({ source: "manual", name: "苹果", at: 999 }),
    ];
    const { foods, recentCount } = foodsByRecent(meals, FOODS);
    expect(recentCount).toBe(2);
    expect(foods.slice(0, 2)).toEqual([rice, egg]);
    expect(foods).toHaveLength(FOODS.length);
    expect(foods.slice(2)).toEqual(FOODS.filter((f) => f !== rice && f !== egg));
    expect(foods.indexOf(apple)).toBe(2 + FOODS.filter((f) => f !== rice && f !== egg).indexOf(apple));
  });

  it("keeps the table order without history", () => {
    expect(foodsByRecent([], FOODS)).toEqual({ foods: FOODS, recentCount: 0 });
  });
});

describe("searchFoods", () => {
  it("matches every part of the query and keeps the order", () => {
    expect(searchFoods(FOODS, "")).toBe(FOODS);
    expect(searchFoods(FOODS, "鸡胸").map((f) => f.id)).toEqual(["chicken-breast", "chicken-breast-cooked", "chicken-salad"]);
    expect(searchFoods(FOODS, "鸡胸 熟").map((f) => f.id)).toEqual(["chicken-breast-cooked"]);
    expect(searchFoods(FOODS, "没有这个")).toEqual([]);
  });
});

describe("weekAverage", () => {
  it("averages the days of the Monday-to-Sunday week that have meals", () => {
    const meals = [
      meal({ date: "2026-12-07", kcal: 2000, proteinG: 100 }),
      meal({ date: "2026-12-08", kcal: 1000, proteinG: 60 }),
      meal({ date: "2026-12-08", kcal: 600, proteinG: 41 }),
      meal({ date: "2026-12-06", kcal: 9999, proteinG: 999 }),
    ];
    expect(weekAverage(meals, "2026-12-09")).toEqual({ kcal: 1800, proteinG: 101, days: 2 });
  });

  it("is undefined without meals", () => {
    expect(weekAverage([], "2026-12-09")).toBeUndefined();
  });
});

describe("meals", () => {
  beforeEach(async () => {
    await db.meals.clear();
  });

  it("puts the logged time on the chosen day", () => {
    const at = mealAt("2026-12-01", new Date(2026, 11, 8, 12, 30, 15));
    expect(new Date(at)).toEqual(new Date(2026, 11, 1, 12, 30, 15));
  });

  it("lists a day's meals in time order", async () => {
    await addMeal(meal({ name: "晚饭", at: 3 }));
    await addMeal(meal({ name: "早饭", at: 1 }));
    await addMeal(meal({ name: "别的天", date: "2026-12-07", at: 2 }));
    expect((await mealsOn("2026-12-08")).map((m) => m.name)).toEqual(["早饭", "晚饭"]);
  });
});
