---
name: new-website
description: Create a new bare-bones Next.js website with a good-looking landing page. Asks a few questions (site, type, style/template, content), scaffolds it under sites/<folder>, and verifies that it builds. Use when the user wants to create, start or scaffold a new website or landing page.
argument-hint: "[folder-name]"
---

# New website

Creates `sites/<folder>/` at the repository root: a standalone Next.js app with one landing page. It never touches `web/` or `scripts/`.

## 1. Ask

Skip anything the user already said (including `$ARGUMENTS`, a suggested folder name).

First ask in plain chat, in one message, and wait for the reply:
1. What is the website called, and what is it about, in a sentence or two?
2. Who is it for, and what should a visitor do (contact, sign up, book, buy, just read)?
3. Any real content to include: services or products, prices, contact details, logo or images?

Then use AskUserQuestion for:
- **Type**: Business/services, Product/SaaS, Portfolio/personal, Local business (restaurant, shop, clinic).

Then pick the design by following the `choose-template` skill (`.claude/skills/choose-template/SKILL.md`), which shows a visual gallery. The user may instead describe a look, or give a reference site or screenshot.

If the user says "you decide", pick sensible values and state them.

## 2. Scaffold

Folder name: lowercase letters, digits and hyphens, from the site name. If `sites/<folder>` already exists, stop and ask. Never overwrite it.

From the repository root:

```bash
mkdir -p sites && cd sites && npx --yes create-next-app@latest <folder> --ts --tailwind --eslint --app --no-src-dir --import-alias "@/*" --use-npm --disable-git --yes
```

Then read `sites/<folder>/AGENTS.md` if it was generated, and follow it: this Next.js version may differ from what you remember, and its docs are in `node_modules/next/dist/docs/`.

## 3. Build the landing page

Replace the starter page. Keep it bare-bones: no database, login, CMS, API routes or extra packages unless asked.

- Edit `app/page.tsx`, `app/layout.tsx` (title and description) and `app/globals.css` (colors and fonts as theme tokens).
- Sections: header with navigation, hero with one clear call to action, three or so sections that suit the type (services, features, work, menu, hours), contact, footer. Put each in `app/components/` if `page.tsx` gets long.
- Design it for this business: its own palette and font pairing via `next/font/google`, generous spacing, good contrast, and a layout that works at phone width. Make the four styles look clearly different from each other, not one layout recolored.
- Use inline SVG or CSS for artwork unless the user supplied images (copy those into `public/`).
- Do not invent testimonials, client names, statistics, prices, addresses or phone numbers. Use an obvious placeholder such as `[phone number]` and list the placeholders at the end.
- A contact form has nowhere to send without a backend, so use a `mailto:` link unless the user asks for a form.
- Remove the unused starter SVGs in `public/`.
- Do not call `new Date()` during render (for example for the footer year): newer Next.js templates enable `cacheComponents`, and the build fails. Write the year as text.

## 4. Verify

```bash
cd sites/<folder> && npm run build && npm run lint
```

Fix any errors before reporting.

## 5. Report

Tell the user the folder, what is on the page, which placeholders need real values, and that `/run-website <folder>` opens it locally. Do not deploy unless asked.
