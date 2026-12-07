import type { Equipment, Exercise, Muscle } from "../../domain/types";

export const MUSCLE_NAMES: Record<Muscle, string> = {
  chest: "胸",
  back: "背",
  shoulders: "肩",
  biceps: "肱二头",
  triceps: "肱三头",
  quads: "股四头",
  hamstrings: "腘绳肌",
  glutes: "臀",
  calves: "小腿",
  core: "核心",
};

export const EQUIPMENT_NAMES: Record<Equipment, string> = {
  barbell: "杠铃",
  dumbbell: "哑铃",
  machine: "器械",
  cable: "绳索",
  bodyweight: "自重",
};

/** "主练 胸 · 也练到 肱三头、肩 · 杠铃" */
export function muscleLine(ex: Exercise): string {
  const parts = [`主练${MUSCLE_NAMES[ex.primary]}`];
  if (ex.secondary.length) parts.push(`也练到${ex.secondary.map((m) => MUSCLE_NAMES[m]).join("、")}`);
  parts.push(EQUIPMENT_NAMES[ex.equipment]);
  return parts.join(" · ");
}
