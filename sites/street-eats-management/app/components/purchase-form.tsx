"use client";

import { useRef, useState, useTransition } from "react";
import { formatCost, formatQuantity } from "@/lib/format";
import { savePurchase, type State } from "@/lib/purchasing/actions";
import type { Branch } from "@/lib/branches/store";
import { oneUnit, stockStatus } from "@/lib/stock/rules";
import { input, Message, newToken, primary, secondary } from "./forms";

/** unitCost is null for people who may not see costs. */
export type BuyItem = { id: string; branch: string; name: string; unit: string; quantity: number; reorderLevel: number; unitCost: number | null };
export type BuySupplier = { id: string; name: string; creditDays: number | null };

export type Priced = { quantity: string; price: string; total: string };

const round = (n: number) => String(Math.round(n * 100) / 100);
const number = (text: string) => (text.trim() === "" ? NaN : Number(text));

/** Keeps quantity, price for one and line total in step, whichever is typed. */
export function reprice(row: Priced, field: keyof Priced, value: string): Priced {
  const next = { ...row, [field]: value };
  const [quantity, price, total] = [number(next.quantity), number(next.price), number(next.total)];
  if (field === "total") next.price = quantity > 0 && total >= 0 ? round(total / quantity) : "";
  else if (quantity >= 0 && price >= 0) next.total = round(quantity * price);
  else if (field === "price") next.total = "";
  else if (quantity > 0 && total >= 0) next.price = round(total / quantity);
  return next;
}

const amountInput = { type: "number", inputMode: "decimal", min: 0, step: "any" } as const;

export function PriceFields({ row, unit, needed, onChange }: { row: Priced; unit: string; needed: boolean; onChange: (field: keyof Priced, value: string) => void }) {
  return (
    <>
      <label className="block">
        <span className="mb-1 block text-xs font-bold">Quantity{unit && ` (${unit})`}</span>
        <input {...amountInput} required value={row.quantity} onChange={(e) => onChange("quantity", e.target.value)} className={input} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-bold">Price per {unit ? oneUnit(unit) : "unit"}</span>
        <input {...amountInput} value={row.price} onChange={(e) => onChange("price", e.target.value)} className={input} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-bold">Line total</span>
        <input {...amountInput} required={needed} value={row.total} onChange={(e) => onChange("total", e.target.value)} className={input} />
      </label>
    </>
  );
}

type Row = Priced & { key: number; itemId: string };

