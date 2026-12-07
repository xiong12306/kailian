import { WEEKDAY_NAMES } from "../../domain/dates";
import type { Weekday } from "../../domain/types";
import { cn } from "../../ui";
import { WEEK_ORDER } from "./weekOrder";

export interface DayPickerProps {
  value: Weekday[];
  onChange: (days: Weekday[]) => void;
  label: string;
}

/** Seven weekday toggles in one row, Monday first. */
export function DayPicker({ value, onChange, label }: DayPickerProps) {
  const toggle = (d: Weekday) =>
    onChange(value.includes(d) ? value.filter((x) => x !== d) : WEEK_ORDER.filter((x) => x === d || value.includes(x)));
  return (
    <div role="group" aria-label={label} className="grid grid-cols-7 gap-1.5">
      {WEEK_ORDER.map((d) => {
        const on = value.includes(d);
        return (
          <button
            key={d}
            type="button"
            aria-pressed={on}
            onClick={() => toggle(d)}
            className={cn(
              "press h-12 rounded-[14px] border text-[14px]",
              on ? "border-accent bg-accent/15 font-semibold text-accent" : "border-line text-ink",
            )}
          >
            {WEEKDAY_NAMES[d].slice(1)}
          </button>
        );
      })}
    </div>
  );
}
