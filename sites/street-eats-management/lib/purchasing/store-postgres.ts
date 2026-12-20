import "server-only";
import { query, transaction } from "../auth/store-postgres";
import { convert, round3 } from "../sales/rules";
import type { Delivery, NewPurchase, Outcome, Purchase, PurchaseLine, PurchasingStore, Supplier, SupplierPayment } from "./store";

type Query = typeof query;
type Item = { id: string; branch: string; name: string; unit: string; quantity: number; unitCost: number | null; active: boolean };

const isDuplicate = (err: unknown) => (err as { code?: string }).code === "23505";
const fail = (reason: string): Outcome => ({ ok: false, reason });
const money = (value: number) => Math.round(value * 100) / 100;

/** Locked in the same order as sales lock them, so the two cannot deadlock. */
async function lockItems(q: Query, ids: string[]) {
  const r = await q<Item>(
    `select id, branch, name, unit, quantity::float8 as quantity, unit_cost::float8 as "unitCost", active
     from stock_items where id = any($1) order by id for update`,
    [ids],
  );
  return new Map(r.rows.map((i) => [i.id, i]));
}

/** Why these items cannot be bought for this branch, or null. */
function problem(items: Map<string, Item>, ids: string[], branch: string) {
  for (const id of ids) {
    const item = items.get(id);
    if (!item || item.branch !== branch) return "One of those items is not in this branch's stock. Refresh the page.";
    if (!item.active) return `${item.name} was removed from stock. Restore it first.`;
  }
  return null;
}

/** Why this supplier and way of paying do not go together, or null. A new purchase needs a supplier still in use. */
async function supplierProblem(q: Query, supplierId: string | null, payment: string, isNew: boolean) {
  if (!supplierId) return payment === "credit" ? "Choose the supplier for a credit purchase." : null;
  const r = await q<{ creditDays: number | null; active: boolean }>(`select credit_days as "creditDays", active from suppliers where id = $1`, [supplierId]);
  if (!r.rows[0] || (isNew && !r.rows[0].active)) return "That supplier is no longer in use.";
  return payment === "credit" && r.rows[0].creditDays === null ? "That supplier is cash only." : null;
}

