"use client";

import { startTransition, useActionState, useState } from "react";
import { formatCost, formatPercent } from "@/lib/format";
import { restaurant } from "@/lib/restaurant";
import { saveProduct, type State } from "@/lib/sales/actions";
import { recipeCost, recipeUnits } from "@/lib/sales/rules";
import { parseCost, parseQuantity } from "@/lib/stock/rules";
import { input, Message, primary } from "./forms";
import type { Branch } from "@/lib/branches/store";

export type RecipeItem = { id: string; branch: string; name: string; unit: string; unitCost: number | null };
type Existing = { id: string; branch: string; name: string; category: string; price: number; ingredients: { itemId: string; quantity: number; unit: string }[] };
type Row = { key: number; itemId: string; quantity: string; unit: string };

const emptyRow: Row = { key: 0, itemId: "", quantity: "", unit: "" };

function Label({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-sm font-bold">{text}</span>
      {children}
    </label>
  );
}

/** A new product, or changes to one: name, price and the recipe taken from stock. */
export default function ProductForm({ items, branches, categories, product }: { items: RecipeItem[]; branches: Branch[]; categories: string[]; product?: Existing }) {
  const [branch, setBranch] = useState(product?.branch ?? branches[0].id);
  const [name, setName] = useState(product?.name ?? "");
  const [category, setCategory] = useState(product?.category ?? categories[0]);
  const [price, setPrice] = useState(product ? String(product.price) : "");
  const [rows, setRows] = useState<Row[]>(
    product?.ingredients.length ? product.ingredients.map((g, key) => ({ key, itemId: g.itemId, quantity: String(g.quantity), unit: g.unit })) : [emptyRow],
  );
  const [state, run, pending] = useActionState(async (previous: State, form: FormData) => {
    const result = await saveProduct(previous, form);
    // A new product leaves an empty form for the next one; an edit keeps its values.
    if (result.ok && !product) {
      setName("");
      setPrice("");
      setRows([emptyRow]);
    }
    return result;
  }, {});

  const stock = items.filter((i) => i.branch === branch);
  const change = (key: number, values: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...values } : r)));

  const { cost, complete } = recipeCost(
    rows.flatMap((r) => {
      const item = stock.find((i) => i.id === r.itemId);
      const quantity = parseQuantity(r.quantity);
      return item && quantity ? [{ quantity, unit: r.unit, itemUnit: item.unit, unitCost: item.unitCost }] : [];
    }),
  );
  const selling = parseCost(price);

  return (
    <form
      autoComplete="off"
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => run(data));
      }}
    >
      {product && <input type="hidden" name="id" value={product.id} />}
      {product && <input type="hidden" name="was" value={product.category} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Label text="Product name">
          <input className={input} name="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} placeholder="e.g. Chicken Biryani" />
        </Label>
        <Label text={`Sell price (${restaurant.region.currency.symbol})`}>
          <input className={input} name="price" value={price} onChange={(e) => setPrice(e.target.value)} required inputMode="decimal" />
        </Label>
        <Label text="Category">
          <select className={input} name="category" value={category} onChange={(e) => setCategory(e.target.value)}>
            {(product && !categories.includes(product.category) ? [product.category, ...categories] : categories).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Label>
        {!product && branches.length > 1 ? (
          <Label text="Branch">
            <select
              className={input}
              name="branch"
              value={branch}
              onChange={(e) => {
                setBranch(e.target.value);
                setRows([emptyRow]);
              }}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Label>
        ) : (
          <input type="hidden" name="branch" value={branch} />
        )}
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-bold">Recipe: what one of these takes from stock</legend>
        {stock.length === 0 && <p className="text-sm text-danger">There are no stock items in this branch yet. Add them under Inventory first.</p>}
        {rows.map((row) => {
          const item = stock.find((i) => i.id === row.itemId);
          const units = item ? recipeUnits(item.unit) : [];
          return (
            <div key={row.key} className="grid grid-cols-[1fr_6rem_auto] items-end gap-2 sm:grid-cols-[1fr_7rem_7rem_auto]">
              <div className="col-span-3 sm:col-span-1">
                <select
                  className={input}
                  name="item"
                  aria-label="Ingredient"
                  required
                  value={row.itemId}
                  onChange={(e) => change(row.key, { itemId: e.target.value, unit: stock.find((i) => i.id === e.target.value)?.unit ?? "" })}
                >
                  <option value="">Choose from stock…</option>
                  {stock.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.unit})
                    </option>
                  ))}
                </select>
              </div>
              <input className={input} name="quantity" aria-label="Quantity used" placeholder="Qty" required inputMode="decimal" value={row.quantity} onChange={(e) => change(row.key, { quantity: e.target.value })} />
              <select className={input} name="unit" aria-label="Unit" value={row.unit} onChange={(e) => change(row.key, { unit: e.target.value })}>
                {!item && <option value="">unit</option>}
                {item && !units.includes(row.unit) && <option value={row.unit}>{row.unit}</option>}
                {units.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={rows.length === 1}
                onClick={() => setRows(rows.filter((r) => r.key !== row.key))}
                aria-label="Remove this ingredient"
                className="cursor-pointer rounded-lg border border-line px-3 py-2.5 font-bold disabled:opacity-40"
              >
                ×
              </button>
            </div>
          );
        })}
        <button type="button" onClick={() => setRows([...rows, { ...emptyRow, key: Math.max(...rows.map((r) => r.key)) + 1 }])} className="cursor-pointer text-sm font-bold underline underline-offset-2">
          + Add ingredient
        </button>
      </fieldset>

      {cost > 0 && (
        <p className="rounded-lg bg-page p-3 text-sm">
          Ingredient cost <strong>{formatCost(cost)}</strong>
          {selling ? (
            <>
              {" "}
              • profit on each <strong>{formatCost(selling - cost)}</strong> ({formatPercent((selling - cost) / selling)})
            </>
          ) : null}
          {!complete && " • some ingredients have no cost entered"}
        </p>
      )}
      <Message state={state} />
      <button type="submit" disabled={pending} className={primary}>
        {pending ? "Saving…" : product ? "Save product" : "Add product"}
      </button>
    </form>
  );
}
