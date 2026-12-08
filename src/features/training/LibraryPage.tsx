import { useState } from "react";
import { Link } from "react-router-dom";
import { demoUrl } from "../../domain/demos";
import { EXERCISES } from "../../domain/exercises";
import type { Exercise, Muscle } from "../../domain/types";
import { Chip, Page } from "../../ui";
import { EQUIPMENT_NAMES, MUSCLE_NAMES } from "./names";

const MUSCLES = Object.keys(MUSCLE_NAMES) as Muscle[];

/** One exercise: its demo on a white tile (the GIFs are drawn on white), then its name. */
function Card({ ex }: { ex: Exercise }) {
  const [failed, setFailed] = useState(false);
  const demo = demoUrl(ex.id);
  return (
    <Link to={`/training/exercise/${ex.id}`} className="press flex flex-col overflow-hidden rounded-2xl bg-surface">
      <div className="flex aspect-square items-center justify-center bg-white">
        {demo && !failed ? (
          <img
            src={demo}
            alt={`${ex.name}的动作演示`}
            width={180}
            height={180}
            loading="lazy"
            crossOrigin="anonymous"
            onError={() => setFailed(true)}
            className="h-full w-full object-contain"
          />
        ) : (
          <span className="text-[13px] text-neutral-400">{demo ? "演示没加载出来" : "暂无演示"}</span>
        )}
      </div>
      <div className="px-3 py-2.5">
        <div className="truncate text-[15px] text-ink">{ex.name}</div>
        <div className="mt-0.5 text-[12px] text-soft">{EQUIPMENT_NAMES[ex.equipment]}</div>
      </div>
    </Link>
  );
}

/** Every exercise the app knows, with its demo, to browse and learn from. */
export default function LibraryPage() {
  const [only, setOnly] = useState<Muscle | null>(null);
  return (
    <Page title="动作库" back>
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        <Chip className="shrink-0" selected={only === null} onClick={() => setOnly(null)}>全部</Chip>
        {MUSCLES.map((m) => (
          <Chip key={m} className="shrink-0" selected={only === m} onClick={() => setOnly(m)}>{MUSCLE_NAMES[m]}</Chip>
        ))}
      </div>
      {MUSCLES.filter((m) => only === null || only === m).map((m) => (
        <section key={m} aria-labelledby={`muscle-${m}`}>
          <h2 id={`muscle-${m}`} className="mb-3 font-display text-[22px]">{MUSCLE_NAMES[m]}</h2>
          <div className="grid grid-cols-2 gap-3">
            {EXERCISES.filter((e) => e.primary === m).map((e) => (
              <Card key={e.id} ex={e} />
            ))}
          </div>
        </section>
      ))}
      <p className="text-[12px] text-soft">
        动图 <a href="https://gymvisual.com/" target="_blank" rel="noreferrer">© Gym visual</a>
      </p>
    </Page>
  );
}
