// Runs MediaPipe PoseLandmarker over a video file, frame by frame. The only file here that touches MediaPipe.
// The wasm runtime and the model are served by this site (public/mediapipe, public/models): Google hosts are not reachable for the owner.

import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import type { PoseFrame } from "./angles";

export const WASM_BASE = `${import.meta.env.BASE_URL}mediapipe`;
export const MODEL_URL = `${import.meta.env.BASE_URL}models/pose_landmarker_lite.task`;

/** Frames analysed per second of video. */
export const ANALYSIS_FPS = 15;
/** Longer clips are refused: analysis time grows with length and a set is rarely over a minute. */
export const MAX_SECONDS = 90;

const MEDIAPIPE_TELEMETRY = "https://odml.pa.googleapis.com/";
let telemetryBlocked = false;

/**
 * MediaPipe Tasks 1.3 posts usage metrics to odml.pa.googleapis.com once a minute and on close (see its README;
 * there is no option to turn it off). The app promises to load and send nothing outside this site, and Google is
 * unreachable for the owner anyway, so exactly that URL is refused before it leaves the browser. MediaPipe treats
 * the refusal as a failed send and stops logging; every other fetch passes through untouched.
 */
function blockMediapipeTelemetry(): void {
  if (telemetryBlocked) return;
  telemetryBlocked = true;
  const original = globalThis.fetch.bind(globalThis);
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith(MEDIAPIPE_TELEMETRY)) return Promise.reject(new TypeError("开练不向外发送 MediaPipe 使用统计"));
    return original(input, init);
  }) as typeof fetch;
}

let loading: Promise<PoseLandmarker> | null = null;

/** Loads the wasm runtime and the model once and keeps the landmarker. A failed load is not cached, so the next call retries. */
export function loadPoseLandmarker(): Promise<PoseLandmarker> {
  blockMediapipeTelemetry();
  if (!loading) {
    const p = (async () => {
      const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
      const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
      return PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
        runningMode: "VIDEO",
        numPoses: 1,
      });
    })();
    loading = p;
    // Forget the failed promise; the caller still receives the rejection through `p`.
    p.catch(() => {
      if (loading === p) loading = null;
    });
  }
  return loading;
}

// detectForVideo needs strictly increasing timestamps for the lifetime of the landmarker, across clips.
let clockMs = 0;

function waitFor(video: HTMLVideoElement, event: "loadedmetadata" | "seeked"): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = () => {
      video.removeEventListener(event, done);
      video.removeEventListener("error", fail);
      resolve();
    };
    const fail = () => {
      video.removeEventListener(event, done);
      video.removeEventListener("error", fail);
      const err = video.error;
      reject(new Error(`视频读取失败${err ? `（代码 ${err.code}）${err.message ? `：${err.message}` : ""}` : ""}`));
    };
    video.addEventListener(event, done);
    video.addEventListener("error", fail);
  });
}

async function seek(video: HTMLVideoElement, t: number): Promise<void> {
  const seeked = waitFor(video, "seeked");
  video.currentTime = t;
  await seeked;
}

export interface PoseClip {
  frames: PoseFrame[];
  /** Video width / height. */
  aspect: number;
}

/**
 * Seeks through the video at ANALYSIS_FPS and records the pose of every step.
 * `video` should be a fresh, muted element whose src is the clip; it is not attached to the page.
 */
export async function extractPoses(
  video: HTMLVideoElement,
  landmarker: PoseLandmarker,
  onProgress: (done: number, total: number) => void,
  signal: AbortSignal,
): Promise<PoseClip> {
  if (video.readyState < HTMLMediaElement.HAVE_METADATA) await waitFor(video, "loadedmetadata");
  signal.throwIfAborted();
  const duration = video.duration;
  if (!Number.isFinite(duration) || duration <= 0) throw new Error(`读不出这个视频的时长（${duration}），换一个视频文件试试。`);
  if (duration > MAX_SECONDS) throw new Error(`视频有 ${Math.round(duration)} 秒，请剪到 ${MAX_SECONDS} 秒以内再分析。`);
  if (!video.videoWidth || !video.videoHeight) throw new Error("这个文件里没有可用的画面。");

  const total = Math.floor(duration * ANALYSIS_FPS) + 1;
  const frames: PoseFrame[] = [];
  for (let i = 0; i < total; i++) {
    // The very end of a file often has no decodable frame; stay a little before it.
    const t = Math.min(i / ANALYSIS_FPS, Math.max(0, duration - 0.05));
    await seek(video, t);
    signal.throwIfAborted();
    clockMs += 1000 / ANALYSIS_FPS;
    const result = landmarker.detectForVideo(video, clockMs);
    const pose = result.landmarks[0];
    frames.push({ t, landmarks: pose ? pose.map((l) => ({ x: l.x, y: l.y, visibility: l.visibility })) : null });
    onProgress(i + 1, total);
  }
  // A gap between clips so tracking from the last clip is not carried into the next one.
  clockMs += 10_000;
  return { frames, aspect: video.videoWidth / video.videoHeight };
}
