// Pictures of each lift, loaded from our own server rather than copied into this repository (they are
// other people's work: see the README). scripts/sync-demos.sh puts them there, named after our exercise ids:
// two 512px drawings (start and peak, from RepDB) and a 180px GIF of the whole movement (© Gym visual).
import { EXERCISES } from "./exercises";

const MEDIA = "https://xjloveqrj.pw/kailian-media/";

/** Exercises the GIF set has no picture of. */
const NO_MOTION = new Set(["hip-thrust"]);

/** The start and the peak of the movement, as sharp drawings. */
export function demoFrames(exerciseId: string): [start: string, peak: string] {
  return [`${MEDIA}${exerciseId}-start.webp`, `${MEDIA}${exerciseId}-peak.webp`];
}

/** A picture that does not move, for lists of many exercises. */
export function stillUrl(exerciseId: string): string {
  return demoFrames(exerciseId)[1];
}

/** The whole movement as a small looping GIF, where there is one. */
export function motionUrl(exerciseId: string): string | null {
  return NO_MOTION.has(exerciseId) ? null : `${MEDIA}${exerciseId}.gif`;
}

/** Whose pictures they are; shown next to them. */
export const framesCredit = { name: "RepDB", url: "https://repdb.co" };
export const motionCredit = { name: "© Gym visual", url: "https://gymvisual.com/" };

/** Every picture, to fetch ahead of time. */
export const PICTURE_URLS = EXERCISES.flatMap((e) => {
  const motion = motionUrl(e.id);
  return motion ? [...demoFrames(e.id), motion] : demoFrames(e.id);
});
