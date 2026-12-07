import type { Day, Weekday } from "./types";

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const WEEKDAY_NAMES: string[] = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar day of a Date. */
export function toDay(d: Date): Day {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today(): Day {
  return toDay(new Date());
}

/** Local midnight of a day. Throws on anything that is not a real "YYYY-MM-DD" date. */
export function fromDay(day: Day): Date {
  const m = DAY_RE.exec(day);
  if (!m) throw new Error(`Invalid day "${day}", expected YYYY-MM-DD`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) {
    throw new Error(`Invalid day "${day}"`);
  }
  return date;
}

export function addDays(day: Day, n: number): Day {
  const d = fromDay(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
}

export function weekdayOf(day: Day): Weekday {
  return fromDay(day).getDay() as Weekday;
}

/** The Monday of the week containing the day. */
export function weekStart(day: Day): Day {
  return addDays(day, -((weekdayOf(day) + 6) % 7));
}
