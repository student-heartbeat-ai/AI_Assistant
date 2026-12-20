// Sample menu and orders so the Order page and Kitchen display have something
// to show. Everything is named "Demo ..." so it can be told apart and removed.
//   node scripts/demo-data.mjs seed     add the sample menu, stock and a few live orders
//   node scripts/demo-data.mjs remove   take the sample menu, stock and unpaid orders away again
// No sample order is paid, so sales and profit figures are not changed by it.
import pg from "pg";
import { connectionString } from "../lib/auth/connection.mjs";
import { restaurant } from "../lib/restaurant.ts";

const PREFIX = "Demo ";

// [name, unit, quantity, reorder level, cost per unit]
const STOCK = [
  ["Beef patty", "pieces", 60, 10, 90],
  ["Chicken fillet", "pieces", 60, 10, 80],
  ["Burger bun", "pieces", 120, 20, 20],
  ["Cheese slice", "pieces", 150, 20, 18],
  ["Lettuce", "g", 6000, 500, 0.4],
  ["Tomato", "g", 8000, 500, 0.3],
  ["Onion", "g", 8000, 500, 0.15],
  ["Special sauce", "ml", 6000, 500, 0.5],
  ["Pizza dough", "pieces", 50, 8, 60],
  ["Mozzarella", "g", 8000, 500, 1.2],
  ["Tomato sauce", "ml", 5000, 500, 0.3],
  ["Pepperoni", "g", 3000, 300, 1.5],
  ["BBQ sauce", "ml", 3000, 300, 0.6],
  ["Rice", "g", 20000, 2000, 0.25],
  ["Mixed greens", "g", 6000, 500, 0.5],
  ["Chickpeas", "g", 5000, 500, 0.35],
  ["Croutons", "g", 2000, 200, 0.8],
  ["Vanilla ice cream", "ml", 6000, 500, 0.4],
  ["Brownie", "pieces", 60, 8, 55],
  ["Cola can", "pieces", 120, 24, 70],
  ["Lemons", "pieces", 120, 20, 12],
  ["Sugar syrup", "ml", 5000, 500, 0.2],
  ["Tea bags", "pieces", 300, 50, 4],
  ["Mint", "g", 800, 100, 1.5],
];

