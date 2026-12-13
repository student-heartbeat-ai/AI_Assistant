---
name: database-login
description: Add a database and a sign-in system with roles to a website in this repository. Works with PostgreSQL, SQL Server or MongoDB, creates a master user from .env.local, lets the master and admins manage users, and shows each role its own landing page. Use when the user wants to add login, sign-in, user accounts, roles, a members area or a database to a site.
argument-hint: "<folder-name>"
---

# Add a database and login

Request: `$ARGUMENTS`

## 1. Get the site

`sites/<name>`, then `<name>` itself. If missing or unmatched, list the choices and ask. Follow its `AGENTS.md` and read the guides on authentication, `proxy.ts` and cookies in `node_modules/next/dist/docs/`.

If the site already has sign-in or a `users` table (`web` has both), stop, describe what is there and ask before changing anything.

## 2. Agree roles and landing pages

Ask, and wait for the answer. Offer these defaults:

| Role | Can manage | Landing page at first |
|---|---|---|
| Master | admins, users, members | List of all users, add user |
| Admin | users, members | List of all users, add user |
| User | nothing | Welcome message |
| Member | nothing | "You are in the members area. Updates are coming soon." |

- Which roles are needed, with what names? Master always exists and there is exactly one.
- For each role, what should the landing page show at first? Build only what they ask for.
- May admins create or disable other admins? Default: no.
- Should user and member see anything different from each other?

Repeat the agreed table back before building.

## 3. Settings

From the site folder:

```bash
node ../../.claude/skills/database-login/check-env.mjs
```

It adds missing settings to `.env.local` (where Next.js keeps local secrets) as empty values: `DATABASE_TYPE`, `DATABASE_URL`, `MASTER_EMAIL`, `MASTER_PASSWORD`. If it says NOT READY, tell the user what to fill in and **stop until they have**, then run it again. They type the values into the file themselves: never ask for them in chat, print them or commit them.

## 4. Back up and install

Copy `app/`, `lib/` and `package.json` to `.backup/<site>-<timestamp>/` at the repository root. Install only the driver for the chosen type: `pg`, `mssql` or `mongodb`. Changing database type later means running this skill again; it does not move existing accounts.

## 5. Database

- `lib/auth/store.ts`: one interface for users, sessions and sign-in attempts, plus one adapter for the chosen database. Parameterized queries only. Reuse connections, since the host may be serverless.
- Users: id, email (unique, stored lower case), name, password hash, role, active, must change password, created at, created by. Sessions: hash of the token, user, expiry. Sign-in attempts: email, time, success.
- `scripts/setup-db.mjs`: creates tables or collections and indexes if absent, and creates the master from `MASTER_EMAIL` and `MASTER_PASSWORD`. Safe to run again. It must not overwrite an existing master's password unless run with `--reset-master`.
- **Always run it as part of this skill**, so the master user is written and the user can sign in the first time. Say which database type it writes to and what it creates, then run it. Stop and ask only if tables with those names already exist: do not alter or drop them.
- Confirm the master is stored and that `MASTER_PASSWORD` verifies against it, printing neither.

## 6. Sign-in and roles

- Passwords: hashed with `scrypt` from `node:crypto`, a random salt each, compared with `timingSafeEqual`. At least 12 characters.
- Sessions: a random token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie; only its hash in the database, with an expiry. Sign out deletes it. Disabling a user, changing their role or resetting their password ends their sessions.
- One message for every failed sign-in. Limit repeated failures.
- **Check the role on the server in every protected page, action and API route**, from the database. Hiding a link or checking only in `proxy.ts` is not protection.
- No public sign-up. A creator sets a temporary password, which must be changed at first sign-in.
- Nobody can disable, demote or delete the master, or give anyone the master role. Nobody can create or change a role they are not allowed to manage. Disable accounts instead of deleting them.
- Permissions live in one place (`lib/auth/roles.ts`) so roles are easy to add.

## 7. Pages

In the site's existing design, and usable on phones:

- `/login`, reached from the header and the mobile menu
- `/account`, showing the landing page for the signed-in role, with sign out and change password
- For roles that manage users: a list (name, email, role, active) and a form to add, disable, re-enable and reset

If the site has several languages (`app/[lang]`), add every new string to each dictionary and keep its address scheme. With `cacheComponents`, read the session cookie inside `<Suspense>`. Signed-in pages must never be cached for other visitors or indexed by search engines.

## 8. Test

`npm run build && npm run lint`, then use the `run-website` skill. Check without creating accounts or sessions: pages load, `/account` sends a signed-out visitor to `/login`, a made-up email with a wrong password is refused (delete that attempt record), and existing pages and payments still work.

The user signs in as master and tests the roles themselves; give them short steps for it. Create temporary test accounts only if they ask you to test the roles, and remove them afterwards.

## 9. Deploying

Only when asked, using the `deploy-website` skill. The host needs `DATABASE_TYPE` and `DATABASE_URL`; the master settings are only for the setup script, so do not upload them. The database must accept connections from the host, over TLS. Say whether local and live share one database, and recommend separate ones.

The site now stores personal data, so recommend updating the privacy policy and publish the wording only once the user approves it.

## 10. Report

Give the roles and what each sees, how to run the setup script, what was tested, and what is left, such as password reset by email, which this skill does not add.
