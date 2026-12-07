import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { db, useProfile } from "../../db";
import { useToday } from "../../app/useToday";
import { addDays } from "../../domain/dates";
import type { BodyLog, Day, Profile } from "../../domain/types";
import { Button, LineChart, Page, Segmented, Stat } from "../../ui";
import { latestAverageOf, waistSeries, weightSeries, type Range } from "./data";
import { fmt1, signed1 } from "./format";
import { PhotoSection } from "./PhotoSection";
import { WeightSheet } from "./WeightSheet";

const RANGES: { value: Range; label: string }[] = [
  { value: 30, label: "30 天" },
  { value: 90, label: "90 天" },
  { value: "all", label: "全部" },
];

export default function BodyPage() {
  const profile = useProfile();
  const logs = useLiveQuery(() => db.bodyLogs.orderBy("date").toArray());
  const [logging, setLogging] = useState(false);
  const day = useToday();
  if (!profile || logs === undefined) return null;

  const todayLog = logs.find((l) => l.date === day);
  const weights = logs.filter((l) => l.weightKg !== undefined);
  const waists = logs.filter((l) => l.waistCm !== undefined);
  const loggedToday = todayLog?.weightKg !== undefined;

  return (
    <Page
      title="身体记录"
      back="/me"
      footer={
        <Button size="lg" block onClick={() => setLogging(true)}>
          {loggedToday ? "修改今天的体重" : "记今天的体重"}
        </Button>
      }
    >
      <div className="flex flex-col gap-10">
        <Summary profile={profile} logs={logs} day={day} />
        {weights.length >= 2 ? (
          <Charts profile={profile} logs={logs} day={day} />
        ) : (
          weights.length === 1 && <p className="-mt-4 text-[14px] text-soft">再称几次，这里会画出体重的变化。</p>
        )}
        <PhotoSection />
      </div>
      <WeightSheet
        open={logging}
        onClose={() => setLogging(false)}
        day={day}
        current={todayLog}
        lastWeightKg={weights.at(-1)?.weightKg ?? profile.startWeightKg}
        lastWaistCm={waists.at(-1)?.waistCm}
      />
    </Page>
  );
}

function Summary({ profile, logs, day }: { profile: Profile; logs: BodyLog[]; day: Day }) {
  const avg = latestAverageOf(logs, day);
  if (avg === undefined) {
    return <p className="text-[15px] leading-relaxed text-soft">还没有体重记录。每天早上称一次，这里会算出 7 天平均。</p>;
  }
  const fromStart = avg - profile.startWeightKg;
  const toGoal = profile.goalWeightKg === undefined ? undefined : Math.abs(profile.goalWeightKg - avg);
  const thisWeek = logs.filter((l) => l.weightKg !== undefined && l.date > addDays(day, -7) && l.date <= day).length;

  return (
    <section className="flex flex-col gap-6">
      <Stat
        size="xl"
        value={fmt1(avg)}
        unit="kg"
        label={thisWeek > 0 ? `7 天平均，最近 7 天称了 ${thisWeek} 次` : "最近 7 天没有称，这是之前的平均"}
      />
      <div className="grid grid-cols-2 gap-4">
        <Stat size="md" value={signed1(fromStart)} unit="kg" label={`相比开始时的 ${fmt1(profile.startWeightKg)}kg`} />
        {toGoal !== undefined && profile.goalWeightKg !== undefined && (
          <Stat
            size="md"
            value={fmt1(toGoal)}
            unit="kg"
            label={fmt1(toGoal) === "0" ? "已经到目标了" : `离目标 ${fmt1(profile.goalWeightKg)}kg`}
          />
        )}
      </div>
    </section>
  );
}

function Charts({ profile, logs, day }: { profile: Profile; logs: BodyLog[]; day: Day }) {
  const [range, setRange] = useState<Range>(30);
  // The range switch only matters once the records go back further than 30 days.
  const spansMonth = logs[0].date < addDays(day, -29);
  const shown = spansMonth ? range : "all";
  const weight = weightSeries(logs, shown, day);
  const waist = waistSeries(logs, shown, day);
  const allWaists = logs.filter((l) => l.waistCm !== undefined);
  const lastWaist = allWaists.at(-1)?.waistCm;

  return (
    <section className="flex flex-col gap-6">
      {spansMonth && <Segmented label="时间范围" value={range} onChange={setRange} options={RANGES} />}
      <div>
        <ChartLabel title="体重" note="灰点是每天的数，橙线是 7 天平均" />
        {weight.points.length >= 2 ? (
          <LineChart label="体重变化" points={weight.points} trend={weight.trend} target={profile.goalWeightKg} unit="kg" />
        ) : (
          <p className="py-6 text-[14px] text-soft">这段时间称的次数不够画图，换个更长的范围看看。</p>
        )}
      </div>
      {lastWaist !== undefined && (
        <div>
          <ChartLabel title="腰围" note={`最近一次 ${fmt1(lastWaist)}cm`} />
          {waist.length >= 2 ? (
            <LineChart label="腰围变化" points={waist} unit="cm" height={120} />
          ) : (
            <p className="py-2 text-[14px] text-soft">
              {allWaists.length >= 2 ? "这段时间量的次数不够画图，换个更长的范围看看。" : "再量一次，就能看到腰围的变化。"}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function ChartLabel({ title, note }: { title: string; note: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <span className="text-[15px] font-semibold">{title}</span>
      <span className="truncate text-[13px] text-soft">{note}</span>
    </div>
  );
}
