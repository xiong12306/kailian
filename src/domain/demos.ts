// Pictures of each lift: a 180×180 looping GIF and a still of the same size, © Gym visual, loaded from
// the public exercises-dataset repository (pinned to one commit) rather than copied into this one.
const DATASET = "https://cdn.jsdelivr.net/gh/hasaneyldrm/exercises-dataset@7455efae41b330c265e7cd4b78dfa848e7ce5ebd/";

/** Exercise id to the dataset's file name. */
const DEMOS: Record<string, string> = {
  "bench-press": "0025-EIeI8Vf",
  "incline-bench-press": "0047-3TZduzM",
  "dumbbell-bench-press": "0289-SpYC0Kp",
  "incline-dumbbell-press": "0314-ns0SIbU",
  "machine-chest-press": "0577-T0yTjgW",
  "cable-fly": "0227-Pr9Rhf4",
  "pec-deck": "0596-v3xmPAR",
  "push-up": "0662-I4hDWkc",
  "dips": "0251-9WTm7dq",
  "deadlift": "0032-ila4NZS",
  "barbell-row": "0027-eZyBC3j",
  "pull-up": "0652-lBDjFxJ",
  "lat-pulldown": "0197-qdRxqCj",
  "seated-cable-row": "0861-fUBheHs",
  "dumbbell-row": "0292-C0MA9bC",
  "machine-row": "1350-7I6LNUG",
  "straight-arm-pulldown": "0238-x69MAlq",
  "back-extension": "0489-zhMwOwE",
  "overhead-press": "1456-wdRZISl",
  "dumbbell-shoulder-press": "0405-znQUdHY",
  "machine-shoulder-press": "0587-CggQhII",
  "lateral-raise": "0334-DsgkuIt",
  "cable-lateral-raise": "0178-goJ6ezq",
  "face-pull": "0203-wqNPGCg",
  "reverse-pec-deck": "0602-myfUsKf",
  "barbell-curl": "0031-25GPyDY",
  "dumbbell-curl": "0294-NbVPDMW",
  "hammer-curl": "0313-slDvUAU",
  "cable-curl": "0868-G08RZcQ",
  "triceps-pushdown": "0201-3ZflifB",
  "overhead-triceps-extension": "0194-2IxROQ1",
  "skull-crusher": "0060-h8LFzo9",
  "close-grip-bench-press": "0030-J6Dx1Mu",
  "squat": "0043-qXTaZnJ",
  "goblet-squat": "1760-yn8yg1r",
  "leg-press": "0739-10Z2DXU",
  "hack-squat": "0743-Qa55kX1",
  "leg-extension": "0585-my33uHU",
  "sissy-squat": "1489-xdYPUtE",
  "bulgarian-split-squat": "0410-qx4fgX7",
  "walking-lunge": "0336-RRWFUcw",
  "romanian-deadlift": "0085-wQ2c4XD",
  "lying-leg-curl": "0586-17lJ1kr",
  "seated-leg-curl": "0599-Zg3XY7P",
  "hip-abduction": "0597-CHpahtl",
  "side-lying-hip-abduction": "0710-7WaDzyL",
  "standing-calf-raise": "0605-ykUOVze",
  "seated-calf-raise": "0594-bOOdeyc",
  "hanging-knee-raise": "0472-I3tsCnC",
  "cable-crunch": "0175-WW95auq",
  "dead-bug": "0276-iny3m5y",
  "ab-wheel": "0857-NAgVB3t",
  "pallof-press": "0979-9pa4H5m",
};

// The dataset has no barbell hip thrust, so that one ships with the app (public/demos): two public-domain
// photos from free-exercise-db, start and top, alternating.
const OWN: Record<string, { demo: string; still: string }> = {
  "hip-thrust": { demo: `${import.meta.env.BASE_URL}demos/hip-thrust.webp`, still: `${import.meta.env.BASE_URL}demos/hip-thrust.jpg` },
};

const gif = (file: string) => `${DATASET}videos/${file}.gif`;
const still = (file: string) => `${DATASET}images/${file}.jpg`;

export const DEMO_URLS = [...Object.values(DEMOS).map(gif), ...Object.values(OWN).map((o) => o.demo)];
export const STILL_URLS = [...Object.values(DEMOS).map(still), ...Object.values(OWN).map((o) => o.still)];

/** The looping demo, for the exercise's own page. */
export function demoUrl(exerciseId: string): string | null {
  const file = DEMOS[exerciseId];
  return file ? gif(file) : (OWN[exerciseId]?.demo ?? null);
}

/** A picture that does not move, for lists of many exercises. */
export function stillUrl(exerciseId: string): string | null {
  const file = DEMOS[exerciseId];
  return file ? still(file) : (OWN[exerciseId]?.still ?? null);
}

/** Whose picture it is, when it has to be said next to it. */
export function demoCredit(exerciseId: string): { name: string; url: string } | null {
  return exerciseId in DEMOS ? { name: "© Gym visual", url: "https://gymvisual.com/" } : null;
}
