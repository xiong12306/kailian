import type { Exercise } from "../../domain/types";

/** How to do a lift and what goes wrong; shown on the exercise page and in the workout's sheet. */
export function ExerciseNotes({ ex }: { ex: Exercise }) {
  return (
    <div className="flex flex-col gap-6">
      <section>
        <h3 className="mb-2 text-[13px] text-soft">要点</h3>
        <ol className="flex flex-col gap-2.5">
          {ex.cues.map((c, i) => (
            <li key={i} className="flex gap-3 text-[16px] leading-snug">
              <span className="num w-4 shrink-0 text-soft">{i + 1}</span>
              <span>{c}</span>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h3 className="mb-2 text-[13px] text-soft">常见错误</h3>
        <ul className="flex flex-col gap-2.5">
          {ex.mistakes.map((m, i) => (
            <li key={i} className="flex gap-3 text-[16px] leading-snug">
              <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-warn" aria-hidden="true" />
              <span>{m}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