export default function PurchaseForm({ kind, items, suppliers, branches, manages }: { kind: "buy" | "order"; items: BuyItem[]; suppliers: BuySupplier[]; branches: Branch[]; manages: boolean }) {
  const [branch, setBranch] = useState(branches[0].id);
  const [supplierId, setSupplierId] = useState("");
  const [payment, setPayment] = useState<"cash" | "credit">("cash");
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<Row[]>([{ key: 0, itemId: "", quantity: "", price: "", total: "" }]);
  const [state, setState] = useState<State>({});
  const [pending, startTransition] = useTransition();
  // One token per entry, so pressing again after a lost connection saves one purchase.
  const token = useRef<string | null>(null);
  const nextKey = useRef(1);

  const here = items.filter((i) => i.branch === branch);
  const byId = new Map(here.map((i) => [i.id, i]));
  const usable = payment === "credit" ? suppliers.filter((s) => s.creditDays !== null) : suppliers;
  const total = rows.reduce((sum, r) => sum + (Number(r.total) || 0), 0);

  const touch = () => {
    token.current = null;
    setState({});
  };
  const blank = (): Row => ({ key: nextKey.current++, itemId: "", quantity: "", price: "", total: "" });
  const change = (key: number, patch: (row: Row) => Row) => {
    touch();
    setRows((all) => all.map((r) => (r.key === key ? patch(r) : r)));
  };

  /** Enough to reach twice the low-stock level, at the last cost. */
  const addLow = () => {
    touch();
    const listed = new Set(rows.map((r) => r.itemId));
    const low = here.filter((i) => !listed.has(i.id) && stockStatus(i) !== "ok");
    if (!low.length) return setState({ error: "No other items are low in this branch." });
    const added = low.map((i) => {
      const quantity = String(Math.max(1, Math.round((2 * i.reorderLevel - i.quantity) * 1000) / 1000));
      const row = { ...blank(), itemId: i.id };
      return { ...row, ...reprice({ ...row, price: i.unitCost === null ? "" : String(i.unitCost) }, "quantity", quantity) };
    });
    setRows((all) => [...all.filter((r) => r.itemId), ...added]);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    token.current ??= newToken();
    const request = {
      kind,
      branch,
      supplierId,
      payment,
      note,
      token: token.current,
      lines: rows.map((r) => ({ itemId: r.itemId, quantity: Number(r.quantity), amount: r.total === "" ? null : Number(r.total) })),
    };
    startTransition(async () => {
      try {
        const result = await savePurchase(request);
        setState(result);
        if (!result.ok) return;
        token.current = null;
        setRows([blank()]);
        setNote("");
      } catch {
        setState({ error: "Could not reach the server. Press again; it will not be recorded twice." });
      }
    });
  };

  return (
    <form onSubmit={submit} autoComplete="off" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {branches.length > 1 && (
          <label className="block">
            <span className="mb-1 block text-sm font-bold">Branch</span>
            <select
              value={branch}
              onChange={(e) => {
                touch();
                setBranch(e.target.value);
                setRows([blank()]);
              }}
              className={input}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {manages && (
          <label className="block">
            <span className="mb-1 block text-sm font-bold">Payment</span>
            <select
              value={payment}
              onChange={(e) => {
                touch();
                const chosen = e.target.value === "credit" ? "credit" : "cash";
                setPayment(chosen);
                if (chosen === "credit" && suppliers.find((s) => s.id === supplierId)?.creditDays === null) setSupplierId("");
              }}
              className={input}
            >
              <option value="cash">Cash</option>
              <option value="credit">On credit (pay later)</option>
            </select>
          </label>
        )}
        <label className="block">
          <span className="mb-1 block text-sm font-bold">Supplier</span>
          <select
            required={payment === "credit"}
            value={supplierId}
            onChange={(e) => {
              touch();
              setSupplierId(e.target.value);
            }}
            className={input}
          >
            <option value="">{payment === "credit" ? "Choose a supplier" : "No supplier (market)"}</option>
            {usable.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          {payment === "credit" && usable.length === 0 && <span className="mt-1 block text-xs text-muted">No supplier gives credit yet. Add one below.</span>}
        </label>
      </div>

      {here.length === 0 && <p className="text-sm text-muted">This branch has no stock items yet. Add them in Inventory first.</p>}

      <ul className="space-y-3">
        {rows.map((row) => {
          const item = byId.get(row.itemId);
          return (
            <li key={row.key} className="grid grid-cols-3 items-end gap-2 border-t border-line pt-3 lg:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_auto]">
              <label className="col-span-3 block lg:col-span-1">
                <span className="mb-1 block text-xs font-bold">Stock item</span>
                <select required value={row.itemId} onChange={(e) => change(row.key, (r) => ({ ...r, itemId: e.target.value }))} className={input}>
                  <option value="">Choose an item</option>
                  {here.map((i) => (
                    <option key={i.id} value={i.id} disabled={i.id !== row.itemId && rows.some((r) => r.itemId === i.id)}>
                      {i.name} ({formatQuantity(i.quantity)} {i.unit} now)
                    </option>
                  ))}
                </select>
              </label>
              <PriceFields row={row} unit={item?.unit ?? ""} needed={kind === "buy"} onChange={(field, value) => change(row.key, (r) => ({ ...r, ...reprice(r, field, value) }))} />
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    touch();
                    setRows((all) => all.filter((r) => r.key !== row.key));
                  }}
                  className="col-span-3 cursor-pointer justify-self-start text-sm font-bold underline underline-offset-2 lg:col-span-1 lg:pb-3"
                >
                  Remove
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            touch();
            setRows((all) => [...all, blank()]);
          }}
          className={secondary}
        >
          Add another item
        </button>
        {kind === "order" && (
          <button type="button" onClick={addLow} className={secondary}>
            Add low-stock items
          </button>
        )}
        <p className="ml-auto text-lg font-bold">Total {formatCost(total)}</p>
      </div>

      <label className="block">
        <span className="mb-1 block text-sm font-bold">Note (optional)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} className={input} />
      </label>

      <Message state={state} />
      <button type="submit" disabled={pending || here.length === 0} className={primary}>
        {pending ? "Saving…" : kind === "buy" ? "Save and add to stock" : "Save order"}
      </button>
    </form>
  );
}
