// The list of branches, and which of them a user may work with.
import "server-only";
import { cache } from "react";
import { ALL_BRANCHES } from "../auth/roles";
import { postgresBranchStore } from "./store-postgres";

export type Branch = { id: string; name: string; active: boolean };
export type BranchUse = Branch & { users: number; stock: number; products: number };

export interface BranchStore {
  list(): Promise<Branch[]>;
  /** With how much belongs to each. */
  listWithUse(): Promise<BranchUse[]>;
  add(name: string, userId: string): Promise<"saved" | "duplicate">;
  rename(id: string, name: string): Promise<"saved" | "missing" | "duplicate">;
  /** "last" when closing it would leave no open branch. */
  setActive(id: string, active: boolean): Promise<"saved" | "missing" | "last">;
}

export function branchStore(): BranchStore {
  const type = process.env.DATABASE_TYPE?.trim();
  if (type !== "postgres") throw new Error(`This site is built for postgres, but DATABASE_TYPE is "${type}"`);
  return postgresBranchStore;
}

/** Read once per request. */
export const listBranches = cache(() => branchStore().list());

/**
 * What a user whose account says `userBranch` may work with. `open` and `ids`
 * are for selling and stock; `historyIds` also has closed branches, so their
 * past sales stay in the figures.
 */
export async function branchAccess(userBranch: string) {
  const own = (await listBranches()).filter((b) => userBranch === ALL_BRANCHES || b.id === userBranch);
  const open = own.filter((b) => b.active);
  return { open, ids: open.map((b) => b.id), historyIds: own.map((b) => b.id) };
}
