import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { db, useActivePlan, useLive, useProfile } from "../../db";
import { useToday } from "../../app/useToday";
import { addDays, weekStart } from "../../domain/dates";
import { sumMeals } from "../../domain/nutrition";
import type { Day, PlanDay } from "../../domain/types";
import { Button, ErrorNote, List, Page, Row, Stat } from "../../ui";
import { WeightSheet } from "../body/WeightSheet";
import { dailyTargets, mealsOn } from "../nutrition/data";
import { ensureReview } from "../review/data";
import { latestOpenWorkout, startWorkout } from "../training/data";
import {
  dateLine,
  greeting,
  hasLastWeek,
  isReviewDay,
  markReviewSeen,
  reviewSeen,
  statusLine,
  todayState,
  weekProgress,
  type TodayState,
} from "./today";

/** Everything the home page reads except the targets, in one live query. */
async function loadToday(day: Day, monday: Day) {
  const sunday = addDays(monday, 6);
  const [workouts, open, activities, meals, todayLog, lastWeight, lastWaist, lastReview] = await Promise.all([
    db.workouts.where("date").between(monday, sunday, true, true).toArray(),
    latestOpenWorkout(),
    db.activities.where("date").between(monday, sunday, true, true).toArray(),
    mealsOn(day),
    db.bodyLogs.where("date").equals(day).first(),
    db.bodyLogs.orderBy("date").reverse().filter((l) => l.weightKg !== undefined).first(),
    db.bodyLogs.orderBy("date").reverse().filter((l) => l.waistCm !== undefined).first(),
    db.reviews.where("weekStart").equals(addDays(monday, -7)).first(),
  ]);
  return {
    workouts,
    open,
    activities,
    eaten: sumMeals(meals),
    todayLog,
    lastWeightKg: lastWeight?.weightKg,
    lastWaistCm: lastWaist?.waistCm,
    hasLastReview: lastReview !== undefined,
  };
}

export default function TodayPage() {
  const navigate = useNavigate();
  const profile = useProfile();
  const plan = useActivePlan();
  const day = useToday();
  const monday = weekStart(day);
  const lastMonday = addDays(monday, -7);
  const { data, error: loadError } = useLive(() => loadToday(day, monday), [day, monday]);
  // Read on its own: when the targets cannot be computed, only the calorie block shows the error.
  const target = useLive(() => dailyTargets(day), [day]);
  const [weighing, setWeighing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<{ title: string; error: unknown } | null>(null);
  const [seen, setSeen] = useState(() => reviewSeen(window.localStorage));

  // Early in the week, make sure last week's review exists so the row below can point to it.
  const wantsReview = profile ? isReviewDay(day) && hasLastWeek(profile, monday) : false;
  useEffect(() => {
    if (!wantsReview) return;
    ensureReview(lastMonday).catch((e: unknown) => setError({ title: "生成上周复盘失败", error: e }));
  }, [wantsReview, lastMonday]);

  if (!profile || plan === undefined || (data === undefined && loadError === null)) return null;
  if (target.data === undefined && target.error === null) return null;

  const title = `${greeting(new Date().getHours())}，${profile.name}`;
  if (data === undefined) {
    return (
      <Page title={title}>
        <ErrorNote error={loadError} title="读取今天的记录失败" />
      </Page>
    );
  }

  const state = todayState({ day, plan, profile, todayWorkouts: data.workouts.filter((w) => w.date === day), open: data.open });
  const status = statusLine(state, day);
  const week = weekProgress(monday, plan, data.workouts, data.activities);
  const needsWeight = data.todayLog?.weightKg === undefined;
  const showReview = wantsReview && data.hasLastReview && seen !== lastMonday;
  const protein = Math.round(data.eaten.proteinG);

  const start = async (planDay: PlanDay) => {
    setStarting(true);
    setError(null);
    try {
      const { id } = await startWorkout(planDay, day, Date.now());
      navigate(`/training/workout/${id}`);
    } catch (e) {
      setError({ title: "开始训练失败", error: e });
      setStarting(false);
    }
  };

  const openReview = () => {
    markReviewSeen(window.localStorage, lastMonday);
    setSeen(lastMonday);
    navigate("/me/review");
  };

  return (
    <Page title={title} footer={primaryAction(state, day, starting, (d) => void start(d))}>
      <div className="flex flex-col gap-10">
        <section>
          <p className="num text-[14px] text-soft">{dateLine(day)}</p>
          <h2 className="font-display mt-1.5 text-[28px] leading-tight">{status.title}</h2>
          {status.sub && <p className="mt-1.5 text-[15px] text-soft">{status.sub}</p>}
        </section>

        {error !== null && <ErrorNote error={error.error} title={error.title} />}

        {target.data === undefined ? (
          <ErrorNote error={target.error} title="算不出今天的目标" />
        ) : (
          <Link
            to="/nutrition"
            aria-label={`今天吃了 ${data.eaten.kcal} 千卡，目标 ${target.data.targets.kcal} 千卡；蛋白质 ${protein} 克，目标 ${target.data.targets.proteinG} 克。打开饮食页`}
            className="press grid grid-cols-2 gap-4 rounded-2xl bg-surface p-5 active:bg-line/60"
          >
            <Stat value={data.eaten.kcal} label={<OutOf label="今天吃了" target={target.data.targets.kcal} unit="千卡" />} />
            <Stat value={protein} label={<OutOf label="蛋白质" target={target.data.targets.proteinG} unit="克" />} />
          </Link>
        )}

        <div className="grid grid-cols-2 gap-4 px-5">
          <Stat size="md" value={week.workoutsDone} unit={`/ ${week.workoutsPlanned} 次`} label="本周训练" />
          <Stat size="md" value={week.sportSessions} unit="次" label="本周运动" />
        </div>

        {(needsWeight || showReview) && (
          <List>
            {needsWeight && <Row title="记今天的体重" onClick={() => setWeighing(true)} />}
            {showReview && <Row title="上周复盘出来了" onClick={openReview} />}
          </List>
        )}
      </div>

      <WeightSheet
        open={weighing}
        onClose={() => setWeighing(false)}
        day={day}
        current={data.todayLog}
        lastWeightKg={data.lastWeightKg ?? profile.startWeightKg}
        lastWaistCm={data.lastWaistCm}
      />
    </Page>
  );
}

/** "今天吃了 / 2200 千卡": the label of an eaten amount with its target, kept on one line. */
function OutOf({ label, target, unit }: { label: string; target: number; unit: string }) {
  return (
    <span className="whitespace-nowrap">
      {label} / <span className="num">{target}</span> {unit}
    </span>
  );
}

/** The one primary button of the day; none once today's workout is done. */
function primaryAction(state: TodayState, day: Day, starting: boolean, onStart: (d: PlanDay) => void): ReactNode {
  switch (state.kind) {
    case "open":
      return (
        <Button size="lg" block to={`/training/workout/${state.workout.id}`}>
          {state.workout.date === day ? "继续今天的训练" : "继续这次训练"}
        </Button>
      );
    case "train":
      return (
        <Button size="lg" block disabled={starting} onClick={() => onStart(state.planDay)}>
          开始今天的训练
        </Button>
      );
    case "sport":
    case "rest":
      return (
        <Button size="lg" block to="/training/activity">
          记一次运动
        </Button>
      );
    case "no-plan":
      return (
        <Button size="lg" block to="/me/plan">
          去生成训练计划
        </Button>
      );
    case "done":
      return undefined;
  }
}