async function insert(q: Query, p: NewPurchase, status: "ordered", items: Map<string, Item>) {
  const r = await q<{ id: string }>(
    `insert into purchases (branch, supplier_id, status, payment, note, token, created_by) values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [p.branch, p.supplierId, status, p.payment, p.note, p.token, p.userId],
  );
  const id = r.rows[0].id;
  for (const line of p.lines) {
    const item = items.get(line.itemId)!;
    await q(`insert into purchase_lines (purchase_id, item_id, name, unit, quantity, amount) values ($1, $2, $3, $4, $5, $6)`, [
      id,
      item.id,
      item.name,
      item.unit,
      line.quantity,
      line.amount,
    ]);
  }
  return id;
}

/** Adds what arrived to stock, works out the new average cost and settles a cash purchase. */
async function arrive(q: Query, id: string, d: Delivery) {
  const found = await q<{ payment: string; supplierId: string | null }>(`select payment, supplier_id as "supplierId" from purchases where id = $1`, [id]);
  const payment = d.payment ?? found.rows[0].payment;
  const ordered = await q<{ id: string; itemId: string }>(`select id, item_id as "itemId" from purchase_lines where purchase_id = $1`, [id]);
  const items = await lockItems(q, ordered.rows.map((l) => l.itemId));
  const lines = ordered.rows.map((l) => ({ ...l, got: d.lines.find((g) => g.lineId === l.id) }));
  if (lines.some((l) => !l.got) || d.lines.length !== lines.length) return "The order has changed. Refresh the page.";
  const arrived = lines.filter((l) => l.got!.quantity > 0);
  if (!arrived.length) return "Enter what arrived. If nothing did, cancel the order instead.";
  const gone = arrived.map((l) => items.get(l.itemId)!).find((i) => !i.active);
  if (gone) return `${gone.name} was removed from stock. Restore it first.`;
  if (arrived.some((l) => !(l.got!.amount > 0))) return "Enter the price paid for everything that arrived.";
  const supplier = await supplierProblem(q, found.rows[0].supplierId, payment, false);
  if (supplier) return supplier;

  for (const line of lines) {
    const item = items.get(line.itemId)!;
    const { quantity, amount } = line.got!;
    if (quantity === 0) {
      await q(`update purchase_lines set quantity = 0, amount = 0, unit = $2 where id = $1`, [line.id, item.unit]);
      continue;
    }
    // Average of what is on the shelf and what arrived. Stock with no cost is taken at the new price.
    const onShelf = item.unitCost === null ? 0 : item.quantity;
    const cost = money((onShelf * (item.unitCost ?? 0) + amount) / (onShelf + quantity));
    await q(
      `with changed as (update stock_items set quantity = quantity + $2::numeric, unit_cost = $3::numeric where id = $1 returning id, quantity, unit)
       insert into stock_movements (item_id, kind, change, quantity_after, unit, note, user_id, purchase_id)
       select id, 'received', $2::numeric, quantity, unit, $4, $5, $6 from changed`,
      [item.id, quantity, cost, `Purchase #${id}`, d.userId, id],
    );
    await q(`update purchase_lines set quantity = $2, amount = $3, unit = $4, cost_before = $5, cost_after = $6 where id = $1`, [
      line.id,
      quantity,
      amount,
      item.unit,
      item.unitCost,
      cost,
    ]);
    Object.assign(item, { quantity: round3(item.quantity + quantity), unitCost: cost });
  }

  await q(
    `update purchases p set status = 'received', payment = $2, received_at = now(), received_by = $3,
       due_date = case when $2 = 'credit'
         then coalesce($4::date, (now() at time zone $5)::date + (select credit_days from suppliers s where s.id = p.supplier_id)) end
     where id = $1`,
    [id, payment, d.userId, d.dueDate, d.timeZone],
  );
  if (payment === "cash") {
    const total = money(arrived.reduce((sum, l) => sum + l.got!.amount, 0));
    await q(`insert into supplier_payments (purchase_id, amount, method, token, created_by) values ($1, $2, 'cash', gen_random_uuid(), $3)`, [id, total, d.userId]);
  }
  return null;
}

/** Thrown to undo everything done so far and tell the person why. */
class Refused extends Error {}

async function attempt(run: (q: Query) => Promise<Outcome>): Promise<Outcome> {
  try {
    return await transaction(run);
  } catch (err) {
    if (err instanceof Refused) return fail(err.message);
    throw err;
  }
}

/** The purchase already saved with this token, by this person. */
async function repeat(q: Query, token: string, userId: string) {
  const r = await q<{ id: string }>(`select id from purchases where token = $1 and created_by = $2`, [token, userId]);
  return r.rows[0]?.id;
}

async function create(p: NewPurchase, branches: string[], now: boolean): Promise<Outcome> {
  if (!branches.includes(p.branch)) return fail("You do not work with that branch.");
  try {
    return await attempt(async (q) => {
      const items = await lockItems(q, p.lines.map((l) => l.itemId));
      const done = await repeat(q, p.token, p.userId);
      if (done) return { ok: true, id: done };
      const wrong = problem(items, p.lines.map((l) => l.itemId), p.branch) ?? (await supplierProblem(q, p.supplierId, p.payment, true));
      if (wrong) return fail(wrong);
      const id = await insert(q, p, "ordered", items);
      if (now) {
        const lines = await q<{ id: string; quantity: number; amount: number | null }>(
          `select id, quantity::float8 as quantity, amount::float8 as amount from purchase_lines where purchase_id = $1`,
          [id],
        );
        const refused = await arrive(q, id, {
          id,
          payment: null,
          dueDate: null,
          userId: p.userId,
          timeZone: p.timeZone,
          lines: lines.rows.map((l) => ({ lineId: l.id, quantity: l.quantity, amount: l.amount ?? 0 })),
        });
        if (refused) throw new Refused(refused);
      }
      return { ok: true, id };
    });
  } catch (err) {
    // The same form arriving twice at once: the first one saved it.
    if (isDuplicate(err)) return fail("That was already saved. Refresh the page.");
    throw err;
  }
}

