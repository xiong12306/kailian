import { exercise } from "./exercises";
import type { Phase, Plan, PlanDay, PlanItem, Profile, SportKind, Weekday } from "./types";

export const SPORT_NAMES: Record<SportKind, string> = {
  basketball: "篮球",
  badminton: "羽毛球",
  running: "跑步",
  hiking: "徒步",
  swimming: "游泳",
  cycling: "骑行",
  other: "其他运动",
};

export const PHASE_NAMES: Record<Phase, string> = {
  cut: "减脂",
  bulk: "增肌",
  maintain: "保持",
};

/** Multi-joint lifts: heavier, fewer reps, longer rest, and always placed before isolation work. */
export const COMPOUND_IDS: ReadonlySet<string> = new Set([
  "bench-press", "incline-bench-press", "dumbbell-bench-press", "incline-dumbbell-press", "machine-chest-press", "push-up", "dips",
  "deadlift", "barbell-row", "pull-up", "lat-pulldown", "seated-cable-row", "dumbbell-row", "machine-row",
  "overhead-press", "dumbbell-shoulder-press", "machine-shoulder-press", "close-grip-bench-press",
  "squat", "goblet-squat", "leg-press", "hack-squat", "bulgarian-split-squat", "walking-lunge",
  "romanian-deadlift", "hip-thrust",
]);

/** Sports that load the legs hard enough to keep lower-body days off that day and the day before. */
const LEG_SPORTS: ReadonlySet<SportKind> = new Set(["basketball", "badminton", "running", "hiking"]);

type Kind = "full" | "upper" | "lower" | "push" | "pull" | "legs";
interface TemplateDay { id: string; name: string; kind: Kind; exerciseIds: string[] }
interface Template { id: string; name: string; days: TemplateDay[] }

const FULL_A: TemplateDay = { id: "full-a", name: "全身 A", kind: "full", exerciseIds: ["squat", "bench-press", "seated-cable-row", "lateral-raise", "lying-leg-curl", "cable-crunch"] };
const FULL_B: TemplateDay = { id: "full-b", name: "全身 B", kind: "full", exerciseIds: ["deadlift", "overhead-press", "lat-pulldown", "incline-dumbbell-press", "dumbbell-curl", "hanging-knee-raise"] };
const FULL_C: TemplateDay = { id: "full-c", name: "全身 C", kind: "full", exerciseIds: ["leg-press", "dumbbell-bench-press", "dumbbell-row", "face-pull", "triceps-pushdown", "standing-calf-raise"] };

const UPPER_A: TemplateDay = { id: "upper-a", name: "上肢 A", kind: "upper", exerciseIds: ["bench-press", "barbell-row", "lat-pulldown", "dumbbell-shoulder-press", "lateral-raise", "dumbbell-curl"] };
const LOWER_A: TemplateDay = { id: "lower-a", name: "下肢 A", kind: "lower", exerciseIds: ["squat", "romanian-deadlift", "leg-press", "lying-leg-curl", "standing-calf-raise", "cable-crunch"] };
const UPPER_B: TemplateDay = { id: "upper-b", name: "上肢 B", kind: "upper", exerciseIds: ["overhead-press", "incline-dumbbell-press", "seated-cable-row", "face-pull", "triceps-pushdown", "hammer-curl"] };
const LOWER_B: TemplateDay = { id: "lower-b", name: "下肢 B", kind: "lower", exerciseIds: ["deadlift", "goblet-squat", "leg-extension", "seated-leg-curl", "seated-calf-raise", "hanging-knee-raise"] };

const PUSH_A: TemplateDay = { id: "push-a", name: "推 A", kind: "push", exerciseIds: ["bench-press", "overhead-press", "incline-dumbbell-press", "lateral-raise", "triceps-pushdown"] };
const PULL_A: TemplateDay = { id: "pull-a", name: "拉 A", kind: "pull", exerciseIds: ["lat-pulldown", "barbell-row", "face-pull", "dumbbell-curl", "hanging-knee-raise"] };
const LEGS_A: TemplateDay = { id: "legs-a", name: "腿 A", kind: "legs", exerciseIds: ["squat", "romanian-deadlift", "leg-press", "lying-leg-curl", "standing-calf-raise"] };
const PUSH_B: TemplateDay = { id: "push-b", name: "推 B", kind: "push", exerciseIds: ["incline-bench-press", "dumbbell-shoulder-press", "machine-chest-press", "cable-lateral-raise", "overhead-triceps-extension"] };
const PULL_B: TemplateDay = { id: "pull-b", name: "拉 B", kind: "pull", exerciseIds: ["seated-cable-row", "dumbbell-row", "straight-arm-pulldown", "reverse-pec-deck", "hammer-curl"] };
const LEGS_B: TemplateDay = { id: "legs-b", name: "腿 B", kind: "legs", exerciseIds: ["deadlift", "hack-squat", "walking-lunge", "seated-leg-curl", "seated-calf-raise", "cable-crunch"] };

