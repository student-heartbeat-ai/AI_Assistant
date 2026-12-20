"use server";

// Every action checks the signed-in user and their branch itself. An item id
// from the browser only works for an item in a branch that user works with.

import { refresh } from "next/cache";
import { canSeeCosts, canWorkStock } from "../auth/roles";
import { backOfficeUser } from "../auth/actor";
import { branchAccess } from "../branches/store";
import { formatQuantity } from "../format";
import { restaurant } from "../restaurant";
import { isRecordKind, parseCost, parseQuantity } from "./rules";
import { stockStore, type Details, type StockItem } from "./store";

export type State = { error?: string; ok?: boolean; note?: string };

const field = (form: FormData, name: string) => String(form.get(name) ?? "");
const isId = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

const DENIED = "You are not allowed to do that.";
const GONE = "That item is no longer in your stock list.";
const SERVER = "Something went wrong. Please try again.";
const DUPLICATE = "This branch already has an item with that name.";

/** Anyone who works with stock, once they have chosen their own password. */
async function worker() {
  const user = await backOfficeUser();
  return user && canWorkStock(user.role) ? { user, branches: (await branchAccess(user.branch)).ids, costs: canSeeCosts(user.role) } : null;
}

async function safely(run: () => Promise<State>): Promise<State> {
  try {
    return await run();
  } catch (err) {
    console.error("[Stock]", err instanceof Error ? err.message : err);
    return { error: SERVER };
  }
}

/** The details typed in the add and edit forms. `current` allows a unit or category no longer listed. */
function details(form: FormData, current?: StockItem): Details | { error: string } {
  const name = field(form, "name").trim().replace(/\s+/g, " ").slice(0, 80);
  const category = field(form, "category");
  const unit = field(form, "unit");
  const reorderLevel = parseQuantity(field(form, "reorderLevel") || "0");
  if (!name) return { error: "Enter the item name." };
  if (!restaurant.stock.categories.includes(category) && category !== current?.category) return { error: "Choose a category." };
  if (!restaurant.stock.units.includes(unit) && unit !== current?.unit) return { error: "Choose a unit." };
  if (reorderLevel === null) return { error: "The low-stock level must be a number, such as 5 or 2.5." };
  return { name, category, unit, reorderLevel };
}

/** Null when left empty; false when it is not a sensible amount. */
function cost(form: FormData) {
  const text = field(form, "unitCost").trim();
  return text === "" ? null : (parseCost(text) ?? false);
}

export async function addItem(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await worker();
    const branch = field(form, "branch");
    if (!actor || !actor.branches.includes(branch)) return { error: DENIED };
    const d = details(form);
    if ("error" in d) return d;
    const quantity = parseQuantity(field(form, "quantity") || "0");
    if (quantity === null) return { error: "The quantity must be a number, such as 5 or 2.5." };
    const unitCost = actor.costs ? cost(form) : null;
    if (unitCost === false) return { error: "The cost must be a number, such as 250 or 99.50." };

    const id = await stockStore().addItem({ ...d, branch, quantity, unitCost, userId: actor.user.id });
    if (!id) return { error: DUPLICATE };
    refresh();
    return { ok: true, note: `${d.name} added.` };
  });
}

export async function recordStock(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await worker();
    const id = field(form, "id");
    const kind = field(form, "kind");
    if (!actor || !isId(id) || !isRecordKind(kind)) return { error: DENIED };
    const amount = parseQuantity(field(form, "amount"));
    if (amount === null || (amount === 0 && kind !== "count")) return { error: "Enter a quantity, such as 5 or 2.5." };

    const note = field(form, "note").trim().slice(0, 120);
    const result = await stockStore().record({ id, branches: actor.branches, kind, amount, note, userId: actor.user.id });
    if (!result) {
      const item = await stockStore().getItem(id, actor.branches, { costs: false });
      if (!item?.active) return { error: GONE };
      return { error: `Only ${formatQuantity(item.quantity)} ${item.unit} in stock. If the figure is wrong, record a count first.` };
    }
    refresh();
    return { ok: true, note: `Saved. Now ${formatQuantity(result.quantity)} ${result.unit}.` };
  });
}

export async function updateStockItem(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await worker();
    const id = field(form, "id");
    if (!actor || !isId(id)) return { error: DENIED };
    const current = await stockStore().getItem(id, actor.branches, { costs: actor.costs });
    if (!current?.active) return { error: GONE };
    const d = details(form, current);
    if ("error" in d) return d;
    const unitCost = actor.costs ? cost(form) : undefined;
    if (unitCost === false) return { error: "The cost must be a number, such as 250 or 99.50." };

    // Costs are never written into the history, which every role can read.
    const changes = [
      d.name !== current.name && `name ${current.name} → ${d.name}`,
      d.category !== current.category && `category ${current.category} → ${d.category}`,
      d.unit !== current.unit && `unit ${current.unit} → ${d.unit}`,
      d.reorderLevel !== current.reorderLevel && `low-stock level ${formatQuantity(current.reorderLevel)} → ${formatQuantity(d.reorderLevel)}`,
      unitCost !== undefined && unitCost !== current.unitCost && "cost changed",
    ].filter(Boolean);
    if (!changes.length) return { ok: true, note: "Nothing to change." };

    const result = await stockStore().updateItem(id, actor.branches, { ...d, unitCost }, changes.join(", "), actor.user.id);
    if (result !== "saved") return { error: result === "duplicate" ? DUPLICATE : GONE };
    refresh();
    return { ok: true, note: "Saved." };
  });
}

/** Removes an item from the list, or brings it back. Its history is kept. */
export async function setItemActive(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await worker();
    const id = field(form, "id");
    if (!actor || !isId(id)) return { error: DENIED };
    const active = field(form, "active") === "true";
    const result = await stockStore().setActive(id, actor.branches, active, actor.user.id);
    if (result !== "saved") return { error: result === "duplicate" ? DUPLICATE : GONE };
    refresh();
    return { ok: true };
  });
}
