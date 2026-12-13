---
name: deploy-website
description: Deploy a website in this repository (a site under sites/, or web) to Vercel and map a domain to it. Redeploys if a Vercel project already exists, otherwise guides through creating one. Use when the user wants to deploy, publish, redeploy, put a site online, or connect a domain.
argument-hint: "<folder-name> [domain]"
---

# Deploy a website to Vercel

Request: `$ARGUMENTS`

Deploying makes the site public, and creating projects or changing domains affects the user's account. Before each of those, say what will happen and get a yes. A yes for one does not cover the next. Invoking this skill with a folder name is enough to redeploy an already linked project; say so as you do it.

## 1. Find the site

From the repository root: `sites/<name>`, then `<name>` itself (such as `web`). It needs a `package.json` with a `build` script. If no name was given or nothing matches, list the choices and ask. Run every command below from inside that folder.

## 2. Check the tools and account

- `vercel --version`. If missing: `npm install -g vercel`.
- `vercel whoami`. If not logged in, ask the user to run `vercel login` in their terminal and wait.
- `vercel teams ls` to get the team slug. If there is more than one, ask which.

## 3. Detect an existing project

1. `.vercel/project.json` exists: confirm it is still valid with `vercel project inspect`. If so, this is a **redeploy**: go to step 5, then deploy.
2. Not linked: run `vercel project ls` and look for a project matching the folder name or the domain. If one looks right, ask whether it is this site. If yes: `vercel link --yes --project <project> --team <slug>`, then continue as a redeploy.
3. Nothing matches: this is a **first deployment**: step 4.

Never link a folder to a project that serves a different site; a deploy would replace it.

## 4. Create the project (first deployment only)

Ask for the project name (default: the folder name; lowercase letters, digits, hyphens). Then:

```bash
vercel project add <name>
vercel link --yes --project <name> --team <slug>
```

A project created this way has no framework preset, and a Next.js deploy then fails with "Output Directory public is empty". For a Next.js site, add `vercel.json` in its folder before deploying:

```json
{ "framework": "nextjs" }
```

Mention once that Vercel's free Hobby plan is for non-commercial use, so a site that sells services may need a paid plan.

## 5. Check before deploying

- `npm run build`. Fix errors first.
- Environment variables: search the code for `process.env.`. Compare with `vercel env ls`. For each missing one, give the user the command `vercel env add <NAME> production` to run themselves. Never print, read aloud or pass secret values on a command line.
- Placeholders such as `[phone number]` still in the pages: list them and ask whether to deploy anyway.

## 6. Deploy

```bash
vercel --prod --yes
```

If the user wants to look first, run `vercel` for a preview link instead. Then request the production URL with `curl` and check for a 200 and the expected page title. A redeploy ends here unless a domain was asked for.

## 7. Map a domain

Skip if the project already has the domain (`vercel project inspect`, `vercel domains ls`). Otherwise ask which domain, or whether to keep the `.vercel.app` address. The user must already own it; if not, they need to buy it first. Never buy a domain for them.

1. **Look at current DNS** before changing anything: `nslookup -type=NS <domain>`, `-type=MX <domain>`, `-type=A <domain>`, and `-type=CNAME www.<domain>`. Tell the user if the domain already serves a site or receives email.
2. `vercel domains add <domain> <project>`. Add `www.<domain>` too if they want it. Do not use `--force` without asking: it takes the domain away from another project.
3. `vercel domains verify <domain>` (its `records` list has the current values) and `vercel domains inspect <domain>`, then give the user the exact records Vercel asks for, as a table of type, name and value. Use its output, not remembered IP addresses.
4. The user adds those records where the domain's DNS is managed (the registrar or DNS host shown by the nameservers). Recommend adding only those records, **not** switching nameservers, because switching can break email unless the MX and other records are copied over first. Leave MX and TXT records alone.
5. When they say it is done, check with `nslookup` and `vercel domains inspect`, then `curl https://<domain>`. DNS changes and the certificate can take a while; report what is pending instead of waiting in a loop.

If the site uses Google sign-in or other OAuth or webhooks (as `web` does), the new address must also be added in that provider's settings.

## 8. Report

State the live URL, the project name, whether it was created or redeployed, and anything still waiting on the user.
