"use client";

import { startTransition, useActionState, useState } from "react";
import { removePicture, saveCategory, saveItemMenu, saveOptionGroup, saveTable, setCategoryActive, setGroupActive, setTableActive, uploadPicture, type State } from "@/lib/menu/actions";
import { PURPOSE_NAMES, type Purpose } from "@/lib/menu/rules";
import type { OptionGroup } from "@/lib/menu/store";
import { recipeUnits } from "@/lib/sales/rules";
import { restaurant } from "@/lib/restaurant";
import { Field, input, Message, primary, secondary, useForm } from "./forms";
import type { RecipeItem } from "./ProductForm";

export function CategoryForm({ category }: { category?: { id: string; name: string } }) {
  const { state, pending, props } = useForm(saveCategory, !category);
  return (
    <form {...props} className="flex flex-wrap items-end gap-3">
      {category && <input type="hidden" name="id" value={category.id} />}
      <div className="min-w-40 flex-1">
        <Field label={category ? "Name" : "New category"} name="name" defaultValue={category?.name} maxLength={40} placeholder="e.g. Burgers" />
      </div>
      <button type="submit" disabled={pending} className={category ? secondary : primary}>
        {category ? "Save" : "Add category"}
      </button>
      <div className="w-full empty:hidden">
        <Message state={state} />
      </div>
    </form>
  );
}

export function CategoryActive({ id, active }: { id: string; active: boolean }) {
  const { state, pending, props } = useForm(setCategoryActive, false);
  return (
    <form {...props}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!active)} />
      <button type="submit" disabled={pending} className={secondary}>
        {active ? "Hide" : "Show again"}
      </button>
      <Message state={state} />
    </form>
  );
}

export function TableForm({ branch, table }: { branch: string; table?: { id: string; name: string } }) {
  const { state, pending, props } = useForm(saveTable, !table);
  return (
    <form {...props} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="branch" value={branch} />
      {table && <input type="hidden" name="id" value={table.id} />}
      <div className="min-w-32 flex-1">
        <Field label={table ? "Name" : "New table"} name="name" defaultValue={table?.name} maxLength={20} placeholder="e.g. 7 or Patio 2" />
      </div>
      <button type="submit" disabled={pending} className={table ? secondary : primary}>
        {table ? "Save" : "Add table"}
      </button>
      <div className="w-full empty:hidden">
        <Message state={state} />
      </div>
    </form>
  );
}

export function TableActive({ id, active }: { id: string; active: boolean }) {
  const { state, pending, props } = useForm(setTableActive, false);
  return (
    <form {...props}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!active)} />
      <button type="submit" disabled={pending} className={secondary}>
        {active ? "Remove" : "Restore"}
      </button>
      <Message state={state} />
    </form>
  );
}

export function GroupActive({ id, active }: { id: string; active: boolean }) {
  const { state, pending, props } = useForm(setGroupActive, false);
  return (
    <form {...props}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!active)} />
      <button type="submit" disabled={pending} className={secondary}>
        {active ? "Remove group" : "Restore"}
      </button>
      <Message state={state} />
    </form>
  );
}

