import { describe, expect, it } from "vitest";
import type { Profile } from "../../domain/types";
import { draftToProfile, draftValid, INITIAL_DRAFT, profileChanges, profileToDraft, trainDaysNote, trainDaysValid } from "./profileDraft";

const saved: Profile = {
  id: 1,
  name: "小李",
  sex: "male",
  birthYear: 1998,
  heightCm: 175,
  startWeightKg: 75,
  goalWeightKg: 70,
  phase: "cut",
  trainDays: [1, 2, 4, 5],
  sports: [
    { kind: "basketball", weekdays: [6] },
    { kind: "badminton", weekdays: [3] },
  ],
  injuries: "左膝",
  dietNotes: "",
  createdAt: 123,
};

describe("onboarding defaults", () => {
  it("does not prefill a name, so the first step waits for one", () => {
    expect(INITIAL_DRAFT.name).toBe("");
    expect(draftValid(INITIAL_DRAFT)).toBe(false);
    expect(draftValid({ ...INITIAL_DRAFT, name: "小李" })).toBe(true);
  });
});

describe("profile draft", () => {
  it("round-trips a saved profile", () => {
    expect(draftToProfile(profileToDraft(saved), saved.createdAt)).toEqual(saved);
  });

  it("drops an unset goal weight and trims text", () => {
    const p = draftToProfile({ ...profileToDraft(saved), goalWeightKg: null, name: " 小李 ", dietNotes: " 不吃辣 " }, 1);
    expect("goalWeightKg" in p).toBe(false);
    expect(p.name).toBe("小李");
    expect(p.dietNotes).toBe("不吃辣");
  });
});

describe("lifting days", () => {
  it("accepts 2 to 6 days and explains the rest", () => {
    expect(trainDaysValid([1])).toBe(false);
    expect(trainDaysValid([1, 4])).toBe(true);
    expect(trainDaysValid([1, 2, 3, 4, 5, 6])).toBe(true);
    expect(trainDaysValid([0, 1, 2, 3, 4, 5, 6])).toBe(false);
    expect(trainDaysNote([1])).toContain("至少选两天");
    expect(trainDaysNote([0, 1, 2, 3, 4, 5, 6])).toContain("最多选六天");
    expect(trainDaysNote([1, 2, 4, 5])).toBe("每周 4 天。计划会按这几天排。");
    expect(draftValid({ ...profileToDraft(saved), trainDays: [0, 1, 2, 3, 4, 5, 6] })).toBe(false);
  });

  it("needs a weekday for every sport picked", () => {
    expect(draftValid({ ...profileToDraft(saved), sports: { basketball: [] } })).toBe(false);
  });
});

describe("profileChanges", () => {
  it("sees no change in a reordered but equal schedule", () => {
    const same: Profile = { ...saved, trainDays: [5, 4, 2, 1], sports: [{ kind: "badminton", weekdays: [3] }, { kind: "basketball", weekdays: [6] }] };
    expect(profileChanges(saved, same)).toEqual({ any: false, schedule: false, phase: false });
  });

  it("flags lifting days and sports as schedule changes", () => {
    expect(profileChanges(saved, { ...saved, trainDays: [1, 3, 5] }).schedule).toBe(true);
    expect(profileChanges(saved, { ...saved, sports: [{ kind: "basketball", weekdays: [6] }] }).schedule).toBe(true);
    expect(profileChanges(saved, { ...saved, sports: [{ kind: "basketball", weekdays: [0] }, { kind: "badminton", weekdays: [3] }] }).schedule).toBe(true);
  });

  it("treats a phase switch as a change that needs no new plan", () => {
    expect(profileChanges(saved, { ...saved, phase: "bulk" })).toEqual({ any: true, schedule: false, phase: true });
    expect(profileChanges(saved, { ...saved, injuries: "" })).toEqual({ any: true, schedule: false, phase: false });
  });
});
