import { useId } from "react";

export interface ChartPoint {
  x: string;
  y: number;
}

export interface LineChartProps {
  /** Data points; drawn as dots joined by a thin line. x values that are Days ("YYYY-MM-DD") are spaced by date. */
  points: ChartPoint[];
  /** A second, emphasised line over the same x axis, e.g. a 7-day average. */
  trend?: ChartPoint[];
  /** A dashed horizontal goal line. */
  target?: number;
  unit?: string;
  height?: number;
  label: string;
}

const W = 320;
const PAD = { top: 12, right: 8, bottom: 22, left: 8 };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Gap between the top padding and the highest value, px. */
const PLOT_TOP = 6;
/** Band above the axis kept free for the "最低" label, px. */
const PLOT_BOTTOM = 18;

function fmt(n: number): string {
  return String(Number(n.toFixed(1)));
}

/** A plain SVG line chart: min/max on the left, first/last x under the axis. */
export function LineChart({ points, trend = [], target, unit = "", height = 160, label }: LineChartProps) {
  const clip = useId();
  const all = [...points, ...trend];
  if (all.length === 0) return null;

  const byDate = all.every((p) => DAY.test(p.x));
  const xs = byDate ? [...new Set(all.map((p) => p.x))].sort() : [...new Set(all.map((p) => p.x))];
  const xKey = (x: string) => (byDate ? Date.parse(`${x}T00:00:00`) : xs.indexOf(x));
  const x0 = xKey(xs[0]);
  const x1 = xKey(xs[xs.length - 1]);

  const ys = all.map((p) => p.y).concat(target === undefined ? [] : [target]);
  let lo = Math.min(...ys);
  let hi = Math.max(...ys);
  if (hi - lo < 1) {
    lo -= 0.5;
    hi += 0.5;
  }

  const innerW = W - PAD.left - PAD.right;
  // The lowest value (data or target) is drawn PLOT_BOTTOM px above the axis, leaving a band for the "最低" label,
  // so neither a data point nor the target line ever runs through it.
  const yTop = PAD.top + PLOT_TOP;
  const yBottom = height - PAD.bottom - PLOT_BOTTOM;
  const px = (x: string) => PAD.left + (x1 === x0 ? innerW / 2 : ((xKey(x) - x0) / (x1 - x0)) * innerW);
  const py = (y: number) => yTop + (1 - (y - lo) / (hi - lo)) * (yBottom - yTop);
  const path = (ps: ChartPoint[]) => ps.map((p, i) => `${i === 0 ? "M" : "L"}${px(p.x).toFixed(1)},${py(p.y).toFixed(1)}`).join("");

  const shortX = (x: string) => (byDate ? `${Number(x.slice(5, 7))}月${Number(x.slice(8, 10))}日` : x);
  const dataMin = Math.min(...all.map((p) => p.y));
  const dataMax = Math.max(...all.map((p) => p.y));

  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${height}`} className="block w-full" role="img" aria-label={label}>
        <defs>
          <clipPath id={clip}>
            <rect x={0} y={0} width={W} height={height - PAD.bottom + 4} />
          </clipPath>
        </defs>
        <line x1={PAD.left} x2={W - PAD.right} y1={height - PAD.bottom} y2={height - PAD.bottom} stroke="var(--line)" />
        {target !== undefined && (
          <g>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={py(target)}
              y2={py(target)}
              stroke="var(--good)"
              strokeDasharray="4 4"
              strokeWidth={1}
            />
            <text x={W - PAD.right} y={py(target) - 4} textAnchor="end" fontSize="10" fill="var(--good)">
              目标 {fmt(target)}
              {unit}
            </text>
          </g>
        )}
        <g clipPath={`url(#${clip})`}>
          {points.length > 1 && (
            <path d={path(points)} fill="none" stroke={trend.length ? "var(--soft)" : "var(--accent)"} strokeOpacity={trend.length ? 0.5 : 1} strokeWidth={trend.length ? 1 : 2} strokeLinejoin="round" />
          )}
          {points.map((p, i) => (
            <circle key={i} cx={px(p.x)} cy={py(p.y)} r={trend.length ? 2 : 2.5} fill={trend.length ? "var(--soft)" : "var(--accent)"} />
          ))}
          {trend.length > 1 && <path d={path(trend)} fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />}
        </g>
        <text x={PAD.left} y={PAD.top - 2} fontSize="10" fill="var(--soft)">
          最高 {fmt(dataMax)}
          {unit}
        </text>
        <text x={PAD.left} y={height - PAD.bottom - 4} fontSize="10" fill="var(--soft)">
          最低 {fmt(dataMin)}
          {unit}
        </text>
        <text x={PAD.left} y={height - 6} fontSize="10" fill="var(--soft)">
          {shortX(xs[0])}
        </text>
        {xs.length > 1 && (
          <text x={W - PAD.right} y={height - 6} fontSize="10" fill="var(--soft)" textAnchor="end">
            {shortX(xs[xs.length - 1])}
          </text>
        )}
      </svg>
    </figure>
  );
}
