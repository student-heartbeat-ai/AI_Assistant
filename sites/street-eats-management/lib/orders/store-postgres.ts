import "server-only";
import { query, transaction } from "../auth/store-postgres";
import { formatQuantity } from "../format";
import type { Purpose } from "../menu/rules";
import { convert, recipeCost, recipeProblem, round3, type Ingredient } from "../sales/rules";
import { allocate, moveProblem, orderMoney, payable, round2 } from "./rules";
import type { Board, Choice, Group, MenuItem, Order, OrderItem, OrderStore, Payments, Reports } from "./store";

type Query = typeof query;

/** Stock rows locked in a fixed order, so two screens cannot deadlock. */
async function lockItems(q: Query, ids: string[]) {
  const r = await q<{ id: string; name: string; unit: string; quantity: number; active: boolean; unitCost: number | null }>(
    `select id, name, unit, quantity::float8 as quantity, active, unit_cost::float8 as "unitCost" from stock_items where id = any($1) order by id for update`,
    [ids],
  );
  return new Map(r.rows.map((i) => [i.id, i]));
}

/** One change of stock, with its history line. A wasted entry keeps the cost at the time. */
async function move(q: Query, itemId: string, change: number, kind: "used" | "received" | "wasted", orderId: string, userId: string, note: string) {
  await q(
    `with changed as (update stock_items set quantity = quantity + $2::numeric where id = $1 returning id, quantity, unit, unit_cost)
     insert into stock_movements (item_id, kind, change, quantity_after, unit, note, user_id, order_id, unit_cost)
     select id, $3, $2::numeric, quantity, unit, $4, $5, $6, case when $3 = 'wasted' then unit_cost end from changed`,
    [itemId, change, kind, note, userId, orderId],
  );
}

type Selected = { id: string; name: string; price: number; groupId: string; group: string; purpose: Purpose; multiple: boolean; required: boolean };
type Part = Ingredient & { optionId: string };

const ingredientColumns = `g.item_id as "itemId", i.name, g.quantity::float8 as quantity, g.unit, i.unit as "itemUnit", i.active as "itemActive", i.unit_cost::float8 as "unitCost"`;

async function productIngredients(q: Query, ids: string[]) {
  const r = await q<Ingredient & { productId: string }>(`select g.product_id as "productId", ${ingredientColumns} from product_ingredients g join stock_items i on i.id = g.item_id where g.product_id = any($1)`, [ids]);
  return r.rows;
}
async function optionIngredients(q: Query, ids: string[]) {
  const r = await q<Part>(`select g.option_id as "optionId", ${ingredientColumns} from option_ingredients g join stock_items i on i.id = g.item_id where g.option_id = any($1)`, [ids]);
  return r.rows;
}

/** The menu of one branch, with what cannot be made now and why. */
async function menuOf(q: Query, branch: string): Promise<MenuItem[]> {
  const products = await q<{ id: string; name: string; category: string; price: number; available: boolean; imageAt: number | null }>(
    `select p.id, p.name, p.category, p.price::float8 as price, p.available,
       (select (extract(epoch from i.updated_at) * 1000)::float8 from product_images i where i.product_id = p.id) as "imageAt"
     from products p where p.branch = $1 and p.active order by p.category, lower(p.name)`,
    [branch],
  );
  const ids = products.rows.map((p) => p.id);
  const parts = await productIngredients(q, ids);
  const links = await q<{ productId: string; id: string; name: string; purpose: Purpose; multiple: boolean; required: boolean }>(
    `select l.product_id as "productId", g.id, g.name, g.purpose, g.multiple, g.required from product_option_groups l join option_groups g on g.id = l.group_id
     where l.product_id = any($1) and g.active order by l.sort`,
    [ids],
  );
  const options = await q<{ id: string; groupId: string; name: string; price: number }>(
    `select o.id, o.group_id as "groupId", o.name, o.price::float8 as price from options o where o.group_id = any($1) order by o.sort`,
    [[...new Set(links.rows.map((l) => l.id))]],
  );
  const optionParts = await optionIngredients(q, options.rows.map((o) => o.id));
  const stock = await q<{ id: string; quantity: number }>(`select id, quantity::float8 as quantity from stock_items where branch = $1 and active`, [branch]);
  const have = new Map(stock.rows.map((s) => [s.id, s.quantity]));
  // Whether one portion of these ingredients is in stock.
  const short = (list: Pick<Ingredient, "itemId" | "quantity" | "unit" | "itemUnit">[]) =>
    list.some((g) => (have.get(g.itemId) ?? 0) < (convert(g.quantity, g.unit, g.itemUnit) ?? Infinity));

  return products.rows.map((p): MenuItem => {
    const mine = parts.filter((g) => g.productId === p.id);
    const problem = recipeProblem(mine);
    const unavailable = !p.available ? "Not available" : problem ? "Recipe needs fixing" : short(mine) ? "Out of stock" : null;
    const groups = links.rows
      .filter((l) => l.productId === p.id)
      .map((l): Group => ({
        id: l.id,
        name: l.name,
        purpose: l.purpose,
        multiple: l.multiple,
        required: l.required,
        choices: options.rows
          .filter((o) => o.groupId === l.id)
          .map((o): Choice => ({ id: o.id, name: o.name, price: o.price, short: short(optionParts.filter((g) => g.optionId === o.id)) })),
      }));
    return { id: p.id, name: p.name, category: p.category, price: p.price, imageAt: p.imageAt, unavailable, groups };
  });
}