/** Whether the item is on sale, which groups of choices it offers, and its picture. */
export function ItemMenuForm({ product, groups }: { product: { id: string; name: string; available: boolean; groupIds: string[] }; groups: OptionGroup[] }) {
  const { state, pending, props } = useForm(saveItemMenu, false);
  return (
    <form {...props} className="space-y-3">
      <input type="hidden" name="id" value={product.id} />
      <label className="flex items-center gap-2 font-bold">
        <input type="checkbox" name="available" defaultChecked={product.available} className="size-5" /> On sale now
      </label>
      <fieldset>
        <legend className="mb-1 text-sm font-bold">Choices offered with {product.name}</legend>
        {groups.length === 0 && <p className="text-sm text-muted">No option groups in this branch yet. Add them on the Options tab.</p>}
        <div className="grid gap-1 sm:grid-cols-2">
          {groups.map((g) => (
            <label key={g.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="group" value={g.id} defaultChecked={product.groupIds.includes(g.id)} className="size-4" />
              {g.name} <span className="text-muted">({PURPOSE_NAMES[g.purpose]})</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Message state={state} />
      <button type="submit" disabled={pending} className={secondary}>
        Save
      </button>
    </form>
  );
}

export function PictureForm({ id, has }: { id: string; has: boolean }) {
  const { state, pending, props } = useForm(uploadPicture);
  const remove = useForm(removePicture, false);
  return (
    <div className="space-y-2">
      <form {...props} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="id" value={id} />
        <label className="block">
          <span className="mb-1 block text-sm font-bold">{has ? "Replace picture" : "Picture"}</span>
          <input type="file" name="picture" accept="image/jpeg,image/png,image/webp" required className="text-sm" />
        </label>
        <button type="submit" disabled={pending} className={secondary}>
          Upload
        </button>
      </form>
      <p className="text-xs text-muted">JPEG, PNG or WebP, under 500 KB.</p>
      <Message state={state} />
      {has && (
        <form {...remove.props}>
          <input type="hidden" name="id" value={id} />
          <button type="submit" disabled={remove.pending} className="cursor-pointer text-sm font-bold underline underline-offset-2">
            Remove picture
          </button>
          <Message state={remove.state} />
        </form>
      )}
    </div>
  );
}

type Row = { key: number; itemId: string; quantity: string; unit: string };
type Choice = { key: number; name: string; price: string; rows: Row[] };

let counter = 1000;
const next = () => ++counter;

/** An option group with its choices, their prices and what each takes from stock. */
export function GroupForm({ group, branch, items }: { group?: OptionGroup; branch: string; items: RecipeItem[] }) {
  const [name, setName] = useState(group?.name ?? "");
  const [purpose, setPurpose] = useState<Purpose>(group?.purpose ?? "addon");
  const [multiple, setMultiple] = useState(group?.multiple ?? true);
  const [required, setRequired] = useState(group?.required ?? false);
  const [choices, setChoices] = useState<Choice[]>(
    group?.choices.length
      ? group.choices.map((c) => ({ key: next(), name: c.name, price: String(c.price || ""), rows: c.ingredients.map((g) => ({ key: next(), itemId: g.itemId, quantity: String(g.quantity), unit: g.unit })) }))
      : [{ key: next(), name: "", price: "", rows: [] }],
  );
  const stock = items.filter((i) => i.branch === branch);
  const [state, run, pending] = useActionState(async (previous: State) => {
    void previous;
    const result = await saveOptionGroup({
      id: group?.id,
      branch,
      name,
      purpose,
      multiple: purpose === "spice" ? false : multiple,
      required,
      choices: choices.map((c) => ({
        name: c.name,
        price: Number(c.price || 0),
        ingredients: c.rows.map((r) => ({ itemId: r.itemId, quantity: Number(r.quantity), unit: r.unit })),
      })),
    });
    if (result.ok && !group) {
      setName("");
      setChoices([{ key: next(), name: "", price: "", rows: [] }]);
    }
    return result;
  }, {});

  const setChoice = (key: number, values: Partial<Choice>) => setChoices((all) => all.map((c) => (c.key === key ? { ...c, ...values } : c)));
  const setRow = (choice: Choice, key: number, values: Partial<Row>) => setChoice(choice.key, { rows: choice.rows.map((r) => (r.key === key ? { ...r, ...values } : r)) });

  return (
    <form
      autoComplete="off"
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(() => run());
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-bold">Group name</span>
          <input className={input} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required placeholder="e.g. Spice level" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold">Kind</span>
          <select className={input} value={purpose} onChange={(e) => setPurpose(e.target.value as Purpose)}>
            <option value="spice">Spice level (free, pick one)</option>
            <option value="addon">Add-ons (cost extra)</option>
            <option value="removal">Removals (free, “no onions”)</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {purpose !== "spice" && (
          <label className="flex items-center gap-2 text-sm font-bold">
            <input type="checkbox" checked={multiple} onChange={(e) => setMultiple(e.target.checked)} className="size-4" /> Customer may pick more than one
          </label>
        )}
        <label className="flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} className="size-4" /> Must choose before sending
        </label>
      </div>

      <div className="space-y-3">
        {choices.map((c) => (
          <fieldset key={c.key} className="rounded-lg border border-line p-3">
            <div className="flex flex-wrap items-end gap-2">
              <label className="block min-w-40 flex-1">
                <span className="mb-1 block text-xs font-bold">Choice</span>
                <input className={input} value={c.name} onChange={(e) => setChoice(c.key, { name: e.target.value })} maxLength={40} required placeholder="e.g. Extra cheese" />
              </label>
              {purpose === "addon" && (
                <label className="block w-32">
                  <span className="mb-1 block text-xs font-bold">Price ({restaurant.region.currency.symbol})</span>
                  <input className={input} value={c.price} onChange={(e) => setChoice(c.key, { price: e.target.value })} inputMode="decimal" />
                </label>
              )}
              <button type="button" disabled={choices.length === 1} onClick={() => setChoices(choices.filter((x) => x.key !== c.key))} className="cursor-pointer rounded-lg border border-line px-3 py-2.5 font-bold disabled:opacity-40" aria-label={`Remove ${c.name || "this choice"}`}>
                ×
              </button>
            </div>
            <div className="mt-2 space-y-2">
              {c.rows.map((row) => {
                const item = stock.find((i) => i.id === row.itemId);
                const units = item ? recipeUnits(item.unit) : [];
                return (
                  <div key={row.key} className="grid grid-cols-[1fr_5rem_6rem_auto] items-center gap-2">
                    <select className={input} aria-label="Ingredient" required value={row.itemId} onChange={(e) => setRow(c, row.key, { itemId: e.target.value, unit: stock.find((i) => i.id === e.target.value)?.unit ?? "" })}>
                      <option value="">Takes from stock…</option>
                      {stock.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} ({i.unit})
                        </option>
                      ))}
                    </select>
                    <input className={input} aria-label="Quantity" required inputMode="decimal" placeholder="Qty" value={row.quantity} onChange={(e) => setRow(c, row.key, { quantity: e.target.value })} />
                    <select className={input} aria-label="Unit" value={row.unit} onChange={(e) => setRow(c, row.key, { unit: e.target.value })}>
                      {!item && <option value="">unit</option>}
                      {units.map((u) => (
                        <option key={u}>{u}</option>
                      ))}
                    </select>
                    <button type="button" onClick={() => setChoice(c.key, { rows: c.rows.filter((r) => r.key !== row.key) })} className="cursor-pointer rounded-lg border border-line px-3 py-2.5 font-bold" aria-label="Remove this ingredient">
                      ×
                    </button>
                  </div>
                );
              })}
              <button type="button" onClick={() => setChoice(c.key, { rows: [...c.rows, { key: next(), itemId: "", quantity: "", unit: "" }] })} className="cursor-pointer text-sm font-bold underline underline-offset-2">
                + Takes from stock
              </button>
            </div>
          </fieldset>
        ))}
        <button type="button" onClick={() => setChoices([...choices, { key: next(), name: "", price: "", rows: [] }])} className="cursor-pointer text-sm font-bold underline underline-offset-2">
          + Add choice
        </button>
      </div>
      <Message state={state} />
      <button type="submit" disabled={pending} className={primary}>
        {pending ? "Saving…" : group ? "Save group" : "Add group"}
      </button>
    </form>
  );
}
