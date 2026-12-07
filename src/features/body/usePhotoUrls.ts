import { useEffect, useState } from "react";
import type { Photo } from "../../domain/types";

/** Object URLs for the photos' blobs, keyed by photo id. URLs are revoked when the photos change or on unmount. */
export function usePhotoUrls(photos: Photo[] | undefined): Map<number, string> {
  const [urls, setUrls] = useState<Map<number, string>>(() => new Map());
  useEffect(() => {
    const map = new Map<number, string>();
    for (const p of photos ?? []) {
      if (p.id === undefined) throw new Error("照片缺少 id");
      map.set(p.id, URL.createObjectURL(p.blob));
    }
    // URLs are an external resource that must be created and revoked in the same effect; creating them during
    // render would leak them, and StrictMode's remount would leave a memoised map pointing at revoked URLs.
    // oxlint-disable-next-line react/set-state-in-effect
    setUrls(map);
    return () => map.forEach((u) => URL.revokeObjectURL(u));
  }, [photos]);
  return urls;
}
