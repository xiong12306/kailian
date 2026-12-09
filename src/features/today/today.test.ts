import { describe, expect, it } from "vitest";
import type { Activity, Plan, PlanDay, Profile, Workout } from "../../domain/types";
import {
  dateLine,
  greeting,
  hasLastWeek,
  isReviewDay,
  markReviewSeen,
  nextWorkout,
  reviewSeen,
  statusLine,
  todayState,
  weekProgress,
} from "./today";

const item = { exerciseId: "bench-press", sets: 3, repMin: 6, repMax: 10, restSec: 150 };
const day = (id: string, name: string, weekday: PlanDay["weekday"]): PlanDay => ({ id, name, weekday, items: [item, item] });

// 2026-12-07 is a Monday.
const plan: Plan = {
  id: "p1",
  name: "上下肢",
  templateId: "upper-lower-4",
  startedAt: 0,
  active: 1,
  days: [day("upper-a", "上肢 A", 1), day("lower-a", "下肢 A", 2), day("upper-b", "上肢 B", 4), day("lower-b", "下肢 B", 5)],
};

const profile: Profile = {
  id: 1,
  name: "小李",
  sex: "male",
  birthYear: 1998,
  heightCm: 175,
  startWeightKg: 75,
  phase: "cut",
  trainDays: [1, 2, 4, 5],
  sports: [{ kind: "basketball", weekdays: [6, 4] }],
  injuries: "",
  dietNotes: "",
  createdAt: new Date(2026, 11, 1).getTime(),
};

const workout = (date: string, finished: boolean, id = "w1"): Workout => ({
  id,
  date,
  planDayId: "upper-a",
  name: "上肢 A",
  startedAt: 1,
  ...(finished ? { finishedAt: 2 } : {}),
});

describe("greeting and date", () => {
  it("greets by the hour", () => {
    expect(greeting(3)).toBe("晚上好");
    expect(greeting(7)).toBe("早上好");
    expect(greeting(12)).toBe("中午好");
    expect(greeting(15)).toBe("下午好");
    expect(greeting(21)).toBe("晚上好");
  });

  it("writes the date with its weekday", () => {
    expect(dateLine("2026-12-08")).toBe("12月8日 周二");
  });
});

describe("todayState", () => {
  it("trains on a plan day and mentions a sport on the same day", () => {
    const s = todayState({ day: "2026-12-10", plan, profile, todayWorkouts: [], open: undefined });
    expect(s).toMatchObject({ kind: "train", planDay: { id: "upper-b" }, sports: ["basketball"] });
    expect(statusLine(s, "2026-12-10")).toEqual({ title: "今天练上肢 B", sub: "2 个动作 · 另有篮球" });
  });

  it("continues an unfinished workout before anything else", () => {
    const open = workout("2026-12-12", false);
    const s = todayState({ day: "2026-12-12", plan: null, profile, todayWorkouts: [open], open });
    expect(s.kind).toBe("open");
    expect(statusLine(s, "2026-12-12").title).toBe("今天的 上肢 A 还没练完");
  });

  it("points back to a workout left open on an earlier day, even after one was finished today", () => {
    const open = workout("2026-12-08", false, "w1");
    const s = todayState({ day: "2026-12-10", plan, profile, todayWorkouts: [workout("2026-12-10", true, "w2")], open });
    expect(s).toMatchObject({ kind: "open", workout: { id: "w1" } });
    expect(statusLine(s, "2026-12-10")).toEqual({ title: "12月8日 的 上肢 A 还没结束", sub: "先把它练完或结束，再开始新的训练" });
  });

  it("says today is done after a finished workout, with the next one", () => {
    const s = todayState({ day: "2026-12-07", plan, profile, todayWorkouts: [workout("2026-12-07", true)], open: undefined });
    expect(s.kind).toBe("done");
    expect(statusLine(s, "2026-12-07")).toEqual({ title: "今天练过 上肢 A 了", sub: "下一次训练是明天的下肢 A" });
  });

  it("plays sport on a sport day without lifting", () => {
    const s = todayState({ day: "2026-12-12", plan, profile, todayWorkouts: [], open: undefined });
    expect(s.kind).toBe("sport");
    expect(statusLine(s, "2026-12-12")).toEqual({ title: "今天打篮球，不安排力量", sub: "下一次训练是周一的上肢 A" });
  });

  it("rests on an empty day", () => {
    const s = todayState({ day: "2026-12-09", plan, profile, todayWorkouts: [], open: undefined });
    expect(statusLine(s, "2026-12-09")).toEqual({ title: "今天休息", sub: "下一次训练是明天的上肢 B" });
  });

  it("asks for a plan when there is none", () => {
    expect(todayState({ day: "2026-12-09", plan: null, profile, todayWorkouts: [], open: undefined }).kind).toBe("no-plan");
  });

  it("throws on a workout of another day among today's", () => {
    expect(() => todayState({ day: "2026-12-09", plan, profile, todayWorkouts: [workout("2026-12-08", true)], open: undefined })).toThrow();
  });
});

describe("nextWorkout", () => {
  it("names the same weekday next week as 下周", () => {
    const one: Plan = { ...plan, days: [day("full-a", "全身 A", 2)] };
    const next = nextWorkout(one, "2026-12-08");
    expect(next?.day).toBe("2026-12-15");
    const s = todayState({ day: "2026-12-08", plan: one, profile, todayWorkouts: [workout("2026-12-08", true)], open: undefined });
    expect(statusLine(s, "2026-12-08").sub).toBe("下一次训练是下周二的全身 A");
  });
});

describe("weekProgress", () => {
  it("counts finished workouts and sport sessions of this week only", () => {
    const workouts = [workout("2026-12-07", true, "w1"), workout("2026-12-08", false, "w2"), workout("2026-12-06", true, "w3")];
    const activities: Activity[] = [
      { id: "a1", date: "2026-12-12", kind: "basketball", minutes: 60, intensity: "hard", kcal: 600 },
      { id: "a2", date: "2026-12-14", kind: "running", minutes: 30, intensity: "easy", kcal: 250 },
    ];
    expect(weekProgress("2026-12-07", plan, workouts, activities)).toEqual({ workoutsDone: 1, workoutsPlanned: 4, sportSessions: 1 });
    expect(weekProgress("2026-12-07", null, [], [])).toEqual({ workoutsDone: 0, workoutsPlanned: 0, sportSessions: 0 });
    expect(() => weekProgress("2026-12-08", plan, [], [])).toThrow("不是周一");
  });
});

describe("last week's review", () => {
  it("is news Monday to Wednesday", () => {
    expect(["2026-12-07", "2026-12-08", "2026-12-09"].map(isReviewDay)).toEqual([true, true, true]);
    expect(["2026-12-10", "2026-12-12", "2026-12-13"].map(isReviewDay)).toEqual([false, false, false]);
  });

  it("only exists for someone who started before this week", () => {
    expect(hasLastWeek(profile, "2026-12-07")).toBe(true);
    expect(hasLastWeek({ ...profile, createdAt: new Date(2026, 11, 7, 9).getTime() }, "2026-12-07")).toBe(false);
  });

  it("remembers the last review that was opened", () => {
    window.localStorage.clear();
    expect(reviewSeen(window.localStorage)).toBeNull();
    markReviewSeen(window.localStorage, "2026-11-30");
    expect(reviewSeen(window.localStorage)).toBe("2026-11-30");
  });
});