// Recipes and prices. Quantities are in each stock item's own unit.
const ITEMS = [
  ["Burgers", "Classic Burger", 650, [["Beef patty", 1], ["Burger bun", 1], ["Lettuce", 20], ["Tomato", 30], ["Onion", 15], ["Special sauce", 20]], "burger"],
  ["Burgers", "Cheese Burger", 750, [["Beef patty", 1], ["Burger bun", 1], ["Cheese slice", 1], ["Lettuce", 20], ["Special sauce", 20]], "burger"],
  ["Burgers", "Chicken Burger", 700, [["Chicken fillet", 1], ["Burger bun", 1], ["Lettuce", 20], ["Tomato", 30], ["Special sauce", 20]], "burger"],
  ["Burgers", "Double Smash", 1150, [["Beef patty", 2], ["Burger bun", 1], ["Cheese slice", 2], ["Onion", 15], ["Special sauce", 25]], "burger"],
  ["Pizza", "Margherita", 1200, [["Pizza dough", 1], ["Mozzarella", 120], ["Tomato sauce", 80]], "pizza"],
  ["Pizza", "Pepperoni Pizza", 1500, [["Pizza dough", 1], ["Mozzarella", 120], ["Tomato sauce", 80], ["Pepperoni", 60]], "pizza"],
  ["Pizza", "BBQ Chicken Pizza", 1550, [["Pizza dough", 1], ["Mozzarella", 110], ["BBQ sauce", 70], ["Chicken fillet", 1]], "pizza"],
  ["Bowls", "Chicken Rice Bowl", 850, [["Rice", 200], ["Chicken fillet", 1], ["Mixed greens", 40], ["Special sauce", 20]], "bowl"],
  ["Bowls", "Veggie Bowl", 750, [["Rice", 200], ["Chickpeas", 80], ["Tomato", 40], ["Onion", 20], ["Mixed greens", 40]], "bowl"],
  ["Bowls", "Beef Bowl", 950, [["Rice", 200], ["Beef patty", 1], ["Onion", 20], ["Special sauce", 20]], "bowl"],
  ["Salads", "Garden Salad", 500, [["Mixed greens", 120], ["Tomato", 60], ["Onion", 20]], "salad"],
  ["Salads", "Chicken Caesar", 800, [["Mixed greens", 120], ["Chicken fillet", 1], ["Croutons", 25], ["Cheese slice", 1]], "salad"],
  ["Salads", "Chickpea Salad", 600, [["Chickpeas", 120], ["Tomato", 60], ["Onion", 25], ["Mixed greens", 50]], "salad"],
  ["Desserts", "Brownie", 350, [["Brownie", 1]], null],
  ["Desserts", "Ice Cream Cup", 300, [["Vanilla ice cream", 150]], null],
  ["Desserts", "Brownie Sundae", 550, [["Brownie", 1], ["Vanilla ice cream", 120]], null],
  ["Drinks", "Cola", 150, [["Cola can", 1]], null],
  ["Drinks", "Fresh Lemonade", 250, [["Lemons", 2], ["Sugar syrup", 40]], null],
  ["Drinks", "Iced Tea", 220, [["Tea bags", 2], ["Sugar syrup", 30], ["Lemons", 1]], null],
  ["Drinks", "Mint Margarita", 300, [["Lemons", 2], ["Mint", 8], ["Sugar syrup", 40]], null],
];

// [group, purpose, multiple, required, applies to, [choices: name, price, [ingredient, qty]]]
const GROUPS = [
  ["Spice level", "spice", false, true, ["burger", "pizza", "bowl"], ["Mild", "Medium", "Hot", "Extra hot"].map((n) => [n, 0, []])],
  ["Burger add-ons", "addon", true, false, ["burger"], [["Extra sauce", 50, [["Special sauce", 20]]], ["Double patty", 250, [["Beef patty", 1]]], ["Extra cheese", 80, [["Cheese slice", 1]]]]],
  ["Pizza add-ons", "addon", true, false, ["pizza"], [["Extra cheese", 150, [["Mozzarella", 50]]], ["Extra pepperoni", 180, [["Pepperoni", 30]]], ["Extra sauce", 50, [["Tomato sauce", 30]]]]],
  ["Bowl add-ons", "addon", true, false, ["bowl"], [["Extra sauce", 50, [["Special sauce", 20]]], ["Extra chicken", 250, [["Chicken fillet", 1]]]]],
  ["Removals", "removal", true, false, ["burger", "salad", "bowl"], [["No onions", 0, []], ["No tomato", 0, []], ["No lettuce", 0, []], ["No sauce", 0, []]]],
];

// Live orders: [status, minutes ago, type, where, note, lines [item, quantity, choices, instructions]]
const ORDERS = [
  ["new", 2, "dine_in", "Demo 1", "", [["Classic Burger", 2, ["Hot", "Double patty", "No onions"], "Well done please"], ["Cola", 1, [], ""]]],
  ["new", 5, "takeout", "Ayesha", "Pack the drinks separately", [["Margherita", 1, ["Medium", "Extra cheese"], ""]]],
  ["in_progress", 9, "dine_in", "Demo 2", "", [["Chicken Burger", 1, ["Mild"], ""], ["Garden Salad", 1, ["No tomato"], "Dressing on the side"]]],
  ["in_progress", 13, "delivery", "Bilal", "Ring the bell twice", [["Pepperoni Pizza", 1, ["Extra hot", "Extra pepperoni"], ""], ["Fresh Lemonade", 2, [], ""]]],
  ["completed", 8, "takeout", "Sara", "", [["Brownie Sundae", 1, [], "Extra chocolate sauce"], ["Iced Tea", 1, [], ""]]],
  ["completed", 11, "dine_in", "Demo 3", "", [["Veggie Bowl", 1, ["Medium", "No onions"], ""]]],
];

