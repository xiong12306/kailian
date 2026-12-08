import { useState } from "react";
import { demoUrl } from "../../domain/demos";
import type { Exercise } from "../../domain/types";

/** The looping demo of a lift. The GIFs are drawn on white, so they sit on a white card in both themes. */
function Demo({ name, src }: { name: string; src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="text-[14px] text-soft">动作演示没加载出来，联网后再打开这一页。</p>;
  return (
    <figure className="flex flex-col items-center gap-1 rounded-2xl bg-white px-4 pt-3 pb-2">
      <img
        src={src}
        alt={`${name}的动作演示`}
        width={220}
        height={220}
        crossOrigin="anonymous"
        onError={() => setFailed(true)}
      />
      <figcaption className="self-end text-[11px] text-neutral-400">
        <a href="https://gymvisual.com/" target="_blank" rel="noreferrer">© Gym visual</a>
      </figcaption>
    </figure>
  );
}

/** How to do a lift and what goes wrong; shown on the exercise page and in the workout's sheet. */
export function ExerciseNotes({ ex }: { ex: Exercise }) {
  const demo = demoUrl(ex.id);
  return (
    <div className="flex flex-col gap-6">
      {demo && <Demo key={ex.id} name={ex.name} src={demo} />}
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
