"use server";

// Every action checks the signed-in user itself: hiding a button is not enough,
// because an action can be called directly.

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { hashPassword, MAX_PASSWORD, MIN_PASSWORD, verifyPassword } from "./password.mjs";
import { canManageFamily, isMemberRole } from "./roles";
import { createSession, destroySession, getCurrentUser } from "./session";
import { store } from "./store";

export type State = { error?: string; ok?: boolean };

const WINDOW_MS = 15 * 60 * 1000;
const field = (form: FormData, name: string) => String(form.get(name) ?? "");
const goodPassword = (p: string) => p.length >= MIN_PASSWORD && p.length <= MAX_PASSWORD;

const DENIED = "You are not allowed to do that.";
const SHORT = `The password must be at least ${MIN_PASSWORD} characters.`;
const SERVER = "Something went wrong. Please try again.";

export async function signIn(_: State, form: FormData): Promise<State> {
  const failed = { error: "That username and password did not work." };
  const username = field(form, "username").trim().toLowerCase().slice(0, 30);
  const password = field(form, "password");
  if (!username || !password || password.length > MAX_PASSWORD) return failed;

  try {
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    const attempt = await store().startAttempt(username, ip, new Date(Date.now() - WINDOW_MS));
    if (attempt.fromIp > 5 || attempt.total > 50) return { error: "Too many tries. Wait 15 minutes and try again." };

    const user = await store().findByUsername(username);
    // An unknown username still costs a hash, so timing does not reveal who exists.
    const ok = user ? await verifyPassword(password, user.passwordHash) : (await hashPassword(password), false);
    if (!user || !ok || !user.active) return failed;

    await store().markSuccess(attempt.id);
    await createSession(user.id);
  } catch (err) {
    console.error("[Sign in]", err instanceof Error ? err.message : err);
    return { error: SERVER };
  }
  redirect("/");
}

export async function signOut() {
  await destroySession();
  redirect("/login");
}

export async function changePassword(_: State, form: FormData): Promise<State> {
  const user = await getCurrentUser();
  if (!user) return { error: DENIED };
  const next = field(form, "password");
  const current = field(form, "current");
  if (!goodPassword(next)) return { error: SHORT };
  if (next === current) return { error: "Choose a password different from the current one." };

  const full = await store().findById(user.id);
  if (!full || current.length > MAX_PASSWORD || !(await verifyPassword(current, full.passwordHash)))
    return { error: "The current password is not right." };

  await store().setPassword(user.id, await hashPassword(next), false);
  // Signs out every other device, then signs this one back in.
  await store().deleteSessions(user.id);
  await createSession(user.id);
  if (user.mustChangePassword) redirect("/");
  refresh();
  return { ok: true };
}

/** The signed-in head of household, or null. */
async function head() {
  const user = await getCurrentUser();
  return user && !user.mustChangePassword && canManageFamily(user.role) ? user : null;
}

export async function addMember(_: State, form: FormData): Promise<State> {
  const actor = await head();
  const role = field(form, "role");
  if (!actor || !isMemberRole(role)) return { error: DENIED };

  const name = field(form, "name").trim().slice(0, 40);
  const username = field(form, "username").trim().toLowerCase();
  const password = field(form, "password");
  if (!name) return { error: "Enter a name." };
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) return { error: "The username needs 3 to 30 letters, numbers, dots or dashes." };
  if (!goodPassword(password)) return { error: SHORT };

  const created = await store().createUser({ name, username, role, passwordHash: await hashPassword(password), createdBy: actor.id });
  if (!created) return { error: "That username is already used." };
  refresh();
  return { ok: true };
}

/** The family member named in the form, if the signed-in user may change them. */
async function member(form: FormData) {
  const id = field(form, "id");
  if (!(await head()) || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const user = await store().findById(id);
  return user && isMemberRole(user.role) ? user : null;
}

export async function updateMember(_: State, form: FormData): Promise<State> {
  const user = await member(form);
  const role = field(form, "role");
  if (!user || !isMemberRole(role)) return { error: DENIED };
  const name = field(form, "name").trim().slice(0, 40);
  if (!name) return { error: "Enter a name." };
  await store().updateMember(user.id, name, role);
  if (role !== user.role) await store().deleteSessions(user.id);
  refresh();
  return { ok: true };
}

export async function setActive(_: State, form: FormData): Promise<State> {
  const user = await member(form);
  if (!user) return { error: DENIED };
  const active = field(form, "active") === "true";
  await store().setActive(user.id, active);
  if (!active) await store().deleteSessions(user.id);
  refresh();
  return { ok: true };
}

export async function resetPassword(_: State, form: FormData): Promise<State> {
  const user = await member(form);
  if (!user) return { error: DENIED };
  const password = field(form, "password");
  if (!goodPassword(password)) return { error: SHORT };
  await store().setPassword(user.id, await hashPassword(password), true);
  await store().deleteSessions(user.id);
  refresh();
  return { ok: true };
}
