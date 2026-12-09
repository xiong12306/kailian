import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { db, newId } from "../../db";
import { fromDay, today } from "../../domain/dates";
import { exercise } from "../../domain/exercises";
import type { Day, FormCheck } from "../../domain/types";
import { Button, ErrorNote, List, Page, ProgressBar, Row, Segmented, Sheet, Stat, useToast } from "../../ui";
import type { PoseFrame } from "./angles";
import { FilmingGuide } from "./FilmingGuide";
import { Findings } from "./Findings";
import { extractPoses, loadPoseLandmarker, MAX_SECONDS } from "./pose";
import { PoseOverlay } from "./PoseOverlay";
import { analyse, FORM_EXERCISES, isFormExercise, type Analysis, type FormExerciseId } from "./rules";

type Step =
  | { kind: "choose" }
  | { kind: "loading" }
  | { kind: "analysing"; done: number; total: number }
  | { kind: "result"; analysis: Analysis; frames: PoseFrame[]; aspect: number };

const name = (id: FormExerciseId) => exercise(id).name;

export default function FormPage() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const requested = params.get("exercise");
  const exerciseId: FormExerciseId = requested !== null && isFormExercise(requested) ? requested : "squat";
  const unsupported = requested !== null && !isFormExercise(requested);

  const [step, setStep] = useState<Step>({ kind: "choose" });
  const [clipUrl, setClipUrl] = useState<string | null>(null);
  const [error, setError] = useState<{ title: string; error: unknown } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const captureInput = useRef<HTMLInputElement>(null);
  const pickInput = useRef<HTMLInputElement>(null);

  // Revoke the clip's object URL when it is replaced or the page closes; stop a running analysis on leave.
  useEffect(() => (clipUrl ? () => URL.revokeObjectURL(clipUrl) : undefined), [clipUrl]);
  useEffect(() => () => abort.current?.abort(), []);

  const reset = () => {
    abort.current?.abort();
    abort.current = null;
    setClipUrl(null);
    setStep({ kind: "choose" });
  };

  const choose = (id: FormExerciseId) => {
    reset();
    setError(null);
    setParams({ exercise: id }, { replace: true });
  };

  const run = async (file: File) => {
    reset();
    setError(null);
    const controller = new AbortController();
    abort.current = controller;
    const url = URL.createObjectURL(file);
    setClipUrl(url);
    setStep({ kind: "loading" });
    let analysis: Analysis;
    try {
      const landmarker = await loadPoseLandmarker();
      controller.signal.throwIfAborted();
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";
      video.src = url;
      const clip = await extractPoses(video, landmarker, (done, total) => setStep({ kind: "analysing", done, total }), controller.signal);
      video.removeAttribute("src");
      video.load();
      analysis = analyse(exerciseId, clip.frames, clip.aspect);
      abort.current = null;
      setStep({ kind: "result", analysis, frames: clip.frames, aspect: clip.aspect });
    } catch (e) {
      // Cancelled by the user or by leaving the page: there is nothing to report.
      if (controller.signal.aborted) return;
      abort.current = null;
      setClipUrl(null);
      setStep({ kind: "choose" });
      setError({ title: "分析失败", error: e });
      return;
    }
    try {
      const check: FormCheck = { id: newId(), date: today(), at: Date.now(), exerciseId, reps: analysis.reps, findings: analysis.findings };
      await db.formChecks.add(check);
      toast("这次检查已保存");
    } catch (e) {
      setError({ title: "保存检查记录失败", error: e });
    }
  };

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void run(file);
  };

  const busy = step.kind === "loading" || step.kind === "analysing";

  return (
    <Page
      title="动作检查"
      back={true}
      footer={
        step.kind === "choose" ? (
          <div className="flex flex-col gap-1">
            <Button size="lg" block onClick={() => captureInput.current?.click()}>
              现在拍一段{name(exerciseId)}
            </Button>
            <Button variant="ghost" block className="border-transparent text-soft" onClick={() => pickInput.current?.click()}>
              选一段已有的视频
            </Button>
          </div>
        ) : step.kind === "result" ? (
          <Button size="lg" block onClick={reset}>
            再检查一次
          </Button>
        ) : (
          <Button variant="ghost" size="lg" block onClick={reset}>
            停止分析
          </Button>
        )
      }
    >
      <p className="-mt-2 mb-5 text-[13px] leading-relaxed text-soft">结果只是参考：一个摄像头看不全所有角度，不能代替教练。</p>

      <div className="flex flex-col gap-6">
        {!busy && (
          <Segmented
            label="要检查的动作"
            value={exerciseId}
            onChange={choose}
            options={FORM_EXERCISES.map((id) => ({ value: id, label: name(id) }))}
          />
        )}
        {unsupported && step.kind === "choose" && (
          <p className="text-[14px] text-soft">那个动作暂时不能检查，现在能检查的是深蹲、硬拉和推举。</p>
        )}
        {error && <ErrorNote error={error.error} title={error.title} />}

        {step.kind === "choose" && <FilmingTips />}
        {busy && <Progress step={step} />}
        {step.kind === "result" && clipUrl && (
          <section className="flex flex-col gap-5">
            <Stat value={step.analysis.reps} unit="次" label="识别到的完整动作" size="xl" />
            <Findings findings={step.analysis.findings} />
            <PoseOverlay src={clipUrl} frames={step.frames} aspect={step.aspect} />
          </section>
        )}
        {!busy && <History exerciseId={exerciseId} />}
      </div>

      <input ref={captureInput} type="file" accept="video/*" capture="environment" className="hidden" onChange={onFile} />
      <input ref={pickInput} type="file" accept="video/*" className="hidden" onChange={onFile} />
    </Page>
  );
}

