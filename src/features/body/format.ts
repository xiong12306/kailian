import { fromDay } from "../../domain/dates";
import type { Day } from "../../domain/types";

/** One decimal at most, no trailing zeros: 74.60 → "74.6", 75 → "75". */
export function fmt1(n: number): string {
  return String(Number(n.toFixed(1)));
}

/** A change with its sign: +0.4, -1.2, 0. */
export function signed1(n: number): string {
  const s = fmt1(n);
  if (s === "0" || s === "-0") return "0";
  return n > 0 ? `+${s}` : s;
}

/** "12月7日" */
export function shortDay(day: Day): string {
  const d = fromDay(day);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
