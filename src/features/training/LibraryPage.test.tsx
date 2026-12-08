import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { replaceActivePlan, saveProfile, wipeAll } from "../../db";
import { buildPlan } from "../../domain/plan";
import type { Profile } from "../../domain/types";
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

const profile: Profile = {
  id: 1, name: "小李", sex: "male", birthYear: 1998, heightCm: 175, startWeightKg: 75, phase: "cut",
  trainDays: [1, 2, 4, 5], sports: [], injuries: "", dietNotes: "", createdAt: 0,
};

describe("LibraryPage", () => {
  beforeEach(async () => {
    await wipeAll();
  });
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
    expect(imgs).toHaveLength(EXERCISES.length);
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

  it("finds exercises by name", () => {
    open();
    fireEvent.change(screen.getByRole("searchbox", { name: "搜动作" }), { target: { value: "深蹲" } });
    const found = exerciseLinks();
    expect(found).toHaveLength(EXERCISES.filter((e) => e.name.includes("深蹲")).length);
    expect(screen.queryByRole("region", { name: "胸" })).toBeNull();
  });

  it("says so when no exercise has that name", () => {
    open();
    fireEvent.change(screen.getByRole("searchbox", { name: "搜动作" }), { target: { value: "游泳" } });
    expect(exerciseLinks()).toHaveLength(0);
    expect(screen.getByText("没有名字里带“游泳”的动作。")).toBeInTheDocument();
  });

  it("offers no plan view when there is no plan", async () => {
    open();
    await screen.findByRole("button", { name: "全部" });
    expect(screen.queryByRole("button", { name: "我的计划" })).toBeNull();
  });

  it("shows the plan's exercises day by day", async () => {
    await saveProfile(profile);
    const plan = buildPlan(profile, 0);
    await replaceActivePlan(plan);
    open();
    fireEvent.click(await screen.findByRole("button", { name: "我的计划" }));
    for (const day of plan.days) {
      const region = screen.getByRole("region", { name: day.name });
      expect(within(region).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(
        day.items.map((it) => `/training/exercise/${it.exerciseId}`),
      );
    }
    expect(screen.queryByRole("region", { name: "胸" })).toBeNull();
  });
});
