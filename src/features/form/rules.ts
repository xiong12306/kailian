// Form rules for the three side-filmed lifts. Pure: takes pose frames, returns a rep count and findings.
// Thresholds are deliberately conservative: one camera from the side gives noisy angles, so only clear cases are flagged.

import type { Finding } from "../../domain/types";
import { bodyAngles, facingOf, jointsVisible, pickSide, type BodyAngles, type Joint, type PoseFrame } from "./angles";
import { countReps, fillGaps, smooth, type Rep } from "./reps";

export type FormExerciseId = "squat" | "deadlift" | "overhead-press";
export const FORM_EXERCISES: FormExerciseId[] = ["squat", "deadlift", "overhead-press"];

export function isFormExercise(id: string): id is FormExerciseId {
  return (FORM_EXERCISES as string[]).includes(id);
}

export interface Analysis {
  reps: number;
  findings: Finding[];
}

/** All thresholds in one place, so the report and the tests can refer to them. */
export const THRESHOLDS = {
  /** A frame counts when these joints of the near side have visibility ≥ this. */
  minVisibility: 0.5,
  /** Fewer usable frames than this share of the clip (or than minUsableFrames) → "can't see you well enough". */
  minUsableShare: 0.4,
  minUsableFrames: 15,
  squat: {
    /** Knee-angle swing that counts as a rep, degrees. */
    repRange: 35,
    /** Depth = (hipY − kneeY) / thigh at the lowest point. ≥ good → hip at or below knee. */
    depthGood: -0.05,
    /** Below this the hip is clearly above the knee (roughly a quarter to half squat). */
    depthShallow: -0.25,
    /** Trunk lean from vertical at the bottom, degrees. */
    leanGood: 50,
    leanWarn: 60,
    /** Spread of the lowest knee angle across reps that counts as inconsistent, degrees. */
    depthSpread: 20,
  },
  deadlift: {
    /** Hip-angle swing that counts as a rep, degrees. */
    repRange: 40,
    /** Knee angle at the start above this = legs nearly straight, hips too high. */
    startKneeHigh: 155,
    /** Depth at the start at or above this = hip nearly level with the knee, hips too low. */
    startDepthLow: -0.1,
    /** Extra forward lean while the hips make the first half of their rise, degrees. */
    hipsFirstGood: 8,
    hipsFirstWarn: 15,
    /** Hip angle at the top, degrees. */
    lockoutGood: 165,
    lockoutWarn: 155,
    /** Leaning back at the top beyond this, degrees. */
    leanBackNote: 15,
  },
  press: {
    /** Elbow-angle swing that counts as a rep, degrees. */
    repRange: 45,
    /** Elbow angle at the top, degrees. */
    lockoutGood: 165,
    lockoutWarn: 155,
    /** Backward lean of the trunk during the press, degrees. */
    leanGood: 10,
    leanWarn: 20,
  },
} as const;

const REQUIRED: Record<FormExerciseId, Joint[]> = {
  squat: ["shoulder", "hip", "knee", "ankle"],
  deadlift: ["shoulder", "hip", "knee", "ankle"],
  "overhead-press": ["shoulder", "elbow", "wrist", "hip", "knee"],
};

const FILMING_TIP = "把手机放在身体正侧面、腰部高度，离你两到三米，从头到脚都在画面里，光线亮一些，再拍一次。";

type Series = Record<keyof BodyAngles, number[]>;

/**
 * Analyses one clip. `aspect` is the video's width / height (landmark x and y are normalized separately).
 * Always returns a result; a clip that can't be judged gets a single `note` saying why and how to film it.
 */
