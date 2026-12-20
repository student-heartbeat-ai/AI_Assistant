"use server";

// Every action checks the signed-in user, their role and their branch itself.

import { refresh } from "next/cache";
import { canManagePurchasing, canWorkStock } from "../auth/roles";
import { backOfficeUser } from "../auth/actor";
import { branchAccess } from "../branches/store";
import { restaurant } from "../restaurant";
import { parseCost } from "../stock/rules";
import { purchasingStore, type Method, type Outcome, type Payment } from "./store";

export type State = { error?: string; ok?: boolean; note?: string };

const field = (form: FormData, name: string) => String(form.get(name) ?? "");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
const isNumberId = (value: unknown): value is string => typeof value === "string" && /^\d{1,18}$/.test(value);

const DENIED = "You are not allowed to do that.";
const SERVER = "Something went wrong. Please try again.";
const CHECK = "Check the quantities and prices and try again.";

const timeZone = restaurant.region.timeZone;

async function worker() {
  const user = await backOfficeUser();
  if (!user || !canWorkStock(user.role)) return null;
  return { user, branches: (await branchAccess(user.branch)).ids, manages: canManagePurchasing(user.role) };
}

async function manager() {
  const actor = await worker();
  return actor?.manages ? actor : null;
}

async function safely(run: () => Promise<State>): Promise<State> {
  try {
    return await run();
  } catch (err) {
    console.error("[Purchasing]", err instanceof Error ? err.message : err);
    return { error: SERVER };
  }
}

const state = (outcome: Outcome, note: string): State => {
  if (!outcome.ok) return { error: outcome.reason };
  refresh();
  return { ok: true, note };
};

/** Zero or more, to 3 or 2 decimals, and not absurdly large. */
const quantity = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 9_999_999 && Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6;
const amount = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 99_999_999 && Math.abs(n * 100 - Math.round(n * 100)) < 1e-4;

export type PurchaseRequest = {
  /** "buy" is in hand now; "order" is waiting to arrive. */
  kind: "buy" | "order";
  branch: string;
  supplierId: string;
  payment: Payment;
  note: string;
  token: string;
  lines: { itemId: string; quantity: number; amount: number | null }[];
};

export async function savePurchase(request: PurchaseRequest): Promise<State> {
  return safely(async () => {
    const actor = await worker();
    const { kind, branch, supplierId, payment, note, token, lines } = request ?? {};
    if (!actor || !actor.branches.includes(branch)) return { error: DENIED };
    // Staff record what they buy for cash; orders and credit are a manager's decision.
    if (kind !== "buy" && kind !== "order") return { error: DENIED };
    if (!actor.manages && (kind !== "buy" || payment !== "cash")) return { error: DENIED };
    if ((payment !== "cash" && payment !== "credit") || !isId(token) || (supplierId && !isId(supplierId))) return { error: CHECK };
    if (!Array.isArray(lines) || !lines.length || lines.length > 60) return { error: "Add at least one item." };
    if (!lines.every((l) => isId(l?.itemId) && quantity(l.quantity) && l.quantity > 0 && (l.amount === null || amount(l.amount)))) return { error: CHECK };
    if (new Set(lines.map((l) => l.itemId)).size !== lines.length) return { error: "An item is listed twice." };
    if (kind === "buy" && !lines.every((l) => (l.amount ?? 0) > 0)) return { error: "Enter the price paid for every item." };

    const purchase = {
      branch,
      supplierId: supplierId || null,
      payment,
      note: String(note ?? "").trim().slice(0, 120),
      token,
      lines: lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity, amount: l.amount })),
      userId: actor.user.id,
      timeZone,
    };
    const outcome = await purchasingStore()[kind](purchase, actor.branches);
    return state(outcome, outcome.ok ? (kind === "buy" ? `Purchase #${outcome.id} saved and added to stock.` : `Order #${outcome.id} saved.`) : "");
  });
}

export async function receivePurchase(request: {
  id: string;
  payment: Payment | null;
  dueDate: string;
  lines: { lineId: string; quantity: number; amount: number }[];
}): Promise<State> {
  return safely(async () => {
    const actor = await worker();
    const { id, payment, dueDate, lines } = request ?? {};
    if (!actor || !isNumberId(id)) return { error: DENIED };
    if (!Array.isArray(lines) || !lines.length || lines.length > 60 || !lines.every((l) => isNumberId(l?.lineId) && quantity(l.quantity) && amount(l.amount))) return { error: CHECK };
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return { error: "Check the due date." };
    if (payment !== null && payment !== "cash" && payment !== "credit") return { error: CHECK };

    const outcome = await purchasingStore().receive(
      {
        id,
        // Staff receive on the terms the order was made with.
        payment: actor.manages ? payment : null,
        dueDate: actor.manages ? dueDate || null : null,
        lines: lines.map((l) => ({ lineId: l.lineId, quantity: l.quantity, amount: l.amount })),
        userId: actor.user.id,
        timeZone,
      },
      actor.branches,
    );
    return state(outcome, "Received and added to stock.");
  });
}

export async function cancelPurchase(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await manager();
    const id = field(form, "id");
    if (!actor || !isNumberId(id)) return { error: DENIED };
    return state(await purchasingStore().cancel(id, actor.branches, actor.user.id), "Cancelled.");
  });
}

export async function paySupplier(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await manager();
    const id = field(form, "id");
    const token = field(form, "token");
    const method = field(form, "method") as Method;
    if (!actor || !isNumberId(id)) return { error: DENIED };
    const paid = parseCost(field(form, "amount"));
    if (!paid) return { error: "Enter the amount paid." };
    if (!["cash", "bank", "online"].includes(method) || !isId(token)) return { error: CHECK };
    return state(await purchasingStore().pay({ id, amount: paid, method, token, userId: actor.user.id }, actor.branches), "Payment recorded.");
  });
}

export async function saveSupplier(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await manager();
    const id = field(form, "id") || undefined;
    if (!actor || (id && !isId(id))) return { error: DENIED };
    const name = field(form, "name").trim().replace(/\s+/g, " ").slice(0, 80);
    const phone = field(form, "phone").trim().slice(0, 30);
    const days = field(form, "creditDays").trim();
    if (!name) return { error: "Enter the supplier's name." };
    if (days && !(/^\d{1,3}$/.test(days) && Number(days) <= 365)) return { error: "Days to pay must be a whole number up to 365, or empty." };

    const result = await purchasingStore().saveSupplier({ id, name, phone, creditDays: days ? Number(days) : null, userId: actor.user.id });
    if (result !== "saved") return { error: result === "duplicate" ? "There is already a supplier with that name." : "That supplier is no longer there." };
    refresh();
    return { ok: true, note: id ? "Saved." : `${name} added.` };
  });
}

export async function setSupplierActive(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await manager();
    const id = field(form, "id");
    if (!actor || !isId(id)) return { error: DENIED };
    if (!(await purchasingStore().setSupplierActive(id, field(form, "active") === "true"))) return { error: "That supplier is no longer there." };
    refresh();
    return { ok: true };
  });
}
