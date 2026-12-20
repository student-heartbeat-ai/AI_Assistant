"use server";

// Menu setup is for the Owner, Admins and Managers. Every action checks the
// signed-in user, their role and their branch itself.

import { refresh } from "next/cache";
import { backOfficeUser } from "../auth/actor";
import { canEditMenu } from "../auth/roles";
import { branchAccess } from "../branches/store";
import { parseCost, parseQuantity } from "../stock/rules";
import { imageType, isPurpose, MAX_IMAGE_BYTES, type Purpose } from "./rules";
import { menuStore } from "./store";

export type State = { error?: string; ok?: boolean; note?: string };

const field = (form: FormData, name: string) => String(form.get(name) ?? "");
const words = (text: string, max: number) => text.trim().replace(/\s+/g, " ").slice(0, max);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

const DENIED = "You are not allowed to do that.";
const SERVER = "Something went wrong. Please try again.";
const GONE = "That is no longer there. Refresh the page.";

async function editor() {
  const user = await backOfficeUser();
  return user && canEditMenu(user.role) ? { user, branches: (await branchAccess(user.branch)).ids } : null;
}

async function safely(run: () => Promise<State>): Promise<State> {
  try {
    return await run();
  } catch (err) {
    console.error("[Menu]", err instanceof Error ? err.message : err);
    return { error: SERVER };
  }
}

const done = (note?: string): State => {
  refresh();
  return { ok: true, note };
};

export async function saveCategory(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    if (!(await editor())) return { error: DENIED };
    const id = field(form, "id") || undefined;
    const name = words(field(form, "name"), 40);
    if ((id && !isId(id)) || !name) return { error: "Enter the category name." };
    const result = await menuStore().saveCategory({ id, name });
    return result === "saved" ? done(id ? "Saved." : `${name} added.`) : { error: result === "duplicate" ? "There is already a category with that name." : GONE };
  });
}

export async function setCategoryActive(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const id = field(form, "id");
    if (!(await editor()) || !isId(id)) return { error: DENIED };
    return (await menuStore().setCategoryActive(id, field(form, "active") === "true")) ? done() : { error: GONE };
  });
}

export type GroupRequest = {
  id?: string;
  branch: string;
  name: string;
  purpose: Purpose;
  multiple: boolean;
  required: boolean;
  choices: { name: string; price: number; ingredients: { itemId: string; quantity: number; unit: string }[] }[];
};

export async function saveOptionGroup(request: GroupRequest): Promise<State> {
  return safely(async () => {
    const actor = await editor();
    if (!actor) return { error: DENIED };
    const { id, branch, purpose, multiple, required, choices } = request ?? {};
    const name = words(String(request?.name ?? ""), 60);
    if (!actor.branches.includes(branch) || (id !== undefined && !isId(id)) || !isPurpose(purpose)) return { error: DENIED };
    if (!name) return { error: "Enter the group's name, such as Spice level." };
    if (!Array.isArray(choices) || !choices.length || choices.length > 30) return { error: "Add at least one choice." };

    const clean = [];
    for (const c of choices) {
      const choice = words(String(c?.name ?? ""), 40);
      if (!choice) return { error: "Every choice needs a name." };
      // Only add-ons cost anything.
      const price = purpose === "addon" ? parseCost(String(c.price)) : 0;
      if (price === null) return { error: `Check the price of ${choice}.` };
      const ingredients = Array.isArray(c.ingredients) ? c.ingredients : [];
      if (ingredients.length > 10 || new Set(ingredients.map((g) => g?.itemId)).size !== ingredients.length) return { error: `${choice}: an ingredient is listed twice.` };
      const used = [];
      for (const g of ingredients) {
        const quantity = parseQuantity(String(g?.quantity));
        if (!isId(g?.itemId) || !quantity || typeof g.unit !== "string") return { error: `${choice}: choose each ingredient and how much of it.` };
        used.push({ itemId: g.itemId, quantity, unit: g.unit });
      }
      clean.push({ name: choice, price, ingredients: used });
    }
    if (new Set(clean.map((c) => c.name.toLowerCase())).size !== clean.length) return { error: "Two choices have the same name." };

    const result = await menuStore().saveGroup({ id, branch, name, purpose, multiple: multiple === true, required: required === true, choices: clean }, actor.branches, actor.user.id);
    if (result === "duplicate") return { error: "This branch already has a group with that name." };
    return result === "saved" ? done(id ? "Saved." : `${name} added.`) : { error: "An ingredient is not in this branch's stock, or its unit does not fit. Check the recipes." };
  });
}

export async function setGroupActive(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await editor();
    const id = field(form, "id");
    if (!actor || !isId(id)) return { error: DENIED };
    const result = await menuStore().setGroupActive(id, actor.branches, field(form, "active") === "true");
    return result === "saved" ? done() : { error: result === "duplicate" ? "This branch already has a group with that name." : GONE };
  });
}

/** Whether an item is on sale right now, and which groups of choices it offers. */
export async function saveItemMenu(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await editor();
    const id = field(form, "id");
    const groupIds = form.getAll("group").map(String);
    if (!actor || !isId(id) || groupIds.length > 20 || !groupIds.every(isId) || new Set(groupIds).size !== groupIds.length) return { error: DENIED };
    const result = await menuStore().setProductMenu({ id, available: form.get("available") === "on", groupIds }, actor.branches);
    return result === "saved" ? done("Saved.") : { error: GONE };
  });
}

export async function uploadPicture(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await editor();
    const id = field(form, "id");
    const file = form.get("picture");
    if (!actor || !isId(id)) return { error: DENIED };
    if (!(file instanceof File) || file.size === 0) return { error: "Choose a picture." };
    if (file.size > MAX_IMAGE_BYTES) return { error: "The picture must be under 500 KB." };
    const data = Buffer.from(await file.arrayBuffer());
    const type = imageType(data);
    if (!type) return { error: "Use a JPEG, PNG or WebP picture." };
    return (await menuStore().savePicture(id, actor.branches, type, data)) ? done("Picture saved.") : { error: GONE };
  });
}

export async function removePicture(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await editor();
    const id = field(form, "id");
    if (!actor || !isId(id)) return { error: DENIED };
    return (await menuStore().removePicture(id, actor.branches)) ? done("Picture removed.") : { error: GONE };
  });
}

export async function saveTable(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await editor();
    const id = field(form, "id") || undefined;
    const branch = field(form, "branch");
    const name = words(field(form, "name"), 20);
    if (!actor || !actor.branches.includes(branch) || (id && !isId(id))) return { error: DENIED };
    if (!name) return { error: "Enter the table's name or number." };
    const result = await menuStore().saveTable({ id, branch, name }, actor.branches);
    return result === "saved" ? done(id ? "Saved." : `${name} added.`) : { error: result === "duplicate" ? "This branch already has a table with that name." : GONE };
  });
}

export async function setTableActive(_: State, form: FormData): Promise<State> {
  return safely(async () => {
    const actor = await editor();
    const id = field(form, "id");
    if (!actor || !isId(id)) return { error: DENIED };
    const result = await menuStore().setTableActive(id, actor.branches, field(form, "active") === "true");
    return result === "saved" ? done() : { error: result === "duplicate" ? "This branch already has a table with that name." : GONE };
  });
}
