import { useRef, useState, type ChangeEvent } from "react";
import { estimateMeal } from "../../domain/ai";
import type { Settings } from "../../domain/types";
import { Button, ErrorNote } from "../../ui";
import { draftOf, MacroForm, type MealDraft } from "./MealForms";
import { compressImage } from "./photo";

/** Whether endpoint, key and model are all filled in, the same check chat() makes. */
export function aiConfigured(settings: Settings | null): boolean {
  return settings !== null && settings.aiBaseUrl.trim() !== "" && settings.aiKey.trim() !== "" && settings.aiModel.trim() !== "";
}

type State =
  | { step: "idle" }
  | { step: "busy"; image: string }
  | { step: "done"; image: string; draft: MealDraft }
  | { step: "failed"; image: string | null; error: unknown };

interface PhotoEstimateProps {
  settings: Settings;
  saving: boolean;
  onSave: (draft: MealDraft) => void;
}

/** Take or pick a photo, let the AI estimate it, then check and correct the numbers before saving. */
export function PhotoEstimate({ settings, saving, onSave }: PhotoEstimateProps) {
  const camera = useRef<HTMLInputElement>(null);
  const album = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>({ step: "idle" });

  const run = async (file: File) => {
    let image: string | null = null;
    try {
      image = await compressImage(file);
      setState({ step: "busy", image });
      const est = await estimateMeal(settings, image);
      setState({ step: "done", image, draft: draftOf(est) });
    } catch (error) {
      setState({ step: "failed", image, error });
    }
  };

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void run(file);
  };

  const pickers = (
    <>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
      <input ref={album} type="file" accept="image/*" className="hidden" onChange={onFile} />
    </>
  );

  if (state.step === "idle") {
    return (
      <div className="flex flex-col gap-3 pt-2">
        {pickers}
        <p className="pb-3 text-[15px] leading-relaxed text-soft">拍下这一餐，AI 估算热量和三大营养素，你看过、改好再保存。</p>
        <Button size="lg" block onClick={() => camera.current?.click()}>
          拍一张照片
        </Button>
        <Button variant="ghost" size="lg" block onClick={() => album.current?.click()}>
          从相册选一张
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pt-2">
      {pickers}
      {state.image !== null && (
        <img src={state.image} alt="这一餐的照片" className="h-44 w-full rounded-2xl object-cover" />
      )}
      {state.step === "busy" && (
        <p className="text-center text-[15px] text-soft" role="status">
          正在估算，通常要十几秒
        </p>
      )}
      {state.step === "failed" && (
        <>
          <ErrorNote error={state.error} title="估算失败" />
          <Button variant="ghost" size="lg" block onClick={() => setState({ step: "idle" })}>
            换一张照片
          </Button>
        </>
      )}
      {state.step === "done" && (
        <>
          <p className="-mb-2 text-[13px] text-soft">AI 估的数，和实际有出入的话直接改。</p>
          <MacroForm value={state.draft} onChange={(draft) => setState({ ...state, draft })} />
          <div className="flex flex-col gap-2">
            <Button size="lg" block disabled={saving || state.draft.name.trim() === ""} onClick={() => onSave(state.draft)}>
              记下这一餐
            </Button>
            <Button variant="ghost" size="lg" block className="border-transparent text-soft!" onClick={() => setState({ step: "idle" })}>
              换一张照片
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
