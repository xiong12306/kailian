import type { Finding } from "../../domain/types";
import { cn } from "../../ui";

const LEVEL: Record<Finding["level"], { label: string; tone: string }> = {
  warn: { label: "要改", tone: "text-bad" },
  note: { label: "留意", tone: "text-warn" },
  good: { label: "做得好", tone: "text-good" },
};

/** The findings of one check, in the given order. `flat` drops the surface block, for use inside a Sheet. */
export function Findings({ findings, flat }: { findings: Finding[]; flat?: boolean }) {
  return (
    <ul className={cn("divide-y divide-line", !flat && "overflow-hidden rounded-2xl bg-surface")}>
      {findings.map((f, i) => (
        <li key={i} className={cn("py-3.5", !flat && "px-4")}>
          <div className="flex items-baseline gap-2">
            <span className={cn("shrink-0 text-[13px] font-semibold", LEVEL[f.level].tone)}>{LEVEL[f.level].label}</span>
            <span className="text-[16px] font-semibold text-ink">{f.title}</span>
          </div>
          <p className="mt-1 text-[14px] leading-relaxed text-soft">{f.detail}</p>
        </li>
      ))}
    </ul>
  );
}
