// The data contract of the whole app. Every module reads and writes these shapes; change them only with care.

/** A calendar day in local time, "YYYY-MM-DD". */
export type Day = string;
/** 0 = Sunday … 6 = Saturday, as Date.getDay() gives it. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type Sex = "male" | "female";
/** cut = lose fat first, bulk = gain muscle, maintain = hold weight. */
export type Phase = "cut" | "bulk" | "maintain";
export type SportKind = "basketball" | "badminton" | "running" | "hiking" | "swimming" | "cycling" | "other";
export type Intensity = "easy" | "moderate" | "hard";

/** The person. One row, id 1. Absent until onboarding is finished. */
export interface Profile {
  id: 1;
  name: string;
  sex: Sex;
  birthYear: number;
  heightCm: number;
  /** Weight when they started; later weights live in BodyLog. */
  startWeightKg: number;
  /** The weight they are aiming for in the current phase; optional. */
  goalWeightKg?: number;
  phase: Phase;
  /** The weekdays they lift. */
  trainDays: Weekday[];
  /** Sports they play regularly and on which weekdays, so the plan keeps hard leg days away from them. */
  sports: { kind: SportKind; weekdays: Weekday[] }[];
  /** Free text: old injuries or moves to avoid. */
  injuries: string;
  /** Free text: foods they avoid or prefer. */
  dietNotes: string;
  createdAt: number;
}

/** App settings. One row, id 1. */
export interface Settings {
  id: 1;
  /** OpenAI-compatible endpoint, e.g. "https://api.example.com/v1". Empty = AI features are off. */
  aiBaseUrl: string;
  aiKey: string;
  aiModel: string;
  theme: "dark" | "light";
}

export type Muscle = "chest" | "back" | "shoulders" | "biceps" | "triceps" | "quads" | "hamstrings" | "glutes" | "calves" | "core";
export type Equipment = "barbell" | "dumbbell" | "machine" | "cable" | "bodyweight";

/** A lift the app knows. Static data in src/domain/exercises.ts, not stored. */
export interface Exercise {
  id: string;
  name: string;
  primary: Muscle;
  secondary: Muscle[];
  equipment: Equipment;
  /** Smallest sensible weight step in kg (2.5 for most barbell lifts, 5 for leg press, 1 or 2 for dumbbells). */
  stepKg: number;
  /** How to do it, 2–4 short lines. */
  cues: string[];
  /** What beginners get wrong, 1–3 short lines. */
  mistakes: string[];
  /** Whether the form check can analyse it. */
  formCheck: boolean;
}

export interface PlanItem { exerciseId: string; sets: number; repMin: number; repMax: number; restSec: number }
export interface PlanDay { id: string; name: string; weekday: Weekday; items: PlanItem[] }
/** A training plan. Exactly one has active = 1. */
export interface Plan { id: string; name: string; templateId: string; startedAt: number; days: PlanDay[]; active: 0 | 1 }

/** One gym session. */
export interface Workout { id: string; date: Day; planDayId?: string; name: string; startedAt: number; finishedAt?: number; note?: string }
/** One set of one lift in a session. `slot` is the lift's position in the session, shared by its sets (ids are random, so they carry no order). */
export interface SetLog { id: string; workoutId: string; exerciseId: string; slot: number; index: number; weightKg: number; reps: number; done: 0 | 1; at: number }

/** Sport outside the gym. */
export interface Activity { id: string; date: Day; kind: SportKind; minutes: number; intensity: Intensity; kcal: number; note?: string }

export interface Meal {
  id: string; date: Day; at: number; name: string;
  kcal: number; proteinG: number; carbG: number; fatG: number;
  source: "table" | "manual" | "photo";
}
/** A food the quick-add table knows, per 100 g or per the named serving. */
export interface Food { id: string; name: string; serving: string; kcal: number; proteinG: number; carbG: number; fatG: number }
export interface Targets { kcal: number; proteinG: number; carbG: number; fatG: number }

/** id is the date: one log per day, the same id on every device. */
export interface BodyLog { id: Day; date: Day; weightKg?: number; waistCm?: number; note?: string }
/** id is `${date}-${view}`: one photo per day and view, the same id on every device. */
export interface Photo { id: string; date: Day; view: "front" | "side" | "back"; blob: Blob }

/** One finding of a weekly review or a form check: what was seen, and what to do about it. */
export interface Finding { level: "good" | "note" | "warn"; title: string; detail: string }

export interface WeekStats {
  weekStart: Day;
  workoutsDone: number; workoutsPlanned: number;
  /** Sum of weight × reps over done sets, kg. */
  volumeKg: number;
  sportMinutes: number;
  /** Averages over the days that have any meal logged; undefined when none. */
  avgKcal?: number; avgProteinG?: number; daysWithMeals: number;
  /** 7-day average weight at week end and its change from the week before; undefined without data. */
  avgWeightKg?: number; weightChangeKg?: number;
}
/** id is weekStart: one review per week, the same id on every device. */
export interface Review { id: Day; weekStart: Day; stats: WeekStats; findings: Finding[]; aiText?: string; createdAt: number }

export interface FormCheck { id: string; date: Day; at: number; exerciseId: string; reps: number; findings: Finding[] }
