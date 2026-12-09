// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, newId, putBodyLog, replaceActivePlan, saveProfile, wipeAll } from "../../db";
import { AiNotConfigured } from "../../domain/ai";
import type { Plan, Profile, Settings } from "../../domain/types";
import { dailyTargets } from "../nutrition/data";
import { adviseReview, aiConfigured, ensureReview, recomputeReview } from "./data";

const profile: Profile = {
  id: 1,
  name: "小李",
  sex: "male",
  birthYear: 1998,
  heightCm: 175,
  startWeightKg: 75,
  phase: "cut",
  trainDays: [1, 2, 4, 5],
  sports: [{ kind: "basketball", weekdays: [6] }],
  injuries: "",
  dietNotes: "",
  createdAt: 1,
};

const plan: Omit<Plan, "id"> = {
  name: "上下肢分化",
  templateId: "upper-lower",
  startedAt: 1,
  active: 1,
  days: [1, 2, 4, 5].map((w) => ({ id: `d${w}`, name: "训练", weekday: w as 1, items: [] })),
};

const settings: Settings = { id: 1, aiBaseUrl: "https://ai.example.com/v1", aiKey: "k", aiModel: "m", theme: "dark" };
const WEEK = "2026-11-30";

async function seed() {
  await saveProfile(profile);
  await replaceActivePlan(plan);
  for (const date of ["2026-11-30", "2026-12-01", "2026-12-03"]) {
    const id = await db.workouts.add({ id: newId(), date, name: "训练", startedAt: 1, finishedAt: 2 });
    await db.sets.add({ id: newId(), workoutId: id, exerciseId: "bench", slot: 0, index: 0, weightKg: 40, reps: 10, done: 1, at: 1 });
  }
  // A workout in the next week must not count.
  await db.workouts.add({ id: newId(), date: "2026-12-07", name: "训练", startedAt: 1, finishedAt: 2 });
  await db.meals.add({ id: newId(), date: "2026-12-01", at: 1, name: "鸡胸肉饭", kcal: 1800, proteinG: 140, carbG: 200, fatG: 50, source: "manual" });
  await putBodyLog({ date: "2026-11-26", weightKg: 75 });
  await putBodyLog({ date: "2026-12-05", weightKg: 74.4 });
}

beforeEach(async () => {
  await wipeAll();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ensureReview", () => {
  it("computes and stores the week once, then returns the stored one", async () => {
    await seed();
    const first = await ensureReview(WEEK);
    expect(first.id).toBe(WEEK);
    expect(first.stats).toMatchObject({
      weekStart: WEEK,
      workoutsDone: 3,
      workoutsPlanned: 4,
      volumeKg: 1200,
      avgProteinG: 140,
      avgWeightKg: 74.4,
      weightChangeKg: -0.6,
    });
    expect(first.findings.length).toBeGreaterThan(0);

    await db.workouts.add({ id: newId(), date: "2026-12-04", name: "训练", startedAt: 1, finishedAt: 2 });
    const second = await ensureReview(WEEK);
    expect(second).toEqual(first);
    expect(await db.reviews.count()).toBe(1);
  });

  it("records a review it made itself as a draft, which recomputing turns into a real change", async () => {
    await seed();
    await ensureReview(WEEK);
    expect(await db.changes.get(["reviews", WEEK])).toMatchObject({ deleted: 0, at: 1 });
    const before = Date.now();
    await recomputeReview(WEEK);
    expect((await db.changes.get(["reviews", WEEK]))?.at).toBeGreaterThanOrEqual(before);
  });

  it("stores a single review when called twice at once", async () => {
    await seed();
    await Promise.all([ensureReview(WEEK), ensureReview(WEEK)]);
    expect(await db.reviews.count()).toBe(1);
  });

  it("works with no records at all", async () => {
    await saveProfile(profile);
    const review = await ensureReview(WEEK);
    expect(review.stats).toMatchObject({ workoutsDone: 0, workoutsPlanned: 0, volumeKg: 0, daysWithMeals: 0 });
    expect(review.stats.avgWeightKg).toBeUndefined();
  });

  it("rejects a week that does not start on Monday", async () => {
    await saveProfile(profile);
    await expect(ensureReview("2026-12-01")).rejects.toThrow("不是周一");
  });
});

