---
name: build-functionality-users
description: Build a feature for signed-in users of a website in this repository (for one role or several), using its database, a third-party service or both, from a plain-language description. Give the site's folder name and what it should do. Use when the user wants members, users or admins to be able to do or see something new, such as bookings, uploads, lessons, messages, progress tracking or an integration.
argument-hint: "<folder-name> <what it should do>"
---

# Build functionality for users

Request: `$ARGUMENTS`

## 1. Get the site and what exists

- Site: `sites/<name>`, then `<name>` itself. If missing or unmatched, list the choices and ask. If no functionality was described, ask for it.
- Read its `AGENTS.md`, the sign-in code (`lib/auth/`: roles, session, store, schema), `/account` and the dictionaries. Read the relevant guides in `node_modules/next/dist/docs/`: this version may differ from what you remember.
- If the site has no sign-in and the feature needs it, say so and offer the `database-login` skill first. Do not invent a second sign-in system.

## 2. Make the instructions clear

Work out the answers below from the request and the code. Ask only about what is still open, in one round, with a recommended answer for each.

- Which roles can use it? For each: what can they see, add, change and delete?
- Whose records can each person see: their own, or everyone's? Who manages them?
- What is stored, and what happens to it when an account is disabled?
- Third-party service: which one, what is sent to it, does it cost money, is there a test mode?
- What does "done" look like? One example of someone using it.

Then show a short plan: screens, who can do what, new tables, services and settings, and what is left out. **Build after the user agrees.** If the request already answers everything and changes no database table, costs nothing and sends nothing outside, state the plan and go ahead.

## 3. Settings for services

Add each new setting to `.env.local` as an empty value with a comment saying where to get it, without changing existing ones. Check git ignores the file. The user types secrets into the file: never ask for them in chat, print them, commit them or send them to the browser (no `NEXT_PUBLIC_` for secrets). Wait until they say it is filled in.

Use the service's current official documentation, and its package types, not memory. If the docs do not show that it can do what was asked, say so before building.

## 4. Back up and build

Copy `app/`, `lib/`, `dictionaries/` and `package.json` to `.backup/<site>-<timestamp>/` at the repository root.

- **Database:** only add (`create table if not exists`, new nullable columns) in `lib/auth/schema.sql` or a new schema file that the setup script also runs. Use the site's database type, with parameterized queries behind the store interface. Say what will be created and get a yes before running it. Renaming, dropping or rewriting existing data needs its own explicit yes, after saying what would be lost.
- **Permissions:** every page, action and route checks the signed-in user, their role and that the record is theirs (or their role may see it), on the server. An id from the browser proves nothing. Keep the rules in one file.
- **Services:** call them from the server. Set timeouts, show a clear message when they fail, and verify webhook signatures. Make repeated requests safe where money or messages are involved.
- **Uploads:** limit size and type, store them privately, and serve them only after the same permission check.
- **Pages:** under `/account/<feature>`, linked from the account page only for roles that may use it, in the site's design, usable on phones.
- **Languages:** add every new string to each dictionary. Never translate or retype scripture.

## 5. Test

`npm run build && npm run lint`, then use the `run-website` skill. Check that signed-out visitors and roles without access are refused, and that existing pages, sign-in and payments still work. Use only a service's test mode; anything that would send a real message or charge needs a yes first.

Do not create accounts or sessions, or sign in as the master, unless the user asks. Give them short steps to try each role themselves.

## 6. Report

What was built and who can use it, new tables and settings, what was tested and what was not, and what the user must do next. If personal data or a new service is involved, suggest the wording to add to the privacy policy and publish it only once approved. Deploy only when asked, using the `deploy-website` skill, after adding new settings to the host.
