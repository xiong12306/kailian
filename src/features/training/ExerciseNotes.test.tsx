import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { exercise } from "../../domain/exercises";
import { ExerciseNotes } from "./ExerciseNotes";

// The peak drawing is decoration to a screen reader, so it has no img role.
const srcs = () => [...document.querySelectorAll("img")].map((i) => i.getAttribute("src"));

describe("ExerciseNotes", () => {
  afterEach(cleanup);

  it("shows the sharp start and peak drawings above the cues", () => {
    render(<ExerciseNotes ex={exercise("squat")} />);
    expect(screen.getByRole("img", { name: "杠铃深蹲的动作演示" }).getAttribute("src")).toMatch(/\/squat-start\.webp$/);
    expect(srcs().map((s) => s!.split("/").pop())).toEqual(["squat-start.webp", "squat-peak.webp"]);
    expect(screen.getByRole("link", { name: "RepDB" }).getAttribute("href")).toBe("https://repdb.co");
    expect(screen.queryByText("© Gym visual")).toBeNull();
  });

  it("switches to the whole movement and back", () => {
    render(<ExerciseNotes ex={exercise("squat")} />);
    fireEvent.click(screen.getByRole("button", { name: "连贯" }));
    expect(srcs().map((s) => s!.split("/").pop())).toEqual(["squat.gif"]);
    expect(screen.getByRole("img", { name: "杠铃深蹲的动作演示" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "© Gym visual" }).getAttribute("href")).toBe("https://gymvisual.com/");
    fireEvent.click(screen.getByRole("button", { name: "高清" }));
    expect(srcs()).toHaveLength(2);
  });

  it("offers no switch for the hip thrust, which has only the drawings", () => {
    render(<ExerciseNotes ex={exercise("hip-thrust")} />);
    expect(srcs()).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "连贯" })).toBeNull();
  });

  it("says so when the demo cannot be loaded", () => {
    render(<ExerciseNotes ex={exercise("squat")} />);
    fireEvent.error(screen.getByRole("img", { name: "杠铃深蹲的动作演示" }));
    expect(srcs()).toHaveLength(0);
    expect(screen.getByText("动作演示没加载出来，联网后再打开这一页。")).toBeTruthy();
  });
});
