import { useMemo, useState } from "react";
import { FOODS } from "../../domain/nutrition";
import type { Food, Meal } from "../../domain/types";
import { Button, TextInput } from "../../ui";
import { foodsByRecent, searchFoods } from "./data";

interface FoodPickerProps {
  /** Recent table meals, to put what was eaten lately first. */
  recentMeals: Meal[];
  onPick: (food: Food) => void;
  /** Nothing matched: switch to typing it in, with the query as the name. */
  onManual: (name: string) => void;
}

/** Search box over the food table, recent foods first. One tap picks a food. */
export function FoodPicker({ recentMeals, onPick, onManual }: FoodPickerProps) {
  const [query, setQuery] = useState("");
  const ordered = useMemo(() => foodsByRecent(recentMeals, FOODS), [recentMeals]);
  const shown = searchFoods(ordered.foods, query);
  const searching = query.trim() !== "";
  const recent = searching ? [] : shown.slice(0, ordered.recentCount);
  const rest = searching ? shown : shown.slice(ordered.recentCount);

  return (
    <div>
      <div className="sticky top-0 z-10 -mx-5 bg-surface px-5 pb-2">
        <TextInput
          type="search"
          value={query}
          onChange={setQuery}
          placeholder="搜索食物，比如 米饭"
          aria-label="搜索食物"
          enterKeyHint="search"
          className="bg-bg"
        />
      </div>
      {shown.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-10 text-center">
          <p className="text-[15px] text-soft">食物表里没有“{query.trim()}”。</p>
          <Button variant="ghost" onClick={() => onManual(query.trim())}>
            自己填热量
          </Button>
        </div>
      ) : (
        <>
          {recent.length > 0 && <FoodGroup label="最近吃过" foods={recent} onPick={onPick} />}
          <FoodGroup label={recent.length > 0 ? "全部" : undefined} foods={rest} onPick={onPick} />
        </>
      )}
    </div>
  );
}

function FoodGroup({ label, foods, onPick }: { label?: string; foods: Food[]; onPick: (f: Food) => void }) {
  if (foods.length === 0) return null;
  return (
    <section className="mt-2">
      {label && <h3 className="pb-1 pt-3 text-[13px] text-soft">{label}</h3>}
      <ul className="divide-y divide-line">
        {foods.map((f) => (
          <li key={f.id}>
            <button type="button" onClick={() => onPick(f)} className="flex min-h-14 w-full items-center gap-3 py-2.5 text-left active:opacity-60">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] text-ink">{f.name}</span>
                <span className="block truncate text-[13px] text-soft">{f.serving}</span>
              </span>
              <span className="num shrink-0 text-[15px] text-soft">{f.kcal} 千卡</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
