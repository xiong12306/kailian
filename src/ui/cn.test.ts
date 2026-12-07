import { describe, expect, it } from "vitest";
import { cn } from "./cn";

describe("cn", () => {
  it("joins classes and skips falsy parts", () => {
    expect(cn("a", false, null, undefined, "b")).toBe("a b");
  });

  it("lets a later theme color class win over an earlier one of the same property", () => {
    expect(cn("border border-line text-ink active:bg-surface", "border-transparent text-bad")).toBe(
      "border active:bg-surface border-transparent text-bad",
    );
    expect(cn("bg-accent text-on-accent", "bg-bad text-white")).toBe("bg-bad text-white");
    expect(cn("text-ink", "text-accent/70")).toBe("text-accent/70");
  });

  it("keeps size, alignment and variant-prefixed classes that are not colors", () => {
    expect(cn("text-[15px] text-center text-ink", "text-soft")).toBe("text-[15px] text-center text-soft");
    expect(cn("border-2 border-line", "border-b")).toBe("border-2 border-line border-b");
    expect(cn("active:text-ink text-soft", "text-bad")).toBe("active:text-ink text-bad");
  });
});