export function analyse(exerciseId: string, frames: PoseFrame[], aspect: number): Analysis {
  if (!isFormExercise(exerciseId)) throw new Error(`动作检查不支持这个动作：${exerciseId}`);
  if (!(aspect > 0)) throw new Error(`视频宽高比不对：${aspect}`);

  const side = pickSide(frames);
  const facing = facingOf(frames, side);
  const measured = frames.map((f) =>
    f.landmarks && jointsVisible(f.landmarks, side, REQUIRED[exerciseId], THRESHOLDS.minVisibility)
      ? bodyAngles(f.landmarks, side, facing, aspect)
      : null,
  );
  const usable = measured.filter((m) => m !== null).length;
  if (usable < THRESHOLDS.minUsableFrames || usable < frames.length * THRESHOLDS.minUsableShare) {
    const share = frames.length === 0 ? 0 : Math.round((usable / frames.length) * 100);
    return {
      reps: 0,
      findings: [
        {
          level: "note",
          title: "大部分时间看不清身体",
          detail: `只有约 ${share}% 的画面能看清${exerciseId === "overhead-press" ? "肩、肘、手腕和髋膝" : "肩、髋、膝和脚踝"}，没法判断动作。${FILMING_TIP}`,
        },
      ],
    };
  }

  const keys = Object.keys(measured.find((m) => m !== null)!) as (keyof BodyAngles)[];
  const s = {} as Series;
  for (const k of keys) s[k] = smooth(fillGaps(measured.map((m) => (m ? m[k] : NaN))), 5);

  const reps =
    exerciseId === "squat"
      ? countReps(s.knee, { direction: "down", minRange: THRESHOLDS.squat.repRange, smooth: 1 })
      : exerciseId === "deadlift"
        ? countReps(s.hip, { direction: "up", minRange: THRESHOLDS.deadlift.repRange, smooth: 1, openEnd: true })
        : countReps(s.elbow, { direction: "up", minRange: THRESHOLDS.press.repRange, smooth: 1, openEnd: true });

  if (reps.length === 0) {
    return {
      reps: 0,
      findings: [
        {
          level: "note",
          title: "没有识别到一次完整的动作",
          detail: `视频里没有找到从开始到结束的完整一次。请拍至少一次完整的动作，前后各留一两秒站着不动。${FILMING_TIP}`,
        },
      ],
    };
  }

  // Most reps were partly out of sight (often the turning point): judging them from interpolated values would mislead.
  const unseen = reps.filter((r) => {
    const window = measured.slice(r.start, r.end + 1);
    return window.filter((m) => m === null).length > window.length * 0.2;
  }).length;
  if (unseen > reps.length / 2) {
    const where = exerciseId === "squat" ? "最低点" : "最高点";
    return {
      reps: reps.length,
      findings: [
        {
          level: "note",
          title: `${where}没拍清楚`,
          detail: `数到 ${reps.length} 次，但其中 ${unseen} 次到${where}时身体有一部分出了画面或被挡住，没法判断动作。${exerciseId === "overhead-press" ? "往后退一点，让举过头顶的手和杠也在画面里。" : ""}${FILMING_TIP}`,
        },
      ],
    };
  }

  const findings =
    exerciseId === "squat" ? squatRules(s, reps) : exerciseId === "deadlift" ? deadliftRules(s, reps) : pressRules(s, reps);
  const order = { warn: 0, note: 1, good: 2 };
  findings.sort((a, b) => order[a.level] - order[b.level]);
  return { reps: reps.length, findings };
}

// ---- helpers ----

