import type { Finding } from "../../domain/types";

const LEVEL: Record<Finding["level"], { name: string; tone: string }> = {
  warn: { name: "要改", tone: "text-warn" },
  note: { name: "留意", tone: "text-soft" },
  good: { name: "做得好", tone: "text-good" },
};

/** The rule-based findings of a week: what was seen and what to do, most urgent first. */
export function FindingList({ findings }: { findings: Finding[] }) {
  if (findings.length === 0) return null;
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
      {findings.map((f, i) => (
        <li key={i} className="px-4 py-3.5">
          <div className="flex items-baseline gap-2">
            <span className={`shrink-0 text-[13px] font-semibold ${LEVEL[f.level].tone}`}>{LEVEL[f.level].name}</span>
            <span className="text-[16px] font-semibold text-ink">{f.title}</span>
          </div>
          <p className="mt-1 text-[14px] leading-relaxed text-soft">{f.detail}</p>
        </li>
      ))}
    </ul>
  );
}
