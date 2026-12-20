import "server-only";
import { query, transaction } from "../auth/store-postgres";
import type { Branch, BranchStore, BranchUse } from "./store";

const isDuplicate = (err: unknown) => (err as { code?: string }).code === "23505";

export const postgresBranchStore: BranchStore = {
  async list() {
    const r = await query<Branch>(`select id, name, active from branches order by created_at, name`);
    return r.rows;
  },
  async listWithUse() {
    const r = await query<BranchUse>(
      `select b.id, b.name, b.active,
         (select count(*) from users u where u.branch = b.id and u.active)::int as users,
         (select count(*) from stock_items i where i.branch = b.id and i.active)::int as stock,
         (select count(*) from products p where p.branch = b.id and p.active)::int as products
       from branches b order by b.created_at, b.name`,
    );
    return r.rows;
  },
  async add(name, userId) {
    try {
      await query(`insert into branches (name, created_by) values ($1, $2)`, [name, userId]);
      return "saved";
    } catch (err) {
      if (isDuplicate(err)) return "duplicate";
      throw err;
    }
  },
  async rename(id, name) {
    try {
      const r = await query(`update branches set name = $2 where id = $1`, [id, name]);
      return r.rowCount ? "saved" : "missing";
    } catch (err) {
      if (isDuplicate(err)) return "duplicate";
      throw err;
    }
  },
  setActive(id, active) {
    return transaction(async (q) => {
      // Locked together, so two people cannot close the last two at once.
      const all = await q<Branch>(`select id, name, active from branches order by id for update`);
      const branch = all.rows.find((b) => b.id === id);
      if (!branch) return "missing";
      if (!active && !all.rows.some((b) => b.active && b.id !== id)) return "last";
      await q(`update branches set active = $2 where id = $1`, [id, active]);
      return "saved";
    });
  },
};