const COLUMNS = `id, branch, "branchName", "supplierId", supplier, status, payment, "dueDate", note, total, paid, overdue, at, who`;

async function purchases(where: string, values: unknown[], order: string): Promise<Purchase[]> {
  // $1 is the restaurant's time zone, for deciding what is overdue.
  const found = await query<Omit<Purchase, "lines">>(
    `select ${COLUMNS} from (
       select p.id, p.branch, (select name from branches b where b.id = p.branch) as "branchName",
         p.supplier_id as "supplierId", s.name as supplier, p.status, p.payment, p.due_date::text as "dueDate", p.note,
         coalesce((select sum(amount) from purchase_lines l where l.purchase_id = p.id), 0)::float8 as total,
         case when p.status = 'cancelled' then 0
              else coalesce((select sum(amount) from supplier_payments y where y.purchase_id = p.id and y.reversed_at is null), 0) end::float8 as paid,
         coalesce(p.due_date < (now() at time zone $1)::date, false) as overdue,
         coalesce(p.received_at, p.created_at) as at, u.name as who, u.id as "byId"
       from purchases p left join suppliers s on s.id = p.supplier_id
       join users u on u.id = coalesce(p.received_by, p.created_by)
     ) x where ${where} order by ${order}`,
    values,
  );
  const lines = await query<PurchaseLine & { purchaseId: string }>(
    `select purchase_id as "purchaseId", id, item_id as "itemId", name, unit, quantity::float8 as quantity, amount::float8 as amount
     from purchase_lines where purchase_id = any($1) order by id`,
    [found.rows.map((p) => p.id)],
  );
  return found.rows.map((p) => ({ ...p, overdue: p.overdue && p.total > p.paid, lines: lines.rows.filter((l) => l.purchaseId === p.id) }));
}

