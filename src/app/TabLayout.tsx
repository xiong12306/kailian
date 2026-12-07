import type { CSSProperties } from "react";
import { Outlet } from "react-router-dom";
import { TabBar } from "./TabBar";

/** Pages with the bottom tab bar. Sets --tabbar-h so Page footers and toasts sit above it. */
export function TabLayout() {
  return (
    <div style={{ "--tabbar-h": "calc(56px + 1px)" } as CSSProperties}>
      <Outlet />
      <TabBar />
    </div>
  );
}
