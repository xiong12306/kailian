import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";

let broken = true;
function Fragile() {
  if (broken) throw new Error("某一页渲染时坏了");
  return <p>页面正常</p>;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.location.hash = "";
});

describe("ErrorBoundary", () => {
  it("shows the original error and can take the user to settings", () => {
    // React reports caught render errors on the console; keep the test output readable.
    vi.spyOn(console, "error").mockImplementation(() => {});
    broken = true;
    render(
      <ErrorBoundary>
        <Fragile />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("某一页渲染时坏了");
    expect(screen.getByRole("button", { name: "重新加载" })).toBeInTheDocument();

    broken = false;
    fireEvent.click(screen.getByRole("button", { name: "去设置" }));
    expect(window.location.hash).toBe("#/me/settings");
    expect(screen.getByText("页面正常")).toBeInTheDocument();
  });
});
