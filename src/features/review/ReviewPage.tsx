import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { db, useProfile, useSettings } from "../../db";
import { addDays, today, toDay, weekdayOf, weekStart } from "../../domain/dates";
import type { Day, Review, Settings } from "../../domain/types";
import { Button, ErrorNote, Page, Stat, useToast } from "../../ui";
import { fmt1, shortDay, signed1 } from "../body/format";
import { adviseReview, aiConfigured, ensureReview, recomputeReview } from "./data";
import { FindingList } from "./FindingList";

export default function ReviewPage() {
  const profile = useProfile();
  const [params, setParams] = useSearchParams();
  if (!profile) return null;

  const lastWeek = addDays(weekStart(today()), -7);
  const firstWeek = weekStart(toDay(new Date(profile.createdAt)));
  const week = params.get("week") ?? lastWeek;

  if (lastWeek < firstWeek) {
    return (
      <Page title="每周复盘" back="/me">
        <p className="py-14 text-center text-[15px] leading-relaxed text-soft">
          第一份复盘会在 {shortDay(addDays(firstWeek, 7))} 周一出来，总结你这一周的训练、饮食和体重。
        </p>
      </Page>
    );
  }
  if (!isWeekStart(week) || week > lastWeek) {
    return (
      <Page title="每周复盘" back="/me">
        <ErrorNote title="打不开这一周" error={`链接里的 week=${week} 不是一个已经过完的周一`} />
      </Page>
    );
  }

  const go = (w: Day) => setParams(w === lastWeek ? {} : { week: w }, { replace: true });
  return (
    <WeekReview
      key={week}
      week={week}
      label={week === lastWeek ? "上周" : week === addDays(lastWeek, -7) ? "上上周" : undefined}
      onPrev={week > firstWeek ? () => go(addDays(week, -7)) : undefined}
      onNext={week < lastWeek ? () => go(addDays(week, 7)) : undefined}
    />
  );
}

function isWeekStart(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const d = new Date(`${day}T00:00:00`);
  return toDay(d) === day && weekdayOf(day) === 1;
}

interface WeekReviewProps {
  week: Day;
  label: string | undefined;
  onPrev: (() => void) | undefined;
  onNext: (() => void) | undefined;
}

function WeekReview({ week, label, onPrev, onNext }: WeekReviewProps) {
  const toast = useToast();
  const settings = useSettings();
  const review = useLiveQuery(async () => (await db.reviews.where("weekStart").equals(week).first()) ?? null, [week]);
  const [error, setError] = useState<{ title: string; error: unknown } | null>(null);
  const [recomputing, setRecomputing] = useState(false);

  useEffect(() => {
    ensureReview(week).catch((e: unknown) => setError({ title: "生成复盘失败", error: e }));
  }, [week]);

  const recompute = async () => {
    setRecomputing(true);
    setError(null);
    try {
      await recomputeReview(week);
      toast("已按现在的记录重新计算");
    } catch (e) {
      setError({ title: "重新计算失败", error: e });
    } finally {
      setRecomputing(false);
    }
  };

  return (
    <Page
      title="每周复盘"
      back="/me"
      action={
        review && (
          <Button variant="ghost" className="border-transparent text-soft" disabled={recomputing} onClick={recompute}>
            {recomputing ? "正在计算" : "重新计算"}
          </Button>
        )
      }
    >
      <WeekNav week={week} label={label} onPrev={onPrev} onNext={onNext} />
      {error && (
        <div className="mb-6">
          <ErrorNote error={error.error} title={error.title} />
        </div>
      )}
      {review && settings !== undefined && (
        <div className="flex flex-col gap-10">
          <Numbers review={review} />
          <FindingList findings={review.findings} />
          <Advice review={review} settings={settings} />
          <p className="text-[13px] leading-relaxed text-soft">
            按 {stamp(review.createdAt)} 时的记录算出。之后补记了这一周的内容，点右上角重新计算。
          </p>
        </div>
      )}
    </Page>
  );
}

function stamp(ms: number): string {
  const d = new Date(ms);
  return `${shortDay(toDay(d))} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function WeekNav({ week, label, onPrev, onNext }: WeekReviewProps) {
  const range = `${shortDay(week)} – ${shortDay(addDays(week, 6))}`;
  const arrow = "press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink disabled:opacity-25";
  return (
    <div className="-mx-3 mb-8 flex items-center justify-between">
      <button type="button" className={arrow} onClick={onPrev} disabled={!onPrev} aria-label="看前一周">
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M12.5 4.5 7 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div className="num text-center text-[15px]" aria-live="polite">
        {label && <span className="text-ink">{label} · </span>}
        <span className="text-soft">{range}</span>
      </div>
      <button type="button" className={arrow} onClick={onNext} disabled={!onNext} aria-label="看后一周">
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <path d="m7.5 4.5 5.5 5.5-5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}

function Numbers({ review }: { review: Review }) {
  const s = review.stats;
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-7">
      <Stat
        value={s.workoutsPlanned > 0 ? `${s.workoutsDone}/${s.workoutsPlanned}` : s.workoutsDone}
        unit="次"
        label="训练完成"
      />
      <Stat value={s.volumeKg.toLocaleString("zh-CN")} unit="kg" label="总容量" />
      {s.avgProteinG === undefined ? (
        <Stat value="—" label="这周没有记饮食" tone="text-soft" />
      ) : (
        <Stat value={Math.round(s.avgProteinG)} unit="g" label={`日均蛋白质，记了 ${s.daysWithMeals} 天`} />
      )}
      {s.weightChangeKg === undefined ? (
        <Stat value="—" label="体重记录不够，算不出变化" tone="text-soft" />
      ) : (
        <Stat value={signed1(s.weightChangeKg)} unit="kg" label={`体重变化，均值 ${fmt1(s.avgWeightKg as number)}kg`} />
      )}
    </div>
  );
}

function Advice({ review, settings }: { review: Review; settings: Settings | null }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const configured = settings !== null && aiConfigured(settings);

  const ask = async () => {
    setAsking(true);
    setError(null);
    try {
      if (!settings) throw new Error("还没有读到设置");
      await adviseReview(settings, review.weekStart);
    } catch (e) {
      setError(e);
    } finally {
      setAsking(false);
    }
  };

  return (
    <section className="flex flex-col gap-4">
      {review.aiText !== undefined && (
        <div>
          <div className="mb-2 text-[13px] text-soft">AI 的建议</div>
          <p className="whitespace-pre-wrap text-[16px] leading-relaxed text-ink">{review.aiText}</p>
        </div>
      )}
      {!configured ? (
        <p className="text-[14px] leading-relaxed text-soft">
          {review.aiText === undefined ? "填好 AI 接口后，可以让 AI 根据这一周给出下周的调整建议。" : "AI 接口现在没有配置。"}
          <Link to="/me/settings" className="ml-1 text-accent">
            去设置
          </Link>
        </p>
      ) : review.aiText === undefined ? (
        <Button size="lg" block disabled={asking} onClick={ask}>
          {asking ? "AI 正在看这一周的记录" : "让 AI 说说下周怎么调"}
        </Button>
      ) : (
        <div>
          <Button variant="ghost" disabled={asking} onClick={ask}>
            {asking ? "正在重新问" : "再问一次"}
          </Button>
        </div>
      )}
      {error !== null && <ErrorNote error={error} title="AI 没有给出建议" />}
    </section>
  );
}
