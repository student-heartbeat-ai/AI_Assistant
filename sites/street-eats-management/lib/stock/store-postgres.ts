import "server-only";
import { query } from "../auth/store-postgres";
import type { Movement, StockItem, StockStore } from "./store";

// $1 says whether costs may be read, so they never leave the database otherwise.
const COLUMNS = `i.id, i.branch, i.name, i.category, i.unit, i.quantity::float8 as quantity,
  i.reorder_level::float8 as "reorderLevel", case when $1::boolean then i.unit_cost::float8 end as "unitCost", i.active,
  (select b.name from branches b where b.id = i.branch) as "branchName"`;

/** The name index refuses a second active item of the same name in a branch. */
const isDuplicate = (err: unknown) => (err as { code?: string }).code === "23505";

export const postgresStockStore: StockStore = {
  async listItems(branches, { costs, removed = false }) {
    const r = await query<StockItem>(
      `select ${COLUMNS} from stock_items i where i.branch = any($2) and i.active = $3 order by i.category, lower(i.name), i.branch`,
      [costs, branches, !removed],
    );
    return r.rows;
  },
  async getItem(id, branches, { costs }) {
    const r = await query<StockItem>(`select ${COLUMNS} from stock_items i where i.id = $2 and i.branch = any($3)`, [costs, id, branches]);
    return r.rows[0] ?? null;
  },
  async lowItems(branches) {
    const r = await query<StockItem>(
      `select ${COLUMNS} from stock_items i where i.branch = any($2) and i.active and i.quantity <= i.reorder_level
       order by i.quantity > 0, i.quantity / nullif(i.reorder_level, 0), lower(i.name)`,
      [false, branches],
    );
    return r.rows;
  },
  async history(itemId, limit) {
    const r = await query<Movement>(
      `select m.id, m.kind, m.change::float8 as change, m.quantity_after::float8 as "quantityAfter", m.unit, m.note, m.at, u.name as who, m.sale_id is not null as "fromSale",
         m.purchase_id is not null as "fromPurchase", m.order_id is not null as "fromOrder"
       from stock_movements m join users u on u.id = m.user_id where m.item_id = $1 order by m.id desc limit $2`,
      [itemId, limit],
    );
    return r.rows;
  },
  async addItem(item) {
    try {
      // One statement, so the item and its first history entry are saved together.
      const r = await query<{ id: string }>(
        `with added as (
           insert into stock_items (branch, name, category, unit, quantity, reorder_level, unit_cost, created_by)
           values ($1, $2, $3, $4, $5, $6, $7, $8) returning id, quantity, unit
         )
         insert into stock_movements (item_id, kind, change, quantity_after, unit, user_id)
         select id, 'opening', quantity, quantity, unit, $8 from added returning item_id as id`,
        [item.branch, item.name, item.category, item.unit, item.quantity, item.reorderLevel, item.unitCost, item.userId],
      );
      return r.rows[0].id;
    } catch (err) {
      if (isDuplicate(err)) return null;
      throw err;
    }
  },
  async record({ id, branches, kind, amount, note, userId }) {
    // A count replaces the figure, so the old one is locked and read first.
    // The others add or take away in the update itself, which refuses to go
    // below zero even when two people record at the same moment.
    const update =
      kind === "count"
        ? `old as (select id, quantity from stock_items where id = $1 and branch = any($2) and active for update),
           changed as (
             update stock_items i set quantity = $3::numeric from old where i.id = old.id
             returning i.id, i.quantity, i.unit, i.unit_cost, i.quantity - old.quantity as change
           )`
        : `changed as (
             update stock_items set quantity = quantity + $3::numeric
             where id = $1 and branch = any($2) and active and quantity + $3::numeric >= 0
             returning id, quantity, unit, unit_cost, $3::numeric as change
           )`;
    const r = await query<{ quantity: number; unit: string }>(
      `with ${update}
       insert into stock_movements (item_id, kind, change, quantity_after, unit, note, user_id, unit_cost)
       select id, $4, change, quantity, unit, $5, $6, unit_cost from changed
       returning quantity_after::float8 as quantity, unit`,
      [id, branches, kind === "used" || kind === "wasted" ? -amount : amount, kind, note, userId],
    );
    return r.rows[0] ?? null;
  },
  async updateItem(id, branches, d, note, userId) {
    const keepCost = d.unitCost === undefined;
    try {
      const r = await query(
        `with changed as (
           update stock_items set name = $3, category = $4, unit = $5, reorder_level = $6,
             unit_cost = case when $7::boolean then unit_cost else $8::numeric end
           where id = $1 and branch = any($2) and active returning id, quantity, unit
         )
         insert into stock_movements (item_id, kind, quantity_after, unit, note, user_id)
         select id, 'edited', quantity, unit, $9, $10 from changed`,
        [id, branches, d.name, d.category, d.unit, d.reorderLevel, keepCost, keepCost ? null : d.unitCost, note, userId],
      );
      return r.rowCount ? "saved" : "missing";
    } catch (err) {
      if (isDuplicate(err)) return "duplicate";
      throw err;
    }
  },
  async setActive(id, branches, active, userId) {
    try {
      const r = await query(
        `with changed as (
           update stock_items set active = $3 where id = $1 and branch = any($2) and active <> $3 returning id, quantity, unit
         )
         insert into stock_movements (item_id, kind, quantity_after, unit, user_id)
         select id, $4, quantity, unit, $5 from changed`,
        [id, branches, active, active ? "restored" : "removed", userId],
      );
      return r.rowCount ? "saved" : "missing";
    } catch (err) {
      if (isDuplicate(err)) return "duplicate";
      throw err;
    }
  },
};
