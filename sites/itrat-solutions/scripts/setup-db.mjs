// Creates the sign-in tables and the one master user. Safe to run again.
//   node scripts/setup-db.mjs                 create what is missing
//   node scripts/setup-db.mjs --reset-master  also set the master's email and
//                                             password back to .env.local's
import { readFileSync } from "node:fs";
import pg from "pg";
import { connectionString } from "../lib/auth/connection.mjs";
import { hashPassword, MIN_PASSWORD } from "../lib/auth/password.mjs";

process.loadEnvFile(".env.local");
const env = (name) => (process.env[name] ?? "").trim();
const email = env("MASTER_EMAIL").toLowerCase();
const password = process.env.MASTER_PASSWORD ?? "";

async function main() {
  if (env("DATABASE_TYPE") !== "postgres") throw new Error("DATABASE_TYPE must be postgres for this site");
  if (!env("DATABASE_URL") || !email || password.length < MIN_PASSWORD) throw new Error("Fill in DATABASE_URL, MASTER_EMAIL and MASTER_PASSWORD in .env.local");

  const client = new pg.Client({ connectionString: connectionString(env("DATABASE_URL")) });
  await client.connect();
  try {
    await client.query(readFileSync(new URL("../lib/auth/schema.sql", import.meta.url), "utf8"));
    await client.query(readFileSync(new URL("../lib/slides/schema.sql", import.meta.url), "utf8"));
    await client.query(readFileSync(new URL("../lib/meetings/schema.sql", import.meta.url), "utf8"));
    console.log("Tables are ready: users, sessions, login_attempts, home_slides, meetings, meeting_members, meeting_join_attempts");

    const master = (await client.query("select id from users where role = 'master'")).rows[0];
    if (!master) {
      await client.query(
        "insert into users (email, name, role, password_hash, must_change_password) values ($1, 'Master', 'master', $2, false)",
        [email, await hashPassword(password)],
      );
      console.log("Master user created");
    } else if (process.argv.includes("--reset-master")) {
      await client.query("update users set email = $2, password_hash = $3, active = true where id = $1", [master.id, email, await hashPassword(password)]);
      await client.query("delete from sessions where user_id = $1", [master.id]);
      console.log("Master email and password reset from .env.local");
    } else {
      console.log("Master user already exists and was left unchanged");
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Setup failed:", err.message);
  process.exitCode = 1;
});
