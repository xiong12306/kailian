import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { completeOnboarding } from "../../db";
import { today, WEEKDAY_NAMES } from "../../domain/dates";
import { exercise } from "../../domain/exercises";
import { targets } from "../../domain/nutrition";
import { buildPlan, SPORT_NAMES } from "../../domain/plan";
import type { Phase, Profile, Sex, SportKind, Weekday } from "../../domain/types";
import { Button, Chip, cn, ErrorNote, Field, List, NumberInput, Page, ProgressBar, Row, Segmented, Stat, TextArea, TextInput } from "../../ui";
import { DayPicker } from "./DayPicker";
import { WEEK_ORDER } from "./weekOrder";

interface Draft {
  name: string;
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  phase: Phase;
  goalWeightKg: number | null;
  trainDays: Weekday[];
  sports: Partial<Record<SportKind, Weekday[]>>;
  injuries: string;
  dietNotes: string;
}

const THIS_YEAR = new Date().getFullYear();
const STEPS = 6;

// Defaults fit the person this app is built for: 28, male, beginner, cutting first, four gym days, plays ball.
const INITIAL: Draft = {
  name: "",
  sex: "male",
  birthYear: THIS_YEAR - 28,
  heightCm: 175,
  weightKg: 75,
  phase: "cut",
  goalWeightKg: null,
  trainDays: [1, 2, 4, 5],
  sports: { basketball: [6], badminton: [3] },
  injuries: "",
  dietNotes: "",
};

const PHASES: { value: Phase; title: string; sub: string }[] = [
  { value: "cut", title: "先减脂再增肌", sub: "先把体脂降下来，之后再慢慢加肌肉" },
  { value: "bulk", title: "增肌", sub: "吃得比消耗多一点，让力量和围度涨起来" },
  { value: "maintain", title: "保持", sub: "体重不变，把力量练上去" },
];

const SPORT_KINDS: SportKind[] = ["basketball", "badminton", "running", "hiking", "swimming", "cycling", "other"];

function toProfile(d: Draft, now: number): Profile {
  return {
    id: 1,
    name: d.name.trim(),
    sex: d.sex,
    birthYear: d.birthYear,
    heightCm: d.heightCm,
    startWeightKg: d.weightKg,
    ...(d.goalWeightKg === null ? {} : { goalWeightKg: d.goalWeightKg }),
    phase: d.phase,
    trainDays: d.trainDays,
    sports: SPORT_KINDS.filter((k) => d.sports[k] !== undefined).map((k) => ({ kind: k, weekdays: d.sports[k] ?? [] })),
    injuries: d.injuries.trim(),
    dietNotes: d.dietNotes.trim(),
    createdAt: now,
  };
}

