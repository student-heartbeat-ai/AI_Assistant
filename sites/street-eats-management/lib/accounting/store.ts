// What accounting needs from a database. Calls that read or change records take
// the branches the signed-in user may work with; `general` adds the expenses
// that belong to the whole business.
import "server-only";
import type { Method } from "./rules";
import { postgresAccountingStore } from "./store-postgres";

export type Scope = { branches: string[]; general: boolean };

export type Expense = {
  id: string;
  branch: string | null;
  branchName: string | null;
  category: string;
  payee: string;
  note: string;
  amount: number;
  date: string;
  dueDate: string | null;
  /** Null while unpaid. */
  method: Method | null;
  overdue: boolean;
  who: string;
};

export type NewExpense = {
  branch: string | null;
  category: string;
  payee: string;
  note: string;
  amount: number;
  date: string;
  dueDate: string | null;
  method: Method | null;
  token: string;
  userId: string;
};

export type CashEntry = { id: string; branch: string; kind: "in" | "out"; amount: number; note: string; at: Date; who: string };

/** Cash since the last count. Money out is negative. */
export type Movements = { sales: number; suppliers: number; expenses: number; cashIn: number; cashOut: number; corrections: number };
export type Drawer = Movements & {
  /** When the drawer was last counted, and what was in it. Null before the first count. */
  lastAt: Date | null;
  opening: number | null;
};

export type Close = Movements & {
  id: string;
  branch: string;
  branchName: string;
  at: Date;
  who: string;
  opening: number;
  expected: number;
  counted: number;
  note: string;
};

export type Month = {
  month: string;
  sales: number;
  /** Sales tax charged on orders. Held for the tax office, so not part of sales or profit. */
  tax: number;
  cost: number;
  /** Sales with an ingredient that had no cost. */
  uncosted: number;
  waste: number;
  /** What counts found missing, less what they found extra. */
  counts: number;
  /** Waste and count entries with no cost, so left out. */
  uncostedStock: number;
  expenses: number;
};

export type Outcome = { ok: true } | { ok: false; reason: string };

export interface AccountingStore {
  addExpense(expense: NewExpense): Promise<void>;
  payExpense(id: string, scope: Scope, method: Method, userId: string): Promise<Outcome>;
  removeExpense(id: string, scope: Scope, userId: string): Promise<boolean>;
  /** Dated in that month, newest first. */
  expenses(scope: Scope, month: string | null, timeZone: string): Promise<Expense[]>;
  unpaidBills(scope: Scope, timeZone: string): Promise<Expense[]>;

  drawer(branch: string, timeZone: string): Promise<Drawer>;
  addCash(entry: { branch: string; kind: "in" | "out"; amount: number; note: string; token: string; userId: string }): Promise<void>;
  removeCash(id: string, branches: string[], userId: string): Promise<boolean>;
  cashEntries(branches: string[], limit: number): Promise<CashEntry[]>;
  /** `seen` is what the movements added up to on the person's screen. */
  close(count: { branch: string; counted: number; opening: number | null; seen: number; note: string; token: string; userId: string; timeZone: string }): Promise<Outcome>;
  /** Only the latest count of a branch. */
  reopen(id: string, branches: string[], userId: string): Promise<boolean>;
  closes(branches: string[], limit: number): Promise<Close[]>;

  /** One row for each month, oldest first. */
  months(scope: Scope, from: string, to: string, timeZone: string): Promise<Month[]>;
}

export function accountingStore(): AccountingStore {
  const type = process.env.DATABASE_TYPE?.trim();
  if (type !== "postgres") throw new Error(`This site is built for postgres, but DATABASE_TYPE is "${type}"`);
  return postgresAccountingStore;
}
