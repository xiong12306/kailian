import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, putBodyLog, replaceActivePlan, saveProfile, wipeAll } from "../../db";
import { buildPlan } from "../../domain/plan";
import type { Profile } from "../../domain/types";
import { ToastProvider } from "../../ui";
import TodayPage from "./TodayPage";

const profile: Profile = {
  id: 1,
  name: "小李",
  sex: "male",
  birthYear: 1998,
  heightCm: 175,
  startWeightKg: 75,
  phase: "cut",
  trainDays: [1, 2, 4, 5],
  sports: [{ kind: "basketball", weekdays: [6] }],
  injuries: "",
  dietNotes: "",
  createdAt: 0,
};

function renderAt(now: Date) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <ToastProvider>
        <Routes>
          <Route path="/" element={<TodayPage />} />
          <Route path="/me/review" element={<p>复盘页</p>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  await wipeAll();
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("TodayPage", () => {
  it("is calm and complete on the first day with no records", async () => {
    // Tuesday 2026-12-08, the day onboarding finished: profile, plan and the first weight.
    const now = new Date(2026, 11, 8, 9, 30);
    const p = { ...profile, createdAt: now.getTime() };
    await saveProfile(p);
    const plan = buildPlan(p, now.getTime());
    await replaceActivePlan(plan);
    await putBodyLog({ date: "2026-12-08", weightKg: 75 });

    const { container } = renderAt(now);
    const todayName = plan.days.find((d) => d.weekday === 2)?.name;
    expect(todayName).toBeDefined();
    expect(await screen.findByText(`今天练${todayName}`)).toBeInTheDocument();
    expect(screen.getByText("早上好，小李")).toBeInTheDocument();
    expect(screen.getByText("12月8日 周二")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "开始今天的训练" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^今天吃了 0 千卡，目标 \d+ 千卡；蛋白质 0 克，目标 \d+ 克/ })).toBeInTheDocument();
    expect(screen.getByText(`/ ${plan.days.length} 次`)).toBeInTheDocument();
    // Weighed during onboarding, and nothing to review in the first week.
    expect(screen.queryByText("记今天的体重")).toBeNull();
    expect(screen.queryByText("上周复盘出来了")).toBeNull();
    expect(container.textContent).not.toMatch(/NaN|undefined/);
    expect(await db.reviews.count()).toBe(0);
  });

  it("asks for today's weight and shows last week's review once", async () => {
    await saveProfile(profile);
    await replaceActivePlan(buildPlan(profile, 0));
    await putBodyLog({ date: "2026-12-01", weightKg: 75 });

    // Monday 2026-12-07: last week's review gets made, nobody has opened it yet.
    renderAt(new Date(2026, 11, 7, 20, 0));
    expect(await screen.findByText("记今天的体重")).toBeInTheDocument();
    fireEvent.click(await screen.findByText("上周复盘出来了"));
    expect(await screen.findByText("复盘页")).toBeInTheDocument();
    expect(window.localStorage.getItem("kailian.reviewSeen")).toBe("2026-11-30");
    expect(await db.reviews.where("weekStart").equals("2026-11-30").count()).toBe(1);
    cleanup();

    renderAt(new Date(2026, 11, 7, 20, 5));
    expect(await screen.findByText("记今天的体重")).toBeInTheDocument();
    expect(screen.queryByText("上周复盘出来了")).toBeNull();
  });

  it("sends the user back to a workout left open on an earlier day", async () => {
    await saveProfile(profile);
    await replaceActivePlan(buildPlan(profile, 0));
    await putBodyLog({ date: "2026-12-08", weightKg: 75 });
    const id = (await db.workouts.add({ date: "2026-12-06", name: "下肢 A", startedAt: new Date(2026, 11, 6, 19).getTime() })) as number;

    renderAt(new Date(2026, 11, 8, 9, 30));
    expect(await screen.findByText("12月6日 的 下肢 A 还没结束")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "继续这次训练" })).toHaveAttribute("href", `/training/workout/${id}`);
    expect(screen.queryByRole("button", { name: "开始今天的训练" })).toBeNull();
  });

  it("shows a target error only in the calorie block and keeps the rest usable", async () => {
    // 150 cm and 90 years old with no training: protein and fat do not fit the energy after a slow week.
    const small: Profile = { ...profile, sex: "female", heightCm: 150, birthYear: 1936, startWeightKg: 50, trainDays: [1, 2, 4, 5], sports: [] };
    await saveProfile({ ...small, trainDays: [] });
    await replaceActivePlan(buildPlan(small, 0));
    for (const date of ["2026-11-26", "2026-11-28", "2026-11-30", "2026-12-03", "2026-12-05", "2026-12-07"]) {
      await putBodyLog({ date, weightKg: 50 });
    }
    await putBodyLog({ date: "2026-12-08", weightKg: 50 });

    renderAt(new Date(2026, 11, 8, 9, 30));
    const note = (await screen.findByText("算不出今天的目标")).closest('[role="alert"]');
    expect(note).toHaveTextContent("碳水不够分");
    expect(screen.getByText(/^今天练/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "开始今天的训练" })).toBeEnabled();
  });
});
