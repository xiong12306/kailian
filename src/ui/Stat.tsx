import type { ReactNode } from "react";
import { cn } from "./cn";

export interface StatProps {
  value: ReactNode;
  unit?: string;
  label: ReactNode;
  size?: "xl" | "lg" | "md";
  /** Colors the number, e.g. "text-good". */
  tone?: string;
  className?: string;
}

const sizes = { xl: "text-[56px]", lg: "text-[40px]", md: "text-[28px]" };

/** A big numeral with a small quiet label under it. */
export function Stat({ value, unit, label, size = "lg", tone, className }: StatProps) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="flex items-baseline gap-1">
        <span className={cn("font-display num leading-none", sizes[size], tone ?? "text-ink")}>{value}</span>
        {unit && <span className="text-[13px] text-soft">{unit}</span>}
      </div>
      <div className="mt-1.5 text-[13px] text-soft">{label}</div>
    </div>
  );
}
