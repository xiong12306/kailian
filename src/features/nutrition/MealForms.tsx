import type { Food } from "../../domain/types";
import { Field, NumberInput, Stat, TextInput } from "../../ui";
import { mealFromFood } from "./data";

export interface MealDraft {
  name: string;
  kcal: number;
  proteinG: number;
  carbG: number;
  fatG: number;
}

export const EMPTY_DRAFT: MealDraft = { name: "", kcal: 0, proteinG: 0, carbG: 0, fatG: 0 };

/** Draft values shown in whole numbers so the steppers and what gets saved agree. */
export function draftOf(m: MealDraft): MealDraft {
  return { name: m.name, kcal: Math.round(m.kcal), proteinG: Math.round(m.proteinG), carbG: Math.round(m.carbG), fatG: Math.round(m.fatG) };
}

const fmt = (n: number) => String(Math.round(n * 10) / 10);

/** Servings of one table food, with what that comes to. */
export function ServingsForm({ food, servings, onChange }: { food: Food; servings: number; onChange: (n: number) => void }) {
  const m = mealFromFood(food, servings);
  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="text-[20px] font-semibold text-ink">{food.name}</div>
        <div className="mt-0.5 text-[13px] text-soft">一份是 {food.serving}</div>
      </div>
      <NumberInput label="份数" value={servings} onChange={onChange} step={0.5} min={0.5} max={20} unit="份" />
      <Stat
        className="text-center [&>div]:justify-center"
        size="md"
        value={m.kcal}
        unit="千卡"
        label={`蛋白质 ${fmt(m.proteinG)} 克 · 碳水 ${fmt(m.carbG)} 克 · 脂肪 ${fmt(m.fatG)} 克`}
      />
    </div>
  );
}

const MACROS = [
  { key: "proteinG", label: "蛋白质" },
  { key: "carbG", label: "碳水" },
  { key: "fatG", label: "脂肪" },
] as const;

/** Name, calories and the three macros, typed in or corrected after a photo estimate. */
export function MacroForm({ value, onChange }: { value: MealDraft; onChange: (d: MealDraft) => void }) {
  const set = <K extends keyof MealDraft>(k: K, v: MealDraft[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="flex flex-col gap-6">
      <Field label="吃了什么">
        <TextInput value={value.name} onChange={(v) => set("name", v)} placeholder="比如：公司食堂午饭" maxLength={30} enterKeyHint="done" />
      </Field>
      <Field label="热量">
        <NumberInput label="热量" value={value.kcal} onChange={(v) => set("kcal", v)} step={10} min={0} max={5000} unit="千卡" />
      </Field>
      <div className="flex flex-col gap-2">
        {MACROS.map((m) => (
          <div key={m.key} className="flex items-center justify-between gap-4">
            <span className="text-[15px] text-soft">{m.label}</span>
            <div className="w-[210px]">
              <NumberInput label={m.label} value={value[m.key]} onChange={(v) => set(m.key, v)} step={1} min={0} max={500} unit="克" size="md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
