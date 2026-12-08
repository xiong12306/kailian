import { describe, expect, it } from "vitest";
import { DEMO_URLS, demoUrl } from "./demos";
import { EXERCISES } from "./exercises";

describe("demos", () => {
  it("has a demo for every exercise except the barbell hip thrust", () => {
    expect(EXERCISES.filter((e) => demoUrl(e.id) === null).map((e) => e.id)).toEqual(["hip-thrust"]);
  });

  it("points at one pinned copy of the dataset", () => {
    expect(demoUrl("squat")).toBe(
      "https://cdn.jsdelivr.net/gh/hasaneyldrm/exercises-dataset@7455efae41b330c265e7cd4b78dfa848e7ce5ebd/videos/0043-qXTaZnJ.gif",
    );
  });

  it("lists each demo once, and only for exercises that exist", () => {
    expect(new Set(DEMO_URLS).size).toBe(DEMO_URLS.length);
    expect(DEMO_URLS.length).toBe(EXERCISES.length - 1);
  });
});
