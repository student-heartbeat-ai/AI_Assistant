"use client";

import Link from "next/link";
import { useState } from "react";
import { formatCost, formatMoney, formatQuantity } from "@/lib/format";
import { oneUnit, stockStatus } from "@/lib/stock/rules";
import type { StockItem } from "@/lib/stock/store";
import { input } from "./forms";
import { RecordForm } from "./stock-forms";
import StockBadge from "./StockBadge";
import type { Branch } from "@/lib/branches/store";

const chip = "cursor-pointer rounded-full border px-4 py-1.5 text-sm font-bold";

function Chips<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className={`${chip} ${v === value ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** The stock of the chosen branch, with search, a low filter and quick recording. */
export default function StockList({ items, branches, costs }: { items: StockItem[]; branches: Branch[]; costs: boolean }) {
  const [branch, setBranch] = useState(branches[0]?.id ?? "");
  const [show, setShow] = useState<"all" | "low">("all");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState("");

  const here = items.filter((i) => i.branch === branch);
  const low = here.filter((i) => stockStatus(i) !== "ok");
  const out = here.filter((i) => i.quantity === 0);
  const value = here.reduce((sum, i) => sum + i.quantity * (i.unitCost ?? 0), 0);
  const uncosted = here.filter((i) => i.unitCost === null).length;
  const words = search.trim().toLowerCase();
  const shown = (show === "low" ? low : here).filter((i) => !words || `${i.name} ${i.category}`.toLowerCase().includes(words));

  const tiles: [string, string, string?][] = [
    ["Items", formatQuantity(here.length)],
    ["Low or out", formatQuantity(low.length), out.length ? `${out.length} out of stock` : undefined],
    ...(costs ? [["Stock value", formatMoney(value), uncosted ? `${uncosted} without a cost` : undefined] as [string, string, string?]] : []),
  ];

  return (
    <div className="space-y-5">
      {branches.length > 1 && <Chips label="Branch" value={branch} onChange={setBranch} options={branches.map((b): [string, string] => [b.id, b.name])} />}

      <dl className={`grid gap-3 ${costs ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2"}`}>
        {tiles.map(([name, figure, hint]) => (
          <div key={name} className="card p-4">
            <dt className="text-sm text-muted">{name}</dt>
            <dd className="mt-1 text-2xl font-bold">{figure}</dd>
            {hint && <dd className="text-xs text-muted">{hint}</dd>}
          </div>
        ))}
      </dl>

      <section className="card p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="mr-auto text-lg font-bold">Stock levels{branches.length === 1 && ` • ${branches[0].name}`}</h2>
          <Chips label="Show" value={show} onChange={setShow} options={[["all", "All"], ["low", "Low or out"]]} />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search items" aria-label="Search items" className={`${input} sm:w-60`} />
        </div>

        {shown.length === 0 && (
          <p className="py-6 text-center text-muted">{here.length === 0 ? "No stock items yet. Add the first one above." : "No items match."}</p>
        )}
        <ul>
          {shown.map((item) => (
            <li key={item.id} className="border-t border-line py-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="min-w-0 flex-1 basis-40">
                  <Link href={`/inventory/${item.id}`} className="font-bold underline-offset-2 hover:underline">
                    {item.name}
                  </Link>
                  <p className="text-xs text-muted">
                    {item.category}
                    {costs && item.unitCost !== null && ` • ${formatCost(item.unitCost)} per ${oneUnit(item.unit)}`}
                  </p>
                </div>
                <p className="min-w-24 text-right font-bold whitespace-nowrap">
                  {formatQuantity(item.quantity)} {item.unit}
                </p>
                <span className="mr-auto sm:mr-0 sm:w-24 sm:text-center">
                  <StockBadge status={stockStatus(item)} />
                </span>
                <button
                  type="button"
                  aria-expanded={open === item.id}
                  onClick={() => setOpen(open === item.id ? "" : item.id)}
                  className="cursor-pointer rounded-lg border border-line bg-white px-4 py-2 text-sm font-bold"
                >
                  {open === item.id ? "Close" : "Update"}
                </button>
              </div>
              {open === item.id && (
                <div className="mt-3 rounded-lg bg-page p-3">
                  <RecordForm id={item.id} unit={item.unit} />
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
