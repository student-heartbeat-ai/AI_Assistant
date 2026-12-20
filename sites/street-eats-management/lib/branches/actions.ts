"use server";

// Only the Owner and Admins may change the branches.

import { refresh } from "next/cache";
import { canManageBranches } from "../auth/roles";
import { getCurrentUser } from "../auth/session";
import { branchStore } from "./store";

export type State = { error?: string; ok?: boolean; note?: string };

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

const DENIED = "You are not allowed to do that.";
const SERVER = "Something went wrong. Please try again.";
const DUPLICATE = "There is already a branch with that name.";
const GONE = "That branch is no longer there. Refresh the page.";

async function manager() {
  const user = await getCurrentUser();
  return user && !user.mustChangePassword && canManageBranches(user.role) ? user : null;
}

async function safely(run: () => Promise<State>): Promise<State> {
  try {
    return await run();
  } catch (err) {
    console.error("[Branches]", err instanceof Error ? err.message : err);
    return { error: SERVER };
  }
}

/** The typed name, or why it cannot be used. */
function typedName(form: FormData) {
  const name = field(form, "name").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!name) return { error: "Enter a branch name." };
  // It would read like the choice that means every branch.
  if (/^all( branches)?$/i.test(name)) return { error: "Choose a different name." };
  return { name };
}

export async function addBranch(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await manager();
    if (!actor) return { error: DENIED };
    const typed = typedName(form);
    if ("error" in typed) return typed;
    if ((await branchStore().add(typed.name, actor.id)) === "duplicate") return { error: DUPLICATE };
    refresh();
    return { ok: true, note: `${typed.name} added.` };
  });
}

export async function renameBranch(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    if (!(await manager())) return { error: DENIED };
    const typed = typedName(form);
    if ("error" in typed) return typed;
    const result = await branchStore().rename(field(form, "id"), typed.name);
    if (result !== "saved") return { error: result === "duplicate" ? DUPLICATE : GONE };
    refresh();
    return { ok: true, note: "Renamed." };
  });
}

/** Closes a branch, or opens it again. Nothing in it is deleted. */
export async function setBranchActive(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    if (!(await manager())) return { error: DENIED };
    const result = await branchStore().setActive(field(form, "id"), field(form, "active") === "true");
    if (result !== "saved") return { error: result === "last" ? "At least one branch must stay open." : GONE };
    refresh();
    return { ok: true };
  });
}
