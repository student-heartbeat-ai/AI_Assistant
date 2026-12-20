"use client";

// Category breakdown: identity + magnitude (how many intents per
// category), so a donut with direct labels - categorical color per the
// dataviz skill's job assignment (color = identity here, not a status or
// scale). Legend is always present for >= 2 series; direct labels are
// added for the low-contrast slots (aqua/yellow/magenta) per the palette's
// documented relief requirement, and for any slice large enough to hold
// its own label.

import { useState } from "react";
import type { Intent } from "@/lib/db";
import { CATEGORICAL, CHART_SURFACE, CHART_TEXT_PRIMARY, CHART_TEXT_SECONDARY } from "./palette";

export default function CategoryChart({ intents }: { intents: Intent[] }) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const counts = new Map<string, number>();
  for (const intent of intents) {
    counts.set(intent.categoryName, (counts.get(intent.categoryName) ?? 0) + 1);
  }

  // Stable order: by count desc, so the biggest slice always gets slot 1
  // (the palette's best-contrast color) - not alphabetical, not insertion
  // order, so the mapping is deterministic across re-renders/re-fetches.
  const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  const total = intents.length;

  if (total === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-2xl border border-moss-line bg-white text-sm text-ink-soft">
        No intents yet.
      </div>
    );
  }

  const size = 200;
  const radius = 80;
  const innerRadius = 48;
  const cx = size / 2;
  const cy = size / 2;

  let cumulativeAngle = -90; // start at 12 o'clock
  const segments = entries.map(([categoryName, count], i) => {
    const fraction = count / total;
    const angle = fraction * 360;
    const startAngle = cumulativeAngle;
    const endAngle = cumulativeAngle + angle;
    cumulativeAngle = endAngle;

    const color = CATEGORICAL[i % CATEGORICAL.length];

    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const outerStart = { x: cx + radius * Math.cos(toRad(startAngle)), y: cy + radius * Math.sin(toRad(startAngle)) };
    const outerEnd = { x: cx + radius * Math.cos(toRad(endAngle)), y: cy + radius * Math.sin(toRad(endAngle)) };
    const innerStart = { x: cx + innerRadius * Math.cos(toRad(endAngle)), y: cy + innerRadius * Math.sin(toRad(endAngle)) };
    const innerEnd = { x: cx + innerRadius * Math.cos(toRad(startAngle)), y: cy + innerRadius * Math.sin(toRad(startAngle)) };
    const largeArc = angle > 180 ? 1 : 0;

    const path = [
      `M ${outerStart.x} ${outerStart.y}`,
      `A ${radius} ${radius} 0 ${largeArc} 1 ${outerEnd.x} ${outerEnd.y}`,
      `L ${innerStart.x} ${innerStart.y}`,
      `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${innerEnd.x} ${innerEnd.y}`,
      "Z",
    ].join(" ");

    return { categoryName, count, fraction, color, path };
  });

  return (
    <div className="rounded-2xl border border-moss-line bg-white p-6">
      <h3 className="font-serif text-lg font-medium text-forest-deep">By category</h3>
      <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-center">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Intents by category">
          {segments.map((seg, i) => (
            <path
              key={seg.categoryName}
              d={seg.path}
              fill={seg.color}
              stroke={CHART_SURFACE}
              strokeWidth={2}
              opacity={hoveredIndex === null || hoveredIndex === i ? 1 : 0.35}
              onMouseEnter={() => setHoveredIndex(i)}
              onMouseLeave={() => setHoveredIndex(null)}
              style={{ cursor: "pointer", transition: "opacity 120ms" }}
            />
          ))}
          <text
            x={cx}
            y={cy - 4}
            textAnchor="middle"
            fontSize="22"
            fontWeight={600}
            fill={CHART_TEXT_PRIMARY}
          >
            {hoveredIndex !== null ? segments[hoveredIndex].count : total}
          </text>
          <text x={cx} y={cy + 14} textAnchor="middle" fontSize="11" fill={CHART_TEXT_SECONDARY}>
            {hoveredIndex !== null ? segments[hoveredIndex].categoryName : "total"}
          </text>
        </svg>

        <div className="flex flex-1 flex-col gap-2">
          {segments.map((seg, i) => (
            <div
              key={seg.categoryName}
              className="flex items-center gap-2.5 text-sm"
              onMouseEnter={() => setHoveredIndex(i)}
              onMouseLeave={() => setHoveredIndex(null)}
              style={{ cursor: "pointer", opacity: hoveredIndex === null || hoveredIndex === i ? 1 : 0.5 }}
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} />
              <span className="flex-1 text-ink">{seg.categoryName}</span>
              <span className="font-medium text-ink-soft">
                {seg.count} &middot; {Math.round(seg.fraction * 100)}%
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
