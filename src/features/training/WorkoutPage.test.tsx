import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { replaceActivePlan, saveProfile, wipeAll } from "../../db";
import { exercise } from "../../domain/exercises";
import { buildPlan } from "../../domain/plan";
import type { Profile } from "../../domain/types";
import { ToastProvider } from "../../ui";
import { startWorkout } from "./data";
import WorkoutPage from "./WorkoutPage";

const profile: Profile = {
  id: 1, name: "小李", sex: "male", birthYear: 1998, heightCm: 175, startWeightKg: 75, phase: "cut",
  trainDays: [1, 2, 4, 5], sports: [], injuries: "", dietNotes: "", createdAt: 0,
};

async function openWorkout() {
  await saveProfile(profile);
  const plan = buildPlan(profile, 0);
  await replaceActivePlan(plan);
  const { id } = await startWorkout(plan.days[0], "2026-12-08", Date.now());
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={[`/training/workout/${id}`]}>
        <Routes>
          <Route path="/training/workout/:id" element={<WorkoutPage />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
  return exercise(plan.days[0].items[0].exerciseId);
}

// jsdom has no modal dialogs; opening and closing is all the Sheet needs from them.
HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close = function () {
  this.removeAttribute("open");
};

beforeEach(async () => {
  await wipeAll();
});
afterEach(cleanup);

describe("WorkoutPage", () => {
  it("shows a picture of the current exercise that opens its moving demo", async () => {
    const ex = await openWorkout();
    const thumb = await screen.findByRole("button", { name: `看${ex.name}的动作演示` });
    expect(within(thumb).getByRole("img").getAttribute("src")).toMatch(/-peak\.webp$/);
    expect(screen.queryByRole("img", { name: `${ex.name}的动作演示` })).toBeNull();
    fireEvent.click(thumb);
    expect(screen.getByRole("img", { name: `${ex.name}的动作演示` })).toBeInTheDocument();
  });

  it("shows a picture of each exercise it offers as a replacement", async () => {
    await openWorkout();
    fireEvent.click(await screen.findByRole("button", { name: "换一个动作" }));
    const dialog = screen.getByRole("dialog");
    const options = within(dialog).getAllByRole("button").filter((b) => within(b).queryByRole("img"));
    expect(options.length).toBeGreaterThan(1);
    for (const o of options) expect(within(o).getByRole("img").getAttribute("alt")).toMatch(/的动作图$/);
  });
});
