import { useParams } from "react-router-dom";
import { db } from "../../db";
import { exercise } from "../../domain/exercises";
import type { Exercise, SetLog } from "../../domain/types";
import { Button, ErrorNote, LineChart, Page, Stat } from "../../ui";
import { bestOf, exerciseHistory, fmtKg, isBodyweight, loadLabel, shortDay } from "./data";
import { ExerciseNotes } from "./ExerciseNotes";
import { muscleLine } from "./names";
import { useLive } from "./useLive";

function findExercise(id: string | undefined): { ex: Exercise } | { error: unknown } {
  try {
    return { ex: exercise(id ?? "") };
  } catch (e) {
    return { error: e };
  }
}

export default function ExercisePage() {
  const { id } = useParams();
  const found = findExercise(id);
  if ("error" in found) {
    return (
      <Page title="动作" back>
        <ErrorNote error={found.error} title="找不到这个动作" />
      </Page>
    );
  }
  return <ExerciseDetail ex={found.ex} />;
}

interface Point { date: string; weightKg: number; e1rm: number; reps: number }

function ExerciseDetail({ ex }: { ex: Exercise }) {
  const { data, error } = useLive(async () => {
    const sessions = await exerciseHistory(ex.id);
    const ids = [...new Set(sessions.map((g) => g[0].workoutId))];
    const workouts = await db.workouts.bulkGet(ids);
    const dateOf = new Map(ids.map((wid, i) => [wid, workouts[i]?.date]));
    return sessions.map((g: SetLog[]) => {
      const date = dateOf.get(g[0].workoutId);
      if (date === undefined) throw new Error(`训练 ${g[0].workoutId} 的记录已经不存在，但还留着它的组`);
      return { date, sets: g };
    });
  }, [ex.id]);

  const bodyweight = isBodyweight(ex);
  // One point per day: the session's best set; sessions come newest first.
  const byDate = new Map<string, Point>();
  for (const s of data ?? []) {
    const best = bestOf(s.sets);
    if (!best) continue;
    const prev = byDate.get(s.date);
    if (!prev || best.e1rm > prev.e1rm || (best.e1rm === prev.e1rm && best.reps > prev.reps)) {
      byDate.set(s.date, { date: s.date, weightKg: best.weightKg, e1rm: best.e1rm, reps: best.reps });
    }
  }
  const points = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const best = points.reduce<Point | undefined>((a, p) => (!a || p.e1rm > a.e1rm || (p.e1rm === a.e1rm && p.reps > a.reps) ? p : a), undefined);
  const heaviest = points.reduce<Point | undefined>((a, p) => (!a || p.weightKg > a.weightKg || (p.weightKg === a.weightKg && p.reps > a.reps) ? p : a), undefined);
  const weighted = points.some((p) => p.weightKg > 0);

  return (
    <Page
      title={ex.name}
      back
      footer={
        ex.formCheck && (
          <Button variant="ghost" size="lg" block to={`/me/form?exercise=${ex.id}`}>
            拍一段视频检查我的动作
          </Button>
        )
      }
    >
      <p className="-mt-2 text-[13px] text-soft">{muscleLine(ex)}</p>

      <div className="mt-6 flex flex-col gap-10">
        {error !== null && <ErrorNote error={error} title="读取记录失败" />}

        {data && points.length === 0 && <p className="text-[15px] text-soft">还没有这个动作的记录，练过一次之后这里会有曲线。</p>}

        {best && heaviest && (
          <section className="flex flex-col gap-6">
            <div className="grid grid-cols-2 gap-4">
              {weighted ? (
                <>
                  <Stat value={fmtKg(Math.round(best.e1rm * 10) / 10)} unit="kg" label="估算最大重量（1RM）" size="lg" />
                  <Stat
                    value={fmtKg(heaviest.weightKg)}
                    unit="kg"
                    label={`最重的一组，${heaviest.reps} 次`}
                    size="lg"
                  />
                </>
              ) : (
                <>
                  <Stat value={best.reps} unit="次" label={bodyweight ? "自重一组最多" : "一组最多"} size="lg" />
                  <Stat value={points.length} unit="次" label="练过" size="lg" />
                </>
              )}
            </div>
            {points.length > 1 &&
              (weighted ? (
                <LineChart
                  label={`${ex.name}的重量和估算 1RM`}
                  points={points.map((p) => ({ x: p.date, y: p.weightKg }))}
                  trend={points.map((p) => ({ x: p.date, y: Math.round(p.e1rm * 10) / 10 }))}
                  unit="kg"
                />
              ) : (
                <LineChart label={`${ex.name}每次最多做的次数`} points={points.map((p) => ({ x: p.date, y: p.reps }))} unit="次" />
              ))}
            {points.length > 1 && weighted && (
              <p className="-mt-3 text-[13px] text-soft">橙线是估算 1RM，灰点是每次最好那组的重量。</p>
            )}
            {points.length > 0 && (
              <p className="num text-[14px] text-soft">
                最近一次 {shortDay(points[points.length - 1].date)}：{loadLabel(ex, points[points.length - 1].weightKg) ?? "0kg"} × {points[points.length - 1].reps}
              </p>
            )}
          </section>
        )}

        <ExerciseNotes ex={ex} />
      </div>
    </Page>
  );
}
