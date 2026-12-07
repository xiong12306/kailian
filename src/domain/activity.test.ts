import { describe, expect, it } from "vitest";
import { activityKcal } from "./activity";

describe("activityKcal", () => {
  it("uses MET × kg × hours", () => {
    expect(activityKcal("basketball", 60, "moderate", 75)).toBe(600);
    expect(activityKcal("basketball", 60, "easy", 75)).toBe(450);
    expect(activityKcal("basketball", 30, "hard", 80)).toBe(400);
    expect(activityKcal("badminton", 60, "easy", 70)).toBe(315);
    expect(activityKcal("badminton", 60, "hard", 70)).toBe(490);
  });

  it("covers every kind and intensity with rising values", () => {
    for (const kind of ["basketball", "badminton", "running", "hiking", "swimming", "cycling", "other"] as const) {
      const e = activityKcal(kind, 60, "easy", 70);
      const m = activityKcal(kind, 60, "moderate", 70);
      const h = activityKcal(kind, 60, "hard", 70);
      expect(e).toBeGreaterThan(0);
      expect(m).toBeGreaterThan(e);
      expect(h).toBeGreaterThan(m);
    }
  });

  it("rejects bad input", () => {
    expect(() => activityKcal("running", -5, "easy", 70)).toThrow();
    expect(() => activityKcal("running", 30, "easy", 0)).toThrow();
  });
});
