import type { ApiError } from "../../server/protocol";

export const API = "https://xjloveqrj.pw/kailian-api";

// Tests point this at a server they start themselves.
let base = API;

export function setApiBase(url: string): void {
  base = url;
}

/** The server answered with a non-2xx status; `message` is its one-sentence explanation. */
export class ApiFailure extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiFailure";
    this.status = status;
  }
}

/**
 * One request to the sync server. JSON responses are parsed, 204 gives undefined, anything else (photo bytes) a Blob.
 * A network failure is fetch's own TypeError.
 */
export async function call<T>(path: string, init: { method?: string; token?: string; json?: unknown; body?: Blob }): Promise<T> {
  const headers: Record<string, string> = {};
  if (init.token !== undefined) headers.Authorization = `Bearer ${init.token}`;
  let body: string | Blob | undefined;
  if (init.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(init.json);
  } else if (init.body !== undefined) {
    headers["Content-Type"] = init.body.type;
    body = init.body;
  }
  const res = await fetch(base + path, { method: init.method ?? "GET", headers, body });
  const isJson = (res.headers.get("Content-Type") ?? "").startsWith("application/json");
  if (!res.ok) {
    // Our server always explains itself in JSON; anything else came from a proxy in between.
    if (!isJson) throw new ApiFailure(res.status, `服务器出错了（${res.status}）`);
    throw new ApiFailure(res.status, ((await res.json()) as ApiError).error);
  }
  if (res.status === 204) return undefined as T;
  return (isJson ? await res.json() : await res.blob()) as T;
}
