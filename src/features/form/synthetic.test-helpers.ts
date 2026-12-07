// Builds synthetic side-view pose sequences from joint angles, for tests. Not used by the app.

import type { Landmark, PoseFrame } from "./angles";

/** A body posture, all angles in degrees. The lifter faces +x. */
export interface Posture {
  /** Shin tilt from vertical, knee forward of the ankle when positive. */
  shin: number;
  /** Thigh from vertical: 0 = hip right above the knee, 90 = thigh horizontal, >90 = hip below the knee. */
  thigh: number;
  /** Trunk from vertical, positive = leaning forward, negative = leaning back. */
  trunk: number;
  /** Upper arm direction: 0 = hanging down, 90 = pointing forward, 180 = straight up. */
  upperArm: number;
  /** Forearm direction, same convention. */
  forearm: number;
}

const L = { shin: 0.18, thigh: 0.18, trunk: 0.22, upperArm: 0.13, forearm: 0.12 };
const rad = (d: number) => (d * Math.PI) / 180;

/** The 33 landmarks of one posture: the right side clearly visible, the left side behind it and poorly visible. */
export function landmarks(p: Posture, visibility = 0.95): Landmark[] {
  const ankle = { x: 0.5, y: 0.95 };
  const knee = { x: ankle.x + L.shin * Math.sin(rad(p.shin)), y: ankle.y - L.shin * Math.cos(rad(p.shin)) };
  const hip = { x: knee.x - L.thigh * Math.sin(rad(p.thigh)), y: knee.y - L.thigh * Math.cos(rad(p.thigh)) };
  const shoulder = { x: hip.x + L.trunk * Math.sin(rad(p.trunk)), y: hip.y - L.trunk * Math.cos(rad(p.trunk)) };
  const elbow = { x: shoulder.x + L.upperArm * Math.sin(rad(p.upperArm)), y: shoulder.y + L.upperArm * Math.cos(rad(p.upperArm)) };
  const wrist = { x: elbow.x + L.forearm * Math.sin(rad(p.forearm)), y: elbow.y + L.forearm * Math.cos(rad(p.forearm)) };
  const head = { x: shoulder.x + 0.02, y: shoulder.y - 0.09 };
  const nose = { x: head.x + 0.03, y: head.y };
  const heel = { x: ankle.x - 0.03, y: ankle.y + 0.02 };
  const toe = { x: ankle.x + 0.07, y: ankle.y + 0.03 };

  const lm: Landmark[] = Array.from({ length: 33 }, () => ({ ...head, visibility }));
  const set = (i: number, pt: { x: number; y: number }, v: number) => (lm[i] = { x: pt.x, y: pt.y, visibility: v });
  set(0, nose, visibility);
  const pairs: [number, { x: number; y: number }][] = [
    [7, head], [11, shoulder], [13, elbow], [15, wrist], [23, hip], [25, knee], [27, ankle], [29, heel], [31, toe],
  ];
  for (const [left, pt] of pairs) {
    set(left + 1, pt, visibility); // right side, facing the camera
    set(left, { x: pt.x - 0.01, y: pt.y }, visibility * 0.35); // left side, hidden behind
  }
  return lm;
}

/** Keyframes: [seconds from previous keyframe, posture]. The first keyframe's time is ignored. */
export type Keyframes = [number, Posture][];

/** Linearly interpolates keyframes into frames at `fps`. */
export function clip(keys: Keyframes, fps = 15): PoseFrame[] {
  const times: number[] = [];
  let t = 0;
  keys.forEach(([dt], i) => {
    if (i > 0) t += dt;
    times.push(t);
  });
  const frames: PoseFrame[] = [];
  for (let i = 0; i <= Math.round(t * fps); i++) {
    const now = i / fps;
    let k = 0;
    while (k < keys.length - 2 && times[k + 1] < now) k++;
    const span = times[k + 1] - times[k];
    const f = span === 0 ? 1 : Math.min(1, Math.max(0, (now - times[k]) / span));
    const a = keys[k][1];
    const b = keys[k + 1][1];
    const mix = {} as Posture;
    for (const key of Object.keys(a) as (keyof Posture)[]) mix[key] = a[key] + (b[key] - a[key]) * f;
    frames.push({ t: now, landmarks: landmarks(mix) });
  }
  return frames;
}

/** Repeats a rep's keyframes `n` times after a starting posture, holding `hold` seconds at each end. */
export function repeat(start: Posture, rep: Keyframes, n: number, hold = 0.6): Keyframes {
  const keys: Keyframes = [[0, start], [hold, start]];
  for (let i = 0; i < n; i++) keys.push(...rep);
  keys.push([hold, start]);
  return keys;
}
