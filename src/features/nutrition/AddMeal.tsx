import { useState } from "react";
import { useLive } from "../../db";
import type { Day, Food, Meal, Settings } from "../../domain/types";
import { Button, ErrorNote, Segmented, useToast } from "../../ui";
import { addMeal, mealAt, mealFromFood, recentTableMeals } from "./data";
import { FocusAnchor } from "./FocusAnchor";
import { FoodPicker } from "./FoodPicker";
import { EMPTY_DRAFT, MacroForm, ServingsForm, type MealDraft } from "./MealForms";
import { aiConfigured, PhotoEstimate } from "./PhotoEstimate";

type Mode = "table" | "photo" | "manual";

interface AddMealProps {
  day: Day;
  settings: Settings | null;
  onDone: () => void;
}

/** The content of the "记一餐" sheet: food table, photo or typed in. Unmounts with the sheet, so it starts fresh each time. */
export function AddMeal({ day, settings, onDone }: AddMealProps) {
  const toast = useToast();
  const recent = useLive(recentTableMeals, []);
  const [mode, setMode] = useState<Mode>("table");
  const [picked, setPicked] = useState<{ food: Food; servings: number } | null>(null);
  const [manual, setManual] = useState<MealDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const save = async (meal: Pick<Meal, "name" | "kcal" | "proteinG" | "carbG" | "fatG" | "source">) => {
    setSaving(true);
    setError(null);
    try {
      await addMeal({ ...meal, name: meal.name.trim(), date: day, at: mealAt(day, new Date()) });
      toast(`已记下${meal.name.trim()}，${meal.kcal} 千卡`);
      onDone();
    } catch (e) {
      setError(e);
      setSaving(false);
    }
  };

  const errorNote = error !== null && (
    <div className="mt-4">
      <ErrorNote error={error} title="保存失败" />
    </div>
  );

  if (picked) {
    return (
      <div className="pt-2">
        <ServingsForm food={picked.food} servings={picked.servings} onChange={(servings) => setPicked({ ...picked, servings })} />
        <div className="mt-8 flex flex-col gap-2">
          <Button size="lg" block disabled={saving} onClick={() => save({ ...mealFromFood(picked.food, picked.servings), source: "table" })}>
            记下这一餐
          </Button>
          <Button variant="ghost" size="lg" block className="border-transparent text-soft" onClick={() => setPicked(null)}>
            换一个食物
          </Button>
        </div>
        {errorNote}
      </div>
    );
  }

  return (
    <div className="min-h-[62dvh]">
      <FocusAnchor />
      <div className="mb-4">
        <Segmented
          label="记录方式"
          value={mode}
          onChange={setMode}
          options={[
            { value: "table", label: "查食物表" },
            { value: "photo", label: "拍照" },
            { value: "manual", label: "自己填" },
          ]}
        />
      </div>

      {mode === "table" &&
        (recent.data === undefined && recent.error === null ? null : recent.data !== undefined ? (
          <FoodPicker
            recentMeals={recent.data}
            onPick={(food) => setPicked({ food, servings: 1 })}
            onManual={(name) => {
              setManual({ ...EMPTY_DRAFT, name });
              setMode("manual");
            }}
          />
        ) : (
          <ErrorNote error={recent.error} title="读取最近吃过的食物失败" />
        ))}

      {mode === "photo" &&
        (settings !== null && aiConfigured(settings) ? (
          <PhotoEstimate settings={settings} saving={saving} onSave={(d) => save({ ...d, source: "photo" })} />
        ) : (
          <div className="flex flex-col items-center gap-5 px-4 py-10 text-center">
            <p className="text-[15px] text-soft">在设置里填好 AI 接口后可以拍照记录</p>
            <Button variant="ghost" to="/me/settings">
              去设置 AI 接口
            </Button>
          </div>
        ))}

      {mode === "manual" && (
        <div className="pt-2">
          <MacroForm value={manual} onChange={setManual} />
          <div className="mt-8">
            <Button size="lg" block disabled={saving || manual.name.trim() === ""} onClick={() => save({ ...manual, source: "manual" })}>
              记下这一餐
            </Button>
          </div>
        </div>
      )}
      {errorNote}
    </div>
  );
}
