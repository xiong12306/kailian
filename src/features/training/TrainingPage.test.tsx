import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, newId, replaceActivePlan, saveProfile, wipeAll } from "../../db";
import { buildPlan } from "../../domain/plan";
import type { Profile } from "../../domain/types";
import TrainingPage from "./TrainingPage";

const profile: Profile = {
  id: 1,
  name: "小李",
  sex: "male",
  birthYear: 1998,
  heightCm: 175,
  startWeightKg: 75,
  phase: "cut",
  trainDays: [1, 2, 4, 5],
  sports: [],
  injuries: "",
  dietNotes: "",
  createdAt: 0,
};

beforeEach(async () => {
  await wipeAll();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("TrainingPage", () => {
  it("offers to continue a workout left open on an earlier day instead of starting today's", async () => {
    await saveProfile(profile);
    await replaceActivePlan(buildPlan(profile, 0));
    // Left open last Friday, a week before this Tuesday's page.
    const id = await db.workouts.add({ id: newId(), date: "2026-12-04", name: "下肢 B", startedAt: new Date(2026, 11, 4, 19).getTime() });

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 8, 9, 30));
    render(
      <MemoryRouter initialEntries={["/training"]}>
        <Routes>
          <Route path="/training" element={<TrainingPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText(/^12月4日 周五 开始的这次还没结束/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "继续这次训练" })).toHaveAttribute("href", `/training/workout/${id}`);
    expect(screen.queryByRole("button", { name: "开始今天的训练" })).toBeNull();
  });

  it("leads to the library of all exercises", async () => {
    await saveProfile(profile);
    render(
      <MemoryRouter initialEntries={["/training"]}>
        <Routes>
          <Route path="/training" element={<TrainingPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("link", { name: /^动作库/ })).toHaveAttribute("href", "/training/exercises");
  });
});
