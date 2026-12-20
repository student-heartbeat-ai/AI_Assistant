// What the stock pages need from a database. Every call that reads or changes an
// item takes the branches the signed-in user may work with.
import "server-only";
import type { MovementKind, RecordKind } from "./rules";
import { postgresStockStore } from "./store-postgres";

export type StockItem = {
  id: string;
  branch: string;
  branchName: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  reorderLevel: number;
  /** Null when not entered, and always null for roles that may not see costs. */
  unitCost: number | null;
  active: boolean;
};

export type Movement = {
  id: string;
  kind: MovementKind;
  change: number;
  quantityAfter: number;
  unit: string;
  note: string;
  at: Date;
  who: string;
  /** Made by a sale, or by cancelling one. */
  fromSale: boolean;
  /** Made by a purchase, or by cancelling one. */
  fromPurchase: boolean;
  /** Made by an order, or by cancelling one. */
  fromOrder: boolean;
};

export type Details = { name: string; category: string; unit: string; reorderLevel: number };
export type NewItem = Details & { branch: string; quantity: number; unitCost: number | null; userId: string };

export interface StockStore {
  listItems(branches: string[], options: { costs: boolean; removed?: boolean }): Promise<StockItem[]>;
  getItem(id: string, branches: string[], options: { costs: boolean }): Promise<StockItem | null>;
  /** Items at or below their low-stock level, the emptiest first. */
  lowItems(branches: string[]): Promise<StockItem[]>;
  history(itemId: string, limit: number): Promise<Movement[]>;
  /** Null if the branch already has an item of that name. */
  addItem(item: NewItem): Promise<string | null>;
  /** The new quantity, or null if there is no such item or not enough of it. */
  record(change: { id: string; branches: string[]; kind: RecordKind; amount: number; note: string; userId: string }): Promise<{ quantity: number; unit: string } | null>;
  /** unitCost undefined leaves the stored cost alone. */
  updateItem(id: string, branches: string[], details: Details & { unitCost?: number | null }, note: string, userId: string): Promise<"saved" | "missing" | "duplicate">;
  setActive(id: string, branches: string[], active: boolean, userId: string): Promise<"saved" | "missing" | "duplicate">;
}

export function stockStore(): StockStore {
  const type = process.env.DATABASE_TYPE?.trim();
  if (type !== "postgres") throw new Error(`This site is built for postgres, but DATABASE_TYPE is "${type}"`);
  return postgresStockStore;
}
