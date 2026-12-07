import { liveQuery } from "dexie";
import { useEffect, useState } from "react";

/**
 * A Dexie live query that hands back its error instead of throwing during render, so pages can show ErrorNote.
 * Loading: data undefined and error null. Failed: data undefined and error set. Results of earlier deps never show under new deps.
 */
export function useLive<T>(query: () => Promise<T>, deps: readonly unknown[]): { data: T | undefined; error: unknown } {
  const [state, setState] = useState<{ deps: readonly unknown[]; data: T | undefined; error: unknown }>({ deps, data: undefined, error: null });
  useEffect(() => {
    const sub = liveQuery(query).subscribe({
      next: (data) => setState({ deps, data, error: null }),
      error: (error: unknown) => setState({ deps, data: undefined, error }),
    });
    return () => sub.unsubscribe();
    // The caller lists what the query depends on, like useEffect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  // Results of a previous query must not show up under new deps.
  const fresh = state.deps.length === deps.length && state.deps.every((d, i) => Object.is(d, deps[i]));
  return fresh ? { data: state.data, error: state.error } : { data: undefined, error: null };
}