export const postgresPurchasingStore: PurchasingStore = {
  async listSuppliers() {
    const r = await query<Supplier>(`select id, name, phone, credit_days as "creditDays", active from suppliers order by lower(name)`);
    return r.rows;
  },

  async saveSupplier({ id, name, phone, creditDays, userId }) {
    try {
      const r = id
        ? await query(`update suppliers set name = $2, phone = $3, credit_days = $4 where id = $1`, [id, name, phone, creditDays])
        : await query(`insert into suppliers (name, phone, credit_days, created_by) values ($1, $2, $3, $4)`, [name, phone, creditDays, userId]);
      return r.rowCount ? "saved" : "missing";
    } catch (err) {
      if (isDuplicate(err)) return "duplicate";
      throw err;
    }
  },

  async setSupplierActive(id, active) {
    return !!(await query(`update suppliers set active = $2 where id = $1`, [id, active])).rowCount;
  },

  order: (p, branches) => create(p, branches, false),
  buy: (p, branches) => create(p, branches, true),

  receive(delivery, branches) {
    return attempt(async (q) => {
      const found = await q<{ status: string }>(`select status from purchases where id = $1 and branch = any($2) for update`, [delivery.id, branches]);
      if (found.rows[0]?.status !== "ordered") return fail("That order is no longer waiting. Refresh the page.");
      const refused = await arrive(q, delivery.id, delivery);
      if (refused) throw new Refused(refused);
      return { ok: true, id: delivery.id };
    });
  },

  cancel(id, branches, userId) {
    return attempt(async (q) => {
      const found = await q<{ status: string; payment: string }>(`select status, payment from purchases where id = $1 and branch = any($2) for update`, [id, branches]);
      const purchase = found.rows[0];
      if (!purchase || purchase.status === "cancelled") return fail("That purchase is already cancelled.");

      if (purchase.status === "received") {
        if (purchase.payment === "credit" && (await q(`select 1 from supplier_payments where purchase_id = $1 and reversed_at is null`, [id])).rows.length)
          return fail("Money has already been paid on this purchase, so it cannot be cancelled.");
        const lines = await q<{ itemId: string; quantity: number; unit: string; before: number | null; after: number | null }>(
          `select item_id as "itemId", quantity::float8 as quantity, unit, cost_before::float8 as before, cost_after::float8 as after
           from purchase_lines where purchase_id = $1 and quantity > 0 order by id desc`,
          [id],
        );
        const items = await lockItems(q, lines.rows.map((l) => l.itemId));
        for (const line of lines.rows) {
          const item = items.get(line.itemId)!;
          const back = convert(line.quantity, line.unit, item.unit);
          // Some may have been used since; stock stops at zero and the history says so.
          const taken = round3(Math.min(back ?? 0, item.quantity));
          const note = `Purchase #${id} cancelled${back === null ? ` • not taken out, the unit changed from ${line.unit}` : taken < back ? " • some had already been used" : ""}`;
          // The old cost comes back only if nothing has changed it since.
          const restore = item.unitCost === line.after;
          await q(
            `with changed as (
               update stock_items set quantity = quantity - $2::numeric, unit_cost = case when $3::boolean then $4::numeric else unit_cost end
               where id = $1 returning id, quantity, unit
             )
             insert into stock_movements (item_id, kind, change, quantity_after, unit, note, user_id, purchase_id)
             select id, 'used', -$2::numeric, quantity, unit, $5, $6, $7 from changed`,
            [item.id, taken, restore, line.before, note, userId, id],
          );
          Object.assign(item, { quantity: round3(item.quantity - taken), unitCost: restore ? line.before : item.unitCost });
        }
        // A cash purchase's payment stays on file; a cancelled purchase counts as nothing paid.
      }
      await q(`update purchases set status = 'cancelled', cancelled_at = now(), cancelled_by = $2 where id = $1`, [id, userId]);
      return { ok: true, id };
    });
  },

  async pay({ id, amount, method, token, userId }, branches) {
    return attempt(async (q) => {
      const found = await q(`select 1 from purchases where id = $1 and branch = any($2) and status = 'received' for update`, [id, branches]);
      if (!found.rows.length) return fail("That purchase can no longer be paid. Refresh the page.");
      if ((await q(`select 1 from supplier_payments where token = $1 and created_by = $2`, [token, userId])).rows.length) return { ok: true, id };
      const owed = await q<{ owed: number }>(
        `select (coalesce((select sum(amount) from purchase_lines where purchase_id = $1), 0)
                 - coalesce((select sum(amount) from supplier_payments where purchase_id = $1 and reversed_at is null), 0))::float8 as owed`,
        [id],
      );
      if (amount > owed.rows[0].owed + 0.005) return fail("That is more than is owed on this purchase.");
      await q(`insert into supplier_payments (purchase_id, amount, method, token, created_by) values ($1, $2, $3, $4, $5)`, [id, amount, method, token, userId]);
      return { ok: true, id };
    });
  },

  async payments(branches, limit) {
    const r = await query<SupplierPayment>(
      `select y.id, p.id as "purchaseId", s.name as supplier, (select name from branches b where b.id = p.branch) as "branchName",
         y.amount::float8 as amount, y.method, y.paid_at as at, u.name as who
       from supplier_payments y join purchases p on p.id = y.purchase_id join suppliers s on s.id = p.supplier_id join users u on u.id = y.created_by
       where p.branch = any($1) and p.payment = 'credit' and p.status = 'received' and y.reversed_at is null order by y.id desc limit $2`,
      [branches, limit],
    );
    return r.rows;
  },

  async reverse(paymentId, branches, userId) {
    const r = await query(
      `update supplier_payments y set reversed_at = now(), reversed_by = $3 from purchases p
       where y.id = $1 and p.id = y.purchase_id and p.branch = any($2) and p.payment = 'credit' and p.status = 'received' and y.reversed_at is null`,
      [paymentId, branches, userId],
    );
    return !!r.rowCount;
  },

  waiting: (branches, timeZone) => purchases("status = 'ordered' and branch = any($2)", [timeZone, branches], "id"),
  unpaid: (branches, timeZone) => purchases("status = 'received' and branch = any($2) and total > paid", [timeZone, branches], `"dueDate", id`),
  recent: (branches, timeZone, limit, by) =>
    purchases(
      `status <> 'ordered' and branch = any($2) and ($3::uuid is null or "byId" = $3::uuid)`,
      [timeZone, branches, by ?? null],
      // A limit cannot be a parameter here; it is our own number, never the browser's.
      `id desc limit ${Math.trunc(limit)}`,
    ),
};
