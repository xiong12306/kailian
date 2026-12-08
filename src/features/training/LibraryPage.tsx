import { useState } from "react";
import { Link } from "react-router-dom";
import { useActivePlan } from "../../db";
import { EXERCISES, exercise } from "../../domain/exercises";
import type { Exercise, Muscle } from "../../domain/types";
import { Chip, Page, TextInput } from "../../ui";
import { ExerciseStill } from "./ExerciseStill";
import { EQUIPMENT_NAMES, MUSCLE_NAMES } from "./names";

const MUSCLES = Object.keys(MUSCLE_NAMES) as Muscle[];

/** One exercise: a still picture, then its name. The demo only plays on its own page. */
function Card({ ex }: { ex: Exercise }) {
  return (
    <Link to={`/training/exercise/${ex.id}`} className="press flex flex-col overflow-hidden rounded-2xl bg-surface">
      <ExerciseStill ex={ex} />
      <div className="px-3 py-2.5">
        <div className="truncate text-[15px] text-ink">{ex.name}</div>
        <div className="mt-0.5 text-[12px] text-soft">{EQUIPMENT_NAMES[ex.equipment]}</div>
      </div>
    </Link>
  );
}

interface Group { key: string; name: string; exercises: Exercise[] }

/** Every exercise the app knows, with a picture, to browse and learn from. */
export default function LibraryPage() {
  const plan = useActivePlan();
  // null is everything; "plan" is the active plan, one group per training day.
  const [only, setOnly] = useState<Muscle | "plan" | null>(null);
  const [query, setQuery] = useState("");

  const q = query.trim();
  const all: Group[] =
    only === "plan" && plan
      ? plan.days.map((d) => ({ key: d.id, name: d.name, exercises: d.items.map((it) => exercise(it.exerciseId)) }))
      : MUSCLES.filter((m) => only === null || only === m).map((m) => ({
          key: m,
          name: MUSCLE_NAMES[m],
          exercises: EXERCISES.filter((e) => e.primary === m),
        }));
  const groups = all.map((g) => ({ ...g, exercises: g.exercises.filter((e) => e.name.includes(q)) })).filter((g) => g.exercises.length > 0);

  return (
    <Page title="动作库" back>
      <TextInput type="search" aria-label="搜动作" placeholder="搜动作，比如 深蹲" value={query} onChange={setQuery} />
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        <Chip className="shrink-0" selected={only === null} onClick={() => setOnly(null)}>全部</Chip>
        {plan && <Chip className="shrink-0" selected={only === "plan"} onClick={() => setOnly("plan")}>我的计划</Chip>}
        {MUSCLES.map((m) => (
          <Chip key={m} className="shrink-0" selected={only === m} onClick={() => setOnly(m)}>{MUSCLE_NAMES[m]}</Chip>
        ))}
      </div>
      {groups.length === 0 && <p className="py-10 text-center text-[15px] text-soft">没有名字里带“{q}”的动作。</p>}
      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`group-${g.key}`}>
          <h2 id={`group-${g.key}`} className="mb-3 font-display text-[22px]">{g.name}</h2>
          <div className="grid grid-cols-2 gap-3">
            {g.exercises.map((e) => (
              <Card key={e.id} ex={e} />
            ))}
          </div>
        </section>
      ))}
      <p className="text-[12px] text-soft">
        Exercise data by <a href="https://repdb.co" target="_blank" rel="noreferrer">RepDB (repdb.co)</a>
        ，动图 <a href="https://gymvisual.com/" target="_blank" rel="noreferrer">© Gym visual</a>
      </p>
    </Page>
  );
}
