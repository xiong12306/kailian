import { useState } from "react";
import { FOODS } from "../../domain/nutrition";
import type { Meal } from "../../domain/types";
import { Button, ErrorNote, useToast } from "../../ui";
import { deleteMeal, foodOfMeal, mealFromFood, updateMeal } from "./data";
import { FocusAnchor } from "./FocusAnchor";
import { draftOf, MacroForm, ServingsForm } from "./MealForms";

/** The content of the edit sheet for one logged meal: change servings or numbers, or delete it. */
export function EditMeal({ meal, onDone }: { meal: Meal; onDone: () => void }) {
  const toast = useToast();
  const fromTable = foodOfMeal(meal, FOODS);
  const [servings, setServings] = useState(fromTable?.servings ?? 1);
  const [draft, setDraft] = useState(() => draftOf(meal));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ title: string; error: unknown } | null>(null);

  const run = async (title: string, job: () => Promise<void>, done: string) => {
    setBusy(true);
    setError(null);
    try {
      await job();
      toast(done);
      onDone();
    } catch (e) {
      setError({ title, error: e });
      setBusy(false);
    }
  };

  const save = () =>
    run(
      "保存失败",
      () => updateMeal(fromTable ? { ...meal, ...mealFromFood(fromTable.food, servings) } : { ...meal, ...draft, name: draft.name.trim() }),
      "已保存修改",
    );
  const remove = () =>
    run(
      "删除失败",
      async () => {
        if (meal.id === undefined) throw new Error("这一餐没有 id，没法删除");
        await deleteMeal(meal.id);
      },
      `已删除${meal.name}`,
    );

  return (
    <div className="pt-2">
      <FocusAnchor />
      {fromTable ? (
        <ServingsForm food={fromTable.food} servings={servings} onChange={setServings} />
      ) : (
        <MacroForm value={draft} onChange={setDraft} />
      )}
      <div className="mt-8 flex flex-col gap-2">
        <Button size="lg" block disabled={busy || (!fromTable && draft.name.trim() === "")} onClick={save}>
          保存修改
        </Button>
        <Button variant="ghost" size="lg" block className="border-transparent text-bad!" disabled={busy} onClick={remove}>
          删除这一餐
        </Button>
      </div>
      {error && (
        <div className="mt-4">
          <ErrorNote error={error.error} title={error.title} />
        </div>
      )}
    </div>
  );
}
