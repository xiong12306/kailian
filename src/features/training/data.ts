import { db } from "../../db";
import { fromDay, toDay, weekdayOf, WEEKDAY_NAMES } from "../../domain/dates";
import { exercise } from "../../domain/exercises";
import { planItemFor } from "../../domain/plan";
import { e1rm, nextTarget } from "../../domain/progression";
import type { Activity, Day, Exercise, PlanDay, PlanItem, SetLog, Workout } from "../../domain/types";

// ---- formatting ----

/** "42.5" for 42.5, "40" for 40. */
export function fmtKg(kg: number): string {
  return String(Number(kg.toFixed(2)));
}

/** Lifts where weight 0 means "bodyweight only" and a positive weight is added load. */
export function isBodyweight(ex: Exercise): boolean {
  return ex.equipment === "bodyweight" || ex.stepKg === 0;
}

/** How one set's load reads: "42.5kg", "自重", "自重 +5kg"; null for a weighted lift with no weight picked yet. */
export function loadLabel(ex: Exercise, weightKg: number): string | null {
  if (isBodyweight(ex)) return weightKg > 0 ? `自重 +${fmtKg(weightKg)}kg` : "自重";
  return weightKg > 0 ? `${fmtKg(weightKg)}kg` : null;
}

/** "40kg × 8 · 8 · 7" for a session's sets in order; groups of the same load share one label. */
export function setsLine(ex: Exercise, sets: SetLog[]): string {
  const parts: string[] = [];
  let lastLoad: string | null | undefined;
  for (const s of [...sets].sort((a, b) => a.index - b.index)) {
    const load = loadLabel(ex, s.weightKg) ?? "0kg";
    parts.push(load === lastLoad ? String(s.reps) : `${load} × ${s.reps}`);
    lastLoad = load;
  }
  return parts.join(" · ");
}

