import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { completeOnboarding } from "../../db";
import { today, WEEKDAY_NAMES } from "../../domain/dates";
import { exercise } from "../../domain/exercises";
import { targets } from "../../domain/nutrition";
import { buildPlan } from "../../domain/plan";
import type { Profile } from "../../domain/types";
import { Button, ErrorNote, List, Page, ProgressBar, Row, Stat } from "../../ui";
import { BodyFields, GoalFields, NameSexFields, NotesFields, SportsFields, TrainDaysField } from "./ProfileFields";
import { draftToProfile, INITIAL_DRAFT, sportsValid, trainDaysValid, type ProfileDraft } from "./profileDraft";
import { WEEK_ORDER } from "./weekOrder";

const STEPS = 6;

export default function WelcomePage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [d, setD] = useState<ProfileDraft>(INITIAL_DRAFT);
  const [planAt, setPlanAt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const set = <K extends keyof ProfileDraft>(k: K, v: ProfileDraft[K]) => setD((prev) => ({ ...prev, [k]: v }));

  const valid = [
    d.name.trim().length > 0,
    true,
    true,
    trainDaysValid(d.trainDays),
    sportsValid(d.sports),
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
          {step === 0 && (
            <Button variant="ghost" size="lg" block className="border-transparent text-soft" to="/account">
              已有账号？登录
            </Button>
          )}
        </div>
      }
    >
      <div className="mb-8 -mt-1" aria-label={`第 ${step + 1} 步，共 ${STEPS} 步`}>
        <ProgressBar value={step + 1} max={STEPS} />
      </div>

      {step === 0 && <NameSexFields draft={d} set={set} autoFocus />}
      {step === 1 && <BodyFields draft={d} set={set} withWeight />}
      {step === 2 && <GoalFields draft={d} set={set} weightKg={d.weightKg} />}
      {step === 3 && <TrainDaysField draft={d} set={set} />}
      {step === 4 && <SportsFields draft={d} set={set} />}
      {step === 5 && <NotesFields draft={d} set={set} />}
    </Page>
  );
}

interface SummaryProps {
  draft: ProfileDraft;
  /** When the plan is built; also the profile's createdAt. */
  now: number;
  back: () => void;
  onStart: (profile: Profile, plan: ReturnType<typeof buildPlan>) => void;
  saving: boolean;
  saveError: unknown;
}

function Summary({ draft, now, back, onStart, saving, saveError }: SummaryProps) {
  const result = useMemo(() => {
    const profile = draftToProfile(draft, now);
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
