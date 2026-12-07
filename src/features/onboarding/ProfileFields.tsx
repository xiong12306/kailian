import { SPORT_NAMES } from "../../domain/plan";
import type { Phase } from "../../domain/types";
import { Chip, cn, Field, NumberInput, Segmented, TextArea, TextInput } from "../../ui";
import { DayPicker } from "./DayPicker";
import { SPORT_KINDS, THIS_YEAR, trainDaysNote, trainDaysValid, type ProfileDraft } from "./profileDraft";

// The pieces of the profile form. Onboarding shows them one step per screen; the profile page stacks them in one form.

export interface ProfileFieldsProps {
  draft: ProfileDraft;
  set: <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => void;
}

export function NameSexFields({ draft, set, autoFocus }: ProfileFieldsProps & { autoFocus?: boolean }) {
  return (
    <div className="flex flex-col gap-6">
      <Field label="怎么称呼你">
        <TextInput value={draft.name} onChange={(v) => set("name", v)} placeholder="名字或昵称" maxLength={20} autoFocus={autoFocus} enterKeyHint="next" />
      </Field>
      <Field label="性别" hint="用来估算基础代谢">
        <Segmented
          label="性别"
          value={draft.sex}
          onChange={(v) => set("sex", v)}
          options={[
            { value: "male", label: "男" },
            { value: "female", label: "女" },
          ]}
        />
      </Field>
    </div>
  );
}

/** Birth year and height; the current weight too when `withWeight` (onboarding only, later weights live in body logs). */
export function BodyFields({ draft, set, withWeight }: ProfileFieldsProps & { withWeight?: boolean }) {
  return (
    <div className="flex flex-col gap-8">
      <Field label="出生年份" hint={`今年 ${THIS_YEAR - draft.birthYear} 岁`}>
        <NumberInput label="出生年份" value={draft.birthYear} onChange={(v) => set("birthYear", v)} min={1940} max={THIS_YEAR - 12} unit="年" />
      </Field>
      <Field label="身高">
        <NumberInput label="身高" value={draft.heightCm} onChange={(v) => set("heightCm", v)} min={120} max={230} unit="厘米" />
      </Field>
      {withWeight && (
        <Field label="现在的体重" hint="早上空腹称的最准">
          <NumberInput label="体重" value={draft.weightKg} onChange={(v) => set("weightKg", v)} step={0.1} min={30} max={250} unit="公斤" />
        </Field>
      )}
    </div>
  );
}

const PHASES: { value: Phase; title: string; sub: string }[] = [
  { value: "cut", title: "先减脂再增肌", sub: "先把体脂降下来，之后再慢慢加肌肉" },
  { value: "bulk", title: "增肌", sub: "吃得比消耗多一点，让力量和围度涨起来" },
  { value: "maintain", title: "保持", sub: "体重不变，把力量练上去" },
];

/** Phase and optional goal weight. `weightKg` seeds the goal weight when one is first set. */
export function GoalFields({ draft, set, weightKg }: ProfileFieldsProps & { weightKg: number }) {
  return (
    <div className="flex flex-col gap-8">
      <div role="radiogroup" aria-label="目标" className="flex flex-col gap-2">
        {PHASES.map((p) => {
          const on = draft.phase === p.value;
          return (
            <button
              key={p.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => set("phase", p.value)}
              className={cn(
                "press flex min-h-16 flex-col justify-center rounded-2xl border px-4 py-3 text-left",
                on ? "border-accent bg-accent/10" : "border-line",
              )}
            >
              <span className={cn("text-[17px] text-ink", on && "font-semibold")}>{p.title}</span>
              <span className="mt-0.5 text-[13px] text-soft">{p.sub}</span>
            </button>
          );
        })}
      </div>
      <div>
        <div className="flex items-center justify-between">
          <span className="text-[15px] text-ink">目标体重</span>
          <Chip
            selected={draft.goalWeightKg !== null}
            onClick={() =>
              set("goalWeightKg", draft.goalWeightKg === null ? Math.round(weightKg + (draft.phase === "cut" ? -5 : draft.phase === "bulk" ? 4 : 0)) : null)
            }
          >
            {draft.goalWeightKg === null ? "设一个" : "不设了"}
          </Chip>
        </div>
        {draft.goalWeightKg !== null && (
          <div className="mt-5">
            <NumberInput label="目标体重" value={draft.goalWeightKg} onChange={(v) => set("goalWeightKg", v)} step={0.5} min={30} max={250} unit="公斤" />
          </div>
        )}
        {draft.goalWeightKg === null && <p className="mt-2 text-[13px] text-soft">可以不设，之后看体重曲线就好。</p>}
      </div>
    </div>
  );
}

/** The lifting weekdays, with a line that says why a count outside 2–6 cannot be used. */
export function TrainDaysField({ draft, set }: ProfileFieldsProps) {
  const valid = trainDaysValid(draft.trainDays);
  return (
    <div className="flex flex-col gap-3">
      <DayPicker label="去健身房的日子" value={draft.trainDays} onChange={(v) => set("trainDays", v)} />
      <p className={cn("text-[13px] leading-relaxed", valid ? "text-soft" : "text-warn")} role={valid ? undefined : "alert"}>
        {trainDaysNote(draft.trainDays)}
      </p>
    </div>
  );
}

export function SportsFields({ draft, set }: ProfileFieldsProps) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2">
        {SPORT_KINDS.map((k) => (
          <Chip
            key={k}
            selected={draft.sports[k] !== undefined}
            onClick={() => {
              const sports = { ...draft.sports };
              if (sports[k] === undefined) sports[k] = [];
              else delete sports[k];
              set("sports", sports);
            }}
          >
            {SPORT_NAMES[k]}
          </Chip>
        ))}
      </div>
      {SPORT_KINDS.filter((k) => draft.sports[k] !== undefined).map((k) => (
        <div key={k}>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-[15px] text-ink">{SPORT_NAMES[k]}一般在</span>
            {(draft.sports[k] ?? []).length === 0 && <span className="text-[13px] text-warn">选至少一天</span>}
          </div>
          <DayPicker label={`${SPORT_NAMES[k]}的日子`} value={draft.sports[k] ?? []} onChange={(v) => set("sports", { ...draft.sports, [k]: v })} />
        </div>
      ))}
      <p className="text-[13px] text-soft">
        {Object.keys(draft.sports).length === 0 ? "都不做也没关系。" : "练腿的日子会尽量避开这些运动的当天和前一天。"}
      </p>
    </div>
  );
}

export function NotesFields({ draft, set }: ProfileFieldsProps) {
  return (
    <div className="flex flex-col gap-6">
      <Field label="旧伤或不想做的动作">
        <TextArea value={draft.injuries} onChange={(v) => set("injuries", v)} placeholder="比如：左膝做深蹲会疼" />
      </Field>
      <Field label="饮食忌口或偏好">
        <TextArea value={draft.dietNotes} onChange={(v) => set("dietNotes", v)} placeholder="比如：不吃辣，乳糖不耐" />
      </Field>
    </div>
  );
}
