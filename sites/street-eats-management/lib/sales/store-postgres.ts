import "server-only";
import { query, transaction } from "../auth/store-postgres";
import { formatQuantity } from "../format";
import { convert, recipeCost, recipeProblem, round3, type Ingredient } from "./rules";
import type { Dashboard, Product, Sale, SalesStore, Totals } from "./store";

type Query = typeof query;

const isDuplicate = (err: unknown) => (err as { code?: string }).code === "23505";

async function products(q: Query, where: string, values: unknown[]) {
  const found = await q<Omit<Product, "ingredients">>(
    `select p.id, p.branch, p.name, p.category, p.price::float8 as price, p.active,
       (select b.name from branches b where b.id = p.branch) as "branchName" from products p
     where ${where} order by p.category, lower(p.name), p.branch`,
    values,
  );
  const parts = await q<Ingredient & { productId: string }>(
    `select g.product_id as "productId", g.item_id as "itemId", i.name, g.quantity::float8 as quantity, g.unit,
       i.unit as "itemUnit", i.active as "itemActive", i.unit_cost::float8 as "unitCost"
     from product_ingredients g join stock_items i on i.id = g.item_id
     where g.product_id = any($1) order by lower(i.name)`,
    [found.rows.map((p) => p.id)],
  );
  return found.rows.map((p): Product => ({ ...p, ingredients: parts.rows.filter((g) => g.productId === p.id) }));
}

/** The stock rows a sale or cancellation changes, locked in a fixed order so two tills cannot deadlock. */
async function lockItems(q: Query, ids: string[]) {
  const r = await q<{ id: string; name: string; unit: string; quantity: number; active: boolean }>(
    `select id, name, unit, quantity::float8 as quantity, active from stock_items where id = any($1) order by id for update`,
    [ids],
  );
  return new Map(r.rows.map((i) => [i.id, i]));
}

async function move(q: Query, itemId: string, change: number, kind: "used" | "received", saleId: string, userId: string, note: string) {
  await q(
    `with changed as (update stock_items set quantity = quantity + $2::numeric where id = $1 returning id, quantity, unit)
     insert into stock_movements (item_id, kind, change, quantity_after, unit, note, user_id, sale_id)
     select id, $3, $2::numeric, quantity, unit, $4, $5, $6 from changed`,
    [itemId, change, kind, note, userId, saleId],
  );
}

