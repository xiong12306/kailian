import type { Phase, Profile, Sex, SportKind, Weekday } from "../../domain/types";

/** The editable shape of a Profile, shared by onboarding and the profile page. */
export interface ProfileDraft {
  name: string;
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  phase: Phase;
  goalWeightKg: number | null;
  trainDays: Weekday[];
  sports: Partial<Record<SportKind, Weekday[]>>;
  injuries: string;
  dietNotes: string;
}

export const THIS_YEAR = new Date().getFullYear();

/** buildPlan has templates for 2 to 6 lifting days a week. */
export const MIN_TRAIN_DAYS = 2;
export const MAX_TRAIN_DAYS = 6;

export const SPORT_KINDS: SportKind[] = ["basketball", "badminton", "running", "hiking", "swimming", "cycling", "other"];

// Defaults fit the person this app is built for: 28, male, beginner, cutting first, four gym days, plays ball.
// The name is left for them to type.
export const INITIAL_DRAFT: ProfileDraft = {
  name: "",
  sex: "male",
  birthYear: THIS_YEAR - 28,
  heightCm: 175,
  weightKg: 75,
  phase: "cut",
  goalWeightKg: null,
  trainDays: [1, 2, 4, 5],
  sports: { basketball: [6], badminton: [3] },
  injuries: "",
  dietNotes: "",
};

export function draftToProfile(d: ProfileDraft, createdAt: number): Profile {
  return {
    id: 1,
    name: d.name.trim(),
    sex: d.sex,
    birthYear: d.birthYear,
    heightCm: d.heightCm,
    startWeightKg: d.weightKg,
    ...(d.goalWeightKg === null ? {} : { goalWeightKg: d.goalWeightKg }),
    phase: d.phase,
    trainDays: d.trainDays,
    sports: SPORT_KINDS.filter((k) => d.sports[k] !== undefined).map((k) => ({ kind: k, weekdays: d.sports[k] ?? [] })),
    injuries: d.injuries.trim(),
    dietNotes: d.dietNotes.trim(),
    createdAt,
  };
}

/** The draft for editing a saved profile. `weightKg` carries the start weight, which the profile page does not edit. */
export function profileToDraft(p: Profile): ProfileDraft {
  const sports: ProfileDraft["sports"] = {};
  for (const s of p.sports) sports[s.kind] = [...s.weekdays];
  return {
    name: p.name,
    sex: p.sex,
    birthYear: p.birthYear,
    heightCm: p.heightCm,
    weightKg: p.startWeightKg,
    phase: p.phase,
    goalWeightKg: p.goalWeightKg ?? null,
    trainDays: [...p.trainDays],
    sports,
    injuries: p.injuries,
    dietNotes: p.dietNotes,
  };
}

/** Whether the number of lifting days is one buildPlan can plan for. */
export function trainDaysValid(days: Weekday[]): boolean {
  return days.length >= MIN_TRAIN_DAYS && days.length <= MAX_TRAIN_DAYS;
}

/** The line under the weekday picker: what the choice means, or why it cannot be used. */
export function trainDaysNote(days: Weekday[]): string {
  if (days.length < MIN_TRAIN_DAYS) return "至少选两天。计划最少按每周两天来排，一天练不全身上的肌肉。";
  if (days.length > MAX_TRAIN_DAYS) return "最多选六天。每周至少留一天休息，肌肉是在休息时长起来的。";
  return `每周 ${days.length} 天。计划会按这几天排。`;
}

/** Every sport picked has at least one weekday. */
export function sportsValid(sports: ProfileDraft["sports"]): boolean {
  return Object.values(sports).every((days) => days.length > 0);
}

/** Everything the profile page needs before it can save. */
export function draftValid(d: ProfileDraft): boolean {
  return d.name.trim().length > 0 && trainDaysValid(d.trainDays) && sportsValid(d.sports);
}

const sameDays = (a: Weekday[], b: Weekday[]) => a.length === b.length && a.every((d) => b.includes(d));

function sameSports(a: Profile["sports"], b: Profile["sports"]): boolean {
  if (a.length !== b.length) return false;
  return a.every((s) => {
    const other = b.find((o) => o.kind === s.kind);
    return other !== undefined && sameDays(s.weekdays, other.weekdays);
  });
}

/** What differs between two versions of the profile. `schedule`: lifting days or sports, which the plan is built from. */
export function profileChanges(before: Profile, after: Profile): { any: boolean; schedule: boolean; phase: boolean } {
  const schedule = !sameDays(before.trainDays, after.trainDays) || !sameSports(before.sports, after.sports);
  const phase = before.phase !== after.phase;
  const any =
    schedule ||
    phase ||
    before.name !== after.name ||
    before.sex !== after.sex ||
    before.birthYear !== after.birthYear ||
    before.heightCm !== after.heightCm ||
    before.startWeightKg !== after.startWeightKg ||
    before.goalWeightKg !== after.goalWeightKg ||
    before.injuries !== after.injuries ||
    before.dietNotes !== after.dietNotes;
  return { any, schedule, phase };
}
