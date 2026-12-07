import type { Exercise, PlanItem, SetLog } from "./types";

/** Estimated one-rep max, Epley formula. */
export function e1rm(weightKg: number, reps: number): number {
  if (reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

const fmt = (kg: number) => `${Number(kg.toFixed(2))}kg`;

interface Session { weightKg: number; sets: SetLog[]; minReps: number }

/** The heaviest weight of a session and the sets done at it; lighter back-off sets are ignored. */
function summarise(sets: SetLog[]): Session {
  const weightKg = Math.max(...sets.map((s) => s.weightKg));
  const top = sets.filter((s) => s.weightKg === weightKg);
  return { weightKg, sets: top, minReps: Math.min(...top.map((s) => s.reps)) };
}

/**
 * Next session's target for one lift. `history` holds the done sets of the most recent sessions, newest first;
 * sessions without any done set carry no information and are skipped.
 */
export function nextTarget(item: PlanItem, ex: Exercise, history: SetLog[][]): { weightKg: number; reps: number; reason: string } {
  if (item.exerciseId !== ex.id) throw new Error(`Plan item "${item.exerciseId}" does not match exercise "${ex.id}"`);
  const sessions = history.filter((s) => s.length > 0).map(summarise);
  if (sessions.length === 0) {
    return { weightKg: 0, reps: item.repMin, reason: `第一次做，选一个能做 ${item.repMax} 次、还剩两三次余力的重量` };
  }

  const last = sessions[0];
  const recent = sessions.slice(0, 3);
  const stalled = recent.length === 3 && last.weightKg > 0 && ex.stepKg > 0
    && recent.every((s) => s.weightKg === last.weightKg && s.minReps < item.repMin);
  if (stalled) {
    let weightKg = Math.round((last.weightKg * 0.9) / ex.stepKg) * ex.stepKg;
    if (weightKg >= last.weightKg) weightKg = Math.max(0, last.weightKg - ex.stepKg);
    return {
      weightKg,
      reps: item.repMin,
      reason: `连续三次 ${fmt(last.weightKg)} 都没做到 ${item.repMin} 次，减量到 ${fmt(weightKg)} 重新积累`,
    };
  }

  const allMax = last.sets.length >= item.sets && last.minReps >= item.repMax;
  if (allMax && ex.stepKg > 0) {
    return {
      weightKg: last.weightKg + ex.stepKg,
      reps: item.repMin,
      reason: `上次 ${last.sets.length} 组都做满了，加 ${fmt(ex.stepKg)}`,
    };
  }
  if (allMax) {
    return { weightKg: last.weightKg, reps: item.repMax, reason: `上次 ${last.sets.length} 组都做满了，可以放慢速度或换更难的做法` };
  }

  const reps = Math.min(last.minReps + 1, item.repMax);
  return {
    weightKg: last.weightKg,
    reps,
    reason: last.minReps >= item.repMax
      ? `上次只做了 ${last.sets.length} 组，这次把 ${item.sets} 组都做满`
      : `上次最少一组做了 ${last.minReps} 次，这次争取 ${reps} 次`,
  };
}
