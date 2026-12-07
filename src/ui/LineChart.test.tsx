import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LineChart } from "./LineChart";

afterEach(cleanup);

// Font size of the chart labels is 10; a label occupies roughly the 12 px above its baseline.
const LABEL_HEIGHT = 12;

function chart(target: number, height?: number) {
  const { container } = render(
    <LineChart
      label="体重"
      unit="kg"
      target={target}
      height={height}
      points={[
        { x: "2026-12-01", y: 76 },
        { x: "2026-12-04", y: 75.4 },
        { x: "2026-12-08", y: 75.1 },
      ]}
    />,
  );
  const texts = [...container.querySelectorAll("text")];
  const minLabel = texts.find((t) => t.textContent?.startsWith("最低"));
  const targetLabel = texts.find((t) => t.textContent?.startsWith("目标"));
  const targetLine = container.querySelector("line[stroke-dasharray]");
  if (!minLabel || !targetLabel || !targetLine) throw new Error("chart is missing a label or the target line");
  return {
    minBaseline: Number(minLabel.getAttribute("y")),
    targetY: Number(targetLine.getAttribute("y1")),
    targetLabelBaseline: Number(targetLabel.getAttribute("y")),
    dotYs: [...container.querySelectorAll("circle")].map((c) => Number(c.getAttribute("cy"))),
  };
}

describe("LineChart", () => {
  for (const height of [160, 120]) {
    it(`keeps the 最低 label clear of a target at the bottom of the range (height ${height})`, () => {
      const c = chart(70, height);
      const minTop = c.minBaseline - LABEL_HEIGHT;
      expect(c.targetY).toBeLessThan(minTop);
      expect(c.targetLabelBaseline).toBeLessThanOrEqual(c.targetY);
      for (const y of c.dotYs) expect(y).toBeLessThan(minTop);
    });
  }

  it("keeps the lowest data point clear of the 最低 label without a target below it", () => {
    const c = chart(80);
    for (const y of c.dotYs) expect(y).toBeLessThan(c.minBaseline - LABEL_HEIGHT);
  });
});
