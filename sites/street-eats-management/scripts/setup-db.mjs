// Creates the sign-in, stock, sales, purchasing, accounting, menu, order and voice command tables and the one Owner. Safe to run again.
//   node scripts/setup-db.mjs                 create what is missing
//   node scripts/setup-db.mjs --reset-master  also set the Owner's username, name
//                                             and password back to .env.local's
import { readFileSync } from "node:fs";
import pg from "pg";
import { restaurant } from "../lib/restaurant.ts";
import { connectionString } from "../lib/auth/connection.mjs";
import { hashPassword, MIN_PASSWORD, verifyPassword } from "../lib/auth/password.mjs";

process.loadEnvFile(".env.local");
const env = (name) => (process.env[name] ?? "").trim();
const username = env("MASTER_USERNAME").toLowerCase();
const name = env("MASTER_NAME");
const password = process.env.MASTER_PASSWORD ?? "";

async function main() {
  if (env("DATABASE_TYPE") !== "postgres") throw new Error("DATABASE_TYPE must be postgres for this site");
  if (!env("DATABASE_URL") || !/^[a-z0-9._-]{3,30}$/.test(username) || !name || password.length < MIN_PASSWORD)
    throw new Error("Fill in DATABASE_URL, MASTER_USERNAME, MASTER_NAME and MASTER_PASSWORD in .env.local");

  const client = new pg.Client({ connectionString: connectionString(env("DATABASE_URL")) });
  await client.connect();
  try {
    // Never build on top of another site's tables.
    const other = await client.query(
      `select 1 from information_schema.tables t where t.table_schema = current_schema() and t.table_name = 'users'
       and not exists (select 1 from information_schema.columns c where c.table_schema = t.table_schema and c.table_name = 'users' and c.column_name = 'branch')`,
    );
    if (other.rowCount) throw new Error("This database already has a different users table. Use a new database. Nothing was changed.");

    await client.query(readFileSync(new URL("../lib/auth/schema.sql", import.meta.url), "utf8"));
    await client.query(readFileSync(new URL("../lib/auth/roles.sql", import.meta.url), "utf8"));
    await client.query(readFileSync(new URL("../lib/stock/schema.sql", import.meta.url), "utf8"));
    await client.query(readFileSync(new URL("../lib/sales/schema.sql", import.meta.url), "utf8"));
    await client.query(readFileSync(new URL("../lib/branches/schema.sql", import.meta.url), "utf8"));
    await client.query(readFileSync(new URL("../lib/purchasing/schema.sql", import.meta.url), "utf8"));
    await client.query(readFileSync(new URL("../lib/accounting/schema.sql", import.meta.url), "utf8"));
    await client.query(readFileSync(new URL("../lib/menu/schema.sql", import.meta.url), "utf8"));
    await client.query(readFileSync(new URL("../lib/orders/schema.sql", import.meta.url), "utf8"));
    await client.query(readFileSync(new URL("../lib/voice/schema.sql", import.meta.url), "utf8"));
    console.log("Tables are ready: users, sessions, login_attempts, stock_items, stock_movements, products, product_ingredients, sales, sale_lines, branches, suppliers, purchases, purchase_lines, supplier_payments, expenses, cash_entries, day_closes, menu_categories, product_images, option_groups, options, option_ingredients, product_option_groups, dining_tables, orders, order_items, order_item_options, order_status_history, order_payments, voice_commands");
    // Only an empty list is filled, so categories changed in the app stay as they are.
    if (!(await client.query("select 1 from menu_categories limit 1")).rowCount) {
      for (const name of restaurant.menu.categories) await client.query("insert into menu_categories (name) values ($1)", [name]);
      console.log(`Menu categories added: ${restaurant.menu.categories.join(", ")}`);
    }
    // Only an empty list is filled, so branches renamed in the app stay as they are.
    if (!(await client.query("select 1 from branches limit 1")).rowCount) {
      for (const b of restaurant.branches) await client.query("insert into branches (id, name) values ($1, $2)", [b.id, b.name]);
      console.log(`Branches added: ${restaurant.branches.map((b) => b.name).join(", ")}`);
    }

    const columns = "id, username, password_hash";
    let owner = (await client.query(`select ${columns} from users where role = 'owner'`)).rows[0];
    if (!owner) {
      owner = (
        await client.query(
          `insert into users (username, name, role, password_hash, must_change_password) values ($1, $2, 'owner', $3, false) returning ${columns}`,
          [username, name, await hashPassword(password)],
        )
      ).rows[0];
      console.log("Owner created");
    } else if (process.argv.includes("--reset-master")) {
      owner = (
        await client.query(`update users set username = $2, name = $3, password_hash = $4, active = true where id = $1 returning ${columns}`, [
          owner.id,
          username,
          name,
          await hashPassword(password),
        ])
      ).rows[0];
      await client.query("delete from sessions where user_id = $1", [owner.id]);
      console.log("Owner reset from .env.local");
    } else {
      console.log("Owner already exists and was left unchanged");
    }
    const matches = owner.username === username && (await verifyPassword(password, owner.password_hash));
    console.log(`.env.local username and password match the stored Owner: ${matches ? "yes" : "NO"}`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Setup failed:", err.message);
  process.exitCode = 1;
});
