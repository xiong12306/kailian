import { useRef, useState, type ReactNode, type TouchEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useLive, useSettings } from "../../db";
import { useToday } from "../../app/useToday";
import { addDays, fromDay, WEEKDAY_NAMES } from "../../domain/dates";
import { sumMeals } from "../../domain/nutrition";
import type { Day, Meal, Targets } from "../../domain/types";
import { Button, cn, Empty, ErrorNote, List, Page, ProgressBar, ProgressRing, Row, Sheet } from "../../ui";
import { AddMeal } from "./AddMeal";
import { activityKcalOn, dailyTargets, mealsOfWeek, mealsOn, weekAverage } from "./data";
import { EditMeal } from "./EditMeal";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function dayLabel(day: Day, now: Day): string {
  if (day === now) return "今天";
  if (day === addDays(now, -1)) return "昨天";
  const d = fromDay(day);
  const year = d.getFullYear() === fromDay(now).getFullYear() ? "" : `${d.getFullYear()}年`;
  return `${year}${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAY_NAMES[d.getDay()]}`;
}

const timeOf = (at: number) => {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

const g = (n: number) => String(Math.round(n));

export default function NutritionPage() {
  const now = useToday();
  const [params, setParams] = useSearchParams();
  const asked = params.get("day");
  const day = asked !== null && DAY_RE.test(asked) && asked <= now ? asked : now;
  const setDay = (d: Day) => setParams(d === now ? {} : { day: d }, { replace: true });

  const settings = useSettings();
  const target = useLive(() => dailyTargets(day), [day]);
  const view = useLive(
    async () => ({ meals: await mealsOn(day), week: await mealsOfWeek(day), burned: await activityKcalOn(day) }),
    [day],
  );
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Meal | null>(null);

  const loading = (l: { data: unknown; error: unknown }) => l.data === undefined && l.error === null;
  if (settings === undefined || loading(target) || loading(view)) return null;

  return (
    <Page
      title="饮食"
      footer={
        <Button size="lg" block onClick={() => setAdding(true)}>
          记一餐
        </Button>
      }
    >
      <DayNav day={day} now={now} onChange={setDay} />

      {view.data === undefined ? (
        <ErrorNote error={view.error} title="读取饮食记录失败" />
      ) : (
        <>
          <Swipe onPrev={() => setDay(addDays(day, -1))} onNext={day < now ? () => setDay(addDays(day, 1)) : undefined}>
            {target.data !== undefined ? (
              <Summary eaten={sumMeals(view.data.meals)} target={target.data.targets} />
            ) : (
              <ErrorNote error={target.error} title="算不出今天的目标" />
            )}
          </Swipe>

          {(view.data.burned > 0 || target.data?.reason) && (
            <div className="mt-6 flex flex-col gap-1 text-[13px] leading-relaxed text-soft">
              {view.data.burned > 0 && (
                <p>
                  {day === now ? "今天" : "这天"}运动消耗约 <span className="num">{view.data.burned}</span> 千卡，目标没有算进去
                </p>
              )}
              {target.data?.reason && <p>{target.data.reason}</p>}
            </div>
          )}

          <div className="mt-8">
            {view.data.meals.length === 0 ? (
              <Empty text={day === now ? "今天还没有记录。" : "这天没有记录。"} />
            ) : (
              <List>
                {view.data.meals.map((m) => (
                  <Row
                    key={m.id}
                    title={m.name}
                    sub={`${timeOf(m.at)} · 蛋白质 ${g(m.proteinG)} 克${m.source === "photo" ? " · 拍照估算" : ""}`}
                    detail={`${m.kcal} 千卡`}
                    onClick={() => setEditing(m)}
                  />
                ))}
              </List>
            )}
            <WeekLine meals={view.data.week} day={day} />
          </div>
        </>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title={day === now ? "记一餐" : `记一餐 · ${dayLabel(day, now)}`}>
        <AddMeal day={day} settings={settings} onDone={() => setAdding(false)} />
      </Sheet>
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title="修改这一餐">
        {editing && <EditMeal meal={editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </Page>
  );
}

function DayNav({ day, now, onChange }: { day: Day; now: Day; onChange: (d: Day) => void }) {
  const arrow = "press flex h-11 w-11 items-center justify-center rounded-full text-soft active:bg-surface disabled:opacity-25";
  return (
    <div className="-mx-3 -mt-2 mb-4 flex items-center justify-between">
      <button type="button" className={arrow} onClick={() => onChange(addDays(day, -1))} aria-label="前一天">
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M12.5 4.5 7 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        className={cn("h-11 px-3 text-[15px]", day === now ? "font-semibold text-ink" : "text-ink")}
        onClick={() => onChange(now)}
        disabled={day === now}
        aria-label={day === now ? "今天" : `${dayLabel(day, now)}，点一下回到今天`}
      >
        {dayLabel(day, now)}
      </button>
      <button type="button" className={arrow} onClick={() => onChange(addDays(day, 1))} disabled={day >= now} aria-label="后一天">
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <path d="m7.5 4.5 5.5 5.5-5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}

/** Horizontal swipe on the summary moves a day back or forward. */
function Swipe({ onPrev, onNext, children }: { onPrev: () => void; onNext?: () => void; children: ReactNode }) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    start.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx > 0) onPrev();
    else onNext?.();
  };
  return (
    <div onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {children}
    </div>
  );
}

function Summary({ eaten, target }: { eaten: Targets; target: Targets }) {
  const left = target.kcal - eaten.kcal;
  return (
    <div className="flex items-center gap-6">
      <ProgressRing value={eaten.kcal / target.kcal} label={`热量 ${eaten.kcal} / ${target.kcal} 千卡`} size={150} stroke={10}>
        <span className="font-display num text-[40px] leading-none text-ink">{eaten.kcal}</span>
        <span className="mt-1.5 text-[13px] text-soft">
          / <span className="num">{target.kcal}</span> 千卡
        </span>
      </ProgressRing>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <p className="text-[15px] text-ink">
          {left >= 0 ? (
            <>
              还能吃 <span className="num font-semibold">{left}</span> 千卡
            </>
          ) : (
            <>
              超出 <span className="num font-semibold">{-left}</span> 千卡
            </>
          )}
        </p>
        <ProgressBar label="蛋白质" detail={`${g(eaten.proteinG)} / ${target.proteinG} 克`} value={eaten.proteinG} max={target.proteinG} />
        <ProgressBar label="碳水" detail={`${g(eaten.carbG)} / ${target.carbG} 克`} value={eaten.carbG} max={target.carbG} />
        <ProgressBar label="脂肪" detail={`${g(eaten.fatG)} / ${target.fatG} 克`} value={eaten.fatG} max={target.fatG} />
      </div>
    </div>
  );
}

function WeekLine({ meals, day }: { meals: Meal[]; day: Day }) {
  const avg = weekAverage(meals, day);
  if (!avg) return null;
  return (
    <p className="mt-4 px-1 text-[13px] text-soft">
      本周日均 <span className="num text-ink">{avg.kcal}</span> 千卡 · 蛋白质 <span className="num text-ink">{avg.proteinG}</span> 克 · 记了{" "}
      <span className="num">{avg.days}</span> 天
    </p>
  );
}