describe("recomputeReview", () => {
  it("replaces the stats and drops AI advice written about the old numbers", async () => {
    await seed();
    await ensureReview(WEEK);
    await db.reviews.update(WEEK, { aiText: "旧建议" });

    const same = await recomputeReview(WEEK);
    expect(same.aiText).toBe("旧建议");

    await db.workouts.add({ id: newId(), date: "2026-12-04", name: "训练", startedAt: 1, finishedAt: 2 });
    const fresh = await recomputeReview(WEEK);
    expect(fresh.stats.workoutsDone).toBe(4);
    expect(fresh.aiText).toBeUndefined();
    const stored = await db.reviews.toArray();
    expect(stored).toHaveLength(1);
    expect(stored[0].stats.workoutsDone).toBe(4);
    expect(stored[0].aiText).toBeUndefined();
  });
});

describe("adviseReview", () => {
  it("sends the review prompt and stores the answer", async () => {
    await seed();
    await ensureReview(WEEK);
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: " 下周把周四的训练挪到周三。 " } }] })));
    vi.stubGlobal("fetch", fetchMock);

    expect(await adviseReview(settings, WEEK)).toBe("下周把周四的训练挪到周三。");
    expect((await db.reviews.toArray())[0].aiText).toBe("下周把周四的训练挪到周三。");
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.messages[0].content).toContain(`本周（${WEEK} 起）`);
  });

  it("uses the same daily target as the nutrition page on the week's last day", async () => {
    await seed();
    // Three weigh-ins in each of the two weeks ending on Sunday 6 December, losing slowly: the target gets nudged.
    for (const [date, weightKg] of [["2026-11-24", 75.2], ["2026-11-27", 75.2], ["2026-11-29", 75.2], ["2026-12-01", 75.1], ["2026-12-03", 75.1], ["2026-12-06", 75.1]] as const) {
      await putBodyLog({ date, weightKg });
    }
    const { targets: t, reason } = await dailyTargets("2026-12-06");
    expect(reason).toContain("每天少吃 100 千卡");
    await ensureReview(WEEK);
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: "好" } }] })));
    vi.stubGlobal("fetch", fetchMock);
    await adviseReview(settings, WEEK);
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.messages[0].content).toContain(`每日目标：${t.kcal} 千卡，蛋白质 ${t.proteinG}g，碳水 ${t.carbG}g`);
  });

  it("throws AiNotConfigured without settings and stores nothing", async () => {
    await seed();
    await ensureReview(WEEK);
    await expect(adviseReview({ ...settings, aiKey: " " }, WEEK)).rejects.toBeInstanceOf(AiNotConfigured);
    expect((await db.reviews.toArray())[0].aiText).toBeUndefined();
  });

  it("knows when AI is configured", () => {
    expect(aiConfigured(settings)).toBe(true);
    expect(aiConfigured({ ...settings, aiModel: "" })).toBe(false);
  });
});

describe("planned workouts in a partial week", () => {
  it("judges the onboarding week only against the plan days after the person started", async () => {
    // Onboarded on Wednesday 2 December; the plan trains Mon/Tue/Thu/Fri, so Thursday and Friday remain.
    const wednesday = new Date(2026, 11, 2, 20, 0).getTime();
    await saveProfile({ ...profile, createdAt: wednesday });
    await replaceActivePlan({ ...plan, startedAt: wednesday });
    const id = await db.workouts.add({ id: newId(), date: "2026-12-03", name: "训练", startedAt: 1, finishedAt: 2 });
    await db.sets.add({ id: newId(), workoutId: id, exerciseId: "bench", slot: 0, index: 0, weightKg: 40, reps: 10, done: 1, at: 1 });

    const review = await ensureReview(WEEK);
    expect(review.stats).toMatchObject({ workoutsDone: 1, workoutsPlanned: 2 });
    expect(review.findings.map((f) => f.title)).not.toContain("训练完成不到一半");

    const next = await ensureReview("2026-12-07");
    expect(next.stats.workoutsPlanned).toBe(4);
  });

  it("judges a past week against the plan of that week, not one generated later", async () => {
    await seed();
    // A new two-day plan generated in the next week replaces the four-day one.
    await replaceActivePlan({ ...plan, startedAt: new Date(2026, 11, 8, 9, 0).getTime(), days: plan.days.slice(0, 2) });

    expect((await ensureReview(WEEK)).stats.workoutsPlanned).toBe(4);
    // In the week of the change the new plan counts in full, even its Monday that came before it was generated.
    expect((await ensureReview("2026-12-07")).stats.workoutsPlanned).toBe(2);
  });
});