const day = `(now() at time zone '${restaurant.region.timeZone}')::date`;

export async function seedDemo(client) {
  const branch = (await client.query("select id from branches where active order by created_at, id limit 1")).rows[0]?.id;
  const owner = (await client.query("select id from users where role = 'owner' limit 1")).rows[0]?.id;
  if (!branch || !owner) return { skipped: "There is no open branch or Owner yet." };
  const have = await client.query("select 1 from products where branch = $1 and name like $2 limit 1", [branch, `${PREFIX}%`]);
  if (have.rowCount) return { skipped: "The demo menu is already there." };

  const categories = [...new Set(ITEMS.map((i) => i[0]))];
  for (const name of categories) await client.query("insert into menu_categories (name, demo) values ($1, true) on conflict do nothing", [name]);

  const stock = new Map();
  for (const [name, unit, quantity, reorder, cost] of STOCK) {
    const r = await client.query(
      `with added as (insert into stock_items (branch, name, category, unit, quantity, reorder_level, unit_cost, created_by) values ($1, $2, 'Other', $3, $4, $5, $6, $7) returning id, quantity, unit)
       insert into stock_movements (item_id, kind, change, quantity_after, unit, user_id, note) select id, 'opening', quantity, quantity, unit, $7, 'Demo stock' from added returning item_id`,
      [branch, PREFIX + name, unit, quantity, reorder, cost, owner],
    );
    stock.set(name, r.rows[0].item_id);
  }

  const products = new Map();
  const kinds = new Map();
  for (const [category, name, price, recipe, kind] of ITEMS) {
    const p = await client.query("insert into products (branch, name, category, price, created_by) values ($1, $2, $3, $4, $5) returning id", [branch, PREFIX + name, category, price, owner]);
    products.set(name, { id: p.rows[0].id, name: PREFIX + name, category, price, recipe });
    kinds.set(name, kind);
    for (const [ingredient, quantity] of recipe) {
      const unit = STOCK.find((s) => s[0] === ingredient)[1];
      await client.query("insert into product_ingredients (product_id, item_id, quantity, unit) values ($1, $2, $3, $4)", [p.rows[0].id, stock.get(ingredient), quantity, unit]);
    }
  }

  const choices = new Map();
  for (const [group, purpose, multiple, required, applies, list] of GROUPS) {
    const g = await client.query("insert into option_groups (branch, name, purpose, multiple, required, created_by) values ($1, $2, $3, $4, $5, $6) returning id", [branch, PREFIX + group, purpose, multiple, required, owner]);
    for (const [sort, [name, price, recipe]] of list.entries()) {
      const o = await client.query("insert into options (group_id, name, price, sort) values ($1, $2, $3, $4) returning id", [g.rows[0].id, name, price, sort]);
      choices.set(`${group}/${name}`, { id: o.rows[0].id, name, price, recipe, group: PREFIX + group, purpose });
      for (const [ingredient, quantity] of recipe)
        await client.query("insert into option_ingredients (option_id, item_id, quantity, unit) values ($1, $2, $3, $4)", [o.rows[0].id, stock.get(ingredient), quantity, STOCK.find((s) => s[0] === ingredient)[1]]);
    }
    let sort = 0;
    for (const [name, kind] of kinds) if (applies.includes(kind)) await client.query("insert into product_option_groups (product_id, group_id, sort) values ($1, $2, $3)", [products.get(name).id, g.rows[0].id, sort++]);
  }
  for (const name of ["Demo 1", "Demo 2", "Demo 3"]) await client.query("insert into dining_tables (branch, name) values ($1, $2) on conflict do nothing", [branch, name]);

  const pick = (item, names) => {
    const found = [];
    for (const n of names) {
      const hit = [...choices.entries()].find(([key]) => key.endsWith(`/${n}`) && applicable(item, key.split("/")[0]));
      if (!hit) throw new Error(`No choice ${n} for ${item}`);
      found.push(hit[1]);
    }
    return found;
  };
  const applicable = (item, group) => GROUPS.find((g) => g[0] === group)[4].includes(kinds.get(item));

  let made = 0;
  for (const [status, ago, type, where, note, lines] of ORDERS) {
    const priced = lines.map(([item, quantity, names, instructions]) => {
      const product = products.get(item);
      const picked = pick(item, names);
      return { product, quantity, instructions, picked, options: picked.reduce((s, c) => s + c.price, 0) };
    });
    const subtotal = priced.reduce((s, l) => s + (l.product.price + l.options) * l.quantity, 0);
    const rate = restaurant.region.salesTaxRate;
    const tax = Math.round(subtotal * rate) / 100;
    const started = status !== "new";
    const o = await client.query(
      `insert into orders (branch, ticket, ticket_day, type, table_name, customer_name, customer_phone, note, status, status_at, cooked, completed_at, subtotal, tax_rate, tax, total, token, created_at, created_by)
       select $1, coalesce(max(ticket), 0) + 1, ${day}, $2, $3, $4, $5, $6, $7, now() - make_interval(mins => $8::int), $9,
         case when $7 = 'completed' then now() - make_interval(mins => ($8::int - 5)) end, $10, $11, $12, $13, gen_random_uuid(), now() - make_interval(mins => $14::int), $15
       from orders where branch = $1 and ticket_day = ${day} returning id, ticket`,
      [branch, type, type === "dine_in" ? where : "", type === "dine_in" ? "" : where, type === "delivery" ? "0300-1234567" : "", note, status, status === "new" ? ago : Math.max(1, ago - 3), started, subtotal, rate, tax, subtotal + tax, ago, owner],
    );
    const { id, ticket } = o.rows[0];
    await client.query("insert into order_status_history (order_id, from_status, to_status, user_id, at) values ($1, null, 'new', $2, now() - make_interval(mins => $3::int))", [id, owner, ago]);
    if (started) await client.query("insert into order_status_history (order_id, from_status, to_status, user_id, at) values ($1, 'new', 'in_progress', $2, now() - make_interval(mins => $3::int))", [id, owner, Math.max(1, ago - 3)]);
    if (status === "completed") await client.query("insert into order_status_history (order_id, from_status, to_status, user_id, at) values ($1, 'in_progress', 'completed', $2, now() - make_interval(mins => $3::int))", [id, owner, Math.max(1, ago - 5)]);

    const need = new Map();
    for (const l of priced) {
      let cost = 0;
      const parts = [...l.product.recipe, ...l.picked.flatMap((c) => c.recipe)];
      for (const [ingredient, quantity] of parts) {
        need.set(ingredient, (need.get(ingredient) ?? 0) + quantity * l.quantity);
        cost += quantity * STOCK.find((s) => s[0] === ingredient)[4];
      }
      const item = await client.query(
        "insert into order_items (order_id, product_id, name, category, quantity, unit_price, options_price, unit_cost, cost_complete, instructions) values ($1, $2, $3, $4, $5, $6, $7, $8, true, $9) returning id",
        [id, l.product.id, l.product.name, l.product.category, l.quantity, l.product.price, l.options, cost, l.instructions],
      );
      for (const c of l.picked) await client.query("insert into order_item_options (order_item_id, group_name, purpose, name, price) values ($1, $2, $3, $4, $5)", [item.rows[0].id, c.group, c.purpose, c.name, c.price]);
    }
    for (const [ingredient, quantity] of need) {
      await client.query(
        `with changed as (update stock_items set quantity = quantity - $2::numeric where id = $1 returning id, quantity, unit)
         insert into stock_movements (item_id, kind, change, quantity_after, unit, note, user_id, order_id) select id, 'used', -$2::numeric, quantity, unit, $3, $4, $5 from changed`,
        [stock.get(ingredient), quantity, `Order #${ticket}`, owner, id],
      );
    }
    made++;
  }
  return { branch, items: ITEMS.length, stock: STOCK.length, orders: made };
}

