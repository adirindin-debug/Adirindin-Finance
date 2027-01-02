"use client";

import { useMemo, useState } from "react";

export type ChartPoint = { t: number; v: number };

export type ChartSeries = {
  id: string;
  label: string;
  color: string;
  points: ChartPoint[];
  dashed?: boolean;
  step?: boolean;
};

type Props = {
  series: ChartSeries[];
  ariaLabel: string;
  yFormat: (v: number) => string;
  zeroLine?: boolean;
  markers?: Array<{ t: number; label: string }>;
  height?: number;
};

const W = 720;
const PAD = { top: 16, right: 16, bottom: 36, left: 56 };

function fmtTick(t: number) {
  return new Date(t).toLocaleDateString("en-AU", { month: "short", year: "numeric" });
}

export function SimpleLineChart({
  series,
  ariaLabel,
  yFormat,
  zeroLine = false,
  markers = [],
  height = 280,
}: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const chart = useMemo(() => {
    const pts = series.flatMap((s) => s.points);
    if (pts.length < 2) return null;
    const t0 = Math.min(...pts.map((p) => p.t));
    const t1 = Math.max(...pts.map((p) => p.t));
    let vmin = Math.min(...pts.map((p) => p.v));
    let vmax = Math.max(...pts.map((p) => p.v));
    if (zeroLine) {
      vmin = Math.min(vmin, 0);
      vmax = Math.max(vmax, 0);
    }
    const pad = (vmax - vmin) * 0.08 || 0.1;
    vmin -= pad;
    vmax += pad;
    const xOf = (t: number) => PAD.left + ((t - t0) / Math.max(t1 - t0, 1)) * (W - PAD.left - PAD.right);
    const yOf = (v: number) => PAD.top + ((vmax - v) / Math.max(vmax - vmin, 1e-9)) * (height - PAD.top - PAD.bottom);
    return { t0, t1, vmin, vmax, xOf, yOf };
  }, [series, zeroLine, height]);

  if (!chart) {
    return <p className="py-10 text-center text-sm text-muted">Not enough points to draw this chart.</p>;
  }

  const hoverT = hover;
  const readout = series
    .map((s) => {
      if (hoverT == null || !s.points.length) return null;
      let best = s.points[0]!;
      for (const p of s.points) {
        if (Math.abs(p.t - hoverT) < Math.abs(best.t - hoverT)) best = p;
      }
      return { label: s.label, color: s.color, point: best };
    })
    .filter((x): x is { label: string; color: string; point: ChartPoint } => x != null);

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label={ariaLabel}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - rect.left) / rect.width) * W;
          if (x < PAD.left || x > W - PAD.right) {
            setHover(null);
            return;
          }
          const t = chart.t0 + ((x - PAD.left) / (W - PAD.left - PAD.right)) * (chart.t1 - chart.t0);
          setHover(t);
        }}
      >
        {[0, 0.5, 1].map((f) => {
          const v = chart.vmax - f * (chart.vmax - chart.vmin);
          const y = chart.yOf(v);
          return (
            <g key={f}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} stroke="#243041" />
              <text x={PAD.left - 8} y={y + 4} textAnchor="end" fill="#9aa8b5" fontSize="11">
                {yFormat(v)}
              </text>
            </g>
          );
        })}
        {zeroLine && chart.vmin < 0 && chart.vmax > 0 ? (
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={chart.yOf(0)}
            y2={chart.yOf(0)}
            stroke="#e8eef4"
            strokeWidth="1.25"
          />
        ) : null}
        {markers.map((m) => (
          <g key={`${m.t}-${m.label}`}>
            <line
              x1={chart.xOf(m.t)}
              x2={chart.xOf(m.t)}
              y1={PAD.top}
              y2={height - PAD.bottom}
              stroke="#e8873a"
              strokeDasharray="3 4"
            />
          </g>
        ))}
        {series.map((s) => {
          if (s.points.length < 2) return null;
          const d = s.points
            .map((p, i) => {
              const x = chart.xOf(p.t).toFixed(1);
              const y = chart.yOf(p.v).toFixed(1);
              if (i === 0) return `M${x} ${y}`;
              if (s.step) {
                const prevY = chart.yOf(s.points[i - 1]!.v).toFixed(1);
                return `L${x} ${prevY} L${x} ${y}`;
              }
              return `L${x} ${y}`;
            })
            .join(" ");
          return (
            <path
              key={s.id}
              d={d}
              fill="none"
              stroke={s.color}
              strokeWidth="2"
              strokeDasharray={s.dashed ? "5 4" : undefined}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          );
        })}
        <text x={PAD.left} y={height - 12} fill="#9aa8b5" fontSize="11">
          {fmtTick(chart.t0)}
        </text>
        <text x={W - PAD.right} y={height - 12} textAnchor="end" fill="#9aa8b5" fontSize="11">
          {fmtTick(chart.t1)}
        </text>
      </svg>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {series.map((s) => (
          <span key={s.id} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
      {hoverT != null && readout.length ? (
        <p className="mt-2 font-mono text-xs text-foreground/90">
          {new Date(readout[0]!.point.t).toLocaleDateString("en-AU", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
          {readout.map((r) => ` · ${r.label} ${yFormat(r.point.v)}`).join("")}
        </p>
      ) : null}
    </div>
  );
}
