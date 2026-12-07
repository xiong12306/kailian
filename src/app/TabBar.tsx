import { NavLink } from "react-router-dom";
import { cn } from "../ui";

const TABS = [
  { to: "/", label: "今天", end: true },
  { to: "/training", label: "训练", end: false },
  { to: "/nutrition", label: "饮食", end: false },
  { to: "/me", label: "我的", end: false },
];

/** The bottom navigation: four text tabs. */
export function TabBar() {
  return (
    <nav
      aria-label="主导航"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg pb-[var(--safe-bottom)]"
    >
      <ul className="mx-auto flex h-14 max-w-[480px]">
        {TABS.map((t) => (
          <li key={t.to} className="flex-1">
            <NavLink
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                cn(
                  "press relative flex h-full items-center justify-center text-[15px]",
                  isActive ? "font-semibold text-ink" : "text-soft",
                )
              }
            >
              {({ isActive }) => (
                <>
                  {t.label}
                  {isActive && <span className="absolute top-0 h-0.5 w-6 rounded-full bg-accent" aria-hidden="true" />}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
