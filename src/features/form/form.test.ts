import { describe, expect, it } from "vitest";
import { angle, bodyAngles, facingOf, pickSide, type PoseFrame } from "./angles";
import { countReps, fillGaps, smooth } from "./reps";
import { analyse } from "./rules";
import { clip, landmarks, repeat, type Posture } from "./synthetic.test-helpers";

const STAND: Posture = { shin: 0, thigh: 0, trunk: 5, upperArm: 0, forearm: 0 };

describe("angles", () => {
  it("measures three-point angles in degrees", () => {
    expect(angle({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90);
    expect(angle({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(180);
    expect(angle({ x: 1, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(45);
  });

  it("picks the visible side and the facing direction", () => {
    const frames: PoseFrame[] = [{ t: 0, landmarks: landmarks(STAND) }];
    expect(pickSide(frames)).toBe("right");
    expect(facingOf(frames, "right")).toBe(1);
  });

  it("reads knee, hip, elbow, lean and depth from a posture", () => {
    const a = bodyAngles(landmarks({ shin: 30, thigh: 90, trunk: 40, upperArm: 90, forearm: 90 }), "right", 1, 1);
    expect(a.knee).toBeCloseTo(60, 0); // shin 30° forward, thigh horizontal
    expect(a.lean).toBeCloseTo(40, 0);
    expect(a.elbow).toBeCloseTo(180, 0);
    expect(a.depth).toBeCloseTo(0, 2); // hip level with the knee
    const back = bodyAngles(landmarks({ ...STAND, trunk: -20 }), "right", 1, 1);
    expect(back.lean).toBeCloseTo(-20, 0);
  });

  it("corrects for the video aspect ratio", () => {
    // A 45° line in a 2:1 frame has normalized dx half its dy.
    const lm = landmarks(STAND);
    lm[24] = { x: 0.5, y: 0.6, visibility: 1 }; // hip
    lm[12] = { x: 0.45, y: 0.5, visibility: 1 }; // shoulder: dx = 0.05 normalized = 0.1 in height units
    expect(Math.abs(bodyAngles(lm, "right", 1, 2).lean)).toBeCloseTo(45, 0);
  });
});

describe("reps", () => {
  it("smooths and fills gaps", () => {
    expect(smooth([0, 3, 0], 3)).toEqual([1.5, 1, 1.5]);
    expect(fillGaps([NaN, 1, NaN, 3, NaN])).toEqual([1, 1, 2, 3, 3]);
    expect(() => fillGaps([NaN])).toThrow();
  });

  it("counts down-and-up reps and ignores small wiggles", () => {
    const wave = (n: number, depth: number) =>
      Array.from({ length: n * 30 + 10 }, (_, i) => (i < 5 || i >= n * 30 + 5 ? 175 : 175 - depth * (0.5 - 0.5 * Math.cos(((i - 5) / 30) * 2 * Math.PI))));
    const reps = countReps(wave(3, 90), { direction: "down", minRange: 35 });
    expect(reps).toHaveLength(3);
    for (const r of reps) expect(r.start).toBeLessThan(r.bottom);
    expect(countReps(wave(3, 20), { direction: "down", minRange: 35 })).toHaveLength(0);
    const noisy = wave(2, 90).map((v, i) => v + (i % 2 ? 4 : -4));
    expect(countReps(noisy, { direction: "down", minRange: 35 })).toHaveLength(2);
  });

  it("counts up-and-down reps", () => {
    const s = [60, 60, 60, 100, 140, 175, 175, 140, 100, 60, 60, 100, 175, 175, 100, 60, 60];
    expect(countReps(s, { direction: "up", minRange: 40, smooth: 1, minFrames: 3 })).toHaveLength(2);
    const open = [...s, 100, 175, 175];
    expect(countReps(open, { direction: "up", minRange: 40, smooth: 1, minFrames: 3 })).toHaveLength(2);
    expect(countReps(open, { direction: "up", minRange: 40, smooth: 1, minFrames: 3, openEnd: true })).toHaveLength(3);
  });
});

// ---- whole-lift scenarios ----

const findingTitles = (r: { findings: { level: string; title: string }[] }) => r.findings.map((f) => `${f.level}:${f.title}`);

describe("squat", () => {
  const squat = (bottom: Partial<Posture>, n = 3) =>
    clip(repeat(STAND, [[1.2, { ...STAND, ...bottom }], [1.0, STAND], [0.4, STAND]], n));

  it("a good deep squat", () => {
    const r = analyse("squat", squat({ shin: 30, thigh: 100, trunk: 40 }), 1);
    expect(r.reps).toBe(3);
    expect(findingTitles(r)).toContain("good:深度够了");
    expect(findingTitles(r)).toContain("good:上身角度稳定");
    expect(r.findings.some((f) => f.level === "warn")).toBe(false);
  });

  it("a shallow squat", () => {
    const r = analyse("squat", squat({ shin: 20, thigh: 55, trunk: 30 }), 1);
    expect(r.reps).toBe(3);
    expect(findingTitles(r)).toContain("warn:蹲得偏浅");
  });

  it("an excessive forward lean", () => {
    const r = analyse("squat", squat({ shin: 25, thigh: 100, trunk: 70 }), 1);
    expect(r.reps).toBe(3);
    expect(findingTitles(r)).toContain("warn:上身前倾很多");
    expect(findingTitles(r)).toContain("good:深度够了");
  });

  it("inconsistent depth", () => {
    const keys = repeat(STAND, [], 0);
    keys.splice(2, 0,
      [1.2, { ...STAND, shin: 30, thigh: 105, trunk: 40 }], [1.0, STAND], [0.4, STAND],
      [1.2, { ...STAND, shin: 20, thigh: 65, trunk: 30 }], [1.0, STAND], [0.4, STAND],
    );
    const r = analyse("squat", clip(keys), 1);
    expect(r.reps).toBe(2);
    expect(findingTitles(r)).toContain("note:每次深度不一样");
  });

  it("standing still is less than one rep", () => {
    const r = analyse("squat", clip([[0, STAND], [3, STAND]]), 1);
    expect(r.reps).toBe(0);
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0].level).toBe("note");
    expect(r.findings[0].title).toBe("没有识别到一次完整的动作");
  });

  it("a person mostly out of frame", () => {
    const frames = squat({ shin: 30, thigh: 100, trunk: 40 }).map((f, i) => (i % 3 === 0 ? f : { ...f, landmarks: null }));
    const r = analyse("squat", frames, 1);
    expect(r.reps).toBe(0);
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0].level).toBe("note");
    expect(r.findings[0].title).toBe("大部分时间看不清身体");
  });

  it("low visibility counts as not seen", () => {
    const frames = squat({ shin: 30, thigh: 100, trunk: 40 }).map((f) => ({
      ...f,
      landmarks: f.landmarks!.map((l) => ({ ...l, visibility: 0.3 })),
    }));
    expect(analyse("squat", frames, 1).findings[0].title).toBe("大部分时间看不清身体");
  });

  it("rejects lifts it cannot check", () => {
    expect(() => analyse("bench-press", [], 1)).toThrow();
  });
});

describe("deadlift", () => {
  const SETUP: Posture = { shin: 15, thigh: 70, trunk: 60, upperArm: 0, forearm: 0 };
  const TOP: Posture = { shin: 0, thigh: 0, trunk: 0, upperArm: 0, forearm: 0 };
  const deadlift = (pull: [number, Posture][]) =>
    clip(repeat(SETUP, [...pull, [0.5, TOP], [1.2, SETUP], [0.5, SETUP]], 3));

  it("a good deadlift: hips and shoulders rise together, full lockout", () => {
    const r = analyse("deadlift", deadlift([[0.6, { ...SETUP, shin: 0, thigh: 35 }], [0.6, TOP]]), 1);
    expect(r.reps).toBe(3);
    expect(findingTitles(r)).toEqual(expect.arrayContaining(["good:起始姿势合适", "good:离地时背角稳定", "good:锁定完整"]));
  });

  it("a clip that ends at lockout still counts the last pull", () => {
    const keys = repeat(SETUP, [[1.2, TOP], [0.5, TOP], [1.2, SETUP], [0.5, SETUP]], 1);
    keys.push([1.2, TOP], [0.5, TOP]);
    expect(analyse("deadlift", clip(keys), 1).reps).toBe(2);
  });

  it("hips rise first", () => {
    const r = analyse("deadlift", deadlift([[0.4, { ...SETUP, shin: 0, thigh: 25, trunk: 85 }], [0.8, TOP]]), 1);
    expect(r.reps).toBe(3);
    expect(findingTitles(r)).toContain("warn:髋先起来了");
  });

  it("starting with straight legs and stopping short of lockout", () => {
    const high: Posture = { shin: 0, thigh: 15, trunk: 80, upperArm: 0, forearm: 0 };
    const soft: Posture = { shin: 0, thigh: 5, trunk: 35, upperArm: 0, forearm: 0 };
    const r = analyse("deadlift", clip(repeat(high, [[1.0, soft], [0.5, soft], [1.0, high], [0.5, high]], 2)), 1);
    expect(r.reps).toBe(2);
    expect(findingTitles(r)).toContain("warn:起始时髋位太高");
    expect(findingTitles(r)).toContain("warn:顶端没有完全站直");
  });
});

describe("overhead press", () => {
  const RACK: Posture = { shin: 0, thigh: 0, trunk: 0, upperArm: 30, forearm: 170 };
  const press = (top: Posture) => clip(repeat(RACK, [[1.0, top], [0.4, top], [1.0, RACK], [0.4, RACK]], 4));

  it("a full lockout with a steady trunk", () => {
    const r = analyse("overhead-press", press({ ...RACK, upperArm: 178, forearm: 180 }), 1);
    expect(r.reps).toBe(4);
    expect(findingTitles(r)).toEqual(expect.arrayContaining(["good:推到顶了", "good:身体稳定"]));
  });

  it("an incomplete lockout", () => {
    const r = analyse("overhead-press", press({ ...RACK, upperArm: 160, forearm: 200 }), 1);
    expect(r.reps).toBe(4);
    expect(findingTitles(r)).toContain("warn:手臂没有推直");
  });

  it("hands leaving the top of the frame are not judged from guesses", () => {
    const frames = press({ ...RACK, upperArm: 178, forearm: 180 }).map((f) => ({
      ...f,
      landmarks: f.landmarks!.map((l) => ({ ...l, y: l.y - 0.2 })),
    }));
    const r = analyse("overhead-press", frames, 1);
    expect(r.reps).toBe(4);
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]).toMatchObject({ level: "note", title: "最高点没拍清楚" });
  });

  it("leaning far back", () => {
    const r = analyse("overhead-press", press({ ...RACK, trunk: -28, upperArm: 178, forearm: 180 }), 1);
    expect(findingTitles(r)).toContain("warn:上身后仰过多");
  });
});