export const postgresSalesStore: SalesStore = {
  listProducts(branches, { removed = false }) {
    return products(query, "p.branch = any($1) and p.active = $2", [branches, !removed]);
  },

  async saveProduct(product, branches) {
    const { id, branch, name, category, price, ingredients, userId } = product;
    if (!branches.includes(branch)) return "missing";
    try {
      return await transaction(async (q) => {
        // Every ingredient must be a current item of this branch, in a unit that fits it.
        const items = await lockItems(q, ingredients.map((g) => g.itemId));
        const inBranch = await q<{ id: string }>(`select id from stock_items where id = any($1) and branch = $2 and active`, [
          ingredients.map((g) => g.itemId),
          branch,
        ]);
        if (inBranch.rows.length !== ingredients.length) return "missing";
        if (ingredients.some((g) => convert(g.quantity, g.unit, items.get(g.itemId)!.unit) === null)) return "missing";

        const saved = id
          ? await q<{ id: string }>(`update products set name = $3, category = $4, price = $5 where id = $1 and branch = $2 and active returning id`, [id, branch, name, category, price])
          : await q<{ id: string }>(`insert into products (branch, name, category, price, created_by) values ($1, $2, $3, $4, $5) returning id`, [branch, name, category, price, userId]);
        const productId = saved.rows[0]?.id;
        if (!productId) return "missing";
        await q(`delete from product_ingredients where product_id = $1`, [productId]);
        for (const g of ingredients)
          await q(`insert into product_ingredients (product_id, item_id, quantity, unit) values ($1, $2, $3, $4)`, [productId, g.itemId, g.quantity, g.unit]);
        return "saved";
      });
    } catch (err) {
      if (isDuplicate(err)) return "duplicate";
      throw err;
    }
  },

  async setProductActive(id, branches, active) {
    try {
      const r = await query(`update products set active = $3 where id = $1 and branch = any($2) and active <> $3`, [id, branches, active]);
      return r.rowCount ? "saved" : "missing";
    } catch (err) {
      if (isDuplicate(err)) return "duplicate";
      throw err;
    }
  },

  async copyProduct(id, branches, to, userId) {
    const [source] = await products(query, "p.id = $1 and p.branch = any($2) and p.active", [id, branches]);
    if (!source || !branches.includes(to) || source.branch === to) return { result: "missing" };
    const there = await query<{ id: string; name: string; unit: string }>(`select id, lower(name) as name, unit from stock_items where branch = $1 and active`, [to]);
    const matched = source.ingredients.map((g) => ({ g, item: there.rows.find((i) => i.name === g.name.toLowerCase() && convert(g.quantity, g.unit, i.unit) !== null) }));
    const missing = matched.filter((m) => !m.item).map((m) => m.g.name);
    if (missing.length) return { result: "missing", missing };
    const result = await postgresSalesStore.saveProduct(
      { branch: to, name: source.name, category: source.category, price: source.price, userId, ingredients: matched.map(({ g, item }) => ({ itemId: item!.id, quantity: g.quantity, unit: g.unit })) },
      branches,
    );
    return { result };
  },

  completeSale(sale) {
    return transaction(async (q) => {
      const ids = sale.lines.map((l) => l.productId);
      const menu = await products(q, "p.id = any($1) and p.branch = $2 and p.active", [ids, sale.branch]);
      if (menu.length !== ids.length) return { status: "error", message: "Something on this order is no longer on the menu. Refresh the page." };
      const lines = sale.lines.map((l) => ({ ...l, product: menu.find((p) => p.id === l.productId)! }));

      const items = await lockItems(q, [...new Set(menu.flatMap((p) => p.ingredients.map((g) => g.itemId)))]);
      // Looked up after the locks, so a second press waits for the first and then finds it.
      const repeat = await q<{ id: string; total: number }>(`select id, total::float8 as total from sales where token = $1 and created_by = $2`, [sale.token, sale.userId]);
      if (repeat.rows[0]) return { status: "done", ...repeat.rows[0] };

      // The locked rows are the current truth for units and removals.
      for (const p of menu)
        for (const g of p.ingredients) {
          const item = items.get(g.itemId)!;
          Object.assign(g, { itemUnit: item.unit, itemActive: item.active });
        }
      for (const p of menu) {
        const problem = recipeProblem(p.ingredients);
        if (problem) return { status: "error", message: `${p.name} cannot be sold: ${problem} Ask a Manager to update its recipe.` };
      }

      // Prices come from the database, never from the till.
      const total = Math.round(lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0) * 100) / 100;
      if (Math.abs(total - sale.expectedTotal) > 0.005) return { status: "error", message: "A price has changed. Refresh the page and check the total." };

      const needed = new Map<string, number>();
      for (const l of lines)
        for (const g of l.product.ingredients) needed.set(g.itemId, (needed.get(g.itemId) ?? 0) + convert(g.quantity, g.unit, g.itemUnit)! * l.quantity);
      for (const [id, amount] of needed) needed.set(id, round3(amount));

      const shortages = [...needed]
        .map(([id, amount]) => ({ name: items.get(id)!.name, unit: items.get(id)!.unit, needed: amount, available: items.get(id)!.quantity }))
        .filter((s) => s.needed > s.available);
      if (shortages.length && !sale.confirmShort) return { status: "short", shortages };

      const inserted = await q<{ id: string }>(`insert into sales (branch, total, payment, token, created_by) values ($1, $2, $3, $4, $5) returning id`, [
        sale.branch,
        total,
        sale.payment,
        sale.token,
        sale.userId,
      ]);
      const saleId = inserted.rows[0].id;
      for (const l of lines) {
        const { cost, complete } = recipeCost(l.product.ingredients);
        await q(
          `insert into sale_lines (sale_id, product_id, name, category, quantity, unit_price, unit_cost, cost_complete) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [saleId, l.product.id, l.product.name, l.product.category, l.quantity, l.product.price, cost, complete],
        );
      }
      for (const [itemId, amount] of needed) {
        const item = items.get(itemId)!;
        // Stock never goes below zero; what was missing is written in the history.
        const taken = Math.min(amount, item.quantity);
        const short = round3(amount - taken);
        await move(q, itemId, -taken, "used", saleId, sale.userId, `Sale #${saleId}${short > 0 ? ` • short by ${formatQuantity(short)} ${item.unit}` : ""}`);
      }
      return { status: "done", id: saleId, total };
    });
  },

  cancelSale(id, branches, userId) {
    return transaction(async (q) => {
      const found = await q(`select 1 from sales where id = $1 and branch = any($2) and cancelled_at is null and order_id is null for update`, [id, branches]);
      if (!found.rows.length) return false;
      const taken = await q<{ itemId: string; change: number; unit: string }>(
        `select item_id as "itemId", change::float8 as change, unit from stock_movements where sale_id = $1 and kind = 'used'`,
        [id],
      );
      const items = await lockItems(q, taken.rows.map((t) => t.itemId));
      for (const t of taken.rows) {
        const item = items.get(t.itemId)!;
        const back = convert(-t.change, t.unit, item.unit);
        const note = `Sale #${id} cancelled${back === null ? ` • not put back, the unit changed from ${t.unit}` : ""}`;
        await move(q, t.itemId, round3(back ?? 0), "received", id, userId, note);
      }
      await q(`update sales set cancelled_at = now(), cancelled_by = $2 where id = $1`, [id, userId]);
      return true;
    });
  },

  async recentSales(branches, limit) {
    const r = await query<Sale>(
      `select s.id, s.branch, s.total::float8 as total, s.payment, s.created_at as at, u.name as who, s.cancelled_at as "cancelledAt",
         (select b.name from branches b where b.id = s.branch) as "branchName",
         (select string_agg(l.quantity || ' × ' || l.name, ', ' order by l.id) from sale_lines l where l.sale_id = s.id) as summary,
         s.order_id is not null as "fromOrder"
       from sales s join users u on u.id = s.created_by where s.branch = any($1) order by s.id desc limit $2`,
      [branches, limit],
    );
    return r.rows;
  },

  async dashboard(branches, days, trendDays, timeZone) {
    // Days are the restaurant's days, not the server's. $1 branches, $2 time zone.
    const today = `(now() at time zone $2)::date`;
    const day = (column: string) => `(${column} at time zone $2)::date`;
    const inPeriod = (column: string) => `${day(column)} > ${today} - $3::int`;
    const inPrevious = (column: string) => `${day(column)} > ${today} - 2 * $3::int and ${day(column)} <= ${today} - $3::int`;
    const sold = `sales s join sale_lines l on l.sale_id = s.id where s.branch = any($1) and s.cancelled_at is null`;
    const values = [branches, timeZone, days];

    const range = await query<{ from: string; to: string }>(`select (${today} - $3::int + 1)::text as "from", ${today}::text as "to" where $1::text[] is not null`, values);
    const totals = async (when: string) => {
      const r = await query<Totals>(
        `select coalesce(sum((l.unit_price * l.quantity - l.discount)), 0)::float8 as sales, count(distinct s.id)::int as orders,
           coalesce(sum(l.unit_cost * l.quantity), 0)::float8 as cost, count(distinct s.id) filter (where not l.cost_complete)::int as uncosted
         from ${sold} and ${when}`,
        values,
      );
      return r.rows[0];
    };
    const trend = await query<Dashboard["trend"][number]>(
      `select d.date::date::text as date, coalesce(sum((l.unit_price * l.quantity - l.discount)), 0)::float8 as sales,
         coalesce(sum(((l.unit_price - l.unit_cost) * l.quantity - l.discount)), 0)::float8 as profit
       from generate_series(${today} - $3::int + 1, ${today}, interval '1 day') as d(date)
       left join sales s on s.branch = any($1) and s.cancelled_at is null and ${day("s.created_at")} = d.date::date
       left join sale_lines l on l.sale_id = s.id
       group by d.date order by d.date`,
      [branches, timeZone, trendDays],
    );
    const categories = await query<Dashboard["categories"][number]>(
      `select l.category as name,
         coalesce(sum((l.unit_price * l.quantity - l.discount)) filter (where ${inPeriod("s.created_at")}), 0)::float8 as sales,
         coalesce(sum((l.unit_price * l.quantity - l.discount)) filter (where ${inPrevious("s.created_at")}), 0)::float8 as previous
       from ${sold} and ${day("s.created_at")} > ${today} - 2 * $3::int group by l.category order by sales desc, previous desc`,
      values,
    );
    const top = await query<Dashboard["top"][number]>(
      `select l.name, l.category, sum(l.quantity)::int as units, sum((l.unit_price * l.quantity - l.discount))::float8 as revenue
       from ${sold} and ${inPeriod("s.created_at")} group by l.name, l.category order by units desc, revenue desc limit 5`,
      values,
    );
    const used = await query<Dashboard["used"][number]>(
      `select i.id as "itemId", i.name, i.branch, (select b.name from branches b where b.id = i.branch) as "branchName", m.unit, sum(-m.change)::float8 as quantity
       from stock_movements m join stock_items i on i.id = m.item_id
         left join sales s on s.id = m.sale_id left join orders o on o.id = m.order_id
       where i.branch = any($1) and m.kind = 'used'
         and ((s.id is not null and s.cancelled_at is null and ${inPeriod("s.created_at")}) or (o.id is not null and o.status <> 'cancelled' and ${inPeriod("o.created_at")}))
       group by i.id, i.name, i.branch, m.unit order by lower(i.name)`,
      values,
    );

    return {
      ...range.rows[0],
      now: await totals(inPeriod("s.created_at")),
      before: await totals(inPrevious("s.created_at")),
      trend: trend.rows,
      categories: categories.rows,
      top: top.rows,
      used: used.rows,
    };
  },
};
