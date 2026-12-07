import { describe, expect, it } from "vitest";
import { addDays, fromDay, toDay, today, weekStart, weekdayOf, WEEKDAY_NAMES } from "./dates";

describe("dates", () => {
  it("formats local dates as YYYY-MM-DD", () => {
    expect(toDay(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(today()).toBe(toDay(new Date()));
  });

  it("round-trips through fromDay", () => {
    const d = fromDay("2026-12-09");
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 11, 9]);
    expect(toDay(d)).toBe("2026-12-09");
  });

  it("rejects malformed days", () => {
    expect(() => fromDay("2026-1-5")).toThrow();
    expect(() => fromDay("2026-02-30")).toThrow();
  });

  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("starts the week on Monday", () => {
    expect(weekStart("2026-12-09")).toBe("2026-12-07");
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
  });

  it("gives weekday numbers and names", () => {
    expect(weekdayOf("2026-12-07")).toBe(1);
    expect(weekdayOf("2026-12-13")).toBe(0);
    expect(WEEKDAY_NAMES).toEqual(["周日", "周一", "周二", "周三", "周四", "周五", "周六"]);
  });
});