/** Removes the demo menu and its unpaid orders. What was paid or used elsewhere is kept, hidden instead. */
export async function removeDemo(client) {
  const like = `${PREFIX}%`;
  const found = { orders: 0, products: 0, hiddenProducts: 0, stock: 0, hiddenStock: 0, groups: 0, tables: 0, categories: 0 };
  // Orders made of demo items that were never paid.
  const orders = await client.query(
    `select o.id from orders o where o.status <> 'paid' and exists (select 1 from order_items i where i.order_id = o.id and i.name like $1)
       and not exists (select 1 from order_items i where i.order_id = o.id and i.name not like $1)`,
    [like],
  );
  for (const { id } of orders.rows) {
    await client.query("delete from stock_movements where order_id = $1", [id]);
    await client.query("delete from order_item_options where order_item_id in (select id from order_items where order_id = $1)", [id]);
    await client.query("delete from order_items where order_id = $1", [id]);
    await client.query("delete from order_status_history where order_id = $1", [id]);
    await client.query("delete from orders where id = $1", [id]);
    found.orders++;
  }
  const attempt = async (name, sql, values) => {
    await client.query(`savepoint ${name}`);
    try {
      await client.query(sql, values);
      await client.query(`release savepoint ${name}`);
      return true;
    } catch (err) {
      if (err.code !== "23503") throw err;
      await client.query(`rollback to savepoint ${name}`);
      return false;
    }
  };
  for (const p of (await client.query("select id from products where name like $1", [like])).rows) {
    if (await attempt("p", "delete from products where id = $1", [p.id])) found.products++;
    else {
      await client.query("update products set active = false, available = false where id = $1", [p.id]);
      found.hiddenProducts++;
    }
  }
  const groups = await client.query("delete from option_groups where name like $1 returning id", [like]).catch(() => null);
  if (groups) found.groups = groups.rowCount;
  else {
    // Choices still referenced elsewhere: take them off the menu instead.
    await client.query("update option_groups set active = false where name like $1", [like]);
  }
  for (const s of (await client.query("select id from stock_items where name like $1", [like])).rows) {
    await client.query("delete from stock_movements where item_id = $1 and kind = 'opening'", [s.id]).catch(() => {});
    if (await attempt("s", "delete from stock_items where id = $1", [s.id])) found.stock++;
    else {
      await client.query("update stock_items set active = false where id = $1", [s.id]);
      found.hiddenStock++;
    }
  }
  found.tables = (await client.query("delete from dining_tables where name like $1", [like])).rowCount;
  found.categories = (
    await client.query(`delete from menu_categories c where c.demo and not exists (select 1 from products p where lower(p.category) = lower(c.name))`)
  ).rowCount;
  return found;
}

async function main() {
  const command = process.argv[2];
  if (command !== "seed" && command !== "remove") throw new Error("Use: node scripts/demo-data.mjs seed   or   node scripts/demo-data.mjs remove");
  process.loadEnvFile(".env.local");
  const client = new pg.Client({ connectionString: connectionString((process.env.DATABASE_URL ?? "").trim()) });
  await client.connect();
  try {
    await client.query("begin");
    const result = command === "seed" ? await seedDemo(client) : await removeDemo(client);
    await client.query("commit");
    console.log(command === "seed" ? "Demo data:" : "Demo data removed:", JSON.stringify(result));
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    await client.end();
  }
}

if (process.argv[1]?.endsWith("demo-data.mjs")) main().catch((err) => (console.error(err.message), process.exit(1)));