type Row = Omit<Order, "items" | "payment">;

async function loadOrders(q: Query, where: string, values: unknown[], kitchen: boolean, order = "o.created_at, o.id"): Promise<Order[]> {
  const found = await q<Row>(
    `select o.id, o.branch, o.ticket, o.type, o.table_name as "tableName", o.customer_name as "customerName", o.customer_phone as "customerPhone", o.note,
       o.status, o.status_at as "statusAt", o.cooked, o.created_at as "createdAt", o.completed_at as "completedAt", u.name as who,
       o.subtotal::float8 as subtotal, o.tax::float8 as tax, o.total::float8 as total, o.tax_rate::float8 as "taxRate", o.cancelled_reason as "cancelledReason"
     from orders o join users u on u.id = o.created_by where ${where} order by ${order}`,
    values,
  );
  const ids = found.rows.map((o) => o.id);
  const items = await q<{ id: string; orderId: string; productId: string; name: string; quantity: number; unitPrice: number; optionsPrice: number; instructions: string }>(
    `select id, order_id as "orderId", product_id as "productId", name, quantity, unit_price::float8 as "unitPrice", options_price::float8 as "optionsPrice", instructions
     from order_items where order_id = any($1::bigint[]) order by id`,
    [ids],
  );
  const options = await q<{ itemId: string; group: string; purpose: Purpose; name: string; price: number }>(
    `select order_item_id as "itemId", group_name as "group", purpose, name, price::float8 as price from order_item_options
     where order_item_id = any($1::bigint[]) order by case purpose when 'spice' then 0 when 'addon' then 1 else 2 end, id`,
    [items.rows.map((i) => i.id)],
  );
  const pay = kitchen
    ? { rows: [] }
    : await q<Payments & { orderId: string }>(
        `select p.order_id as "orderId", p.method, p.subtotal::float8 as subtotal, p.discount::float8 as discount, p.discount_reason as "discountReason", p.tax::float8 as tax,
           p.total::float8 as total, p.tip::float8 as tip, p.received::float8 as received, p.change_given::float8 as change, p.paid_at as at, u.name as who
         from order_payments p join users u on u.id = p.paid_by where p.order_id = any($1::bigint[])`,
        [ids],
      );
  return found.rows.map((o): Order => ({
    ...o,
    // The Kitchen sees what to cook, never what it costs or who paid.
    customerPhone: kitchen ? "" : o.customerPhone,
    subtotal: kitchen ? null : o.subtotal,
    tax: kitchen ? null : o.tax,
    total: kitchen ? null : o.total,
    items: items.rows
      .filter((i) => i.orderId === o.id)
      .map((i): OrderItem => ({
        id: i.id,
        productId: i.productId,
        name: i.name,
        quantity: i.quantity,
        unitPrice: kitchen ? null : i.unitPrice,
        optionsPrice: kitchen ? null : i.optionsPrice,
        instructions: i.instructions,
        options: options.rows.filter((x) => x.itemId === i.id).map((x) => ({ group: x.group, purpose: x.purpose, name: x.name, price: kitchen ? null : x.price })),
      })),
    payment: pay.rows.find((p) => p.orderId === o.id) ?? null,
  }));
}

