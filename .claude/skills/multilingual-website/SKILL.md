---
name: multilingual-website
description: Add languages and a language switcher to a website in this repository, given the site's folder name and the languages (for example "itrat-solutions Urdu Arabic"). Handles translation, right-to-left scripts and existing links. Use when the user wants to make a site multilingual, translate a site, add a language or add a language switcher.
argument-hint: "<folder-name> <language> [language...]"
---

# Make a website multilingual

## 1. Get the site and languages

- Site: `sites/<name>`, then `<name>` itself (such as `web`). If missing or unmatched, list the choices and ask.
- Languages: from the request; ask if none were given. Map each to a code (`en`, `ur`, `ar`, `fr`...). The language already on the site is the default and stays unless the user says otherwise.
- If the site already has `app/[lang]`, only add the new languages: go to step 4.

For `web`, warn first that moving routes touches sign-in and protected pages, and get a yes.

## 2. Agree the content rules

Tell the user, and ask about anything that applies to this site:

- **Translations you write are drafts.** A native speaker should check them before the site goes public. Offer to use their own translations instead.
- **Scripture and religious text:** never translate or retype it yourself. Keep the original as it is, and for each language use a published translation the user chooses, copied from a source they provide or approve, with its attribution. Until then, leave the existing translation.
- **Legal pages** (refund, privacy, terms): recommend keeping the default language as the binding version and saying so on translated pages, unless a qualified person has reviewed the translation.
- **Not translated:** brand name, email, links, prices and amounts. Ask whether to translate plan and product names.

Do not add, drop or improve claims, prices or terms while translating.

## 3. Restructure

Read the site's `AGENTS.md` and `node_modules/next/dist/docs/app/guides/internationalization.md` first: the installed Next.js version may differ from what you remember (the request hook is `proxy.ts`, not `middleware.ts`).

Back up `app/` and `lib/` to `.backup/<site>-<timestamp>/` at the repository root.

- Move pages and the root layout under `app/[lang]/`. API routes, `globals.css` and icons stay where they are. Add `generateStaticParams` for the languages and call `notFound()` for any other value.
- `lib/i18n.ts`: the one list of languages (code, name written in that language, `ltr` or `rtl`) and the default. Everything else reads from it.
- `dictionaries/<code>.ts`: every visible string, including `alt` and `aria-label` text, form errors, buttons, page titles and descriptions. Type each one as the default's type so a missing string fails the build. No extra library is needed.
- Client components get their strings as props from a server component.
- `proxy.ts`: **keep existing addresses working.** Rewrite paths without a language to the default language, so `/terms` stays `/terms`; other languages live at `/ur/terms`. Redirect `/<default>/...` to the unprefixed path. Skip `/api`, `/_next` and files. Do not redirect visitors by browser language unless the user asks.
- Internal links keep the current language.
- Set `<html lang dir>` per language, and `alternates.languages` in metadata so search engines find each version.
- If the site has payments, send the language to the checkout route, check it against the list, and use it in the return and cancel addresses. Safepay's own checkout page is not translated by this.

## 4. Language switcher

A header control listing each language in its own name (English, اردو, العربية), not flags. It links to the same page and section in the other language, marks the current one, works by keyboard and at phone width, and is also reachable from legal and payment pages.

## 5. Right-to-left and fonts

- Load a font that covers the script with `next/font/google` (for Urdu `Noto Nastaliq Urdu`, for Arabic `Noto Naskh Arabic`) and apply it by `lang`. Nastaliq needs extra line height.
- Replace left and right utilities (`ml-`, `pl-`, `text-left`) with logical ones (`ms-`, `ps-`, `text-start`). Mirror arrows that show direction.
- Turn off letter spacing, uppercase and italics for Arabic script.
- Mark passages in another language or direction with their own `lang` and `dir`.
- **Existing scripture stays exactly as it is** in every language: same characters, same font, size and line height. It must not be moved into a dictionary, and a font or spacing rule for `ar` must not override it. Compare its text and a screenshot before and after.

## 6. Check

`npm run build && npm run lint`, then use the `run-website` skill. For every language, request each page and screenshot the home page at desktop and phone widths, looking for untranslated text, overflow and wrong direction. Check the old addresses still answer, the switcher keeps the page, and any payment or contact flow still works.

To add a language later: one entry in `lib/i18n.ts`, one dictionary, and a font if the script needs it.

## 7. Report

List the languages and their addresses, what was left untranslated, and which translations need a native speaker's review. Do not deploy unless the user asks; then use the `deploy-website` skill.
