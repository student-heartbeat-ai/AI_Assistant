// What purchasing needs from a database. Every call that reads or changes a
// purchase takes the branches the signed-in user may work with.
import "server-only";
import { postgresPurchasingStore } from "./store-postgres";

export type Payment = "cash" | "credit";
export type Method = "cash" | "bank" | "online";

export type Supplier = { id: string; name: string; phone: string; creditDays: number | null; active: boolean };

export type PurchaseLine = { id: string; itemId: string; name: string; unit: string; quantity: number; amount: number | null };

export type Purchase = {
  id: string;
  branch: string;
  branchName: string;
  supplierId: string | null;
  supplier: string | null;
  status: "ordered" | "received" | "cancelled";
  payment: Payment;
  dueDate: string | null;
  note: string;
  total: number;
  paid: number;
  /** Past its due date and not fully paid. */
  overdue: boolean;
  at: Date;
  who: string;
  lines: PurchaseLine[];
};

export type LineInput = { itemId: string; quantity: number; amount: number | null };
export type NewPurchase = {
  branch: string;
  supplierId: string | null;
  payment: Payment;
  note: string;
  token: string;
  lines: LineInput[];
  userId: string;
  timeZone: string;
};
export type Delivery = {
  id: string;
  /** Null keeps what the order said. */
  payment: Payment | null;
  dueDate: string | null;
  lines: { lineId: string; quantity: number; amount: number }[];
  userId: string;
  timeZone: string;
};

/** A payment recorded by hand against a credit purchase. */
export type SupplierPayment = { id: string; purchaseId: string; supplier: string; branchName: string; amount: number; method: Method; at: Date; who: string };

export type Outcome = { ok: true; id: string } | { ok: false; reason: string };

export interface PurchasingStore {
  listSuppliers(): Promise<Supplier[]>;
  saveSupplier(supplier: { id?: string; name: string; phone: string; creditDays: number | null; userId: string }): Promise<"saved" | "missing" | "duplicate">;
  setSupplierActive(id: string, active: boolean): Promise<boolean>;
  /** An order waiting to arrive. */
  order(purchase: NewPurchase, branches: string[]): Promise<Outcome>;
  /** A purchase that is already in hand: stock and costs change at once. */
  buy(purchase: NewPurchase, branches: string[]): Promise<Outcome>;
  receive(delivery: Delivery, branches: string[]): Promise<Outcome>;
  cancel(id: string, branches: string[], userId: string): Promise<Outcome>;
  pay(payment: { id: string; amount: number; method: Method; token: string; userId: string }, branches: string[]): Promise<Outcome>;
  payments(branches: string[], limit: number): Promise<SupplierPayment[]>;
  /** Marks a mistaken payment as undone, so it is owed again. Cash purchases are cancelled instead. */
  reverse(paymentId: string, branches: string[], userId: string): Promise<boolean>;
  waiting(branches: string[], timeZone: string): Promise<Purchase[]>;
  /** Received and not fully paid, the most overdue first. */
  unpaid(branches: string[], timeZone: string): Promise<Purchase[]>;
  /** Newest first; `by` limits it to one person's own. */
  recent(branches: string[], timeZone: string, limit: number, by?: string): Promise<Purchase[]>;
}

export function purchasingStore(): PurchasingStore {
  const type = process.env.DATABASE_TYPE?.trim();
  if (type !== "postgres") throw new Error(`This site is built for postgres, but DATABASE_TYPE is "${type}"`);
  return postgresPurchasingStore;
}
