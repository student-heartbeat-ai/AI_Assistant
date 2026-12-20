"use client";

import { useState } from "react";
import { restaurant } from "@/lib/restaurant";
import { addItem, recordStock, setItemActive, updateStockItem } from "@/lib/stock/actions";
import { KIND_NAMES, RECORD_KINDS, type RecordKind } from "@/lib/stock/rules";
import type { StockItem } from "@/lib/stock/store";
import { Field, input, Message, primary, secondary, Select, useForm } from "./forms";
import type { Branch } from "@/lib/branches/store";

const number = { inputMode: "decimal", autoComplete: "off" } as const;

/** The listed choices, plus the item's own if it is no longer listed. */
const choices = (list: string[], current?: string) => (current && !list.includes(current) ? [current, ...list] : list).map((v): [string, string] => [v, v]);

const AMOUNT_LABELS: Record<RecordKind, string> = { used: "How much was used", received: "How much arrived", wasted: "How much was wasted", count: "How much is there now" };

/** Used, received, wasted or counted: what staff do all day. */
export function RecordForm({ id, unit }: { id: string; unit: string }) {
  const [kind, setKind] = useState<RecordKind>("used");
  const { state, pending, props } = useForm(recordStock);
  return (
    <form
      {...props}
      className="space-y-3"
      // Clearing the form after a save keeps the chosen kind.
      onReset={(e) => {
        e.preventDefault();
        e.currentTarget.querySelectorAll<HTMLInputElement>('input[type="text"]').forEach((i) => (i.value = ""));
      }}
    >
      <input type="hidden" name="id" value={id} />
      <fieldset>
        <legend className="sr-only">What happened</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {RECORD_KINDS.map((k) => (
            <label key={k} className="cursor-pointer rounded-lg border border-line bg-white px-3 py-2.5 text-center text-sm font-bold has-checked:border-brand has-checked:bg-brand has-checked:text-white has-focus-visible:outline-2">
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              {KIND_NAMES[k]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-44">
          <Field label={`${AMOUNT_LABELS[kind]} (${unit})`} name="amount" type="text" {...number} />
        </div>
        <label className="block min-w-40 flex-1">
          <span className="mb-1 block text-sm font-bold">Note (optional)</span>
          <input className={input} type="text" name="note" maxLength={120} autoComplete="off" />
        </label>
        <button type="submit" disabled={pending} className={primary}>
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function AddItemForm({ branches, costs }: { branches: Branch[]; costs: boolean }) {
  const { state, pending, props } = useForm(addItem);
  return (
    <form {...props} autoComplete="off" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <Field label="Item name" name="name" maxLength={80} placeholder="e.g. Basmati rice" />
        </div>
        <Select label="Category" name="category" options={choices(restaurant.stock.categories)} />
        {branches.length > 1 ? (
          <Select label="Branch" name="branch" options={branches.map((b): [string, string] => [b.id, b.name])} />
        ) : (
          <input type="hidden" name="branch" value={branches[0].id} />
        )}
        <Select label="Unit" name="unit" options={choices(restaurant.stock.units)} />
        <Field label="Quantity now" name="quantity" defaultValue="0" {...number} />
        <Field label="Low-stock level" name="reorderLevel" defaultValue="0" hint="Warn at this much or less." {...number} />
        {costs && <Field label={`Cost per unit (${restaurant.region.currency.symbol})`} name="unitCost" required={false} hint="Optional. Staff cannot see it." {...number} />}
      </div>
      <Message state={state} />
      <button type="submit" disabled={pending} className={primary}>
        Add item
      </button>
    </form>
  );
}

export function EditItemForm({ item, costs }: { item: StockItem; costs: boolean }) {
  // A successful save keeps the new values, so the form is not cleared.
  const { state, pending, props } = useForm(updateStockItem, false);
  return (
    <form {...props} autoComplete="off" className="space-y-4">
      <input type="hidden" name="id" value={item.id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Item name" name="name" defaultValue={item.name} maxLength={80} />
        <Select label="Category" name="category" options={choices(restaurant.stock.categories, item.category)} defaultValue={item.category} />
        <Select label="Unit" name="unit" options={choices(restaurant.stock.units, item.unit)} defaultValue={item.unit} />
        <Field label="Low-stock level" name="reorderLevel" defaultValue={String(item.reorderLevel)} {...number} />
        {costs && (
          <Field label={`Cost per unit (${restaurant.region.currency.symbol})`} name="unitCost" required={false} defaultValue={item.unitCost === null ? "" : String(item.unitCost)} {...number} />
        )}
      </div>
      <p className="text-xs text-muted">Changing the unit does not convert the quantity. Record a count afterwards.</p>
      <Message state={state} />
      <button type="submit" disabled={pending} className={secondary}>
        Save details
      </button>
    </form>
  );
}

export function ItemActiveForm({ id, active, name }: { id: string; active: boolean; name: string }) {
  const { state, pending, props } = useForm(setItemActive, false);
  return (
    <form
      {...props}
      onSubmit={(e) => {
        if (active && !window.confirm(`Remove ${name} from the stock list? Its history is kept and it can be restored.`)) return e.preventDefault();
        props.onSubmit(e);
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!active)} />
      <button type="submit" disabled={pending} className={secondary}>
        {active ? "Remove item" : "Restore item"}
      </button>
      <Message state={state} />
    </form>
  );
}
