"use server";

// Every action checks the signed-in user and the record itself: an id or a name
// sent by the browser proves nothing.

import { refresh } from "next/cache";
import type { State } from "../auth/actions";
import { getCurrentUser } from "../auth/session";
import { store as users } from "../auth/store";
import { canActForOthers, canGiveStars, canRemove, canTickChore, canTickPlan } from "./rules";
import * as board from "./store";

const field = (form: FormData, name: string) => String(form.get(name) ?? "");
const isId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const daysFromNow = (d: string) => (Date.parse(d) - Date.parse(new Date().toISOString().slice(0, 10))) / 86_400_000;
/** The viewer's "today" can differ from the server's by at most a day. */
const isToday = (d: string) => isDate(d) && Math.abs(daysFromNow(d)) <= 1;

const DENIED = "You are not allowed to do that.";
const SERVER = "That could not be saved. Please try again.";

async function member() {
  const user = await getCurrentUser();
  return user && !user.mustChangePassword ? user : null;
}

/** Runs a change, then redraws the page. */
async function save(change: () => Promise<void>): Promise<State> {
  try {
    await change();
  } catch (err) {
    console.error("[Board]", err instanceof Error ? err.message : err);
    return { error: SERVER };
  }
  refresh();
  return { ok: true };
}

export async function addPlan(_: State, form: FormData): Promise<State> {
  const user = await member();
  if (!user) return { error: DENIED };

  const title = field(form, "title").trim().slice(0, 80);
  const date = field(form, "date");
  const time = field(form, "time");
  if (!title) return { error: "Enter what the plan is." };
  if (!isDate(date) || daysFromNow(date) < -1 || daysFromNow(date) > 730) return { error: "Choose a date from today onwards." };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { error: "Choose a time." };

  const everyone = field(form, "everyone") === "on";
  let people = everyone ? [] : [...new Set(form.getAll("people").map(String))];
  if (!canActForOthers(user)) {
    if (everyone || people.some((id) => id !== user.id)) return { error: DENIED };
    people = [user.id];
  }
  if (!everyone && people.length === 0) return { error: "Choose who the plan is for." };
  const active = new Set((await users().listUsers()).filter((u) => u.active).map((u) => u.id));
  if (people.some((id) => !active.has(id))) return { error: DENIED };

  return save(() => board.insertPlan({ title, date, time, everyone, people, createdBy: user.id }));
}

export async function addChore(_: State, form: FormData): Promise<State> {
  const user = await member();
  if (!user) return { error: DENIED };

  const title = field(form, "title").trim().slice(0, 80);
  const date = field(form, "date");
  const userId = field(form, "userId") || user.id;
  if (!title) return { error: "Enter what the chore is." };
  if (!isToday(date)) return { error: SERVER };
  if (userId !== user.id && !canActForOthers(user)) return { error: DENIED };
  if (!(await users().listUsers()).some((u) => u.id === userId && u.active)) return { error: DENIED };

  return save(() => board.insertChore({ title, userId, date, daily: field(form, "daily") === "true", createdBy: user.id }));
}

export async function tickChore(id: string, date: string, done: boolean): Promise<State> {
  const user = await member();
  const chore = user && isId(id) ? await board.findChore(id) : null;
  if (!user || !chore || !canTickChore(user, chore) || !isToday(date) || (!chore.daily && chore.date !== date)) return { error: DENIED };
  return save(() => board.setChoreDone(id, date, done === true, user.id));
}

export async function tickPlan(id: string, done: boolean): Promise<State> {
  const user = await member();
  const plan = user && isId(id) ? await board.findPlan(id) : null;
  if (!user || !plan || !canTickPlan(user, plan)) return { error: DENIED };
  return save(() => board.setPlanDone(id, done === true));
}

export async function removePlan(id: string): Promise<State> {
  const user = await member();
  const plan = user && isId(id) ? await board.findPlan(id) : null;
  if (!user || !plan || !canRemove(user, plan)) return { error: DENIED };
  return save(() => board.deletePlan(id));
}

export async function removeChore(id: string): Promise<State> {
  const user = await member();
  const chore = user && isId(id) ? await board.findChore(id) : null;
  if (!user || !chore || !canRemove(user, chore)) return { error: DENIED };
  return save(() => board.deleteChore(id));
}

export async function giveStars(_: State, form: FormData): Promise<State> {
  const user = await member();
  if (!user || !canGiveStars(user)) return { error: DENIED };

  const childId = field(form, "childId");
  const stars = Number(field(form, "stars"));
  const date = field(form, "date");
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { error: "Choose 1 to 5 stars." };
  if (!isToday(date)) return { error: SERVER };
  if (!(await users().listUsers()).some((u) => u.id === childId && u.active && u.role === "child")) return { error: DENIED };

  const note = field(form, "note").trim().slice(0, 80);
  return save(() => board.insertStars({ childId, stars, note, date, givenBy: user.id }));
}

export async function removeStars(id: string): Promise<State> {
  const user = await member();
  if (!user || !canGiveStars(user) || !isId(id)) return { error: DENIED };
  return save(() => board.deleteStars(id));
}

export async function setStarGoal(_: State, form: FormData): Promise<State> {
  const user = await member();
  if (!user || !canGiveStars(user)) return { error: DENIED };

  const stars = Number(field(form, "stars"));
  const reward = field(form, "reward").trim().slice(0, 60);
  if (!Number.isInteger(stars) || stars < 1 || stars > 200) return { error: "Stars needed must be between 1 and 200." };
  if (!reward) return { error: "Enter the reward." };
  return save(() => board.saveStarGoal({ stars, reward }, user.id));
}

export async function postNote(_: State, form: FormData): Promise<State> {
  const user = await member();
  if (!user) return { error: DENIED };
  // Line breaks arrive as two characters; count each as one, as the text box does.
  const text = field(form, "text").replace(/\r\n/g, "\n").trim().slice(0, 200);
  if (!text) return { error: "Write something first." };
  return save(() => board.insertNote(text, user.id));
}

export async function removeNote(id: string): Promise<State> {
  const user = await member();
  const note = user && isId(id) ? await board.findNote(id) : null;
  if (!user || !note || !canRemove(user, note)) return { error: DENIED };
  return save(() => board.deleteNote(id));
}