/** "12月7日 周一" */
export function shortDay(day: Day): string {
  const d = fromDay(day);
  return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAY_NAMES[weekdayOf(day)]}`;
}

export function fmtDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

// ---- pure logic ----

/**
 * The prescription for a lift in a workout: the plan day's item when the day has it, otherwise the plan's
 * standard prescription for that kind of lift (replaced lifts are not in the plan day).
 */
export function itemFor(exerciseId: string, day?: PlanDay): PlanItem {
  return day?.items.find((i) => i.exerciseId === exerciseId) ?? planItemFor(exerciseId);
}

/** Prefilled set rows for one lift: `item.sets` rows at the target from nextTarget. */
export function prefillSets(
  item: PlanItem,
  history: SetLog[][],
  workoutId: number,
  at: number,
): Omit<SetLog, "id">[] {
  const target = nextTarget(item, exercise(item.exerciseId), history);
  return Array.from({ length: item.sets }, (_, index) => ({
    workoutId,
    exerciseId: item.exerciseId,
    index,
    weightKg: target.weightKg,
    reps: target.reps,
    done: 0 as const,
    at,
  }));
}

/** Lift ids of a workout in the order they were first added (set ids grow with insertion; replacing keeps ids). */
export function exerciseOrder(sets: SetLog[]): string[] {
  const first = new Map<string, number>();
  for (const s of sets) {
    const id = s.id ?? Infinity;
    const prev = first.get(s.exerciseId);
    if (prev === undefined || id < prev) first.set(s.exerciseId, id);
  }
  return [...first.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => id);
}

/** Sets of one lift in a workout, in set order. */
export function setsOf(sets: SetLog[], exerciseId: string): SetLog[] {
  return sets.filter((s) => s.exerciseId === exerciseId).sort((a, b) => a.index - b.index || (a.id ?? 0) - (b.id ?? 0));
}

/** The best of a group of done sets: estimated 1RM, then reps, so bodyweight lifts compare by reps. */
export interface Best { e1rm: number; weightKg: number; reps: number }

export function bestOf(sets: SetLog[]): Best | null {
  let best: Best | null = null;
  for (const s of sets) {
    if (s.done !== 1 || s.reps <= 0) continue;
    const cand = { e1rm: e1rm(s.weightKg, s.reps), weightKg: s.weightKg, reps: s.reps };
    if (!best || cand.e1rm > best.e1rm || (cand.e1rm === best.e1rm && cand.reps > best.reps)) best = cand;
  }
  return best;
}

function beats(a: Best, b: Best): boolean {
  const eps = 1e-6;
  return a.e1rm > b.e1rm + eps || (Math.abs(a.e1rm - b.e1rm) <= eps && a.reps > b.reps);
}

export type Change = "first" | "up" | "same" | "down";

export interface ExerciseSummary {
  exerciseId: string;
  done: SetLog[];
  best: Best | null;
  /** Compared with the last session of this lift. */
  change: Change;
  /** Better than every earlier session of this lift. */
  record: boolean;
}

export interface WorkoutSummary {
  durationMs: number;
  volumeKg: number;
  setsDone: number;
  setsTotal: number;
  exercises: ExerciseSummary[];
  records: string[];
}

/**
 * The end-of-workout summary. `previous` maps each lift to its done sets of earlier workouts grouped by session,
 * newest first (the shape exerciseHistory returns).
 */
export function summarizeWorkout(workout: Workout, sets: SetLog[], previous: Map<string, SetLog[][]>): WorkoutSummary {
  if (workout.finishedAt === undefined) throw new Error("训练还没结束，不能生成总结");
  const exercises = exerciseOrder(sets).map((exerciseId): ExerciseSummary => {
    const done = setsOf(sets, exerciseId).filter((s) => s.done === 1);
    const best = bestOf(done);
    const sessions = (previous.get(exerciseId) ?? []).map(bestOf).filter((b): b is Best => b !== null);
    if (!best || sessions.length === 0) return { exerciseId, done, best, change: "first", record: false };
    const last = sessions[0];
    const change: Change = beats(best, last) ? "up" : beats(last, best) ? "down" : "same";
    const record = sessions.every((s) => beats(best, s));
    return { exerciseId, done, best, change, record };
  });
  const doneSets = sets.filter((s) => s.done === 1);
  return {
    durationMs: workout.finishedAt - workout.startedAt,
    volumeKg: Math.round(doneSets.reduce((sum, s) => sum + s.weightKg * s.reps, 0)),
    setsDone: doneSets.length,
    setsTotal: sets.length,
    exercises: exercises.filter((e) => e.done.length > 0),
    records: exercises.filter((e) => e.record).map((e) => e.exerciseId),
  };
}

// ---- database ----

/**
 * The most recently started unfinished workout of any day, if any. One left open from an earlier day
 * has to be continued or finished before a new one starts.
 */
export async function latestOpenWorkout(): Promise<Workout | undefined> {
  const open = await db.workouts.filter((w) => w.finishedAt === undefined).toArray();
  return open.reduce<Workout | undefined>((latest, w) => (latest === undefined || w.startedAt > latest.startedAt ? w : latest), undefined);
}

/**
 * Done sets of a lift from other workouts, grouped per workout, newest first, at most `limit` sessions.
 * Sessions are ordered by their latest set.
 */
export async function exerciseHistory(exerciseId: string, excludeWorkoutId?: number, limit = Infinity): Promise<SetLog[][]> {
  const rows = await db.sets
    .where("[exerciseId+at]")
    .between([exerciseId, -Infinity], [exerciseId, Infinity])
    .reverse()
    .filter((s) => s.done === 1 && s.workoutId !== excludeWorkoutId)
    .toArray();
  const groups = new Map<number, SetLog[]>();
  for (const s of rows) {
    const g = groups.get(s.workoutId);
    if (g) g.push(s);
    else if (groups.size < limit) groups.set(s.workoutId, [s]);
  }
  return [...groups.values()];
}

/**
 * Starts the plan day's workout on `date`, or returns the unfinished workout if there is one, whatever its day.
 * New workouts get every set prefilled from nextTarget.
 */
export async function startWorkout(day: PlanDay, date: Day, now: number): Promise<{ id: number; resumed: boolean }> {
  return db.transaction("rw", db.workouts, db.sets, async () => {
    const open = await latestOpenWorkout();
    if (open) {
      if (open.id === undefined) throw new Error("训练记录缺少 id");
      return { id: open.id, resumed: true };
    }
    const id = await db.workouts.add({ date, planDayId: day.id, name: day.name, startedAt: now });
    if (id === undefined) throw new Error("创建训练后没有拿到 id");
    const rows: Omit<SetLog, "id">[] = [];
    for (const item of day.items) {
      rows.push(...prefillSets(item, await exerciseHistory(item.exerciseId, id, 5), id, now));
    }
    await db.sets.bulkAdd(rows as SetLog[]);
    return { id, resumed: false };
  });
}

/** Changes a set's weight; later sets of the same lift that are not done yet take the same weight. */
export async function setWeight(set: SetLog, weightKg: number): Promise<void> {
  await db.transaction("rw", db.sets, async () => {
    const later = await db.sets
      .where("workoutId")
      .equals(set.workoutId)
      .filter((s) => s.exerciseId === set.exerciseId && s.done === 0 && s.index > set.index)
      .primaryKeys();
    await db.sets.bulkUpdate([requireId(set), ...later].map((key) => ({ key, changes: { weightKg } })));
  });
}

export async function setReps(set: SetLog, reps: number): Promise<void> {
  await db.sets.update(requireId(set), { reps });
}

/** Marks a set done (stamping the time, which starts the rest timer) or not done. */
export async function toggleDone(set: SetLog, now: number): Promise<void> {
  await db.sets.update(requireId(set), set.done === 1 ? { done: 0 } : { done: 1, at: now });
}

/** Adds one more set to a lift, copying the last set's weight and reps. */
export async function addSet(workoutId: number, exerciseId: string, now: number): Promise<void> {
  const sets = setsOf(await db.sets.where("workoutId").equals(workoutId).toArray(), exerciseId);
  const last = sets[sets.length - 1];
  if (!last) throw new Error(`这次训练里没有 ${exerciseId}`);
  await db.sets.add({ workoutId, exerciseId, index: last.index + 1, weightKg: last.weightKg, reps: last.reps, done: 0, at: now });
}

export async function deleteSet(set: SetLog): Promise<void> {
  await db.sets.delete(requireId(set));
}

/**
 * Swaps a lift for another one: the same set rows (so the lift keeps its place) get the new lift and its targets.
 * Only allowed while none of its sets is done.
 */
export async function replaceExercise(workoutId: number, fromId: string, toId: string, day: PlanDay | undefined, now: number): Promise<void> {
  await db.transaction("rw", db.sets, async () => {
    const all = await db.sets.where("workoutId").equals(workoutId).toArray();
    if (all.some((s) => s.exerciseId === toId)) throw new Error(`${exercise(toId).name} 已经在这次训练里了`);
    const sets = setsOf(all, fromId);
    if (sets.length === 0) throw new Error(`这次训练里没有 ${fromId}`);
    if (sets.some((s) => s.done === 1)) throw new Error("这个动作已经做过几组，不能再替换");
    const item: PlanItem = { ...itemFor(toId, day), sets: sets.length };
    const [target] = prefillSets(item, await exerciseHistory(toId, workoutId, 5), workoutId, now);
    await db.sets.bulkUpdate(
      sets.map((s) => ({ key: requireId(s), changes: { exerciseId: toId, weightKg: target.weightKg, reps: target.reps, at: now } })),
    );
  });
}

/**
 * Marks a workout finished at `now`. A workout started on an earlier day was left open by mistake, so it ends
 * at its last done set instead (its start when no set was done), keeping the duration real.
 */
export async function finishWorkout(workoutId: number, now: number): Promise<void> {
  await db.transaction("rw", db.workouts, db.sets, async () => {
    const workout = await db.workouts.get(workoutId);
    if (!workout) throw new Error(`找不到训练 ${workoutId}`);
    let finishedAt = now;
    if (toDay(new Date(workout.startedAt)) !== toDay(new Date(now))) {
      const done = await db.sets.where("workoutId").equals(workoutId).filter((s) => s.done === 1).toArray();
      finishedAt = done.reduce((last, s) => Math.max(last, s.at), workout.startedAt);
    }
    await db.workouts.update(workoutId, { finishedAt });
  });
}

/** Deletes a workout and all its sets. */
export async function deleteWorkout(workoutId: number): Promise<void> {
  await db.transaction("rw", db.workouts, db.sets, async () => {
    await db.sets.where("workoutId").equals(workoutId).delete();
    await db.workouts.delete(workoutId);
  });
}

/** Everything the summary needs: the workout, its sets and each lift's earlier sessions. */
export async function loadSummary(workoutId: number): Promise<WorkoutSummary> {
  const workout = await db.workouts.get(workoutId);
  if (!workout) throw new Error(`找不到训练 ${workoutId}`);
  const sets = await db.sets.where("workoutId").equals(workoutId).toArray();
  const previous = new Map<string, SetLog[][]>();
  for (const id of exerciseOrder(sets)) {
    // Only workouts started before this one count as earlier (matters when looking back at an old workout).
    const sessions = await exerciseHistory(id, workoutId);
    const ids = [...new Set(sessions.map((g) => g[0].workoutId))];
    const started = new Map((await db.workouts.bulkGet(ids)).map((w, i) => [ids[i], w?.startedAt]));
    previous.set(id, sessions.filter((g) => {
      const at = started.get(g[0].workoutId);
      if (at === undefined) throw new Error(`训练 ${g[0].workoutId} 的记录已经不存在，但还留着它的组`);
      return at < workout.startedAt;
    }));
  }
  return summarizeWorkout(workout, sets, previous);
}

// ---- activities ----

/** The most recent logged body weight, or null when none has been logged. */
export async function latestWeightKg(): Promise<number | null> {
  const log = await db.bodyLogs.orderBy("date").reverse().filter((l) => l.weightKg !== undefined).first();
  return log?.weightKg ?? null;
}

export async function addActivity(a: Omit<Activity, "id">): Promise<void> {
  await db.activities.add(a);
}

export async function deleteActivity(id: number): Promise<void> {
  await db.activities.delete(id);
}

function requireId(s: SetLog): number {
  if (s.id === undefined) throw new Error("这一组缺少 id");
  return s.id;
}
