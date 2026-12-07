import { useEffect, useState } from "react";
import { today } from "../domain/dates";
import type { Day } from "../domain/types";

/** Milliseconds from now until the next local midnight. */
function msToMidnight(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
}

/**
 * Today's date that stays current: it updates at midnight, and when the page comes back from the background
 * or gets focus (timers do not run while the phone sleeps), so a page left open overnight does not stay on yesterday.
 */
export function useToday(): Day {
  const [day, setDay] = useState(today);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      setDay(today());
      clearTimeout(timer);
      // A timer that fires a little early just finds the same day and waits the rest.
      timer = setTimeout(refresh, msToMidnight());
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    refresh();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  return day;
}