const TEMPLATES: Record<number, Template> = {
  2: { id: "full-body-2", name: "全身训练 · 每周 2 练", days: [FULL_A, FULL_B] },
  3: { id: "full-body-3", name: "全身训练 · 每周 3 练", days: [FULL_A, FULL_B, FULL_C] },
  4: { id: "upper-lower-4", name: "上下肢分化 · 每周 4 练", days: [UPPER_A, LOWER_A, UPPER_B, LOWER_B] },
  5: { id: "ppl-5", name: "推拉腿 · 每周 5 练", days: [PUSH_A, PULL_A, LEGS_A, PUSH_B, PULL_B] },
  6: { id: "ppl-6", name: "推拉腿 · 每周 6 练", days: [PUSH_A, PULL_A, LEGS_A, PUSH_B, PULL_B, LEGS_B] },
};

const loadsLegs = (kind: Kind) => kind === "full" || kind === "lower" || kind === "legs";
const mondayFirst = (w: Weekday) => (w + 6) % 7;
const nextWeekday = (w: Weekday) => ((w + 1) % 7) as Weekday;

/** The standard beginner prescription for a lift: compound 3 × 6–10 with 150 s rest, isolation 3 × 10–15 with 75 s. Throws for an unknown lift. */
export function planItemFor(exerciseId: string): PlanItem {
  exercise(exerciseId);
  return COMPOUND_IDS.has(exerciseId)
    ? { exerciseId, sets: 3, repMin: 6, repMax: 10, restSec: 150 }
    : { exerciseId, sets: 3, repMin: 10, repMax: 15, restSec: 75 };
}

function permutations(n: number): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  for (const rest of permutations(n - 1)) {
    for (let i = 0; i <= rest.length; i++) out.push([...rest.slice(0, i), n - 1, ...rest.slice(i)]);
  }
  return out;
}

/**
 * Assigns template days to the training weekdays. Cost, most important first:
 * leg days on or the day before a leg-heavy sport; the same kind of day on consecutive calendar days;
 * moving away from the template's own order.
 */
function schedule(template: Template, weekdays: Weekday[], sportDays: Set<Weekday>): TemplateDay[] {
  const trainSet = new Set(weekdays);
  const canonical = template.days;
  let best: { cost: number; days: TemplateDay[] } | undefined;
  for (const perm of permutations(canonical.length)) {
    const days = perm.map((i) => canonical[i]);
    let conflicts = 0;
    let sameKindAdjacent = 0;
    let kindMoves = 0;
    let dayMoves = 0;
    days.forEach((day, i) => {
      const w = weekdays[i];
      if (loadsLegs(day.kind) && (sportDays.has(w) || sportDays.has(nextWeekday(w)))) conflicts++;
      const next = nextWeekday(w);
      if (trainSet.has(next) && days[weekdays.indexOf(next)].kind === day.kind) sameKindAdjacent++;
      if (day.kind !== canonical[i].kind) kindMoves++;
      if (day.id !== canonical[i].id) dayMoves++;
    });
    const cost = conflicts * 10000 + sameKindAdjacent * 100 + kindMoves * 10 + dayMoves;
    if (!best || cost < best.cost) best = { cost, days };
  }
  if (!best) throw new Error("No schedule found");
  return best.days;
}

export function buildPlan(profile: Profile, now: number): Omit<Plan, "id"> {
  const weekdays = [...profile.trainDays].sort((a, b) => mondayFirst(a) - mondayFirst(b));
  if (new Set(weekdays).size !== weekdays.length) throw new Error(`Duplicate training days: ${profile.trainDays.join(",")}`);
  const template = TEMPLATES[weekdays.length];
  if (!template) throw new Error(`Unsupported number of training days: ${weekdays.length} (expected 2–6)`);

  const sportDays = new Set<Weekday>();
  for (const s of profile.sports) if (LEG_SPORTS.has(s.kind)) for (const w of s.weekdays) sportDays.add(w);

  const days: PlanDay[] = schedule(template, weekdays, sportDays).map((d, i) => ({
    id: d.id,
    name: d.name,
    weekday: weekdays[i],
    items: d.exerciseIds.map(planItemFor),
  }));
  return { name: template.name, templateId: template.id, startedAt: now, days, active: 1 };
}
