import { liveQuery } from "dexie";
import { useEffect, useState } from "react";

/**
 * A Dexie live query that hands back its error instead of throwing during render, so pages can show ErrorNote.
 * `data` is undefined while loading.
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

/** The current time, updated every `ms`. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}