export const postgresOrderStore: OrderStore = {
  menu(branch, branches) {
    return branches.includes(branch) ? menuOf(query, branch) : Promise.resolve([]);
  },

  async tables(branch, branches) {
    if (!branches.includes(branch)) return [];
    const r = await query<{ name: string }>(`select name from dining_tables where branch = $1 and active order by length(name), lower(name)`, [branch]);
    return r.rows.map((t) => t.name);
  },

  send(request, branches) {
    const { branch, token, type, lines, userId } = request;
    if (!branches.includes(branch)) return Promise.resolve({ status: "error", message: "You cannot take orders for that branch." });
    return transaction(async (q) => {
      // One order at a time per branch, so tickets are numbered without gaps and a repeated press waits.
      await q(`select pg_advisory_xact_lock(hashtext($1))`, [`orders:${branch}`]);
      const repeat = await q<{ id: string; ticket: number; total: number }>(`select id, ticket, total::float8 as total from orders where token = $1 and created_by = $2`, [token, userId]);
      if (repeat.rows[0]) return { status: "done", ...repeat.rows[0] };

      const productIds = [...new Set(lines.map((l) => l.productId))];
      const optionIds = [...new Set(lines.flatMap((l) => l.optionIds))];
      const products = await q<{ id: string; name: string; category: string; price: number }>(
        `select id, name, category, price::float8 as price from products where id = any($1) and branch = $2 and active and available`,
        [productIds, branch],
      );
      if (products.rows.length !== productIds.length) return { status: "error", message: "Something on this order is no longer available. Refresh the page." };
      const links = await q<{ productId: string; groupId: string; required: boolean; multiple: boolean; name: string }>(
        `select l.product_id as "productId", g.id as "groupId", g.required, g.multiple, g.name from product_option_groups l join option_groups g on g.id = l.group_id
         where l.product_id = any($1) and g.active and g.branch = $2`,
        [productIds, branch],
      );
      const chosen = await q<Selected>(
        `select o.id, o.name, o.price::float8 as price, g.id as "groupId", g.name as "group", g.purpose, g.multiple, g.required
         from options o join option_groups g on g.id = o.group_id where o.id = any($1) and g.branch = $2 and g.active`,
        [optionIds, branch],
      );
      if (chosen.rows.length !== optionIds.length) return { status: "error", message: "A choice on this order is no longer offered. Refresh the page." };

      // Each line's choices must belong to its own item, and follow single/required rules.
      for (const l of lines) {
        const picked = l.optionIds.map((id) => chosen.rows.find((c) => c.id === id)!);
        if (new Set(l.optionIds).size !== l.optionIds.length) return { status: "error", message: "A choice was picked twice." };
        const offered = links.rows.filter((x) => x.productId === l.productId);
        const name = products.rows.find((p) => p.id === l.productId)!.name;
        if (picked.some((c) => !offered.some((x) => x.groupId === c.groupId))) return { status: "error", message: `${name} does not offer one of the choices. Refresh the page.` };
        for (const g of offered) {
          const count = picked.filter((c) => c.groupId === g.groupId).length;
          if (count > 1 && !g.multiple) return { status: "error", message: `${name}: pick only one for ${g.name}.` };
          if (count === 0 && g.required) return { status: "error", message: `${name}: choose ${g.name}.` };
        }
      }

      const pIngredients = await productIngredients(q, productIds);
      const oIngredients = await optionIngredients(q, optionIds);
      const items = await lockItems(q, [...new Set([...pIngredients, ...oIngredients].map((g) => g.itemId))]);
      for (const g of [...pIngredients, ...oIngredients]) Object.assign(g, { itemUnit: items.get(g.itemId)!.unit, itemActive: items.get(g.itemId)!.active });
      for (const p of products.rows) {
        const problem = recipeProblem(pIngredients.filter((g) => g.productId === p.id));
        if (problem) return { status: "error", message: `${p.name} cannot be ordered: ${problem} Ask a Manager to update its recipe.` };
      }
      for (const o of chosen.rows) {
        const problem = oIngredients.filter((g) => g.optionId === o.id).find((g) => !g.itemActive || convert(g.quantity, g.unit, g.itemUnit) === null);
        if (problem) return { status: "error", message: `${o.name} cannot be ordered: ${problem.name} changed in stock. Ask a Manager to update it.` };
      }

      // Prices come from the database, never from the screen.
      const priced = lines.map((l) => {
        const product = products.rows.find((p) => p.id === l.productId)!;
        const picked = l.optionIds.map((id) => chosen.rows.find((c) => c.id === id)!);
        const parts = [...pIngredients.filter((g) => g.productId === l.productId), ...picked.flatMap((c) => oIngredients.filter((g) => g.optionId === c.id))];
        return { ...l, product, picked, parts, unitPrice: product.price, optionsPrice: round2(picked.reduce((s, c) => s + c.price, 0)) };
      });
      const money = orderMoney(priced, request.taxRate);
      if (Math.abs(money.total - request.expectedTotal) > 0.005) return { status: "error", message: "A price has changed. Refresh the page and check the total." };

      const needed = new Map<string, number>();
      for (const l of priced) for (const g of l.parts) needed.set(g.itemId, (needed.get(g.itemId) ?? 0) + convert(g.quantity, g.unit, g.itemUnit)! * l.quantity);
      for (const [id, amount] of needed) needed.set(id, round3(amount));
      const shortages = [...needed]
        .map(([id, amount]) => ({ name: items.get(id)!.name, unit: items.get(id)!.unit, needed: amount, available: items.get(id)!.quantity }))
        .filter((s) => s.needed > s.available);
      if (shortages.length && !request.confirmShort) return { status: "short", shortages };

      const day = `(now() at time zone $2)::date`;
      const made = await q<{ id: string; ticket: number }>(
        `insert into orders (branch, ticket, ticket_day, type, table_name, customer_name, customer_phone, note, status, subtotal, tax_rate, tax, total, token, created_by)
         select $1, coalesce(max(ticket), 0) + 1, ${day}, $3, $4, $5, $6, $7, 'new', $8, $9, $10, $11, $12, $13 from orders where branch = $1 and ticket_day = ${day}
         returning id, ticket`,
        [branch, request.timeZone, type, request.tableName, request.customerName, request.customerPhone, request.note, money.subtotal, request.taxRate, money.tax, money.total, token, userId],
      );
      const { id, ticket } = made.rows[0];
      await q(`insert into order_status_history (order_id, from_status, to_status, user_id) values ($1, null, 'new', $2)`, [id, userId]);
      for (const l of priced) {
        const { cost, complete } = recipeCost(l.parts);
        const item = await q<{ id: string }>(
          `insert into order_items (order_id, product_id, name, category, quantity, unit_price, options_price, unit_cost, cost_complete, instructions)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`,
          [id, l.product.id, l.product.name, l.product.category, l.quantity, l.unitPrice, l.optionsPrice, cost, complete, l.instructions],
        );
        for (const c of l.picked) await q(`insert into order_item_options (order_item_id, group_name, purpose, name, price) values ($1, $2, $3, $4, $5)`, [item.rows[0].id, c.group, c.purpose, c.name, c.price]);
      }
      for (const [itemId, amount] of needed) {
        const item = items.get(itemId)!;
        // Stock never goes below zero; what was missing is written in the history.
        const taken = Math.min(amount, item.quantity);
        const lack = round3(amount - taken);
        await move(q, itemId, -taken, "used", id, userId, `Order #${ticket}${lack > 0 ? ` • short by ${formatQuantity(lack)} ${item.unit}` : ""}`);
      }
      // Audio hook (not built yet): an order was just created. A sound or a notification for the Order page could go here.
      return { status: "done", id, ticket, total: money.total };
    });
  },

  async board(branches, { kitchen, minutes }) {
    const now = await query<{ now: number }>(`select (extract(epoch from now()) * 1000)::float8 as now`);
    const orders = await loadOrders(
      query,
      `o.branch = any($1) and (o.status in ('new', 'in_progress') or (o.status = 'completed' and ($2::int = 0 or o.completed_at > now() - make_interval(mins => $2::int))))`,
      [branches, kitchen ? minutes : 0],
      kitchen,
    );
    const unavailable: Board["unavailable"] = {};
    if (!kitchen && branches.length === 1) for (const p of await menuOf(query, branches[0])) if (p.unavailable) unavailable[p.id] = p.unavailable;
    return { now: now.rows[0].now, orders, unavailable };
  },

  async get(id, branches, { kitchen }) {
    if (!/^\d{1,18}$/.test(id)) return null;
    return (await loadOrders(query, "o.id = $1 and o.branch = any($2)", [id, branches], kitchen))[0] ?? null;
  },

  async move({ id, from, to, userId }, branches) {
    const problem = moveProblem(from, to);
    if (problem || from === to) return { status: "error", message: problem ?? "It is already there." };
    return transaction(async (q) => {
      const changed = await q<{ id: string }>(
        `update orders set status = $3, status_at = now(), cooked = cooked or $3 = 'in_progress',
           completed_at = case when $3 = 'completed' then now() else null end
         where id = $1 and status = $2 and branch = any($4) returning id`,
        [id, from, to, branches],
      );
      if (!changed.rows[0]) {
        const now = await q<{ status: Order["status"] }>(`select status from orders where id = $1 and branch = any($2)`, [id, branches]);
        return now.rows[0] ? { status: "stale", current: now.rows[0].status } : { status: "error", message: "That order is not there any more." };
      }
      await q(`insert into order_status_history (order_id, from_status, to_status, user_id) values ($1, $2, $3, $4)`, [id, from, to, userId]);
      return { status: "moved", to: to as "new" | "in_progress" | "completed" };
    });
  },

  cancel({ id, reason, userId }, branches) {
    return transaction(async (q) => {
      const found = await q<{ status: Order["status"]; ticket: number; cooked: boolean }>(
        `select status, ticket, cooked from orders where id = $1 and branch = any($2) for update`,
        [id, branches],
      );
      const order = found.rows[0];
      if (!order) return { status: "error", message: "That order is not there any more." };
      if (!["new", "in_progress", "completed"].includes(order.status)) return { status: "error", message: order.status === "paid" ? "A paid order cannot be cancelled." : "That order is already cancelled." };

      const taken = await q<{ itemId: string; change: number; unit: string }>(
        `select item_id as "itemId", change::float8 as change, unit from stock_movements where order_id = $1 and kind = 'used'`,
        [id],
      );
      const items = await lockItems(q, taken.rows.map((t) => t.itemId));
      for (const t of taken.rows) {
        const item = items.get(t.itemId)!;
        const back = convert(-t.change, t.unit, item.unit);
        if (back === null) {
          await move(q, t.itemId, 0, "received", id, userId, `Order #${order.ticket} cancelled • not put back, the unit changed from ${t.unit}`);
          continue;
        }
        const amount = round3(back);
        if (!order.cooked) {
          await move(q, t.itemId, amount, "received", id, userId, `Order #${order.ticket} cancelled • put back`);
        } else {
          // Cooking had started: the food is lost. Put back and written off, so the history shows both and Accounting counts the waste.
          await move(q, t.itemId, amount, "received", id, userId, `Order #${order.ticket} cancelled`);
          await move(q, t.itemId, -amount, "wasted", id, userId, `Order #${order.ticket} cancelled after cooking started`);
        }
      }
      await q(`update orders set status = 'cancelled', status_at = now(), cancelled_reason = $2, cancelled_at = now(), cancelled_by = $3 where id = $1`, [id, reason, userId]);
      await q(`insert into order_status_history (order_id, from_status, to_status, reason, user_id) values ($1, $2, 'cancelled', $3, $4)`, [id, order.status, reason, userId]);
      return { status: "done" };
    });
  },

  pay(request, branches) {
    const { id, token, method, userId } = request;
    return transaction(async (q) => {
      const found = await q<{ status: Order["status"]; branch: string; subtotal: number; taxRate: number; ticket: number }>(
        `select status, branch, subtotal::float8 as subtotal, tax_rate::float8 as "taxRate", ticket from orders where id = $1 and branch = any($2) for update`,
        [id, branches],
      );
      const order = found.rows[0];
      if (!order) return { status: "error", message: "That order is not there any more." };
      if (order.status === "paid") {
        // The same press arriving twice gets its receipt; anyone else is told.
        const same = await q(`select 1 from sales where order_id = $1 and token = $2`, [id, token]);
        if (!same.rows.length) return { status: "error", message: "This order is already paid." };
        return { status: "done", order: (await loadOrders(q, "o.id = $1", [id], false))[0] };
      }
      if (order.status !== "completed") return { status: "error", message: order.status === "cancelled" ? "That order was cancelled." : "Only a Completed order can be paid. The kitchen has not finished it." };

      const { discount, tip } = request;
      if (discount > order.subtotal) return { status: "error", message: "The discount is more than the order." };
      const money = payable(order.subtotal, order.taxRate, discount, tip);
      const received = method === "cash" ? request.received : money.due;
      if (received + 0.0001 < money.due) return { status: "error", message: "The cash received is less than the total." };
      const change = round2(received - money.due);

      await q(
        `insert into order_payments (order_id, method, subtotal, discount, discount_reason, tax, total, tip, received, change_given, paid_by)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [id, method, order.subtotal, discount, request.discountReason, money.tax, money.total, tip, received, change, userId],
      );
      // The sale is what the customer paid: tax and tip included. Sales and profit use the lines less the discount.
      const sale = await q<{ id: string }>(
        `insert into sales (branch, total, payment, token, created_by, order_id, discount, tax, tip) values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
        [order.branch, money.due, method, token, userId, id, discount, money.tax, tip],
      );
      const lines = await q<{ productId: string; name: string; category: string; quantity: number; price: number; cost: number; complete: boolean }>(
        `select product_id as "productId", name, category, quantity, (unit_price + options_price)::float8 as price, unit_cost::float8 as cost, cost_complete as complete from order_items where order_id = $1 order by id`,
        [id],
      );
      const shares = allocate(discount, lines.rows.map((l) => l.price * l.quantity));
      for (const [i, l] of lines.rows.entries())
        await q(
          `insert into sale_lines (sale_id, product_id, name, category, quantity, unit_price, unit_cost, cost_complete, discount) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [sale.rows[0].id, l.productId, l.name, l.category, l.quantity, l.price, l.cost, l.complete, shares[i]],
        );
      await q(`update orders set status = 'paid', status_at = now(), sale_id = $2 where id = $1`, [id, sale.rows[0].id]);
      await q(`insert into order_status_history (order_id, from_status, to_status, user_id) values ($1, 'completed', 'paid', $2)`, [id, userId]);
      return { status: "done", order: (await loadOrders(q, "o.id = $1", [id], false))[0] };
    });
  },

  async reports(branches, from, to, timeZone): Promise<Reports> {
    const day = (column: string) => `(${column} at time zone $4)::date between $2::date and $3::date`;
    const values = [branches, from, to, timeZone];
    const byType = await query<{ type: string; orders: number; sales: number }>(
      `select o.type, count(*)::int as orders, coalesce(sum(p.subtotal - p.discount), 0)::float8 as sales
       from orders o join order_payments p on p.order_id = o.id where o.branch = any($1) and ${day("p.paid_at")} group by o.type
       union all
       select 'quick', count(distinct s.id)::int, coalesce(sum(l.unit_price * l.quantity), 0)::float8
       from sales s join sale_lines l on l.sale_id = s.id where s.branch = any($1) and s.order_id is null and s.cancelled_at is null and ${day("s.created_at")}`,
      values,
    );
    const addons = await query<{ name: string; group: string; times: number; revenue: number }>(
      `select x.name, x.group_name as "group", sum(i.quantity)::int as times, sum(x.price * i.quantity)::float8 as revenue
       from order_item_options x join order_items i on i.id = x.order_item_id join orders o on o.id = i.order_id join order_payments p on p.order_id = o.id
       where o.branch = any($1) and x.purpose = 'addon' and ${day("p.paid_at")} group by x.name, x.group_name order by times desc, revenue desc limit 10`,
      values,
    );
    const kitchen = await query<{ orders: number; average: number | null; slowest: number | null; late: number }>(
      `select count(*)::int as orders, (avg(extract(epoch from o.completed_at - o.created_at)) / 60)::float8 as average,
         (max(extract(epoch from o.completed_at - o.created_at)) / 60)::float8 as slowest,
         count(*) filter (where o.completed_at - o.created_at > interval '15 minutes')::int as late
       from orders o where o.branch = any($1) and o.status in ('completed', 'paid') and o.completed_at is not null and ${day("o.completed_at")}`,
      values,
    );
    const cancelled = await query<Reports["cancelled"][number]>(
      `select o.id, o.ticket, (select b.name from branches b where b.id = o.branch) as "branchName", o.cancelled_at as at, u.name as who,
         o.cancelled_reason as reason, coalesce((select h.from_status from order_status_history h where h.order_id = o.id and h.to_status = 'cancelled' order by h.id desc limit 1), 'new') as status,
         o.cooked, o.total::float8 as total
       from orders o join users u on u.id = o.cancelled_by where o.branch = any($1) and o.status = 'cancelled' and ${day("o.cancelled_at")} order by o.cancelled_at desc limit 100`,
      values,
    );
    const k = kitchen.rows[0];
    return {
      byType: byType.rows,
      addons: addons.rows,
      kitchen: { orders: k.orders, averageMinutes: k.average, slowest: k.slowest, late: k.late },
      cancelled: cancelled.rows,
    };
  },
};