function FilmingTips() {
  return (
    <section className="flex flex-col gap-4">
      <FilmingGuide />
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[14px] leading-relaxed text-soft">
        <li>手机放在身体正侧面，镜头和腰差不多高，立稳或靠着东西。</li>
        <li>离你两到三米，从头到脚、连同杠铃都在画面里。</li>
        <li>光线亮一些，衣服别太宽松，身后别有人走动。</li>
        <li>拍三到五次完整的动作，前后各站一两秒，整段不超过 {MAX_SECONDS} 秒。</li>
      </ul>
    </section>
  );
}

function Progress({ step }: { step: Extract<Step, { kind: "loading" | "analysing" }> }) {
  return (
    <section className="flex flex-col gap-2 py-6" aria-live="polite">
      {step.kind === "loading" ? (
        <>
          <p className="text-[15px] text-ink">正在加载姿态识别模型</p>
          <p className="text-[13px] text-soft">第一次要下载约 20 MB，之后会快很多。</p>
        </>
      ) : (
        <ProgressBar label="正在逐帧分析" detail={`${step.done} / ${step.total} 帧`} value={step.done} max={step.total} />
      )}
    </section>
  );
}

function formatDay(day: Day): string {
  const d = fromDay(day);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function History({ exerciseId }: { exerciseId: FormExerciseId }) {
  const checks = useLiveQuery(
    async () => (await db.formChecks.where("exerciseId").equals(exerciseId).toArray()).sort((a, b) => b.at - a.at),
    [exerciseId],
  );
  const [open, setOpen] = useState<FormCheck | null>(null);
  if (checks === undefined) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-[17px] font-semibold">以前的检查</h2>
      {checks.length === 0 ? (
        <p className="text-[14px] text-soft">还没有检查过{name(exerciseId)}。</p>
      ) : (
        <List>
          {checks.map((c) => {
            const warns = c.findings.filter((f) => f.level === "warn").length;
            return (
              <Row
                key={c.id}
                title={formatDay(c.date)}
                sub={c.findings.map((f) => f.title).join("、")}
                detail={`${c.reps} 次${warns ? ` · ${warns} 处要改` : ""}`}
                onClick={() => setOpen(c)}
              />
            );
          })}
        </List>
      )}
      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open ? `${formatDay(open.date)}，${open.reps} 次` : undefined}>
        {open && <Findings findings={open.findings} flat />}
      </Sheet>
    </section>
  );
}
