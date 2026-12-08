import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { db, useActivePlan, useLive } from "../../db";
import { fromDay, toDay } from "../../domain/dates";
import { EXERCISES, exercise } from "../../domain/exercises";
import { nextTarget } from "../../domain/progression";
import type { Exercise, PlanDay, PlanItem, SetLog, Workout } from "../../domain/types";
import { Button, cn, Empty, ErrorNote, List, NumberInput, Page, Row, Sheet, useToast } from "../../ui";
import {
  addSet,
  deleteSet,
  deleteWorkout,
  exerciseHistory,
  exerciseOrder,
  finishWorkout,
  fmtDuration,
  isBodyweight,
  itemFor,
  loadLabel,
  replaceExercise,
  setReps,
  setsLine,
  setsOf,
  setWeight,
  toggleDone,
} from "./data";
import { ExerciseNotes } from "./ExerciseNotes";
import { ExerciseStill } from "./ExerciseStill";
import { EQUIPMENT_NAMES } from "./names";
import { WorkoutSummaryView } from "./WorkoutSummaryView";
import { useNow } from "./useNow";

export default function WorkoutPage() {
  const { id: param } = useParams();
  const id = Number(param);
  const plan = useActivePlan();
  const { data, error } = useLive(async () => {
    if (!Number.isInteger(id) || id <= 0) return null;
    const workout = await db.workouts.get(id);
    if (!workout) return null;
    const sets = await db.sets.where("workoutId").equals(id).toArray();
    return { workout, sets };
  }, [id]);

  if (error) {
    return (
      <Page title="训练" back="/training">
        <ErrorNote error={error} title="读取训练失败" />
      </Page>
    );
  }
  if (data === undefined || plan === undefined) return null;
  if (data === null) {
    return (
      <Page title="训练" back="/training">
        <Empty text="找不到这次训练，可能已经删掉了。" actionLabel="回到训练" to="/training" />
      </Page>
    );
  }
  if (data.workout.finishedAt !== undefined) return <WorkoutSummaryView workout={data.workout} />;
  const day = plan?.days.find((d) => d.id === data.workout.planDayId);
  return <ActiveWorkout workout={data.workout} sets={data.sets} day={day} />;
}

type SheetKind = "notes" | "replace" | "finish" | null;
/** "+30 秒" and "跳过" for the rest after one set; kept in sessionStorage so a reload keeps them. */
interface RestAdjust { setId: number; extraSec: number; skipped: boolean }
const restKey = (workoutId: number) => `kailian.rest.${workoutId}`;
function readRest(workoutId: number): RestAdjust | null {
  const raw = sessionStorage.getItem(restKey(workoutId));
  return raw === null ? null : (JSON.parse(raw) as RestAdjust);
}

