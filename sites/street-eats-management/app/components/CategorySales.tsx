"use client";

import { useState } from "react";
import { formatChange, formatMoney } from "@/lib/format";

type Category = { name: string; sales: number; previous: number };

export default function CategorySales({ data }: { data: Category[] }) {
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(1, ...data.flatMap((c) => [c.sales, c.previous]));
  // The longest bar stops short of the edge, leaving room for its value.
  const width = (value: number) => `calc((100% - 7rem) * ${value / max})`;

  return (
    <section className="card @container flex min-w-0 flex-col p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="mr-auto text-lg font-bold">Sales by Category</h2>
        <span className="flex items-center gap-2 text-sm">
          <span className="size-3 rounded-sm bg-series" aria-hidden="true" /> This period
        </span>
        <span className="flex items-center gap-2 text-sm">
          <span className="size-3 rounded-sm bg-compare" aria-hidden="true" /> Previous period
        </span>
        <button type="button" onClick={() => setAsTable(!asTable)} aria-pressed={asTable} className="cursor-pointer text-sm text-muted underline underline-offset-2">
          {asTable ? "Chart" : "Table"}
        </button>
      </div>

      {data.length === 0 ? (
        <p className="my-auto py-16 text-center text-muted">No sales in this period yet.</p>
      ) : asTable ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left">
              <tr className="border-b border-line">
                <th className="py-2">Category</th>
                <th className="py-2 text-right">This period</th>
                <th className="py-2 pl-3 text-right">Previous period</th>
              </tr>
            </thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.name} className="border-b border-line">
                  <td className="py-2">{c.name}</td>
                  <td className="py-2 text-right">{formatMoney(c.sales)}</td>
                  <td className="py-2 pl-3 text-right">{formatMoney(c.previous)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="flex flex-1 flex-col justify-around gap-3">
          {data.map((c) => (
            <li key={c.name} tabIndex={0} className="group relative grid items-center gap-x-3 gap-y-1 rounded-md @sm:grid-cols-[6.5rem_1fr]">
              <span className="text-sm @sm:text-right">{c.name}</span>
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="h-6 rounded-r bg-series" style={{ width: width(c.sales) }} aria-hidden="true" />
                  <span className="text-sm font-bold whitespace-nowrap">
                    <span className="sr-only">This period </span>
                    {formatMoney(c.sales)}
                  </span>
                </div>
                <span className="block h-3 rounded-r bg-compare" style={{ width: width(c.previous) }} aria-hidden="true" />
                <span className="sr-only">Previous period {formatMoney(c.previous)}</span>
              </div>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-0 bottom-full z-10 hidden rounded-lg border border-line bg-white px-3 py-2 text-sm whitespace-nowrap shadow-md group-hover:block group-focus:block"
              >
                <strong>{c.name}</strong>
                <br />
                Previous period {formatMoney(c.previous)}
                <br />
                Change {c.previous > 0 ? formatChange(c.sales / c.previous - 1) : "—"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
