import { useState } from "react";
import { stillUrl } from "../../domain/demos";
import type { Exercise } from "../../domain/types";
import { cn } from "../../ui";

/** A still picture of a lift on a white tile (the pictures are drawn on white). Size it with `className`. */
export function ExerciseStill({ ex, className }: { ex: Exercise; className?: string }) {
  const [failed, setFailed] = useState(false);
  const still = stillUrl(ex.id);
  return (
    <span className={cn("flex aspect-square shrink-0 items-center justify-center overflow-hidden bg-white", className)}>
      {still && !failed ? (
        <img
          src={still}
          alt={`${ex.name}的动作图`}
          width={180}
          height={180}
          loading="lazy"
          crossOrigin="anonymous"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain"
        />
      ) : (
        <span className="text-[11px] text-neutral-400">没有图</span>
      )}
    </span>
  );
}