export default function WelcomePage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [d, setD] = useState<Draft>(INITIAL);
  const [planAt, setPlanAt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((prev) => ({ ...prev, [k]: v }));

  const valid = [
    d.name.trim().length > 0,
    true,
    true,
    d.trainDays.length >= 2 && d.trainDays.length <= 6,
    Object.values(d.sports).every((days) => days.length > 0),
    true,
    true,
  ][step];

  const next = () => {
    if (step === STEPS - 1) setPlanAt(Date.now());
    setStep((s) => s + 1);
  };
  const back = step > 0 ? () => setStep((s) => s - 1) : undefined;

  const start = async (profile: Profile, plan: ReturnType<typeof buildPlan>) => {
    setSaving(true);
    setSaveError(null);
    try {
      await completeOnboarding(profile, plan, today());
      navigate("/", { replace: true });
    } catch (e) {
      setSaveError(e);
      setSaving(false);
    }
  };

  if (step === STEPS) return <Summary draft={d} now={planAt} back={() => setStep(STEPS - 1)} onStart={start} saving={saving} saveError={saveError} />;

  const titles = ["先认识一下", "身体数据", "现在的目标", "每周哪几天去健身房", "还做哪些运动", "有什么需要注意的"];

  return (
    <Page
      title={titles[step]}
      back={back}
      footer={
        <div className="flex flex-col gap-2">
          <Button size="lg" block disabled={!valid} onClick={next}>
            {step === STEPS - 1 ? "生成我的计划" : "下一步"}
          </Button>
          {step === 5 && (
            <Button
              variant="ghost"
              size="lg"
              block
              className="border-transparent text-soft"
              onClick={() => {
                setD((prev) => ({ ...prev, injuries: "", dietNotes: "" }));
                next();
              }}
            >
              跳过，直接生成计划
            </Button>
          )}
        </div>
      }
    >
      <div className="mb-8 -mt-1" aria-label={`第 ${step + 1} 步，共 ${STEPS} 步`}>
        <ProgressBar value={step + 1} max={STEPS} />
      </div>

      {step === 0 && (
        <div className="flex flex-col gap-6">
          <Field label="怎么称呼你">
            <TextInput value={d.name} onChange={(v) => set("name", v)} placeholder="名字或昵称" maxLength={20} autoFocus enterKeyHint="next" />
          </Field>
          <Field label="性别" hint="用来估算基础代谢">
            <Segmented
              label="性别"
              value={d.sex}
              onChange={(v) => set("sex", v)}
              options={[
                { value: "male", label: "男" },
                { value: "female", label: "女" },
              ]}
            />
          </Field>
        </div>
      )}

      {step === 1 && (
        <div className="flex flex-col gap-8">
          <Field label="出生年份" hint={`今年 ${THIS_YEAR - d.birthYear} 岁`}>
            <NumberInput label="出生年份" value={d.birthYear} onChange={(v) => set("birthYear", v)} min={1940} max={THIS_YEAR - 12} unit="年" />
          </Field>
          <Field label="身高">
            <NumberInput label="身高" value={d.heightCm} onChange={(v) => set("heightCm", v)} min={120} max={230} unit="厘米" />
          </Field>
          <Field label="现在的体重" hint="早上空腹称的最准">
            <NumberInput label="体重" value={d.weightKg} onChange={(v) => set("weightKg", v)} step={0.1} min={30} max={250} unit="公斤" />
          </Field>
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-8">
          <div role="radiogroup" aria-label="目标" className="flex flex-col gap-2">
            {PHASES.map((p) => {
              const on = d.phase === p.value;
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
                  <span className={cn("text-[17px]", on ? "font-semibold text-ink" : "text-ink")}>{p.title}</span>
                  <span className="mt-0.5 text-[13px] text-soft">{p.sub}</span>
                </button>
              );
            })}
          </div>
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[15px] text-ink">目标体重</span>
              <Chip
                selected={d.goalWeightKg !== null}
                onClick={() => set("goalWeightKg", d.goalWeightKg === null ? Math.round(d.weightKg + (d.phase === "cut" ? -5 : d.phase === "bulk" ? 4 : 0)) : null)}
              >
                {d.goalWeightKg === null ? "设一个" : "不设了"}
              </Chip>
            </div>
            {d.goalWeightKg !== null && (
              <div className="mt-5">
                <NumberInput label="目标体重" value={d.goalWeightKg} onChange={(v) => set("goalWeightKg", v)} step={0.5} min={30} max={250} unit="公斤" />
              </div>
            )}
            {d.goalWeightKg === null && <p className="mt-2 text-[13px] text-soft">可以不设，之后看体重曲线就好。</p>}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="flex flex-col gap-3">
          <DayPicker label="去健身房的日子" value={d.trainDays} onChange={(v) => set("trainDays", v)} />
          <p className={cn("text-[13px]", valid ? "text-soft" : "text-warn")}>
            {d.trainDays.length < 2
              ? "至少选两天"
              : d.trainDays.length > 6
                ? "最多选六天，留一天休息"
                : `每周 ${d.trainDays.length} 天。计划会按这几天排。`}
          </p>
        </div>
      )}

      {step === 4 && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap gap-2">
            {SPORT_KINDS.map((k) => (
              <Chip
                key={k}
                selected={d.sports[k] !== undefined}
                onClick={() => {
                  const sports = { ...d.sports };
                  if (sports[k] === undefined) sports[k] = [];
                  else delete sports[k];
                  set("sports", sports);
                }}
              >
                {SPORT_NAMES[k]}
              </Chip>
            ))}
          </div>
          {SPORT_KINDS.filter((k) => d.sports[k] !== undefined).map((k) => (
            <div key={k}>
              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-[15px] text-ink">{SPORT_NAMES[k]}一般在</span>
                {(d.sports[k] ?? []).length === 0 && <span className="text-[13px] text-warn">选至少一天</span>}
              </div>
              <DayPicker label={`${SPORT_NAMES[k]}的日子`} value={d.sports[k] ?? []} onChange={(v) => set("sports", { ...d.sports, [k]: v })} />
            </div>
          ))}
          <p className="text-[13px] text-soft">
            {Object.keys(d.sports).length === 0 ? "都不做也没关系，直接下一步。" : "练腿的日子会尽量避开这些运动的当天和前一天。"}
          </p>
        </div>
      )}

      {step === 5 && (
        <div className="flex flex-col gap-6">
          <Field label="旧伤或不想做的动作">
            <TextArea value={d.injuries} onChange={(v) => set("injuries", v)} placeholder="比如：左膝做深蹲会疼" />
          </Field>
          <Field label="饮食忌口或偏好">
            <TextArea value={d.dietNotes} onChange={(v) => set("dietNotes", v)} placeholder="比如：不吃辣，乳糖不耐" />
          </Field>
        </div>
      )}
    </Page>
  );
}

