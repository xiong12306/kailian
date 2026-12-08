import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { db, useActivePlan, useLive, useProfile } from "../../db";
import { useToday } from "../../app/useToday";
import { addDays, fromDay, weekdayOf, weekStart, WEEKDAY_NAMES } from "../../domain/dates";
import { exercise } from "../../domain/exercises";
import { SPORT_NAMES } from "../../domain/plan";
import type { Day, PlanDay, Profile, SportKind } from "../../domain/types";
import { Button, cn, Empty, ErrorNote, List, Page, Row, Sheet } from "../../ui";
import { latestOpenWorkout, shortDay, startWorkout } from "./data";

interface WeekCell {
  day: Day;
  planDay?: PlanDay;
  sports: SportKind[];
  /** Name of a finished workout that day, if any. */
  trained?: string;
  played: boolean;
}

function sportsOn(profile: Profile, day: Day): SportKind[] {
  const w = weekdayOf(day);
  return profile.sports.filter((s) => s.weekdays.includes(w)).map((s) => s.kind);
}

export default function TrainingPage() {
  const navigate = useNavigate();
  const plan = useActivePlan();
  const profile = useProfile();
  const day = useToday();
  const monday = weekStart(day);
  const { data: week, error: weekError } = useLive(async () => {
    const sunday = addDays(monday, 6);
    const [workouts, activities, open] = await Promise.all([
      db.workouts.where("date").between(monday, sunday, true, true).toArray(),
      db.activities.where("date").between(monday, sunday, true, true).toArray(),
      latestOpenWorkout(),
    ]);
    return { workouts, activities, open };
  }, [monday]);
  const [picking, setPicking] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  if (plan === undefined || !profile || week === undefined && weekError === null) return null;

  const start = async (planDay: PlanDay) => {
    setPicking(false);
    setStarting(true);
    setError(null);
    try {
      const { id } = await startWorkout(planDay, day, Date.now());
      navigate(`/training/workout/${id}`);
    } catch (e) {
      setError(e);
      setStarting(false);
    }
  };

  const entries = (
    <List>
      <Row title="动作库" sub="所有动作的演示和要点" to="/training/exercises" />
      <Row title="训练历史" to="/training/history" />
      <Row title="记一次运动" sub="篮球、羽毛球、跑步这些" to="/training/activity" />
    </List>
  );

  if (plan === null) {
    return (
      <Page title="训练">
        <Empty text="还没有训练计划。" actionLabel="去生成计划" to="/me/plan" />
        {entries}
      </Page>
    );
  }

  const cells: WeekCell[] = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i);
    return {
      day: d,
      planDay: plan.days.find((p) => p.weekday === weekdayOf(d)),
      sports: sportsOn(profile, d),
      trained: week?.workouts.find((w) => w.date === d && w.finishedAt !== undefined)?.name,
      played: week?.activities.some((a) => a.date === d) ?? false,
    };
  });

  const todayWorkouts = week?.workouts.filter((w) => w.date === day) ?? [];
  // The unfinished workout of any day comes first: a new one only starts once it is done.
  const open = week?.open;
  const finished = todayWorkouts.filter((w) => w.finishedAt !== undefined);
  const todayPlan = plan.days.find((p) => p.weekday === weekdayOf(day));
  const todaySports = sportsOn(profile, day);

  // The next planned day after today, up to a week ahead.
  let next: { day: Day; planDay: PlanDay } | undefined;
  for (let i = 1; i <= 7 && !next; i++) {
    const d = addDays(day, i);
    const p = plan.days.find((x) => x.weekday === weekdayOf(d));
    if (p) next = { day: d, planDay: p };
  }

  let footer;
  let body;
  if (open && open.date !== day) {
    footer = (
      <Button size="lg" block to={`/training/workout/${open.id}`}>
        继续这次训练
      </Button>
    );
    body = (
      <section>
        <h2 className="font-display text-[24px]">{open.name}</h2>
        <p className="mt-1 text-[15px] text-soft">{shortDay(open.date)} 开始的这次还没结束，先把它练完或结束，再开始新的训练。</p>
      </section>
    );
  } else if (open) {
    footer = (
      <Button size="lg" block to={`/training/workout/${open.id}`}>
        继续今天的训练
      </Button>
    );
    body = (
      <section>
        <h2 className="font-display text-[24px]">{open.name}</h2>
        <p className="mt-1 text-[15px] text-soft">今天这次还没练完，接着上次的进度继续。</p>
      </section>
    );
  } else if (finished.length > 0) {
    body = (
      <section>
        <h2 className="font-display text-[24px]">今天练过了</h2>
        <List className="mt-3">
          {finished.map((w) => (
            <Row key={w.id} title={w.name} sub="看这次的总结" to={`/training/workout/${w.id}`} />
          ))}
        </List>
      </section>
    );
  } else if (todayPlan) {
    footer = (
      <Button size="lg" block disabled={starting} onClick={() => void start(todayPlan)}>
        开始今天的训练
      </Button>
    );
    body = (
      <section>
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-[24px]">今天练{todayPlan.name}</h2>
          <span className="num text-[13px] text-soft">{todayPlan.items.length} 个动作</span>
        </div>
        <List className="mt-3">
          {todayPlan.items.map((item, i) => (
            <Row
              key={`${item.exerciseId}-${i}`}
              title={exercise(item.exerciseId).name}
              detail={`${item.sets} × ${item.repMin}–${item.repMax}`}
              to={`/training/exercise/${item.exerciseId}`}
            />
          ))}
        </List>
      </section>
    );
  } else {
    footer = (
      <Button variant="ghost" size="lg" block disabled={starting} onClick={() => setPicking(true)}>
        今天也想练
      </Button>
    );
    const rest = todaySports.length > 0 ? `今天有${todaySports.map((s) => SPORT_NAMES[s]).join("、")}，不安排力量。` : "今天休息。";
    const nextText = next
      ? `下一次训练是${next.day === addDays(day, 1) ? "明天" : WEEKDAY_NAMES[weekdayOf(next.day)]}的${next.planDay.name}。`
      : "";
    body = (
      <section>
        <h2 className="font-display text-[24px]">{rest}</h2>
        {nextText && <p className="mt-1 text-[15px] text-soft">{nextText}</p>}
      </section>
    );
  }

  return (
    <Page title="训练" footer={footer}>
      <WeekStrip cells={cells} today={day} />
      <div className="mt-8 flex flex-col gap-8">
        {weekError !== null && <ErrorNote error={weekError} title="读取本周记录失败" />}
        {error !== null && <ErrorNote error={error} title="开始训练失败" />}
        {body}
        {entries}
      </div>

      <Sheet open={picking} onClose={() => setPicking(false)} title="今天练哪一天的内容">
        <List>
          {[...plan.days]
            .sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7))
            .map((p) => (
              <Row
                key={p.id}
                title={p.name}
                sub={p.items.map((i) => exercise(i.exerciseId).name).join("、")}
                detail={WEEKDAY_NAMES[p.weekday]}
                onClick={() => void start(p)}
              />
            ))}
        </List>
      </Sheet>
    </Page>
  );
}

