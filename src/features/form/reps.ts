// Cutting a joint-angle series into repetitions. Pure.

export interface Rep {
  /** Frame index where the rep starts (the resting position before it). */
  start: number;
  /** Frame index of the turning point: deepest for "down" reps, highest for "up" reps. */
  bottom: number;
  /** Frame index where the rep is back at the resting position. */
  end: number;
}

export interface CountRepsOptions {
  /**
   * "down": the angle falls and comes back (squat knee angle, rest = standing tall).
   * "up": the angle rises and comes back (deadlift hip angle, press elbow angle, rest = bottom position).
   */
  direction: "down" | "up";
  /** Smallest swing, in the series' unit, that counts as a movement; smaller wiggles are noise. */
  minRange: number;
  /** Centered moving-average window in frames applied before cutting. 1 = no smoothing. Default 5. */
  smooth?: number;
  /** Shortest rep in frames, start to end. Default 6. */
  minFrames?: number;
  /**
   * Count a last rep that reaches its turning point but the clip ends before the way back (its `end` is the last frame).
   * Right for lifts whose work is done at the turning point, e.g. a deadlift filmed until lockout.
   */
  openEnd?: boolean;
}

/** Centered moving average; the window shrinks at the ends. */
export function smooth(series: number[], window: number): number[] {
  const half = Math.floor(window / 2);
  return series.map((_, i) => {
    let sum = 0;
    let n = 0;
    for (let k = Math.max(0, i - half); k <= Math.min(series.length - 1, i + half); k++) {
      sum += series[k];
      n++;
    }
    return sum / n;
  });
}

/**
 * Replaces NaN gaps by linear interpolation between their neighbours; leading and trailing gaps take the nearest value.
 * Throws when there is no number at all.
 */
export function fillGaps(series: number[]): number[] {
  const known = series.flatMap((v, i) => (Number.isFinite(v) ? [i] : []));
  if (known.length === 0) throw new Error("fillGaps: the series has no numbers");
  const out = series.slice();
  for (let i = 0; i < known[0]; i++) out[i] = series[known[0]];
  for (let i = known[known.length - 1] + 1; i < series.length; i++) out[i] = series[known[known.length - 1]];
  for (let k = 0; k < known.length - 1; k++) {
    const a = known[k];
    const b = known[k + 1];
    for (let i = a + 1; i < b; i++) out[i] = series[a] + ((series[b] - series[a]) * (i - a)) / (b - a);
  }
  return out;
}

interface Pivot {
  i: number;
  kind: "peak" | "valley";
}

/** Alternating peaks and valleys, each at least `range` away from the previous one (a zigzag with hysteresis). */
function pivots(s: number[], range: number): Pivot[] {
  const out: Pivot[] = [];
  if (s.length === 0) return out;
  let hi = 0;
  let lo = 0;
  let dir: 0 | 1 | -1 = 0;
  for (let i = 1; i < s.length; i++) {
    if (dir === 0) {
      if (s[i] > s[hi]) hi = i;
      if (s[i] < s[lo]) lo = i;
      if (s[hi] - s[lo] >= range) {
        if (hi > lo) {
          out.push({ i: lo, kind: "valley" });
          dir = 1;
        } else {
          out.push({ i: hi, kind: "peak" });
          dir = -1;
        }
      }
    } else if (dir === 1) {
      if (s[i] > s[hi]) hi = i;
      else if (s[hi] - s[i] >= range) {
        out.push({ i: hi, kind: "peak" });
        dir = -1;
        lo = i;
      }
    } else {
      if (s[i] < s[lo]) lo = i;
      else if (s[i] - s[lo] >= range) {
        out.push({ i: lo, kind: "valley" });
        dir = 1;
        hi = i;
      }
    }
  }
  // The last extreme is already `range` away from the previous pivot; it closes a rep that ends with the clip.
  if (dir === 1) out.push({ i: hi, kind: "peak" });
  if (dir === -1) out.push({ i: lo, kind: "valley" });
  return out;
}

/** Splits a joint-angle series into reps: rest → turning point → rest, each swing at least `minRange`. */
export function countReps(series: number[], opts: CountRepsOptions): Rep[] {
  const s = smooth(series, opts.smooth ?? 5);
  const minFrames = opts.minFrames ?? 6;
  const rest = opts.direction === "down" ? "peak" : "valley";
  const ps = pivots(s, opts.minRange);
  const reps: Rep[] = [];
  for (let k = 0; k + 2 < ps.length; k++) {
    if (ps[k].kind !== rest) continue;
    const rep = { start: ps[k].i, bottom: ps[k + 1].i, end: ps[k + 2].i };
    if (rep.end - rep.start >= minFrames) reps.push(rep);
  }
  const n = ps.length;
  if (opts.openEnd && n >= 2 && ps[n - 2].kind === rest && ps[n - 1].kind !== rest) {
    const rep = { start: ps[n - 2].i, bottom: ps[n - 1].i, end: s.length - 1 };
    if (rep.end - rep.start >= minFrames) reps.push(rep);
  }
  return reps;
}
