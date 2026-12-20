"use server";

// Every action checks the signed-in user, their role and their branch itself.
// Counting the drawer is for Managers and up; everything else for Owner and Admins.

import { refresh } from "next/cache";
import { ALL_BRANCHES, canCloseDay, canManageAccounts } from "../auth/roles";
import { getCurrentUser } from "../auth/session";
import { branchAccess } from "../branches/store";
import { purchasingStore } from "../purchasing/store";
import { restaurant } from "../restaurant";
import { parseCost } from "../stock/rules";
import { isDate, isMethod, todayIn, WAGES } from "./rules";
import { accountingStore } from "./store";

export type State = { error?: string; ok?: boolean; note?: string };

const field = (form: FormData, name: string) => String(form.get(name) ?? "");
const words = (form: FormData, name: string, max: number) => field(form, name).trim().replace(/\s+/g, " ").slice(0, max);
const isToken = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const isId = (value: string) => /^\d{1,18}$/.test(value);

const DENIED = "You are not allowed to do that.";
const SERVER = "Something went wrong. Please try again.";

const { timeZone } = restaurant.region;

async function actor(allowed: typeof canCloseDay) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !allowed(user.role)) return null;
  const { ids, historyIds } = await branchAccess(user.branch);
  // Someone set to one branch does not see or add the whole business's expenses.
  return { user, open: ids, scope: { branches: historyIds, general: user.branch === ALL_BRANCHES } };
}

const counter = () => actor(canCloseDay);
const accountant = () => actor(canManageAccounts);

async function safely(run: () => Promise<State>): Promise<State> {
  try {
    return await run();
  } catch (err) {
    console.error("[Accounting]", err instanceof Error ? err.message : err);
    return { error: SERVER };
  }
}

const done = (note: string): State => {
  refresh();
  return { ok: true, note };
};

export async function addExpense(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const who = await accountant();
    const branch = field(form, "branch");
    if (!who || (branch ? !who.open.includes(branch) : !who.scope.general)) return { error: DENIED };
    const category = field(form, "category");
    const payee = words(form, "payee", 80);
    const amount = parseCost(field(form, "amount"));
    const date = field(form, "date");
    const paid = field(form, "method");
    const dueDate = field(form, "dueDate");
    const token = field(form, "token");
    if (!restaurant.accounting.expenseCategories.includes(category) || !isToken(token)) return { error: "Choose what it was for." };
    if (!amount) return { error: "Enter the amount." };
    if (!isDate(date) || date > todayIn(timeZone)) return { error: "Enter the date, today or earlier." };
    if (paid !== "later" && !isMethod(paid)) return { error: "Choose how it was paid." };
    if (paid === "later" && dueDate && !isDate(dueDate)) return { error: "Check the due date." };
    if (category === WAGES && !payee) return { error: "Enter who was paid." };
    if (paid === "cash" && !branch) return { error: "Cash comes out of a branch's drawer, so choose the branch." };

    await accountingStore().addExpense({
      branch: branch || null,
      category,
      payee,
      note: words(form, "note", 120),
      amount,
      date,
      dueDate: paid === "later" ? dueDate || null : null,
      method: isMethod(paid) ? paid : null,
      token,
      userId: who.user.id,
    });
    return done(paid === "later" ? "Bill saved. Mark it paid when you pay it." : "Expense saved.");
  });
}

export async function payBill(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const who = await accountant();
    const id = field(form, "id");
    const method = field(form, "method");
    if (!who || !isId(id) || !isMethod(method)) return { error: DENIED };
    const outcome = await accountingStore().payExpense(id, who.scope, method, who.user.id);
    return outcome.ok ? done("Marked as paid.") : { error: outcome.reason };
  });
}

export async function removeExpense(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const who = await accountant();
    const id = field(form, "id");
    if (!who || !isId(id)) return { error: DENIED };
    return (await accountingStore().removeExpense(id, who.scope, who.user.id)) ? done("Removed.") : { error: "That expense is already removed." };
  });
}

export async function addCash(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const who = await counter();
    const branch = field(form, "branch");
    if (!who || !who.open.includes(branch)) return { error: DENIED };
    const kind = field(form, "kind");
    const amount = parseCost(field(form, "amount"));
    const note = words(form, "note", 120);
    const token = field(form, "token");
    if ((kind !== "in" && kind !== "out") || !isToken(token)) return { error: DENIED };
    if (!amount) return { error: "Enter the amount." };
    if (!note) return { error: "Say what it was for." };
    await accountingStore().addCash({ branch, kind, amount, note, token, userId: who.user.id });
    return done("Saved.");
  });
}

export async function removeCash(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const who = await accountant();
    const id = field(form, "id");
    if (!who || !isId(id)) return { error: DENIED };
    return (await accountingStore().removeCash(id, who.scope.branches, who.user.id)) ? done("Removed.") : { error: "That entry is already removed." };
  });
}

export async function closeDay(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const who = await counter();
    const branch = field(form, "branch");
    if (!who || !who.open.includes(branch)) return { error: DENIED };
    const counted = parseCost(field(form, "counted"));
    const opening = field(form, "opening") ? parseCost(field(form, "opening")) : null;
    const seen = Number(field(form, "seen"));
    const token = field(form, "token");
    if (counted === null) return { error: "Enter the cash you counted." };
    if (!Number.isFinite(seen) || !isToken(token)) return { error: DENIED };
    const outcome = await accountingStore().close({ branch, counted, opening, seen, note: words(form, "note", 120), token, userId: who.user.id, timeZone });
    return outcome.ok ? done("Count saved.") : { error: outcome.reason };
  });
}

export async function reopenDay(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const who = await accountant();
    const id = field(form, "id");
    if (!who || !isId(id)) return { error: DENIED };
    return (await accountingStore().reopen(id, who.scope.branches, who.user.id)) ? done("Count reopened. Count again.") : { error: "Only the latest count can be reopened." };
  });
}

export async function reversePayment(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const who = await accountant();
    const id = field(form, "id");
    if (!who || !isId(id)) return { error: DENIED };
    return (await purchasingStore().reverse(id, who.scope.branches, who.user.id))
      ? done("Payment undone. The amount is owed again.")
      : { error: "That payment can no longer be undone." };
  });
}
