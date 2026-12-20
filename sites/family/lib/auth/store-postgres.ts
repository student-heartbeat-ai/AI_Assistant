import "server-only";
import { Pool } from "pg";
import { connectionString } from "./connection.mjs";
import type { Store, User, UserWithPassword } from "./store";

// Reused across requests and dev reloads; kept small for serverless hosting.
const globals = globalThis as unknown as { authPool?: Pool };

export function query<T extends object = Record<string, unknown>>(text: string, values: unknown[] = []) {
  if (!globals.authPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not configured");
    globals.authPool = new Pool({ connectionString: connectionString(url), max: 3, idleTimeoutMillis: 10_000 });
    globals.authPool.on("error", (err) => console.error("[Database]", err.message));
  }
  return globals.authPool.query<T>(text, values);
}

const COLUMNS = `u.id, u.username, u.name, u.role, u.active, u.must_change_password as "mustChangePassword"`;

export const postgresStore: Store = {
  async findByUsername(username) {
    const r = await query<UserWithPassword>(`select ${COLUMNS}, u.password_hash as "passwordHash" from users u where u.username = $1`, [username]);
    return r.rows[0] ?? null;
  },
  async findById(id) {
    const r = await query<UserWithPassword>(`select ${COLUMNS}, u.password_hash as "passwordHash" from users u where u.id = $1`, [id]);
    return r.rows[0] ?? null;
  },
  async listUsers() {
    const r = await query<User>(`select ${COLUMNS} from users u order by u.created_at`);
    return r.rows;
  },
  async createUser(u) {
    const r = await query(
      `insert into users (username, name, role, password_hash, created_by) values ($1, $2, $3, $4, $5) on conflict (username) do nothing`,
      [u.username, u.name, u.role, u.passwordHash, u.createdBy],
    );
    return r.rowCount === 1;
  },
  async updateMember(id, name, role) {
    await query(`update users set name = $2, role = $3 where id = $1`, [id, name, role]);
  },
  async setActive(id, active) {
    await query(`update users set active = $2 where id = $1`, [id, active]);
  },
  async setPassword(id, passwordHash, mustChange) {
    await query(`update users set password_hash = $2, must_change_password = $3 where id = $1`, [id, passwordHash, mustChange]);
  },
  async createSession(tokenHash, userId, expires) {
    await query(`delete from sessions where expires_at < now()`);
    await query(`insert into sessions (token_hash, user_id, expires_at) values ($1, $2, $3)`, [tokenHash, userId, expires]);
  },
  async findBySession(tokenHash) {
    const r = await query<User>(
      `select ${COLUMNS} from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now() and u.active`,
      [tokenHash],
    );
    return r.rows[0] ?? null;
  },
  async deleteSession(tokenHash) {
    await query(`delete from sessions where token_hash = $1`, [tokenHash]);
  },
  async deleteSessions(userId) {
    await query(`delete from sessions where user_id = $1`, [userId]);
  },
  async startAttempt(username, ip, since) {
    await query(`delete from login_attempts where at < now() - interval '1 day'`);
    const inserted = await query<{ id: string }>(`insert into login_attempts (username, ip) values ($1, $2) returning id`, [username, ip]);
    const counts = await query<{ fromIp: number; total: number }>(
      `select count(*) filter (where ip = $2)::int as "fromIp", count(*)::int as total
       from login_attempts where username = $1 and not success and at > $3`,
      [username, ip, since],
    );
    return { id: inserted.rows[0].id, ...counts.rows[0] };
  },
  async markSuccess(attemptId) {
    await query(`update login_attempts set success = true where id = $1`, [attemptId]);
  },
};
