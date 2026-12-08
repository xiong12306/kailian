import { describe, expect, it } from "vitest";
import { DEMO_URLS, demoCredit, demoUrl, STILL_URLS, stillUrl } from "./demos";
import { EXERCISES } from "./exercises";

describe("demos", () => {
  it("has a demo and a still picture for every exercise", () => {
    for (const e of EXERCISES) {
      expect(demoUrl(e.id)).not.toBeNull();
      expect(stillUrl(e.id)).not.toBeNull();
    }
  });

  it("serves the barbell hip thrust from the app itself, since the dataset has none", () => {
    expect(demoUrl("hip-thrust")).toBe("/demos/hip-thrust.webp");
    expect(stillUrl("hip-thrust")).toBe("/demos/hip-thrust.jpg");
    expect(demoCredit("hip-thrust")).toBeNull();
    expect(demoCredit("squat")).toEqual({ name: "© Gym visual", url: "https://gymvisual.com/" });
  });

  it("points at one pinned copy of the dataset", () => {
    expect(demoUrl("squat")).toBe(
      "https://cdn.jsdelivr.net/gh/hasaneyldrm/exercises-dataset@7455efae41b330c265e7cd4b78dfa848e7ce5ebd/videos/0043-qXTaZnJ.gif",
    );
  });

  it("lists each demo once, and only for exercises that exist", () => {
    expect(new Set(DEMO_URLS).size).toBe(DEMO_URLS.length);
    expect(DEMO_URLS.length).toBe(EXERCISES.length);
  });

  it("has a still picture wherever it has a demo", () => {
    expect(stillUrl("squat")).toBe(
      "https://cdn.jsdelivr.net/gh/hasaneyldrm/exercises-dataset@7455efae41b330c265e7cd4b78dfa848e7ce5ebd/images/0043-qXTaZnJ.jpg",
    );
    expect(STILL_URLS).toHaveLength(DEMO_URLS.length);
  });
});