function ActiveWorkout({ workout, sets, day }: { workout: Workout; sets: SetLog[]; day: PlanDay | undefined }) {
  const workoutId = workout.id as number;
  const navigate = useNavigate();
  const toast = useToast();
  const now = useNow(250);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [rest, setRestState] = useState<RestAdjust | null>(() => readRest(workoutId));
  const setRest = (r: RestAdjust) => {
    sessionStorage.setItem(restKey(workoutId), JSON.stringify(r));
    setRestState(r);
  };
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [error, setError] = useState<{ title: string; error: unknown } | null>(null);

  const order = exerciseOrder(sets);
  const histories = useLive(
    async () => new Map(await Promise.all(order.map(async (e) => [e, await exerciseHistory(e, workoutId, 5)] as const))),
    [workoutId, order.join(",")],
  );

  const run = async (title: string, fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError({ title, error: e });
    }
  };

  // ---- rest timer: derived from the latest done set's time, so it survives a reload ----
  const doneSets = sets.filter((s) => s.done === 1);
  const undoneCount = sets.length - doneSets.length;
  const lastDone = doneSets.reduce<SetLog | undefined>((a, s) => (!a || s.at > a.at ? s : a), undefined);
  const adjust = lastDone && rest && rest.setId === lastDone.id ? rest : { extraSec: 0, skipped: false };
  const restTotalSec = lastDone ? itemFor(lastDone.exerciseId, day).restSec + adjust.extraSec : 0;
  const restLeftMs = lastDone ? lastDone.at + restTotalSec * 1000 - now : 0;
  const resting = lastDone !== undefined && undoneCount > 0 && !adjust.skipped && restLeftMs > 0;

  const prevRest = useRef<{ resting: boolean; setId?: number }>({ resting: false });
  useEffect(() => {
    const prev = prevRest.current;
    if (prev.resting && !resting && prev.setId === lastDone?.id && !adjust.skipped && undoneCount > 0) {
      if ("vibrate" in navigator) navigator.vibrate([300, 150, 300]);
      toast("休息结束，开始下一组");
    }
    prevRest.current = { resting, setId: lastDone?.id };
  }, [resting, lastDone?.id, adjust.skipped, undoneCount, toast]);

  if (order.length === 0) {
    return (
      <Page title={workout.name} back="/training">
        {error && <ErrorNote error={error.error} title={error.title} />}
        <Empty
          text="这次训练里没有动作了。"
          actionLabel="删掉这次训练"
          onAction={() =>
            void run("删除失败", async () => {
              await deleteWorkout(workoutId);
              navigate("/training", { replace: true });
            })
          }
        />
      </Page>
    );
  }

  // ---- focus: one lift at a time ----
  const hasUndone = (e: string) => setsOf(sets, e).some((s) => s.done === 0);
  const focus = focusId && order.includes(focusId) ? focusId : (order.find(hasUndone) ?? order[order.length - 1]);
  const focusIndex = order.indexOf(focus);
  const ex = exercise(focus);
  const item = itemFor(focus, day);
  const exSets = setsOf(sets, focus);
  const selected = exSets.find((s) => s.id === selectedId) ?? exSets.find((s) => s.done === 0);
  const nextEx = [...order.slice(focusIndex + 1), ...order.slice(0, focusIndex)].find(hasUndone);
  const history = histories.data?.get(focus);

  const goTo = (e: string) => {
    setFocusId(e);
    setSelectedId(null);
  };

  const complete = (s: SetLog) =>
    run("保存失败", async () => {
      setFocusId(focus);
      setSelectedId(null);
      await toggleDone(s, Date.now());
    });

  const finish = () => {
    if (doneSets.length === 0 || undoneCount > 0) setSheet("finish");
    else void run("保存失败", () => finishWorkout(workoutId, Date.now()));
  };

  const needsWeight = (s: SetLog) => !isBodyweight(ex) && s.weightKg <= 0;
  const selectedNo = selected ? exSets.indexOf(selected) + 1 : 0;

  let primary: { label: string; onClick: () => void; disabled?: boolean };
  if (selected && selected.done === 0) {
    primary = needsWeight(selected)
      ? { label: "先填这一组的重量", onClick: () => undefined, disabled: true }
      : { label: `完成第 ${selectedNo} 组`, onClick: () => void complete(selected) };
  } else if (selected) {
    primary = { label: "改好了", onClick: () => setSelectedId(null) };
  } else if (nextEx) {
    primary = { label: `下一个：${exercise(nextEx).name}`, onClick: () => goTo(nextEx) };
  } else {
    primary = { label: "完成训练", onClick: finish };
  }

  const replacements = EXERCISES.filter((e) => e.primary === ex.primary && e.id !== ex.id && !order.includes(e.id));
  const canReplace = exSets.every((s) => s.done === 0) && replacements.length > 0;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col">
      <header className="px-5 pt-[max(env(safe-area-inset-top),12px)]">
        <div className="-mx-3 flex h-12 items-center justify-between">
          <button
            type="button"
            onClick={() => navigate("/training")}
            className="press flex h-11 items-center rounded-full px-3 text-[15px] text-soft"
          >
            离开
          </button>
          <div className="text-center leading-tight">
            {workout.date === toDay(new Date(now)) ? (
              <div className="font-display num text-[22px]" role="timer" aria-label="已用时间">
                {fmtDuration(now - workout.startedAt)}
              </div>
            ) : (
              <div className="font-display text-[18px]">
                {fromDay(workout.date).getMonth() + 1}月{fromDay(workout.date).getDate()}日 开始
              </div>
            )}
            <div className="num text-[12px] text-soft">
              {doneSets.length} / {sets.length} 组
            </div>
          </div>
          <button type="button" onClick={finish} className="press flex h-11 items-center rounded-full px-3 text-[15px] text-accent">
            结束训练
          </button>
        </div>

        <nav aria-label="动作" className="mt-2 flex gap-1.5">
          {order.map((e, i) => {
            const s = setsOf(sets, e);
            const done = s.filter((x) => x.done === 1).length;
            const current = e === focus;
            return (
              <button
                key={e}
                type="button"
                onClick={() => goTo(e)}
                aria-label={`第 ${i + 1} 个动作：${exercise(e).name}，完成 ${done} / ${s.length} 组`}
                aria-current={current ? "step" : undefined}
                className="press flex h-11 flex-1 flex-col justify-center gap-1.5"
              >
                <span
                  className={cn(
                    "h-1.5 w-full rounded-full",
                    done === s.length ? "bg-good" : current ? "bg-accent" : done > 0 ? "bg-accent/40" : "bg-line",
                  )}
                />
                <span className={cn("mx-auto h-1 w-1 rounded-full", current ? "bg-ink" : "bg-transparent")} />
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 px-5 pb-6">
        <div className="num mt-2 text-[13px] text-soft">
          第 {focusIndex + 1} 个动作，共 {order.length} 个
        </div>
        <div className="mt-1 flex items-start justify-between gap-3">
          <h1 className="font-display text-[32px] leading-tight">{ex.name}</h1>
          <button type="button" onClick={() => setSheet("notes")} aria-label={`看${ex.name}的动作演示`} className="press shrink-0">
            <ExerciseStill key={ex.id} ex={ex} className="h-16 rounded-xl" />
          </button>
        </div>
        <div className="-ml-3 mt-1 flex">
          <button type="button" onClick={() => setSheet("notes")} className="press flex h-11 items-center rounded-full px-3 text-[15px] text-soft">
            动作要点
          </button>
          {canReplace && (
            <button type="button" onClick={() => setSheet("replace")} className="press flex h-11 items-center rounded-full px-3 text-[15px] text-soft">
              换一个动作
            </button>
          )}
        </div>

        <TargetInfo ex={ex} item={item} history={history} />

        {error && (
          <div className="mt-4">
            <ErrorNote error={error.error} title={error.title} />
          </div>
        )}
        {histories.error !== null && (
          <div className="mt-4">
            <ErrorNote error={histories.error} title="读取上次成绩失败" />
          </div>
        )}

        <ol className="mt-5 flex flex-col gap-1">
          {exSets.map((s, i) => (
            <SetRow
              key={s.id}
              no={i + 1}
              set={s}
              ex={ex}
              selected={selected?.id === s.id}
              canDelete={exSets.length > 1}
              checkDisabled={s.done === 0 && needsWeight(s)}
              onSelect={() => setSelectedId(selected?.id === s.id && s.done === 1 ? null : (s.id ?? null))}
              onToggle={() => (s.done === 1 ? void run("保存失败", () => toggleDone(s, Date.now())) : void complete(s))}
              onWeight={(w) => void run("保存失败", () => setWeight(s, w))}
              onReps={(r) => void run("保存失败", () => setReps(s, r))}
              onDelete={() => {
                setSelectedId(null);
                void run("删除失败", () => deleteSet(s));
              }}
            />
          ))}
        </ol>
        <div className="mt-3">
          <Button variant="ghost" onClick={() => void run("保存失败", () => addSet(workoutId, focus, Date.now()))}>
            加一组
          </Button>
        </div>
      </main>

      <div className="sticky bottom-0 z-10 bg-bg px-5 pb-[calc(var(--safe-bottom)+16px)] pt-3">
        {resting && lastDone?.id !== undefined && (
          <RestTimer
            leftMs={restLeftMs}
            totalSec={restTotalSec}
            onAdd={() => setRest({ setId: lastDone.id as number, extraSec: adjust.extraSec + 30, skipped: false })}
            onSkip={() => setRest({ setId: lastDone.id as number, extraSec: adjust.extraSec, skipped: true })}
          />
        )}
        <Button size="lg" block onClick={primary.onClick} disabled={primary.disabled}>
          {primary.label}
        </Button>
      </div>

      <Sheet open={sheet === "notes"} onClose={() => setSheet(null)} title={ex.name}>
        <ExerciseNotes ex={ex} />
        <div className="mt-6">
          <Button variant="ghost" size="lg" block onClick={() => setSheet(null)}>
            知道了
          </Button>
        </div>
      </Sheet>

      <Sheet open={sheet === "replace"} onClose={() => setSheet(null)} title={`把${ex.name}换成`}>
        <List>
          {replacements.map((r) => (
            <Row
              key={r.id}
              leading={<ExerciseStill ex={r} className="h-14 rounded-lg" />}
              title={r.name}
              sub={EQUIPMENT_NAMES[r.equipment]}
              onClick={() => {
                setSheet(null);
                void run("替换失败", () => replaceExercise(workoutId, focus, r.id, day, Date.now()));
              }}
            />
          ))}
        </List>
      </Sheet>

      <Sheet open={sheet === "finish"} onClose={() => setSheet(null)} title={doneSets.length === 0 ? "一组都还没做" : "结束训练"}>
        {doneSets.length === 0 ? (
          <>
            <p className="text-[15px] leading-relaxed text-soft">现在结束不会留下记录。也可以先离开，之后回来接着练。</p>
            <div className="mt-6 flex flex-col gap-2">
              <Button
                variant="danger"
                size="lg"
                block
                onClick={() =>
                  void run("删除失败", async () => {
                    setSheet(null);
                    await deleteWorkout(workoutId);
                    navigate("/training", { replace: true });
                  })
                }
              >
                删掉这次训练
              </Button>
              <Button variant="ghost" size="lg" block className="border-transparent" onClick={() => setSheet(null)}>
                继续练
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-[15px] leading-relaxed text-soft">
              还有 <span className="num text-ink">{undoneCount}</span> 组没做，结束后只记已完成的组。
            </p>
            <div className="mt-6 flex flex-col gap-2">
              <Button
                size="lg"
                block
                onClick={() =>
                  void run("保存失败", async () => {
                    setSheet(null);
                    await finishWorkout(workoutId, Date.now());
                  })
                }
              >
                结束并看总结
              </Button>
              <Button variant="ghost" size="lg" block className="border-transparent" onClick={() => setSheet(null)}>
                继续练
              </Button>
            </div>
          </>
        )}
      </Sheet>
    </div>
  );
}

function TargetInfo({ ex, item, history }: { ex: Exercise; item: PlanItem; history: SetLog[][] | undefined }) {
  if (!history) return null;
  const target = nextTarget(item, ex, history);
  const first = history.length === 0;
  const load = loadLabel(ex, target.weightKg);
  const reason = first && isBodyweight(ex) ? "第一次做，先用自重，看能做几次" : target.reason;
  return (
    <div className="mt-2">
      <div className="text-[17px]">
        目标 <span className="num">{item.sets}</span> 组 × <span className="num">{target.reps}</span> 次
        {load && <span className="num"> · {load}</span>}
      </div>
      <p className="mt-1 text-[14px] leading-snug text-soft">{reason}</p>
      {!first && <p className="num mt-1 text-[14px] text-soft">上次 {setsLine(ex, history[0])}</p>}
    </div>
  );
}

interface SetRowProps {
  no: number;
  set: SetLog;
  ex: Exercise;
  selected: boolean;
  canDelete: boolean;
  checkDisabled: boolean;
  onSelect: () => void;
  onToggle: () => void;
  onWeight: (kg: number) => void;
  onReps: (reps: number) => void;
  onDelete: () => void;
}

function SetRow({ no, set, ex, selected, canDelete, checkDisabled, onSelect, onToggle, onWeight, onReps, onDelete }: SetRowProps) {
  const done = set.done === 1;
  const load = loadLabel(ex, set.weightKg);
  const bodyweight = isBodyweight(ex);
  return (
    <li className={cn("rounded-2xl", selected && "bg-surface")}>
      <div className="flex min-h-16 items-center gap-2 pl-4 pr-2">
        <button
          type="button"
          onClick={onSelect}
          aria-expanded={selected}
          aria-label={`第 ${no} 组，${load ?? "还没填重量"}，${set.reps} 次${done ? "，已完成" : ""}，点一下修改`}
          className="flex min-h-16 flex-1 items-center gap-4 text-left"
        >
          <span className="num w-5 shrink-0 text-[15px] text-soft">{no}</span>
          <span className={cn("flex items-baseline", done && !selected ? "text-soft" : "text-ink")}>
            {load ? (
              <span className="font-display num text-[26px] leading-none">{load}</span>
            ) : (
              <span className="text-[17px] text-warn">选重量</span>
            )}
            <span className="mx-2 text-[16px] text-soft">×</span>
            <span className="font-display num text-[26px] leading-none">{set.reps}</span>
            <span className="ml-1 text-[14px] text-soft">次</span>
          </span>
        </button>
        <button
          type="button"
          onClick={onToggle}
          disabled={checkDisabled}
          aria-pressed={done}
          aria-label={done ? `第 ${no} 组已完成，点一下取消` : `完成第 ${no} 组`}
          className={cn(
            "press flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 disabled:opacity-30",
            done ? "border-good bg-good text-bg" : "border-line text-soft",
          )}
          style={done ? { animation: "check-pop 220ms ease-out" } : undefined}
        >
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
            <path d="m5 11.5 4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      {selected && (
        <div className="flex flex-col gap-5 px-4 pb-4 pt-1">
          {ex.stepKg > 0 && (
            <div>
              <div className="mb-1 text-[13px] text-soft">{bodyweight ? "额外加重，0 就是只用自重" : "重量，改了之后后面几组跟着变"}</div>
              <NumberInput label={`第 ${no} 组重量`} value={set.weightKg} onChange={onWeight} step={ex.stepKg} decimals={1} min={0} max={500} unit="kg" />
            </div>
          )}
          <div>
            <div className="mb-1 text-[13px] text-soft">次数</div>
            <NumberInput label={`第 ${no} 组次数`} value={set.reps} onChange={onReps} step={1} min={0} max={100} unit="次" />
          </div>
          {canDelete && (
            <button type="button" onClick={onDelete} className="press -ml-3 h-11 self-start rounded-full px-3 text-[15px] text-soft">
              删掉这一组
            </button>
          )}
        </div>
      )}
    </li>
  );
}

function RestTimer({ leftMs, totalSec, onAdd, onSkip }: { leftMs: number; totalSec: number; onAdd: () => void; onSkip: () => void }) {
  const left = Math.ceil(leftMs / 1000);
  const ratio = Math.min(1, Math.max(0, leftMs / (totalSec * 1000)));
  return (
    <div className="mb-3" role="timer" aria-label={`休息还剩 ${left} 秒`}>
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <div className="text-[13px] text-soft">休息</div>
          <div className="font-display num text-[44px] leading-none">{fmtDuration(left * 1000)}</div>
        </div>
        <Button variant="ghost" onClick={onAdd}>
          加 30 秒
        </Button>
        <Button variant="ghost" onClick={onSkip}>
          跳过
        </Button>
      </div>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-accent" style={{ width: `${ratio * 100}%` }} />
      </div>
    </div>
  );
}
