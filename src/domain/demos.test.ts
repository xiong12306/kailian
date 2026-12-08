import { describe, expect, it } from "vitest";
import { demoFrames, motionCredit, motionUrl, PICTURE_URLS, stillUrl } from "./demos";
import { EXERCISES } from "./exercises";

const MEDIA = "https://xjloveqrj.pw/kailian-media/";

describe("demos", () => {
  it("has a start and a peak drawing of every exercise, named after it", () => {
    expect(demoFrames("squat")).toEqual([`${MEDIA}squat-start.webp`, `${MEDIA}squat-peak.webp`]);
    expect(demoFrames("hip-thrust")).toEqual([`${MEDIA}hip-thrust-start.webp`, `${MEDIA}hip-thrust-peak.webp`]);
  });

  it("uses the peak of the movement as the still picture", () => {
    expect(stillUrl("squat")).toBe(`${MEDIA}squat-peak.webp`);
  });

  it("has the whole movement as a GIF for every exercise but the hip thrust", () => {
    expect(motionUrl("squat")).toBe(`${MEDIA}squat.gif`);
    expect(motionUrl("hip-thrust")).toBeNull();
    expect(EXERCISES.filter((e) => motionUrl(e.id) === null).map((e) => e.id)).toEqual(["hip-thrust"]);
    expect(motionCredit).toEqual({ name: "© Gym visual", url: "https://gymvisual.com/" });
  });

  it("lists every picture once, to fetch ahead of time", () => {
    expect(new Set(PICTURE_URLS).size).toBe(PICTURE_URLS.length);
    expect(PICTURE_URLS).toHaveLength(EXERCISES.length * 3 - 1);
  });
});
