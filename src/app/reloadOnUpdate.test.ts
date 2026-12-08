import { describe, expect, it, vi } from "vitest";
import { reloadOnUpdate } from "./reloadOnUpdate";

function fakeWorkers(controller: object | null) {
  const target = new EventTarget();
  return Object.assign(target, { controller }) as unknown as ServiceWorkerContainer;
}

describe("reloadOnUpdate", () => {
  it("reloads the page when a new version takes over from the one that served it", () => {
    const workers = fakeWorkers({});
    const reload = vi.fn();
    reloadOnUpdate(workers, reload);
    workers.dispatchEvent(new Event("controllerchange"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("leaves the page alone on the first install, when nothing was controlling it", () => {
    const workers = fakeWorkers(null);
    const reload = vi.fn();
    reloadOnUpdate(workers, reload);
    workers.dispatchEvent(new Event("controllerchange"));
    expect(reload).not.toHaveBeenCalled();
  });
});
