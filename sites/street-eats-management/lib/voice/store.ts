// The record of every voice command. Only words are kept, never the recording.
import "server-only";
import { query } from "../auth/store-postgres";

export type Status = "analyzed" | "confirmed" | "cancelled" | "denied" | "failed";
export type Command = {
  id: string;
  userId: string;
  branch: string | null;
  language: string;
  heardAs: string;
  transcript: string;
  action: string;
  understood: unknown;
  status: Status;
  analyses: number;
  resultKind: string | null;
  resultId: string | null;
};

const COLUMNS = `id, user_id as "userId", branch, language, heard_as as "heardAs", transcript, action, understood, status, analyses, result_kind as "resultKind", result_id as "resultId"`;

export const voiceStore = {
  /** Commands this person started in the last hour. */
  async recentCount(userId: string) {
    const r = await query<{ n: number }>(`select count(*)::int as n from voice_commands where user_id = $1 and created_at > now() - interval '1 hour'`, [userId]);
    return r.rows[0].n;
  },
  async start(userId: string, transcript: string, heardAs: string, language: string) {
    const r = await query<{ id: string }>(`insert into voice_commands (user_id, transcript, heard_as, language) values ($1, $2, $3, $4) returning id`, [userId, transcript, heardAs, language]);
    return r.rows[0].id;
  },
  /** Only the person who spoke may see or change their command. */
  async get(id: string, userId: string) {
    const r = await query<Command>(`select ${COLUMNS} from voice_commands where id = $1 and user_id = $2`, [id, userId]);
    return r.rows[0] ?? null;
  },
  async analyzed(id: string, userId: string, v: { transcript: string; language: string; action: string; branch: string | null; understood: unknown; status: "analyzed" | "denied" }) {
    await query(
      `update voice_commands set transcript = $3, language = $4, action = $5, branch = $6, understood = $7, status = $8, analyses = analyses + 1
       where id = $1 and user_id = $2 and status in ('analyzed', 'denied', 'failed')`,
      [id, userId, v.transcript, v.language, v.action, v.branch, JSON.stringify(v.understood), v.status],
    );
  },
  /** First one wins: only a command still waiting can be confirmed or cancelled. */
  async finish(id: string, userId: string, to: "confirmed" | "cancelled" | "failed" | "denied", v: { confirmed?: unknown; resultKind?: string; resultId?: string; error?: string } = {}) {
    const r = await query(
      `update voice_commands set status = $3, confirmed = $4, result_kind = $5, result_id = $6, error = $7, finished_at = now()
       where id = $1 and user_id = $2 and status in ('analyzed', 'failed', 'denied')`,
      [id, userId, to, v.confirmed === undefined ? null : JSON.stringify(v.confirmed), v.resultKind ?? null, v.resultId ?? null, v.error ?? null],
    );
    return r.rowCount === 1;
  },
  async createdExpense(token: string, userId: string) {
    return (await query<{ id: string }>(`select id::text from expenses where token = $1 and created_by = $2`, [token, userId])).rows[0]?.id ?? null;
  },
  async createdPurchase(token: string, userId: string) {
    return (await query<{ id: string }>(`select id::text from purchases where token = $1 and created_by = $2`, [token, userId])).rows[0]?.id ?? null;
  },
};
