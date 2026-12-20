import "server-only";
import { query, transaction } from "../auth/store-postgres";
import { movementTotal, roundMoney } from "./rules";
import type { AccountingStore, CashEntry, Close, Drawer, Expense, Month, Scope } from "./store";

type Query = typeof query;

/** $1 is the user's branches, $2 whether the whole business's expenses are included. */
const inScope = (column: string) => `(${column} = any($1) or ($2::boolean and ${column} is null))`;
const scopeValues = (s: Scope) => [s.branches, s.general];

/** $3 is the restaurant's time zone. */
const EXPENSE = `select e.id, e.branch, (select name from branches b where b.id = e.branch) as "branchName", e.category, e.payee, e.note,
    e.amount::float8 as amount, e.spent_on::text as date, e.due_date::text as "dueDate", e.method,
    coalesce(e.method is null and e.due_date < (now() at time zone $3)::date, false) as overdue, u.name as who
  from expenses e join users u on u.id = e.created_by
  where e.removed_at is null and ${inScope("e.branch")}`;

/**
 * Every movement of cash in one branch's drawer ($1): when it happened and, if
 * it was cancelled or undone, when. A movement undone after the drawer was
 * counted is put right in the next count.
 */
async function drawer(q: Query, branch: string, timeZone: string): Promise<Drawer> {
  const sum = (kind: string) => `coalesce(sum(e.amount) filter (where e.kind = '${kind}' and e.at > s.at and e.undone is null), 0)::float8`;
  const r = await q<Drawer>(
    `with last as (
       select counted_at, counted from day_closes where branch = $1 and reopened_at is null order by counted_at desc, id desc limit 1
     ), s as (
       -- Before the first count, from the start of today.
       select coalesce((select counted_at from last), date_trunc('day', now() at time zone $2) at time zone $2) as at
     ), e as (
       select 'sales' as kind, total as amount, created_at as at, cancelled_at as undone from sales where branch = $1 and payment = 'cash'
       union all
       select 'suppliers', -y.amount, y.paid_at, coalesce(y.reversed_at, p.cancelled_at)
       from supplier_payments y join purchases p on p.id = y.purchase_id where p.branch = $1 and y.method = 'cash'
       union all
       select 'expenses', -amount, paid_at, removed_at from expenses where branch = $1 and method = 'cash'
       union all
       select case kind when 'in' then 'cashIn' else 'cashOut' end, case kind when 'in' then amount else -amount end, at, removed_at
       from cash_entries where branch = $1
     )
     select (select counted_at from last) as "lastAt", (select counted::float8 from last) as opening,
       ${sum("sales")} as sales, ${sum("suppliers")} as suppliers, ${sum("expenses")} as expenses,
       ${sum("cashIn")} as "cashIn", ${sum("cashOut")} as "cashOut",
       coalesce(sum(-e.amount) filter (where e.at <= s.at and e.undone > s.at), 0)::float8 as corrections
     from s left join e on true`,
    [branch, timeZone],
  );
  return r.rows[0];
}

