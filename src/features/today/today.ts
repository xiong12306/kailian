import { addDays, fromDay, weekdayOf, WEEKDAY_NAMES } from "../../domain/dates";
import type { Activity, Day, Plan, PlanDay, Profile, SportKind, Workout } from "../../domain/types";

// ---- greeting and date ----

/** "早上好" … "晚上好" for the hour of day (0–23). */
export function greeting(hour: number): string {
  if (hour < 5) return "晚上好";
  if (hour < 11) return "早上好";
  if (hour < 13) return "中午好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

/** "12月8日" */
export function monthDay(day: Day): string {
  const d = fromDay(day);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

/** "12月8日 周二" */
export function dateLine(day: Day): string {
  return `${monthDay(day)} ${WEEKDAY_NAMES[weekdayOf(day)]}`;
}

// ---- what today is ----

/** How each sport reads after "今天": "今天打篮球". */
const SPORT_VERBS: Record<SportKind, string> = {
  basketball: "打篮球",
  badminton: "打羽毛球",
  running: "跑步",
  hiking: "徒步",
  swimming: "游泳",
  cycling: "骑行",
  other: "有运动",
};

const SPORT_NOUNS: Record<SportKind, string> = {
  basketball: "篮球",
  badminton: "羽毛球",
  running: "跑步",
  hiking: "徒步",
  swimming: "游泳",
  cycling: "骑行",
  other: "其他运动",
};

export interface NextWorkout { day: Day; planDay: PlanDay }

export type TodayState =
  | { kind: "no-plan" }
  /** A workout is started and not finished, today or left open on an earlier day. */
  | { kind: "open"; workout: Workout }
  /** Today's workout is finished. */
  | { kind: "done"; workouts: Workout[]; next?: NextWorkout }
  /** A plan day falls on today. */
  | { kind: "train"; planDay: PlanDay; sports: SportKind[] }
  /** No plan day, but a sport the profile plays on this weekday. */
  | { kind: "sport"; sports: SportKind[]; next?: NextWorkout }
  | { kind: "rest"; next?: NextWorkout };

export function sportsOn(profile: Profile, day: Day): SportKind[] {
  const w = weekdayOf(day);
  return profile.sports.filter((s) => s.weekdays.includes(w)).map((s) => s.kind);
}

/** The first plan day after `day`, up to a week ahead. */
export function nextWorkout(plan: Plan, day: Day): NextWorkout | undefined {
  for (let i = 1; i <= 7; i++) {
    const d = addDays(day, i);
    const planDay = plan.days.find((p) => p.weekday === weekdayOf(d));
    if (planDay) return { day: d, planDay };
  }
  return undefined;
}

/**
 * Decides today's situation the same way the training page does: the unfinished workout first (whatever its day,
 * from latestOpenWorkout), then a finished one of today, then the plan.
 */
export function todayState(input: { day: Day; plan: Plan | null; profile: Profile; todayWorkouts: Workout[]; open: Workout | undefined }): TodayState {
  const { day, plan, profile, todayWorkouts, open } = input;
  if (todayWorkouts.some((w) => w.date !== day)) throw new Error(`todayWorkouts 里有不是 ${day} 的训练`);
  if (open) return { kind: "open", workout: open };
  if (plan === null) return { kind: "no-plan" };
  const next = nextWorkout(plan, day);
  const finished = todayWorkouts.filter((w) => w.finishedAt !== undefined);
  if (finished.length > 0) return { kind: "done", workouts: finished, next };
  const sports = sportsOn(profile, day);
  const planDay = plan.days.find((p) => p.weekday === weekdayOf(day));
  if (planDay) return { kind: "train", planDay, sports };
  if (sports.length > 0) return { kind: "sport", sports, next };
  return { kind: "rest", next };
}

function nextLine(next: NextWorkout | undefined, day: Day): string | undefined {
  if (!next) return undefined;
  const when =
    next.day === addDays(day, 1) ? "明天" : next.day === addDays(day, 7) ? `下${WEEKDAY_NAMES[weekdayOf(next.day)]}` : WEEKDAY_NAMES[weekdayOf(next.day)];
  return `下一次训练是${when}的${next.planDay.name}`;
}

/** The headline of the day and an optional quiet second line. */
export function statusLine(state: TodayState, day: Day): { title: string; sub?: string } {
  switch (state.kind) {
    case "no-plan":
      return { title: "还没有训练计划", sub: "按你的资料生成一份，就知道每天练什么了" };
    case "open":
      if (state.workout.date !== day) {
        return { title: `${monthDay(state.workout.date)} 的 ${state.workout.name} 还没结束`, sub: "先把它练完或结束，再开始新的训练" };
      }
      return { title: `今天的 ${state.workout.name} 还没练完`, sub: "接着上次的进度继续" };
    case "done":
      return { title: `今天练过 ${state.workouts.map((w) => w.name).join("、")} 了`, sub: nextLine(state.next, day) };
    case "train": {
      const parts = [`${state.planDay.items.length} 个动作`];
      if (state.sports.length > 0) parts.push(`另有${state.sports.map((s) => SPORT_NOUNS[s]).join("、")}`);
      return { title: `今天练${state.planDay.name}`, sub: parts.join(" · ") };
    }
    case "sport":
      return { title: `今天${state.sports.map((s) => SPORT_VERBS[s]).join("、")}，不安排力量`, sub: nextLine(state.next, day) };
    case "rest":
      return { title: "今天休息", sub: nextLine(state.next, day) };
  }
}

// ---- this week ----

export interface WeekProgress { workoutsDone: number; workoutsPlanned: number; sportSessions: number }

/** Finished workouts and logged sport sessions in the week starting on `monday`. */
export function weekProgress(monday: Day, plan: Plan | null, workouts: Workout[], activities: Activity[]): WeekProgress {
  if (weekdayOf(monday) !== 1) throw new Error(`${monday} 不是周一`);
  const sunday = addDays(monday, 6);
  const inWeek = (d: Day) => d >= monday && d <= sunday;
  return {
    workoutsDone: workouts.filter((w) => inWeek(w.date) && w.finishedAt !== undefined).length,
    workoutsPlanned: plan ? plan.days.length : 0,
    sportSessions: activities.filter((a) => inWeek(a.date)).length,
  };
}

// ---- last week's review ----

/** Monday to Wednesday is when last week's review is news. */
export function isReviewDay(day: Day): boolean {
  const w = weekdayOf(day);
  return w >= 1 && w <= 3;
}

/**
 * Whether last week deserves a review: the profile existed before this week began.
 * Someone who started this week has nothing to look back on.
 */
export function hasLastWeek(profile: Profile, monday: Day): boolean {
  return profile.createdAt < fromDay(monday).getTime();
}

const REVIEW_SEEN_KEY = "kailian.reviewSeen";

/** The weekStart of the last review the home page row was tapped for, or null. */
export function reviewSeen(storage: Storage): Day | null {
  return storage.getItem(REVIEW_SEEN_KEY);
}

export function markReviewSeen(storage: Storage, weekStart: Day): void {
  storage.setItem(REVIEW_SEEN_KEY, weekStart);
}
