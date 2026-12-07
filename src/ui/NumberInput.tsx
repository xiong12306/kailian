import { useState } from "react";
import { cn } from "./cn";
import { useFieldIds } from "./fieldContext";

export interface NumberInputProps {
  value: number;
  onChange: (value: number) => void;
  /** Amount the − and + buttons move by. */
  step?: number;
  /**
   * Decimal places kept for typed values and shown; never fewer than the decimals of `step`.
   * Set it when typing may be finer than the buttons, e.g. `step={2} decimals={1}` for dumbbell kg.
   */
  decimals?: number;
  min?: number;
  max?: number;
  unit?: string;
  /** Accessible name, e.g. "体重". */
  label: string;
  size?: "lg" | "md";
}

function decimalsOf(step: number): number {
  const s = String(step);
  const dot = s.indexOf(".");
  return dot === -1 ? 0 : s.length - dot - 1;
}

/** Rounds to `decimals` places and drops float noise. */
function roundTo(n: number, decimals: number): number {
  return Number(n.toFixed(decimals));
}

/**
 * A big numeral with − and + buttons. Typing is allowed; on blur the typed value is rounded to `decimals`
 * and clamped to min/max. Inside a Field the hint describes the input.
 */
export function NumberInput({ value, onChange, step = 1, decimals: decimalsProp, min, max, unit, label, size = "lg" }: NumberInputProps) {
  const field = useFieldIds();
  const decimals = Math.max(decimalsProp ?? 0, decimalsOf(step));
  const format = (n: number) => String(roundTo(n, decimals));
  // While typing, the box shows the raw draft; otherwise it shows the value.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? format(value);

  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
  const bump = (dir: 1 | -1) => onChange(clamp(roundTo(value + dir * step, decimals)));

  const commit = () => {
    const text = draft ?? "";
    setDraft(null);
    const n = Number(text);
    // An empty or unparsable entry leaves the value as it was.
    if (text.trim() === "" || Number.isNaN(n)) return;
    onChange(clamp(roundTo(n, decimals)));
  };

  const big = size === "lg";
  const btn = cn(
    "press flex shrink-0 items-center justify-center rounded-full border border-line text-ink active:bg-line disabled:opacity-30",
    big ? "h-12 w-12" : "h-11 w-11",
  );

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        className={btn}
        onClick={() => bump(-1)}
        disabled={min !== undefined && value <= min}
        aria-label={`${label}减少 ${step}`}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path d="M4 9h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
      <div className="flex min-w-0 flex-1 items-baseline justify-center gap-1">
        <input
          aria-label={label}
          aria-describedby={field?.hintId}
          inputMode={decimals > 0 ? "decimal" : "numeric"}
          value={shown}
          onFocus={(e) => {
            setDraft(format(value));
            e.currentTarget.select();
          }}
          onChange={(e) => setDraft(e.target.value.replace(/[^\d.]/g, ""))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className={cn(
            "font-display num w-full min-w-0 bg-transparent text-center text-ink outline-none",
            big ? "text-[44px] leading-none" : "text-[28px] leading-none",
          )}
          style={{ maxWidth: `${Math.max(shown.length, 2) + 0.6}ch` }}
        />
        {unit && <span className="shrink-0 text-[14px] text-soft">{unit}</span>}
      </div>
      <button
        type="button"
        className={btn}
        onClick={() => bump(1)}
        disabled={max !== undefined && value >= max}
        aria-label={`${label}增加 ${step}`}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path d="M4 9h10M9 4v10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
