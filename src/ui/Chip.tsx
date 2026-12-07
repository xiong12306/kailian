import type { ReactNode } from "react";
import { cn } from "./cn";

export interface ChipProps {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}

/** A toggle pill for multi-select lists (weekdays, sports, filters). */
export function Chip({ selected, onClick, children, className }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "press inline-flex h-11 items-center justify-center rounded-full border px-4 text-[15px]",
        selected ? "border-accent bg-accent/15 font-semibold text-accent" : "border-line text-ink",
        className,
      )}
    >
      {children}
    </button>
  );
}
