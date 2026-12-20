// Database access for meetings. It does not check permissions: callers do.
import "server-only";
import { query } from "@/lib/auth/store-postgres";
import { seal, unseal } from "./secret";
import type { Meeting } from "./shared";

export type Fields = { title: string; description: string; startsAt: string; duration: number };

const COLUMNS = `m.id, m.zoom_meeting_id as "zoomId", m.title, m.description, m.starts_at as "startsAt",
  m.duration_minutes as duration, m.cancelled_at is not null as cancelled`;

type Row = Omit<Meeting, "startsAt"> & { startsAt: Date };
const toMeeting = (row: Row): Meeting => ({ ...row, startsAt: row.startsAt.toISOString() });

export const isId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export async function findMeeting(id: string): Promise<Meeting | null> {
  if (!isId(id)) return null;
  const r = await query<Row>(`select ${COLUMNS} from meetings m where m.id = $1 and m.zoom_meeting_id is not null`, [id]);
  return r.rows[0] ? toMeeting(r.rows[0]) : null;
}

/** Newest first. */
export async function allMeetings() {
  const r = await query<Row>(`select ${COLUMNS} from meetings m where m.zoom_meeting_id is not null order by m.starts_at desc limit 200`);
  return r.rows.map(toMeeting);
}

/** Only the meetings this person was added to. */
export async function meetingsFor(userId: string) {
  const r = await query<Row>(
    `select ${COLUMNS} from meetings m join meeting_members mm on mm.meeting_id = m.id
     where mm.user_id = $1 and m.zoom_meeting_id is not null order by m.starts_at desc limit 200`,
    [userId],
  );
  return r.rows.map(toMeeting);
}

/** Holds a place before Zoom is called. False if this form was already sent. */
export async function reserveMeeting(id: string, f: Fields, passcode: string, hash: string, userId: string) {
  const r = await query(
    `insert into meetings (id, title, description, starts_at, duration_minutes, passcode_hash, passcode_sealed, created_by)
     values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict (id) do nothing`,
    [id, f.title, f.description, f.startsAt, f.duration, hash, seal(passcode, `${id}:${hash}`), userId],
  );
  return r.rowCount === 1;
}

export async function setZoomId(id: string, zoomId: string) {
  await query(`update meetings set zoom_meeting_id = $2 where id = $1`, [id, zoomId]);
}

/** Removes a place held for a meeting Zoom did not create. */
export async function releaseMeeting(id: string) {
  await query(`delete from meetings where id = $1 and zoom_meeting_id is null`, [id]);
}

export async function updateMeeting(id: string, f: Fields) {
  await query(
    `update meetings set title = $2, description = $3, starts_at = $4, duration_minutes = $5, updated_at = now() where id = $1`,
    [id, f.title, f.description, f.startsAt, f.duration],
  );
}

export async function markCancelled(id: string) {
  await query(`update meetings set cancelled_at = now(), updated_at = now() where id = $1`, [id]);
}

/** Another meeting at the same time: the one Zoom host cannot run both. */
export async function overlaps(id: string, f: Fields) {
  const r = await query(
    `select 1 from meetings where id <> $1 and cancelled_at is null and zoom_meeting_id is not null
     and starts_at < $2::timestamptz + make_interval(mins => $3)
     and starts_at + make_interval(mins => duration_minutes) > $2::timestamptz limit 1`,
    [id, f.startsAt, f.duration],
  );
  return r.rowCount === 1;
}

export async function savePasscode(id: string, passcode: string, hash: string) {
  await query(`update meetings set passcode_hash = $2, passcode_sealed = $3, updated_at = now() where id = $1`, [
    id,
    hash,
    seal(passcode, `${id}:${hash}`),
  ]);
}

/** Passcodes by meeting id, for admins and the master only: callers check that. */
export async function readPasscodes(ids: string[]) {
  const r = await query<{ id: string; hash: string; sealed: string | null }>(
    `select id, passcode_hash as hash, passcode_sealed as sealed from meetings where id = any($1::uuid[])`,
    [ids],
  );
  return new Map(r.rows.map((row) => [row.id, unseal(row.sealed, `${row.id}:${row.hash}`)]));
}

export async function passcodeHash(id: string) {
  const r = await query<{ hash: string }>(`select passcode_hash as hash from meetings where id = $1`, [id]);
  return r.rows[0]?.hash ?? "";
}

export async function memberIds(meetingId: string) {
  const r = await query<{ id: string }>(`select user_id as id from meeting_members where meeting_id = $1`, [meetingId]);
  return r.rows.map((row) => row.id);
}

/** Makes the member list exactly `userIds`, keeping only real user and member accounts. */
export async function setMembers(meetingId: string, userIds: string[]) {
  await query(`delete from meeting_members where meeting_id = $1 and not (user_id = any($2::uuid[]))`, [meetingId, userIds]);
  await query(
    `insert into meeting_members (meeting_id, user_id)
     select $1, id from users where id = any($2::uuid[]) and role in ('user', 'member') on conflict do nothing`,
    [meetingId, userIds],
  );
}

export async function startAttempt(meetingId: string, name: string, ip: string, since: Date) {
  const inserted = await query<{ id: string }>(
    `insert into meeting_join_attempts (meeting_id, name, ip) values ($1, $2, $3) returning id`,
    [meetingId, name, ip],
  );
  const counts = await query<{ fromIp: number; total: number }>(
    `select count(*) filter (where ip = $2)::int as "fromIp", count(*)::int as total
     from meeting_join_attempts where meeting_id = $1 and not success and at > $3`,
    [meetingId, ip, since],
  );
  return { id: inserted.rows[0].id, ...counts.rows[0] };
}

/** The passcode was right, whether or not the meeting had started. */
export async function markAttempt(attemptId: string) {
  await query(`update meeting_join_attempts set success = true where id = $1`, [attemptId]);
}

export async function recentAttempts(meetingId: string) {
  const r = await query<{ name: string; success: boolean; at: Date }>(
    `select name, success, at from meeting_join_attempts where meeting_id = $1 order by at desc limit 30`,
    [meetingId],
  );
  return r.rows.map((row) => ({ ...row, at: row.at.toISOString() }));
}
