// What orders and the Kitchen display need from a database. Every call that
// reads or changes takes the branches the signed-in user may work with.
import "server-only";
import type { Payment } from "../sales/rules";
import type { Purpose } from "../menu/rules";
import type { KitchenStatus, OrderType, Status } from "./rules";
import { postgresOrderStore } from "./store-postgres";

export type OrderOption = { group: string; purpose: Purpose; name: string; price: number };
export type OrderItem = {
  id: string;
  productId: string;
  name: string;
  quantity: number;
  /** Prices are left out (null) for the Kitchen. */
  unitPrice: number | null;
  optionsPrice: number | null;
  instructions: string;
  options: (Omit<OrderOption, "price"> & { price: number | null })[];
};

export type Payments = {
  method: Payment;
  subtotal: number;
  discount: number;
  discountReason: string;
  tax: number;
  total: number;
  tip: number;
  received: number;
  change: number;
  at: Date;
  who: string;
};

export type Order = {
  id: string;
  branch: string;
  ticket: number;
  type: OrderType;
  tableName: string;
  customerName: string;
  customerPhone: string;
  note: string;
  status: Status;
  statusAt: Date;
  cooked: boolean;
  createdAt: Date;
  completedAt: Date | null;
  who: string;
  /** Null for the Kitchen. */
  subtotal: number | null;
  tax: number | null;
  total: number | null;
  taxRate: number;
  cancelledReason: string | null;
  items: OrderItem[];
  payment: Payments | null;
};

export type Choice = { id: string; name: string; price: number; short: boolean };
export type Group = { id: string; name: string; purpose: Purpose; multiple: boolean; required: boolean; choices: Choice[] };
export type MenuItem = {
  id: string;
  name: string;
  category: string;
  price: number;
  imageAt: number | null;
  /** Why it cannot be ordered, or null. */
  unavailable: string | null;
  groups: Group[];
};

export type Line = { productId: string; quantity: number; instructions: string; optionIds: string[] };
export type SendRequest = {
  branch: string;
  token: string;
  type: OrderType;
  tableName: string;
  customerName: string;
  customerPhone: string;
  note: string;
  lines: Line[];
  expectedTotal: number;
  confirmShort: boolean;
  taxRate: number;
  timeZone: string;
  userId: string;
};
export type Shortage = { name: string; unit: string; needed: number; available: number };
export type SendResult =
  | { status: "done"; id: string; ticket: number; total: number }
  | { status: "short"; shortages: Shortage[] }
  | { status: "error"; message: string };

export type MoveResult = { status: "moved"; to: KitchenStatus } | { status: "stale"; current: Status } | { status: "error"; message: string };

export type PayRequest = {
  id: string;
  token: string;
  method: Payment;
  discount: number;
  discountReason: string;
  tip: number;
  received: number;
  userId: string;
};
export type PayResult = { status: "done"; order: Order } | { status: "error"; message: string };

export type Board = { now: number; orders: Order[]; unavailable: Record<string, string> };

export type TypeSales = { type: string; orders: number; sales: number };
export type AddonSales = { name: string; group: string; times: number; revenue: number };
export type KitchenTimes = { orders: number; averageMinutes: number | null; slowest: number | null; late: number };
export type Cancelled = { id: string; ticket: number; branchName: string; at: Date; who: string; reason: string; status: string; cooked: boolean; total: number };
export type Reports = { byType: TypeSales[]; addons: AddonSales[]; kitchen: KitchenTimes; cancelled: Cancelled[] };

export interface OrderStore {
  /** The menu for one branch, with what can and cannot be made now. */
  menu(branch: string, branches: string[]): Promise<MenuItem[]>;
  tables(branch: string, branches: string[]): Promise<string[]>;
  send(request: SendRequest, branches: string[]): Promise<SendResult>;
  /** Orders waiting, being cooked, or done and not yet paid. `kitchen` strips prices and limits Completed to the last 30 minutes. */
  board(branches: string[], options: { kitchen: boolean; minutes: number }): Promise<Board>;
  get(id: string, branches: string[], options: { kitchen: boolean }): Promise<Order | null>;
  /** First change wins: it only moves from `from`. */
  move(change: { id: string; from: Status; to: KitchenStatus; userId: string }, branches: string[]): Promise<MoveResult>;
  cancel(change: { id: string; reason: string; userId: string }, branches: string[]): Promise<{ status: "done" } | { status: "error"; message: string }>;
  pay(request: PayRequest, branches: string[]): Promise<PayResult>;
  reports(branches: string[], from: string, to: string, timeZone: string): Promise<Reports>;
}

export function orderStore(): OrderStore {
  const type = process.env.DATABASE_TYPE?.trim();
  if (type !== "postgres") throw new Error(`This site is built for postgres, but DATABASE_TYPE is "${type}"`);
  return postgresOrderStore;
}