interface SummaryProps {
  draft: Draft;
  /** When the plan is built; also the profile's createdAt. */
  now: number;
  back: () => void;
  onStart: (profile: Profile, plan: ReturnType<typeof buildPlan>) => void;
  saving: boolean;
  saveError: unknown;
}

function Summary({ draft, now, back, onStart, saving, saveError }: SummaryProps) {
  const result = useMemo(() => {
    const profile = toProfile(draft, now);
    try {
      const plan = buildPlan(profile, now);
      const t = targets(profile, profile.startWeightKg, new Date(now).getFullYear());
      return { profile, plan, t, error: null };
    } catch (error) {
      return { profile, plan: null, t: null, error };
    }
  }, [draft, now]);

  const days = result.plan ? [...result.plan.days].sort((a, b) => WEEK_ORDER.indexOf(a.weekday) - WEEK_ORDER.indexOf(b.weekday)) : [];

  return (
    <Page
      title="你的计划"
      back={back}
      footer={
        result.plan && (
          <Button size="lg" block disabled={saving} onClick={() => result.plan && onStart(result.profile, result.plan)}>
            就按这个开始
          </Button>
        )
      }
    >
      {result.error !== null && <ErrorNote error={result.error} title="生成计划失败" />}
      {result.plan && result.t && (
        <div className="flex flex-col gap-8">
          <div className="grid grid-cols-2 gap-4">
            <Stat value={result.t.kcal} unit="千卡" label="每天热量" />
            <Stat value={Math.round(result.t.proteinG)} unit="克" label="每天蛋白质" />
          </div>
          <div>
            <p className="mb-3 text-[13px] text-soft">
              {result.plan.name}
            </p>
            <List>
              {days.map((day) => (
                <Row
                  key={day.id}
                  title={day.name}
                  detail={WEEKDAY_NAMES[day.weekday]}
                  sub={day.items.map((i) => exercise(i.exerciseId).name).join("、")}
                />
              ))}
            </List>
          </div>
          <p className="text-[13px] leading-relaxed text-soft">每次训练会根据上一次的成绩自动给出重量和次数。计划之后可以在“我的”里调整。</p>
          {saveError !== null && <ErrorNote error={saveError} title="保存失败" />}
        </div>
      )}
    </Page>
  );
}
