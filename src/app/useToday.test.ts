import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useToday } from "./useToday";

afterEach(() => {
  vi.useRealTimers();
});

describe("useToday", () => {
  it("moves to the next day at midnight", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 23, 59, 30));
    const { result } = renderHook(() => useToday());
    expect(result.current).toBe("2026-12-08");
    act(() => vi.advanceTimersByTime(29_000));
    expect(result.current).toBe("2026-12-08");
    act(() => vi.advanceTimersByTime(2_000));
    expect(result.current).toBe("2026-12-09");
    // And again the night after.
    act(() => vi.advanceTimersByTime(24 * 3600_000));
    expect(result.current).toBe("2026-12-10");
  });

  it("catches up when the page comes back from the background or gets focus", () => {
    // Timers do not run while the phone sleeps; only Date moves on.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 8, 22, 0));
    const { result } = renderHook(() => useToday());
    expect(result.current).toBe("2026-12-08");

    vi.setSystemTime(new Date(2026, 11, 9, 7, 0));
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current).toBe("2026-12-09");

    vi.setSystemTime(new Date(2026, 11, 10, 7, 0));
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(result.current).toBe("2026-12-10");
  });

  it("removes its listeners and timer on unmount", () => {
    vi.useFakeTimers();
    const removeDoc = vi.spyOn(document, "removeEventListener");
    const removeWin = vi.spyOn(window, "removeEventListener");
    const { unmount } = renderHook(() => useToday());
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    expect(removeDoc).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    expect(removeWin).toHaveBeenCalledWith("focus", expect.any(Function));
  });
});