export const postgresAccountingStore: AccountingStore = {
  async addExpense(e) {
    await query(
      `insert into expenses (branch, category, payee, note, amount, spent_on, due_date, method, paid_at, paid_by, token, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8::text, case when $8::text is not null then now() end, case when $8::text is not null then $10::uuid end, $9, $10)
       on conflict (token) do nothing`,
      [e.branch, e.category, e.payee, e.note, e.amount, e.date, e.dueDate, e.method, e.token, e.userId],
    );
  },

  async payExpense(id, scope, method, userId) {
    const found = await query<{ branch: string | null }>(
      `select branch from expenses where id = $3 and removed_at is null and method is null and ${inScope("branch")}`,
      [...scopeValues(scope), id],
    );
    if (!found.rows[0]) return { ok: false, reason: "That bill is no longer waiting. Refresh the page." };
    if (method === "cash" && !found.rows[0].branch) return { ok: false, reason: "A bill for the whole business cannot come out of one branch's drawer." };
    const r = await query(`update expenses set method = $2, paid_at = now(), paid_by = $3 where id = $1 and method is null and removed_at is null`, [id, method, userId]);
    return r.rowCount ? { ok: true } : { ok: false, reason: "That bill is no longer waiting. Refresh the page." };
  },

  async removeExpense(id, scope, userId) {
    const r = await query(`update expenses set removed_at = now(), removed_by = $4 where id = $3 and removed_at is null and ${inScope("branch")}`, [
      ...scopeValues(scope),
      id,
      userId,
    ]);
    return !!r.rowCount;
  },

  async expenses(scope, month, timeZone) {
    const r = await query<Expense>(
      `${EXPENSE} and ($4::text is null or to_char(e.spent_on, 'YYYY-MM') = $4) order by e.spent_on desc, e.id desc`,
      [...scopeValues(scope), timeZone, month],
    );
    return r.rows;
  },

  async unpaidBills(scope, timeZone) {
    const r = await query<Expense>(`${EXPENSE} and e.method is null order by coalesce(e.due_date, e.spent_on), e.id`, [...scopeValues(scope), timeZone]);
    return r.rows;
  },

  drawer: (branch, timeZone) => drawer(query, branch, timeZone),

  async addCash(c) {
    await query(`insert into cash_entries (branch, kind, amount, note, token, created_by) values ($1, $2, $3, $4, $5, $6) on conflict (token) do nothing`, [
      c.branch,
      c.kind,
      c.amount,
      c.note,
      c.token,
      c.userId,
    ]);
  },

  async removeCash(id, branches, userId) {
    return !!(await query(`update cash_entries set removed_at = now(), removed_by = $3 where id = $1 and branch = any($2) and removed_at is null`, [id, branches, userId])).rowCount;
  },

  async cashEntries(branches, limit) {
    const r = await query<CashEntry>(
      `select c.id, c.branch, c.kind, c.amount::float8 as amount, c.note, c.at, u.name as who
       from cash_entries c join users u on u.id = c.created_by where c.removed_at is null and c.branch = any($1) order by c.id desc limit $2`,
      [branches, limit],
    );
    return r.rows;
  },

  close(c) {
    return transaction(async (q) => {
      // Two people counting the same drawer wait for each other.
      await q(`select pg_advisory_xact_lock(hashtext($1))`, [`day_close:${c.branch}`]);
      if ((await q(`select 1 from day_closes where token = $1 and counted_by = $2`, [c.token, c.userId])).rows.length) return { ok: true };
      const now = await drawer(q, c.branch, c.timeZone);
      const opening = now.lastAt ? now.opening! : c.opening;
      if (opening === null) return { ok: false, reason: "Enter the cash the drawer started with." };
      if (Math.abs(movementTotal(now) - c.seen) > 0.005) return { ok: false, reason: "The cash figures have changed since this page was opened. Refresh and count again." };
      await q(
        `insert into day_closes (branch, counted_by, opening, cash_sales, cash_suppliers, cash_expenses, cash_in, cash_out, corrections, expected, counted, note, token)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [c.branch, c.userId, opening, now.sales, now.suppliers, now.expenses, now.cashIn, now.cashOut, now.corrections, roundMoney(opening + movementTotal(now)), c.counted, c.note, c.token],
      );
      return { ok: true };
    });
  },

  async reopen(id, branches, userId) {
    const r = await query(
      `update day_closes d set reopened_at = now(), reopened_by = $3
       where d.id = $1 and d.branch = any($2) and d.reopened_at is null
         and d.id = (select id from day_closes x where x.branch = d.branch and x.reopened_at is null order by counted_at desc, id desc limit 1)`,
      [id, branches, userId],
    );
    return !!r.rowCount;
  },

  async closes(branches, limit) {
    const r = await query<Close>(
      `select d.id, d.branch, (select name from branches b where b.id = d.branch) as "branchName", d.counted_at as at, u.name as who,
         d.opening::float8 as opening, d.cash_sales::float8 as sales, d.cash_suppliers::float8 as suppliers, d.cash_expenses::float8 as expenses,
         d.cash_in::float8 as "cashIn", d.cash_out::float8 as "cashOut", d.corrections::float8 as corrections,
         d.expected::float8 as expected, d.counted::float8 as counted, d.note
       from day_closes d join users u on u.id = d.counted_by where d.reopened_at is null and d.branch = any($1)
       order by d.counted_at desc, d.id desc limit $2`,
      [branches, limit],
    );
    return r.rows;
  },

  async months(scope, from, to, timeZone) {
    // $3 and $4 are the first and last month, $5 the time zone.
    const local = (column: string) => `(${column} at time zone $5)`;
    const during = (column: string) => `${column} >= m.start and ${column} < m.start + interval '1 month'`;
    const sold = `from sales s join sale_lines l on l.sale_id = s.id where s.branch = any($1) and s.cancelled_at is null and ${during(local("s.created_at"))}`;
    // The cost saved with the entry; older entries take the item's cost now.
    const stock = `from stock_movements x join stock_items i on i.id = x.item_id
      cross join lateral (select coalesce(x.unit_cost, case when i.unit = x.unit then i.unit_cost end) as cost) c
      where i.branch = any($1) and ${during(local("x.at"))}`;
    const lost = (kind: string) => `coalesce((select sum(-x.change * c.cost) ${stock} and x.kind = '${kind}'), 0)::float8`;
    const r = await query<Month>(
      `select to_char(m.start, 'YYYY-MM') as month,
         coalesce((select sum((l.unit_price * l.quantity - l.discount)) ${sold}), 0)::float8 as sales,
         coalesce((select sum(l.unit_cost * l.quantity) ${sold}), 0)::float8 as cost,
         (select count(distinct s.id) ${sold} and not l.cost_complete)::int as uncosted,
         coalesce((select sum(s.tax) from sales s where s.branch = any($1) and s.cancelled_at is null and ${during(local("s.created_at"))}), 0)::float8 as tax,
         ${lost("wasted")} as waste,
         ${lost("count")} as counts,
         (select count(*) ${stock} and x.kind in ('wasted', 'count') and x.change <> 0 and c.cost is null)::int as "uncostedStock",
         coalesce((select sum(amount) from expenses where removed_at is null and ${inScope("branch")} and ${during("spent_on")}), 0)::float8 as expenses
       from generate_series(($3 || '-01')::timestamp, ($4 || '-01')::timestamp, interval '1 month') as m(start) order by m.start`,
      [...scopeValues(scope), from, to, timeZone],
    );
    return r.rows.map((m) => ({ ...m, sales: roundMoney(m.sales), tax: roundMoney(m.tax), cost: roundMoney(m.cost), waste: roundMoney(m.waste), counts: roundMoney(m.counts) }));
  },
};
