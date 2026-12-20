"use client";

import { useRef, useState, useTransition } from "react";
import { formatCost, formatQuantity } from "@/lib/format";
import { completeSale } from "@/lib/sales/actions";
import { PAYMENT_NAMES, PAYMENTS, type Payment } from "@/lib/sales/rules";
import type { Shortage } from "@/lib/sales/store";
import { input, newToken, primary, secondary } from "./forms";
import type { Branch } from "@/lib/branches/store";

export type MenuItem = { id: string; branch: string; name: string; category: string; price: number; problem: string | null };

const step = "size-9 cursor-pointer rounded-lg border border-line bg-white text-lg font-bold";

export default function SellScreen({ products, branches }: { products: MenuItem[]; branches: Branch[] }) {
  const [branch, setBranch] = useState(branches[0].id);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [payment, setPayment] = useState<Payment>("cash");
  const [search, setSearch] = useState("");
  const [shortages, setShortages] = useState<Shortage[]>([]);
  const [result, setResult] = useState<{ error?: string; done?: string }>({});
  const [pending, startTransition] = useTransition();
  // One token per order, so pressing again after a lost connection saves one sale.
  const token = useRef<string | null>(null);

  const here = products.filter((p) => p.branch === branch);
  const words = search.trim().toLowerCase();
  const shown = here.filter((p) => !words || `${p.name} ${p.category}`.toLowerCase().includes(words));
  const categories = [...new Set(shown.map((p) => p.category))];
  const order = here.filter((p) => cart[p.id]);
  const total = order.reduce((sum, p) => sum + p.price * cart[p.id], 0);
  const count = order.reduce((sum, p) => sum + cart[p.id], 0);

  /** Any change makes it a new order. */
  const touch = () => {
    token.current = null;
    setShortages([]);
    setResult({});
  };
  const add = (id: string, by: number) => {
    touch();
    setCart((c) => ({ ...c, [id]: Math.min(999, Math.max(0, (c[id] ?? 0) + by)) }));
  };

  const complete = (confirmShort: boolean) => {
    token.current ??= newToken();
    const request = {
      branch,
      payment,
      token: token.current,
      lines: order.map((p) => ({ productId: p.id, quantity: cart[p.id] })),
      expectedTotal: Math.round(total * 100) / 100,
      confirmShort,
    };
    startTransition(async () => {
      try {
        const sale = await completeSale(request);
        if (sale.status === "short") return setShortages(sale.shortages);
        setShortages([]);
        if (sale.status === "error") return setResult({ error: sale.message });
        token.current = null;
        setCart({});
        setResult({ done: `Sale #${sale.id} saved • ${formatCost(sale.total)}` });
      } catch {
        setResult({ error: "Could not reach the server. Press again; it will not be recorded twice." });
      }
    });
  };

  return (
    <div className="space-y-4">
      {branches.length > 1 && (
        <div role="group" aria-label="Branch" className="flex flex-wrap gap-2">
          {branches.map((b) => (
            <button
              key={b.id}
              type="button"
              aria-pressed={b.id === branch}
              onClick={() => {
                touch();
                setCart({});
                setBranch(b.id);
              }}
              className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm font-bold ${b.id === branch ? "border-brand bg-brand text-white" : "border-line bg-white"}`}
            >
              {b.name}
            </button>
          ))}
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_20rem] xl:grid-cols-[1fr_23rem]">
        <section className="card min-w-0 p-4 sm:p-5">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products" aria-label="Search products" className={input} />
          {shown.length === 0 && <p className="py-6 text-center text-muted">{here.length === 0 ? "No products in this branch yet." : "No products match."}</p>}
          {categories.map((category) => (
            <div key={category} className="mt-4">
              <h2 className="mb-2 font-bold">{category}</h2>
              <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {shown
                  .filter((p) => p.category === category)
                  .map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        disabled={!!p.problem || pending}
                        onClick={() => add(p.id, 1)}
                        className="relative flex h-full w-full cursor-pointer flex-col items-start gap-1 rounded-xl border border-line bg-white p-3 text-left shadow-xs hover:border-brand disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <span className="font-bold">{p.name}</span>
                        <span className="text-sm text-muted">{formatCost(p.price)}</span>
                        {p.problem && <span className="text-xs text-danger">Not available: its recipe needs a Manager.</span>}
                        {cart[p.id] > 0 && <span className="absolute -top-2 -right-2 grid min-w-7 place-items-center rounded-full bg-brand px-2 py-1 text-xs font-bold text-white">{cart[p.id]}</span>}
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </section>

        <section id="order" aria-label="Order" className="card p-4 sm:p-5 lg:sticky lg:top-4">
          <h2 className="mb-2 text-lg font-bold">Order</h2>
          {order.length === 0 && <p className="text-sm text-muted">Tap a product to add it.</p>}
          <ul>
            {order.map((p) => (
              <li key={p.id} className="flex items-center gap-2 border-b border-line py-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold">{p.name}</span>
                  <span className="block text-xs text-muted">{formatCost(p.price * cart[p.id])}</span>
                </span>
                <button type="button" className={step} disabled={pending} onClick={() => add(p.id, -1)} aria-label={`One less ${p.name}`}>
                  −
                </button>
                <span className="w-7 text-center font-bold">{cart[p.id]}</span>
                <button type="button" className={step} disabled={pending} onClick={() => add(p.id, 1)} aria-label={`One more ${p.name}`}>
                  +
                </button>
              </li>
            ))}
          </ul>

          <p className="mt-3 flex justify-between text-xl font-bold">
            <span>Total</span>
            <span>{formatCost(total)}</span>
          </p>
          <fieldset className="mt-3">
            <legend className="sr-only">Paid by</legend>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENTS.map((p) => (
                <label key={p} className="cursor-pointer rounded-lg border border-line bg-white py-2 text-center text-sm font-bold has-checked:border-brand has-checked:bg-brand has-checked:text-white has-focus-visible:outline-2">
                  <input type="radio" name="payment" value={p} checked={payment === p} onChange={() => setPayment(p)} className="sr-only" />
                  {PAYMENT_NAMES[p]}
                </label>
              ))}
            </div>
          </fieldset>

          {shortages.length > 0 ? (
            <div role="alert" className="mt-3 rounded-lg border border-danger p-3 text-sm">
              <p className="font-bold text-danger">Stock shows too little:</p>
              <ul className="mt-1">
                {shortages.map((s) => (
                  <li key={s.name}>
                    {s.name}: needs {formatQuantity(s.needed)} {s.unit}, has {formatQuantity(s.available)} {s.unit}
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={pending} onClick={() => complete(true)} className={primary}>
                  Sell anyway
                </button>
                <button type="button" onClick={() => setShortages([])} className={secondary}>
                  Go back
                </button>
              </div>
            </div>
          ) : (
            <button type="button" disabled={pending || order.length === 0} onClick={() => complete(false)} className={`${primary} mt-3 w-full py-3 text-lg`}>
              {pending ? "Saving…" : "Complete sale"}
            </button>
          )}
          <p role="status" aria-live="polite" className={`mt-2 text-sm font-bold empty:hidden ${result.error ? "text-danger" : "text-good"}`}>
            {result.error ?? result.done}
          </p>
        </section>
      </div>

      {count > 0 && (
        <a href="#order" className="sticky bottom-3 flex justify-between rounded-xl bg-brand px-4 py-3 font-bold text-white shadow-lg lg:hidden">
          <span>
            {count} in order • {formatCost(total)}
          </span>
          <span aria-hidden="true">Review ↓</span>
        </a>
      )}
    </div>
  );
}
