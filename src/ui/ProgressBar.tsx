import type { ReactNode } from "react";
import { cn } from "./cn";

export interface ProgressBarProps {
  value: number;
  max: number;
  /** Small text on the left above the bar. */
  label?: ReactNode;
  /** Small text on the right above the bar, e.g. "82 / 130 克". */
  detail?: ReactNode;
  tone?: "accent" | "good" | "warn" | "bad";
}

const tones = { accent: "bg-accent", good: "bg-good", warn: "bg-warn", bad: "bg-bad" };

/** A thin horizontal progress bar with optional label and detail text. */
export function ProgressBar({ value, max, label, detail, tone = "accent" }: ProgressBarProps) {
  const ratio = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  return (
    <div>
      {(label || detail) && (
        <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
          <span className="text-soft">{label}</span>
          <span className="num text-ink">{detail}</span>
        </div>
      )}
      <div
        className="h-1.5 overflow-hidden rounded-full bg-line"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
      >
        <div
          className={cn("h-full rounded-full", tones[tone])}
          style={{ width: `${ratio * 100}%`, transition: "width 400ms ease" }}
        />
      </div>
    </div>
  );
}
