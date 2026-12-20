import "server-only";
import { query } from "../auth/store-postgres";
import type { Chore, Note, Plan, StarAward, StarGoal } from "./rules";

// Dates travel as text so no time zone can shift them. The page is given a
// couple of days either side of the server's date and picks the viewer's "today".
const PLAN = `p.id, p.title, to_char(p.plan_date, 'YYYY-MM-DD') as date, to_char(p.plan_time, 'HH24:MI') as time, p.everyone, p.done,
  p.created_by as "createdBy",
  array(select pp.user_id::text from plan_people pp join users u on u.id = pp.user_id and u.active where pp.plan_id = p.id) as people`;

const CHORE = `c.id, c.title, c.user_id as "userId", to_char(c.chore_date, 'YYYY-MM-DD') as date, c.daily, c.created_by as "createdBy",
  array(select to_char(d.done_date, 'YYYY-MM-DD') from chore_done d where d.chore_id = c.id and d.done_date >= current_date - 2) as "doneDates"`;

export async function loadPlans() {
  const r = await query<Plan>(`select ${PLAN} from plans p where p.plan_date >= current_date - 2 order by p.plan_date, p.plan_time, p.created_at limit 300`);
  return r.rows;
}

/** Chores of people whose sign-in is off are kept but not shown. */
export async function loadChores() {
  const r = await query<Chore>(
    `select ${CHORE} from chores c join users u on u.id = c.user_id and u.active
     where c.daily or c.chore_date >= current_date - 2 order by c.created_at limit 300`,
  );
  return r.rows;
}

export async function findPlan(id: string) {
  const r = await query<Plan>(`select ${PLAN} from plans p where p.id = $1`, [id]);
  return r.rows[0] ?? null;
}

export async function findChore(id: string) {
  const r = await query<Chore>(`select ${CHORE} from chores c where c.id = $1`, [id]);
  return r.rows[0] ?? null;
}

export async function insertPlan(p: { title: string; date: string; time: string; everyone: boolean; people: string[]; createdBy: string }) {
  await query(
    `with added as (
       insert into plans (title, plan_date, plan_time, everyone, created_by) values ($1, $2, $3, $4, $5) returning id
     )
     insert into plan_people (plan_id, user_id) select added.id, person from added, unnest($6::uuid[]) as person`,
    [p.title, p.date, p.time, p.everyone, p.createdBy, p.people],
  );
}

export async function insertChore(c: { title: string; userId: string; date: string; daily: boolean; createdBy: string }) {
  await query(`insert into chores (title, user_id, chore_date, daily, created_by) values ($1, $2, $3, $4, $5)`, [
    c.title,
    c.userId,
    c.date,
    c.daily,
    c.createdBy,
  ]);
}

export async function setPlanDone(id: string, done: boolean) {
  await query(`update plans set done = $2 where id = $1`, [id, done]);
}

export async function setChoreDone(id: string, date: string, done: boolean, by: string) {
  if (done) await query(`insert into chore_done (chore_id, done_date, marked_by) values ($1, $2, $3) on conflict do nothing`, [id, date, by]);
  else await query(`delete from chore_done where chore_id = $1 and done_date = $2`, [id, date]);
}

export async function deletePlan(id: string) {
  await query(`delete from plans where id = $1`, [id]);
}

export async function deleteChore(id: string) {
  await query(`delete from chores where id = $1`, [id]);
}

/** Enough to cover the current week in any time zone. */
export async function loadStars() {
  const r = await query<StarAward>(
    `select id, child_id as "childId", stars, note, to_char(awarded_on, 'YYYY-MM-DD') as date
     from star_awards where awarded_on >= current_date - 9 order by created_at desc limit 300`,
  );
  return r.rows;
}

export async function loadStarGoal(): Promise<StarGoal> {
  const r = await query<StarGoal>(`select stars, reward from star_goal`);
  return r.rows[0] ?? { stars: 15, reward: "Saturday zoo trip" };
}

export async function insertStars(a: { childId: string; stars: number; note: string; date: string; givenBy: string }) {
  await query(`insert into star_awards (child_id, stars, note, awarded_on, given_by) values ($1, $2, $3, $4, $5)`, [
    a.childId,
    a.stars,
    a.note,
    a.date,
    a.givenBy,
  ]);
}

export async function deleteStars(id: string) {
  await query(`delete from star_awards where id = $1`, [id]);
}

export async function saveStarGoal(goal: StarGoal, by: string) {
  await query(
    `insert into star_goal (stars, reward, updated_by) values ($1, $2, $3)
     on conflict (only_row) do update set stars = excluded.stars, reward = excluded.reward, updated_by = excluded.updated_by, updated_at = now()`,
    [goal.stars, goal.reward, by],
  );
}

const NOTE = `n.id, n.text, n.user_id as "createdBy"`;

/** The last seven days, newest first, from people whose sign-in is on. */
export async function loadNotes() {
  const r = await query<Note>(
    `select ${NOTE} from notes n join users u on u.id = n.user_id and u.active
     where n.created_at > now() - interval '7 days' order by n.created_at desc limit 30`,
  );
  return r.rows;
}

export async function findNote(id: string) {
  const r = await query<Note>(`select ${NOTE} from notes n where n.id = $1`, [id]);
  return r.rows[0] ?? null;
}

export async function insertNote(text: string, userId: string) {
  await query(`insert into notes (text, user_id) values ($1, $2)`, [text, userId]);
}

export async function deleteNote(id: string) {
  await query(`delete from notes where id = $1`, [id]);
}