const range = (series: number[], r: Rep) => series.slice(r.start, r.end + 1);
const max = (xs: number[]) => Math.max(...xs);
const min = (xs: number[]) => Math.min(...xs);
function median(xs: number[]): number {
  const a = xs.slice().sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
const deg = (x: number) => `${Math.round(x)} 度`;
const ofReps = (n: number, k: number) => (n === 1 ? "这一次" : `${n} 次里有 ${k} 次`);

// ---- squat ----

function squatRules(s: Series, reps: Rep[]): Finding[] {
  const T = THRESHOLDS.squat;
  const out: Finding[] = [];
  const n = reps.length;

  const depths = reps.map((r) => max(range(s.depth, r)));
  const shallow = depths.filter((d) => d < T.depthGood).length;
  const md = median(depths);
  if (shallow === 0) {
    out.push({ level: "good", title: "深度够了", detail: `${n === 1 ? "这一次" : "每一次"}最低点时髋都到了膝盖高度或更低。保持这个深度。` });
  } else if (md < T.depthShallow) {
    out.push({
      level: "warn",
      title: "蹲得偏浅",
      detail: `${ofReps(n, shallow)}最低点时髋明显高于膝盖。试试减轻一点重量，慢慢往下坐到大腿和地面平行；脚距稍宽、脚尖略向外会更容易蹲下去。`,
    });
  } else {
    out.push({
      level: "note",
      title: "差一点到平行",
      detail: `${ofReps(n, shallow)}最低点时髋还略高于膝盖。下蹲时想着把髋往后下方坐，到大腿平行再站起来。`,
    });
  }

  const leans = reps.map((r) => max(range(s.lean, r).map(Math.abs)));
  const ml = median(leans);
  if (ml > T.leanWarn) {
    out.push({
      level: "warn",
      title: "上身前倾很多",
      detail: `最低点时上身和竖直方向大约成 ${deg(ml)}，腰背会承受更多。蹲之前吸气收紧腹部、胸口朝前，先减轻重量练；脚踝紧的话先做脚踝活动。`,
    });
  } else if (ml > T.leanGood) {
    out.push({
      level: "note",
      title: "上身前倾偏多",
      detail: `最低点时上身前倾大约 ${deg(ml)}。如果是低杠位深蹲这还算正常；高杠位的话试试胸口再挺起来一点，膝盖可以多往前一些。`,
    });
  } else {
    out.push({ level: "good", title: "上身角度稳定", detail: `最低点时上身前倾大约 ${deg(ml)}，在正常范围内。` });
  }

  if (n >= 2) {
    const bottoms = reps.map((r) => min(range(s.knee, r)));
    const spread = max(bottoms) - min(bottoms);
    if (spread > T.depthSpread) {
      out.push({
        level: "note",
        title: "每次深度不一样",
        detail: `最深和最浅的一次，膝盖角度差了大约 ${deg(spread)}。每次蹲到同一个深度，重量才好比较；可以在身后放一个箱子或凳子当参照。`,
      });
    }
  }
  return out;
}

// ---- deadlift ----

function deadliftRules(s: Series, reps: Rep[]): Finding[] {
  const T = THRESHOLDS.deadlift;
  const out: Finding[] = [];

  const startKnee = median(reps.map((r) => s.knee[r.start]));
  const startDepth = median(reps.map((r) => s.depth[r.start]));
  if (startKnee > T.startKneeHigh) {
    out.push({
      level: "warn",
      title: "起始时髋位太高",
      detail: `开始拉之前腿几乎是直的（膝盖约 ${deg(startKnee)}），更像直腿硬拉，腰背容易吃力。拉之前先屈膝让小腿贴近杠，臀部下沉到肩和膝之间再发力。`,
    });
  } else if (startDepth >= T.startDepthLow) {
    out.push({
      level: "note",
      title: "起始时髋位偏低",
      detail: "开始时髋已经接近膝盖高度，像在深蹲，起杠时髋常常会先弹起来。试试让髋稍高一点，肩膀在杠的正上方或略靠前。",
    });
  } else {
    out.push({ level: "good", title: "起始姿势合适", detail: "开始拉时髋在肩和膝之间，起始位置合理。" });
  }

  // Hips shooting up: the trunk tips further forward while the hips make the first half of their rise.
  const tipping = median(
    reps.map((r) => {
      const rise = s.hipY[r.start] - min(s.hipY.slice(r.start, r.bottom + 1));
      let i = r.start;
      while (i < r.bottom && s.hipY[r.start] - s.hipY[i] < rise / 2) i++;
      return max(s.lean.slice(r.start, i + 1).map(Math.abs)) - Math.abs(s.lean[r.start]);
    }),
  );
  if (tipping > T.hipsFirstWarn) {
    out.push({
      level: "warn",
      title: "髋先起来了",
      detail: `杠离地的前段，髋升得比肩快，上身又往前倾了大约 ${deg(tipping)}，力量都压到了下背。起杠时想着用腿把地面推开，胸口和髋一起上升；做不到就减轻重量。`,
    });
  } else if (tipping > T.hipsFirstGood) {
    out.push({
      level: "note",
      title: "离地时髋略快",
      detail: `杠离地的前段，上身往前多倾了大约 ${deg(tipping)}。起杠前把背和腿绷紧，让胸口和髋同时上升。`,
    });
  } else {
    out.push({ level: "good", title: "离地时背角稳定", detail: "杠离地的前段，上身角度基本没变，髋和肩一起上升。" });
  }

  const topHip = median(reps.map((r) => max(range(s.hip, r))));
  const topLean = median(reps.map((r) => s.lean[r.bottom]));
  if (topHip < T.lockoutWarn) {
    out.push({
      level: "warn",
      title: "顶端没有完全站直",
      detail: `最高点时髋角约 ${deg(topHip)}，髋没有完全伸展。站起来时夹紧臀部，把髋往前推到身体站直，但不要后仰。`,
    });
  } else if (topHip < T.lockoutGood) {
    out.push({
      level: "note",
      title: "顶端差一点站直",
      detail: `最高点时髋角约 ${deg(topHip)}。到顶时再夹一下臀部，让髋完全伸直。`,
    });
  } else if (topLean < -T.leanBackNote) {
    out.push({
      level: "note",
      title: "锁定时往后仰",
      detail: `最高点时上身向后仰了大约 ${deg(-topLean)}。站直就够了，后仰会挤压腰椎。`,
    });
  } else {
    out.push({ level: "good", title: "锁定完整", detail: "最高点时髋和膝都伸直了，身体站直。" });
  }
  return out;
}

// ---- overhead press ----

function pressRules(s: Series, reps: Rep[]): Finding[] {
  const T = THRESHOLDS.press;
  const out: Finding[] = [];
  const n = reps.length;

  const tops = reps.map((r) => max(range(s.elbow, r)));
  const topElbow = median(tops);
  const bent = tops.filter((x) => x < T.lockoutGood).length;
  if (topElbow < T.lockoutWarn) {
    out.push({
      level: "warn",
      title: "手臂没有推直",
      detail: `${ofReps(n, bent)}到最高点时手肘还弯着（中位约 ${deg(topElbow)}）。把杠推到头顶正上方、手臂伸直再下放；推不直就先减轻重量。`,
    });
  } else if (topElbow < T.lockoutGood) {
    out.push({
      level: "note",
      title: "顶端差一点推直",
      detail: `最高点时手肘约 ${deg(topElbow)}。到顶时再用力把手臂伸直，停一下再下放。`,
    });
  } else {
    out.push({ level: "good", title: "推到顶了", detail: "最高点时手臂完全伸直。" });
  }

  const back = median(reps.map((r) => max(range(s.lean, r).map((x) => -x))));
  if (back > T.leanWarn) {
    out.push({
      level: "warn",
      title: "上身后仰过多",
      detail: `推的时候上身向后仰了大约 ${deg(back)}，腰椎压力会变大。夹紧臀部、收紧腹部，让身体像一块板；推不起来就减轻重量，不要靠后仰借力。`,
    });
  } else if (back > T.leanGood) {
    out.push({
      level: "note",
      title: "上身有些后仰",
      detail: `推的时候上身向后仰了大约 ${deg(back)}。杠经过脸之后把头和胸口往前送，身体回到杠的正下方。`,
    });
  } else {
    out.push({ level: "good", title: "身体稳定", detail: "推举过程中上身基本保持直立。" });
  }
  return out;
}
