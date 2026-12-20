// What products, selling and the dashboard need from a database. Every call that
// reads or changes takes the branches the signed-in user may work with.
import "server-only";
import type { Ingredient, Payment } from "./rules";
import { postgresSalesStore } from "./store-postgres";

export type Product = {
  id: string;
  branch: string;
  branchName: string;
  name: string;
  category: string;
  price: number;
  active: boolean;
  ingredients: Ingredient[];
};

export type ProductDetails = {
  name: string;
  category: string;
  price: number;
  ingredients: { itemId: string; quantity: number; unit: string }[];
};

export type SaleRequest = {
  branch: string;
  payment: Payment;
  token: string;
  lines: { productId: string; quantity: number }[];
  /** The total the till showed. */
  expectedTotal: number;
  /** The seller has seen that stock is short and wants to sell anyway. */
  confirmShort: boolean;
  userId: string;
};

export type Shortage = { name: string; unit: string; needed: number; available: number };
export type SaleResult =
  | { status: "done"; id: string; total: number }
  | { status: "short"; shortages: Shortage[] }
  | { status: "error"; message: string };

export type Sale = {
  id: string;
  branch: string;
  branchName: string;
  total: number;
  payment: Payment;
  at: Date;
  who: string;
  cancelledAt: Date | null;
  summary: string;
  /** Paid at the Order page; it cannot be cancelled here. */
  fromOrder: boolean;
};

export type Totals = { sales: number; orders: number; cost: number; uncosted: number };
export type Dashboard = {
  from: string;
  to: string;
  now: Totals;
  before: Totals;
  trend: { date: string; sales: number; profit: number }[];
  categories: { name: string; sales: number; previous: number }[];
  top: { name: string; category: string; units: number; revenue: number }[];
  used: { itemId: string; name: string; branch: string; branchName: string; unit: string; quantity: number }[];
};

export interface SalesStore {
  listProducts(branches: string[], options: { removed?: boolean }): Promise<Product[]>;
  /** Creates when there is no id. "missing" covers ingredients not in that branch. */
  saveProduct(product: ProductDetails & { id?: string; branch: string; userId: string }, branches: string[]): Promise<"saved" | "missing" | "duplicate">;
  setProductActive(id: string, branches: string[], active: boolean): Promise<"saved" | "missing" | "duplicate">;
  /** Ingredients are matched by name. `missing` lists those the other branch lacks. */
  copyProduct(id: string, branches: string[], to: string, userId: string): Promise<{ result: "saved" | "missing" | "duplicate"; missing?: string[] }>;
  completeSale(sale: SaleRequest): Promise<SaleResult>;
  /** Puts the ingredients back. False if it is not there or already cancelled. */
  cancelSale(id: string, branches: string[], userId: string): Promise<boolean>;
  recentSales(branches: string[], limit: number): Promise<Sale[]>;
  dashboard(branches: string[], days: number, trendDays: number, timeZone: string): Promise<Dashboard>;
}

export function salesStore(): SalesStore {
  const type = process.env.DATABASE_TYPE?.trim();
  if (type !== "postgres") throw new Error(`This site is built for postgres, but DATABASE_TYPE is "${type}"`);
  return postgresSalesStore;
}
