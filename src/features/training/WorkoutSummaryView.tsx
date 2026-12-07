import { exercise } from "../../domain/exercises";
import type { Workout } from "../../domain/types";
import { Button, ErrorNote, List, Page, Row, Stat } from "../../ui";
import { type Change, loadSummary, setsLine, shortDay } from "./data";
import { useLive } from "./useLive";

const CHANGE: Record<Change, { label: string; tone: string }> = {
  first: { label: "第一次", tone: "text-soft" },
  up: { label: "进步了", tone: "text-good" },
  same: { label: "持平", tone: "text-soft" },
  down: { label: "比上次少", tone: "text-warn" },
};

/** What a finished workout achieved: time, volume, and how each lift compares with last time. */
export function WorkoutSummaryView({ workout }: { workout: Workout }) {
  const id = workout.id as number;
  const { data: summary, error } = useLive(() => loadSummary(id), [id, workout.finishedAt]);

  return (
    <Page
      title="练完了"
      back="/training"
      footer={
        <Button size="lg" block to="/training">
          回到训练
        </Button>
      }
    >
      <p className="-mt-2 mb-6 text-[13px] text-soft">
        {workout.name} · {shortDay(workout.date)}
      </p>
      {error !== null && <ErrorNote error={error} title="读取总结失败" />}
      {summary && (
        <div className="flex flex-col gap-8">
          <div className="grid grid-cols-3 gap-3">
            <Stat value={Math.max(1, Math.round(summary.durationMs / 60000))} unit="分钟" label="用时" size="md" />
            <Stat value={summary.volumeKg.toLocaleString("zh-CN")} unit="kg" label="总容量" size="md" />
            <Stat value={summary.setsDone} unit={`/ ${summary.setsTotal}`} label="完成组数" size="md" />
          </div>

          {summary.records.length > 0 && (
            <p className="text-[16px] leading-relaxed">
              <span className="text-accent">破纪录</span>
              <span className="text-soft"> · </span>
              {summary.records.map((r) => exercise(r).name).join("、")}
            </p>
          )}

          <List>
            {summary.exercises.map((e) => {
              const ex = exercise(e.exerciseId);
              const change = CHANGE[e.change];
              return (
                <Row
                  key={e.exerciseId}
                  title={ex.name}
                  sub={setsLine(ex, e.done)}
                  to={`/training/exercise/${e.exerciseId}`}
                  trailing={
                    <span className={`shrink-0 text-[14px] ${e.record ? "text-accent" : change.tone}`}>
                      {e.record ? "新纪录" : change.label}
                    </span>
                  }
                />
              );
            })}
          </List>
        </div>
      )}
    </Page>
  );
}