function WeekStrip({ cells, today: day }: { cells: WeekCell[]; today: Day }) {
  return (
    <ol className="grid grid-cols-7 gap-1" aria-label="本周">
      {cells.map((c) => {
        const isToday = c.day === day;
        const past = c.day < day;
        const name = c.planDay?.name ?? c.trained;
        const label = name ? name.replace(/\s+/g, "") : c.sports.length ? SPORT_NAMES[c.sports[0]] : "休息";
        const done = name ? c.trained !== undefined : c.played;
        const date = fromDay(c.day).getDate();
        return (
          <li
            key={c.day}
            aria-current={isToday ? "date" : undefined}
            aria-label={`${WEEKDAY_NAMES[weekdayOf(c.day)]}，${label}${done ? "，已完成" : ""}`}
            className={cn(
              "flex flex-col items-center gap-1 rounded-2xl py-2.5",
              isToday ? "bg-surface" : "",
            )}
          >
            <span className={cn("text-[12px]", isToday ? "text-accent" : "text-soft")}>{WEEKDAY_NAMES[weekdayOf(c.day)].slice(1)}</span>
            <span className={cn("font-display num text-[20px] leading-none", isToday ? "text-ink" : past ? "text-soft" : "text-ink")}>{date}</span>
            <span
              className={cn(
                "max-w-full truncate px-0.5 text-[11px]",
                done ? "text-good" : c.planDay && !past ? "text-ink" : "text-soft",
              )}
            >
              {label}
            </span>
            <span className={cn("h-1.5 w-1.5 rounded-full", done ? "bg-good" : "bg-transparent")} aria-hidden="true" />
          </li>
        );
      })}
    </ol>
  );
}
