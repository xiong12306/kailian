import { useState } from "react";
import { db } from "../../db";
import { exercise } from "../../domain/exercises";
import type { SetLog, Workout } from "../../domain/types";
import { Button, Empty, ErrorNote, List, Page, Row, Sheet, useToast } from "../../ui";
import { deleteWorkout, exerciseOrder, setsLine, setsOf, shortDay } from "./data";
import { useLive } from "./useLive";

export default function HistoryPage() {
  const toast = useToast();
  const { data, error } = useLive(async () => {
    const [workouts, sets] = await Promise.all([db.workouts.toArray(), db.sets.toArray()]);
    const byWorkout = new Map<number, SetLog[]>();
    for (const s of sets) {
      const list = byWorkout.get(s.workoutId);
      if (list) list.push(s);
      else byWorkout.set(s.workoutId, [s]);
    }
    workouts.sort((a, b) => b.startedAt - a.startedAt);
    return { workouts, byWorkout };
  }, []);
  const [openId, setOpenId] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);

  if (error !== null) {
    return (
      <Page title="训练历史" back="/training">
        <ErrorNote error={error} title="读取训练历史失败" />
      </Page>
    );
  }
  if (!data) return null;

  const open = data.workouts.find((w) => w.id === openId);
  const openSets = open ? (data.byWorkout.get(open.id as number) ?? []) : [];
  const close = () => {
    setOpenId(null);
    setConfirming(false);
  };

  const remove = async (w: Workout) => {
    setActionError(null);
    try {
      await deleteWorkout(w.id as number);
      close();
      toast("已删除这次训练");
    } catch (e) {
      setActionError(e);
    }
  };

  return (
    <Page title="训练历史" back="/training">
      {actionError !== null && (
        <div className="mb-6">
          <ErrorNote error={actionError} title="删除失败" />
        </div>
      )}
      {data.workouts.length === 0 ? (
        <Empty text="还没有训练记录。" actionLabel="去训练" to="/training" />
      ) : (
        <List>
          {data.workouts.map((w) => {
            const sets = data.byWorkout.get(w.id as number) ?? [];
            const done = sets.filter((s) => s.done === 1);
            const volume = Math.round(done.reduce((sum, s) => sum + s.weightKg * s.reps, 0));
            const minutes = w.finishedAt !== undefined ? Math.max(1, Math.round((w.finishedAt - w.startedAt) / 60000)) : undefined;
            return (
              <Row
                key={w.id}
                title={w.name}
                sub={`${shortDay(w.date)} · ${minutes !== undefined ? `${minutes} 分钟` : "没练完"}`}
                detail={`${done.length} 组 · ${volume.toLocaleString("zh-CN")}kg`}
                onClick={() => {
                  setActionError(null);
                  setOpenId(w.id as number);
                }}
              />
            );
          })}
        </List>
      )}

      <Sheet open={open !== undefined} onClose={close} title={open ? open.name : undefined}>
        {open && (
          <>
            <p className="-mt-2 text-[13px] text-soft">{shortDay(open.date)}</p>
            <WorkoutSets sets={openSets} />
            <div className="mt-6 flex flex-col gap-2">
              {open.finishedAt === undefined ? (
                <Button size="lg" block to={`/training/workout/${open.id}`}>
                  继续这次训练
                </Button>
              ) : (
                <Button variant="ghost" size="lg" block to={`/training/workout/${open.id}`}>
                  看这次的总结
                </Button>
              )}
              {confirming ? (
                <Button variant="danger" size="lg" block onClick={() => void remove(open)}>
                  确定删除，不能恢复
                </Button>
              ) : (
                <Button variant="ghost" size="lg" block className="border-transparent text-bad" onClick={() => setConfirming(true)}>
                  删除这次训练
                </Button>
              )}
            </div>
          </>
        )}
      </Sheet>
    </Page>
  );
}

/** Each lift's done sets, one line per set. */
function WorkoutSets({ sets }: { sets: SetLog[] }) {
  const order = exerciseOrder(sets).filter((e) => sets.some((s) => s.exerciseId === e && s.done === 1));
  if (order.length === 0) return <p className="mt-4 text-[15px] text-soft">这次一组都没完成。</p>;
  return (
    <div className="mt-4 flex flex-col gap-5">
      {order.map((id) => {
        const ex = exercise(id);
        const done = setsOf(sets, id).filter((s) => s.done === 1);
        return (
          <section key={id}>
            <h3 className="text-[16px]">{ex.name}</h3>
            <p className="num mt-0.5 text-[14px] text-soft">{setsLine(ex, done)}</p>
          </section>
        );
      })}
    </div>
  );
}
