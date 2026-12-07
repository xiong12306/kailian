import type { Intensity, SportKind } from "./types";

/** Metabolic equivalents per sport and intensity, from the Compendium of Physical Activities. */
const MET: Record<SportKind, Record<Intensity, number>> = {
  basketball: { easy: 6, moderate: 8, hard: 10 },
  badminton: { easy: 4.5, moderate: 5.5, hard: 7 },
  running: { easy: 7, moderate: 9.8, hard: 11.5 },
  hiking: { easy: 4.5, moderate: 6, hard: 7.5 },
  swimming: { easy: 5.8, moderate: 8, hard: 10 },
  cycling: { easy: 4, moderate: 6.8, hard: 10 },
  other: { easy: 3.5, moderate: 5, hard: 7 },
};

/** Energy burned, kcal = MET × body weight (kg) × hours. */
export function activityKcal(kind: SportKind, minutes: number, intensity: Intensity, weightKg: number): number {
  if (!(minutes >= 0)) throw new Error(`Invalid minutes: ${minutes}`);
  if (!(weightKg > 0)) throw new Error(`Invalid weight: ${weightKg}`);
  return Math.round(MET[kind][intensity] * weightKg * (minutes / 60));
}
