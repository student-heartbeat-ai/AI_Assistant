// Creates the sign-in tables and the head of household. Safe to run again.
//   node scripts/setup-db.mjs                 create what is missing
//   node scripts/setup-db.mjs --reset-master  also set the head of household's
//                                             username and password back to .env.local's
import { readFileSync } from "node:fs";
import pg from "pg";
import { connectionString } from "../lib/auth/connection.mjs";
import { hashPassword, MIN_PASSWORD, verifyPassword } from "../lib/auth/password.mjs";

process.loadEnvFile(".env.local");
const env = (name) => (process.env[name] ?? "").trim();
const username = env("MASTER_USERNAME").toLowerCase();
const password = process.env.MASTER_PASSWORD ?? "";

async function main() {
  if (env("DATABASE_TYPE") !== "postgres") throw new Error("DATABASE_TYPE must be postgres for this site");
  if (!env("DATABASE_URL") || !username || password.length < MIN_PASSWORD)
    throw new Error("Fill in DATABASE_URL, MASTER_USERNAME and MASTER_PASSWORD in .env.local");

  const client = new pg.Client({ connectionString: connectionString(env("DATABASE_URL")) });
  await client.connect();
  try {
    // Never build on top of another site's tables.
    const other = await client.query(
      `select 1 from information_schema.tables t where t.table_schema = current_schema() and t.table_name = 'users'
       and not exists (select 1 from information_schema.columns c where c.table_schema = t.table_schema and c.table_name = 'users' and c.column_name = 'username')`,
    );
    if (other.rowCount) throw new Error("This database already has a different users table. Use a new database. Nothing was changed.");

    await client.query(readFileSync(new URL("../lib/auth/schema.sql", import.meta.url), "utf8"));
    await client.query(readFileSync(new URL("../lib/board/schema.sql", import.meta.url), "utf8"));
    console.log("Tables are ready: users, sessions, login_attempts, plans, plan_people, chores, chore_done, star_awards, star_goal, notes");

    let head = (await client.query("select id, username, password_hash from users where role = 'head'")).rows[0];
    if (!head) {
      const name = username.charAt(0).toUpperCase() + username.slice(1);
      head = (
        await client.query(
          "insert into users (username, name, role, password_hash, must_change_password) values ($1, $2, 'head', $3, false) returning id, username, password_hash",
          [username, name, await hashPassword(password)],
        )
      ).rows[0];
      console.log("Head of household created");
    } else if (process.argv.includes("--reset-master")) {
      head = (
        await client.query("update users set username = $2, password_hash = $3, active = true where id = $1 returning id, username, password_hash", [
          head.id,
          username,
          await hashPassword(password),
        ])
      ).rows[0];
      await client.query("delete from sessions where user_id = $1", [head.id]);
      console.log("Head of household reset from .env.local");
    } else {
      console.log("Head of household already exists and was left unchanged");
    }
    const matches = head.username === username && (await verifyPassword(password, head.password_hash));
    console.log(`.env.local username and password match the stored account: ${matches ? "yes" : "NO"}`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Setup failed:", err.message);
  process.exitCode = 1;
});
