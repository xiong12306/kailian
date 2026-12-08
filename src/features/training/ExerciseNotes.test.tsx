import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { exercise } from "../../domain/exercises";
import { ExerciseNotes } from "./ExerciseNotes";

describe("ExerciseNotes", () => {
  afterEach(cleanup);

  it("shows the moving demo above the cues, with its credit", () => {
    render(<ExerciseNotes ex={exercise("squat")} />);
    const img = screen.getByRole("img", { name: "杠铃深蹲的动作演示" });
    expect(img.getAttribute("src")).toContain("/videos/0043-qXTaZnJ.gif");
    expect(screen.getByRole("link", { name: "© Gym visual" }).getAttribute("href")).toBe("https://gymvisual.com/");
  });

  it("shows the hip thrust's own demo without the Gym visual credit", () => {
    render(<ExerciseNotes ex={exercise("hip-thrust")} />);
    expect(screen.getByRole("img", { name: "杠铃臀推的动作演示" }).getAttribute("src")).toBe("/demos/hip-thrust.webp");
    expect(screen.queryByText("© Gym visual")).toBeNull();
  });

  it("says so when the demo cannot be loaded", () => {
    render(<ExerciseNotes ex={exercise("squat")} />);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText("动作演示没加载出来，联网后再打开这一页。")).toBeTruthy();
  });
});
