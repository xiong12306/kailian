import { useState, type ReactNode } from "react";
import type { BodyLog, Day } from "../../domain/types";
import { Button, Chip, ErrorNote, NumberInput, Sheet, useToast } from "../../ui";
import { logWeight } from "./data";

export interface WeightSheetProps {
  open: boolean;
  onClose: () => void;
  day: Day;
  /** What is already logged for `day`, if anything. */
  current: BodyLog | undefined;
  /** Starting values when nothing is logged today: the last weight and waist on record. */
  lastWeightKg: number;
  lastWaistCm: number | undefined;
}

export function WeightSheet(props: WeightSheetProps) {
  return (
    <Sheet open={props.open} onClose={props.onClose} title={props.current?.weightKg !== undefined ? "修改今天的体重" : "记今天的体重"}>
      {/* Remount on every open so the form starts from the latest values. */}
      {props.open && <WeightForm {...props} />}
    </Sheet>
  );
}

function WeightForm({ onClose, day, current, lastWeightKg, lastWaistCm }: WeightSheetProps) {
  const toast = useToast();
  const [weight, setWeight] = useState(current?.weightKg ?? lastWeightKg);
  const [withWaist, setWithWaist] = useState(current?.waistCm !== undefined);
  const [waist, setWaist] = useState(current?.waistCm ?? lastWaistCm ?? 80);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await logWeight(day, weight, withWaist ? waist : undefined);
      toast(current?.weightKg !== undefined ? "已更新今天的体重" : "已记下今天的体重");
      onClose();
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Measure label="体重" hint="早上起床、空腹、上完厕所后称，最能看出趋势">
        <NumberInput label="体重" value={weight} onChange={setWeight} step={0.1} min={20} max={300} unit="kg" />
      </Measure>
      <div className="flex flex-col gap-4">
        <div>
          <Chip selected={withWaist} onClick={() => setWithWaist(!withWaist)}>
            也记腰围
          </Chip>
        </div>
        {withWaist && (
          <Measure label="腰围" hint="软尺绕肚脐一圈，呼气后读数">
            <NumberInput label="腰围" value={waist} onChange={setWaist} step={0.5} min={30} max={200} unit="cm" />
          </Measure>
        )}
      </div>
      {error !== null && <ErrorNote error={error} title="保存失败" />}
      <Button size="lg" block disabled={saving} onClick={save}>
        {saving ? "正在保存" : "保存体重"}
      </Button>
    </div>
  );
}

/** Like Field, but not a <label>: a label around NumberInput would forward taps on the hint to its minus button. */
function Measure({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-[13px] text-soft">{label}</div>
      {children}
      <div className="mt-1.5 text-[13px] text-soft">{hint}</div>
    </div>
  );
}
