import { useState } from "react";
import { replaceActivePlan, updatePlan, useActivePlan, useProfile } from "../../db";
import { WEEKDAY_NAMES } from "../../domain/dates";
import { exercise } from "../../domain/exercises";
import { buildPlan } from "../../domain/plan";
import type { Plan, PlanDay, Profile, Weekday } from "../../domain/types";
import { Button, Empty, ErrorNote, List, Page, Row, Segmented, Sheet, useToast } from "../../ui";
import { WEEK_ORDER } from "../onboarding/weekOrder";

/** Moves a day to a weekday; a day already on that weekday swaps to the old one. */
function moveDay(plan: Plan, dayId: string, to: Weekday): Plan {
  const moving = plan.days.find((d) => d.id === dayId);
  if (!moving) throw new Error(`计划里没有这一天：${dayId}`);
  const from = moving.weekday;
  return {
    ...plan,
    days: plan.days.map((d) => (d.id === dayId ? { ...d, weekday: to } : d.weekday === to ? { ...d, weekday: from } : d)),
  };
}

export default function PlanPage() {
  const plan = useActivePlan();
  const profile = useProfile();
  const toast = useToast();
  const [editing, setEditing] = useState<PlanDay | null>(null);
  const [confirmRebuild, setConfirmRebuild] = useState(false);
  const [error, setError] = useState<{ title: string; error: unknown } | null>(null);

  if (plan === undefined || !profile) return null;

  const rebuild = async (p: Profile) => {
    setConfirmRebuild(false);
    setError(null);
    try {
      await replaceActivePlan(buildPlan(p, Date.now()));
      toast("已按你的资料重新生成计划");
    } catch (e) {
      setError({ title: "重新生成失败", error: e });
    }
  };

  const move = async (day: PlanDay, to: Weekday) => {
    if (!plan) return;
    setEditing(null);
    setError(null);
    try {
      await updatePlan(moveDay(plan, day.id, to));
    } catch (e) {
      setError({ title: "保存失败", error: e });
    }
  };

  const days = plan ? [...plan.days].sort((a, b) => WEEK_ORDER.indexOf(a.weekday) - WEEK_ORDER.indexOf(b.weekday)) : [];

  return (
    <Page
      title="我的计划"
      back="/me"
      footer={
        plan && (
          <Button variant="ghost" size="lg" block onClick={() => setConfirmRebuild(true)}>
            按我的资料重新生成
          </Button>
        )
      }
    >
      {error && (
        <div className="mb-6">
          <ErrorNote error={error.error} title={error.title} />
        </div>
      )}
      {plan === null ? (
        <Empty text="还没有训练计划。" actionLabel="按我的资料生成计划" onAction={() => rebuild(profile)} />
      ) : (
        <div className="flex flex-col gap-8">
          <p className="-mt-2 text-[13px] text-soft">
            {plan.name}。点星期可以把这一天换到别的日子。
          </p>
          {days.map((day) => (
            <section key={day.id}>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-display text-[22px]">{day.name}</h2>
                <button
                  type="button"
                  onClick={() => setEditing(day)}
                  className="press -mr-2 flex h-11 items-center rounded-full px-3 text-[15px] text-accent"
                  aria-label={`${day.name}，${WEEKDAY_NAMES[day.weekday]}，换一天`}
                >
                  {WEEKDAY_NAMES[day.weekday]}
                </button>
              </div>
              <List>
                {day.items.map((item, i) => (
                  <Row
                    key={`${item.exerciseId}-${i}`}
                    title={exercise(item.exerciseId).name}
                    detail={`${item.sets} 组 × ${item.repMin}–${item.repMax} 次`}
                  />
                ))}
              </List>
            </section>
          ))}
        </div>
      )}

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing ? `${editing.name} 换到哪天` : undefined}>
        {editing && (
          <>
            <Segmented
              label="星期"
              value={editing.weekday}
              onChange={(w) => move(editing, w)}
              options={WEEK_ORDER.map((w) => ({ value: w, label: WEEKDAY_NAMES[w].slice(1) }))}
            />
            <p className="mt-4 text-[13px] text-soft">如果那天已经有训练，两天会对调。</p>
          </>
        )}
      </Sheet>

      <Sheet open={confirmRebuild} onClose={() => setConfirmRebuild(false)} title="重新生成计划">
        <p className="text-[15px] leading-relaxed text-soft">会按你现在的资料重新排一份计划，替换当前计划。已经记下的训练不受影响。</p>
        <div className="mt-6 flex flex-col gap-2">
          <Button size="lg" block onClick={() => rebuild(profile)}>
            替换成新计划
          </Button>
          <Button variant="ghost" size="lg" block className="border-transparent" onClick={() => setConfirmRebuild(false)}>
            取消
          </Button>
        </div>
      </Sheet>
    </Page>
  );
}
