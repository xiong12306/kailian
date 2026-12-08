/**
 * The service worker serves the copy of the app it cached, so a newly published version only
 * shows after a reload. Reload as soon as the new worker takes over; a first install is not an update.
 */
export function reloadOnUpdate(workers: ServiceWorkerContainer, reload: () => void): void {
  if (!workers.controller) return;
  workers.addEventListener("controllerchange", reload, { once: true });
}
