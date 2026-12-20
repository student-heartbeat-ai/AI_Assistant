"use client";

// Confidence score over time - a magnitude, plotted as a line with the
// sequential blue ramp (one hue, per the dataviz skill's rule: sequential =
// one hue light->dark, never a rainbow). A single series needs no legend
// box (the title names it). Hover shows a crosshair + tooltip per the
// skill's interaction spec for line/area forms.

import { useState } from "react";
import type { Intent } from "@/lib/db";
import { CHART_GRID, CHART_TEXT_SECONDARY, SEQUENTIAL } from "./palette";

export default function ConfidenceChart({ intents }: { intents: Intent[] }) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  // Oldest -> newest, left to right (intents itself is newest-first).
  const points = [...intents].reverse();

  if (points.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-2xl border border-moss-line bg-white text-sm text-ink-soft">
        No intents yet.
      </div>
    );
  }

  const width = 560;
  const height = 200;
  const padding = { top: 16, right: 16, bottom: 28, left: 36 };
  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;

  const xFor = (i: number) => padding.left + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const yFor = (score: number) => padding.top + (1 - score) * plotH;

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xFor(i)} ${yFor(p.confidenceScore)}`)
    .join(" ");

  const areaPath = `${linePath} L ${xFor(points.length - 1)} ${padding.top + plotH} L ${xFor(0)} ${padding.top + plotH} Z`;

  const avgConfidence = points.reduce((sum, p) => sum + p.confidenceScore, 0) / points.length;

  return (
    <div className="rounded-2xl border border-moss-line bg-white p-6">
      <div className="flex items-baseline justify-between">
        <h3 className="font-serif text-lg font-medium text-forest-deep">Confidence over time</h3>
        <span className="text-sm text-ink-soft">
          avg <span className="font-semibold text-forest-deep">{Math.round(avgConfidence * 100)}%</span>
        </span>
      </div>

      <svg
        width="100%"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Confidence score over time"
        className="mt-3"
        onMouseLeave={() => setHoverIndex(null)}
      >
        {/* Gridlines at 0%, 50%, 100% */}
        {[0, 0.5, 1].map((frac) => (
          <g key={frac}>
            <line
              x1={padding.left}
              x2={width - padding.right}
              y1={yFor(frac)}
              y2={yFor(frac)}
              stroke={CHART_GRID}
              strokeWidth={1}
            />
            <text x={padding.left - 8} y={yFor(frac) + 3} textAnchor="end" fontSize="10" fill={CHART_TEXT_SECONDARY}>
              {Math.round(frac * 100)}%
            </text>
          </g>
        ))}

        <path d={areaPath} fill={SEQUENTIAL[100]} opacity={0.5} />
        <path d={linePath} fill="none" stroke={SEQUENTIAL[500]} strokeWidth={2} strokeLinejoin="round" />

        {points.map((p, i) => (
          <circle
            key={p.intentId}
            cx={xFor(i)}
            cy={yFor(p.confidenceScore)}
            r={hoverIndex === i ? 5 : 3}
            fill={SEQUENTIAL[500]}
            stroke="#fff"
            strokeWidth={1.5}
            onMouseEnter={() => setHoverIndex(i)}
            style={{ cursor: "pointer" }}
          />
        ))}

        {hoverIndex !== null && (
          <line
            x1={xFor(hoverIndex)}
            x2={xFor(hoverIndex)}
            y1={padding.top}
            y2={padding.top + plotH}
            stroke={CHART_TEXT_SECONDARY}
            strokeWidth={1}
            strokeDasharray="3 3"
          />
        )}
      </svg>

      {hoverIndex !== null && (
        <div className="mt-2 flex items-center gap-3 rounded-lg bg-[#F5F3EC] px-3 py-2 text-xs text-ink">
          <span className="font-semibold">{Math.round(points[hoverIndex].confidenceScore * 100)}% confident</span>
          <span className="text-ink-soft">&middot; {points[hoverIndex].categoryName}</span>
          <span className="text-ink-soft">
            &middot; {new Date(points[hoverIndex].createdAt).toLocaleString()}
          </span>
        </div>
      )}
    </div>
  );
}
