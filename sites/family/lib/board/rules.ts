// Who may do what with plans and chores, in one place. The server checks these;
// the page uses the same ones to decide which controls to show.

import type { Role } from "../auth/roles";

export type Actor = { id: string; role: Role };
export type Plan = {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  everyone: boolean;
  people: string[];
  done: boolean;
  createdBy: string;
};
export type Chore = {
  id: string;
  title: string;
  userId: string;
  date: string;
  daily: boolean;
  doneDates: string[];
  createdBy: string;
};

/** Adults and the head of household may add and tick for anyone; children only for themselves. */
export const canActForOthers = (actor: Actor) => actor.role !== "child";
export const canTickChore = (actor: Actor, chore: Pick<Chore, "userId">) => canActForOthers(actor) || chore.userId === actor.id;
export const canTickPlan = (actor: Actor, plan: Pick<Plan, "everyone" | "people">) =>
  canActForOthers(actor) || plan.everyone || plan.people.includes(actor.id);
export type Note = { id: string; text: string; createdBy: string };
export type StarAward = { id: string; childId: string; stars: number; note: string; date: string };
export type StarGoal = { stars: number; reward: string };

/** Parents (adults and the head of household) give stars, take them back and set the reward. */
export const canGiveStars = (actor: Actor) => actor.role !== "child";
/** You may remove what you added; the head of household may remove anything. */
export const canRemove = (actor: Actor, item: { createdBy: string }) => actor.role === "head" || item.createdBy === actor.id;
