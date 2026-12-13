"use server";

// Every action checks the signed-in user itself: hiding a button is not enough,
// because an action can be called directly.

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { localize, toLang } from "@/lib/i18n";
import { hashPassword, MAX_PASSWORD, MIN_PASSWORD, verifyPassword } from "./password.mjs";
import { canManage, isRole, MANAGES } from "./roles";
import { createSession, destroySession, getCurrentUser } from "./session";
import { store } from "./store";

export type State = {
  error?: "failed" | "denied" | "password" | "same" | "current" | "invalid" | "exists" | "server";
  ok?: boolean;
};

const WINDOW_MS = 15 * 60 * 1000;
const field = (form: FormData, name: string) => String(form.get(name) ?? "");
const goodPassword = (p: string) => p.length >= MIN_PASSWORD && p.length <= MAX_PASSWORD;

export async function signIn(_: State, form: FormData): Promise<State> {
  const lang = toLang(field(form, "lang"));
  const email = field(form, "email").trim().toLowerCase().slice(0, 254);
  const password = field(form, "password");
  if (!email || !password || password.length > MAX_PASSWORD) return { error: "failed" };

  try {
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    const attempt = await store().startAttempt(email, ip, new Date(Date.now() - WINDOW_MS));
    if (attempt.fromIp > 5 || attempt.total > 50) return { error: "failed" };

    const user = await store().findByEmail(email);
    // An unknown email still costs a hash, so timing does not reveal who exists.
    const ok = user ? await verifyPassword(password, user.passwordHash) : (await hashPassword(password), false);
    if (!user || !ok || !user.active) return { error: "failed" };

    await store().markSuccess(attempt.id);
    await createSession(user.id);
  } catch (err) {
    console.error("[Sign in]", err instanceof Error ? err.message : err);
    return { error: "server" };
  }
  redirect(localize(lang, "/account"));
}

export async function signOut(form: FormData) {
  await destroySession();
  redirect(localize(toLang(field(form, "lang")), "/login"));
}

export async function changePassword(_: State, form: FormData): Promise<State> {
  const user = await getCurrentUser();
  if (!user) return { error: "denied" };
  const next = field(form, "password");
  const current = field(form, "current");
  if (!goodPassword(next)) return { error: "password" };
  if (next === current) return { error: "same" };

  const full = await store().findById(user.id);
  if (!full || current.length > MAX_PASSWORD || !(await verifyPassword(current, full.passwordHash))) return { error: "current" };

  await store().setPassword(user.id, await hashPassword(next), false);
  // Signs out every other device, then signs this one back in.
  await store().deleteSessions(user.id);
  await createSession(user.id);
  refresh();
  return { ok: true };
}

/** The signed-in user, if they are allowed to manage others at all. */
async function manager() {
  const user = await getCurrentUser();
  return user && !user.mustChangePassword && MANAGES[user.role].length ? user : null;
}

export async function createUser(_: State, form: FormData): Promise<State> {
  const actor = await manager();
  const role = field(form, "role");
  if (!actor || !isRole(role) || !canManage(actor.role, role)) return { error: "denied" };

  const name = field(form, "name").trim().slice(0, 100);
  const email = field(form, "email").trim().toLowerCase().slice(0, 254);
  const password = field(form, "password");
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "invalid" };
  if (!goodPassword(password)) return { error: "password" };

  const created = await store().createUser({ name, email, role, passwordHash: await hashPassword(password), createdBy: actor.id });
  if (!created) return { error: "exists" };
  refresh();
  return { ok: true };
}

/** The account named in the form, if the signed-in user may change it. */
async function target(form: FormData) {
  const actor = await manager();
  const id = field(form, "id");
  if (!actor || !/^[0-9a-f-]{36}$/i.test(id) || id === actor.id) return null;
  const user = await store().findById(id);
  return user && canManage(actor.role, user.role) ? user : null;
}

export async function setActive(_: State, form: FormData): Promise<State> {
  const user = await target(form);
  if (!user) return { error: "denied" };
  const active = field(form, "active") === "true";
  await store().setActive(user.id, active);
  if (!active) await store().deleteSessions(user.id);
  refresh();
  return { ok: true };
}

export async function resetPassword(_: State, form: FormData): Promise<State> {
  const user = await target(form);
  if (!user) return { error: "denied" };
  const password = field(form, "password");
  if (!goodPassword(password)) return { error: "password" };
  await store().setPassword(user.id, await hashPassword(password), true);
  await store().deleteSessions(user.id);
  refresh();
  return { ok: true };
}
