// What menu setup needs from a database. Calls that read or change take the
// branches the signed-in user may work with.
import "server-only";
import type { Ingredient } from "../sales/rules";
import type { Purpose } from "./rules";
import { postgresMenuStore } from "./store-postgres";

export type Category = { id: string; name: string; active: boolean; products: number };
export type Table = { id: string; branch: string; branchName: string; name: string; active: boolean };

export type Choice = { id: string; name: string; price: number; ingredients: Ingredient[] };
export type OptionGroup = {
  id: string;
  branch: string;
  branchName: string;
  name: string;
  purpose: Purpose;
  multiple: boolean;
  required: boolean;
  active: boolean;
  choices: Choice[];
  /** How many items offer it. */
  items: number;
};

export type GroupDetails = {
  id?: string;
  branch: string;
  name: string;
  purpose: Purpose;
  multiple: boolean;
  required: boolean;
  choices: { name: string; price: number; ingredients: { itemId: string; quantity: number; unit: string }[] }[];
};

export type MenuProduct = {
  id: string;
  branch: string;
  branchName: string;
  name: string;
  category: string;
  price: number;
  available: boolean;
  /** When the picture was last set, so a changed one is fetched again. Null with no picture. */
  imageAt: number | null;
  groupIds: string[];
};

export type Picture = { type: string; data: Buffer; at: number };

export interface MenuStore {
  /** Open categories first, in the order they were added. */
  categories(): Promise<Category[]>;
  saveCategory(category: { id?: string; name: string; userId?: string }): Promise<"saved" | "missing" | "duplicate">;
  setCategoryActive(id: string, active: boolean): Promise<boolean>;

  groups(branches: string[]): Promise<OptionGroup[]>;
  /** "missing" covers a branch or ingredient that does not fit. */
  saveGroup(group: GroupDetails, branches: string[], userId: string): Promise<"saved" | "missing" | "duplicate">;
  setGroupActive(id: string, branches: string[], active: boolean): Promise<"saved" | "missing" | "duplicate">;

  products(branches: string[]): Promise<MenuProduct[]>;
  setProductMenu(change: { id: string; available: boolean; groupIds: string[] }, branches: string[]): Promise<"saved" | "missing">;
  savePicture(productId: string, branches: string[], type: string, data: Buffer): Promise<boolean>;
  removePicture(productId: string, branches: string[]): Promise<boolean>;
  picture(productId: string, branches: string[]): Promise<Picture | null>;

  tables(branches: string[]): Promise<Table[]>;
  saveTable(table: { id?: string; branch: string; name: string }, branches: string[]): Promise<"saved" | "missing" | "duplicate">;
  setTableActive(id: string, branches: string[], active: boolean): Promise<"saved" | "missing" | "duplicate">;
}

export function menuStore(): MenuStore {
  const type = process.env.DATABASE_TYPE?.trim();
  if (type !== "postgres") throw new Error(`This site is built for postgres, but DATABASE_TYPE is "${type}"`);
  return postgresMenuStore;
}
