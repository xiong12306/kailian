import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ToastContext } from "./toastContext";

/**
 * Provides useToast() to the tree and renders the toast. Mounted once in the app shell.
 * The toast shows at the top, under the safe-area inset, so it never covers the tab bar or a Page footer button.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; key: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const show = useCallback((message: string) => {
    window.clearTimeout(timer.current);
    setToast({ message, key: Date.now() });
    timer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] z-50 flex justify-center px-5"
      >
        {toast && (
          <div
            key={toast.key}
            className="max-w-[440px] rounded-[14px] bg-ink px-4 py-3 text-[15px] text-bg"
            style={{ animation: "toast-in 180ms ease-out" }}
          >
            {toast.message}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
