import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { cn } from "./cn";

export interface PageProps {
  title: ReactNode;
  /** Shows a back button: a path to go to, true to go back in history, or a handler. */
  back?: string | true | (() => void);
  /** Small control at the top right, e.g. a ghost button. */
  action?: ReactNode;
  /** Sticks to the bottom of the screen; put the page's primary button here. */
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/** A screen: header with title, padded content column (max 480px) and an optional sticky footer. Handles safe areas. */
export function Page({ title, back, action, footer, children, className }: PageProps) {
  const navigate = useNavigate();
  const goBack = () => {
    if (typeof back === "function") {
      back();
    } else if (back === true) {
      const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
      if (idx > 0) navigate(-1);
      else navigate("/");
    } else if (back !== undefined) {
      navigate(back);
    }
  };
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col">
      <header className="px-5 pt-[max(env(safe-area-inset-top),12px)]">
        {(back !== undefined || action) && (
          <div className="-ml-3 flex h-11 items-center justify-between">
            {back !== undefined ? (
              <button
                type="button"
                onClick={goBack}
                className="press flex h-11 items-center gap-1 rounded-full pl-2 pr-3 text-[15px] text-soft"
              >
                <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M12.5 4.5 7 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                返回
              </button>
            ) : (
              <span />
            )}
            {action && <div className="flex items-center">{action}</div>}
          </div>
        )}
        <h1 className="font-display pb-4 pt-3 text-[30px] leading-tight">{title}</h1>
      </header>
      <main
        className={cn(
          "flex-1 px-5",
          footer ? "pb-6" : "pb-[calc(var(--tabbar-h)+var(--safe-bottom)+32px)]",
          className,
        )}
      >
        {children}
      </main>
      {footer && (
        <div className="sticky bottom-[var(--tabbar-h)] z-10 bg-bg px-5 pb-[calc(var(--safe-bottom)+16px)] pt-3">
          {footer}
        </div>
      )}
    </div>
  );
}
