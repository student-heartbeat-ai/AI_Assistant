"use client";

import { useEffect, useRef, useState } from "react";
import { formatDay, formatMoney, formatMoneyShort } from "@/lib/format";
import { restaurant } from "@/lib/restaurant";

type Point = { date: string; sales: number; profit: number };

const HEIGHT = 340;
const LEFT = 68;
const RIGHT = 16;
const TOP = 12;
const BOTTOM = 30;

/** A round gap between gridlines that gives about four of them. */
function niceStep(span: number) {
  const raw = span / 4 || 250;
  const size = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * size).find((s) => s >= raw)!;
}

/** A smooth line through every point that never bulges past them. */
function curve(points: [number, number][]) {
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangents = points.map((_, i) => {
    const before = slopes[i - 1] ?? slopes[i];
    const after = slopes[i] ?? before;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return points.slice(1).reduce((path, [x, y], i) => {
    const [px, py] = points[i];
    const third = (x - px) / 3;
    return `${path}C${px + third},${py + tangents[i] * third} ${x - third},${y - tangents[i + 1] * third} ${x},${y}`;
  }, `M${points[0]}`);
}

export default function SalesTrend({ data }: { data: Point[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(700);
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(260, entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, [asTable, data]);

  const values = data.flatMap((d) => [d.sales, d.profit]);
  const top = Math.max(0, ...values);
  const bottom = Math.min(0, ...values);
  const step = niceStep(top - bottom);
  // Profit goes below zero only if something sold for less than its ingredients.
  const min = Math.floor(bottom / step) * step;
  const max = Math.ceil(top / step) * step || step;
  const empty = data.every((d) => d.sales === 0);
  const x = (i: number) => LEFT + (i / (data.length - 1)) * (width - LEFT - RIGHT);
  const y = (v: number) => TOP + (1 - (v - min) / (max - min)) * (HEIGHT - TOP - BOTTOM);
  const line = curve(data.map((d, i) => [x(i), y(d.sales)]));
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step);
  // The first day and every fifth; every tenth when the chart is narrow.
  const every = data.length <= 7 ? (width < 480 ? 2 : 1) : width < 480 ? 10 : 5;
  const labels = data.map((_, i) => i).filter((i) => i === 0 || (i + 1) % every === 0);

  const point = active === null ? null : data[active];
  const pick = (clientX: number, el: Element) => {
    const share = (clientX - el.getBoundingClientRect().left - LEFT) / (width - LEFT - RIGHT);
    setActive(Math.round(Math.min(1, Math.max(0, share)) * (data.length - 1)));
  };

  return (
    <section className="card flex min-w-0 flex-col p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <h2 className="mr-auto text-lg font-bold">Sales &amp; Profit ({restaurant.region.currency.code})</h2>
        <span className="flex items-center gap-2 text-sm">
          <span className="size-3 rounded-full bg-series" aria-hidden="true" /> Sales
        </span>
        <span className="flex items-center gap-2 text-sm">
          <span className="w-5 border-t-2 border-dashed border-compare" aria-hidden="true" /> Gross profit
        </span>
        <button type="button" onClick={() => setAsTable(!asTable)} aria-pressed={asTable} className="cursor-pointer text-sm text-muted underline underline-offset-2">
          {asTable ? "Chart" : "Table"}
        </button>
      </div>

      {asTable ? (
        <div className="max-h-85 overflow-y-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="sticky top-0 bg-white text-left">
              <tr className="border-b border-line">
                <th className="py-2">Date</th>
                <th className="py-2 text-right">Sales</th>
                <th className="py-2 text-right">Gross profit</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.date} className="border-b border-line">
                  <td className="py-1.5">{formatDay(d.date)}</td>
                  <td className="py-1.5 text-right">{formatMoney(d.sales)}</td>
                  <td className="py-1.5 text-right">{formatMoney(d.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : empty ? (
        <p className="my-auto py-16 text-center text-muted">No sales in this period yet.</p>
      ) : (
        <div ref={box} className="relative my-auto w-full overflow-hidden">
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`Daily sales and gross profit, ${formatDay(data[0].date)} to ${formatDay(data[data.length - 1].date)}. Use the arrow keys to read each day.`}
            tabIndex={0}
            onPointerMove={(e) => pick(e.clientX, e.currentTarget)}
            onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
            onPointerLeave={() => setActive(null)}
            onBlur={() => setActive(null)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
              e.preventDefault();
              const move = e.key === "ArrowRight" ? 1 : -1;
              setActive(active === null ? 0 : Math.min(data.length - 1, Math.max(0, active + move)));
            }}
            className="block touch-pan-y"
          >
            <defs>
              <linearGradient id="sales-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--color-series)" stopOpacity="0.28" />
                <stop offset="1" stopColor="var(--color-series)" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={LEFT} x2={width - RIGHT} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeDasharray={t === 0 ? undefined : "5 5"} />
                <text x={LEFT - 12} y={y(t) + 4} textAnchor="end" className="fill-muted text-xs">
                  {formatMoneyShort(t)}
                </text>
              </g>
            ))}
            {labels.map((i) => (
              <text key={i} x={x(i)} y={HEIGHT - 6} textAnchor={i === data.length - 1 ? "end" : "middle"} className="fill-muted text-xs">
                {formatDay(data[i].date)}
              </text>
            ))}
            <path d={`${line}L${x(data.length - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill="url(#sales-fill)" />
            <path d={line} fill="none" stroke="var(--color-series)" strokeWidth="2.5" strokeLinecap="round" />
            <path
              d={`M${data.map((d, i) => `${x(i)},${y(d.profit)}`).join("L")}`}
              fill="none"
              stroke="var(--color-compare)"
              strokeWidth="2"
              strokeDasharray="7 6"
            />
            {point && active !== null && (
              <g>
                <line x1={x(active)} x2={x(active)} y1={TOP} y2={y(min)} stroke="var(--color-muted)" strokeWidth="1" />
                <circle cx={x(active)} cy={y(point.sales)} r="5" fill="var(--color-series)" stroke="white" strokeWidth="2" />
                <circle cx={x(active)} cy={y(point.profit)} r="5" fill="var(--color-compare)" stroke="white" strokeWidth="2" />
              </g>
            )}
          </svg>
          {point && active !== null && (
            <div
              role="status"
              className="pointer-events-none absolute top-2 rounded-lg border border-line bg-white px-3 py-2 text-sm whitespace-nowrap shadow-md"
              style={x(active) > width / 2 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }}
            >
              <p className="font-bold">{formatDay(point.date)}</p>
              <p className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-series" aria-hidden="true" />
                Sales <strong className="ml-auto pl-3">{formatMoney(point.sales)}</strong>
              </p>
              <p className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-compare" aria-hidden="true" />
                Gross profit <strong className="ml-auto pl-3">{formatMoney(point.profit)}</strong>
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
