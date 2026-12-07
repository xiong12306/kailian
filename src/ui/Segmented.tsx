import { cn } from "./cn";
import { useFieldIds } from "./fieldContext";

export interface SegmentedProps<T extends string | number> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name of the group. */
  label: string;
}

/** Pick one of a few options, shown side by side. */
export function Segmented<T extends string | number>({ options, value, onChange, label }: SegmentedProps<T>) {
  const field = useFieldIds();
  return (
    <div role="radiogroup" aria-label={label} aria-describedby={field?.hintId} className="flex rounded-[14px] border border-line p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "press h-10 min-w-0 flex-1 rounded-[10px] px-1 text-[15px]",
              active ? "bg-line font-semibold text-ink" : "text-soft",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
