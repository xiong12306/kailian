// Geometry on pose landmarks. Pure: no MediaPipe, no DOM, so it can be tested with synthetic poses.

/** One body landmark in normalized image coordinates (0..1, y grows downward), as MediaPipe gives it. */
export interface Landmark {
  x: number;
  y: number;
  /** 0..1, how sure the model is that this point is visible. */
  visibility: number;
}

/**
 * One analysed video frame.
 * `t` is the video time in seconds; `landmarks` holds the 33 MediaPipe pose landmarks, or null when no person was found.
 */
export interface PoseFrame {
  t: number;
  landmarks: Landmark[] | null;
}

export interface Point {
  x: number;
  y: number;
}

export type Side = "left" | "right";

/** MediaPipe pose landmark indices used here. */
export const LM = {
  nose: 0,
  ear: { left: 7, right: 8 },
  shoulder: { left: 11, right: 12 },
  elbow: { left: 13, right: 14 },
  wrist: { left: 15, right: 16 },
  hip: { left: 23, right: 24 },
  knee: { left: 25, right: 26 },
  ankle: { left: 27, right: 28 },
  heel: { left: 29, right: 30 },
  foot: { left: 31, right: 32 },
} as const;

export type Joint = "shoulder" | "elbow" | "wrist" | "hip" | "knee" | "ankle";

const SIDE_JOINTS: Joint[] = ["shoulder", "elbow", "wrist", "hip", "knee", "ankle"];

/** The angle ABC at b, in degrees (0..180). */
export function angle(a: Point, b: Point, c: Point): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const n = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (n === 0) return NaN;
  const cos = Math.min(1, Math.max(-1, (v1x * v2x + v1y * v2y) / n));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** The side of the body that faces the camera: the one whose limbs were more visible over the whole clip. */
export function pickSide(frames: PoseFrame[]): Side {
  let left = 0;
  let right = 0;
  for (const f of frames) {
    if (!f.landmarks) continue;
    for (const j of SIDE_JOINTS) {
      left += f.landmarks[LM[j].left].visibility;
      right += f.landmarks[LM[j].right].visibility;
    }
  }
  return left > right ? "left" : "right";
}

/**
 * Which way the lifter faces in the image: +1 toward larger x, -1 toward smaller x.
 * Votes with the foot (heel → toe) and the head (ear → nose) over the whole clip.
 */
export function facingOf(frames: PoseFrame[], side: Side): 1 | -1 {
  let vote = 0;
  for (const f of frames) {
    const lm = f.landmarks;
    if (!lm) continue;
    const heel = lm[LM.heel[side]];
    const toe = lm[LM.foot[side]];
    const ear = lm[LM.ear[side]];
    const nose = lm[LM.nose];
    vote += (toe.x - heel.x) * Math.min(heel.visibility, toe.visibility);
    vote += (nose.x - ear.x) * Math.min(ear.visibility, nose.visibility);
  }
  return vote < 0 ? -1 : 1;
}

/** Measurements of one frame, all from the chosen side. */
export interface BodyAngles {
  /** Hip–knee–ankle, degrees; ~175 standing straight. */
  knee: number;
  /** Shoulder–hip–knee, degrees; ~175 standing straight. */
  hip: number;
  /** Shoulder–elbow–wrist, degrees; ~175 arm straight. */
  elbow: number;
  /** Trunk (hip → shoulder) against vertical, degrees. Positive = leaning forward (the way the lifter faces), negative = leaning back. */
  lean: number;
  /** (hipY − kneeY) / thigh length. ≥ 0 means the hip is at or below the knee. */
  depth: number;
  /** Hip height in the image, normalized like y (smaller = higher). */
  hipY: number;
  shoulderY: number;
}

/** Whether every listed joint on this side is confidently seen and inside the picture. */
export function jointsVisible(lm: Landmark[], side: Side, joints: Joint[], minVisibility = 0.5): boolean {
  return joints.every((j) => {
    const p = lm[LM[j][side]];
    return p.visibility >= minVisibility && p.x >= -0.02 && p.x <= 1.02 && p.y >= -0.02 && p.y <= 1.02;
  });
}

/**
 * Angles of one frame. `aspect` is video width / height: normalized x and y have different units
 * unless x is scaled by it, and angles would come out wrong on non-square video.
 */
export function bodyAngles(lm: Landmark[], side: Side, facing: 1 | -1, aspect: number): BodyAngles {
  const p = (i: number): Point => ({ x: lm[i].x * aspect, y: lm[i].y });
  const shoulder = p(LM.shoulder[side]);
  const elbow = p(LM.elbow[side]);
  const wrist = p(LM.wrist[side]);
  const hip = p(LM.hip[side]);
  const knee = p(LM.knee[side]);
  const ankle = p(LM.ankle[side]);
  const thigh = Math.hypot(hip.x - knee.x, hip.y - knee.y);
  return {
    knee: angle(hip, knee, ankle),
    hip: angle(shoulder, hip, knee),
    elbow: angle(shoulder, elbow, wrist),
    lean: (Math.atan2((shoulder.x - hip.x) * facing, hip.y - shoulder.y) * 180) / Math.PI,
    depth: thigh === 0 ? NaN : (hip.y - knee.y) / thigh,
    hipY: hip.y,
    shoulderY: shoulder.y,
  };
}
