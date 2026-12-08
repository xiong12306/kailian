import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { EXERCISES } from "../../domain/exercises";
import LibraryPage from "./LibraryPage";

function open() {
  render(
    <MemoryRouter>
      <LibraryPage />
    </MemoryRouter>,
  );
}

/** Links to exercise pages, leaving out the image credit. */
function exerciseLinks() {
  return screen.getAllByRole("link").filter((a) => a.getAttribute("href")?.startsWith("/training/exercise/"));
}

describe("LibraryPage", () => {
  afterEach(cleanup);

  it("lists every exercise under its main muscle, each leading to its own page", () => {
    open();
    expect(exerciseLinks()).toHaveLength(EXERCISES.length);
    const chest = screen.getByRole("region", { name: "胸" });
    expect(within(chest).getByRole("link", { name: /俯卧撑/ })).toHaveAttribute("href", "/training/exercise/push-up");
    expect(within(chest).queryByRole("link", { name: /杠铃深蹲/ })).toBeNull();
  });

  it("shows a still picture of each exercise, not the moving demo", () => {
    open();
    expect(screen.getByRole("img", { name: "杠铃深蹲的动作图" }).getAttribute("src")).toContain("/images/0043-qXTaZnJ.jpg");
    const imgs = screen.getAllByRole("img");
    expect(imgs).toHaveLength(EXERCISES.length - 1);
    for (const img of imgs) expect(img.getAttribute("src")).not.toMatch(/\.gif$/);
  });

  it("narrows the list to one muscle, and back to all", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "背" }));
    expect(screen.queryByRole("region", { name: "胸" })).toBeNull();
    expect(exerciseLinks()).toHaveLength(EXERCISES.filter((e) => e.primary === "back").length);
    fireEvent.click(screen.getByRole("button", { name: "全部" }));
    expect(exerciseLinks()).toHaveLength(EXERCISES.length);
  });
});
