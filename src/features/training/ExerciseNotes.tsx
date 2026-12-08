import { useState } from "react";
import { demoFrames, framesCredit, motionCredit, motionUrl } from "../../domain/demos";
import type { Exercise } from "../../domain/types";
import { Chip } from "../../ui";

/** The demo of a lift: its start and peak drawings fading into each other, or the whole movement as a small GIF. */
function Demo({ ex }: { ex: Exercise }) {
  const [failed, setFailed] = useState(false);
  const [whole, setWhole] = useState(false);
  const motion = motionUrl(ex.id);
  if (failed) return <p className="text-[14px] text-soft">动作演示没加载出来，联网后再打开这一页。</p>;
  const [start, peak] = demoFrames(ex.id);
  const alt = `${ex.name}的动作演示`;
  const credit = whole ? motionCredit : framesCredit;
  const fail = () => setFailed(true);
  return (
    <figure className="flex flex-col gap-2">
      <div className="relative mx-auto aspect-square w-full max-w-[420px] overflow-hidden rounded-2xl bg-white">
        {whole && motion ? (
          <img key="whole" src={motion} alt={alt} crossOrigin="anonymous" onError={fail} className="h-full w-full object-contain" />
        ) : (
          <>
            <img src={start} alt={alt} crossOrigin="anonymous" onError={fail} className="absolute inset-0 h-full w-full" />
            <img src={peak} alt="" aria-hidden="true" crossOrigin="anonymous" onError={fail} className="demo-peak absolute inset-0 h-full w-full" />
          </>
        )}
      </div>
      <figcaption className="flex items-center justify-between gap-3">
        <span className="flex gap-2">
          {motion && (
            <>
              <Chip selected={!whole} onClick={() => setWhole(false)} className="h-9 px-3.5 text-[14px]">高清</Chip>
              <Chip selected={whole} onClick={() => setWhole(true)} className="h-9 px-3.5 text-[14px]">连贯</Chip>
            </>
          )}
        </span>
        <a href={credit.url} target="_blank" rel="noreferrer" className="text-[11px] text-soft">{credit.name}</a>
      </figcaption>
    </figure>
  );
}

/** How to do a lift and what goes wrong; shown on the exercise page and in the workout's sheet. */
export function ExerciseNotes({ ex }: { ex: Exercise }) {
  return (
    <div className="flex flex-col gap-6">
      <Demo key={ex.id} ex={ex} />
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
