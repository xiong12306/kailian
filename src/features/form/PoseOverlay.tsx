import { useEffect, useRef } from "react";
import type { PoseFrame } from "./angles";

/** Body lines drawn over the video (face points left out). */
const BONES: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 29], [29, 31], [27, 31],
  [24, 26], [26, 28], [28, 30], [30, 32], [28, 32],
];
const JOINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

/** The analysed frame closest to time t, or null when none is within 0.1 s. */
function frameAt(frames: PoseFrame[], t: number): PoseFrame | null {
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  const near = [frames[lo - 1], frames[lo]].filter((f): f is PoseFrame => f !== undefined);
  near.sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t));
  const f = near[0];
  return f && Math.abs(f.t - t) <= 0.1 ? f : null;
}

function draw(canvas: HTMLCanvasElement, frame: PoseFrame | null) {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("这个浏览器不支持画布");
  ctx.clearRect(0, 0, w, h);
  const lm = frame?.landmarks;
  if (!lm) return;
  const accent = getComputedStyle(canvas).getPropertyValue("--accent").trim();
  ctx.lineCap = "round";
  ctx.lineWidth = 3 * dpr;
  ctx.strokeStyle = accent;
  for (const [a, b] of BONES) {
    const pa = lm[a];
    const pb = lm[b];
    ctx.globalAlpha = Math.min(pa.visibility, pb.visibility) >= 0.5 ? 1 : 0.3;
    ctx.beginPath();
    ctx.moveTo(pa.x * w, pa.y * h);
    ctx.lineTo(pb.x * w, pb.y * h);
    ctx.stroke();
  }
  ctx.fillStyle = "#ffffff";
  for (const i of JOINTS) {
    const p = lm[i];
    ctx.globalAlpha = p.visibility >= 0.5 ? 1 : 0.3;
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, 3.5 * dpr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export interface PoseOverlayProps {
  /** Object URL of the clip. */
  src: string;
  frames: PoseFrame[];
  /** Video width / height. */
  aspect: number;
}

/** The clip with its detected skeleton drawn on top while it plays or is scrubbed. */
export function PoseOverlay({ src, frames, aspect }: PoseOverlayProps) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let raf = 0;
    let last = -1;
    const tick = () => {
      const v = video.current;
      const c = canvas.current;
      if (v && c && (v.currentTime !== last || c.width !== Math.round(c.clientWidth * (window.devicePixelRatio || 1)))) {
        last = v.currentTime;
        draw(c, frameAt(frames, v.currentTime));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [frames]);

  return (
    <div
      className="relative mx-auto overflow-hidden rounded-2xl bg-black"
      style={{ aspectRatio: String(aspect), width: `min(100%, calc(62dvh * ${aspect}))` }}
    >
      <video ref={video} src={src} className="absolute inset-0 h-full w-full" playsInline muted controls preload="auto" />
      <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />
    </div>
  );
}
