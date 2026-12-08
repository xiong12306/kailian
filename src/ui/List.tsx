import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "./cn";

/** A surface block of Rows separated by hairlines. Do not nest Lists or put cards inside. */
export function List({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cn("divide-y divide-line overflow-hidden rounded-2xl bg-surface", className)}>{children}</ul>;
}

export interface RowProps {
  title: ReactNode;
  /** Second line in small quiet text. */
  sub?: ReactNode;
  /** Quiet text on the right, e.g. a value or a date. */
  detail?: ReactNode;
  /** Navigate on tap. */
  to?: string;
  onClick?: () => void;
  /** Content before the title, e.g. a picture. */
  leading?: ReactNode;
  /** Custom right-side content (replaces the chevron). */
  trailing?: ReactNode;
}

/** One line in a List; tappable when given `to` or `onClick`. */
export function Row({ title, sub, detail, to, onClick, leading, trailing }: RowProps) {
  const tappable = to !== undefined || onClick !== undefined;
  const body = (
    <>
      {leading}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[16px] text-ink">{title}</div>
        {sub && <div className="mt-0.5 truncate text-[13px] text-soft">{sub}</div>}
      </div>
      {detail && <div className="num shrink-0 text-[15px] text-soft">{detail}</div>}
      {trailing ??
        (tappable && (
          <svg width="16" height="16" viewBox="0 0 16 16" className="shrink-0 text-soft/70" aria-hidden="true">
            <path d="m6 3.5 4.5 4.5L6 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ))}
    </>
  );
  const cls = "flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left";
  return (
    <li>
      {to !== undefined ? (
        <Link to={to} className={cn(cls, "active:bg-line/60")}>
          {body}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={cn(cls, "active:bg-line/60")}>
          {body}
        </button>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}
