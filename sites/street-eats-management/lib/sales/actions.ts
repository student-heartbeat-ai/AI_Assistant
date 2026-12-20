"use server";

// Every action checks the signed-in user, their role and their branch itself.

import { refresh } from "next/cache";
import { canCancelSales, canEditProducts, canSell } from "../auth/roles";
import { backOfficeUser } from "../auth/actor";
import { branchAccess, listBranches } from "../branches/store";
import { menuStore } from "../menu/store";
import { parseCost, parseQuantity } from "../stock/rules";
import { PAYMENTS, type Payment } from "./rules";
import { salesStore, type SaleResult } from "./store";

export type State = { error?: string; ok?: boolean; note?: string };

const field = (form: FormData, name: string) => String(form.get(name) ?? "");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

const DENIED = "You are not allowed to do that.";
const SERVER = "Something went wrong. Please try again.";
const DUPLICATE = "This branch already has a product with that name.";
const GONE = "That product or one of its ingredients is no longer there. Refresh the page.";

async function worker() {
  const user = await backOfficeUser();
  return user ? { user, branches: (await branchAccess(user.branch)).ids } : null;
}

/** The quick till: only the roles that sell at the counter. */
async function seller() {
  const actor = await worker();
  return actor && canSell(actor.user.role) ? actor : null;
}

async function editor() {
  const actor = await worker();
  return actor && canEditProducts(actor.user.role) ? actor : null;
}

async function safely(run: () => Promise<State>): Promise<State> {
  try {
    return await run();
  } catch (err) {
    console.error("[Products]", err instanceof Error ? err.message : err);
    return { error: SERVER };
  }
}

/** Adds a product, or saves changes to one when the form carries its id. */
export async function saveProduct(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await editor();
    const branch = field(form, "branch");
    const id = field(form, "id") || undefined;
    if (!actor || !actor.branches.includes(branch) || (id && !isId(id))) return { error: DENIED };

    const name = field(form, "name").trim().replace(/\s+/g, " ").slice(0, 80);
    const category = field(form, "category");
    const price = parseCost(field(form, "price"));
    if (!name) return { error: "Enter the product name." };
    // An open category, or the one the product is already filed under.
    const categories = await menuStore().categories();
    if (!categories.some((c) => c.name === category && (c.active || c.name === field(form, "was")))) return { error: "Choose a category." };
    if (price === null || price === 0) return { error: "Enter the sell price, such as 450." };

    const items = form.getAll("item").map(String);
    const quantities = form.getAll("quantity").map(String);
    const units = form.getAll("unit").map(String);
    if (!items.length || items.length > 40) return { error: "Add at least one ingredient." };
    const ingredients = [];
    for (const [i, itemId] of items.entries()) {
      const quantity = parseQuantity(quantities[i] ?? "");
      if (!isId(itemId)) return { error: "Choose a stock item for every ingredient." };
      if (!quantity) return { error: "Enter how much of each ingredient is used." };
      ingredients.push({ itemId, quantity, unit: units[i] ?? "" });
    }
    if (new Set(items).size !== items.length) return { error: "An ingredient is listed twice." };

    const result = await salesStore().saveProduct({ id, branch, name, category, price, ingredients, userId: actor.user.id }, actor.branches);
    if (result !== "saved") return { error: result === "duplicate" ? DUPLICATE : GONE };
    refresh();
    return { ok: true, note: id ? "Saved." : `${name} added.` };
  });
}

export async function setProductActive(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await editor();
    const id = field(form, "id");
    if (!actor || !isId(id)) return { error: DENIED };
    const result = await salesStore().setProductActive(id, actor.branches, field(form, "active") === "true");
    if (result !== "saved") return { error: result === "duplicate" ? DUPLICATE : GONE };
    refresh();
    return { ok: true };
  });
}

export async function copyProduct(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await editor();
    const id = field(form, "id");
    const to = field(form, "to");
    if (!actor || !isId(id) || !actor.branches.includes(to)) return { error: DENIED };
    const toName = (await listBranches()).find((b) => b.id === to)?.name ?? to;
    const { result, missing } = await salesStore().copyProduct(id, actor.branches, to, actor.user.id);
    if (missing) return { error: `Add these to ${toName} stock first, in a matching unit: ${missing.join(", ")}.` };
    if (result !== "saved") return { error: result === "duplicate" ? `${toName} already has a product with that name.` : GONE };
    refresh();
    return { ok: true, note: `Copied to ${toName}.` };
  });
}

export async function completeSale(request: {
  branch: string;
  payment: Payment;
  token: string;
  lines: { productId: string; quantity: number }[];
  expectedTotal: number;
  confirmShort: boolean;
}): Promise<SaleResult> {
  const fail = (message: string): SaleResult => ({ status: "error", message });
  try {
    const actor = await seller();
    const { branch, payment, token, lines, expectedTotal, confirmShort } = request ?? {};
    if (!actor || !actor.branches.includes(branch)) return fail(DENIED);
    const valid =
      (PAYMENTS as readonly string[]).includes(payment) &&
      isId(token) &&
      Number.isFinite(expectedTotal) &&
      Array.isArray(lines) &&
      lines.length > 0 &&
      lines.length <= 50 &&
      lines.every((l) => isId(l?.productId) && Number.isInteger(l.quantity) && l.quantity > 0 && l.quantity <= 999) &&
      new Set(lines.map((l) => l.productId)).size === lines.length;
    if (!valid) return fail("Check the order and try again.");

    const result = await salesStore().completeSale({
      branch,
      payment,
      token,
      expectedTotal,
      confirmShort: confirmShort === true,
      lines: lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
      userId: actor.user.id,
    });
    if (result.status === "done") refresh();
    return result;
  } catch (err) {
    console.error("[Sale]", err instanceof Error ? err.message : err);
    return fail("The sale was not saved. Please try again.");
  }
}

export async function cancelSale(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await worker();
    const id = field(form, "id");
    if (!actor || !canCancelSales(actor.user.role) || !/^\d{1,18}$/.test(id)) return { error: DENIED };
    if (!(await salesStore().cancelSale(id, actor.branches, actor.user.id))) return { error: "That sale is already cancelled, or it was paid as an order, which is not cancelled here." };
    refresh();
    return { ok: true };
  });
}
