import { useLiveQuery } from "dexie-react-hooks";

export type Live<T> = { ok: true; data: T } | { ok: false; error: unknown };

/**
 * useLiveQuery that hands a thrown error back as a value, so the page can show it with ErrorNote
 * instead of the error escaping render. undefined while loading.
 */
export function useLive<T>(querier: () => Promise<T>, deps: unknown[]): Live<T> | undefined {
  return useLiveQuery(async (): Promise<Live<T>> => {
    try {
      return { ok: true, data: await querier() };
    } catch (error) {
      return { ok: false, error };
    }
  }, deps);
}
