// Run from a site folder. Adds any missing login settings to .env.local as empty
// values, never changes one that is already there, and reports what still needs
// filling in. Values are never printed.
//   node ../../.claude/skills/database-login/check-env.mjs

import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { parseEnv } from "node:util";

const FILE = ".env.local";
const FIELDS = {
  DATABASE_TYPE: "postgres, sqlserver or mongodb",
  DATABASE_URL: "connection string for that database",
  MASTER_EMAIL: "email address the master user signs in with",
  MASTER_PASSWORD: "at least 12 characters",
};

const text = existsSync(FILE) ? readFileSync(FILE, "utf8") : "";
const env = parseEnv(text);

const missing = Object.keys(FIELDS).filter((name) => !(name in env));
if (missing.length) {
  const block = missing.map((name) => `# ${FIELDS[name]}\n${name}=`).join("\n");
  appendFileSync(FILE, `${text && !text.endsWith("\n") ? "\n" : ""}\n# Login and database\n${block}\n`);
  console.log(`Added empty to ${FILE}: ${missing.join(", ")}`);
}

const value = (name) => (env[name] ?? "").trim();
const URL_FORMS = {
  postgres: /^postgres(ql)?:\/\/.+/i,
  sqlserver: /^(sqlserver|mssql):\/\/.+|^server=.+;/i,
  mongodb: /^mongodb(\+srv)?:\/\/.+/i,
};

const problems = [];
for (const name of Object.keys(FIELDS)) if (!value(name)) problems.push(`${name} is empty: ${FIELDS[name]}`);

const type = value("DATABASE_TYPE");
if (type && !URL_FORMS[type]) problems.push("DATABASE_TYPE must be exactly postgres, sqlserver or mongodb");
if (URL_FORMS[type] && value("DATABASE_URL") && !URL_FORMS[type].test(value("DATABASE_URL")))
  problems.push(`DATABASE_URL does not look like a ${type} connection string`);
if (value("MASTER_EMAIL") && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value("MASTER_EMAIL")))
  problems.push("MASTER_EMAIL is not an email address");
if (value("MASTER_PASSWORD") && value("MASTER_PASSWORD").length < 12)
  problems.push("MASTER_PASSWORD is shorter than 12 characters");

try {
  execFileSync("git", ["check-ignore", "-q", FILE], { stdio: "ignore" });
} catch (err) {
  if (err.status === 1) problems.push(`${FILE} is NOT ignored by git: add it to .gitignore before filling it in`);
}

console.log(problems.length ? `NOT READY\n- ${problems.join("\n- ")}` : "OK: all settings are filled in");
process.exitCode = problems.length ? 1 : 0;
